(function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};

    const MODAL_CANCEL_MAP = [
        ['combatGearModal', 'cancel_combat_gear_btn'],
        ['protectiveGearModal', 'cancel_protective_gear_btn'],
        ['customRewardModal', 'custom_reward_modal_cancel'],
        ['portraitCropModal', 'portrait_crop_cancel']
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

    function syncLoreToggles(sheetEl) {
        if (!sheetEl) return;
        const boxes = sheetEl.querySelectorAll('.description-box');
        boxes.forEach((box) => {
            const container = box.closest('.info-item, .trait-box');
            if (!container) return;
            const hasText = Boolean((box.textContent || '').trim());
            let toggleBtn = null;
            for (let i = 0; i < container.children.length; i += 1) {
                const child = container.children[i];
                if (child.classList && child.classList.contains('mobile-lore-toggle')) {
                    toggleBtn = child;
                    break;
                }
            }
            if (!toggleBtn) {
                if (!hasText) return;
                toggleBtn = createLoreToggleButton(box);
                container.insertBefore(toggleBtn, box);
            }
            toggleBtn.hidden = !hasText;
            if (!hasText && container.classList.contains('is-lore-open')) {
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
                    if (el && el.closest && el.closest('.mobile-lore-toggle')) {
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

    function setupMobilePortraitPlacement() {
        const portraitBox = document.querySelector('.portrait-box');
        const headerRight = document.querySelector('.header-right');
        const identityGroup = document.querySelector('.identity-group');
        if (!portraitBox || !headerRight || !identityGroup) return;

        const mql = typeof window.matchMedia === 'function'
            ? window.matchMedia('(max-width: 820px)')
            : null;

        const syncPortraitPlacement = (forceDesktop = false) => {
            const useMobilePlacement = !forceDesktop && Boolean(mql && mql.matches);
            if (useMobilePlacement) {
                if (portraitBox.parentNode !== identityGroup) {
                    identityGroup.insertBefore(portraitBox, identityGroup.firstChild);
                }
            } else if (portraitBox.parentNode !== headerRight) {
                headerRight.insertBefore(portraitBox, headerRight.firstChild);
            }
        };

        syncPortraitPlacement(false);

        if (mql) {
            const handleMediaChange = () => syncPortraitPlacement(false);
            if (typeof mql.addEventListener === 'function') {
                mql.addEventListener('change', handleMediaChange);
            } else if (typeof mql.addListener === 'function') {
                mql.addListener(handleMediaChange);
            }
        }

        if (typeof window.addEventListener === 'function') {
            window.addEventListener('beforeprint', () => syncPortraitPlacement(true));
            window.addEventListener('afterprint', () => syncPortraitPlacement(false));
        }
    }

    function init() {
        if (typeof document === 'undefined') return;
        const sheetEl = document.querySelector('.character-sheet');
        setupMobilePortraitPlacement();
        setupLoreToggles(sheetEl);
        setupMobileNav();
        setupTouchTiles(sheetEl);
        setupModalAccessibility();
    }

    app.mobileUI = {
        syncLoreToggles,
        init
    };
})();
