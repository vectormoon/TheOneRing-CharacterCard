import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(REPO_ROOT, 'TheOneRing-CharacterCard.html');

// Minimal, faithful DOM harness specifically supporting all DOM APIs used by the app.
function createSharedStorage() {
    const store = new Map();
    return {
        mode: 'normal', // 'normal' | 'quota' | 'disabled'
        getItem(key) {
            if (this.mode === 'disabled') {
                const err = new Error('Storage disabled');
                err.name = 'SecurityError';
                throw err;
            }
            return store.has(key) ? store.get(key) : null;
        },
        setItem(key, value) {
            if (this.mode === 'disabled') {
                const err = new Error('Storage disabled');
                err.name = 'SecurityError';
                throw err;
            }
            if (this.mode === 'quota') {
                const err = new Error('Quota exceeded');
                err.name = 'QuotaExceededError';
                err.code = 22;
                throw err;
            }
            store.set(key, String(value));
        },
        removeItem(key) {
            if (this.mode === 'disabled') {
                const err = new Error('Storage disabled');
                err.name = 'SecurityError';
                throw err;
            }
            store.delete(key);
        },
        clear() {
            store.clear();
        },
        _raw: store
    };
}

class FakeEvent {
    constructor(type, opts = {}) {
        this.type = type;
        this.bubbles = Boolean(opts.bubbles);
        this.cancelable = Boolean(opts.cancelable);
        this.defaultPrevented = false;
        this.propagationStopped = false;
        this.target = null;
        this.currentTarget = null;
        this.isTrusted = Boolean(opts.isTrusted);
    }
    preventDefault() {
        this.defaultPrevented = true;
    }
    stopPropagation() {
        this.propagationStopped = true;
    }
}

class FakeClassList {
    constructor(el) {
        this.el = el;
        this._set = new Set();
    }
    _syncFromString(str) {
        this._set = new Set((str || '').trim().split(/\s+/).filter(Boolean));
    }
    toString() {
        return Array.from(this._set).join(' ');
    }
    add(...names) {
        names.forEach(n => n && this._set.add(n));
    }
    remove(...names) {
        names.forEach(n => this._set.delete(n));
    }
    contains(name) {
        return this._set.has(name);
    }
    toggle(name, force) {
        if (force === undefined) {
            if (this._set.has(name)) {
                this._set.delete(name);
                return false;
            }
            this._set.add(name);
            return true;
        }
        if (force) {
            this._set.add(name);
            return true;
        }
        this._set.delete(name);
        return false;
    }
}

function splitSelectorChain(selector) {
    return selector.trim().split(/\s+/);
}

function matchesSimpleSelector(el, simple) {
    if (!el || el.nodeType !== 1) return false;
    // Handle attribute selector, :checked, :not(...)
    let s = simple;
    let mustChecked = false;
    if (s.includes(':checked')) {
        mustChecked = true;
        s = s.replace(':checked', '');
    }
    const attrs = [];
    s = s.replace(/\[([^\]]+)\]/g, (_, inner) => {
        const eqIdx = inner.indexOf('=');
        if (eqIdx === -1) {
            attrs.push({ name: inner.trim(), value: null });
        } else {
            const name = inner.slice(0, eqIdx).trim();
            const val = inner.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
            attrs.push({ name, value: val });
        }
        return '';
    });

    const idMatch = s.match(/#([a-zA-Z0-9_-]+)/);
    const expectedId = idMatch ? idMatch[1] : null;
    if (idMatch) s = s.replace(idMatch[0], '');

    const classes = [];
    s = s.replace(/\.([a-zA-Z0-9_-]+)/g, (_, cls) => {
        classes.push(cls);
        return '';
    });

    const tag = s.trim().toUpperCase();
    if (tag && tag !== '*' && el.tagName !== tag) return false;
    if (expectedId && el.id !== expectedId) return false;
    for (const cls of classes) {
        if (!el.classList.contains(cls)) return false;
    }
    if (mustChecked && !el.checked) return false;
    for (const attr of attrs) {
        const actual = el.getAttribute(attr.name);
        if (attr.value === null) {
            if (actual === null && !el.hasAttribute(attr.name)) return false;
        } else if (actual !== attr.value) {
            return false;
        }
    }
    return true;
}

function matchesSelectorPart(el, selectorPart) {
    const parts = splitSelectorChain(selectorPart);
    if (!matchesSimpleSelector(el, parts[parts.length - 1])) return false;
    let cur = el.parentNode;
    for (let i = parts.length - 2; i >= 0; i--) {
        let found = false;
        while (cur && cur.nodeType === 1) {
            if (matchesSimpleSelector(cur, parts[i])) {
                found = true;
                cur = cur.parentNode;
                break;
            }
            cur = cur.parentNode;
        }
        if (!found) return false;
    }
    return true;
}

function matchesSelector(el, selector) {
    return selector.split(',').some(part => matchesSelectorPart(el, part.trim()));
}

class FakeElement {
    constructor(tagName, ownerDocument) {
        this.nodeType = 1;
        this.tagName = tagName.toUpperCase();
        this.ownerDocument = ownerDocument;
        this.parentNode = null;
        this.children = [];
        this.attributes = new Map();
        this.classList = new FakeClassList(this);
        this.style = {};
        this._listeners = new Map();
        this._value = '';
        this._checked = false;
        this._text = '';
        this.disabled = false;
        this.hidden = false;
        this.readOnly = false;
        this.files = [];

        const self = this;
        this.dataset = new Proxy({}, {
            get(_, prop) {
                const attrName = 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
                return self.attributes.has(attrName) ? self.attributes.get(attrName) : undefined;
            },
            set(_, prop, val) {
                const attrName = 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
                self.attributes.set(attrName, String(val));
                return true;
            },
            deleteProperty(_, prop) {
                const attrName = 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
                self.attributes.delete(attrName);
                return true;
            }
        });
    }

    get id() { return this.attributes.get('id') || ''; }
    set id(v) { this.attributes.set('id', String(v)); }

    get name() { return this.attributes.get('name') || ''; }
    set name(v) { this.attributes.set('name', String(v)); }

    get type() {
        if (this.tagName === 'INPUT') return (this.attributes.get('type') || 'text').toLowerCase();
        if (this.tagName === 'BUTTON') return (this.attributes.get('type') || 'submit').toLowerCase();
        return this.attributes.get('type') || '';
    }
    set type(v) { this.attributes.set('type', String(v)); }

    get src() { return this.attributes.get('src') || ''; }
    set src(v) { this.attributes.set('src', String(v)); }

    get className() { return this.classList.toString(); }
    set className(v) { this.classList._syncFromString(String(v)); }

    get value() {
        if (this.tagName === 'SELECT') {
            return this._value;
        }
        return this._value;
    }
    set value(v) {
        const strVal = v === null || v === undefined ? '' : String(v);
        if (this.tagName === 'SELECT') {
            const opts = this.options;
            if (opts.some(o => o.value === strVal)) {
                this._value = strVal;
            } else if (opts.length === 0) {
                this._value = strVal;
            } else {
                // Mirror browser behavior: setting nonexistent value on select leaves value '' (no selection)
                this._value = '';
            }
            return;
        }
        this._value = strVal;
    }

    get selectedIndex() {
        if (this.tagName !== 'SELECT') return -1;
        return this.options.findIndex(o => o.value === this._value);
    }
    set selectedIndex(idx) {
        if (this.tagName !== 'SELECT') return;
        const opt = this.options[idx];
        this._value = opt ? opt.value : '';
    }

    get options() {
        // Mirror HTMLSelectElement.options: include <option>s nested inside <optgroup>.
        const out = [];
        for (const c of this.children) {
            if (c.tagName === 'OPTION') out.push(c);
            else if (c.tagName === 'OPTGROUP') out.push(...c.children.filter(g => g.tagName === 'OPTION'));
        }
        return out;
    }

    get checked() { return this._checked; }
    set checked(v) {
        this._checked = Boolean(v);
        if (this._checked && this.tagName === 'INPUT' && this.type === 'radio' && this.name) {
            this.ownerDocument.querySelectorAll(`input[name="${this.name}"]`).forEach(el => {
                if (el !== this) el._checked = false;
            });
        }
    }

    get textContent() { return this._text; }
    set textContent(v) { this._text = v === null || v === undefined ? '' : String(v); }

    get innerText() { return this._text; }
    set innerText(v) { this._text = v === null || v === undefined ? '' : String(v); }

    get innerHTML() { return this._text; }
    set innerHTML(html) {
        this.children = [];
        this._text = '';
        if (html && String(html).trim()) {
            parseHtmlInto(String(html), this, this.ownerDocument);
            if (this.tagName === 'SELECT') {
                this._value = this.options.length ? this.options[0].value : '';
            }
        } else if (this.tagName === 'SELECT') {
            this._value = '';
        }
    }

    setAttribute(name, value) {
        const k = name.toLowerCase();
        const v = String(value);
        this.attributes.set(k, v);
        if (k === 'class') this.classList._syncFromString(v);
        if (k === 'value') this._value = v;
        if (k === 'checked') this._checked = true;
        if (k === 'disabled') this.disabled = true;
        if (k === 'hidden') this.hidden = true;
        if (k === 'readonly') this.readOnly = true;
    }
    getAttribute(name) {
        const k = name.toLowerCase();
        if (k === 'class') return this.classList.toString();
        if (k === 'value') return this._value;
        return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    hasAttribute(name) {
        const k = name.toLowerCase();
        if (k === 'hidden') return this.hidden;
        if (k === 'disabled') return this.disabled;
        return this.attributes.has(k);
    }
    removeAttribute(name) {
        const k = name.toLowerCase();
        this.attributes.delete(k);
        if (k === 'disabled') this.disabled = false;
        if (k === 'hidden') this.hidden = false;
    }

    appendChild(child) {
        if (child.parentNode) child.remove();
        child.parentNode = this;
        this.children.push(child);
        if (this.tagName === 'SELECT' && child.tagName === 'OPTION' && this.options.length === 1) {
            this._value = child.value;
        }
        return child;
    }

    insertBefore(newNode, referenceNode) {
        if (!referenceNode) return this.appendChild(newNode);
        if (newNode.parentNode) newNode.remove();
        const idx = this.children.indexOf(referenceNode);
        newNode.parentNode = this;
        if (idx === -1) {
            this.children.push(newNode);
        } else {
            this.children.splice(idx, 0, newNode);
        }
        return newNode;
    }

    remove() {
        if (!this.parentNode) return;
        const idx = this.parentNode.children.indexOf(this);
        if (idx !== -1) this.parentNode.children.splice(idx, 1);
        this.parentNode = null;
    }

    insertRow() {
        const tr = this.ownerDocument.createElement('tr');
        this.appendChild(tr);
        return tr;
    }

    insertCell() {
        const td = this.ownerDocument.createElement('td');
        this.appendChild(td);
        return td;
    }

    matches(selector) {
        return matchesSelector(this, selector);
    }

    closest(selector) {
        let cur = this;
        while (cur && cur.nodeType === 1) {
            if (cur.matches(selector)) return cur;
            cur = cur.parentNode;
        }
        return null;
    }

    querySelectorAll(selector) {
        const out = [];
        const walk = (node) => {
            for (const child of node.children) {
                if (child.matches(selector)) out.push(child);
                walk(child);
            }
        };
        walk(this);
        return out;
    }

    querySelector(selector) {
        return this.querySelectorAll(selector)[0] || null;
    }

    addEventListener(type, fn, opts) {
        if (!this._listeners.has(type)) this._listeners.set(type, []);
        this._listeners.get(type).push({ fn, once: Boolean(opts && opts.once) });
    }

    removeEventListener(type, fn) {
        if (!this._listeners.has(type)) return;
        this._listeners.set(type, this._listeners.get(type).filter(item => item.fn !== fn));
    }

    dispatchEvent(event) {
        event.target = this;
        let cur = this;
        while (cur) {
            event.currentTarget = cur;
            const list = cur._listeners ? (cur._listeners.get(event.type) || []).slice() : [];
            for (const entry of list) {
                if (entry.once) cur.removeEventListener(event.type, entry.fn);
                entry.fn.call(cur, event);
            }
            if (!event.bubbles || event.propagationStopped) break;
            cur = cur.parentNode;
        }
        return !event.defaultPrevented;
    }

    focus() {
        this.ownerDocument.activeElement = this;
        this.dispatchEvent(new FakeEvent('focus', { bubbles: false }));
        this.dispatchEvent(new FakeEvent('focusin', { bubbles: true }));
    }

    blur() {
        if (this.ownerDocument.activeElement === this) {
            this.ownerDocument.activeElement = null;
        }
        this.dispatchEvent(new FakeEvent('blur', { bubbles: false }));
    }

    click() {
        this.dispatchEvent(new FakeEvent('click', { bubbles: true }));
    }

    reset() {
        this.querySelectorAll('input, textarea, select').forEach(el => {
            if (el.tagName === 'SELECT') el.selectedIndex = 0;
            else if (el.type === 'checkbox' || el.type === 'radio') el.checked = false;
            else el.value = '';
        });
    }
}

const VOID_TAGS = new Set(['input', 'img', 'hr', 'br', 'meta', 'link', 'path', 'polygon', 'circle', 'rect']);

function parseHtmlInto(html, rootEl, doc) {
    const cleaned = html.replace(/<!--[\s\S]*?-->/g, '');
    const stack = [rootEl];
    const tokenRe = /<(\/)?([a-zA-Z0-9_-]+)([^>]*)>|([^<]+)/g;
    let m;
    while ((m = tokenRe.exec(cleaned)) !== null) {
        const [, isClose, rawTag, rawAttrs, text] = m;
        if (text !== undefined) {
            const top = stack[stack.length - 1];
            if (top && top.tagName !== 'SCRIPT' && top.tagName !== 'STYLE') {
                const trimmed = text.trim();
                if (trimmed) top._text += (top._text ? ' ' : '') + trimmed;
            }
            continue;
        }
        const tag = rawTag.toLowerCase();
        if (isClose) {
            for (let i = stack.length - 1; i >= 1; i--) {
                if (stack[i].tagName === tag.toUpperCase()) {
                    stack.length = i;
                    break;
                }
            }
            continue;
        }
        const el = doc.createElement(tag);
        const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>/]+)))?/g;
        let am;
        while ((am = attrRe.exec(rawAttrs || '')) !== null) {
            const [, attrName, dq, sq, bare] = am;
            if (!attrName) continue;
            el.setAttribute(attrName, dq ?? sq ?? bare ?? '');
        }
        const parent = stack[stack.length - 1];
        parent.appendChild(el);
        const selfClosing = /\/\s*$/.test(rawAttrs || '') || VOID_TAGS.has(tag);
        if (!selfClosing) {
            stack.push(el);
        }
    }
}

