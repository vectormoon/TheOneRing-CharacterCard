(function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};

    const MODAL_CANCEL_MAP = [
        ['combatGearModal', 'cancel_combat_gear_btn'],
        ['protectiveGearModal', 'cancel_protective_gear_btn'],
        ['customRewardModal', 'custom_reward_modal_cancel'],
        ['portraitCropModal', 'portrait_crop_cancel'],
        ['characterRosterModal', 'roster_modal_close']
    ];

    function createLoreToggleButton(box) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mobile-lore-toggle';
        btn.setAttribute('aria-expanded', 'false');
        if (box && box.id) {
            btn.setAttribute('aria-controls', box.id);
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
        container.classList.toggle('is-lore-open', isOpen);
        toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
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
        if (virtueSelect && !virtueSelect.value && box.dataset && box.dataset.virtueKind !== 'locked') {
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
                toggleBtn = createLoreToggleButton(box);
                container.insertBefore(toggleBtn, box);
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

            if (typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 820px)').matches) {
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
        if (hudFlags) {
            const activeFlags = [];
            const weary = document.getElementById('status_weary');
            const miserable = document.getElementById('status_miserable');
            const wounded = document.getElementById('status_wounded');
            if (weary && weary.checked) activeFlags.push('疲惫');
            if (miserable && miserable.checked) activeFlags.push('痛苦');
            if (wounded && wounded.checked) activeFlags.push('重伤');
            if (activeFlags.length > 0) {
                hudFlags.innerHTML = activeFlags
                    .map((flag) => `<span class="mobile-hud-flag">${flag}</span>`)
                    .join('');
                hudFlags.hidden = false;
            } else {
                hudFlags.innerHTML = '';
                hudFlags.hidden = true;
            }
        }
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

        hud.addEventListener('click', () => {
            const statusSection = document.getElementById('section_status');
            if (!statusSection || typeof statusSection.scrollIntoView !== 'function') return;
            const reduceMotion = typeof window.matchMedia === 'function'
                && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            statusSection.scrollIntoView({
                behavior: reduceMotion ? 'auto' : 'smooth',
                block: 'start'
            });
        });

        if (typeof window.addEventListener !== 'function') return;

        let hudTicking = false;
        const updateHudVisibility = () => {
            hudTicking = false;
            const isMobile = typeof window.matchMedia === 'function'
                && window.matchMedia('(max-width: 820px)').matches;
            if (!isMobile) {
                hud.classList.remove('is-visible');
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

    function setupMobileNav() {
        const nav = document.getElementById('mobile_nav');
        if (!nav) return;
        const items = Array.from(nav.querySelectorAll('.mobile-nav-item[data-section]'));
        if (!items.length) return;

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
            if (typeof window.matchMedia === 'function' && !window.matchMedia('(max-width: 820px)').matches) {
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
            const threshold = Math.min(180, viewportHeight * 0.28);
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
            if (typeof window.matchMedia === 'function' && !window.matchMedia('(max-width: 820px)').matches) {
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

    function setupMobileHeroPlacement() {
        const portraitBox = document.querySelector('.portrait-box');
        const gameModeBox = document.querySelector('.info-item.game-mode');
        const headerRight = document.querySelector('.header-right');
        const identityGroup = document.querySelector('.identity-group');
        if (!portraitBox || !headerRight || !identityGroup) return;

        // Print preview can report a narrow viewport after beforeprint fires.
        const mql = typeof window.matchMedia === 'function'
            ? window.matchMedia('screen and (max-width: 820px)')
            : null;

        const syncHeroPlacement = (forceDesktop = false) => {
            const useMobilePlacement = !forceDesktop && Boolean(mql && mql.matches);
            const targetParent = useMobilePlacement ? identityGroup : headerRight;
            const anchor = useMobilePlacement
                ? identityGroup.querySelector('.info-item.char-name')
                : headerRight.querySelector('.points-row');

            if (portraitBox.parentNode !== targetParent) {
                targetParent.insertBefore(portraitBox, anchor || targetParent.firstChild);
            }
            if (gameModeBox) {
                const desiredNext = portraitBox.nextSibling;
                if (gameModeBox.parentNode !== targetParent || gameModeBox !== desiredNext) {
                    targetParent.insertBefore(gameModeBox, portraitBox.nextSibling);
                }
            }
        };

        syncHeroPlacement(false);

        if (mql) {
            const handleMediaChange = () => syncHeroPlacement(false);
            if (typeof mql.addEventListener === 'function') {
                mql.addEventListener('change', handleMediaChange);
            } else if (typeof mql.addListener === 'function') {
                mql.addListener(handleMediaChange);
            }
        }

        if (typeof window.addEventListener === 'function') {
            window.addEventListener('beforeprint', () => syncHeroPlacement(true));
            window.addEventListener('afterprint', () => syncHeroPlacement(false));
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
        const inlineVitals = [
            ['current_endurance', '当前耐力'],
            ['current_hope', '当前希望']
        ];

        inlineVitals.forEach(([id, label]) => {
            const input = document.getElementById(id);
            if (!input || !input.parentNode) return;
            if (input.parentNode.classList && input.parentNode.classList.contains('mobile-vital-stepper')) {
                return;
            }
            const wrapper = document.createElement('div');
            wrapper.className = 'mobile-vital-stepper';

            const minusBtn = document.createElement('button');
            minusBtn.type = 'button';
            minusBtn.className = 'mobile-stepper-btn';
            minusBtn.textContent = '−';
            minusBtn.setAttribute('aria-label', `减少${label}`);
            minusBtn.addEventListener('click', () => stepNumericInput(input, -1));

            const plusBtn = document.createElement('button');
            plusBtn.type = 'button';
            plusBtn.className = 'mobile-stepper-btn';
            plusBtn.textContent = '+';
            plusBtn.setAttribute('aria-label', `增加${label}`);
            plusBtn.addEventListener('click', () => stepNumericInput(input, 1));

            input.parentNode.insertBefore(wrapper, input);
            wrapper.appendChild(minusBtn);
            wrapper.appendChild(input);
            wrapper.appendChild(plusBtn);
        });

        const stackedVitals = [
            ['fatigue_val', '劳顿值'],
            ['shadow_val', '魔影'],
            ['shadow_scar_val', '伤疤']
        ];

        stackedVitals.forEach(([id, label]) => {
            const input = document.getElementById(id);
            if (!input || !input.parentNode) return;
            if (input.parentNode.querySelector('.mobile-stepper-pair')) return;

            const pair = document.createElement('div');
            pair.className = 'mobile-stepper-pair';

            const minusBtn = document.createElement('button');
            minusBtn.type = 'button';
            minusBtn.textContent = '−';
            minusBtn.setAttribute('aria-label', `减少${label}`);
            minusBtn.addEventListener('click', () => stepNumericInput(input, -1));

            const plusBtn = document.createElement('button');
            plusBtn.type = 'button';
            plusBtn.textContent = '+';
            plusBtn.setAttribute('aria-label', `增加${label}`);
            plusBtn.addEventListener('click', () => stepNumericInput(input, 1));

            pair.appendChild(minusBtn);
            pair.appendChild(plusBtn);
            input.parentNode.appendChild(pair);
        });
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
        setupMobileHeroPlacement();
        setupVitalSteppers();
        setupLoreToggles(sheetEl);
        setupMobileHud(sheetEl);
        setupMobileNav();
        setupTouchTiles(sheetEl);
        setupModalAccessibility();
        setupPwa();
    }

    app.mobileUI = {
        syncLoreToggles,
        syncMobileHudValues,
        init
    };
})();
