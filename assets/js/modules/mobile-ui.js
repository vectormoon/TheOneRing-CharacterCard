(function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};

    // Keep this query in sync with the mobile layout rules in styles.css.
    const MOBILE_LAYOUT_QUERY = 'screen and (max-width: 820px), '
        + 'screen and (orientation: landscape) and (max-height: 500px) and (max-width: 960px)';

    const MODAL_CANCEL_MAP = [
        ['combatGearModal', 'cancel_combat_gear_btn'],
        ['protectiveGearModal', 'cancel_protective_gear_btn'],
        ['customRewardModal', 'custom_reward_modal_cancel'],
        ['portraitCropModal', 'portrait_crop_cancel'],
        ['characterRosterModal', 'roster_modal_close'],
        ['mobileHudDrawer', 'mobile_hud_drawer_close']
    ];

    function createLoreToggleButton(box, isCompactIcon) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = isCompactIcon ? 'mobile-lore-toggle is-icon-toggle' : 'mobile-lore-toggle';
        btn.setAttribute('aria-expanded', 'false');
        if (box && box.id) {
            btn.setAttribute('aria-controls', box.id);
        }
        if (isCompactIcon) {
            btn.setAttribute('aria-label', '查看效果详情');
            btn.title = '查看效果详情';
            btn.innerHTML =
                '<svg class="mobile-lore-info-icon" viewBox="0 0 20 20" aria-hidden="true">' +
                '<circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
                '<circle cx="10" cy="6.6" r="1" fill="currentColor"/>' +
                '<path d="M10 9.4v4.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
                '</svg>';
            return btn;
        }
        btn.innerHTML =
            '<span class="mobile-lore-toggle-label">详情</span>' +
            '<svg class="mobile-lore-chevron" viewBox="0 0 12 8" aria-hidden="true">' +
            '<path d="M1.5 1.5L6 6.2L10.5 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</svg>';
        return btn;
    }

    function setLoreOpenState(container, toggleBtn, isOpen) {
        if (!container || !toggleBtn) return;
        // Each pair shares a full-width description row on mobile.
        if (isOpen && container.closest('#personal_traits_section')) {
            const openInRow = container.matches('.trait1-item, .trait2-item')
                ? '.trait1-item.is-lore-open, .trait2-item.is-lore-open'
                : '.trait3-item.is-lore-open, .cultural-blessing.is-lore-open';
            const sibling = container.parentNode.querySelector(openInRow);
            if (sibling && sibling !== container) {
                setLoreOpenState(sibling, sibling.querySelector('.mobile-lore-toggle'), false);
            }
        }
        container.classList.toggle('is-lore-open', isOpen);
        toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        if (toggleBtn.classList.contains('is-icon-toggle')) {
            const labelText = (isOpen ? '收起' : '查看') + (toggleBtn.dataset.loreName || '效果') + '详情';
            toggleBtn.setAttribute('aria-label', labelText);
            toggleBtn.title = labelText;
            return;
        }
        const label = toggleBtn.querySelector('.mobile-lore-toggle-label');
        if (label) {
            label.textContent = isOpen ? '收起' : '详情';
        }
    }

    function shouldShowLoreToggle(container, box) {
        const hasText = Boolean((box.textContent || '').trim());
        if (!hasText) return false;
        const rewardSelect = container.querySelector('.reward-select');
        if (rewardSelect && !rewardSelect.value) {
            return false;
        }
        const virtueSelect = container.querySelector('.virtue-select');
        if (virtueSelect && !virtueSelect.value) {
            return false;
        }
        return true;
    }

    function syncLoreToggles(sheetEl) {
        if (!sheetEl) return;
        const boxes = sheetEl.querySelectorAll('.description-box');
        boxes.forEach((box) => {
            const container = box.closest('.info-item, .trait-box');
            if (!container) return;
            const isFeatureSlot = Boolean(container.closest('#rewards_container, #virtues_container'));
            const showToggle = shouldShowLoreToggle(container, box);
            let toggleBtn = null;
            for (let i = 0; i < container.children.length; i += 1) {
                const child = container.children[i];
                if (child.classList && child.classList.contains('mobile-lore-toggle')) {
                    toggleBtn = child;
                    break;
                }
            }
            if (!toggleBtn) {
                if (!showToggle) return;
                const isTrait = container.closest('#personal_traits_section, .cultural-blessing');
                toggleBtn = createLoreToggleButton(box, isFeatureSlot || isTrait);
                if (isTrait) {
                    const label = container.querySelector('label');
                    toggleBtn.dataset.loreName = label.textContent.trim();
                    setLoreOpenState(container, toggleBtn, false);
                    container.insertBefore(toggleBtn, label.nextSibling);
                } else {
                    container.insertBefore(toggleBtn, box);
                }
            }
            toggleBtn.hidden = !showToggle;
            if (!showToggle && container.classList.contains('is-lore-open')) {
                setLoreOpenState(container, toggleBtn, false);
            }
        });
    }

    function setupLoreToggles(sheetEl) {
        if (!sheetEl) return;
        syncLoreToggles(sheetEl);

        sheetEl.addEventListener('click', (event) => {
            const toggleBtn = event.target.closest('.mobile-lore-toggle');
            if (toggleBtn) {
                const container = toggleBtn.closest('.info-item, .trait-box');
                if (!container) return;
                const nextOpen = !container.classList.contains('is-lore-open');
                setLoreOpenState(container, toggleBtn, nextOpen);
                return;
            }

            if (typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_LAYOUT_QUERY).matches) {
                const readonlyInput = event.target.closest('.cultural-blessing input[readonly], .trait3-item input[readonly]');
                if (readonlyInput) {
                    const container = readonlyInput.closest('.info-item, .trait-box');
                    const btn = container ? container.querySelector('.mobile-lore-toggle') : null;
                    if (container && btn && !btn.hidden) {
                        const nextOpen = !container.classList.contains('is-lore-open');
                        setLoreOpenState(container, btn, nextOpen);
                    }
                }
            }
        });

        if (typeof MutationObserver === 'function') {
            let scheduled = false;
            const scheduleSync = () => {
                if (scheduled) return;
                scheduled = true;
                const run = () => {
                    scheduled = false;
                    syncLoreToggles(sheetEl);
                    syncCombatFeatureCounts();
                    syncMobileHudValues();
                };
                if (typeof window.requestAnimationFrame === 'function') {
                    window.requestAnimationFrame(run);
                } else {
                    setTimeout(run, 0);
                }
            };

            const observer = new MutationObserver((mutations) => {
                for (let i = 0; i < mutations.length; i += 1) {
                    const target = mutations[i].target;
                    const el = target && target.nodeType === 1 ? target : target && target.parentElement;
                    if (el && el.closest && (el.closest('.mobile-lore-toggle') || el.closest('.mobile-hud'))) {
                        continue;
                    }
                    scheduleSync();
                    break;
                }
            });
            observer.observe(sheetEl, {
                childList: true,
                subtree: true,
                characterData: true
            });
        }
    }

    function syncCombatFeatureCounts() {
        document.querySelectorAll('.feature-drawer-toggle').forEach(button => {
            const panel = document.getElementById(button.getAttribute('aria-controls'));
            const count = button.querySelector('.feature-selection-count');
            if (!panel || !count) return;
            const selects = Array.from(panel.querySelectorAll('.reward-select, .virtue-select'));
            const total = selects.length;
            const selected = selects.filter(select => select.value).length;
            const display = total > 0 ? `${selected}/${total}` : '0';
            if (count.textContent !== display) count.textContent = display;

            const hasPending = total > 0 && selected < total;
            const isComplete = total > 0 && selected >= total;
            button.classList.toggle('has-pending', hasPending);
            button.classList.toggle('is-complete', isComplete);

            const metaEl = panel.querySelector('.feature-drawer-meta');
            if (metaEl) {
                const metaText = total > 0 ? `已选 ${selected} / ${total}` : '未解锁';
                if (metaEl.textContent !== metaText) metaEl.textContent = metaText;
                metaEl.classList.toggle('has-pending', hasPending);
                metaEl.classList.toggle('is-complete', isComplete);
            }
        });
    }

    function setupSkillTabs() {
        const list = document.querySelector('.skills-tabs');
        if (!list || typeof window.matchMedia !== 'function') return;
        const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
        const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
        const mobile = window.matchMedia(MOBILE_LAYOUT_QUERY);

        function selectTab(index) {
            tabs.forEach((tab, i) => {
                tab.setAttribute('aria-selected', String(i === index));
                tab.tabIndex = i === index ? 0 : -1;
                panels[i].classList.toggle('is-active', i === index);
            });
        }

        function syncLayout() {
            panels.forEach((panel, i) => {
                if (mobile.matches) {
                    panel.setAttribute('role', 'tabpanel');
                    panel.setAttribute('aria-labelledby', tabs[i].id);
                } else {
                    panel.removeAttribute('role');
                    panel.removeAttribute('aria-labelledby');
                }
            });
        }

        tabs.forEach((tab, i) => {
            tab.addEventListener('click', () => selectTab(i));
            tab.addEventListener('keydown', event => {
                let next;
                switch (event.key) {
                    case 'ArrowLeft': next = (i + tabs.length - 1) % tabs.length; break;
                    case 'ArrowRight': next = (i + 1) % tabs.length; break;
                    case 'Home': next = 0; break;
                    case 'End': next = tabs.length - 1; break;
                    default: return;
                }
                event.preventDefault();
                selectTab(next);
                tabs[next].focus();
            });
        });
        selectTab(0);
        syncLayout();
        mobile.addEventListener('change', syncLayout);
        list.classList.add('is-ready');
    }

    function setupCombatFeatures() {
        const section = document.getElementById('section_combat');
        if (!section) return;

        section.addEventListener('click', event => {
            const button = event.target.closest('.feature-drawer-toggle');
            if (!button) return;
            const willOpen = button.getAttribute('aria-expanded') !== 'true';
            if (willOpen) {
                section.querySelectorAll('.feature-drawer-toggle[aria-expanded="true"]').forEach(other => {
                    if (other !== button) {
                        other.setAttribute('aria-expanded', 'false');
                    }
                });
            }
            button.setAttribute('aria-expanded', String(willOpen));
        });
        section.addEventListener('change', syncCombatFeatureCounts);
        section.addEventListener('input', syncCombatFeatureCounts);
        syncCombatFeatureCounts();
    }

    function syncMobileHudDrawerValues() {
        const drawer = document.getElementById('mobileHudDrawer');
        if (!drawer) return;

        const curEnd = (document.getElementById('current_endurance')?.value ?? '').trim() || '0';
        const maxEnd = (document.getElementById('endurance_val')?.textContent || '0').trim();
        const curHope = (document.getElementById('current_hope')?.value ?? '').trim() || '0';
        const maxHope = (document.getElementById('hope_val')?.textContent || '0').trim();
        const loadNum = parseInt(document.getElementById('load_val')?.value || '0', 10) || 0;
        const fatigueNum = parseInt(document.getElementById('fatigue_val')?.value || '0', 10) || 0;
        const shadowNum = parseInt(document.getElementById('shadow_val')?.value || '0', 10) || 0;
        const scarNum = parseInt(document.getElementById('shadow_scar_val')?.value || '0', 10) || 0;
        const parry = (document.getElementById('parry_val')?.textContent || '0').trim();
        const protection = (document.getElementById('total_protection_val')?.textContent || '0D').trim();

        const setText = (id, text) => {
            const el = document.getElementById(id);
            if (el) el.textContent = text;
        };

        setText('mobile_hud_drawer_meta', `招架 ${parry} · 防护 ${protection} · 负重 ${loadNum}`);
        setText('hud_drawer_endurance_val', curEnd);
        setText('hud_drawer_endurance_max', `/ ${maxEnd}`);
        setText('hud_drawer_endurance_hint', `疲惫阈值 ≤ ${loadNum + fatigueNum}`);
        setText('hud_drawer_hope_val', curHope);
        setText('hud_drawer_hope_max', `/ ${maxHope}`);
        setText('hud_drawer_hope_hint', `痛苦阈值 ≤ ${shadowNum + scarNum}`);
        setText('hud_drawer_fatigue_val', String(fatigueNum));
        setText('hud_drawer_shadow_val', String(shadowNum));

        const wearyChecked = Boolean(document.getElementById('status_weary')?.checked);
        const miserableChecked = Boolean(document.getElementById('status_miserable')?.checked);
        const woundedChecked = Boolean(document.getElementById('status_wounded')?.checked);

        const endCard = document.getElementById('hud_drawer_endurance_card');
        if (endCard) endCard.classList.toggle('is-alert', wearyChecked);
        const hopeCard = document.getElementById('hud_drawer_hope_card');
        if (hopeCard) hopeCard.classList.toggle('is-alert', miserableChecked);

        [
            ['hud_drawer_weary_btn', wearyChecked],
            ['hud_drawer_miserable_btn', miserableChecked],
            ['hud_drawer_wounded_btn', woundedChecked]
        ].forEach(([btnId, active]) => {
            const btn = document.getElementById(btnId);
            if (!btn) return;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
    }

    function openMobileHudDrawer() {
        const drawer = document.getElementById('mobileHudDrawer');
        const hud = document.getElementById('mobile_hud');
        if (!drawer) return;
        syncMobileHudDrawerValues();
        drawer.classList.remove('hidden');
        if (hud) hud.setAttribute('aria-expanded', 'true');
    }

    function closeMobileHudDrawer() {
        const drawer = document.getElementById('mobileHudDrawer');
        const hud = document.getElementById('mobile_hud');
        if (!drawer) return;
        drawer.classList.add('hidden');
        if (hud) hud.setAttribute('aria-expanded', 'false');
    }

    function syncResourceCard(id, current, maximum, threshold, thresholdLabel, isAlert) {
        const card = document.getElementById(`${id}_group`);
        const statusBox = card ? card.closest('.square-box-small') : null;
        const meter = document.getElementById(`${id}_meter`);
        const limit = document.getElementById(`${id}_limit`);
        const alert = document.getElementById(`${id}_alert`);
        const fill = document.getElementById(`${id}_fill`);
        const danger = document.getElementById(`${id}_danger`);
        const mark = document.getElementById(`${id}_mark`);
        const thresholdEl = document.getElementById(`${id}_threshold`);
        if (!card || !meter || !limit || !alert) return;

        const max = Math.max(0, Number(maximum?.textContent) || 0);
        const value = Math.max(0, Number(current?.value) || 0);
        const safeThreshold = Math.max(0, Number(threshold) || 0);
        meter.max = Math.max(1, max);
        meter.value = Math.max(0, Math.min(value, max));

        const fillPct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
        const dangerPct = max > 0 ? Math.max(0, Math.min(100, (safeThreshold / max) * 100)) : 0;
        if (fill) fill.style.width = `${fillPct}%`;
        if (danger) danger.style.width = `${dangerPct}%`;
        if (mark) {
            mark.hidden = !(max > 0 && safeThreshold > 0);
            mark.style.left = `${dangerPct}%`;
        }

        if (limit.textContent !== String(max)) limit.textContent = String(max);
        if (thresholdEl) {
            const nextText = `${thresholdLabel} ≤ ${safeThreshold}`;
            if (thresholdEl.textContent !== nextText) thresholdEl.textContent = nextText;
            thresholdEl.classList.toggle('is-reached', max > 0 && value <= safeThreshold);
        }
        card.classList.toggle('is-alert', isAlert);
        if (statusBox) statusBox.classList.toggle('is-alert', isAlert);
        alert.hidden = !isAlert;
    }

    function syncVitalStepperStates() {
        document.querySelectorAll('.mobile-vital-stepper').forEach((wrapper) => {
            const input = wrapper.querySelector('input[type="number"]');
            const minusBtn = wrapper.querySelector('.mobile-stepper-btn-minus');
            if (!input || !minusBtn) return;
            const parsed = parseInt(input.value, 10);
            const currentVal = Number.isNaN(parsed) ? 0 : parsed;
            const minAttr = input.getAttribute('min');
            const minVal = minAttr !== null && minAttr !== '' && !Number.isNaN(parseInt(minAttr, 10))
                ? parseInt(minAttr, 10)
                : 0;
            minusBtn.disabled = Boolean(input.disabled || input.readOnly || currentVal <= minVal);
        });
    }

    function syncMobileHudValues() {
        const hud = document.getElementById('mobile_hud');
        if (!hud) return;
        const curEndEl = document.getElementById('current_endurance');
        const maxEndEl = document.getElementById('endurance_val');
        const curHopeEl = document.getElementById('current_hope');
        const maxHopeEl = document.getElementById('hope_val');
        const parryEl = document.getElementById('parry_val');
        const protectionEl = document.getElementById('total_protection_val');
        const loadEl = document.getElementById('load_val');
        const fatigueEl = document.getElementById('fatigue_val');
        const shadowEl = document.getElementById('shadow_val');
        const scarEl = document.getElementById('shadow_scar_val');

        const hudEnd = document.getElementById('mobile_hud_endurance');
        const hudHope = document.getElementById('mobile_hud_hope');
        const hudParry = document.getElementById('mobile_hud_parry');
        const hudProtection = document.getElementById('mobile_hud_protection');
        const hudLoad = document.getElementById('mobile_hud_load');
        const hudFlags = document.getElementById('mobile_hud_flags');

        if (hudEnd) {
            const cur = curEndEl && curEndEl.value !== '' ? curEndEl.value : '0';
            const max = maxEndEl ? (maxEndEl.textContent || '0').trim() : '0';
            hudEnd.textContent = `${cur}/${max}`;
        }
        if (hudHope) {
            const cur = curHopeEl && curHopeEl.value !== '' ? curHopeEl.value : '0';
            const max = maxHopeEl ? (maxHopeEl.textContent || '0').trim() : '0';
            hudHope.textContent = `${cur}/${max}`;
        }
        if (hudParry) {
            hudParry.textContent = parryEl ? (parryEl.textContent || '0').trim() : '0';
        }
        if (hudProtection) {
            hudProtection.textContent = protectionEl ? (protectionEl.textContent || '0D').trim() : '0D';
        }
        if (hudLoad) {
            hudLoad.textContent = loadEl && loadEl.value !== '' ? loadEl.value : '0';
        }

        const loadNum = parseInt(loadEl?.value || '0', 10) || 0;
        const fatigueNum = parseInt(fatigueEl?.value || '0', 10) || 0;
        const shadowNum = parseInt(shadowEl?.value || '0', 10) || 0;
        const scarNum = parseInt(scarEl?.value || '0', 10) || 0;

        const weary = Boolean(document.getElementById('status_weary')?.checked);
        const miserable = Boolean(document.getElementById('status_miserable')?.checked);
        const wounded = Boolean(document.getElementById('status_wounded')?.checked);

        syncResourceCard('current_endurance', curEndEl, maxEndEl, loadNum + fatigueNum, '疲惫', weary);
        syncResourceCard('current_hope', curHopeEl, maxHopeEl, shadowNum + scarNum, '痛苦', miserable);
        syncVitalStepperStates();

        const endStat = document.getElementById('mobile_hud_endurance_stat');
        if (endStat) endStat.classList.toggle('is-alert', weary);
        const hopeStat = document.getElementById('mobile_hud_hope_stat');
        if (hopeStat) hopeStat.classList.toggle('is-alert', miserable);

        if (hudFlags) {
            const activeFlags = [];
            if (weary) activeFlags.push('疲惫');
            if (miserable) activeFlags.push('痛苦');
            if (wounded) activeFlags.push('重伤');
            hudFlags.textContent = activeFlags.join(' · ');
            hudFlags.hidden = activeFlags.length === 0;
        }

        syncMobileHudDrawerValues();
    }

    function setupMobileHud(sheetEl) {
        const hud = document.getElementById('mobile_hud');
        if (!hud) return;
        hud.hidden = false;
        syncMobileHudValues();

        if (sheetEl) {
            sheetEl.addEventListener('input', syncMobileHudValues);
            sheetEl.addEventListener('change', syncMobileHudValues);
        }

        const drawer = document.getElementById('mobileHudDrawer');
        const closeBtn = document.getElementById('mobile_hud_drawer_close');
        const doneBtn = document.getElementById('mobile_hud_drawer_done');
        const gotoStatusBtn = document.getElementById('mobile_hud_drawer_goto_status');

        hud.addEventListener('click', () => {
            if (!drawer) return;
            if (drawer.classList.contains('hidden')) {
                openMobileHudDrawer();
            } else {
                closeMobileHudDrawer();
            }
        });

        if (closeBtn) closeBtn.addEventListener('click', closeMobileHudDrawer);
        if (doneBtn) doneBtn.addEventListener('click', closeMobileHudDrawer);
        if (gotoStatusBtn) {
            gotoStatusBtn.addEventListener('click', () => {
                closeMobileHudDrawer();
                const statusSection = document.getElementById('section_status');
                if (!statusSection || typeof statusSection.scrollIntoView !== 'function') return;
                const reduceMotion = typeof window.matchMedia === 'function'
                    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                statusSection.scrollIntoView({
                    behavior: reduceMotion ? 'auto' : 'smooth',
                    block: 'start'
                });
            });
        }
        if (drawer) {
            drawer.addEventListener('click', (event) => {
                if (event.target === drawer) {
                    closeMobileHudDrawer();
                    return;
                }
                const stepBtn = event.target.closest('[data-hud-target]');
                if (stepBtn) {
                    const targetInput = document.getElementById(stepBtn.dataset.hudTarget);
                    const delta = parseInt(stepBtn.dataset.hudDelta || '0', 10);
                    if (targetInput && delta) {
                        stepNumericInput(targetInput, delta);
                    }
                    return;
                }
                const condBtn = event.target.closest('[data-hud-condition]');
                if (condBtn) {
                    const checkbox = document.getElementById(condBtn.dataset.hudCondition);
                    if (checkbox) {
                        checkbox.checked = !checkbox.checked;
                        checkbox.dispatchEvent(new Event('change', { bubbles: true }));
                        syncMobileHudValues();
                    }
                }
            });
        }

        if (typeof window.addEventListener !== 'function') return;

        let hudTicking = false;
        const updateHudVisibility = () => {
            hudTicking = false;
            const isMobile = typeof window.matchMedia === 'function'
                && window.matchMedia(MOBILE_LAYOUT_QUERY).matches;
            if (!isMobile) {
                hud.classList.remove('is-visible');
                if (drawer && !drawer.classList.contains('hidden')) {
                    closeMobileHudDrawer();
                }
                return;
            }
            const scrollY = window.scrollY || window.pageYOffset || 0;
            const statusEl = document.getElementById('section_status');
            let statusInView = false;
            if (statusEl && typeof statusEl.getBoundingClientRect === 'function') {
                const rect = statusEl.getBoundingClientRect();
                statusInView = rect.top <= 120 && rect.bottom > 180;
            }
            const shouldShow = scrollY > 360 && !statusInView;
            hud.classList.toggle('is-visible', shouldShow);
            if (shouldShow) {
                syncMobileHudValues();
            }
        };

        window.addEventListener('scroll', () => {
            if (hudTicking) return;
            hudTicking = true;
            if (typeof window.requestAnimationFrame === 'function') {
                window.requestAnimationFrame(updateHudVisibility);
            } else {
                setTimeout(updateHudVisibility, 16);
            }
        }, { passive: true });
        window.addEventListener('resize', updateHudVisibility, { passive: true });
    }

    function setupNavKeyboardAvoidance(nav) {
        if (typeof window.matchMedia !== 'function' || !window.matchMedia('(any-pointer: coarse)').matches) return;

        const viewport = window.visualViewport;
        const keyboardField = 'textarea, input:not([type]), input:is([type="text"], [type="number"], [type="search"], [type="email"], [type="tel"], [type="url"], [type="password"])';
        let referenceWidth = window.innerWidth;
        let referenceHeight = viewport?.height ?? window.innerHeight;

        const syncKeyboardVisibility = () => {
            const field = document.activeElement;
            const editing = field?.matches(keyboardField) && !field.readOnly && !field.disabled
                && field.getAttribute('inputmode') !== 'none';
            const height = viewport?.height ?? window.innerHeight;
            const unzoomed = !viewport || Math.abs(viewport.scale - 1) < 0.02;
            if (window.innerWidth !== referenceWidth || (!editing && unzoomed)) {
                referenceWidth = window.innerWidth;
                referenceHeight = height;
            }
            const lostHeight = Math.max(window.innerHeight, referenceHeight) - height;
            nav.classList.toggle('is-keyboard-hidden', Boolean(editing && unzoomed && lostHeight >= 96));
        };

        viewport?.addEventListener('resize', syncKeyboardVisibility, { passive: true });
        window.addEventListener('resize', syncKeyboardVisibility, { passive: true });
        document.addEventListener('focusin', syncKeyboardVisibility);
        // Wait for focus to settle when moving directly from one input to another.
        document.addEventListener('focusout', () => window.requestAnimationFrame(syncKeyboardVisibility));
        syncKeyboardVisibility();
    }

    function setupMobileNav() {
        const nav = document.getElementById('mobile_nav');
        if (!nav) return;
        const items = Array.from(nav.querySelectorAll('.mobile-nav-item[data-section]'));
        if (!items.length) return;
        setupNavKeyboardAvoidance(nav);

        const hud = document.getElementById('mobile_hud');
        if (hud && typeof ResizeObserver === 'function') {
            const observer = new ResizeObserver(() => {
                const height = hud.offsetHeight;
                const rootStyle = document.documentElement.style;
                if (height) rootStyle.setProperty('--mobile-hud-height', `${height}px`);
                else rootStyle.removeProperty('--mobile-hud-height');
            });
            observer.observe(hud);
        }

        const setActive = (sectionId) => {
            items.forEach((item) => {
                const active = item.dataset.section === sectionId;
                item.classList.toggle('is-active', active);
                if (active) {
                    item.setAttribute('aria-current', 'location');
                } else {
                    item.removeAttribute('aria-current');
                }
            });
        };

        items.forEach((item) => {
            item.addEventListener('click', (event) => {
                const sectionId = item.dataset.section;
                const target = document.getElementById(sectionId);
                if (!target) return;
                event.preventDefault();
                setActive(sectionId);
                const reduceMotion = typeof window.matchMedia === 'function'
                    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                if (typeof target.scrollIntoView === 'function') {
                    target.scrollIntoView({
                        behavior: reduceMotion ? 'auto' : 'smooth',
                        block: 'start'
                    });
                }
            });
        });

        const sections = items
            .map((item) => ({ id: item.dataset.section, el: document.getElementById(item.dataset.section) }))
            .filter((entry) => Boolean(entry.el));

        if (!sections.length || typeof window.addEventListener !== 'function') return;

        let scrollTicking = false;
        const updateActiveOnScroll = () => {
            scrollTicking = false;
            if (typeof window.matchMedia === 'function' && !window.matchMedia(MOBILE_LAYOUT_QUERY).matches) {
                return;
            }
            const docEl = document.documentElement;
            const viewportHeight = window.innerHeight || 0;
            const scrollY = window.scrollY || window.pageYOffset || 0;
            const nearBottom = docEl && (scrollY + viewportHeight >= docEl.scrollHeight - 40);
            if (nearBottom) {
                setActive(sections[sections.length - 1].id);
                return;
            }

            let currentId = sections[0].id;
            const threshold = Math.max((hud?.offsetHeight || 44) + 12, Math.min(180, viewportHeight * 0.28));
            for (let i = 0; i < sections.length; i += 1) {
                const rect = sections[i].el.getBoundingClientRect();
                if (rect.top <= threshold) {
                    currentId = sections[i].id;
                }
            }
            setActive(currentId);
        };

        window.addEventListener('scroll', () => {
            if (scrollTicking) return;
            scrollTicking = true;
            if (typeof window.requestAnimationFrame === 'function') {
                window.requestAnimationFrame(updateActiveOnScroll);
            } else {
                setTimeout(updateActiveOnScroll, 16);
            }
        }, { passive: true });
        window.addEventListener('resize', updateActiveOnScroll, { passive: true });
    }

    function setupTouchTiles(sheetEl) {
        if (!sheetEl) return;
        sheetEl.addEventListener('click', (event) => {
            const tile = event.target.closest('.game-mode-group > div, .status-checkbox-group > div');
            if (!tile) return;
            if (event.target.closest('input, label')) return;
            const input = tile.querySelector('input');
            if (input) input.click();
        });

        sheetEl.addEventListener('focusin', (event) => {
            const input = event.target;
            if (!input || input.tagName !== 'INPUT' || input.type !== 'number' || input.readOnly) return;
            if (typeof window.matchMedia === 'function' && !window.matchMedia(MOBILE_LAYOUT_QUERY).matches) {
                return;
            }
            if (input.value !== '' && typeof input.select === 'function') {
                setTimeout(() => {
                    if (document.activeElement === input) {
                        input.select();
                    }
                }, 0);
            }
        });
    }

    function setupModalAccessibility() {
        const overlays = MODAL_CANCEL_MAP
            .map(([modalId]) => document.getElementById(modalId))
            .filter(Boolean);

        const syncBodyModalLock = () => {
            if (!document.body || !document.body.classList) return;
            const anyOpen = overlays.some((overlay) => !overlay.classList.contains('hidden'));
            document.body.classList.toggle('modal-open', anyOpen);
        };

        if (typeof MutationObserver === 'function' && overlays.length) {
            const observer = new MutationObserver(syncBodyModalLock);
            overlays.forEach((overlay) => {
                observer.observe(overlay, { attributes: true, attributeFilter: ['class'] });
            });
        }

        document.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape') return;
            for (let i = 0; i < MODAL_CANCEL_MAP.length; i += 1) {
                const [modalId, cancelBtnId] = MODAL_CANCEL_MAP[i];
                const modal = document.getElementById(modalId);
                if (modal && !modal.classList.contains('hidden')) {
                    const cancelBtn = document.getElementById(cancelBtnId);
                    if (cancelBtn) {
                        event.preventDefault();
                        cancelBtn.click();
                    }
                    break;
                }
            }
        });
    }

    function setupResponsivePlacement() {
        const portraitBox = document.querySelector('.portrait-box');
        const gameModeBox = document.querySelector('.info-item.game-mode');
        const headerRight = document.querySelector('.header-right');
        const identityGroup = document.querySelector('.identity-group');
        if (!portraitBox || !headerRight || !identityGroup) return;
        const pointsRow = headerRight.querySelector('.points-row');
        const headerExtra = headerRight.querySelector('.header-extra');
        const travelGear = headerExtra?.querySelector('.travel-gear-item');
        const traits = document.getElementById('personal_traits_section');
        const blessing = identityGroup.querySelector('.cultural-blessing');

        // Print preview can report a narrow viewport after beforeprint fires.
        const mql = typeof window.matchMedia === 'function'
            ? window.matchMedia(MOBILE_LAYOUT_QUERY)
            : null;

        const syncPlacement = (forceDesktop = false) => {
            const useMobilePlacement = !forceDesktop && Boolean(mql && mql.matches);
            const blessingParent = useMobilePlacement ? traits : identityGroup;
            if (blessing && blessingParent && blessing.parentNode !== blessingParent) {
                blessingParent.appendChild(blessing);
            }
            const pointsParent = useMobilePlacement ? headerExtra : headerRight;
            if (pointsRow && pointsParent && pointsRow.parentNode !== pointsParent) {
                pointsParent.insertBefore(pointsRow, useMobilePlacement ? travelGear : headerExtra);
            }

            const targetParent = useMobilePlacement ? identityGroup : headerRight;
            const anchor = useMobilePlacement
                ? identityGroup.querySelector('.info-item.char-name')
                : pointsRow;

            if (portraitBox.parentNode !== targetParent) {
                targetParent.insertBefore(portraitBox, anchor || targetParent.firstChild);
            }
            if (gameModeBox) {
                const precedingBox = useMobilePlacement && anchor ? anchor : portraitBox;
                const desiredNext = precedingBox.nextSibling;
                if (gameModeBox.parentNode !== targetParent || gameModeBox !== desiredNext) {
                    targetParent.insertBefore(gameModeBox, desiredNext);
                }
            }
        };

        syncPlacement(false);

        if (mql) {
            const handleMediaChange = () => syncPlacement(false);
            if (typeof mql.addEventListener === 'function') {
                mql.addEventListener('change', handleMediaChange);
            } else if (typeof mql.addListener === 'function') {
                mql.addListener(handleMediaChange);
            }
        }

        if (typeof window.addEventListener === 'function') {
            window.addEventListener('beforeprint', () => syncPlacement(true));
            window.addEventListener('afterprint', () => syncPlacement(false));
        }
    }

    function stepNumericInput(input, delta) {
        if (!input || input.readOnly || input.disabled) return;
        const parsed = parseInt(input.value, 10);
        const base = Number.isNaN(parsed) ? 0 : parsed;
        const minAttr = input.getAttribute('min');
        const minVal = minAttr !== null && minAttr !== '' && !Number.isNaN(parseInt(minAttr, 10))
            ? parseInt(minAttr, 10)
            : 0;
        const next = Math.max(minVal, base + delta);
        input.value = String(next);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        syncMobileHudValues();
    }

    function setupVitalSteppers() {
        const adjustableResources = [
            ['current_endurance', '当前耐力', true],
            ['current_hope', '当前希望', true],
            ['fatigue_val', '劳顿值', false],
            ['shadow_val', '魔影', false],
            ['shadow_scar_val', '伤疤', false]
        ];
        const minusIcon = '<svg class="mobile-stepper-icon" viewBox="0 0 16 16" aria-hidden="true">'
            + '<path d="M3.5 8h9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
        const plusIcon = '<svg class="mobile-stepper-icon" viewBox="0 0 16 16" aria-hidden="true">'
            + '<path d="M8 3.5v9M3.5 8h9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

        adjustableResources.forEach(([id, label, isPrimary]) => {
            const input = document.getElementById(id);
            if (!input || !input.parentNode) return;
            if (input.parentNode.classList && input.parentNode.classList.contains('mobile-vital-stepper')) {
                return;
            }
            const wrapper = document.createElement('div');
            wrapper.className = `mobile-vital-stepper ${isPrimary ? 'is-primary-stepper' : 'is-secondary-stepper'}`;

            const minusBtn = document.createElement('button');
            minusBtn.type = 'button';
            minusBtn.className = 'mobile-stepper-btn mobile-stepper-btn-minus';
            minusBtn.innerHTML = minusIcon;
            minusBtn.setAttribute('aria-label', `减少${label}`);
            minusBtn.addEventListener('click', () => stepNumericInput(input, -1));

            const plusBtn = document.createElement('button');
            plusBtn.type = 'button';
            plusBtn.className = 'mobile-stepper-btn mobile-stepper-btn-plus';
            plusBtn.innerHTML = plusIcon;
            plusBtn.setAttribute('aria-label', `增加${label}`);
            plusBtn.addEventListener('click', () => stepNumericInput(input, 1));

            input.parentNode.insertBefore(wrapper, input);
            wrapper.appendChild(minusBtn);
            wrapper.appendChild(input);
            wrapper.appendChild(plusBtn);
        });

        syncVitalStepperStates();
    }

    function setupPwa() {
        const loc = window.location;
        const canRegisterSw = typeof navigator !== 'undefined'
            && 'serviceWorker' in navigator
            && loc
            && (loc.protocol === 'https:' || loc.hostname === 'localhost' || loc.hostname === '127.0.0.1');

        if (canRegisterSw) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('./sw.js').catch(() => {});
            });
        }

        const installBtn = document.getElementById('pwa-install-btn');
        if (!installBtn || typeof window.addEventListener !== 'function') return;

        const isStandalone = (typeof window.matchMedia === 'function'
            && window.matchMedia('(display-mode: standalone)').matches)
            || Boolean(typeof navigator !== 'undefined' && navigator.standalone);

        if (isStandalone) {
            installBtn.hidden = true;
            return;
        }

        let deferredPrompt = null;

        window.addEventListener('beforeinstallprompt', (event) => {
            event.preventDefault();
            deferredPrompt = event;
            installBtn.hidden = false;
        });

        installBtn.addEventListener('click', async () => {
            if (!deferredPrompt) return;
            deferredPrompt.prompt();
            try {
                const choice = await deferredPrompt.userChoice;
                if (choice && choice.outcome === 'accepted') {
                    installBtn.hidden = true;
                }
            } catch (_) {
                // ignore prompt cancellation errors
            }
            deferredPrompt = null;
        });

        window.addEventListener('appinstalled', () => {
            deferredPrompt = null;
            installBtn.hidden = true;
        });
    }

    function init() {
        if (typeof document === 'undefined') return;
        const sheetEl = document.querySelector('.character-sheet');
        setupResponsivePlacement();
        setupVitalSteppers();
        setupLoreToggles(sheetEl);
        setupSkillTabs();
        setupCombatFeatures();
        setupMobileHud(sheetEl);
        setupMobileNav();
        setupTouchTiles(sheetEl);
        setupModalAccessibility();
        setupPwa();
    }

    app.mobileUI = {
        syncLoreToggles,
        syncMobileHudValues,
        openMobileHudDrawer,
        closeMobileHudDrawer,
        init
    };
})();