function createTab(sharedStorage) {
    const docListeners = new Map();
    const winListeners = new Map();
    const alerts = [];
    let confirmResult = true;
    let lastCreatedFileInput = null;
    let lastExportedJson = null;

    const document = {
        nodeType: 9,
        title: '魔戒TRPG自动卡',
        visibilityState: 'visible',
        activeElement: null,
        body: null,
        _listeners: docListeners,
        createElement(tag) {
            const el = new FakeElement(tag, document);
            if (tag.toLowerCase() === 'input') {
                const origClick = el.click.bind(el);
                el.click = () => {
                    if (el.type === 'file') lastCreatedFileInput = el;
                    origClick();
                };
            }
            return el;
        },
        getElementById(id) {
            return document.body.querySelector(`#${id}`);
        },
        querySelector(sel) {
            return document.body.querySelector(sel);
        },
        querySelectorAll(sel) {
            return document.body.querySelectorAll(sel);
        },
        addEventListener(type, fn, opts) {
            if (!docListeners.has(type)) docListeners.set(type, []);
            docListeners.get(type).push({ fn, once: Boolean(opts && opts.once) });
        },
        removeEventListener(type, fn) {
            if (!docListeners.has(type)) return;
            docListeners.set(type, docListeners.get(type).filter(item => item.fn !== fn));
        },
        dispatchEvent(event) {
            const list = (docListeners.get(event.type) || []).slice();
            for (const entry of list) {
                if (entry.once) document.removeEventListener(event.type, entry.fn);
                entry.fn.call(document, event);
            }
            return true;
        }
    };
    document.body = new FakeElement('body', document);
    document.body.parentNode = document;

    const html = fs.readFileSync(HTML_PATH, 'utf8');
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    parseHtmlInto(bodyMatch[1], document.body, document);

    // Fix initial select values (default to first option)
    document.querySelectorAll('select').forEach(sel => {
        if (sel.options.length > 0 && !sel.options.some(o => o.value === sel.value)) {
            sel.selectedIndex = 0;
        }
    });

    class FakeFileReader {
        readAsText(file) {
            this.result = file.content;
            if (this.onload) this.onload({ target: this });
        }
    }

    const timers = new Map();
    let nextTimerId = 1;

    const windowObj = {
        document,
        localStorage: sharedStorage,
        Event: FakeEvent,
        FileReader: FakeFileReader,
        Blob: class FakeBlob {
            constructor(parts) {
                this.text = parts.join('');
            }
        },
        URL: {
            createObjectURL(blob) {
                lastExportedJson = blob.text;
                return 'blob:fake';
            },
            revokeObjectURL() {}
        },
        alert(msg) { alerts.push(String(msg)); },
        confirm() { return confirmResult; },
        print() {},
        setTimeout(fn, delay) {
            const id = nextTimerId++;
            timers.set(id, { fn, delay });
            return id;
        },
        clearTimeout(id) {
            timers.delete(id);
        },
        addEventListener(type, fn, opts) {
            if (!winListeners.has(type)) winListeners.set(type, []);
            winListeners.get(type).push({ fn, once: Boolean(opts && opts.once) });
        },
        removeEventListener(type, fn) {
            if (!winListeners.has(type)) return;
            winListeners.set(type, winListeners.get(type).filter(item => item.fn !== fn));
        },
        dispatchEvent(event) {
            const list = (winListeners.get(event.type) || []).slice();
            for (const entry of list) {
                if (entry.once) windowObj.removeEventListener(event.type, entry.fn);
                entry.fn.call(windowObj, event);
            }
            return true;
        },
        console: { log() {}, warn() {}, error() {} }
    };
    windowObj.window = windowObj;
    windowObj.self = windowObj;
    windowObj.globalThis = windowObj;

    const ctx = vm.createContext(windowObj);

    const scripts = [
        'assets/js/data/traits.js',
        'assets/js/data/cultures.js',
        'assets/js/data/callings.js',
        'assets/js/data/rewards.js',
        'assets/js/data/virtues.js',
        'assets/js/data/gear.js',
        'assets/js/data/skills.js',
        'assets/js/modules/core.js',
        'assets/js/modules/creation.js',
        'assets/js/modules/rewards-virtues.js',
        'assets/js/modules/gear.js',
        'assets/js/modules/portrait.js',
        'assets/js/modules/storage.js',
        'assets/js/modules/roster.js',
        'assets/js/modules/mobile-ui.js',
        'assets/js/main.js'
    ];
    for (const rel of scripts) {
        const code = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
        vm.runInContext(code, ctx, { filename: rel });
    }

    document.dispatchEvent(new FakeEvent('DOMContentLoaded'));

    return {
        window: windowObj,
        document,
        app: windowObj.TorCharacterApp,
        alerts,
        setConfirm(v) { confirmResult = v; },
        flushTimers() {
            const pending = Array.from(timers.entries());
            timers.clear();
            for (const [, t] of pending) t.fn();
        },
        pendingTimerCount() {
            return timers.size;
        },
        triggerImportText(rawText) {
            lastCreatedFileInput = null;
            windowObj.TorCharacterApp.storage.importCharacter();
            assert(lastCreatedFileInput, 'Expected file input to be created');
            lastCreatedFileInput.files = [{ content: rawText }];
            lastCreatedFileInput.dispatchEvent(new FakeEvent('change'));
        },
        exportJson() {
            lastExportedJson = null;
            windowObj.TorCharacterApp.storage.exportCharacter();
            assert(lastExportedJson !== null, 'Expected exported JSON');
            return JSON.parse(lastExportedJson);
        },
        captureExport(fn) {
            lastExportedJson = null;
            fn();
            assert(lastExportedJson !== null, 'Expected exported JSON');
            return JSON.parse(lastExportedJson);
        },
        triggerFileText(fn, rawText) {
            lastCreatedFileInput = null;
            fn();
            assert(lastCreatedFileInput, 'Expected file input to be created');
            lastCreatedFileInput.files = [{ content: rawText }];
            lastCreatedFileInput.dispatchEvent(new FakeEvent('change'));
        },
        setInput(id, val, opts = {}) {
            const el = document.getElementById(id);
            assert(el, `Missing element #${id}`);
            if (opts.focus) el.focus();
            el.value = val;
            el.dispatchEvent(new FakeEvent('input', { bubbles: true }));
            if (opts.change) el.dispatchEvent(new FakeEvent('change', { bubbles: true }));
            if (opts.blur) el.blur();
            return el;
        },
        setSelect(id, val) {
            const el = document.getElementById(id);
            assert(el, `Missing select #${id}`);
            el.value = val;
            el.dispatchEvent(new FakeEvent('change', { bubbles: true }));
            return el;
        },
        fireBeforeUnload() {
            windowObj.dispatchEvent(new FakeEvent('beforeunload'));
        },
        fireVisibilityHidden() {
            document.visibilityState = 'hidden';
            document.dispatchEvent(new FakeEvent('visibilitychange'));
        }
    };
}

const results = [];
function runTest(name, fn) {
    try {
        fn();
        results.push({ name, pass: true });
        console.log(`PASS: ${name}`);
    } catch (err) {
        results.push({ name, pass: false, err });
        console.error(`FAIL: ${name}\n  ${err.stack || err}`);
    }
}

// =========================================================================
// CR-04: Living standard persistence across all 6 cultures
// =========================================================================
runTest('CR-04: All 6 cultures preserve manually edited living standard across autosave, refresh, JSON import & re-export', () => {
    const cultures = [
        ['巴德一族的人类', '富有', '节俭'],
        ['都林一族的矮人', '富有', '普通'],
        ['林顿的精灵', '节俭', '富有'],
        ['夏尔的霍比特人', '普通', '富裕'],
        ['布理的人类', '普通', '富有'],
        ['北方的游民', '节俭', '贫穷']
    ];

    for (const [culture, expectedDefault, customStandard] of cultures) {
        const storage = createSharedStorage();
        const tab1 = createTab(storage);

        tab1.setSelect('heroic_culture', culture);
        assert.equal(tab1.document.getElementById('char_living_standard').value, expectedDefault, `${culture} default living standard`);

        tab1.setSelect('char_living_standard', customStandard);
        tab1.flushTimers();

        // Reload in new tab (autosave refresh)
        const tab2 = createTab(storage);
        assert.equal(tab2.document.getElementById('char_living_standard').value, customStandard, `${culture} after refresh`);

        // Export JSON -> import in clean tab -> re-export
        const exported1 = tab2.exportJson();
        assert.equal(exported1.char_living_standard, customStandard, `${culture} exported1`);

        const storage2 = createSharedStorage();
        const tab3 = createTab(storage2);
        tab3.triggerImportText(JSON.stringify(exported1));
        assert.equal(tab3.document.getElementById('char_living_standard').value, customStandard, `${culture} after JSON import`);

        const exported2 = tab3.exportJson();
        assert.equal(exported2.char_living_standard, customStandard, `${culture} re-export`);
    }

    // Old archive missing char_living_standard falls back to culture default
    const storageOld = createSharedStorage();
    const tabOld = createTab(storageOld);
    tabOld.triggerImportText(JSON.stringify({
        char_name: 'Legacy',
        heroic_culture: '布理的人类',
        body_val: '4'
    }));
    assert.equal(tabOld.document.getElementById('char_living_standard').value, '普通');
});

// =========================================================================
// CR-05: Re-entering same attributes must not fabricate endurance or hope
// =========================================================================
runTest('CR-05: Re-entering same Body/Heart preserves current endurance & hope across 0, partial, full states', () => {
    const states = [
        { label: 'zero', curEnd: '0', curHope: '0' },
        { label: 'partial-low', curEnd: '2', curHope: '1' },
        { label: 'partial-mid', curEnd: '15', curHope: '6' },
        { label: 'full', curEnd: '27', curHope: '12' }
    ];

    for (const s of states) {
        const storage = createSharedStorage();
        const tab = createTab(storage);
        tab.setSelect('heroic_culture', '都林一族的矮人');
        tab.setInput('body_val', '5', { focus: true, blur: true });
        tab.setInput('heart_val', '4', { focus: true, blur: true });
        assert.equal(tab.document.getElementById('endurance_val').textContent, '27');
        assert.equal(tab.document.getElementById('hope_val').textContent, '12');

        tab.setInput('current_endurance', s.curEnd);
        tab.setInput('current_hope', s.curHope);

        // Clear and re-enter with focus/blur
        const bodyEl = tab.document.getElementById('body_val');
        bodyEl.focus();
        tab.setInput('body_val', '');
        assert.equal(tab.document.getElementById('current_endurance').value, s.curEnd, `${s.label} during empty body`);
        tab.setInput('body_val', '5');
        bodyEl.blur();

        const heartEl = tab.document.getElementById('heart_val');
        heartEl.focus();
        tab.setInput('heart_val', '');
        assert.equal(tab.document.getElementById('current_hope').value, s.curHope, `${s.label} during empty heart`);
        tab.setInput('heart_val', '4');
        heartEl.blur();

        assert.equal(tab.document.getElementById('endurance_val').textContent, '27', `${s.label} enduranceMax`);
        assert.equal(tab.document.getElementById('hope_val').textContent, '12', `${s.label} hopeMax`);
        assert.equal(tab.document.getElementById('current_endurance').value, s.curEnd, `${s.label} current_endurance`);
        assert.equal(tab.document.getElementById('current_hope').value, s.curHope, `${s.label} current_hope`);

        // Also test synthetic input WITHOUT focus/blur
        tab.setInput('body_val', '');
        tab.setInput('body_val', '5');
        tab.setInput('heart_val', '');
        tab.setInput('heart_val', '4');
        assert.equal(tab.document.getElementById('current_endurance').value, s.curEnd, `${s.label} synthetic body`);
        assert.equal(tab.document.getElementById('current_hope').value, s.curHope, `${s.label} synthetic heart`);

        // Also test multi-digit TN edit (15 -> 1 -> 15) while focused
        const bodyTnEl = tab.document.getElementById('body_tn');
        bodyTnEl.focus();
        tab.setInput('body_tn', '1');
        tab.setInput('body_tn', '15');
        bodyTnEl.blur();
        assert.equal(tab.document.getElementById('endurance_val').textContent, '27', `${s.label} after TN re-entry`);
        assert.equal(tab.document.getElementById('current_endurance').value, s.curEnd, `${s.label} current_endurance after TN`);
    }

    // Genuine increase after empty still adjusts current endurance properly (+1)
    const storage2 = createSharedStorage();
    const tab2 = createTab(storage2);
    tab2.setSelect('heroic_culture', '都林一族的矮人');
    tab2.setInput('body_val', '5', { focus: true, blur: true });
    tab2.setInput('current_endurance', '10');
    tab2.setInput('body_val', '', { focus: true });
    tab2.setInput('body_val', '6', { blur: true });
    assert.equal(tab2.document.getElementById('endurance_val').textContent, '28');
    assert.equal(tab2.document.getElementById('current_endurance').value, '11');
});

// =========================================================================
// CR-06: Clearing Valour/Wisdom with Backspace preserves existing choices
// =========================================================================
runTest('CR-06: Backspace clear + re-enter preserves ordinary rewards, custom rewards, and virtues; explicit 0 clears', () => {
    const storage = createSharedStorage();
    const tab = createTab(storage);
    tab.setSelect('heroic_culture', '布理的人类');
    tab.setInput('body_val', '0', { focus: true, blur: true });

    // Valour = 2: slot 1 = '精工', slot 2 = custom reward
    tab.setInput('valour', '2', { change: true });
    const r1 = tab.document.getElementById('reward_select_1');
    r1.value = '精工';
    r1.dispatchEvent(new tab.window.Event('change', { bubbles: true }));

    // Add a custom reward via modal logic
    tab.app.rewards.applyCustomRewardLibraryData([{ id: 1, name: '精灵之刃', description: '发光' }]);
    tab.app.rewards.applyCustomRewardSelections([null, 1]);
    tab.app.rewards.applyCustomRewards([null, { name: '精灵之刃', description: '发光' }]);
    const r2 = tab.document.getElementById('reward_select_2');
    r2.value = '自定义勋绩';
    r2.dispatchEvent(new tab.window.Event('change', { bubbles: true }));

    // Wisdom = 2: '顽强', '坚韧不拔'
    tab.setInput('wisdom', '2', { change: true });
    const v1 = tab.document.getElementById('virtue_select_1');
    const v2 = tab.document.getElementById('virtue_select_2');
    v1.value = '顽强';
    v1.dispatchEvent(new tab.window.Event('change', { bubbles: true }));
    v2.value = '坚韧不拔';
    v2.dispatchEvent(new tab.window.Event('change', { bubbles: true }));
    assert.equal(tab.document.getElementById('endurance_val').textContent, '23'); // 20 + 2 + 1

    // Backspace clear valour -> type 3
    tab.setInput('valour', '');
    assert.equal(tab.document.querySelectorAll('.reward-select').length, 2, 'empty valour keeps existing slots');
    tab.setInput('valour', '3', { change: true, blur: true });
    assert.equal(tab.document.querySelectorAll('.reward-select').length, 3);
    assert.equal(tab.document.getElementById('reward_select_1').value, '精工');
    assert.equal(tab.document.getElementById('reward_select_2').value, '自定义勋绩');
    assert.equal(tab.document.getElementById('custom_reward_name_2').value, '精灵之刃');

    // Backspace clear wisdom -> type 3
    tab.setInput('wisdom', '');
    assert.equal(tab.document.querySelectorAll('.virtue-select').length, 2, 'empty wisdom keeps existing slots');
    assert.equal(tab.document.getElementById('endurance_val').textContent, '23', 'empty wisdom keeps virtue bonus');
    tab.setInput('wisdom', '3', { change: true, blur: true });
    assert.equal(tab.document.querySelectorAll('.virtue-select').length, 3);
    assert.equal(tab.document.getElementById('virtue_select_1').value, '顽强');
    assert.equal(tab.document.getElementById('virtue_select_2').value, '坚韧不拔');
    assert.equal(tab.document.getElementById('endurance_val').textContent, '24'); // 20 + 3 + 1

    // Empty blur restores previous count without wiping selections
    tab.setInput('valour', '', { blur: true });
    assert.equal(tab.document.getElementById('valour').value, '3');
    assert.equal(tab.document.getElementById('reward_select_1').value, '精工');

    // Explicit 0 clears all slots
    tab.setInput('valour', '0', { change: true, blur: true });
    tab.setInput('wisdom', '0', { change: true, blur: true });
    assert.equal(tab.document.querySelectorAll('.reward-select').length, 0);
    assert.equal(tab.document.querySelectorAll('.virtue-select').length, 0);
    assert.equal(tab.document.getElementById('endurance_val').textContent, '20');
});

// =========================================================================
// CR-07: Wisdom/Valour clamping consistency across live calc, blur, refresh, import
// =========================================================================
runTest('CR-07: Wisdom=99, -1, 0, 10, 11, decimal, empty & out-of-range JSON match post-refresh values', () => {
    const cases = [
        { input: '99', expectedVal: '10', expectedSlots: 10, expectedEnd: '31' }, // 20 + 10 + 1
        { input: '11', expectedVal: '10', expectedSlots: 10, expectedEnd: '31' },
        { input: '10', expectedVal: '10', expectedSlots: 10, expectedEnd: '31' },
        { input: '2.9', expectedVal: '2', expectedSlots: 2, expectedEnd: '23' }, // 20 + 2 + 1
        { input: '-1', expectedVal: '0', expectedSlots: 0, expectedEnd: '20' },
        { input: '0', expectedVal: '0', expectedSlots: 0, expectedEnd: '20' }
    ];

    for (const c of cases) {
        const storage = createSharedStorage();
        const tab = createTab(storage);
        tab.setSelect('heroic_culture', '布理的人类');
        tab.setInput('body_val', '0', { focus: true, blur: true });
        tab.setInput('wisdom', '2', { change: true });
        tab.document.getElementById('virtue_select_1').value = '顽强';
        tab.document.getElementById('virtue_select_1').dispatchEvent(new tab.window.Event('change', { bubbles: true }));
        tab.document.getElementById('virtue_select_2').value = '坚韧不拔';
        tab.document.getElementById('virtue_select_2').dispatchEvent(new tab.window.Event('change', { bubbles: true }));

        tab.setInput('wisdom', c.input, { change: true, blur: true });
        assert.equal(tab.document.getElementById('wisdom').value, c.expectedVal, `input=${c.input} wisdom`);
        assert.equal(tab.document.querySelectorAll('.virtue-select').length, c.expectedSlots, `input=${c.input} slots`);
        assert.equal(tab.document.getElementById('endurance_val').textContent, c.expectedEnd, `input=${c.input} live enduranceMax`);

        tab.flushTimers();
        const refreshed = createTab(storage);
        assert.equal(refreshed.document.getElementById('wisdom').value, c.expectedVal, `input=${c.input} refreshed wisdom`);
        assert.equal(refreshed.document.getElementById('endurance_val').textContent, c.expectedEnd, `input=${c.input} refreshed enduranceMax`);
    }

    // Out-of-range JSON import
    const storage3 = createSharedStorage();
    const tab3 = createTab(storage3);
    tab3.triggerImportText(JSON.stringify({
        char_name: 'Over',
        heroic_culture: '布理的人类',
        body_val: '0',
        valour: 99,
        wisdom: 99,
        virtues: ['顽强', '坚韧不拔']
    }));
    assert.equal(tab3.document.getElementById('valour').value, '10');
    assert.equal(tab3.document.getElementById('wisdom').value, '10');
    assert.equal(tab3.document.getElementById('endurance_val').textContent, '31');
    const tab3Reload = createTab(storage3);
    assert.equal(tab3Reload.document.getElementById('endurance_val').textContent, '31');
});

