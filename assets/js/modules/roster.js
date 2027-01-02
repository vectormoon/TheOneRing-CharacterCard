(function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};
    const ROSTER_STORAGE_KEY = 'tor_character_roster_v1';
    const DELETE_CONFIRM_TIMEOUT_MS = 4500;
    const TOAST_DURATION_MS = 2600;

    let rosterState = {
        version: 1,
        activeId: null,
        characters: []
    };
    let searchQuery = '';
    let pendingDeleteId = null;
    let pendingDeleteTimer = null;
    let toastTimer = null;
    let lastFocusedBeforeModal = null;

    function generateId() {
        return `char_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }

    function cloneData(data) {
        try {
            return JSON.parse(JSON.stringify(data || {}));
        } catch (_) {
            return {};
        }
    }

    function isQuotaError(err) {
        if (!err) return false;
        return err.name === 'QuotaExceededError'
            || err.name === 'NS_ERROR_DOM_QUOTA_REACHED'
            || err.code === 22
            || err.code === 1014;
    }

    function getDefaultPortraitSrc() {
        return (app.elements && app.elements.portraitPreview && app.elements.portraitPreview.dataset)
            ? (app.elements.portraitPreview.dataset.defaultSrc || '')
            : '';
    }

    function hasCustomPortrait(portraitSrc) {
        if (!portraitSrc || typeof portraitSrc !== 'string') return false;
        const defaultSrc = getDefaultPortraitSrc();
        return Boolean(portraitSrc.trim()) && portraitSrc !== defaultSrc;
    }

    function extractCharacterSummary(charData) {
        const data = charData && typeof charData === 'object' ? charData : {};
        const name = (data.char_name || '').toString().trim();
        const culture = (data.heroic_culture || '').toString().trim();
        const calling = (data.calling || '').toString().trim();
        const patron = (data.patron || '').toString().trim();
        const valour = (data.valour ?? '0').toString().trim() || '0';
        const wisdom = (data.wisdom ?? '0').toString().trim() || '0';
        const currentEndurance = (data.current_endurance ?? '').toString().trim();
        const currentHope = (data.current_hope ?? '').toString().trim();

        const derived = app.core && app.core.computeDerivedStatsFromData
            ? app.core.computeDerivedStatsFromData(data)
            : null;
        const maxEndurance = derived && derived.hasCulture ? String(derived.enduranceMax) : '';
        const maxHope = derived && derived.hasCulture ? String(derived.hopeMax) : '';

        const enduranceText = maxEndurance
            ? `${currentEndurance || maxEndurance}/${maxEndurance}`
            : (currentEndurance || '0');
        const hopeText = maxHope
            ? `${currentHope || maxHope}/${maxHope}`
            : (currentHope || '0');

        return {
            name,
            displayName: name || '未命名英雄',
            isUnnamed: !name,
            culture,
            calling,
            patron,
            subtitle: [culture, calling].filter(Boolean).join(' · ') || '尚未选择文化与呼召',
            valour,
            wisdom,
            enduranceText,
            hopeText,
            portraitSrc: hasCustomPortrait(data.portraitSrc) ? data.portraitSrc : ''
        };
    }

    function formatRelativeTime(timestamp) {
        const ts = Number(timestamp);
        if (!ts || Number.isNaN(ts)) return '刚刚';
        const diffMs = Date.now() - ts;
        if (diffMs < 60 * 1000) return '刚刚';
        const diffMin = Math.floor(diffMs / (60 * 1000));
        if (diffMin < 60) return `${diffMin} 分钟前`;
        const diffHour = Math.floor(diffMin / 60);
        if (diffHour < 24) return `${diffHour} 小时前`;
        const d = new Date(ts);
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const hours = String(d.getHours()).padStart(2, '0');
        const mins = String(d.getMinutes()).padStart(2, '0');
        return `${month}-${day} ${hours}:${mins}`;
    }

    function readRosterFromStorage() {
        try {
            const raw = localStorage.getItem(ROSTER_STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.characters)) {
                return null;
            }
            const validChars = parsed.characters.filter(
                entry => entry && typeof entry === 'object' && typeof entry.id === 'string' && entry.data && typeof entry.data === 'object'
            );
            return {
                version: 1,
                activeId: typeof parsed.activeId === 'string' ? parsed.activeId : (validChars[0] ? validChars[0].id : null),
                characters: validChars
            };
        } catch (_) {
            return null;
        }
    }

    function saveRosterToStorage() {
        try {
            localStorage.setItem(ROSTER_STORAGE_KEY, JSON.stringify(rosterState));
            return { ok: true };
        } catch (err) {
            if (app.storage && app.storage.showStorageNotice) {
                if (isQuotaError(err)) {
                    app.storage.showStorageNotice(
                        'error',
                        '人物档案库保存失败：浏览器本地存储空间已满（建议删除不需要的角色或缩小头像图片，并导出 JSON 备份）。'
                    );
                } else {
                    app.storage.showStorageNotice(
                        'error',
                        '人物档案库保存失败：当前浏览器环境无法写入本地存储，请使用「导出角色信息」保存备份。'
                    );
                }
            }
            return { ok: false, error: err };
        }
    }

    function findEntry(id) {
        return rosterState.characters.find(entry => entry.id === id) || null;
    }

    function getActiveEntry() {
        let entry = findEntry(rosterState.activeId);
        if (!entry && rosterState.characters.length > 0) {
            entry = rosterState.characters[0];
            rosterState.activeId = entry.id;
        }
        return entry;
    }

    function ensureActiveEntry() {
        let entry = getActiveEntry();
        if (!entry) {
            const now = Date.now();
            const currentData = app.storage && app.storage.buildCharacterData
                ? app.storage.buildCharacterData()
                : {};
            entry = {
                id: generateId(),
                createdAt: now,
                updatedAt: now,
                data: cloneData(currentData)
            };
            rosterState.characters.unshift(entry);
            rosterState.activeId = entry.id;
        }
        return entry;
    }

    function clearPendingDelete() {
        pendingDeleteId = null;
        if (pendingDeleteTimer) {
            clearTimeout(pendingDeleteTimer);
            pendingDeleteTimer = null;
        }
    }

    function showToast(message) {
        const toastEl = document.getElementById('roster_toast');
        if (!toastEl) return;
        toastEl.textContent = message;
        toastEl.classList.remove('hidden');
        toastEl.classList.add('is-visible');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toastTimer = null;
            toastEl.classList.remove('is-visible');
            toastEl.classList.add('hidden');
        }, TOAST_DURATION_MS);
    }

    function updateRosterBar(liveOverride) {
        const activeEntry = getActiveEntry();
        const currentData = (liveOverride && typeof liveOverride === 'object')
            ? liveOverride
            : (activeEntry ? activeEntry.data : (app.storage ? app.storage.buildCharacterData() : {}));
        const summary = extractCharacterSummary(currentData);

        const countEl = document.getElementById('roster_bar_count');
        const openBtn = document.getElementById('roster_open_btn');
        const nameEl = document.getElementById('roster_bar_name');
        const metaEl = document.getElementById('roster_bar_meta');
        const total = rosterState.characters.length || 1;

        if (countEl) {
            countEl.textContent = String(total);
        }
        if (nameEl) {
            nameEl.textContent = summary.displayName;
            nameEl.classList.toggle('is-unnamed', summary.isUnnamed);
        }
        if (metaEl) {
            const parts = [summary.culture, summary.calling].filter(Boolean);
            metaEl.textContent = parts.length > 0 ? parts.join(' · ') : '点击切换人物档案';
        }
        if (openBtn) {
            openBtn.title = `当前：${summary.displayName}（共 ${total} 位人物，点击切换或管理）`;
        }
    }

    function createAvatarNode(summary) {
        const wrap = document.createElement('div');
        wrap.className = 'roster-card-avatar';
        if (summary.portraitSrc) {
            const img = document.createElement('img');
            img.src = summary.portraitSrc;
            img.alt = `${summary.displayName}头像`;
            wrap.appendChild(img);
        } else {
            wrap.innerHTML =
                '<svg class="roster-card-avatar-placeholder" viewBox="0 0 24 24" aria-hidden="true">' +
                '<circle cx="12" cy="8.6" r="3.8" fill="currentColor"/>' +
                '<path d="M5.2 19.6c.4-3.7 3.2-5.9 6.8-5.9s6.4 2.2 6.8 5.9" fill="currentColor"/>' +
                '</svg>';
        }
        return wrap;
    }

    function renderRosterModalList() {
        const listEl = document.getElementById('roster_card_list');
        const countSummaryEl = document.getElementById('roster_modal_subtitle');
        const searchWrap = document.getElementById('roster_search_wrap');
        if (!listEl) return;

        const total = rosterState.characters.length;
        if (countSummaryEl) {
            countSummaryEl.textContent = `共 ${total} 位冒险者 · 切换与修改自动保存于本地`;
        }
        if (searchWrap) {
            searchWrap.hidden = total <= 1 && !searchQuery;
        }

        const normalizedQuery = searchQuery.trim().toLowerCase();
        const sorted = rosterState.characters.slice().sort((a, b) => {
            if (a.id === rosterState.activeId) return -1;
            if (b.id === rosterState.activeId) return 1;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
        });

        const filtered = normalizedQuery
            ? sorted.filter(entry => {
                const s = extractCharacterSummary(entry.data);
                const haystack = `${s.displayName} ${s.culture} ${s.calling} ${s.patron}`.toLowerCase();
                return haystack.includes(normalizedQuery);
            })
            : sorted;

        listEl.innerHTML = '';

        if (filtered.length === 0) {
            const emptyEl = document.createElement('div');
            emptyEl.className = 'roster-empty-state';
            emptyEl.textContent = normalizedQuery
                ? `未找到与「${searchQuery.trim()}」匹配的人物。`
                : '暂无已保存的人物，点击上方「新建人物」开始创建。';
            listEl.appendChild(emptyEl);
            return;
        }

        filtered.forEach(entry => {
            const isActive = entry.id === rosterState.activeId;
            const isPendingDelete = entry.id === pendingDeleteId;
            const summary = extractCharacterSummary(entry.data);

            const card = document.createElement('article');
            card.className = 'roster-card';
            if (isActive) card.classList.add('is-active');
            card.dataset.charId = entry.id;
            card.setAttribute('tabindex', '0');
            card.setAttribute('role', 'button');
            card.setAttribute('aria-label', isActive
                ? `${summary.displayName}（当前编辑中）`
                : `切换至人物 ${summary.displayName}`);

            const head = document.createElement('div');
            head.className = 'roster-card-head';
            head.appendChild(createAvatarNode(summary));

            const titleWrap = document.createElement('div');
            titleWrap.className = 'roster-card-title-wrap';

            const nameRow = document.createElement('div');
            nameRow.className = 'roster-card-name-row';

            const nameEl = document.createElement('h3');
            nameEl.className = 'roster-card-name';
            if (summary.isUnnamed) nameEl.classList.add('is-unnamed');
            nameEl.textContent = summary.displayName;
            nameRow.appendChild(nameEl);

            if (isActive) {
                const badge = document.createElement('span');
                badge.className = 'roster-active-badge';
                badge.textContent = '当前';
                nameRow.appendChild(badge);
            }

            const subEl = document.createElement('div');
            subEl.className = 'roster-card-subtitle';
            subEl.textContent = summary.subtitle;

            titleWrap.appendChild(nameRow);
            titleWrap.appendChild(subEl);
            head.appendChild(titleWrap);
            card.appendChild(head);

            const stats = document.createElement('div');
            stats.className = 'roster-card-stats';
            const statItems = [
                ['英勇', summary.valour],
                ['智慧', summary.wisdom],
                ['耐力', summary.enduranceText],
                ['希望', summary.hopeText]
            ];
            statItems.forEach(([label, val]) => {
                const chip = document.createElement('span');
                chip.className = 'roster-stat-chip';
                const lbl = document.createElement('span');
                lbl.className = 'roster-stat-label';
                lbl.textContent = label;
                const num = document.createElement('strong');
                num.className = 'roster-stat-val';
                num.textContent = val;
                chip.appendChild(lbl);
                chip.appendChild(num);
                stats.appendChild(chip);
            });
            card.appendChild(stats);

            const footer = document.createElement('div');
            footer.className = 'roster-card-footer';

            const timeEl = document.createElement('span');
            timeEl.className = 'roster-card-time';
            timeEl.textContent = `更新于 ${formatRelativeTime(entry.updatedAt)}`;
            footer.appendChild(timeEl);

            const actions = document.createElement('div');
            actions.className = 'roster-card-actions';

            if (isPendingDelete) {
                const confirmBtn = document.createElement('button');
                confirmBtn.type = 'button';
                confirmBtn.className = 'roster-card-btn roster-card-btn-confirm-delete';
                confirmBtn.dataset.rosterAction = 'confirm-delete';
                confirmBtn.dataset.charId = entry.id;
                confirmBtn.textContent = '确认删除';
                actions.appendChild(confirmBtn);

                const cancelBtn = document.createElement('button');
                cancelBtn.type = 'button';
                cancelBtn.className = 'roster-card-btn';
                cancelBtn.dataset.rosterAction = 'cancel-delete';
                cancelBtn.dataset.charId = entry.id;
                cancelBtn.textContent = '取消';
                actions.appendChild(cancelBtn);
            } else {
                const dupBtn = document.createElement('button');
                dupBtn.type = 'button';
                dupBtn.className = 'roster-card-btn';
                dupBtn.dataset.rosterAction = 'duplicate';
                dupBtn.dataset.charId = entry.id;
                dupBtn.textContent = '复制';
                actions.appendChild(dupBtn);

                const exportBtn = document.createElement('button');
                exportBtn.type = 'button';
                exportBtn.className = 'roster-card-btn';
                exportBtn.dataset.rosterAction = 'export';
                exportBtn.dataset.charId = entry.id;
                exportBtn.textContent = '导出';
                actions.appendChild(exportBtn);

                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'roster-card-btn roster-card-btn-danger';
                delBtn.dataset.rosterAction = 'delete';
                delBtn.dataset.charId = entry.id;
                delBtn.textContent = '删除';
                actions.appendChild(delBtn);
            }

            footer.appendChild(actions);
            card.appendChild(footer);
            listEl.appendChild(card);
        });
    }

    function openModal() {
        const modal = document.getElementById('characterRosterModal');
        if (!modal) return;
        // Flush any pending unsaved edits into the active entry before showing roster
        if (app.storage && app.storage.buildCharacterData) {
            const entry = ensureActiveEntry();
            entry.data = cloneData(app.storage.buildCharacterData());
        }
        clearPendingDelete();
        lastFocusedBeforeModal = document.activeElement;
        renderRosterModalList();
        modal.classList.remove('hidden');
        const closeBtn = document.getElementById('roster_modal_close');
        if (closeBtn && typeof closeBtn.focus === 'function') {
            closeBtn.focus();
        }
    }

    function closeModal() {
        const modal = document.getElementById('characterRosterModal');
        if (!modal) return;
        clearPendingDelete();
        modal.classList.add('hidden');
        if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
            lastFocusedBeforeModal.focus();
        }
        lastFocusedBeforeModal = null;
    }

    function syncActiveCharacter(charData, options = {}) {
        const { persist = true } = options;
        if (!charData || typeof charData !== 'object') return;
        const entry = ensureActiveEntry();
        entry.data = cloneData(charData);
        entry.updatedAt = Date.now();
        if (persist) {
            saveRosterToStorage();
        }
        updateRosterBar();
        const modal = document.getElementById('characterRosterModal');
        if (modal && !modal.classList.contains('hidden')) {
            renderRosterModalList();
        }
    }

    function flushActiveToRoster() {
        if (!app.storage || !app.storage.buildCharacterData) return;
        const entry = ensureActiveEntry();
        entry.data = cloneData(app.storage.buildCharacterData());
        entry.updatedAt = Date.now();
    }

    function switchCharacter(id) {
        const target = findEntry(id);
        if (!target) return false;
        if (target.id === rosterState.activeId) {
            closeModal();
            return true;
        }

        flushActiveToRoster();
        rosterState.activeId = target.id;
        target.updatedAt = Date.now();

        const applied = app.storage && app.storage.applyCharacterData
            ? app.storage.applyCharacterData(target.data, true)
            : false;

        if (!applied) {
            return false;
        }

        if (app.updatePortraitPlaceholder) {
            app.updatePortraitPlaceholder();
        }
        if (app.mobileUI && app.mobileUI.syncMobileHudValues) {
            app.mobileUI.syncMobileHudValues();
        }

        saveRosterToStorage();
        if (app.storage && app.storage.saveToLocalStorage) {
            app.storage.saveToLocalStorage({ force: true });
        }

        updateRosterBar();
        closeModal();
        const summary = extractCharacterSummary(target.data);
        showToast(`已切换至「${summary.displayName}」`);
        return true;
    }

    function createNewCharacter(options = {}) {
        const { silentToast = false, focusName = true } = options;
        flushActiveToRoster();

        if (app.resetCurrentSheet) {
            app.resetCurrentSheet();
        }

        const now = Date.now();
        const blankData = app.storage && app.storage.buildCharacterData
            ? app.storage.buildCharacterData()
            : {};
        const newEntry = {
            id: generateId(),
            createdAt: now,
            updatedAt: now,
            data: cloneData(blankData)
        };
        rosterState.characters.unshift(newEntry);
        rosterState.activeId = newEntry.id;

        saveRosterToStorage();
        if (app.storage && app.storage.saveToLocalStorage) {
            app.storage.saveToLocalStorage({ force: true });
        }

        updateRosterBar();
        closeModal();

        if (focusName) {
            const nameInput = document.getElementById('char_name');
            if (nameInput && typeof nameInput.focus === 'function') {
                nameInput.focus();
            }
        }
        if (!silentToast) {
            showToast('已创建新人物，开始填写你的冒险者吧');
        }
        return newEntry.id;
    }

    function duplicateCharacter(id) {
        const source = findEntry(id);
        if (!source) return null;
        if (source.id === rosterState.activeId) {
            flushActiveToRoster();
        }
        const cloned = cloneData(source.data);
        const baseName = (cloned.char_name || '').toString().trim() || '未命名英雄';
        cloned.char_name = `${baseName} (副本)`;
        const now = Date.now();
        const dupEntry = {
            id: generateId(),
            createdAt: now,
            updatedAt: now,
            data: cloned
        };
        rosterState.characters.unshift(dupEntry);
        clearPendingDelete();
        saveRosterToStorage();
        updateRosterBar();
        renderRosterModalList();
        showToast(`已复制为「${cloned.char_name}」`);
        return dupEntry.id;
    }

    function deleteCharacter(id) {
        const idx = rosterState.characters.findIndex(entry => entry.id === id);
        if (idx === -1) return false;

        const removed = rosterState.characters[idx];
        const removedSummary = extractCharacterSummary(removed.data);
        const wasActive = removed.id === rosterState.activeId;

        rosterState.characters.splice(idx, 1);
        clearPendingDelete();

        if (rosterState.characters.length === 0) {
            if (app.resetCurrentSheet) {
                app.resetCurrentSheet();
            }
            const now = Date.now();
            const blankData = app.storage && app.storage.buildCharacterData
                ? app.storage.buildCharacterData()
                : {};
            const freshEntry = {
                id: generateId(),
                createdAt: now,
                updatedAt: now,
                data: cloneData(blankData)
            };
            rosterState.characters.push(freshEntry);
            rosterState.activeId = freshEntry.id;
            saveRosterToStorage();
            if (app.storage && app.storage.saveToLocalStorage) {
                app.storage.saveToLocalStorage({ force: true });
            }
        } else if (wasActive) {
            const next = rosterState.characters.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
            rosterState.activeId = next.id;
            if (app.storage && app.storage.applyCharacterData) {
                app.storage.applyCharacterData(next.data, true);
            }
            if (app.updatePortraitPlaceholder) {
                app.updatePortraitPlaceholder();
            }
            if (app.mobileUI && app.mobileUI.syncMobileHudValues) {
                app.mobileUI.syncMobileHudValues();
            }
            saveRosterToStorage();
            if (app.storage && app.storage.saveToLocalStorage) {
                app.storage.saveToLocalStorage({ force: true });
            }
        } else {
            saveRosterToStorage();
        }

        updateRosterBar();
        renderRosterModalList();
        showToast(`已删除「${removedSummary.displayName}」`);
        return true;
    }

    function exportCharacterById(id) {
        const entry = findEntry(id);
        if (!entry) return;
        if (entry.id === rosterState.activeId) {
            flushActiveToRoster();
        }
        if (app.storage && app.storage.exportCharacterData) {
            app.storage.exportCharacterData(entry.data);
        }
    }

    const ROSTER_BUNDLE_FORMAT = 'tor-character-roster';
    const ROSTER_BUNDLE_VERSION = 1;

    function isRosterBundle(payload) {
        return Boolean(
            payload
            && typeof payload === 'object'
            && !Array.isArray(payload)
            && payload.format === ROSTER_BUNDLE_FORMAT
            && Array.isArray(payload.characters)
        );
    }

    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function buildRosterBundle() {
        flushActiveToRoster();
        const characters = rosterState.characters.map(entry => cloneData(entry.data));
        const activeIndex = rosterState.characters.findIndex(entry => entry.id === rosterState.activeId);
        return {
            format: ROSTER_BUNDLE_FORMAT,
            version: ROSTER_BUNDLE_VERSION,
            exportedAt: new Date().toISOString(),
            count: characters.length,
            activeIndex: activeIndex >= 0 ? activeIndex : 0,
            characters
        };
    }

    /** 一键导出档案库内全部人物：打包为单个 JSON 文件，避免浏览器拦截多文件下载。 */
    function exportAllCharacters() {
        if (!app.storage || !app.storage.downloadJsonFile) return null;
        const bundle = buildRosterBundle();
        if (!bundle.characters.length) {
            showToast('档案库中没有可导出的人物');
            return null;
        }
        const d = new Date();
        const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}`;
        const fileName = `魔戒人物档案库-${bundle.count}人-${stamp}.json`;
        app.storage.downloadJsonFile(bundle, fileName);
        showToast(`已导出全部 ${bundle.count} 位人物`);
        return bundle;
    }

    /**
     * 导入批量备份：逐个校验并追加为新人物，不覆盖现有角色。
     * 倒序应用，使备份中的顺序在档案库顶部保持不变，并激活其中第一位。
     */
    function importRosterBundle(bundle) {
        const list = Array.isArray(bundle && bundle.characters) ? bundle.characters : [];
        if (!list.length) {
            alert('导入失败：备份文件中没有任何人物。');
            return { imported: 0, skipped: 0 };
        }
        flushActiveToRoster();

        const newEntries = [];
        let skipped = 0;
        for (let i = list.length - 1; i >= 0; i--) {
            const charData = list[i];
            const validation = app.storage.validateCharacterData
                ? app.storage.validateCharacterData(charData)
                : { valid: true };
            if (!validation.valid || !app.storage.applyCharacterData(charData, true)) {
                skipped++;
                continue;
            }
            const now = Date.now();
            newEntries.unshift({
                id: generateId(),
                createdAt: now,
                updatedAt: now,
                data: cloneData(app.storage.buildCharacterData())
            });
        }

        if (!newEntries.length) {
            alert(`导入失败：备份中的 ${list.length} 位人物数据结构均不正确。`);
            return { imported: 0, skipped };
        }

        rosterState.characters.unshift(...newEntries);
        rosterState.activeId = newEntries[0].id;

        if (app.updatePortraitPlaceholder) {
            app.updatePortraitPlaceholder();
        }
        if (app.mobileUI && app.mobileUI.syncMobileHudValues) {
            app.mobileUI.syncMobileHudValues();
        }
        saveRosterToStorage();
        app.storage.saveToLocalStorage({ force: true });
        updateRosterBar();
        closeModal();
        showToast(`已导入 ${newEntries.length} 位新人物`);
        if (skipped > 0) {
            alert(`已导入 ${newEntries.length} 位人物，另有 ${skipped} 位因数据结构不正确已跳过。`);
        }
        return { imported: newEntries.length, skipped };
    }

    function importAsNewCharacter() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.style.display = 'none';
        document.body.appendChild(input);
        input.addEventListener('change', () => {
            const file = input.files && input.files[0];
            if (!file) {
                input.remove();
                return;
            }
            const reader = new FileReader();
            reader.onload = () => {
                let charData;
                try {
                    charData = JSON.parse(reader.result);
                } catch (_) {
                    alert('导入失败：文件不是有效的 JSON。');
                    input.remove();
                    return;
                }
                try {
                    if (isRosterBundle(charData)) {
                        importRosterBundle(charData);
                        return;
                    }
                    const validation = app.storage && app.storage.validateCharacterData
                        ? app.storage.validateCharacterData(charData)
                        : { valid: true };
                    if (!validation.valid) {
                        alert(`导入失败：角色数据结构不正确（${validation.reason}）`);
                        return;
                    }
                    flushActiveToRoster();
                    const applied = app.storage.applyCharacterData(charData, true);
                    if (!applied) return;

                    const now = Date.now();
                    const normalizedData = app.storage.buildCharacterData();
                    const newEntry = {
                        id: generateId(),
                        createdAt: now,
                        updatedAt: now,
                        data: cloneData(normalizedData)
                    };
                    rosterState.characters.unshift(newEntry);
                    rosterState.activeId = newEntry.id;

                    if (app.updatePortraitPlaceholder) {
                        app.updatePortraitPlaceholder();
                    }
                    saveRosterToStorage();
                    app.storage.saveToLocalStorage({ force: true });
                    updateRosterBar();
                    closeModal();
                    const summary = extractCharacterSummary(normalizedData);
                    showToast(`已导入新人物「${summary.displayName}」`);
                } finally {
                    input.remove();
                }
            };
            reader.onerror = () => {
                alert('导入失败：无法读取所选文件。');
                input.remove();
            };
            reader.readAsText(file);
        }, { once: true });
        input.click();
    }

    function onCurrentSheetReset() {
        const entry = ensureActiveEntry();
        const blankData = app.storage && app.storage.buildCharacterData
            ? app.storage.buildCharacterData()
            : {};
        entry.data = cloneData(blankData);
        entry.updatedAt = Date.now();
        if (rosterState.characters.length > 1) {
            saveRosterToStorage();
        }
        updateRosterBar();
    }

    function handleModalClick(event) {
        const modal = document.getElementById('characterRosterModal');
        if (event.target === modal) {
            closeModal();
            return;
        }

        const actionBtn = event.target.closest('button[data-roster-action]');
        if (actionBtn) {
            event.stopPropagation();
            const action = actionBtn.dataset.rosterAction;
            const charId = actionBtn.dataset.charId;
            if (action === 'duplicate') {
                duplicateCharacter(charId);
            } else if (action === 'export') {
                exportCharacterById(charId);
            } else if (action === 'delete') {
                clearPendingDelete();
                pendingDeleteId = charId;
                renderRosterModalList();
                pendingDeleteTimer = setTimeout(() => {
                    pendingDeleteId = null;
                    pendingDeleteTimer = null;
                    renderRosterModalList();
                }, DELETE_CONFIRM_TIMEOUT_MS);
            } else if (action === 'confirm-delete') {
                deleteCharacter(charId);
            } else if (action === 'cancel-delete') {
                clearPendingDelete();
                renderRosterModalList();
            }
            return;
        }

        const card = event.target.closest('.roster-card[data-char-id]');
        if (card) {
            switchCharacter(card.dataset.charId);
        }
    }

    function handleModalKeydown(event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const card = event.target.closest('.roster-card[data-char-id]');
        if (!card || event.target.closest('button')) return;
        event.preventDefault();
        switchCharacter(card.dataset.charId);
    }

    function bindEvents() {
        const openBtn = document.getElementById('roster_open_btn');
        const newBtnBar = document.getElementById('roster_new_btn');
        const newBtnModal = document.getElementById('roster_modal_new_btn');
        const importNewBtn = document.getElementById('roster_modal_import_btn');
        const exportAllBtn = document.getElementById('roster_modal_export_all_btn');
        const closeBtn = document.getElementById('roster_modal_close');
        const modal = document.getElementById('characterRosterModal');
        const searchInput = document.getElementById('roster_search_input');
        const searchClear = document.getElementById('roster_search_clear');

        if (openBtn) openBtn.addEventListener('click', openModal);
        if (newBtnBar) newBtnBar.addEventListener('click', () => createNewCharacter());
        if (newBtnModal) newBtnModal.addEventListener('click', () => createNewCharacter());
        if (importNewBtn) importNewBtn.addEventListener('click', importAsNewCharacter);
        if (exportAllBtn) exportAllBtn.addEventListener('click', () => exportAllCharacters());
        if (closeBtn) closeBtn.addEventListener('click', closeModal);
        if (modal) {
            modal.addEventListener('click', handleModalClick);
            modal.addEventListener('keydown', handleModalKeydown);
        }
        if (searchInput) {
            searchInput.addEventListener('input', () => {
                searchQuery = searchInput.value || '';
                if (searchClear) searchClear.hidden = !searchQuery;
                renderRosterModalList();
            });
        }
        if (searchClear) {
            searchClear.addEventListener('click', () => {
                searchQuery = '';
                if (searchInput) {
                    searchInput.value = '';
                    searchInput.focus();
                }
                searchClear.hidden = true;
                renderRosterModalList();
            });
        }

        const syncLiveBarSummary = () => {
            const nameInput = document.getElementById('char_name');
            const cultureSel = document.getElementById('heroic_culture');
            const callingSel = document.getElementById('calling');
            updateRosterBar({
                char_name: nameInput ? nameInput.value : '',
                heroic_culture: cultureSel ? cultureSel.value : '',
                calling: callingSel ? callingSel.value : ''
            });
        };
        const charNameInput = document.getElementById('char_name');
        const cultureSelect = document.getElementById('heroic_culture');
        const callingSelect = document.getElementById('calling');
        if (charNameInput) charNameInput.addEventListener('input', syncLiveBarSummary);
        if (cultureSelect) cultureSelect.addEventListener('change', syncLiveBarSummary);
        if (callingSelect) callingSelect.addEventListener('change', syncLiveBarSummary);
    }

    function init() {
        const stored = readRosterFromStorage();
        const currentSheetData = app.storage && app.storage.buildCharacterData
            ? app.storage.buildCharacterData()
            : {};

        let hasExistingAutosave = false;
        try {
            hasExistingAutosave = Boolean(localStorage.getItem(app.state.autoSaveKey));
        } catch (_) {
            hasExistingAutosave = false;
        }

        if (stored && stored.characters.length > 0) {
            rosterState = stored;
            const active = getActiveEntry();
            if (active && hasExistingAutosave) {
                active.data = cloneData(currentSheetData);
            }
        } else {
            const now = Date.now();
            const initialEntry = {
                id: generateId(),
                createdAt: now,
                updatedAt: now,
                data: cloneData(currentSheetData)
            };
            rosterState = {
                version: 1,
                activeId: initialEntry.id,
                characters: [initialEntry]
            };
            if (hasExistingAutosave) {
                saveRosterToStorage();
            }
        }

        bindEvents();
        updateRosterBar();
    }

    app.roster = {
        STORAGE_KEY: ROSTER_STORAGE_KEY,
        init,
        openModal,
        closeModal,
        createNewCharacter,
        switchCharacter,
        duplicateCharacter,
        deleteCharacter,
        exportCharacterById,
        importAsNewCharacter,
        exportAllCharacters,
        importRosterBundle,
        isRosterBundle,
        syncActiveCharacter,
        onCurrentSheetReset,
        updateRosterBar,
        showToast,
        getRosterState: () => ({
            activeId: rosterState.activeId,
            characters: rosterState.characters.map(c => ({
                id: c.id,
                createdAt: c.createdAt,
                updatedAt: c.updatedAt,
                summary: extractCharacterSummary(c.data)
            }))
        })
    };
})();