// =========================================================================
// CR-01: Invalid JSON imports never corrupt existing character or autosave
// =========================================================================
runTest('CR-01: Invalid JSON structures, empty/array/syntax errors preserve Alpha and autosave; rollback works', () => {
    const storage = createSharedStorage();
    const tab = createTab(storage);

    // Setup Alpha
    tab.setInput('char_name', 'Alpha');
    tab.setSelect('heroic_culture', '布理的人类');
    tab.setInput('valour', '1', { change: true });
    tab.document.getElementById('reward_select_1').value = '精工';
    tab.document.getElementById('reward_select_1').dispatchEvent(new tab.window.Event('change', { bubbles: true }));
    tab.app.gear.addCombatGearRow({ name: '长剑', damage: '4', injury: '16', load: '2', notes: '' });
    tab.app.storage.saveToLocalStorage();
    tab.flushTimers();

    const badPayloads = [
        { label: 'combatGear object', raw: JSON.stringify({ char_name: 'Bad', combatGear: {}, valour: '1', rewards: ['精工'] }), expectMsg: '数据结构不正确' },
        { label: 'empty object', raw: '{}', expectMsg: '数据结构不正确' },
        { label: 'array', raw: '[]', expectMsg: '数据结构不正确' },
        { label: 'unrelated object', raw: '{"hello":"world"}', expectMsg: '数据结构不正确' },
        { label: 'bad customRewards', raw: JSON.stringify({ char_name: 'Bad', customRewards: [123] }), expectMsg: '数据结构不正确' },
        { label: 'broken json syntax', raw: '{not valid json', expectMsg: '不是有效的 JSON' }
    ];

    for (const payload of badPayloads) {
        tab.alerts.length = 0;
        tab.triggerImportText(payload.raw);
        tab.flushTimers(); // ensure no delayed autosave corrupted storage!

        assert(tab.alerts.some(m => m.includes(payload.expectMsg)), `${payload.label}: expected alert containing "${payload.expectMsg}", got ${JSON.stringify(tab.alerts)}`);
        assert.equal(tab.document.getElementById('char_name').value, 'Alpha', `${payload.label}: DOM preserved`);
        assert.equal(tab.document.querySelectorAll('#combat_gear_body tr').length, 1, `${payload.label}: gear preserved`);

        const checkTab = createTab(storage);
        assert.equal(checkTab.document.getElementById('char_name').value, 'Alpha', `${payload.label}: autosave preserved`);
        assert.equal(checkTab.document.querySelectorAll('#combat_gear_body tr').length, 1, `${payload.label}: autosave gear preserved`);
    }

    // Simulate runtime exception mid-apply -> verify atomic rollback!
    const origAddRow = tab.app.gear.addCombatGearRow;
    let throwOnce = true;
    tab.app.gear.addCombatGearRow = (rowData) => {
        if (throwOnce) {
            throwOnce = false;
            throw new Error('Simulated mid-apply crash');
        }
        return origAddRow(rowData);
    };
    tab.alerts.length = 0;
    tab.triggerImportText(JSON.stringify({
        char_name: 'CrashChar',
        heroic_culture: '林顿的精灵',
        combatGear: [{ name: '长弓', damage: '3', injury: '14', load: '2', notes: '' }]
    }));
    tab.app.gear.addCombatGearRow = origAddRow;
    tab.flushTimers();
    assert.equal(tab.document.getElementById('char_name').value, 'Alpha', 'rollback restored Alpha');
    assert.equal(tab.document.getElementById('heroic_culture').value, '布理的人类', 'rollback restored culture');
    assert.equal(tab.document.querySelectorAll('#combat_gear_body tr').length, 1, 'rollback restored gear');

    // Valid legacy archive imports cleanly
    tab.alerts.length = 0;
    tab.triggerImportText(JSON.stringify({
        char_name: 'OldHero',
        heroic_culture: '夏尔的霍比特人',
        body_val: '3',
        skill_awe: ['1', '2'],
        combatGear: [{ name: '短剑', damage: '3', injury: '14', load: '1', notes: '' }]
    }));
    assert.equal(tab.document.getElementById('char_name').value, 'OldHero');
    assert.equal(tab.document.getElementById('char_living_standard').value, '普通');
    assert.equal(tab.document.querySelectorAll('#skill_awe input:checked').length, 2);
});

// =========================================================================
// CR-08: Multi-tab overwrite protection, conflict detection, quota/disabled errors, reset
// =========================================================================
runTest('CR-08: Unedited tab never overwrites newer tab; cross-edit shows conflict; quota/disabled show notice; reset cancels timer', () => {
    const storage = createSharedStorage();

    // Scenario 1: Tab A saves Original -> Tab B opens -> Tab A saves Updated -> Tab B closes -> Tab C sees Updated
    const tabA = createTab(storage);
    tabA.setInput('char_name', 'Original');
    tabA.flushTimers();

    const tabB = createTab(storage);
    assert.equal(tabB.document.getElementById('char_name').value, 'Original');
    assert.equal(tabB.app.state.isDirty, false);

    tabA.setInput('char_name', 'Updated');
    tabA.flushTimers();

    tabB.fireVisibilityHidden();
    tabB.fireBeforeUnload();

    const tabC = createTab(storage);
    assert.equal(tabC.document.getElementById('char_name').value, 'Updated', 'Unedited Tab B did not overwrite Tab A');

    // Scenario 1b: Cross-edit conflict in Tab B
    tabB.setInput('char_name', 'StaleEditInB');
    tabB.flushTimers();
    const bannerB = tabB.document.getElementById('storage_status_banner');
    assert.equal(bannerB.classList.contains('hidden'), false, 'Conflict banner shown in Tab B');
    assert.equal(bannerB.dataset.kind, 'conflict');

    // Storage still has Updated (not silently overwritten!)
    const tabCheck = createTab(storage);
    assert.equal(tabCheck.document.getElementById('char_name').value, 'Updated');

    // Clicking "加载最新" in Tab B loads Updated and hides banner
    bannerB.querySelector('button[data-action="reload"]').click();
    assert.equal(tabB.document.getElementById('char_name').value, 'Updated');
    assert.equal(bannerB.classList.contains('hidden'), true);

    // Scenario 2a: QuotaExceededError shows visible notice
    storage.mode = 'quota';
    tabA.setInput('char_name', 'QuotaFail');
    tabA.flushTimers();
    const bannerA = tabA.document.getElementById('storage_status_banner');
    assert.equal(bannerA.classList.contains('hidden'), false, 'Quota banner shown');
    assert.equal(bannerA.dataset.kind, 'error');
    assert(bannerA.querySelector('.storage-notice-text').textContent.includes('空间已满'));
    assert.equal(tabA.app.state.isDirty, true);

    // Recovery when storage works again
    storage.mode = 'normal';
    tabA.app.storage.saveToLocalStorage({ force: true });
    assert.equal(bannerA.classList.contains('hidden'), true, 'Banner hides on successful save');

    // Scenario 2b: Disabled storage doesn't crash on load, edit, or reset
    const disabledStorage = createSharedStorage();
    disabledStorage.mode = 'disabled';
    const tabDisabled = createTab(disabledStorage);
    const bannerD = tabDisabled.document.getElementById('storage_status_banner');
    assert.equal(bannerD.classList.contains('hidden'), false, 'Disabled storage banner shown on load');
    tabDisabled.setInput('char_name', 'CantSave');
    tabDisabled.flushTimers();
    tabDisabled.document.getElementById('reset-btn').click();
    assert.equal(tabDisabled.document.getElementById('char_name').value, '');

    // Scenario 3: Reset cancels pending autosave timer and beforeunload does not resurrect data
    const resetStorage = createSharedStorage();
    const tabR = createTab(resetStorage);
    tabR.setInput('char_name', 'ToBeReset');
    assert.equal(tabR.pendingTimerCount(), 1, 'Pending timer exists before reset');
    tabR.document.getElementById('reset-btn').click();
    assert.equal(tabR.pendingTimerCount(), 0, 'Reset cancelled pending autosave timer');
    tabR.fireBeforeUnload();
    tabR.flushTimers();
    const tabAfterReset = createTab(resetStorage);
    assert.equal(tabAfterReset.document.getElementById('char_name').value, '', 'Sheet stays empty after reset + refresh');
});

// =========================================================================
// CR-09: Peoples of Wilderland cultures wire up derived stats, skills, traits & virtues
// =========================================================================
runTest('CR-09: Peoples of Wilderland cultures (Beornings, Mirkwood Elves, Woodmen) derive stats, skills, traits, virtues & round-trip JSON', () => {
    const cases = [
        {
            culture: '贝奥恩一族', blessing: '狂怒', living: '普通',
            attrs: ['5', '7', '2'], expect: { endurance: '27', hope: '13', parry: '14' },
            skills: { skill_awe: 3, skill_insight: 3, skill_athletics: 2, skill_lore: 0 },
            trait: '朴实',
            virtue: '巨熊之友', virtueStat: ['endurance_val', '28']
        },
        {
            culture: '黑森林的精灵', blessing: '薄暮之子', living: '节俭',
            attrs: ['5', '2', '7'], expect: { endurance: '23', hope: '10', parry: '21' },
            skills: { skill_stealth: 3, skill_search: 2, skill_lore: 2, skill_courtesy: 0 },
            trait: '隐秘',
            virtue: '夜战骁将', virtueStat: ['parry_val', '21']
        },
        {
            culture: '大荒野的林中居民', blessing: '伐木者', living: '节俭',
            attrs: ['2', '5', '7'], expect: { endurance: '24', hope: '13', parry: '17' },
            skills: { skill_awareness: 3, skill_hunting: 3, skill_healing: 2, skill_riddle: 1 },
            trait: '忠贞',
            virtue: '止血之歌', virtueStat: ['hope_val', '14']
        }
    ];

    for (const c of cases) {
        const storage = createSharedStorage();
        const tab = createTab(storage);
        const doc = tab.document;
        tab.setSelect('heroic_culture', c.culture);
        assert.equal(doc.getElementById('heroic_culture').value, c.culture, `${c.culture} selectable`);
        assert.equal(doc.getElementById('cultural_blessing').value, c.blessing, `${c.culture} blessing`);
        assert.equal(doc.getElementById('char_living_standard').value, c.living, `${c.culture} living standard`);

        tab.setInput('body_val', c.attrs[0], { focus: true, blur: true });
        tab.setInput('heart_val', c.attrs[1], { focus: true, blur: true });
        tab.setInput('wits_val', c.attrs[2], { focus: true, blur: true });
        assert.equal(doc.getElementById('endurance_val').textContent, c.expect.endurance, `${c.culture} endurance`);
        assert.equal(doc.getElementById('hope_val').textContent, c.expect.hope, `${c.culture} hope`);
        assert.equal(doc.getElementById('parry_val').textContent, c.expect.parry, `${c.culture} parry`);

        for (const [id, rank] of Object.entries(c.skills)) {
            assert.equal(doc.getElementById(id).querySelectorAll('input:checked').length, rank, `${c.culture} ${id}`);
        }

        const traitSelect = doc.getElementById('trait1_select');
        assert(traitSelect.options.some(o => o.value === c.trait), `${c.culture} offers trait ${c.trait}`);
        assert.equal(traitSelect.options.length, 9, `${c.culture} has 8 traits + placeholder`);
        tab.setSelect('trait1_select', c.trait);
        assert.notEqual(doc.getElementById('trait1_desc').textContent, '', `${c.culture} trait desc`);

        tab.setInput('wisdom', '2', { change: true });
        const vSel1 = doc.getElementById('virtue_select_1');
        const vSel1CulturalOpt = vSel1.options.find(o => o.value === c.virtue);
        assert(vSel1CulturalOpt && vSel1CulturalOpt.disabled, `${c.culture} locks ${c.virtue} at wisdom 1 slot`);
        const vSel = doc.getElementById('virtue_select_2');
        assert(vSel.options.some(o => o.value === c.virtue && !o.disabled), `${c.culture} offers virtue ${c.virtue} at wisdom 2+`);
        tab.setSelect('virtue_select_2', c.virtue);
        assert.equal(doc.getElementById(c.virtueStat[0]).textContent, c.virtueStat[1], `${c.culture} virtue bonus`);
        assert.notEqual(doc.getElementById('virtue_desc_2').innerText, '', `${c.culture} virtue desc`);

        tab.flushTimers();
        const exported = tab.exportJson();
        const tab2 = createTab(createSharedStorage());
        tab2.triggerImportText(JSON.stringify(exported));
        assert.equal(tab2.document.getElementById('heroic_culture').value, c.culture, `${c.culture} import culture`);
        assert.equal(tab2.document.getElementById('virtue_select_2').value, c.virtue, `${c.culture} import virtue`);
        assert.equal(tab2.document.getElementById(c.virtueStat[0]).textContent, c.virtueStat[1], `${c.culture} import stat`);
    }
});

// =========================================================================
// CR-10: Beorning's Spell (贝奥恩的魔咒) Bear Paw skill marks UI, limit & persistence
// =========================================================================
runTest('CR-10: Beorning\'s Spell activates bear paw marks on Strength skills (max 3), persists across wisdom/autosave/JSON, and cleans up on removal/reset', () => {
    const storage = createSharedStorage();
    const tab = createTab(storage);
    const doc = tab.document;

    const strengthCol = doc.getElementById('strength_skills_column');
    assert(strengthCol, 'Strength skills column should exist');
    assert.equal(strengthCol.classList.contains('beorning-spell-active'), false, 'Inactive by default');
    assert.equal(doc.getElementById('beorning_spell_badge'), null, 'Badge absent when virtue not selected');

    // Select Beornings + Wisdom 2 + Beorning's Spell (cultural virtues unlock at Wisdom 2+)
    tab.setSelect('heroic_culture', '贝奥恩一族');
    tab.setInput('wisdom', '2', { change: true });
    tab.setSelect('virtue_select_2', '贝奥恩的魔咒');

    assert.equal(strengthCol.classList.contains('beorning-spell-active'), true, 'Active when Beorning\'s Spell selected');
    const pawBadge = doc.getElementById('beorning_spell_badge');
    assert(pawBadge && pawBadge.hidden === false, 'Badge visible inside Beorning\'s Spell virtue slot');
    assert.equal(pawBadge.parentNode, doc.getElementById('virtue_select_2').closest('.info-item'), 'Badge mounted in active virtue slot');
    const pawButtons = strengthCol.querySelectorAll('.bear-paw-btn');
    assert.equal(pawButtons.length, 6, 'All 6 Strength skills have bear paw toggle buttons');
    assert.equal(doc.getElementById('beorning_spell_badge').querySelector('.beorning-spell-count').textContent, '0/3');

    const getPawBtn = (skillId) => pawButtons.find(btn => btn.dataset.skillId === skillId);

    // Stamp 3 Strength skills
    getPawBtn('skill_awe').click();
    getPawBtn('skill_athletics').click();
    getPawBtn('skill_hunting').click();

    assert.deepEqual(Array.from(tab.app.rewards.getBeorningSpellMarks()), ['skill_awe', 'skill_athletics', 'skill_hunting']);
    assert.equal(getPawBtn('skill_awe').getAttribute('aria-pressed'), 'true');
    assert.equal(getPawBtn('skill_awe').closest('.skill-item').classList.contains('has-bear-paw'), true);
    assert.equal(strengthCol.classList.contains('beorning-spell-full'), true);
    assert.equal(doc.getElementById('beorning_spell_badge').querySelector('.beorning-spell-count').textContent, '3/3');

    // Clicking a 4th unmarked Strength skill must not exceed 3
    getPawBtn('skill_song').click();
    assert.deepEqual(Array.from(tab.app.rewards.getBeorningSpellMarks()), ['skill_awe', 'skill_athletics', 'skill_hunting']);
    assert.equal(getPawBtn('skill_song').getAttribute('aria-pressed'), 'false');

    // Unmark one and mark another
    getPawBtn('skill_hunting').click();
    getPawBtn('skill_awareness').click();
    assert.deepEqual(Array.from(tab.app.rewards.getBeorningSpellMarks()), ['skill_awe', 'skill_athletics', 'skill_awareness']);

    // Raising Wisdom from 2 to 3 preserves bear paw marks
    tab.setInput('wisdom', '3', { change: true });
    assert.equal(doc.getElementById('virtue_select_2').value, '贝奥恩的魔咒');
    assert.deepEqual(Array.from(tab.app.rewards.getBeorningSpellMarks()), ['skill_awe', 'skill_athletics', 'skill_awareness']);

    // Autosave + reload preserves bear paw marks
    tab.flushTimers();
    const tabReloaded = createTab(storage);
    assert.equal(tabReloaded.document.getElementById('strength_skills_column').classList.contains('beorning-spell-active'), true);
    assert.deepEqual(Array.from(tabReloaded.app.rewards.getBeorningSpellMarks()), ['skill_awe', 'skill_athletics', 'skill_awareness']);

    // JSON export + import preserves bear paw marks
    const exported = tabReloaded.exportJson();
    assert.deepEqual(exported.beorningSpellMarks, ['skill_awe', 'skill_athletics', 'skill_awareness']);

    const tabImported = createTab(createSharedStorage());
    tabImported.triggerImportText(JSON.stringify(exported));
    assert.deepEqual(Array.from(tabImported.app.rewards.getBeorningSpellMarks()), ['skill_awe', 'skill_athletics', 'skill_awareness']);
    assert.equal(
        tabImported.document.getElementById('strength_skills_column').querySelectorAll('.bear-paw-btn[aria-pressed="true"]').length,
        3
    );

    // Invalid beorningSpellMarks type in JSON is rejected cleanly
    const badJson = { ...exported, beorningSpellMarks: 'not-an-array' };
    tabImported.triggerImportText(JSON.stringify(badJson));
    assert.deepEqual(Array.from(tabImported.app.rewards.getBeorningSpellMarks()), ['skill_awe', 'skill_athletics', 'skill_awareness'], 'Invalid JSON preserves previous marks');

    // Changing virtue away clears marks and hides UI
    tabImported.setSelect('virtue_select_2', '巨熊之友');
    assert.equal(tabImported.document.getElementById('strength_skills_column').classList.contains('beorning-spell-active'), false);
    assert.equal(tabImported.document.getElementById('beorning_spell_badge'), null, 'Badge removed after switching virtue away');
    assert.deepEqual(Array.from(tabImported.app.rewards.getBeorningSpellMarks()), []);
});

// =========================================================================
// CR-11: Core rulebook updated texts & backward-compatible legacy JSON migration
// =========================================================================
runTest('CR-11: Core rulebook blessings, calling features, rewards, virtues & legacy JSON alias migration work', () => {
    // 1. Verify updated cultural blessings & calling features
    const storage = createSharedStorage();
    const tab = createTab(storage);
    const doc = tab.document;

    tab.setSelect('heroic_culture', '巴德一族的人类');
    assert.equal(doc.getElementById('cultural_blessing').value, '刚毅之心');
    assert.equal(doc.getElementById('cultural_blessing_desc').textContent, '你的英勇检定都视作优势。');

    tab.setSelect('calling', '寻宝客');
    assert.equal(doc.getElementById('trait3_calling_feature').value, '飞贼');
    assert(doc.getElementById('trait3_desc').textContent.includes('进入被看守区域的手段'));

    tab.setSelect('heroic_culture', '北方的游民');
    assert(doc.getElementById('cultural_blessing_desc').textContent.includes('杜内丹人之训'));

    // 2. Verify legacy JSON import migrates renamed traits & virtues and preserves stat bonuses
    const dwarfLegacy = {
        char_name: '索林',
        heroic_culture: '都林一族的矮人',
        calling: '寻宝客',
        heart_val: '4',
        trait1_select: '内敛',
        wisdom: 4,
        virtues: ['不屈灵魂', '机敏', '破碎咒语', '矮人的战斧啊！']
    };
    tab.triggerImportText(JSON.stringify(dwarfLegacy));
    assert.equal(doc.getElementById('trait1_select').value, '隐秘', 'legacy trait 内敛 migrates to 隐秘');
    assert.notEqual(doc.getElementById('trait1_desc').textContent, '', 'migrated trait has description');
    assert.equal(doc.getElementById('trait3_calling_feature').value, '飞贼', 'calling feature updates to 飞贼');
    assert.equal(doc.getElementById('virtue_select_1').value, '机敏', 'general virtue swapped into wisdom 1 slot');
    assert.equal(doc.getElementById('virtue_select_2').value, '不屈精魄', 'legacy virtue 不屈灵魂 migrates to 不屈精魄');
    assert.equal(doc.getElementById('virtue_select_3').value, '未全古咒', 'legacy virtue 破碎咒语 migrates to 未全古咒');
    assert.equal(doc.getElementById('virtue_select_4').value, '“矮人的战斧啊！”', 'legacy virtue 矮人的战斧啊！ migrates');
    assert.equal(doc.getElementById('hope_val').textContent, '13', '不屈精魄 +1 hope bonus applied (4 + 8 + 1)');

    // 3. Verify remaining legacy virtue aliases across Bardings, Elves, Hobbits, Rangers
    const aliasChecks = [
        { culture: '巴德一族的人类', oldVirtue: '箭无虚发', newVirtue: '烈矢' },
        { culture: '林顿的精灵', oldVirtue: '旧时之忆', newVirtue: '旧日之忆' },
        { culture: '夏尔的霍比特人', oldVirtue: '销声匿迹', newVirtue: '天生善匿' },
        { culture: '夏尔的霍比特人', oldVirtue: '精确瞄准', newVirtue: '百发百中' },
        { culture: '北方的游民', oldVirtue: '王者威势', newVirtue: '王者威严' },
        { culture: '北方的游民', oldVirtue: '意志之力', newVirtue: '勇毅魂芒' }
    ];
    for (const check of aliasChecks) {
        const t = createTab(createSharedStorage());
        t.triggerImportText(JSON.stringify({
            char_name: 'AliasTest',
            heroic_culture: check.culture,
            wisdom: 2,
            virtues: [check.oldVirtue, '']
        }));
        assert.equal(t.document.getElementById('virtue_select_1').value, '', `${check.oldVirtue} moved out of wisdom 1 slot`);
        assert.equal(t.document.getElementById('virtue_select_2').value, check.newVirtue, `${check.oldVirtue} -> ${check.newVirtue}`);
        assert.notEqual(t.document.getElementById('virtue_desc_2').innerText, '', `${check.newVirtue} has description`);
    }
});

// =========================================================================
// CR-12: Broken Spells (未全古咒) Anvil marks across all 18 skills with rank >= 1 gate
// =========================================================================
runTest('CR-12: Broken Spells activates anvil marks across all 18 skills, enforces rank >= 1 & max 3, dynamically prunes rank-0 drops & persists', () => {
    const storage = createSharedStorage();
    const tab = createTab(storage);
    const doc = tab.document;

    const skillsSection = doc.getElementById('skills_section');
    assert(skillsSection, 'Skills section should exist');
    assert.equal(skillsSection.classList.contains('broken-spells-active'), false, 'Inactive by default');
    assert.equal(doc.getElementById('broken_spells_badge'), null, 'Badge absent when virtue not selected');

    // Select Durin's Folk + Wisdom 2 + 未全古咒 (cultural virtues unlock at Wisdom 2+)
    // Durin's Folk base ranks: awe=2, athletics=1, travel=3, search=3, explore=2, song=1, courtesy=1, riddle=2, craft=2, battle=1, lore=1
    // Rank 0 skills: enhearten=0, persuade=0, stealth=0, awareness=0, insight=0, hunting=0, healing=0
    tab.setSelect('heroic_culture', '都林一族的矮人');
    tab.setInput('wisdom', '2', { change: true });
    tab.setSelect('virtue_select_2', '未全古咒');

    assert.equal(skillsSection.classList.contains('broken-spells-active'), true, 'Active when 未全古咒 selected');
    const brokenBadge = doc.getElementById('broken_spells_badge');
    assert(brokenBadge && brokenBadge.hidden === false, 'Badge visible inside 未全古咒 virtue slot');
    assert.equal(brokenBadge.parentNode, doc.getElementById('virtue_select_2').closest('.info-item'), 'Badge mounted in active virtue slot');
    const anvilButtons = skillsSection.querySelectorAll('.anvil-mark-btn');
    assert.equal(anvilButtons.length, 18, 'All 18 skills have anvil toggle buttons');
    assert.equal(doc.getElementById('broken_spells_badge').querySelector('.broken-spells-count').textContent, '0/3');

    const getAnvilBtn = (skillId) => anvilButtons.find(btn => btn.dataset.skillId === skillId);

    // Rank 0 skill cannot be stamped
    const stealthBtn = getAnvilBtn('skill_stealth');
    assert.equal(stealthBtn.classList.contains('is-ineligible'), true, 'Rank 0 skill is marked ineligible');
    assert.equal(stealthBtn.getAttribute('aria-disabled'), 'true');
    stealthBtn.click();
    assert.deepEqual(Array.from(tab.app.rewards.getBrokenSpellMarks()), [], 'Clicking rank-0 skill does not stamp');
    assert.equal(stealthBtn.getAttribute('aria-pressed'), 'false');

    // Stamp 3 rank>=1 skills across all 3 columns (Strength: awe, Heart: travel, Wits: riddle)
    getAnvilBtn('skill_awe').click();
    getAnvilBtn('skill_travel').click();
    getAnvilBtn('skill_riddle').click();

    assert.deepEqual(Array.from(tab.app.rewards.getBrokenSpellMarks()), ['skill_awe', 'skill_travel', 'skill_riddle']);
    assert.equal(getAnvilBtn('skill_awe').getAttribute('aria-pressed'), 'true');
    assert.equal(getAnvilBtn('skill_travel').closest('.skill-item').classList.contains('has-anvil-mark'), true);
    assert.equal(skillsSection.classList.contains('broken-spells-full'), true);
    assert.equal(doc.getElementById('broken_spells_badge').querySelector('.broken-spells-count').textContent, '3/3');

    // 4th rank>=1 skill blocked at 3/3
    getAnvilBtn('skill_craft').click();
    assert.deepEqual(Array.from(tab.app.rewards.getBrokenSpellMarks()), ['skill_awe', 'skill_travel', 'skill_riddle']);
    assert.equal(getAnvilBtn('skill_craft').getAttribute('aria-pressed'), 'false');
    assert.equal(getAnvilBtn('skill_craft').classList.contains('is-at-limit'), true);

    // Lowering a stamped skill from rank 2 -> rank 1 keeps its anvil mark; rank 1 -> rank 0 prunes it!
    const aweCheckboxes = doc.getElementById('skill_awe').querySelectorAll('input[type="checkbox"]');
    aweCheckboxes[0].checked = false;
    aweCheckboxes[0].dispatchEvent(new FakeEvent('click', { bubbles: true }));
    assert.equal(doc.getElementById('skill_awe').querySelectorAll('input:checked').length, 1, 'skill_awe lowered from rank 2 to rank 1');
    assert.deepEqual(Array.from(tab.app.rewards.getBrokenSpellMarks()), ['skill_awe', 'skill_travel', 'skill_riddle'], 'rank 1 keeps mark');

    aweCheckboxes[0].checked = false;
    aweCheckboxes[0].dispatchEvent(new FakeEvent('click', { bubbles: true }));
    assert.equal(doc.getElementById('skill_awe').querySelectorAll('input:checked').length, 0, 'skill_awe dropped to rank 0');
    assert.deepEqual(Array.from(tab.app.rewards.getBrokenSpellMarks()), ['skill_travel', 'skill_riddle'], 'rank-0 drop pruned mark');
    assert.equal(getAnvilBtn('skill_awe').classList.contains('is-ineligible'), true);
    assert.equal(getAnvilBtn('skill_awe').getAttribute('aria-pressed'), 'false');
    assert.equal(doc.getElementById('broken_spells_badge').querySelector('.broken-spells-count').textContent, '2/3');

    // Raising a rank-0 skill (skill_stealth) to rank 1 dynamically unlocks it so it can be stamped!
    const stealthCheckboxes = doc.getElementById('skill_stealth').querySelectorAll('input[type="checkbox"]');
    stealthCheckboxes[0].checked = true;
    stealthCheckboxes[0].dispatchEvent(new FakeEvent('click', { bubbles: true }));
    assert.equal(getAnvilBtn('skill_stealth').classList.contains('is-ineligible'), false, 'rank-1 skill unlocked');
    getAnvilBtn('skill_stealth').click();
    assert.deepEqual(Array.from(tab.app.rewards.getBrokenSpellMarks()), ['skill_travel', 'skill_riddle', 'skill_stealth']);
    assert.equal(doc.getElementById('broken_spells_badge').querySelector('.broken-spells-count').textContent, '3/3');

    // Raising Wisdom preserves anvil marks
    tab.setInput('wisdom', '3', { change: true });
    assert.equal(doc.getElementById('virtue_select_2').value, '未全古咒');
    assert.deepEqual(Array.from(tab.app.rewards.getBrokenSpellMarks()), ['skill_travel', 'skill_riddle', 'skill_stealth']);

    // Autosave + reload preserves anvil marks (requires skill ranks to be restored before filtering!)
    tab.flushTimers();
    const tabReloaded = createTab(storage);
    assert.equal(tabReloaded.document.getElementById('skills_section').classList.contains('broken-spells-active'), true);
    assert.deepEqual(Array.from(tabReloaded.app.rewards.getBrokenSpellMarks()), ['skill_travel', 'skill_riddle', 'skill_stealth']);

    // JSON export + import preserves anvil marks
    const exported = tabReloaded.exportJson();
    assert.deepEqual(exported.brokenSpellMarks, ['skill_travel', 'skill_riddle', 'skill_stealth']);

    const tabImported = createTab(createSharedStorage());
    tabImported.triggerImportText(JSON.stringify(exported));
    assert.deepEqual(Array.from(tabImported.app.rewards.getBrokenSpellMarks()), ['skill_travel', 'skill_riddle', 'skill_stealth']);
    assert.equal(
        tabImported.document.getElementById('skills_section').querySelectorAll('.anvil-mark-btn[aria-pressed="true"]').length,
        3
    );

    // Hand-edited JSON marking a 0-rank skill filters out the invalid 0-rank mark on import
    const forgedZeroRankJson = { ...exported, brokenSpellMarks: ['skill_travel', 'skill_persuade', 'skill_riddle'] };
    const tabFiltered = createTab(createSharedStorage());
    tabFiltered.triggerImportText(JSON.stringify(forgedZeroRankJson));
    assert.deepEqual(Array.from(tabFiltered.app.rewards.getBrokenSpellMarks()), ['skill_travel', 'skill_riddle']);

    // Invalid brokenSpellMarks type in JSON is rejected cleanly
    const badJson = { ...exported, brokenSpellMarks: 'not-an-array' };
    tabImported.triggerImportText(JSON.stringify(badJson));
    assert.deepEqual(Array.from(tabImported.app.rewards.getBrokenSpellMarks()), ['skill_travel', 'skill_riddle', 'skill_stealth']);

    // Switching virtue away clears marks and hides UI
    tabImported.setSelect('virtue_select_2', '坚如磐石');
    assert.equal(tabImported.document.getElementById('skills_section').classList.contains('broken-spells-active'), false);
    assert.equal(tabImported.document.getElementById('broken_spells_badge'), null);
    assert.deepEqual(Array.from(tabImported.app.rewards.getBrokenSpellMarks()), []);
});

// =========================================================================
// CR-13: Wisdom 1 locks cultural virtues, optgroup grouping, legacy slot normalization & 调查 label
// =========================================================================
runTest('CR-13: Cultural virtues require Wisdom 2+, optgroups render properly, legacy saves normalize slot 1, and skill_search is labeled 调查', () => {
    const tab = createTab(createSharedStorage());
    const doc = tab.document;

    // 1. skill_search label is 调查
    const searchSkillItem = doc.getElementById('skill_search').closest('.skill-item');
    assert.equal(searchSkillItem.querySelector('.skill-name-label').textContent, '调查', 'skill_search label should be 调查');

    // 2. Wisdom 1 only allows general virtues and displays 仅通用 tag
    tab.setSelect('heroic_culture', '都林一族的矮人');
    tab.setInput('wisdom', '1', { change: true });
    const vSel1 = doc.getElementById('virtue_select_1');
    const slot1Item = vSel1.closest('.info-item');
    const slot1Tag = slot1Item.querySelector('.virtue-slot-tag');
    assert.equal(slot1Item.classList.contains('is-general-only'), true, 'Slot 1 marked is-general-only');
    assert.equal(slot1Tag.textContent, '仅通用', 'Slot 1 shows 仅通用 tag');
    assert.equal(slot1Tag.hidden, false, '仅通用 tag visible before selection');
    assert.equal(doc.getElementById('virtue_desc_1').dataset.virtueKind, 'locked', 'Empty slot 1 desc has locked meta');
    assert.equal(doc.getElementById('virtue_cultural_lock_slot'), null, 'No extra locked placeholder card rendered');

    const groups1 = vSel1.querySelectorAll('optgroup');
    assert.equal(groups1.length, 2, 'Slot 1 has general and cultural optgroups');
    assert.equal(groups1[0].label, '通用美德');
    assert.equal(groups1[0].disabled, false);
    assert.equal(groups1[1].label, '文化美德（智慧2级起可选）');
    assert.equal(groups1[1].disabled, true);

    // Attempting to select a cultural virtue in slot 1 resets to empty
    tab.setSelect('virtue_select_1', '未全古咒');
    assert.equal(vSel1.value, '', 'Cultural virtue rejected in slot 1');

    // Selecting a general virtue in slot 1 succeeds, hides 仅通用 tag, and updates eyebrow meta
    tab.setSelect('virtue_select_1', '自信');
    assert.equal(vSel1.value, '自信', 'General virtue allowed in slot 1');
    assert.equal(slot1Tag.hidden, true, '仅通用 tag hidden after selecting a virtue');
    assert.equal(slot1Item.classList.contains('has-virtue-selected'), true, 'Slot 1 marked has-virtue-selected');
    assert.equal(doc.getElementById('virtue_desc_1').dataset.virtueKind, 'general', 'Selected general virtue sets general meta');

    // Clearing slot 1 restores 仅通用 tag
    tab.setSelect('virtue_select_1', '');
    assert.equal(slot1Tag.hidden, false, '仅通用 tag restored when slot 1 cleared');
    tab.setSelect('virtue_select_1', '自信');

    // 3. Legacy JSON with Wisdom 1 + cultural virtue clears slot 1 and notifies user
    const t1 = createTab(createSharedStorage());
    t1.triggerImportText(JSON.stringify({
        char_name: 'LegacyW1',
        heroic_culture: '都林一族的矮人',
        wisdom: 1,
        virtues: ['坚如磐石']
    }));
    assert.equal(t1.document.getElementById('virtue_select_1').value, '', 'Legacy wisdom 1 cultural virtue cleared');
    const t1Banner = t1.document.getElementById('storage_status_banner');
    assert.equal(t1Banner.classList.contains('hidden'), false, 'Clearing legacy cultural virtue shows notice banner');
    assert.equal(t1Banner.dataset.kind, 'info', 'Virtue adjustment notice uses info kind');
    assert(t1Banner.querySelector('.storage-notice-text').textContent.includes('坚如磐石'), 'Notice names cleared virtue');

    // 4. Wisdom 2 unlocks cultural optgroup in slot 2 and keeps slot 1 general-only
    tab.setInput('wisdom', '2', { change: true });
    const vSel2 = doc.getElementById('virtue_select_2');
    const groups2 = vSel2.querySelectorAll('optgroup');
    assert.equal(groups2.length, 2, 'Slot 2 has general and cultural optgroups');
    assert.equal(groups2[1].label, '文化美德');
    assert.equal(groups2[1].disabled, false);
    tab.setSelect('virtue_select_2', '坚如磐石');
    assert.equal(vSel2.value, '坚如磐石', 'Cultural virtue allowed in slot 2');
    assert.equal(doc.getElementById('virtue_desc_2').dataset.virtueKind, 'cultural', 'Selected cultural virtue sets cultural meta');

    // 5. Wisdom 2 without culture selected shows disabled culture guidance optgroup
    const tNoCulture = createTab(createSharedStorage());
    tNoCulture.setInput('wisdom', '2', { change: true });
    const noCultureGroups = tNoCulture.document.getElementById('virtue_select_2').querySelectorAll('optgroup');
    assert.equal(noCultureGroups.length, 2, 'No-culture slot 2 still displays cultural guidance optgroup');
    assert.equal(noCultureGroups[1].disabled, true, 'No-culture cultural optgroup is disabled');
    assert(noCultureGroups[1].label.includes('请先选择英雄所属文化'), 'Guidance asks user to select culture');
});

runTest('CR-14: Multi-character roster supports creating, switching, duplicating, deleting, searching, and persisting characters', () => {
    const shared = createSharedStorage();
    const tab1 = createTab(shared);
    const doc1 = tab1.document;
    const app1 = tab1.window.TorCharacterApp;

    // 1. Fill first character (Aragorn)
    tab1.setInput('char_name', '阿拉贡', { change: true });
    tab1.setSelect('heroic_culture', '北方的游民');
    tab1.setSelect('calling', '守望者');
    tab1.setInput('body_val', '6', { change: true });
    tab1.setInput('heart_val', '5', { change: true });
    tab1.setInput('valour', '2', { change: true });
    tab1.flushTimers();

    assert.equal(doc1.getElementById('roster_bar_count').textContent, '1', 'Roster count is 1');
    assert(doc1.getElementById('roster_open_btn').title.includes('阿拉贡'), 'Roster button tooltip shows active character name');
    const firstId = app1.roster.getRosterState().activeId;

    // 2. Create a new character via the New Character button
    doc1.getElementById('roster_new_btn').click();
    assert.equal(doc1.getElementById('char_name').value, '', 'New character starts with blank name');
    assert.equal(doc1.getElementById('heroic_culture').value, '', 'New character starts with blank culture');
    assert.equal(doc1.getElementById('roster_bar_count').textContent, '2', 'Roster count increments to 2');

    // Fill second character (Frodo)
    tab1.setInput('char_name', '弗罗多', { change: true });
    tab1.setSelect('heroic_culture', '夏尔的霍比特人');
    tab1.setSelect('calling', '寻宝客');
    tab1.setInput('wisdom', '2', { change: true });
    tab1.flushTimers();

    assert(doc1.getElementById('roster_open_btn').title.includes('弗罗多'), 'Roster button tooltip updates to second character');
    const secondId = app1.roster.getRosterState().activeId;
    assert.notEqual(firstId, secondId, 'Second character has distinct ID');

    // 3. Open roster modal and verify cards
    doc1.getElementById('roster_open_btn').click();
    const modal = doc1.getElementById('characterRosterModal');
    assert.equal(modal.classList.contains('hidden'), false, 'Roster modal opens');
    assert.equal(doc1.getElementById('roster_search_wrap'), null, 'Roster search bar removed');
    assert.equal(doc1.getElementById('roster_card_list').querySelectorAll('.roster-card').length, 2, 'Modal renders 2 character cards');

    // 4. Switch back to Aragorn and verify all fields restore
    app1.roster.switchCharacter(firstId);
    assert.equal(modal.classList.contains('hidden'), true, 'Switching closes roster modal');
    assert.equal(doc1.getElementById('char_name').value, '阿拉贡', 'Switched back to Aragorn');
    assert.equal(doc1.getElementById('heroic_culture').value, '北方的游民', 'Aragorn culture restored');
    assert.equal(doc1.getElementById('calling').value, '守望者', 'Aragorn calling restored');
    assert.equal(doc1.getElementById('valour').value, '2', 'Aragorn valour restored');

    // 5. Duplicate Frodo & verify persistence across page reload
    const dupId = app1.roster.duplicateCharacter(secondId);
    assert.ok(dupId, 'Duplicate returns new character ID');
    assert.equal(app1.roster.getRosterState().characters.length, 3, 'Roster now has 3 characters');

    const tab2 = createTab(shared);
    const doc2 = tab2.document;
    const app2 = tab2.window.TorCharacterApp;
    assert.equal(doc2.getElementById('char_name').value, '阿拉贡', 'Active character persists across reload');
    assert.equal(doc2.getElementById('roster_bar_count').textContent, '3', 'All 3 characters persist across reload');

    // 6. Resetting current character preserves other saved characters
    doc2.getElementById('reset-btn').click();
    assert.equal(doc2.getElementById('char_name').value, '', 'Reset clears current sheet');
    assert.equal(app2.roster.getRosterState().characters.length, 3, 'Reset keeps other characters in roster');

    // 7. Delete duplicate and active character; auto-switches to remaining character
    app2.roster.deleteCharacter(dupId);
    assert.equal(app2.roster.getRosterState().characters.length, 2, 'Deleting non-active character reduces count to 2');

    app2.roster.deleteCharacter(firstId);
    assert.equal(app2.roster.getRosterState().characters.length, 1, 'Deleting active character leaves 1 character');
    assert.equal(doc2.getElementById('char_name').value, '弗罗多', 'Deleting active character switches to remaining Frodo');
    assert.equal(doc2.getElementById('heroic_culture').value, '夏尔的霍比特人', 'Remaining character culture loaded');
});

// =========================================================================
// CR-15: Roster cards display accurate endurance/hope max (including virtues & Toughness wisdom scaling)
//        and legacy JSON with creationBaseRanks still imports cleanly
// =========================================================================
runTest('CR-15: Roster cards show current/max endurance & hope with culture + virtue bonuses, and legacy creationBaseRanks imports cleanly', () => {
    const shared = createSharedStorage();
    const tab = createTab(shared);
    const doc = tab.document;

    // 1. Dwarf with Toughness (scales with Wisdom = 3 -> +3 endurance) + Confidence (+2 hope)
    tab.setInput('char_name', '索林', { change: true });
    tab.setSelect('heroic_culture', '都林一族的矮人'); // modifiers: endurance 22, hope 8
    tab.setInput('body_val', '5', { focus: true, blur: true });
    tab.setInput('heart_val', '4', { focus: true, blur: true });
    tab.setInput('wisdom', '3', { change: true });
    tab.setSelect('virtue_select_1', '顽强'); // max(2, wisdom=3) = +3 endurance -> 5 + 22 + 3 = 30
    tab.setSelect('virtue_select_2', '自信'); // +2 hope -> 4 + 8 + 2 = 14
    tab.setInput('current_endurance', '18', { change: true });
    tab.setInput('current_hope', '9', { change: true });
    tab.flushTimers();

    assert.equal(doc.getElementById('endurance_val').textContent, '30', 'Live sheet endurance max includes Toughness');
    assert.equal(doc.getElementById('hope_val').textContent, '14', 'Live sheet hope max includes Confidence');

    // 2. Create a second character with culture selected & current endurance knocked to 0
    doc.getElementById('roster_new_btn').click();
    tab.setInput('char_name', '巴德', { change: true });
    tab.setSelect('heroic_culture', '巴德一族的人类'); // modifiers: endurance 20, hope 8
    tab.setInput('body_val', '4', { focus: true, blur: true });
    tab.setInput('heart_val', '3', { focus: true, blur: true });
    tab.setInput('current_endurance', '0', { change: true });
    tab.setInput('current_hope', '', { change: true });
    tab.flushTimers();

    // 3. Create a third draft character with no culture selected
    doc.getElementById('roster_new_btn').click();
    tab.setInput('char_name', '草稿英雄', { change: true });
    tab.setInput('current_endurance', '7', { change: true });
    tab.flushTimers();

    // Open roster modal and inspect rendered stat chips
    doc.getElementById('roster_open_btn').click();
    const cards = doc.getElementById('roster_card_list').querySelectorAll('.roster-card');
    assert.equal(cards.length, 3, 'Three roster cards rendered');

    const getCardStats = (cardName) => {
        const card = cards.find(c => c.querySelector('.roster-card-name').textContent === cardName);
        assert(card, `Expected roster card for ${cardName}`);
        const stats = {};
        card.querySelectorAll('.roster-stat-chip').forEach(el => {
            const label = el.querySelector('.roster-stat-label').textContent;
            const val = el.querySelector('.roster-stat-val').textContent;
            stats[label] = val;
        });
        return stats;
    };

    const thorinStats = getCardStats('索林');
    assert.equal(thorinStats['耐力'], '18/30', 'Roster card endurance includes culture + Toughness scaling');
    assert.equal(thorinStats['希望'], '9/14', 'Roster card hope includes culture + Confidence');

    const bardStats = getCardStats('巴德');
    assert.equal(bardStats['耐力'], '0/24', 'Roster card preserves 0 current endurance with max');
    assert.equal(bardStats['希望'], '11/11', 'Roster card fills blank current hope with max');

    const draftStats = getCardStats('草稿英雄');
    assert.equal(draftStats['耐力'], '7', 'No-culture card falls back to current endurance without /max');
    assert.equal(draftStats['希望'], '0', 'No-culture card falls back to 0 without /max');

    // 4. Legacy JSON containing removed creationBaseRanks still imports cleanly and does not re-export it
    const legacyTab = createTab(createSharedStorage());
    legacyTab.triggerImportText(JSON.stringify({
        char_name: '旧版角色',
        heroic_culture: '林顿的精灵',
        body_val: '4',
        heart_val: '5',
        creationBaseRanks: { skill_lore: 3, prof_bows: 0 }
    }));
    assert.equal(legacyTab.document.getElementById('char_name').value, '旧版角色', 'Legacy JSON with creationBaseRanks imports');
    assert.equal(legacyTab.document.getElementById('endurance_val').textContent, '24', 'Legacy JSON derives endurance max');
    const reExported = legacyTab.exportJson();
    assert.equal(Object.prototype.hasOwnProperty.call(reExported, 'creationBaseRanks'), false, 'Re-export omits removed creationBaseRanks');
});

// =========================================================================
// CR-16: New-character 10-point creation guide auto-hides at 0, warns on overspend,
//        supports manual dismiss & permanently graduates on growth signals / legacy saves
// =========================================================================
runTest('CR-16: New-character creation points guide shows after culture select, hides at 0, warns on overspend, and graduates on dismiss/growth/legacy', () => {
    const clickRank = (doc, containerId, targetRank) => {
        const boxes = doc.getElementById(containerId).querySelectorAll('input[type="checkbox"]');
        const idx = targetRank - 1;
        boxes[idx].checked = !boxes[idx].checked;
        boxes[idx].dispatchEvent(new FakeEvent('click', { bubbles: true }));
    };

    const shared = createSharedStorage();
    const tab = createTab(shared);
    const doc = tab.document;
    const row = doc.getElementById('creation_points_row');
    const remainingEl = doc.getElementById('creation_points_remaining');
    const profBar = doc.getElementById('proficiency_hint_bar');
    const profRemaining = doc.getElementById('proficiency_remaining');
    const pairHint = doc.getElementById('proficiency_pair_hint');
    const freeProgress = doc.getElementById('proficiency_free_progress');
    assert.equal(profBar.hidden, true);
    const dismissBtn = doc.getElementById('creation_points_dismiss');
    assert(row && remainingEl && dismissBtn, 'Creation guide DOM nodes exist');
    const favouredBar = doc.getElementById('favoured_hint_bar');
    assert.equal(row.parentNode, favouredBar.parentNode, 'Points and favoured choices share the skills guide');

    // 1. Hidden on blank card before selecting culture
    assert.equal(row.classList.contains('creation-points-inactive'), true, 'Hidden before culture is selected');

    // 2. Selecting culture shows remaining 10
    tab.setSelect('heroic_culture', '巴德一族的人类'); // OR pair: prof_bows / prof_swords
    assert.equal(row.classList.contains('creation-points-inactive'), false, 'Visible after selecting culture');
    assert.equal(remainingEl.textContent, '10', 'Starts with 10 remaining points');
    assert.equal(row.classList.contains('creation-points-overspent'), false, 'Not overspent initially');

    // 3. Smooth cultural combat proficiency free allowance (rank 1 -> rank 2 -> +1 in other = always 0 spent)
    assert.equal(profBar.hidden, false);
    assert.equal(profRemaining.textContent, '剩余免费等级 3 / 3');
    assert.equal(freeProgress.textContent, '0/1 级');
    clickRank(doc, 'prof_axes', 1);
    assert.equal(freeProgress.textContent, '1/1 级', 'A non-pair rank uses the unrestricted allowance first');
    assert.equal(pairHint.textContent, '弓、剑二选一 0/2 级');
    clickRank(doc, 'prof_axes', 1);
    clickRank(doc, 'prof_bows', 1);
    assert.equal(pairHint.textContent, '弓、剑二选一 1/2 级');
    assert.equal(profRemaining.textContent, '剩余免费等级 2 / 3');
    clickRank(doc, 'prof_swords', 1);
    assert.equal(freeProgress.textContent, '1/1 级');
    assert.equal(pairHint.textContent, '弓、剑二选一 1/2 级', 'Two rank-1 choices do not complete the pair');
    clickRank(doc, 'prof_swords', 1);
    assert.equal(remainingEl.textContent, '10', 'Clicking cultural prof rank 1 does not charge points');
    clickRank(doc, 'prof_bows', 2);
    assert.equal(profRemaining.textContent, '剩余免费等级 1 / 3');
    assert.equal(freeProgress.textContent, '0/1 级');
    clickRank(doc, 'prof_bows', 3);
    assert.equal(profBar.hidden, true, 'All three free ranks on one weapon match the existing point calculation');
    clickRank(doc, 'prof_bows', 3);
    assert.equal(profBar.hidden, false, 'Undo restores the proficiency guide');
    assert.equal(remainingEl.textContent, '10', 'Clicking cultural prof rank 2 stays free');
    clickRank(doc, 'prof_swords', 1);
    assert.equal(profBar.hidden, true);
    assert.equal(remainingEl.textContent, '10', 'Adding +1 cultural pick stays free');

    // Upgrading primary prof from 2 -> 3 costs 6 (remaining 4)
    clickRank(doc, 'prof_bows', 3);
    assert.equal(remainingEl.textContent, '4', 'Upgrading prof 2->3 costs 6 (4 remaining)');

    // Spending 4 more points: skill_awareness (base 0) -> 1 (1) -> 2 (+2 = 3), skill_stealth (base 0) -> 1 (+1 = 4) => remaining 0
    clickRank(doc, 'skill_awareness', 2);
    assert.equal(remainingEl.textContent, '1', 'Raising 0->2 skill costs 3 (1 remaining)');
    clickRank(doc, 'skill_stealth', 1);
    assert.equal(remainingEl.textContent, '0', 'Exact 10 spent reaches 0 remaining');
    assert.equal(row.classList.contains('creation-points-inactive'), true, 'Guide auto-hides when remaining === 0');
    assert.equal(favouredBar.hidden, false, 'Spending all points leaves pending specializations visible');

    // 4. Unchecking a rank while still in creation re-shows the guide
    clickRank(doc, 'skill_stealth', 1);
    assert.equal(row.classList.contains('creation-points-inactive'), false, 'Guide reappears if points freed during creation');
    assert.equal(remainingEl.textContent, '1', 'Remaining returns to 1');

    // 5. Overspending shows crimson warning
    clickRank(doc, 'skill_stealth', 2); // costs 1+2=3 -> spent 12 -> remaining -2
    assert.equal(row.classList.contains('creation-points-inactive'), false, 'Guide stays visible on overspend');
    assert.equal(row.classList.contains('creation-points-overspent'), true, 'Overspend adds crimson warning class');
    assert.equal(remainingEl.textContent, '-2', 'Shows negative remaining on overspend');

    // 6. Manual dismiss via × hides guide and persists across reload
    dismissBtn.click();
    tab.flushTimers();
    assert.equal(row.classList.contains('creation-points-inactive'), true, 'Dismiss button hides guide');
    const reloaded = createTab(shared);
    assert.equal(reloaded.document.getElementById('creation_points_row').classList.contains('creation-points-inactive'), true, 'Dismissed state persists across reload');

    // 7. Growth signal (skill_points > 0 then back to 0) permanently graduates guide (never flashes red)
    const growthTab = createTab(createSharedStorage());
    const gDoc = growthTab.document;
    const gRow = gDoc.getElementById('creation_points_row');
    growthTab.setSelect('heroic_culture', '夏尔的霍比特人');
    assert.equal(gRow.classList.contains('creation-points-inactive'), false, 'Guide visible on fresh Hobbit');
    growthTab.setInput('skill_points', '3', { change: true });
    assert.equal(gRow.classList.contains('creation-points-inactive'), true, 'Guide hides when skill_points > 0');
    // Spend points beyond 10 and set skill_points back to 0
    clickRank(gDoc, 'skill_awe', 4); // base 0 -> 4 costs 1+2+3+5 = 11 (> 10)
    growthTab.setInput('skill_points', '0', { change: true });
    assert.equal(gRow.classList.contains('creation-points-inactive'), true, 'Guide stays permanently hidden after skill_points returns to 0');
    assert.equal(gRow.classList.contains('creation-points-overspent'), false, 'No overspend warning for graduated character');

    // 8. Valour/Wisdom >= 2 also graduates guide
    const valourTab = createTab(createSharedStorage());
    valourTab.setSelect('heroic_culture', '北方的游民');
    assert.equal(valourTab.document.getElementById('creation_points_row').classList.contains('creation-points-inactive'), false);
    valourTab.setInput('valour', '2', { change: true });
    assert.equal(valourTab.document.getElementById('creation_points_row').classList.contains('creation-points-inactive'), true, 'Valour >= 2 graduates guide');

    // 9. Legacy save without creationGuideDone that already spent >= 10 points does not flash red
    const legacyTab = createTab(createSharedStorage());
    legacyTab.triggerImportText(JSON.stringify({
        char_name: '老兵',
        heroic_culture: '布理的人类',
        skill_points: '0',
        valour: '1',
        wisdom: '1',
        skill_awe: 4 // base 0 -> 4 costs 11
    }));
    assert.equal(legacyTab.document.getElementById('creation_points_row').classList.contains('creation-points-inactive'), true, 'Legacy save with >=10 spent does not show overspend bar');

    // 10. Resetting sheet and picking a new culture re-enables the guide
    legacyTab.document.getElementById('reset-btn').click();
    assert.equal(legacyTab.document.getElementById('creation_points_row').classList.contains('creation-points-inactive'), true, 'Hidden after reset');
    legacyTab.setSelect('heroic_culture', '林顿的精灵');
    assert.equal(legacyTab.document.getElementById('creation_points_row').classList.contains('creation-points-inactive'), false, 'Guide re-enables for newly created character after reset');
});

// =========================================================================
// CR-17: Cultural combat proficiency (.prof-or-hint) and cultural favoured skill (.spec-or-hint)
//        two-choice hints match all 9 rulebook cultures, clear on selection, and hide on graduation
// =========================================================================
runTest('CR-17: Cultural .prof-or-hint and .spec-or-hint cover all 9 cultures, clear on choice, reset on culture switch, and hide on graduation', () => {
    const expectedPairs = [
        ['巴德一族的人类', ['prof_bows', 'prof_swords'], ['spec_athletics', 'spec_enhearten']],
        ['都林一族的矮人', ['prof_axes', 'prof_swords'], ['spec_craft', 'spec_travel']],
        ['林顿的精灵', ['prof_bows', 'prof_spears'], ['spec_song', 'spec_lore']],
        ['夏尔的霍比特人', ['prof_bows', 'prof_swords'], ['spec_courtesy', 'spec_stealth']],
        ['布理的人类', ['prof_axes', 'prof_spears'], ['spec_insight', 'spec_riddle']],
        ['北方的游民', ['prof_spears', 'prof_swords'], ['spec_hunting', 'spec_lore']],
        ['贝奥恩一族', ['prof_axes', 'prof_spears'], ['spec_athletics', 'spec_search']],
        ['黑森林的精灵', ['prof_bows', 'prof_spears'], ['spec_awareness', 'spec_stealth']],
        ['大荒野的林中居民', ['prof_axes', 'prof_bows'], ['spec_hunting', 'spec_healing']]
    ];

    const shared = createSharedStorage();
    const tab = createTab(shared);
    const doc = tab.document;

    // 1. Verify all 9 cultures highlight their exact prof-or-hint and spec-or-hint pairs
    for (const [culture, profPair, specPair] of expectedPairs) {
        tab.setSelect('heroic_culture', culture);
        const hintedProfs = doc.querySelectorAll('.prof-or-hint').map(el => el.id).sort();
        assert.deepEqual(hintedProfs, [...profPair].sort(), `${culture} prof-or-hint pair`);
        const weapons = { prof_axes: '斧', prof_bows: '弓', prof_spears: '矛', prof_swords: '剑' };
        assert.equal(doc.getElementById('proficiency_hint_bar').hidden, false);
        assert.equal(doc.getElementById('proficiency_pair_hint').textContent, `${profPair.map(id => weapons[id]).join('、')}二选一 0/2 级`);

        const hintedSpecs = doc.querySelectorAll('.specialization-container.spec-or-hint input').map(el => el.id).sort();
        assert.deepEqual(hintedSpecs, [...specPair].sort(), `${culture} spec-or-hint pair`);
    }

    // 2. Selecting one cultural favoured skill clears spec-or-hint; unchecking re-shows it
    tab.setSelect('heroic_culture', '林顿的精灵'); // spec_song / spec_lore, prof_bows / prof_spears
    const songSpec = doc.getElementById('spec_song');
    songSpec.checked = true;
    songSpec.dispatchEvent(new FakeEvent('change', { bubbles: true }));
    assert.equal(doc.querySelectorAll('.spec-or-hint').length, 0, 'Checking spec_song clears spec-or-hint');

    songSpec.checked = false;
    songSpec.dispatchEvent(new FakeEvent('change', { bubbles: true }));
    assert.equal(doc.querySelectorAll('.spec-or-hint').length, 2, 'Unchecking spec_song during creation re-shows spec-or-hint');

    // 3. Checking spec_lore then switching culture clears old spec_lore and shows new culture's spec-or-hint
    const loreSpec = doc.getElementById('spec_lore');
    loreSpec.checked = true;
    loreSpec.dispatchEvent(new FakeEvent('change', { bubbles: true }));
    tab.setSelect('heroic_culture', '贝奥恩一族');
    assert.equal(loreSpec.checked, false, 'Switching culture manually clears previous specialization');
    assert.deepEqual(
        doc.querySelectorAll('.specialization-container.spec-or-hint input').map(el => el.id).sort(),
        ['spec_athletics', 'spec_search'],
        'New culture highlights Beorning favoured skills'
    );

    // 4. Raising one cultural combat proficiency to rank 2 clears prof-or-hint
    const axesBoxes = doc.getElementById('prof_axes').querySelectorAll('input[type="checkbox"]');
    axesBoxes[0].checked = true;
    axesBoxes[0].dispatchEvent(new FakeEvent('click', { bubbles: true }));
    assert.equal(doc.querySelectorAll('.prof-or-hint').length, 2, 'Rank 1 keeps prof-or-hint until rank 2 is chosen');
    axesBoxes[1].checked = true;
    axesBoxes[1].dispatchEvent(new FakeEvent('click', { bubbles: true }));
    assert.equal(doc.querySelectorAll('.prof-or-hint').length, 0, 'Rank 2 clears prof-or-hint');

    // 5. Dismissing creation guide or hitting growth signal hides both prof-or-hint and spec-or-hint
    tab.setSelect('heroic_culture', '夏尔的霍比特人');
    assert.equal(doc.querySelectorAll('.prof-or-hint').length, 2, 'Hobbit prof-or-hint active');
    assert.equal(doc.querySelectorAll('.spec-or-hint').length, 2, 'Hobbit spec-or-hint active');
    doc.getElementById('creation_points_dismiss').click();
    assert.equal(doc.querySelectorAll('.prof-or-hint').length, 0, 'Dismissing guide hides prof-or-hint');
    assert.equal(doc.getElementById('proficiency_hint_bar').hidden, true);
    assert.equal(doc.querySelectorAll('.spec-or-hint').length, 0, 'Dismissing guide hides spec-or-hint');

    // 6. Growth signal (valour >= 2) also hides both hints
    const growthTab = createTab(createSharedStorage());
    growthTab.setSelect('heroic_culture', '北方的游民');
    assert.equal(growthTab.document.querySelectorAll('.prof-or-hint').length, 2);
    assert.equal(growthTab.document.querySelectorAll('.spec-or-hint').length, 2);
    growthTab.setInput('valour', '2', { change: true });
    assert.equal(growthTab.document.querySelectorAll('.prof-or-hint').length, 0, 'Valour >= 2 hides prof-or-hint');
    assert.equal(growthTab.document.getElementById('proficiency_hint_bar').hidden, true);
    assert.equal(growthTab.document.querySelectorAll('.spec-or-hint').length, 0, 'Valour >= 2 hides spec-or-hint');
});

// =========================================================================
// CR-18: Roster "export all" bundles every character into one JSON file and the bundle
//        re-imports as new characters (order preserved, invalid entries skipped)
// =========================================================================
runTest('CR-18: Roster export-all bundles every character into one JSON and re-imports as new characters', () => {
    const shared = createSharedStorage();
    const tab = createTab(shared);
    const doc = tab.document;
    const app = tab.window.TorCharacterApp;

    tab.setInput('char_name', '阿拉贡', { change: true });
    tab.setSelect('heroic_culture', '北方的游民');
    tab.flushTimers();
    doc.getElementById('roster_new_btn').click();
    tab.setInput('char_name', '弗罗多', { change: true });
    tab.setSelect('heroic_culture', '夏尔的霍比特人');
    tab.setInput('valour', '2', { change: true });
    // Do not flush timers: export must still capture the unsaved active sheet

    const bundle = tab.captureExport(() => doc.getElementById('roster_modal_export_all_btn').click());
    assert.equal(bundle.format, 'tor-character-roster', 'Bundle format marker');
    assert.equal(bundle.version, 1);
    assert.equal(bundle.count, 2, 'Bundle count');
    assert.equal(bundle.characters.length, 2, 'Bundle contains all characters');
    assert.deepEqual(bundle.characters.map(c => c.char_name), ['弗罗多', '阿拉贡'], 'Bundle keeps roster order');
    assert.equal(bundle.characters[0].valour, '2', 'Active unsaved edits are included');
    assert.equal(bundle.activeIndex, 0);
    assert.ok(app.roster.isRosterBundle(bundle));

    // Single-sheet loader refuses the bundle with a helpful message, leaving the sheet untouched
    tab.triggerImportText(JSON.stringify(bundle));
    assert(tab.alerts.some(a => a.includes('导入为新人物')), 'Bottom loader points to roster import');
    assert.equal(doc.getElementById('char_name').value, '弗罗多', 'Sheet untouched by bundle in single loader');

    // Import bundle into a fresh browser (plus one invalid entry)
    const tab2 = createTab(createSharedStorage());
    const app2 = tab2.window.TorCharacterApp;
    tab2.setInput('char_name', '甘道夫', { change: true });
    tab2.flushTimers();
    const withInvalid = { ...bundle, characters: [...bundle.characters, 'broken'] };
    tab2.triggerFileText(() => app2.roster.importAsNewCharacter(), JSON.stringify(withInvalid));
    const names = app2.roster.getRosterState().characters.map(c => c.summary.displayName);
    assert.equal(names.length, 3, 'Two imported + one existing');
    assert(names[0].includes('弗罗多') && names[1].includes('阿拉贡') && names[2].includes('甘道夫'), `Imported order preserved: ${names.join(',')}`);
    assert.equal(tab2.document.getElementById('char_name').value, '弗罗多', 'First bundled character becomes active');
    assert.equal(tab2.document.getElementById('heroic_culture').value, '夏尔的霍比特人');
    assert(tab2.alerts.some(a => a.includes('1 位')), 'Skipped invalid entry is reported');

    // Existing character data was preserved
    app2.roster.switchCharacter(app2.roster.getRosterState().characters[2].id);
    assert.equal(tab2.document.getElementById('char_name').value, '甘道夫', 'Existing character preserved');
});

// =========================================================================
// CR-19: Core status auto-linking (Weary & Miserable) with manual override & persistence
// =========================================================================
runTest('CR-19: Weary and Miserable auto-check at thresholds, highlight, honor manual overrides & persist cleanly', () => {
    const shared = createSharedStorage();
    const tab = createTab(shared);
    const doc = tab.document;

    const wearyCb = doc.getElementById('status_weary');
    const miserableCb = doc.getElementById('status_miserable');
    const wearyTile = doc.getElementById('status_weary_tile');
    const miserableTile = doc.getElementById('status_miserable_tile');

    // 1. Blank sheet (max = 0) does NOT auto-trigger
    assert.equal(wearyCb.checked, false, 'Blank card does not trigger weary');
    assert.equal(miserableCb.checked, false, 'Blank card does not trigger miserable');
    assert.equal(doc.getElementById('status_weary_pill'), null, 'Weary threshold pill removed');
    assert.equal(doc.getElementById('status_miserable_pill'), null, 'Miserable threshold pill removed');

    // 2. Setup Barding (endurance +20, hope +8) with Body 5 (max 25), Heart 4 (max 12)
    tab.setSelect('heroic_culture', '巴德一族的人类');
    tab.setInput('body_val', '5', { focus: true, blur: true });
    tab.setInput('heart_val', '4', { focus: true, blur: true });
    assert.equal(doc.getElementById('endurance_val').textContent, '25');
    assert.equal(doc.getElementById('hope_val').textContent, '12');

    // Add armor (load 9) + fatigue 10 => threshold 19
    tab.app.gear.setProtectiveGearSlotData('armor', { name: '链甲衫', value: '3d', load: '9', notes: '链甲' });
    tab.app.gear.updateTotalLoad();
    tab.setInput('fatigue_val', '10', { change: true });
    assert.equal(doc.getElementById('load_val').value, '9');
    assert.equal(wearyCb.checked, false, 'Endurance 25 > 19 not weary');

    // 3. Drop endurance to 19 => auto-checks weary with highlight
    tab.setInput('current_endurance', '19', { change: true });
    assert.equal(wearyCb.checked, true, 'Endurance 19 <= 19 auto-checks weary');
    assert.equal(wearyTile.classList.contains('is-auto-triggered'), true, 'Weary tile highlighted');
    assert.equal(doc.getElementById('endurance_status_box').classList.contains('is-condition-active'), true);

    // 4. Heal endurance to 20 => auto-unchecks weary
    tab.setInput('current_endurance', '20', { change: true });
    assert.equal(wearyCb.checked, false, 'Healing above threshold auto-clears weary');
    assert.equal(wearyTile.classList.contains('is-auto-triggered'), false);

    // 5. Manual check while safe is preserved across safe edits
    wearyCb.checked = true;
    wearyCb.dispatchEvent(new FakeEvent('change', { bubbles: true }));
    tab.setInput('current_endurance', '22', { change: true });
    assert.equal(wearyCb.checked, true, 'Manual weary check while safe stays checked');
    // Reset manual check
    wearyCb.checked = false;
    wearyCb.dispatchEvent(new FakeEvent('change', { bubbles: true }));

    // 6. Trigger weary, then manually uncheck => override respected while still <= threshold
    tab.setInput('current_endurance', '18', { change: true });
    assert.equal(wearyCb.checked, true, 'Auto-checked again at 18');
    wearyCb.checked = false;
    wearyCb.dispatchEvent(new FakeEvent('change', { bubbles: true }));
    assert.equal(wearyTile.classList.contains('is-threshold-overridden'), true, 'Shows overridden visual cue');
    tab.setInput('current_endurance', '16', { change: true });
    assert.equal(wearyCb.checked, false, 'Manual uncheck override respected while still triggered');
    // Heal above threshold then re-enter => auto-checks again
    tab.setInput('current_endurance', '21', { change: true });
    tab.setInput('current_endurance', '15', { change: true });
    assert.equal(wearyCb.checked, true, 'Re-crossing threshold re-activates auto-check');

    // 7. Miserable auto-check: shadow 3 + scars 2 = 5
    tab.setInput('shadow_val', '3', { change: true });
    tab.setInput('shadow_scar_val', '2', { change: true });
    assert.equal(miserableCb.checked, false, 'Hope 12 > 5 not miserable');
    tab.setInput('current_hope', '5', { change: true });
    assert.equal(miserableCb.checked, true, 'Hope 5 <= 5 auto-checks miserable');
    assert.equal(miserableTile.classList.contains('is-auto-triggered'), true);
    tab.setInput('current_hope', '6', { change: true });
    assert.equal(miserableCb.checked, false, 'Hope 6 > 5 auto-clears miserable');

    // 8. Restoring saved JSON with explicit unchecked status while at threshold honors saved value
    const exported = tab.exportJson();
    exported.current_endurance = '10';
    exported.status_weary = false;
    const restoredTab = createTab(createSharedStorage());
    restoredTab.triggerImportText(JSON.stringify(exported));
    assert.equal(restoredTab.document.getElementById('status_weary').checked, false, 'Restore preserves saved unchecked state');
    assert.equal(restoredTab.document.getElementById('status_weary_tile').classList.contains('is-threshold-overridden'), true);
});

// =========================================================================
// CR-20: General Virtue「巧技」(Prowess of the Age) TN - 1 & reverse TN calculation
// =========================================================================
runTest('CR-20: Prowess of the Age renders inline attribute picker, adjusts TN - 1, supports reverse TN edit & persists', () => {
    const shared = createSharedStorage();
    const tab = createTab(shared);
    const doc = tab.document;

    tab.setSelect('heroic_culture', '北方的游民');
    tab.setInput('body_val', '5', { focus: true, blur: true });
    tab.setInput('heart_val', '4', { focus: true, blur: true });
    tab.setInput('wits_val', '3', { focus: true, blur: true });
    assert.equal(doc.getElementById('body_tn').value, '15');
    assert.equal(doc.getElementById('heart_tn').value, '16');
    assert.equal(doc.getElementById('wits_tn').value, '17');

    // Select Wisdom 1 + 巧技
    tab.setInput('wisdom', '1', { change: true });
    tab.setSelect('virtue_select_1', '巧技');
    const picker = doc.getElementById('prowess_attr_picker');
    assert(picker && picker.hidden === false, 'Prowess attribute picker appears');
    const btns = picker.querySelectorAll('.prowess-attr-btn');
    assert.equal(btns.length, 3, 'Three attribute buttons rendered');

    // Click Body -1
    btns.find(b => b.dataset.attr === 'body').click();
    assert.equal(doc.getElementById('body_tn').value, '14', 'Body TN reduced by 1 (20 - 5 - 1 = 14)');
    assert.equal(doc.getElementById('heart_tn').value, '16', 'Heart TN unchanged');
    assert.equal(doc.getElementById('body_tn_prowess_badge').hidden, false, 'Body -1 badge shown');

    // Reverse-edit Body TN to 13 => Body Val becomes 6 (20 - 1 - 13)
    tab.setInput('body_tn', '13', { focus: true, blur: true });
    assert.equal(doc.getElementById('body_val').value, '6', 'Reverse TN accounts for Prowess -1');
    assert.equal(doc.getElementById('body_tn').value, '13');

    // Switch game mode to Easy (18) => Body TN becomes 18 - 6 - 1 = 11
    const easyRadio = doc.getElementById('mode_easy');
    easyRadio.checked = true;
    easyRadio.dispatchEvent(new FakeEvent('change', { bubbles: true }));
    assert.equal(doc.getElementById('body_tn').value, '11', 'Easy mode preserves Prowess -1');

    // Autosave + reload & JSON export/import round-trip
    tab.flushTimers();
    const reloaded = createTab(shared);
    assert.equal(reloaded.app.rewards.getProwessAttribute(), 'body', 'Reload restores prowessAttribute');
    assert.equal(reloaded.document.getElementById('body_tn').value, '11', 'Reload keeps Body TN - 1');
    assert.equal(reloaded.document.getElementById('body_tn_prowess_badge').hidden, false);

    const exported = reloaded.exportJson();
    assert.equal(exported.prowessAttribute, 'body');
    const imported = createTab(createSharedStorage());
    imported.triggerImportText(JSON.stringify(exported));
    assert.equal(imported.document.getElementById('body_tn').value, '11');

    // Replacing 巧技 restores TN and removes picker & badge
    imported.setSelect('virtue_select_1', '自信');
    assert.equal(imported.document.getElementById('prowess_attr_picker'), null);
    assert.equal(imported.document.getElementById('body_tn').value, '12', 'Removing 巧技 restores TN (18 - 6 = 12)');
    assert.equal(imported.document.getElementById('body_tn_prowess_badge').hidden, true);
});

// =========================================================================
// CR-21: Calling Shadow Path, Calling favoured skill hints (3-choose-2 & overlap), Champion Enemy Lore
// =========================================================================
runTest('CR-21: Dwarf Messenger counts Travel once and offers either remaining specialization', () => {
    const tab = createTab(createSharedStorage());
    const doc = tab.document;
    tab.setSelect('heroic_culture', '都林一族的矮人');
    tab.setSelect('calling', '信使');
    const bar = doc.getElementById('favoured_hint_bar');
    const check = (id, checked = true) => {
        const skill = doc.getElementById(id);
        skill.checked = checked;
        skill.dispatchEvent(new FakeEvent('change', { bubbles: true }));
    };
    const chip = group => bar.querySelector('.is-' + group)?.textContent;
    assert.match(chip('culture'), /文化专精 0\/1/);
    assert.match(chip('calling'), /呼召专精 0\/2/);

    check('spec_travel');
    assert.equal(bar.querySelector('.favoured-hint-prefix').textContent, '专精 1/3');
    assert.match(bar.querySelector('.favoured-hint-overlap').textContent, /旅行只计一次，再选 2 项/);
    assert.equal(chip('culture'), '文化专精（手艺）');
    assert.equal(chip('calling'), '呼召专精（礼仪、歌唱）');

    check('spec_courtesy');
    assert.equal(bar.querySelector('.favoured-hint-prefix').textContent, '专精 2/3');
    assert.match(bar.querySelector('.favoured-hint-overlap').textContent, /旅行只计一次，再选 1 项/);
    assert.match(bar.querySelector('.favoured-hint-options').textContent, /或/);
    assert.equal(chip('culture'), '文化专精（手艺）');
    assert.equal(chip('calling'), '呼召专精（歌唱）');
    assert.deepEqual(doc.querySelectorAll('.specialization-container.spec-or-hint input').map(el => el.id), ['spec_craft']);
    assert.deepEqual(doc.querySelectorAll('.specialization-container.spec-calling-hint input').map(el => el.id), ['spec_song']);

    check('spec_craft');
    assert.equal(bar.hidden, true);
    check('spec_craft', false);
    assert.equal(bar.hidden, false);
    check('spec_song');
    assert.equal(bar.hidden, true);
    check('spec_travel', false);
    assert.match(chip('culture'), /文化专精 0\/1/);
    assert.equal(chip('calling'), undefined);
});

runTest('CR-21: Calling auto-fills shadow path (preserving custom text), highlights 3-of-2 favoured skills with overlap, and supports Champion Enemy Lore', () => {
    const shared = createSharedStorage();
    const tab = createTab(shared);
    const doc = tab.document;

    // 1. Select Captain => shadow path auto-fills & 3 calling favoured skills highlighted
    tab.setSelect('calling', '领袖');
    assert.equal(doc.getElementById('shadow_path').value, '权力的诱惑');
    assert.deepEqual(
        doc.querySelectorAll('.specialization-container.spec-calling-hint input').map(el => el.id).sort(),
        ['spec_battle', 'spec_enhearten', 'spec_persuade']
    );
    assert.equal(doc.getElementById('favoured_hint_bar').hidden, false);

    // 2. Switch to Champion => shadow path updates, enemy lore dropdown shown
    tab.setSelect('calling', '勇士');
    assert.equal(doc.getElementById('shadow_path').value, '复仇的诅咒');
    const enemySelect = doc.getElementById('champion_enemy_lore');
    assert.equal(enemySelect.hidden, false, 'Enemy lore dropdown visible for Champion');
    assert.equal(doc.getElementById('trait3_calling_feature').value, '宿敌知识');

    tab.setSelect('champion_enemy_lore', '奥克');
    assert.equal(doc.getElementById('trait3_calling_feature').value, '宿敌知识');

    // 3. Autosave + reload & JSON export/import preserves Champion Enemy Lore
    tab.flushTimers();
    const reloaded = createTab(shared);
    assert.equal(reloaded.document.getElementById('champion_enemy_lore').hidden, false);
    assert.equal(reloaded.document.getElementById('champion_enemy_lore').value, '奥克');
    assert.equal(reloaded.document.getElementById('trait3_calling_feature').value, '宿敌知识');

    // 4. Overlap test: Barding (spec_athletics, spec_enhearten) + Captain (spec_battle, spec_enhearten, spec_persuade)
    const overlapTab = createTab(createSharedStorage());
    const oDoc = overlapTab.document;
    overlapTab.setSelect('heroic_culture', '巴德一族的人类');
    overlapTab.setSelect('calling', '领袖');
    // Check overlap skill spec_enhearten + spec_battle (union count = 2 < 3)
    const enh = oDoc.getElementById('spec_enhearten');
    const bat = oDoc.getElementById('spec_battle');
    const per = oDoc.getElementById('spec_persuade');
    enh.checked = true;
    enh.dispatchEvent(new FakeEvent('change', { bubbles: true }));
    bat.checked = true;
    bat.dispatchEvent(new FakeEvent('change', { bubbles: true }));
    // Still need 1 more skill from either culture (spec_athletics) or calling (spec_persuade)
    assert.deepEqual(
        oDoc.querySelectorAll('.specialization-container.spec-or-hint input').map(el => el.id),
        ['spec_athletics'],
        'Culture overlap hint remains on spec_athletics until 3rd skill picked'
    );
    assert.deepEqual(
        oDoc.querySelectorAll('.specialization-container.spec-calling-hint input').map(el => el.id),
        ['spec_persuade'],
        'Calling overlap hint remains on spec_persuade until 3rd skill picked'
    );
    per.checked = true;
    per.dispatchEvent(new FakeEvent('change', { bubbles: true }));
    assert.equal(oDoc.querySelectorAll('.spec-or-hint').length, 0, 'Culture hints clear at 3 total');
    assert.equal(oDoc.querySelectorAll('.spec-calling-hint').length, 0, 'Calling hints clear at 3 total');
    assert.equal(oDoc.getElementById('favoured_hint_bar').hidden, true);
    assert.equal(oDoc.getElementById('creation_points_row').classList.contains('creation-points-inactive'), false,
        'Completing specializations leaves unspent creation points visible');

    // 5. Custom shadow path text is NOT overwritten when switching calling
    overlapTab.setInput('shadow_path', '自定黑暗宿命', { change: true });
    overlapTab.setSelect('calling', '学者');
    assert.equal(oDoc.getElementById('shadow_path').value, '自定黑暗宿命', 'Custom shadow path preserved');
    assert.equal(oDoc.getElementById('champion_enemy_lore').hidden, true, 'Enemy lore hidden for non-Champion');
});

// =========================================================================
// CR-22: Rewards bound to gear (auto-calculation, stacking, duplicate reward across gear, Dwarf Load, modal base editing)
// =========================================================================
runTest('CR-22: Rewards bind to gear items, auto-calculate all 6 built-in effects, preserve base values in modals & round-trip JSON', () => {
    const shared = createSharedStorage();
    const tab = createTab(shared);
    const doc = tab.document;

    tab.setSelect('heroic_culture', '都林一族的矮人'); // modifiers: parry 10, Dwarf armor/helm load halved ceil
    tab.setInput('wits_val', '4', { focus: true, blur: true }); // base parry = 14
    tab.setInput('valour', '6', { change: true });

    // Add Longsword via gear module
    const swordRow = tab.app.gear.addCombatGearRow({
        name: '长剑',
        damage: '5',
        injury: '16 (单手) / 18 (双手)',
        load: '3',
        notes: '可单手或双手持握'
    });
    const swordKey = `combat:${swordRow.dataset.gearId}`;
    tab.app.gear.setProtectiveGearSlotData('armor', { name: '链甲衫', value: '3d', load: '9', notes: '链甲' });
    tab.app.gear.setProtectiveGearSlotData('helmet', { name: '头盔', value: '1d', load: '4', notes: '头部装备' });
    tab.app.gear.setProtectiveGearSlotData('shield', { name: '盾牌（普通生活水平）', value: '+2招架', load: '4', notes: '盾牌', baseParryBonus: 2 });
    tab.app.rewards.refreshRewardTargetSelectors();

    // Bind 深化 + 致命 + 利刃 to Longsword
    tab.setSelect('reward_select_1', '深化');
    tab.setSelect('reward_target_1', swordKey);
    tab.setSelect('reward_select_2', '致命');
    tab.setSelect('reward_target_2', swordKey);
    tab.setSelect('reward_select_3', '利刃');
    tab.setSelect('reward_target_3', swordKey);

    assert.equal(swordRow.querySelector('input[data-key="damage"]').value, '6', 'Fell adds +1 damage');
    assert.equal(swordRow.querySelector('input[data-key="injury"]').value, '18 (单手) / 20 (双手)', 'Grievous adds +2 to both 1H and 2H injury');
    const keenNote = '利刃：攻击命中时，若技艺骰结果为 9，则造成致命一击。';
    assert.equal(swordRow.querySelector('input[data-key="notes"]').value, '可单手或双手持握；' + keenNote);
    assert.equal(swordRow.querySelector('.combat-gear-notes').textContent, '可单手或双手持握');
    assert.equal(swordRow.querySelector('.combat-gear-effect').textContent, keenNote);
    assert.equal(doc.getElementById('reward_select_3').closest('.info-item').querySelector('.reward-target-pill-wrap').dataset.effect, '命中且技艺骰为 9：致命一击');

    // Bind TWO Cunning Make (精工) to TWO different protective items (armor & helmet)
    tab.setSelect('reward_select_4', '精工');
    tab.setSelect('reward_target_4', 'protective:armor');
    tab.setSelect('reward_select_5', '精工');
    // Slot 5 target dropdown should disable protective:armor (already has 精工)
    const target5ArmorOpt = doc.getElementById('reward_target_5').options.find(o => o.value === 'protective:armor');
    assert.equal(target5ArmorOpt.disabled, true, 'Cannot bind duplicate 精工 to same armor');
    tab.setSelect('reward_target_5', 'protective:helmet');

    assert.equal(doc.querySelector('#armor_slot input[data-key="load"]').value, '7', 'Cunning Make reduces armor load 9 -> 7');
    assert.equal(doc.querySelector('#helmet_slot input[data-key="load"]').value, '2', 'Cunning Make reduces helmet load 4 -> 2');
    // Dwarf total load: weapon 3 + ceil(7/2)=4 + ceil(2/2)=1 + shield 4 = 12
    assert.equal(doc.getElementById('load_val').value, '12', 'Dwarf halves effective load after Cunning Make (3 + 4 + 1 + 4 = 12)');

    // Bind Reinforced (加固) to shield => +2 -> +3 parry, total parry = 4 + 10 + 3 = 17
    tab.setSelect('reward_select_6', '加固');
    tab.setSelect('reward_target_6', 'protective:shield');
    assert.equal(doc.querySelector('#shield_slot input[data-key="value"]').value, '+3招架', 'Reinforced displays +3招架');
    assert.equal(doc.getElementById('parry_val').textContent, '17', 'Total parry includes Reinforced +1');

    // Opening combat gear modal edits base values without double-applying on save & keeps binding on rename
    swordRow.click();
    assert.equal(doc.getElementById('modal_combat_damage').value, '5', 'Modal shows base damage');
    assert.equal(doc.getElementById('modal_combat_injury').value, '16 (单手) / 18 (双手)', 'Modal shows base injury');
    assert.equal(doc.getElementById('modal_combat_bound_rewards').hidden, false, 'Modal shows bound rewards notice');
    doc.getElementById('modal_combat_name').value = '精灵长剑';
    doc.getElementById('combatGearForm').dispatchEvent(new FakeEvent('submit', { bubbles: true, cancelable: true }));
    assert.equal(swordRow.dataset.gearId, swordKey.replace('combat:', ''), 'Editing weapon preserves stable gearId');
    assert.equal(swordRow.querySelector('input[data-key="damage"]').value, '6', 'Saving modal does not double-apply Fell');
    assert.equal(swordRow.querySelector('input[data-key="injury"]').value, '18 (单手) / 20 (双手)', 'Saving modal does not double-apply Grievous');
    assert.equal(doc.getElementById('reward_target_1').value, swordKey, 'Renaming weapon keeps reward binding');
    assert(
        doc.getElementById('reward_target_1').options.some(o => o.value === swordKey && o.textContent.includes('精灵长剑')),
        'Reward target dropdown label updates on weapon rename'
    );
    const slot1Item = doc.getElementById('reward_select_1').closest('.info-item');
    assert.equal(slot1Item.querySelector('.reward-target-pill-label').textContent, '精灵长剑', 'Inline seal pill shows concise weapon name');
    assert.equal(slot1Item.querySelector('.reward-target-pill-wrap').classList.contains('is-bound'), true, 'Inline seal pill marked is-bound');
    const slot6Item = doc.getElementById('reward_select_6').closest('.info-item');
    assert.equal(slot6Item.querySelector('.reward-target-pill-label').textContent, '盾牌', 'Inline seal pill strips parenthetical suffix on shield');

    // Export JSON + import round-trip preserves everything cleanly
    const exported = tab.exportJson();
    assert.equal(exported.combatGear[0].baseDamage, '5');
    assert.equal(exported.rewardTargets[0], swordKey);

    const imported = createTab(createSharedStorage());
    imported.triggerImportText(JSON.stringify(exported));
    const impRow = imported.document.querySelector('#combat_gear_body tr');
    assert.equal(impRow.querySelector('input[data-key="damage"]').value, '6');
    assert.equal(impRow.querySelector('input[data-key="injury"]').value, '18 (单手) / 20 (双手)');
    assert.equal(imported.document.getElementById('load_val').value, '12');
    assert.equal(imported.document.getElementById('parry_val').textContent, '17');
    assert.equal(impRow.querySelector('.combat-gear-effect').textContent, keenNote);
    imported.setSelect('reward_target_3', '');
    assert.equal(impRow.querySelector('.combat-gear-effect').textContent, '');
    assert.equal(impRow.querySelector('input[data-key="notes"]').value, '可单手或双手持握');

    // Deleting weapon cleanly unbinds rewards
    impRow.click();
    imported.document.getElementById('clear_combat_gear_btn').click();
    assert.equal(imported.document.getElementById('reward_target_1').value, '', 'Deleting weapon unbinds reward');
});

// =========================================================================
// CR-23: Protective gear total protection summary (Armor + Helm + Close-fitting)
// =========================================================================
runTest('CR-23: Protective gear table and mobile HUD sum Armor + Helmet protection dice and Close-fitting +2 bonuses', () => {
    const tab = createTab(createSharedStorage());
    const doc = tab.document;

    assert.equal(doc.getElementById('total_protection_val').textContent, '0D', 'Starts at 0D');
    assert.equal(doc.getElementById('mobile_hud_protection').textContent, '0D', 'Mobile HUD starts at 0D');

    tab.app.gear.setProtectiveGearSlotData('armor', { name: '链甲衫', value: '3d', load: '9', notes: '链甲' });
    tab.app.gear.recalculateGearEffects();
    assert.equal(doc.querySelector('#armor_slot input[data-key="value"]').value, '3D', 'Armor dice notation normalizes lowercase 3d to uppercase 3D');
    assert.equal(doc.getElementById('total_protection_val').textContent, '3D', 'Armor alone shows 3D');

    tab.app.gear.setProtectiveGearSlotData('helmet', { name: '头盔', value: '1d', load: '4', notes: '头部装备' });
    tab.app.gear.recalculateGearEffects();
    assert.equal(doc.getElementById('total_protection_val').textContent, '4D', 'Armor 3D + Helmet 1D = 4D');
    assert.equal(doc.getElementById('mobile_hud_protection').textContent, '4D', 'Mobile HUD shows 4D');

    // Bind Close-fitting (贴身) to armor and helmet
    tab.setInput('valour', '2', { change: true });
    tab.setSelect('reward_select_1', '贴身');
    tab.setSelect('reward_target_1', 'protective:armor');
    assert.equal(doc.querySelector('#armor_slot input[data-key="value"]').value, '3D+2', 'Armor displays 3D+2');
    assert.equal(doc.getElementById('total_protection_val').textContent, '4D+2', 'Total protection shows 4D+2');

    tab.setSelect('reward_select_2', '贴身');
    tab.setSelect('reward_target_2', 'protective:helmet');
    assert.equal(doc.querySelector('#helmet_slot input[data-key="value"]').value, '1D+2', 'Helmet displays 1D+2');
    assert.equal(doc.getElementById('total_protection_val').textContent, '4D+4', 'Total protection shows 4D+4');
    assert.equal(doc.getElementById('mobile_hud_protection').textContent, '4D+4', 'Mobile HUD shows 4D+4');

    // Clearing helmet drops back to 3D+2 and unbinds reward 2
    tab.app.gear.clearProtectiveGearSlotData('helmet');
    tab.app.rewards.refreshRewardTargetSelectors();
    assert.equal(doc.getElementById('total_protection_val').textContent, '3D+2', 'Clearing helmet updates total to 3D+2');
    assert.equal(doc.getElementById('reward_target_2').value, '', 'Clearing helmet unbinds helmet Close-fitting');
});

runTest('CR-24: Print uses current field values, including scrolled notes, without changing the character', () => {
    const tab = createTab(createSharedStorage());
    const { document, window, app } = tab;
    const name = document.getElementById('char_name');
    const travel = document.getElementById('travel_gear');
    name.value = '安格林·灰山';
    travel.value = '火绒盒、羊毛毯\n'.repeat(20) + '山中地图';
    const row = app.gear.addCombatGearRow({ name: '长剑', load: '2', notes: '双手持握' });
    const notes = row.querySelector('input[data-key="notes"]');
    const before = app.storage.buildCharacterData();

    window.dispatchEvent(new window.Event('beforeprint'));
    for (const field of [name, travel, notes]) {
        assert.equal(field.parentNode.dataset.printValue, field.value);
    }
    window.dispatchEvent(new window.Event('afterprint'));
    assert.equal(document.querySelectorAll('[data-print-value]').length, 0);
    assert.deepEqual(app.storage.buildCharacterData(), before);

    travel.value = '新添的绳索';
    window.dispatchEvent(new window.Event('beforeprint'));
    assert.equal(travel.parentNode.dataset.printValue, travel.value);
    window.dispatchEvent(new window.Event('afterprint'));
});

runTest('CR-25: Top roster switcher bar reflects live character name, culture & calling and updates on switch', () => {
    const tab = createTab(createSharedStorage());
    const { document, app } = tab;
    const sheet = document.querySelector('.character-sheet');
    const mastheadIdx = sheet.children.findIndex(el => el.classList.contains('sheet-masthead'));
    const rosterBarIdx = sheet.children.findIndex(el => el.id === 'roster_bar');
    const gridIdx = sheet.children.findIndex(el => el.classList.contains('grid-container'));
    assert(mastheadIdx >= 0 && rosterBarIdx === mastheadIdx + 1 && rosterBarIdx < gridIdx, 'Roster bar sits right below masthead and above grid');

    assert.equal(document.getElementById('roster_bar_name').textContent, '未命名英雄');
    assert.equal(document.getElementById('roster_bar_meta').textContent, '点击切换人物档案');

    tab.setInput('char_name', '阿拉贡');
    tab.setSelect('heroic_culture', '北方的游民');
    tab.setSelect('calling', '守望者');
    assert.equal(document.getElementById('roster_bar_name').textContent, '阿拉贡', 'Bar name updates live on input');
    assert.equal(document.getElementById('roster_bar_meta').textContent, '北方的游民 · 守望者', 'Bar meta updates live on select');

    app.roster.createNewCharacter();
    assert.equal(document.getElementById('roster_bar_count').textContent, '2', 'Roster count increments to 2');
    assert.equal(document.getElementById('roster_bar_name').textContent, '未命名英雄', 'New character resets bar name');
});

runTest('CR-26: Mobile HUD opens in-place quick-adjust drawer, steps vitals, syncs thresholds & toggles conditions', () => {
    const tab = createTab(createSharedStorage());
    const { document } = tab;

    tab.setSelect('heroic_culture', '巴德一族的人类');
    tab.setInput('body_val', '5', { focus: true, blur: true });
    tab.setInput('heart_val', '4', { focus: true, blur: true });
    tab.setInput('fatigue_val', '24', { change: true });
    assert.equal(document.getElementById('mobile_hud_endurance').textContent, '25/25');
    assert.equal(document.getElementById('mobile_hud_hope').textContent, '12/12');

    const hud = document.getElementById('mobile_hud');
    const drawer = document.getElementById('mobileHudDrawer');
    assert.equal(drawer.classList.contains('hidden'), true, 'HUD drawer starts hidden');

    // Open drawer by tapping HUD
    hud.click();
    assert.equal(drawer.classList.contains('hidden'), false, 'HUD click opens quick-adjust drawer');
    assert.equal(hud.getAttribute('aria-expanded'), 'true');
    assert.equal(document.getElementById('hud_drawer_endurance_val').textContent, '25');
    assert.equal(document.getElementById('hud_drawer_endurance_hint').textContent, '疲惫阈值 ≤ 24');

    // Decrement endurance by 1 (25 -> 24 <= 24) => auto-triggers Weary and updates HUD + drawer
    const endMinus = drawer.querySelector('[data-hud-target="current_endurance"][data-hud-delta="-1"]');
    endMinus.click();
    assert.equal(document.getElementById('current_endurance').value, '24', 'Sheet endurance decremented');
    assert.equal(document.getElementById('mobile_hud_endurance').textContent, '24/25', 'HUD endurance updated');
    assert.equal(Number(document.getElementById('current_endurance_meter').value), 24, 'Inline resource meter updated');
    assert.equal(document.getElementById('current_endurance_limit').textContent, '25', 'Inline resource limit displayed');
    assert.equal(document.getElementById('current_endurance_threshold').textContent, '疲惫 ≤ 24', 'Inline weary threshold displayed');
    assert.equal(document.getElementById('current_endurance_threshold').classList.contains('is-reached'), true, 'Weary threshold marked reached');
    assert.equal(document.getElementById('current_endurance_mark').hidden, false, 'Threshold tick mark shown when threshold > 0');
    assert.equal(document.getElementById('current_endurance_fill').style.width, '96%', 'Endurance fill bar reflects 24/25');
    assert.equal(document.getElementById('current_endurance_danger').style.width, '96%', 'Endurance threshold danger zone reflects 24/25');
    assert.equal(document.getElementById('current_endurance_alert').hidden, false, 'Inline weary alert visible');
    assert.equal(document.getElementById('endurance_status_box').classList.contains('is-alert'), true, 'Unified endurance card enters alert state');
    assert.equal(document.getElementById('current_endurance_group').closest('#endurance_status_box').id, 'endurance_status_box', 'Current endurance stays inside unified endurance card');

    // Stepper minus buttons disable cleanly at 0 and enable above 0
    const shadowMinus = document.getElementById('shadow_val').parentNode.querySelector('.mobile-stepper-btn-minus');
    const shadowPlus = document.getElementById('shadow_val').parentNode.querySelector('.mobile-stepper-btn-plus');
    assert.equal(shadowMinus.disabled, true, 'Shadow minus disabled at 0');
    shadowPlus.click();
    assert.equal(document.getElementById('shadow_val').value, '1', 'Shadow incremented to 1');
    assert.equal(shadowMinus.disabled, false, 'Shadow minus enabled at 1');
    assert.equal(document.getElementById('current_hope_threshold').textContent, '痛苦 ≤ 1', 'Hope threshold updates live');
    shadowMinus.click();
    assert.equal(document.getElementById('shadow_val').value, '0', 'Shadow decremented back to 0');
    assert.equal(shadowMinus.disabled, true, 'Shadow minus re-disables at 0');

    assert.equal(document.getElementById('status_weary').checked, true, 'Weary auto-triggered at threshold');
    assert.equal(document.getElementById('hud_drawer_weary_btn').classList.contains('is-active'), true, 'Drawer weary chip active');
    assert.equal(
        document.getElementById('mobile_hud_flags').textContent,
        '疲惫',
        'HUD shows the weary condition'
    );

    // Toggle Wounded directly from drawer
    const woundedBtn = document.getElementById('hud_drawer_wounded_btn');
    woundedBtn.click();
    assert.equal(document.getElementById('status_wounded').checked, true, 'Sheet wounded checkbox toggled on');
    assert.equal(woundedBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(
        document.getElementById('mobile_hud_flags').textContent,
        '疲惫\u2009·\u2009重伤',
        'HUD shows the weary and wounded conditions'
    );

    // Close drawer via Done button
    document.getElementById('mobile_hud_drawer_done').click();
    assert.equal(drawer.classList.contains('hidden'), true, 'Done closes HUD drawer');
    assert.equal(hud.getAttribute('aria-expanded'), 'false');
});

runTest('CR-27: Mobile Valour/Wisdom drawers show progress ratios, enforce exclusive accordion, keep lore toggles inline on filled slots only, and expose binding hints', () => {
    const tab = createTab(createSharedStorage());
    const { document, app } = tab;
    const sheet = document.querySelector('.character-sheet');

    const rewardToggle = document.querySelector('.feature-drawer-toggle[aria-controls="combat_rewards_panel"]');
    const virtueToggle = document.querySelector('.feature-drawer-toggle[aria-controls="combat_virtues_panel"]');
    const rewardCount = rewardToggle.querySelector('.feature-selection-count');
    const virtueCount = virtueToggle.querySelector('.feature-selection-count');
    const rewardMeta = document.getElementById('combat_rewards_meta');
    const virtueMeta = document.getElementById('combat_virtues_meta');

    // Initial state (Valour 0, Wisdom 0)
    assert.equal(rewardCount.textContent, '0');
    assert.equal(virtueCount.textContent, '0');
    assert.equal(rewardMeta.textContent, '未解锁');
    assert.equal(virtueMeta.textContent, '未解锁');

    // Exclusive accordion behavior
    rewardToggle.click();
    assert.equal(rewardToggle.getAttribute('aria-expanded'), 'true', 'Rewards drawer opens');
    assert.equal(virtueToggle.getAttribute('aria-expanded'), 'false', 'Virtues drawer stays closed');
    virtueToggle.click();
    assert.equal(virtueToggle.getAttribute('aria-expanded'), 'true', 'Virtues drawer opens');
    assert.equal(rewardToggle.getAttribute('aria-expanded'), 'false', 'Rewards drawer auto-collapses when virtues opens');
    virtueToggle.click();
    assert.equal(virtueToggle.getAttribute('aria-expanded'), 'false', 'Clicking open drawer collapses it');

    // Raise Valour & Wisdom to 2 => counts show 0/2 with pending state
    tab.setSelect('heroic_culture', '巴德一族的人类');
    tab.setInput('valour', '2', { change: true });
    tab.setInput('wisdom', '2', { change: true });
    app.mobileUI.syncLoreToggles(sheet);

    assert.equal(rewardCount.textContent, '0/2', 'Rewards shows selected/total ratio');
    assert.equal(virtueCount.textContent, '0/2', 'Virtues shows selected/total ratio');
    assert.equal(rewardToggle.classList.contains('has-pending'), true);
    assert.equal(virtueToggle.classList.contains('has-pending'), true);
    assert.equal(rewardMeta.textContent, '已选 0 / 2');
    assert.equal(virtueMeta.textContent, '已选 0 / 2');

    // Empty slots (including Wisdom slot 1 general-only) must NOT display lore toggle buttons
    const virtueSlot1 = document.getElementById('virtue_select_1').closest('.info-item');
    assert.equal(virtueSlot1.querySelector('.mobile-lore-toggle'), null, 'Empty general-only virtue slot has no orphan lore toggle');

    // Selecting a reward shows compact icon toggle and empty-pool binding hint without breaking pill label
    tab.setSelect('reward_select_1', '贴身');
    app.mobileUI.syncLoreToggles(sheet);
    const rewardSlot1 = document.getElementById('reward_select_1').closest('.info-item');
    const rewardLoreBtn = rewardSlot1.querySelector('.mobile-lore-toggle');
    assert(rewardLoreBtn && rewardLoreBtn.hidden === false, 'Selected reward displays lore toggle');
    assert.equal(rewardLoreBtn.classList.contains('is-icon-toggle'), true, 'Feature slot lore toggle uses compact icon style');
    assert.equal(rewardCount.textContent, '1/2');
    assert.equal(rewardMeta.textContent, '已选 1 / 2');

    const pillWrap = rewardSlot1.querySelector('.reward-target-pill-wrap');
    assert.equal(pillWrap.classList.contains('is-empty-pool'), true);
    assert.equal(pillWrap.dataset.effect, '防护 +2');
    assert.equal(pillWrap.dataset.emptyHint, '需先装备护甲或头盔');

    // Adding armor transitions binding strip to needs-target and clears emptyHint
    app.gear.setProtectiveGearSlotData('armor', { name: '链甲衫', value: '3d', load: '9', notes: '链甲' });
    app.rewards.refreshRewardTargetSelectors();
    assert.equal(pillWrap.classList.contains('needs-target'), true);
    assert.equal(pillWrap.dataset.emptyHint, undefined);

    // Selecting both virtues transitions count to complete state
    tab.setSelect('virtue_select_1', '自信');
    tab.setSelect('virtue_select_2', '屠龙者');
    app.mobileUI.syncLoreToggles(sheet);
    assert.equal(virtueCount.textContent, '2/2');
    assert.equal(virtueToggle.classList.contains('is-complete'), true);
    assert.equal(virtueToggle.classList.contains('has-pending'), false);
    assert.equal(virtueMeta.textContent, '已选 2 / 2');
    const virtueLoreBtn = virtueSlot1.querySelector('.mobile-lore-toggle');
    assert(virtueLoreBtn && virtueLoreBtn.hidden === false && virtueLoreBtn.classList.contains('is-icon-toggle'), 'Selected virtue displays inline icon lore toggle');
});

runTest('CR-28: Mobile bottom nav "技艺" tab jumps to attributes section (#section_attributes)', () => {
    const tab = createTab(createSharedStorage());
    const { document } = tab;

    const skillsNav = document.querySelector('#mobile_nav a[href="#section_attributes"]');
    assert(skillsNav, 'Mobile nav contains link to #section_attributes');
    assert.equal(skillsNav.dataset.section, 'section_attributes');
    assert.equal(skillsNav.querySelector('span').textContent, '技艺', 'Link label is 技艺');

    const attributesSection = document.getElementById('section_attributes');
    assert(attributesSection, 'Attributes section has id #section_attributes');
    assert.equal(attributesSection.classList.contains('attributes-section'), true);

    let scrolledOpts = null;
    attributesSection.scrollIntoView = (opts) => {
        scrolledOpts = opts;
    };

    skillsNav.click();
    assert(scrolledOpts, 'Clicking 技艺 scrolls #section_attributes into view');
    assert.equal(scrolledOpts.block, 'start');
    assert.equal(skillsNav.classList.contains('is-active'), true, '技艺 tab becomes active on click');
    assert.equal(skillsNav.getAttribute('aria-current'), 'location');
    assert.equal(document.querySelector('#mobile_nav a[data-section="section_identity"]').classList.contains('is-active'), false);

    const css = fs.readFileSync(path.join(REPO_ROOT, 'assets/css/styles.css'), 'utf8');
    assert(css.includes('#section_attributes,'), 'Mobile scroll-margin-top rule includes #section_attributes');
});

const failed = results.filter(r => !r.pass);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} test suites passed.`);
if (failed.length > 0) process.exit(1);
