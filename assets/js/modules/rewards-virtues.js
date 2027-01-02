(function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};
    const emptyRewardText = '请选择您的勋绩';
    const emptyVirtueText = '请选择您的美德';
    const emptyGeneralVirtueText = '智慧 1 级仅可选择通用美德；将智慧提升至 2 级后解锁文化美德。';
    const customRewardKey = '自定义勋绩';
    const customRewardDescriptionPlaceholder = '请填写自定义勋绩效果。';
    const customRewardEditKey = '__edit_custom_reward__';
    const customRewardOptionPrefix = '__custom_reward__::';
    const BEORNING_SPELL_VIRTUE = '贝奥恩的魔咒';
    const BEORNING_SPELL_MAX = 3;
    const BROKEN_SPELLS_VIRTUE = '未全古咒';
    const BROKEN_SPELLS_MAX = 3;
    const PROWESS_VIRTUE = '巧技';
    const PROWESS_ATTRIBUTES = [
        { key: 'body', label: '体魄' },
        { key: 'heart', label: '心志' },
        { key: 'wits', label: '才智' }
    ];
    const PROWESS_ATTR_SET = new Set(PROWESS_ATTRIBUTES.map(a => a.key));
    const REWARD_TARGET_RULES = {
        '贴身': { kind: 'protective', slots: ['armor', 'helmet'], effectLabel: '防护 +2', emptyHint: '需先装备护甲或头盔' },
        '精工': { kind: 'protective', slots: ['armor', 'helmet', 'shield'], effectLabel: '负重 -2', emptyHint: '需先装备护具' },
        '加固': { kind: 'protective', slots: ['shield'], effectLabel: '招架 +1', emptyHint: '需先装备盾牌' },
        '致命': { kind: 'combat', effectLabel: '致伤 +2', emptyHint: '需先添加作战装备' },
        '深化': { kind: 'combat', effectLabel: '伤害 +1', emptyHint: '需先添加作战装备' },
        '利刃': { kind: 'combat', effectLabel: '命中且技艺骰为 9：致命一击', emptyHint: '需先添加作战装备' }
    };
    const STRENGTH_SKILLS = [
        { id: 'skill_awe', name: '威慑' },
        { id: 'skill_athletics', name: '运动' },
        { id: 'skill_awareness', name: '觉察' },
        { id: 'skill_hunting', name: '狩猎' },
        { id: 'skill_song', name: '歌唱' },
        { id: 'skill_craft', name: '手艺' }
    ];
    const ALL_SKILLS = [
        ...STRENGTH_SKILLS,
        { id: 'skill_enhearten', name: '鼓舞' },
        { id: 'skill_travel', name: '旅行' },
        { id: 'skill_insight', name: '洞悉' },
        { id: 'skill_healing', name: '医疗' },
        { id: 'skill_courtesy', name: '礼仪' },
        { id: 'skill_battle', name: '作战' },
        { id: 'skill_persuade', name: '说服' },
        { id: 'skill_stealth', name: '潜行' },
        { id: 'skill_search', name: '调查' },
        { id: 'skill_explore', name: '探索' },
        { id: 'skill_riddle', name: '暗语' },
        { id: 'skill_lore', name: '学识' }
    ];
    const STRENGTH_SKILL_NAME_MAP = Object.fromEntries(STRENGTH_SKILLS.map(s => [s.id, s.name]));
    const ALL_SKILL_NAME_MAP = Object.fromEntries(ALL_SKILLS.map(s => [s.id, s.name]));
    const BEAR_PAW_SVG = [
        '<svg class="bear-paw-icon" viewBox="0 0 28 28" aria-hidden="true" focusable="false">',
        '<path class="paw-claw" d="M2.3 9.7 L1.5 6.4 L4.1 8.8 Z M7.3 6.5 L7.5 3.1 L9.6 6.1 Z M12.9 5.4 L14 2 L15.1 5.4 Z M18.4 6.1 L20.5 3.1 L20.7 6.5 Z M23.9 8.8 L26.5 6.4 L25.7 9.7 Z"/>',
        '<ellipse class="paw-pad" cx="4.3" cy="12.6" rx="1.75" ry="2.35" transform="rotate(-24 4.3 12.6)"/>',
        '<ellipse class="paw-pad" cx="8.9" cy="9.9" rx="1.85" ry="2.55" transform="rotate(-11 8.9 9.9)"/>',
        '<ellipse class="paw-pad" cx="14" cy="8.9" rx="1.9" ry="2.65"/>',
        '<ellipse class="paw-pad" cx="19.1" cy="9.9" rx="1.85" ry="2.55" transform="rotate(11 19.1 9.9)"/>',
        '<ellipse class="paw-pad" cx="23.7" cy="12.6" rx="1.75" ry="2.35" transform="rotate(24 23.7 12.6)"/>',
        '<path class="paw-pad paw-palm" d="M6.2 18.2 C6.2 15.2 9.6 13.8 14 13.8 C18.4 13.8 21.8 15.2 21.8 18.2 C21.8 21.4 19.4 24.4 16.2 24.4 C15 24.4 14.5 23.7 14 23.7 C13.5 23.7 13 24.4 11.8 24.4 C8.6 24.4 6.2 21.4 6.2 18.2 Z"/>',
        '</svg>'
    ].join('');
    const ANVIL_MARK_SVG = [
        '<svg class="anvil-mark-icon" viewBox="0 0 32 28" aria-hidden="true" focusable="false">',
        '<path class="anvil-body" d="M5 15.2 H28.2 C26.6 18.1 24.4 19.6 21.3 19.6 H8.4 L5.7 18.1 Z"/>',
        '<path class="anvil-body" d="M8.9 20.9 H19.6 L21.5 26.2 H6.9 Z"/>',
        '<path class="anvil-hammer" d="M11.1 13.2 L11.5 6.9 C11.8 4.4 13.4 2.5 15.6 1.8 C14.5 3.6 14.4 5.9 14.6 8.6 L14.7 13.2 Z"/>',
        '<path class="anvil-hammer" d="M15.6 7.5 H17.4 V10.1 H15.6 Z"/>',
        '<path class="anvil-hammer" d="M18.3 8.1 L28.4 7.7 L30.1 8.8 L28.4 9.9 L18.3 9.5 Z"/>',
        '<path class="anvil-spark" d="M9.4 13.5 L5.2 9.9 M16.4 13.6 L19.8 10.6"/>',
        '<path class="anvil-spark" d="M2.2 7.5 L6.2 8.2 M3.7 5.7 L4.7 9.9 M5.6 6.2 L2.8 9.2"/>',
        '<path class="anvil-spark" d="M21 4.4 L25.2 5.4 M22.7 2.8 L23.5 6.9 M24.7 3.3 L21.4 6.3"/>',
        '</svg>'
    ].join('');
    let beorningSpellLimitTimer = null;
    let brokenSpellsLimitTimer = null;
    let wisdomUnlockTimer = null;
    const MAX_FEATURE_SLOTS = 10;
    let lastValidValour = 0;
    let lastValidWisdom = 0;

    function parseFeatureCount(rawValue) {
        if (rawValue === null || rawValue === undefined) return null;
        const text = String(rawValue).trim();
        if (text === '') return null;
        const parsed = Number(text);
        if (!Number.isFinite(parsed)) return null;
        return Math.max(0, Math.min(MAX_FEATURE_SLOTS, Math.trunc(parsed)));
    }

    function clampFeatureCount(rawValue) {
        const parsed = parseFeatureCount(rawValue);
        return parsed === null ? 0 : parsed;
    }

    function getEffectiveValour() {
        const parsed = app.elements && app.elements.valourInput
            ? parseFeatureCount(app.elements.valourInput.value)
            : null;
        return parsed === null ? lastValidValour : parsed;
    }

    function getEffectiveWisdom() {
        const parsed = app.elements && app.elements.wisdomInput
            ? parseFeatureCount(app.elements.wisdomInput.value)
            : null;
        return parsed === null ? lastValidWisdom : parsed;
    }

    function syncFeatureCounts() {
        if (app.elements && app.elements.valourInput) {
            const valour = clampFeatureCount(app.elements.valourInput.value);
            lastValidValour = valour;
            app.elements.valourInput.value = String(valour);
        }
        if (app.elements && app.elements.wisdomInput) {
            const wisdom = clampFeatureCount(app.elements.wisdomInput.value);
            lastValidWisdom = wisdom;
            app.elements.wisdomInput.value = String(wisdom);
        }
    }

    function getRewardTargetRules() {
        return REWARD_TARGET_RULES;
    }

    function getRewardTargets() {
        if (!app.elements || !app.elements.rewardsContainer) return [];
        return Array.from(app.elements.rewardsContainer.querySelectorAll('.info-item')).map((item) => {
            const targetSelect = item.querySelector('.reward-target-select');
            const rewardSelect = item.querySelector('.reward-select');
            const rewardKey = rewardSelect ? rewardSelect.value : '';
            if (!rewardKey || !Object.prototype.hasOwnProperty.call(REWARD_TARGET_RULES, rewardKey)) {
                return '';
            }
            return targetSelect ? (targetSelect.value || '') : '';
        });
    }

    function getBoundRewardsForTarget(targetKey) {
        if (!targetKey || !app.elements || !app.elements.rewardsContainer) return [];
        const bound = [];
        app.elements.rewardsContainer.querySelectorAll('.info-item').forEach((item) => {
            const rewardSelect = item.querySelector('.reward-select');
            const targetSelect = item.querySelector('.reward-target-select');
            if (!rewardSelect || !targetSelect) return;
            const rewardKey = rewardSelect.value;
            if (!rewardKey || !Object.prototype.hasOwnProperty.call(REWARD_TARGET_RULES, rewardKey)) return;
            if (targetSelect.value === targetKey && !bound.includes(rewardKey)) {
                bound.push(rewardKey);
            }
        });
        return bound;
    }

    function getEligibleOptionsForReward(rewardKey, bindableGear) {
        const rule = REWARD_TARGET_RULES[rewardKey];
        if (!rule || !bindableGear) return [];
        if (rule.kind === 'combat') {
            return (bindableGear.combat || []).map(item => ({
                value: item.key,
                label: item.label,
                pillLabel: item.pillLabel || item.label
            }));
        }
        const out = [];
        (rule.slots || []).forEach((slot) => {
            const item = bindableGear.protective ? bindableGear.protective[slot] : null;
            if (item && item.equipped) {
                out.push({
                    value: item.key,
                    label: item.label,
                    pillLabel: item.pillLabel || item.label
                });
            }
        });
        return out;
    }

    function syncRewardSlotPillAndMeta(item, rewardKey, eligible, resolvedTarget) {
        const wrap = item.querySelector('.reward-target-pill-wrap');
        const pillTextEl = item.querySelector('.reward-target-pill-label');
        const descBox = item.querySelector('.description-box');
        const rule = REWARD_TARGET_RULES[rewardKey];

        if (!rule) {
            if (wrap) {
                wrap.hidden = true;
                wrap.classList.remove('is-bound', 'needs-target', 'is-empty-pool');
                wrap.removeAttribute('title');
                delete wrap.dataset.effect;
                delete wrap.dataset.emptyHint;
            }
            if (pillTextEl) pillTextEl.textContent = '';
            if (descBox) {
                delete descBox.dataset.rewardMeta;
                delete descBox.dataset.rewardBound;
            }
            return;
        }

        const matchedOpt = resolvedTarget
            ? eligible.find(opt => opt.value === resolvedTarget)
            : null;
        const isBound = Boolean(matchedOpt);
        const hasEligible = eligible.length > 0;

        if (wrap) {
            wrap.hidden = false;
            wrap.classList.toggle('is-bound', isBound);
            wrap.classList.toggle('needs-target', !isBound && hasEligible);
            wrap.classList.toggle('is-empty-pool', !isBound && !hasEligible);
            wrap.dataset.effect = rule.effectLabel || '';
            if (!isBound && !hasEligible && rule.emptyHint) {
                wrap.dataset.emptyHint = rule.emptyHint;
            } else {
                delete wrap.dataset.emptyHint;
            }
            if (isBound) {
                wrap.title = `已绑定：${matchedOpt.label}（${rule.effectLabel}）· 点击切换或解绑`;
            } else if (hasEligible) {
                wrap.title = `点击绑定目标装备以自动生效（${rule.effectLabel}）`;
            } else {
                wrap.title = `请先在下方装备栏添加适用装备（${rule.effectLabel}）`;
            }
        }
        if (pillTextEl) {
            pillTextEl.textContent = isBound
                ? matchedOpt.pillLabel
                : (hasEligible ? '待绑定' : '未装备');
        }
        if (descBox) {
            descBox.dataset.rewardMeta = isBound
                ? `已绑定：${matchedOpt.label} · ${rule.effectLabel}`
                : (hasEligible ? `待绑定装备 · ${rule.effectLabel}` : `暂无适用装备 · ${rule.effectLabel}`);
            descBox.dataset.rewardBound = isBound ? 'true' : 'false';
        }
    }

    function refreshRewardTargetSelectors(options = {}) {
        const { recalculate = true } = options;
        if (!app.elements || !app.elements.rewardsContainer) return;
        const bindableGear = app.gear && app.gear.getBindableGearList
            ? app.gear.getBindableGearList()
            : { combat: [], protective: {} };

        const items = Array.from(app.elements.rewardsContainer.querySelectorAll('.info-item'));
        const slotEntries = items.map((item) => {
            const rewardSelect = item.querySelector('.reward-select');
            const targetSelect = item.querySelector('.reward-target-select');
            return {
                item,
                rewardSelect,
                targetSelect,
                rewardKey: rewardSelect ? rewardSelect.value : '',
                prevTarget: targetSelect ? targetSelect.value : ''
            };
        });

        // Track claimed (rewardKey -> Set of targetKeys) across slots to prevent duplicating the same reward on the same gear item.
        const claimedByReward = new Map();
        slotEntries.forEach((entry) => {
            const { rewardKey, prevTarget } = entry;
            if (!rewardKey || !Object.prototype.hasOwnProperty.call(REWARD_TARGET_RULES, rewardKey) || !prevTarget) {
                entry.resolvedTarget = '';
                return;
            }
            const eligible = getEligibleOptionsForReward(rewardKey, bindableGear);
            const stillExists = eligible.some(opt => opt.value === prevTarget);
            if (!stillExists) {
                entry.resolvedTarget = '';
                return;
            }
            if (!claimedByReward.has(rewardKey)) claimedByReward.set(rewardKey, new Set());
            const claimedSet = claimedByReward.get(rewardKey);
            if (claimedSet.has(prevTarget)) {
                entry.resolvedTarget = '';
                return;
            }
            claimedSet.add(prevTarget);
            entry.resolvedTarget = prevTarget;
        });

        slotEntries.forEach((entry) => {
            const { item, targetSelect, rewardKey, resolvedTarget } = entry;
            if (!targetSelect) return;
            const rule = REWARD_TARGET_RULES[rewardKey];
            if (!rule) {
                targetSelect.hidden = true;
                targetSelect.innerHTML = '<option value="">--不绑定--</option>';
                targetSelect.value = '';
                targetSelect.classList.remove('needs-target');
                item.classList.remove('has-reward-target');
                syncRewardSlotPillAndMeta(item, '', [], '');
                return;
            }

            const eligible = getEligibleOptionsForReward(rewardKey, bindableGear);
            const claimedSet = claimedByReward.get(rewardKey) || new Set();
            targetSelect.innerHTML = '';

            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = eligible.length > 0
                ? (resolvedTarget ? '解除绑定' : `选择装备（${rule.effectLabel}）`)
                : '暂无适用装备';
            targetSelect.appendChild(placeholder);

            eligible.forEach((opt) => {
                const optionEl = document.createElement('option');
                optionEl.value = opt.value;
                optionEl.textContent = opt.label;
                if (claimedSet.has(opt.value) && opt.value !== resolvedTarget) {
                    optionEl.disabled = true;
                }
                targetSelect.appendChild(optionEl);
            });

            targetSelect.value = resolvedTarget || '';
            targetSelect.hidden = false;
            targetSelect.classList.toggle('needs-target', eligible.length > 0 && !targetSelect.value);
            item.classList.add('has-reward-target');
            syncRewardSlotPillAndMeta(item, rewardKey, eligible, resolvedTarget);
        });

        if (recalculate && !app.state.isRestoring && app.gear && app.gear.recalculateGearEffects) {
            app.gear.recalculateGearEffects();
            if (app.core && app.core.updateAttributes) {
                app.core.updateAttributes();
            }
        }
    }

    function applyRewardTargets(targets) {
        if (!Array.isArray(targets) || !app.elements || !app.elements.rewardsContainer) return;
        const bindableGear = app.gear && app.gear.getBindableGearList
            ? app.gear.getBindableGearList()
            : { combat: [], protective: {} };
        const items = Array.from(app.elements.rewardsContainer.querySelectorAll('.info-item'));
        items.forEach((item, index) => {
            const rewardSelect = item.querySelector('.reward-select');
            const targetSelect = item.querySelector('.reward-target-select');
            if (!rewardSelect || !targetSelect) return;
            const rewardKey = rewardSelect.value;
            const desired = typeof targets[index] === 'string' ? targets[index] : '';
            if (!rewardKey || !Object.prototype.hasOwnProperty.call(REWARD_TARGET_RULES, rewardKey)) {
                targetSelect.value = '';
                return;
            }
            const eligible = getEligibleOptionsForReward(rewardKey, bindableGear);
            targetSelect.innerHTML = '<option value="">--选择绑定装备--</option>';
            eligible.forEach((opt) => {
                const optionEl = document.createElement('option');
                optionEl.value = opt.value;
                optionEl.textContent = opt.label;
                targetSelect.appendChild(optionEl);
            });
            targetSelect.value = eligible.some(opt => opt.value === desired) ? desired : '';
        });
        refreshRewardTargetSelectors({ recalculate: false });
    }

    function updateRewardOptions(options = {}) {
        const rewardSelects = app.elements.rewardsContainer.querySelectorAll('.reward-select');
        rewardSelects.forEach(select => {
            Array.from(select.options).forEach(option => {
                option.disabled = false;
            });
        });
        refreshRewardTargetSelectors(options);
    }

    function isGeneralVirtue(virtueName) {
        return Boolean(virtueName && Object.prototype.hasOwnProperty.call(generalVirtuesData, virtueName));
    }

    function isVirtueAllowedInSelect(select, virtueName) {
        if (!virtueName) return true;
        if (select && select.dataset.allowCultural === 'false' && !isGeneralVirtue(virtueName)) {
            return false;
        }
        return true;
    }

    function hasSelectableVirtueOption(select, virtueName) {
        if (!select || !virtueName) return false;
        return Array.from(select.options).some(
            option => option.value === virtueName && option.dataset.culturalLocked !== 'true'
        );
    }

    function normalizeSavedVirtuesForSlots(savedVirtues, slotCount) {
        const result = Array.from({ length: slotCount }, (_, idx) => {
            const raw = Array.isArray(savedVirtues) ? savedVirtues[idx] : '';
            return typeof raw === 'string' ? raw : '';
        });
        if (slotCount >= 2 && result[0] && !isGeneralVirtue(result[0])) {
            let swapIndex = result.findIndex((value, idx) => idx >= 1 && isGeneralVirtue(value));
            if (swapIndex === -1) {
                swapIndex = result.findIndex((value, idx) => idx >= 1 && !value);
            }
            if (swapIndex !== -1) {
                const temp = result[0];
                result[0] = result[swapIndex];
                result[swapIndex] = temp;
            }
        }
        if (slotCount >= 1 && result[0] && !isGeneralVirtue(result[0])) {
            result[0] = '';
        }
        return result;
    }

    function describeVirtueSlotNormalization(savedVirtues, resolvedVirtues, slotCount) {
        if (!Array.isArray(savedVirtues) || !Array.isArray(resolvedVirtues) || slotCount < 1) {
            return null;
        }
        const rawFirst = typeof savedVirtues[0] === 'string' ? savedVirtues[0] : '';
        if (!rawFirst || isGeneralVirtue(rawFirst)) {
            return null;
        }
        const movedIndex = resolvedVirtues.findIndex((value, idx) => idx >= 1 && value === rawFirst);
        if (movedIndex !== -1) {
            return { type: 'moved', virtue: rawFirst, targetSlot: movedIndex + 1 };
        }
        if (resolvedVirtues[0] !== rawFirst) {
            return { type: 'cleared', virtue: rawFirst };
        }
        return null;
    }

    function updateVirtueDescriptionBox(select, descBox, cultureOverride) {
        if (!select || !descBox) return;
        const allowCultural = select.dataset.allowCultural !== 'false';
        const selectedVirtue = select.value;
        const infoItem = select.closest('.info-item');
        if (infoItem) {
            const hasSelection = Boolean(selectedVirtue);
            infoItem.classList.toggle('has-virtue-selected', hasSelection);
            const slotTag = infoItem.querySelector('.virtue-slot-tag');
            if (slotTag) {
                slotTag.hidden = hasSelection;
            }
        }
        const currentCulture = cultureOverride !== undefined
            ? cultureOverride
            : (app.elements && app.elements.heroicCultureSelect ? app.elements.heroicCultureSelect.value : '');

        if (!selectedVirtue) {
            descBox.dataset.virtueKind = allowCultural ? 'empty' : 'locked';
            descBox.dataset.virtueMeta = allowCultural ? '智慧 2 级+ · 通用 / 文化美德' : '智慧 1 级 · 仅限通用美德';
            descBox.innerText = allowCultural ? emptyVirtueText : emptyGeneralVirtueText;
            return;
        }

        if (isGeneralVirtue(selectedVirtue)) {
            descBox.dataset.virtueKind = 'general';
            descBox.dataset.virtueMeta = allowCultural ? '通用美德' : '通用美德 · 智慧 1 级栏位';
            descBox.innerText = generalVirtuesData[selectedVirtue] || '';
            return;
        }

        const cultureVirtues = currentCulture && cultureSpecificVirtuesData[currentCulture]
            ? cultureSpecificVirtuesData[currentCulture]
            : null;
        descBox.dataset.virtueKind = 'cultural';
        descBox.dataset.virtueMeta = currentCulture ? `文化美德 · ${currentCulture}` : '文化美德';
        descBox.innerText = (cultureVirtues && cultureVirtues[selectedVirtue]) || '';
    }

    function updateVirtueOptions() {
        const virtueSelects = document.querySelectorAll('.virtue-select');
        const selectedValues = Array.from(virtueSelects).map(s => s.value).filter(v => v);

        virtueSelects.forEach(select => {
            const allowCultural = select.dataset.allowCultural !== 'false';
            Array.from(select.options).forEach(option => {
                if (option.dataset.culturalLocked === 'true' || (!allowCultural && option.value && !isGeneralVirtue(option.value))) {
                    option.disabled = true;
                } else if (option.value && selectedValues.includes(option.value) && option.value !== select.value) {
                    option.disabled = true;
                } else {
                    option.disabled = false;
                }
            });
        });

        syncBeorningSpellUI();
        syncBrokenSpellsUI();
        syncProwessUI();
    }

    function hasProwessVirtue() {
        const selects = document.querySelectorAll('.virtue-select');
        return Array.from(selects).some(select => select.value === PROWESS_VIRTUE);
    }

    function normalizeProwessAttribute(rawAttr) {
        if (typeof rawAttr !== 'string') return '';
        const cleaned = rawAttr.trim();
        return PROWESS_ATTR_SET.has(cleaned) ? cleaned : '';
    }

    function getProwessAttribute() {
        if (!hasProwessVirtue()) return '';
        return normalizeProwessAttribute(app.state.prowessAttribute);
    }

    function getProwessTNBonus(attrKey) {
        return getProwessAttribute() === attrKey ? 1 : 0;
    }

    function setProwessAttribute(rawAttr) {
        app.state.prowessAttribute = normalizeProwessAttribute(rawAttr);
        syncProwessUI();
        if (!app.state.isRestoring && app.core && app.core.updateAttributes) {
            app.core.updateAttributes();
        }
    }

    function getActiveProwessVirtueItem() {
        const selects = document.querySelectorAll('.virtue-select');
        const activeSelect = Array.from(selects).find(select => select.value === PROWESS_VIRTUE);
        return activeSelect ? activeSelect.closest('.info-item') : null;
    }

    function syncProwessUI() {
        const activeVirtueItem = getActiveProwessVirtueItem();
        const active = Boolean(activeVirtueItem);
        if (!active && !app.state.isRestoring) {
            app.state.prowessAttribute = '';
        }
        const selectedAttr = active ? normalizeProwessAttribute(app.state.prowessAttribute) : '';
        if (active) {
            app.state.prowessAttribute = selectedAttr;
        }

        document.querySelectorAll('#virtues_container .info-item.has-prowess-picker').forEach((item) => {
            if (item !== activeVirtueItem) {
                item.classList.remove('has-prowess-picker');
            }
        });

        let picker = document.getElementById('prowess_attr_picker');
        if (active && activeVirtueItem) {
            if (!picker) {
                picker = document.createElement('div');
                picker.id = 'prowess_attr_picker';
                picker.className = 'prowess-attr-picker';
                picker.setAttribute('role', 'group');
                picker.setAttribute('aria-label', '巧技：选择目标值 -1 的属性');
                PROWESS_ATTRIBUTES.forEach((attr) => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'prowess-attr-btn';
                    btn.dataset.attr = attr.key;
                    btn.setAttribute('aria-pressed', 'false');
                    btn.textContent = `${attr.label} -1`;
                    picker.appendChild(btn);
                });
            }
            const descBox = activeVirtueItem.querySelector('.description-box');
            if (picker.parentNode !== activeVirtueItem) {
                if (descBox) {
                    activeVirtueItem.insertBefore(picker, descBox);
                } else {
                    activeVirtueItem.appendChild(picker);
                }
            }
            activeVirtueItem.classList.add('has-prowess-picker');
            picker.hidden = false;
            picker.querySelectorAll('.prowess-attr-btn').forEach((btn) => {
                const isSelected = btn.dataset.attr === selectedAttr;
                btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
                btn.classList.toggle('is-selected', isSelected);
            });
        } else if (picker) {
            picker.hidden = true;
            picker.remove();
        }

        if (app.core && app.core.syncProwessTNBadges) {
            app.core.syncProwessTNBadges();
        }
    }

    function getSkillRankCount(skillId) {
        const container = document.getElementById(skillId);
        if (!container) return 0;
        return container.querySelectorAll('input:checked').length;
    }

    function hasBrokenSpellsVirtue() {
        const selects = document.querySelectorAll('.virtue-select');
        return Array.from(selects).some(select => select.value === BROKEN_SPELLS_VIRTUE);
    }

    function normalizeBrokenSpellMarks(rawMarks, options = {}) {
        const { requireRank = false } = options;
        if (!Array.isArray(rawMarks)) return [];
        const unique = [];
        for (const id of rawMarks) {
            if (typeof id !== 'string') continue;
            if (!Object.prototype.hasOwnProperty.call(ALL_SKILL_NAME_MAP, id)) continue;
            if (requireRank && getSkillRankCount(id) < 1) continue;
            if (!unique.includes(id)) unique.push(id);
            if (unique.length >= BROKEN_SPELLS_MAX) break;
        }
        return unique;
    }

    function getBrokenSpellMarks() {
        if (!hasBrokenSpellsVirtue()) return [];
        return normalizeBrokenSpellMarks(app.state.brokenSpellMarks, { requireRank: true });
    }

    function setBrokenSpellMarks(rawMarks) {
        app.state.brokenSpellMarks = normalizeBrokenSpellMarks(rawMarks, { requireRank: true });
        syncBrokenSpellsUI();
    }

    function triggerBrokenSpellsLimitFeedback() {
        const badge = document.getElementById('broken_spells_badge');
        if (badge) {
            badge.classList.remove('is-limit-hit');
            badge.classList.add('is-limit-hit');
        }
        if (brokenSpellsLimitTimer) clearTimeout(brokenSpellsLimitTimer);
        brokenSpellsLimitTimer = setTimeout(() => {
            brokenSpellsLimitTimer = null;
            if (badge) badge.classList.remove('is-limit-hit');
        }, 500);
    }

    function triggerAnvilIneligibleFeedback(skillId) {
        const skillsSection = document.getElementById('skills_section');
        if (!skillsSection) return;
        const btn = skillsSection.querySelector(`.anvil-mark-btn[data-skill-id="${skillId}"]`);
        if (!btn) return;
        const skillItem = btn.closest('.skill-item');
        btn.classList.remove('is-ineligible-shake');
        btn.classList.add('is-ineligible-shake');
        if (skillItem) {
            skillItem.classList.remove('needs-rank-hint');
            skillItem.classList.add('needs-rank-hint');
        }
        setTimeout(() => {
            btn.classList.remove('is-ineligible-shake');
            if (skillItem) skillItem.classList.remove('needs-rank-hint');
        }, 520);
    }

    function toggleBrokenSpellMark(skillId) {
        if (!hasBrokenSpellsVirtue()) return false;
        if (!Object.prototype.hasOwnProperty.call(ALL_SKILL_NAME_MAP, skillId)) return false;

        const current = normalizeBrokenSpellMarks(app.state.brokenSpellMarks, { requireRank: true });
        const existingIdx = current.indexOf(skillId);
        let stampedNow = false;

        if (existingIdx !== -1) {
            current.splice(existingIdx, 1);
        } else {
            if (getSkillRankCount(skillId) < 1) {
                triggerAnvilIneligibleFeedback(skillId);
                return false;
            }
            if (current.length >= BROKEN_SPELLS_MAX) {
                triggerBrokenSpellsLimitFeedback();
                return false;
            }
            current.push(skillId);
            stampedNow = true;
        }

        app.state.brokenSpellMarks = current;
        syncBrokenSpellsUI({ stampedSkillId: stampedNow ? skillId : null });

        if (!app.state.isRestoring && app.storage && app.storage.scheduleAutoSave) {
            app.storage.scheduleAutoSave(200);
        }
        return true;
    }

    function ensureBrokenSpellsControls() {
        ALL_SKILLS.forEach(skill => {
            const rankEl = document.getElementById(skill.id);
            if (!rankEl) return;
            const skillItem = rankEl.closest('.skill-item');
            if (!skillItem || skillItem.querySelector('.anvil-mark-btn')) return;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'anvil-mark-btn';
            btn.dataset.skillId = skill.id;
            btn.setAttribute('aria-pressed', 'false');
            btn.setAttribute('aria-disabled', 'false');
            btn.setAttribute('aria-label', `未全古咒铁砧印记：${skill.name}`);
            btn.title = `点击为「${skill.name}」打上铁砧印记（未全古咒）`;
            btn.innerHTML = ANVIL_MARK_SVG;

            const nameLabel = skillItem.querySelector('.skill-name-label');
            if (nameLabel && nameLabel.parentNode === skillItem) {
                skillItem.insertBefore(btn, nameLabel);
            } else {
                skillItem.appendChild(btn);
            }
        });
    }

    function getActiveBrokenSpellsVirtueItem() {
        const selects = document.querySelectorAll('.virtue-select');
        const activeSelect = Array.from(selects).find(select => select.value === BROKEN_SPELLS_VIRTUE);
        return activeSelect ? activeSelect.closest('.info-item') : null;
    }

    function syncBrokenSpellsUI(options = {}) {
        const { stampedSkillId = null, pruneInvalid = false } = options;
        ensureBrokenSpellsControls();

        const activeVirtueItem = getActiveBrokenSpellsVirtueItem();
        const active = Boolean(activeVirtueItem);
        const prevMarks = Array.isArray(app.state.brokenSpellMarks) ? app.state.brokenSpellMarks : [];
        if (!active && !app.state.isRestoring) {
            app.state.brokenSpellMarks = [];
        }
        const shouldRequireRank = !app.state.isRestoring || pruneInvalid;
        const marks = active
            ? normalizeBrokenSpellMarks(app.state.brokenSpellMarks, { requireRank: shouldRequireRank })
            : [];
        const didPrune = active && shouldRequireRank && marks.length !== prevMarks.length;
        if (active) {
            app.state.brokenSpellMarks = marks;
        }
        const isFull = marks.length >= BROKEN_SPELLS_MAX;

        document.querySelectorAll('#virtues_container .info-item.has-broken-spells-badge').forEach(item => {
            if (item !== activeVirtueItem) {
                item.classList.remove('has-broken-spells-badge');
            }
        });

        let badge = document.getElementById('broken_spells_badge');
        if (active && activeVirtueItem) {
            if (!badge) {
                badge = document.createElement('span');
                badge.id = 'broken_spells_badge';
                badge.className = 'broken-spells-badge';
                badge.setAttribute('aria-live', 'polite');
                badge.title = '未全古咒：在任意 3 项至少拥有 1 个等级的技能上打上铁砧印记（消耗 1 希望点可获得魔法成功）';
                badge.innerHTML = `${ANVIL_MARK_SVG}<span class="broken-spells-count">0/${BROKEN_SPELLS_MAX}</span>`;
            }
            if (badge.parentNode !== activeVirtueItem) {
                activeVirtueItem.appendChild(badge);
            }
            activeVirtueItem.classList.add('has-broken-spells-badge');
            badge.hidden = false;
            badge.classList.toggle('is-complete', isFull);
            const countEl = badge.querySelector('.broken-spells-count');
            if (countEl) {
                countEl.textContent = `${marks.length}/${BROKEN_SPELLS_MAX}`;
            }
        } else if (badge) {
            badge.hidden = true;
            badge.remove();
        }

        const skillsSection = document.getElementById('skills_section');
        if (skillsSection) {
            skillsSection.classList.toggle('broken-spells-active', active);
            skillsSection.classList.toggle('broken-spells-full', active && isFull);

            skillsSection.querySelectorAll('.anvil-mark-btn').forEach(btn => {
                const skillId = btn.dataset.skillId;
                const skillName = ALL_SKILL_NAME_MAP[skillId] || '';
                const rank = getSkillRankCount(skillId);
                const isEligible = rank >= 1;
                const isMarked = active && isEligible && marks.includes(skillId);
                const isIneligible = active && !isEligible;
                const isAtLimit = active && isFull && !isMarked && isEligible;
                const skillItem = btn.closest('.skill-item');

                btn.setAttribute('aria-pressed', isMarked ? 'true' : 'false');
                btn.setAttribute('aria-disabled', (isIneligible || isAtLimit) ? 'true' : 'false');
                btn.classList.toggle('is-marked', isMarked);
                btn.classList.toggle('is-ineligible', isIneligible);
                btn.classList.toggle('is-at-limit', isAtLimit);
                if (skillItem) {
                    skillItem.classList.toggle('has-anvil-mark', isMarked);
                }

                if (isMarked) {
                    btn.title = `「${skillName}」已打上铁砧印记（消耗 1 希望点可获得魔法成功；点击取消）`;
                } else if (isIneligible) {
                    btn.title = `「${skillName}」当前为 0 级，需至少拥有 1 个等级才可标记（未全古咒）`;
                } else if (isAtLimit) {
                    btn.title = `已选满 ${BROKEN_SPELLS_MAX} 项技能，请先取消任一铁砧印记`;
                } else {
                    btn.title = `点击为「${skillName}」打上铁砧印记（未全古咒 ${marks.length}/${BROKEN_SPELLS_MAX}）`;
                }

                if (stampedSkillId && skillId === stampedSkillId && isMarked) {
                    btn.classList.remove('just-stamped');
                    btn.classList.add('just-stamped');
                    setTimeout(() => btn.classList.remove('just-stamped'), 320);
                }
            });
        }

        if (didPrune && !app.state.isRestoring && app.storage && app.storage.scheduleAutoSave) {
            app.storage.scheduleAutoSave(200);
        }
    }

    function hasBeorningSpellVirtue() {
        const selects = document.querySelectorAll('.virtue-select');
        return Array.from(selects).some(select => select.value === BEORNING_SPELL_VIRTUE);
    }

    function normalizeBeorningSpellMarks(rawMarks) {
        if (!Array.isArray(rawMarks)) return [];
        const unique = [];
        for (const id of rawMarks) {
            if (typeof id !== 'string') continue;
            if (!Object.prototype.hasOwnProperty.call(STRENGTH_SKILL_NAME_MAP, id)) continue;
            if (!unique.includes(id)) unique.push(id);
            if (unique.length >= BEORNING_SPELL_MAX) break;
        }
        return unique;
    }

    function getBeorningSpellMarks() {
        if (!hasBeorningSpellVirtue()) return [];
        return normalizeBeorningSpellMarks(app.state.beorningSpellMarks);
    }

    function setBeorningSpellMarks(rawMarks) {
        app.state.beorningSpellMarks = normalizeBeorningSpellMarks(rawMarks);
        syncBeorningSpellUI();
    }

    function triggerBeorningLimitFeedback() {
        const badge = document.getElementById('beorning_spell_badge');
        if (badge) {
            badge.classList.remove('is-limit-hit');
            badge.classList.add('is-limit-hit');
        }
        if (beorningSpellLimitTimer) clearTimeout(beorningSpellLimitTimer);
        beorningSpellLimitTimer = setTimeout(() => {
            beorningSpellLimitTimer = null;
            if (badge) badge.classList.remove('is-limit-hit');
        }, 500);
    }

    function toggleBeorningSpellMark(skillId) {
        if (!hasBeorningSpellVirtue()) return false;
        if (!Object.prototype.hasOwnProperty.call(STRENGTH_SKILL_NAME_MAP, skillId)) return false;

        const current = normalizeBeorningSpellMarks(app.state.beorningSpellMarks);
        const existingIdx = current.indexOf(skillId);
        let stampedNow = false;

        if (existingIdx !== -1) {
            current.splice(existingIdx, 1);
        } else {
            if (current.length >= BEORNING_SPELL_MAX) {
                triggerBeorningLimitFeedback();
                return false;
            }
            current.push(skillId);
            stampedNow = true;
        }

        app.state.beorningSpellMarks = current;
        syncBeorningSpellUI({ stampedSkillId: stampedNow ? skillId : null });

        if (!app.state.isRestoring && app.storage && app.storage.scheduleAutoSave) {
            app.storage.scheduleAutoSave(200);
        }
        return true;
    }

    function ensureBeorningSpellControls() {
        STRENGTH_SKILLS.forEach(skill => {
            const rankEl = document.getElementById(skill.id);
            if (!rankEl) return;
            const skillItem = rankEl.closest('.skill-item');
            if (!skillItem || skillItem.querySelector('.bear-paw-btn')) return;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'bear-paw-btn';
            btn.dataset.skillId = skill.id;
            btn.setAttribute('aria-pressed', 'false');
            btn.setAttribute('aria-label', `贝奥恩的魔咒熊爪印记：${skill.name}`);
            btn.title = `点击为「${skill.name}」打上熊爪印记（贝奥恩的魔咒）`;
            btn.innerHTML = BEAR_PAW_SVG;

            const nameLabel = skillItem.querySelector('.skill-name-label');
            if (nameLabel && nameLabel.parentNode === skillItem) {
                skillItem.insertBefore(btn, nameLabel);
            } else {
                skillItem.appendChild(btn);
            }
        });
    }

    function getActiveBeorningSpellVirtueItem() {
        const selects = document.querySelectorAll('.virtue-select');
        const activeSelect = Array.from(selects).find(select => select.value === BEORNING_SPELL_VIRTUE);
        return activeSelect ? activeSelect.closest('.info-item') : null;
    }

    function syncBeorningSpellUI(options = {}) {
        const { stampedSkillId = null } = options;
        ensureBeorningSpellControls();

        const activeVirtueItem = getActiveBeorningSpellVirtueItem();
        const active = Boolean(activeVirtueItem);
        if (!active && !app.state.isRestoring) {
            app.state.beorningSpellMarks = [];
        }
        const marks = active ? normalizeBeorningSpellMarks(app.state.beorningSpellMarks) : [];
        if (active) {
            app.state.beorningSpellMarks = marks;
        }
        const isFull = marks.length >= BEORNING_SPELL_MAX;

        document.querySelectorAll('#virtues_container .info-item.has-beorning-spell-badge').forEach(item => {
            if (item !== activeVirtueItem) {
                item.classList.remove('has-beorning-spell-badge');
            }
        });

        let badge = document.getElementById('beorning_spell_badge');
        if (active && activeVirtueItem) {
            if (!badge) {
                badge = document.createElement('span');
                badge.id = 'beorning_spell_badge';
                badge.className = 'beorning-spell-badge';
                badge.setAttribute('aria-live', 'polite');
                badge.title = '贝奥恩的魔咒：在体魄技艺中选择 3 项技能打上熊爪印记（消耗 1 点希望可取得魔法成功）';
                badge.innerHTML = `${BEAR_PAW_SVG}<span class="beorning-spell-count">0/${BEORNING_SPELL_MAX}</span>`;
            }
            if (badge.parentNode !== activeVirtueItem) {
                activeVirtueItem.appendChild(badge);
            }
            activeVirtueItem.classList.add('has-beorning-spell-badge');
            badge.hidden = false;
            badge.classList.toggle('is-complete', isFull);
            const countEl = badge.querySelector('.beorning-spell-count');
            if (countEl) {
                countEl.textContent = `${marks.length}/${BEORNING_SPELL_MAX}`;
            }
        } else if (badge) {
            badge.hidden = true;
            badge.remove();
        }

        const strengthCol = document.getElementById('strength_skills_column');
        if (strengthCol) {
            strengthCol.classList.toggle('beorning-spell-active', active);
            strengthCol.classList.toggle('beorning-spell-full', active && isFull);

            strengthCol.querySelectorAll('.bear-paw-btn').forEach(btn => {
                const skillId = btn.dataset.skillId;
                const skillName = STRENGTH_SKILL_NAME_MAP[skillId] || '';
                const isMarked = active && marks.includes(skillId);
                const skillItem = btn.closest('.skill-item');

                btn.setAttribute('aria-pressed', isMarked ? 'true' : 'false');
                btn.classList.toggle('is-marked', isMarked);
                btn.classList.toggle('is-at-limit', active && isFull && !isMarked);
                if (skillItem) {
                    skillItem.classList.toggle('has-bear-paw', isMarked);
                }

                if (isMarked) {
                    btn.title = `「${skillName}」已打上熊爪印记（消耗 1 点希望可取得魔法成功；点击取消）`;
                } else if (isFull) {
                    btn.title = `已选满 ${BEORNING_SPELL_MAX} 项体魄技能，请先取消任一熊爪印记`;
                } else {
                    btn.title = `点击为「${skillName}」打上熊爪印记（贝奥恩的魔咒 ${marks.length}/${BEORNING_SPELL_MAX}）`;
                }

                if (stampedSkillId && skillId === stampedSkillId && isMarked) {
                    btn.classList.remove('just-stamped');
                    btn.classList.add('just-stamped');
                    setTimeout(() => btn.classList.remove('just-stamped'), 320);
                }
            });
        }
    }

    function getVirtueModifiersFromData(virtues, wisdom) {
        const modifiers = { endurance: 0, hope: 0, parry: 0 };
        const bonusData = typeof virtueBonusData === 'undefined' ? null : virtueBonusData;
        if (!bonusData || !Array.isArray(virtues)) return modifiers;
        const wisdomValue = clampFeatureCount(wisdom);
        virtues.forEach(virtueKey => {
            if (!virtueKey || !bonusData[virtueKey]) return;
            const virtueBonus = bonusData[virtueKey];
            if (virtueBonus.enduranceUsesWisdom) {
                const scaledEndurance = Math.max(virtueBonus.endurance || 0, wisdomValue);
                modifiers.endurance += scaledEndurance;
            } else if (virtueBonus.endurance) {
                modifiers.endurance += virtueBonus.endurance;
            }
            if (virtueBonus.hope) modifiers.hope += virtueBonus.hope;
            if (virtueBonus.parry) modifiers.parry += virtueBonus.parry;
        });
        return modifiers;
    }

    function getVirtueModifiers() {
        const virtues = Array.from(document.querySelectorAll('.virtue-select')).map(select => select.value);
        return getVirtueModifiersFromData(virtues, getEffectiveWisdom());
    }

    function buildRewardSelectOptions(select) {
        pruneCustomRewardLibrary();
        select.innerHTML = '';

        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = '选择勋绩';
        select.appendChild(placeholder);

        const groups = [
            {
                label: '武器勋绩',
                items: [
                    ['深化', '深化'],
                    ['致命', '致命'],
                    ['利刃', '利刃']
                ]
            },
            {
                label: '防具勋绩',
                items: [
                    ['贴身', '贴身'],
                    ['精工', '精工'],
                    ['加固', '加固']
                ]
            }
        ];

        groups.forEach((group) => {
            const optgroup = document.createElement('optgroup');
            optgroup.label = group.label;
            group.items.forEach(([value, label]) => {
                const option = document.createElement('option');
                option.value = value;
                option.textContent = label;
                optgroup.appendChild(option);
            });
            select.appendChild(optgroup);
        });

        const library = getCustomRewardLibrary().filter(item => item.name && item.name.trim());
        if (library.length > 0) {
            const customGroup = document.createElement('optgroup');
            customGroup.label = '自定义勋绩';
            library.forEach(item => {
                const option = document.createElement('option');
                option.value = getCustomRewardOptionValue(item.id);
                option.textContent = item.name;
                customGroup.appendChild(option);
            });
            select.appendChild(customGroup);
        }

        const editOption = document.createElement('option');
        editOption.value = customRewardEditKey;
        editOption.textContent = '编辑自定义勋绩';
        select.appendChild(editOption);
        const customOption = document.createElement('option');
        customOption.value = customRewardKey;
        customOption.textContent = customRewardKey;
        customOption.hidden = true;
        select.appendChild(customOption);
    }

    function refreshRewardSelectOptions() {
        app.elements.rewardsContainer.querySelectorAll('.reward-select').forEach(select => {
            const infoItem = select.closest('.info-item');
            const currentValue = select.value;
            const slot = getSlotCustomReward(infoItem);
            buildRewardSelectOptions(select);
            const customOptionValue = currentValue && currentValue.startsWith(customRewardOptionPrefix) ? customRewardKey : currentValue;
            if (customOptionValue && Array.from(select.options).some(option => option.value === customOptionValue)) {
                select.value = customOptionValue;
            } else {
                select.value = '';
            }
            if (select.value === customRewardKey && slot && slot.id && !getCustomRewardById(slot.id)) {
                setSlotCustomReward(infoItem, null);
                select.value = '';
            }
            updateCustomRewardDisplay(select);
        });
        updateRewardOptions();
    }

    function generateRewardSelectors(count) {
        const safeCount = clampFeatureCount(count);
        lastValidValour = safeCount;
        const { rewardsContainer } = app.elements;
        rewardsContainer.innerHTML = '';
        for (let i = 1; i <= safeCount; i++) {
            const infoItem = document.createElement('div');
            infoItem.className = 'info-item';

            const slotRow = document.createElement('div');
            slotRow.className = 'reward-slot-row';

            const select = document.createElement('select');
            select.id = `reward_select_${i}`;
            select.className = 'reward-select';
            select.dataset.descId = `reward_desc_${i}`;
            select.setAttribute('aria-label', `勋绩 ${i}`);

            buildRewardSelectOptions(select);

            const targetWrap = document.createElement('span');
            targetWrap.className = 'reward-target-pill-wrap';
            targetWrap.hidden = true;

            const targetLabel = document.createElement('span');
            targetLabel.className = 'reward-target-pill-label';
            targetLabel.setAttribute('aria-hidden', 'true');

            const targetSelect = document.createElement('select');
            targetSelect.id = `reward_target_${i}`;
            targetSelect.className = 'reward-target-select';
            targetSelect.setAttribute('aria-label', `勋绩 ${i} 绑定装备`);
            targetSelect.hidden = true;
            targetSelect.innerHTML = '<option value="">--不绑定--</option>';

            targetWrap.appendChild(targetLabel);
            targetWrap.appendChild(targetSelect);

            slotRow.appendChild(select);
            slotRow.appendChild(targetWrap);

            const descBox = document.createElement('div');
            descBox.id = `reward_desc_${i}`;
            descBox.className = 'description-box';
            descBox.innerText = emptyRewardText;

            const idInput = document.createElement('input');
            idInput.type = 'hidden';
            idInput.id = `custom_reward_id_${i}`;
            idInput.className = 'custom-reward-id-store';

            const nameInput = document.createElement('input');
            nameInput.type = 'hidden';
            nameInput.id = `custom_reward_name_${i}`;
            nameInput.className = 'custom-reward-name-store';

            const descInput = document.createElement('textarea');
            descInput.id = `custom_reward_desc_${i}`;
            descInput.className = 'custom-reward-desc-store';
            descInput.hidden = true;

            infoItem.appendChild(slotRow);
            infoItem.appendChild(descBox);
            infoItem.appendChild(idInput);
            infoItem.appendChild(nameInput);
            infoItem.appendChild(descInput);
            rewardsContainer.appendChild(infoItem);
        }
    }

    let activeCustomRewardSelect = null;
    let customRewardModal = null;
    let customRewardForm = null;
    let customRewardNameInput = null;
    let customRewardDescInput = null;
    let customRewardList = null;
    let customRewardAddButton = null;
    let customRewardDeleteButton = null;
    let customRewardSaveButton = null;
    let customRewardCancelButton = null;
    let activeCustomRewardId = null;

    function getCustomRewardLibrary() {
        if (!app.state.customRewards) {
            app.state.customRewards = [];
        }
        if (!app.state.customRewardNextId) {
            app.state.customRewardNextId = 1;
        }
        return app.state.customRewards;
    }

    function refreshCustomRewardNextId() {
        const library = getCustomRewardLibrary();
        const maxId = library.reduce((max, item) => Math.max(max, item.id || 0), 0);
        app.state.customRewardNextId = maxId + 1;
    }

    function getCustomRewardById(id) {
        const library = getCustomRewardLibrary();
        return library.find(item => item.id === id) || null;
    }

    function findCustomRewardByContent(name, description) {
        const library = getCustomRewardLibrary();
        return library.find(item => item.name === name && item.description === description) || null;
    }

    function pruneCustomRewardLibrary() {
        const library = getCustomRewardLibrary();
        const removedIds = library
            .filter(item => !item || !item.name || !item.name.trim())
            .map(item => item && item.id)
            .filter(id => id != null);
        if (!removedIds.length) return;
        app.state.customRewards = library.filter(item => item && item.name && item.name.trim());
        if (activeCustomRewardId && removedIds.includes(activeCustomRewardId)) {
            activeCustomRewardId = null;
        }
        document.querySelectorAll('#rewards_container .info-item').forEach(item => {
            const slot = getSlotCustomReward(item);
            if (slot && slot.id && removedIds.includes(slot.id)) {
                setSlotCustomReward(item, null);
                const select = item.querySelector('.reward-select');
                if (select && select.value === customRewardKey) {
                    select.value = '';
                    updateCustomRewardDisplay(select);
                }
            }
        });
        refreshCustomRewardNextId();
    }

    function getCustomRewardOptionValue(id) {
        return `${customRewardOptionPrefix}${id}`;
    }

    function parseCustomRewardOptionValue(value) {
        if (!value || !value.startsWith(customRewardOptionPrefix)) return null;
        const rawId = value.slice(customRewardOptionPrefix.length);
        const parsedId = parseInt(rawId, 10);
        return Number.isNaN(parsedId) ? null : parsedId;
    }

    function setSlotCustomReward(infoItem, rewardItem) {
        if (!infoItem) return;
        const idStore = infoItem.querySelector('.custom-reward-id-store');
        const nameStore = infoItem.querySelector('.custom-reward-name-store');
        const descStore = infoItem.querySelector('.custom-reward-desc-store');
        if (idStore) idStore.value = rewardItem ? rewardItem.id : '';
        if (nameStore) nameStore.value = rewardItem ? (rewardItem.name || '') : '';
        if (descStore) descStore.value = rewardItem ? (rewardItem.description || '') : '';
    }

    function getSlotCustomReward(infoItem) {
        if (!infoItem) return null;
        const idStore = infoItem.querySelector('.custom-reward-id-store');
        const nameStore = infoItem.querySelector('.custom-reward-name-store');
        const descStore = infoItem.querySelector('.custom-reward-desc-store');
        const idValue = idStore && idStore.value ? parseInt(idStore.value, 10) : null;
        return {
            id: Number.isNaN(idValue) ? null : idValue,
            name: nameStore ? nameStore.value : '',
            description: descStore ? descStore.value : ''
        };
    }

    function renderCustomRewardList() {
        if (!customRewardList) return;
        pruneCustomRewardLibrary();
        customRewardList.innerHTML = '';
        const library = getCustomRewardLibrary();
        if (!library.length) {
            const emptyText = document.createElement('div');
            emptyText.className = 'custom-reward-list-empty';
            emptyText.textContent = '暂无自定义勋绩';
            customRewardList.appendChild(emptyText);
            refreshRewardSelectOptions();
            return;
        }
        library.forEach(item => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'custom-reward-list-item';
            button.dataset.id = item.id;
            button.textContent = item.name;
            if (item.id === activeCustomRewardId) button.classList.add('active');
            customRewardList.appendChild(button);
        });
        refreshRewardSelectOptions();
    }

    function selectCustomRewardById(id) {
        activeCustomRewardId = id;
        const rewardItem = id ? getCustomRewardById(id) : null;
        if (customRewardNameInput) customRewardNameInput.value = rewardItem ? (rewardItem.name || '') : '';
        if (customRewardDescInput) customRewardDescInput.value = rewardItem ? (rewardItem.description || '') : '';
        renderCustomRewardList();
    }

    function createCustomReward(name, description) {
        const library = getCustomRewardLibrary();
        const newReward = {
            id: app.state.customRewardNextId++,
            name: name || '',
            description: description || ''
        };
        library.push(newReward);
        return newReward;
    }

    function deleteCustomRewardById(id) {
        const library = getCustomRewardLibrary();
        const index = library.findIndex(item => item.id === id);
        if (index === -1) return;
        library.splice(index, 1);
        document.querySelectorAll('#rewards_container .info-item').forEach(item => {
            const slot = getSlotCustomReward(item);
            if (slot && slot.id === id) {
                setSlotCustomReward(item, null);
                const select = item.querySelector('.reward-select');
                if (select && select.value === customRewardKey) {
                    select.value = '';
                    updateCustomRewardDisplay(select);
                }
            }
        });
        if (activeCustomRewardId === id) {
            activeCustomRewardId = null;
            if (customRewardNameInput) customRewardNameInput.value = '';
            if (customRewardDescInput) customRewardDescInput.value = '';
        }
        renderCustomRewardList();
        if (app.storage && app.storage.saveToLocalStorage) {
            app.storage.saveToLocalStorage();
        }
    }

    function syncCustomRewardsFromSlots() {
        document.querySelectorAll('#rewards_container .info-item').forEach(item => {
            const slot = getSlotCustomReward(item);
            if (!slot || !slot.name || !slot.name.trim()) return;
            let rewardItem = slot.id ? getCustomRewardById(slot.id) : null;
            if (!rewardItem) {
                const existing = findCustomRewardByContent(slot.name, slot.description);
                rewardItem = existing || createCustomReward(slot.name, slot.description);
            }
            setSlotCustomReward(item, rewardItem);
        });
        renderCustomRewardList();
    }

    function openCustomRewardModal(select) {
        if (!customRewardModal) return;
        activeCustomRewardSelect = select;
        const infoItem = select.closest('.info-item');
        syncCustomRewardsFromSlots();
        const slotData = getSlotCustomReward(infoItem);
        let rewardItem = slotData && slotData.id ? getCustomRewardById(slotData.id) : null;
        if (!rewardItem && slotData && slotData.name && slotData.name.trim()) {
            const existing = findCustomRewardByContent(slotData.name, slotData.description);
            rewardItem = existing || createCustomReward(slotData.name, slotData.description);
            setSlotCustomReward(infoItem, rewardItem);
        }
        activeCustomRewardId = rewardItem ? rewardItem.id : null;
        if (customRewardNameInput) customRewardNameInput.value = rewardItem ? (rewardItem.name || '') : '';
        if (customRewardDescInput) customRewardDescInput.value = rewardItem ? (rewardItem.description || '') : '';
        renderCustomRewardList();
        customRewardModal.classList.remove('hidden');
        if (customRewardNameInput) customRewardNameInput.focus();
    }

    function closeCustomRewardModal() {
        if (!customRewardModal) return;
        customRewardModal.classList.add('hidden');
        activeCustomRewardSelect = null;
        activeCustomRewardId = null;
    }

    function saveCustomRewardModal() {
        if (!activeCustomRewardSelect) return;
        const infoItem = activeCustomRewardSelect.closest('.info-item');
        if (!infoItem) return;
        const nameValue = customRewardNameInput ? customRewardNameInput.value.trim() : '';
        const descValue = customRewardDescInput ? customRewardDescInput.value.trim() : '';
        if (!nameValue) {
            if (customRewardNameInput) customRewardNameInput.focus();
            return;
        }
        let rewardItem = activeCustomRewardId ? getCustomRewardById(activeCustomRewardId) : null;
        if (!rewardItem) {
            rewardItem = createCustomReward(nameValue, descValue);
        } else {
            rewardItem.name = nameValue;
            rewardItem.description = descValue;
        }
        activeCustomRewardId = rewardItem.id;
        setSlotCustomReward(infoItem, rewardItem);
        activeCustomRewardSelect.value = customRewardKey;
        activeCustomRewardSelect.dataset.prevValue = customRewardKey;
        updateCustomRewardDisplay(activeCustomRewardSelect);
        renderCustomRewardList();
        if (app.storage && app.storage.saveToLocalStorage) {
            app.storage.saveToLocalStorage();
        }
    }

    function syncActiveCustomRewardDraft() {
        if (!activeCustomRewardId) return;
        const rewardItem = getCustomRewardById(activeCustomRewardId);
        if (!rewardItem) return;
        if (customRewardNameInput) rewardItem.name = customRewardNameInput.value.trim();
        if (customRewardDescInput) rewardItem.description = customRewardDescInput.value.trim();
        renderCustomRewardList();
    }

    function updateCustomRewardDisplay(select) {
        const infoItem = select.closest('.info-item');
        if (!infoItem) return;
        const descBox = infoItem.querySelector('.description-box');
        const customOption = Array.from(select.options).find(option => option.value === customRewardKey);
        const isCustom = select.value === customRewardKey;

        if (!descBox) return;

        if (!isCustom) {
            if (customOption) customOption.textContent = customRewardKey;
            descBox.innerText = select.value ? (rewardsData[select.value] || '') : emptyRewardText;
            return;
        }

        const slotData = getSlotCustomReward(infoItem);
        const rewardItem = slotData && slotData.id ? getCustomRewardById(slotData.id) : null;
        const customName = rewardItem ? (rewardItem.name || '') : (slotData ? (slotData.name || '') : '');
        const customDesc = rewardItem ? (rewardItem.description || '') : (slotData ? (slotData.description || '') : '');
        if (rewardItem) setSlotCustomReward(infoItem, rewardItem);

        if (customOption) customOption.textContent = customName || customRewardKey;
        descBox.innerText = customDesc || customRewardDescriptionPlaceholder;
    }

    function getCustomRewards() {
        const rewards = [];
        app.elements.rewardsContainer.querySelectorAll('.info-item').forEach((item, index) => {
            const nameInput = item.querySelector('.custom-reward-name-store');
            const descInput = item.querySelector('.custom-reward-desc-store');
            if (!nameInput && !descInput) {
                rewards[index] = null;
                return;
            }
            const name = nameInput ? nameInput.value : '';
            const description = descInput ? descInput.value : '';
            rewards[index] = (name || description) ? { name, description } : null;
        });
        return rewards;
    }

    function getCustomRewardSelections() {
        const selections = [];
        app.elements.rewardsContainer.querySelectorAll('.info-item').forEach((item, index) => {
            const idInput = item.querySelector('.custom-reward-id-store');
            const idValue = idInput && idInput.value ? parseInt(idInput.value, 10) : null;
            selections[index] = Number.isNaN(idValue) ? null : idValue;
        });
        return selections;
    }

    function applyCustomRewards(customRewards) {
        if (!Array.isArray(customRewards)) return;
        app.elements.rewardsContainer.querySelectorAll('.info-item').forEach((item, index) => {
            const rewardData = customRewards[index];
            if (!rewardData) return;
            const nameInput = item.querySelector('.custom-reward-name-store');
            const descInput = item.querySelector('.custom-reward-desc-store');
            if (nameInput) nameInput.value = rewardData.name || '';
            if (descInput) descInput.value = rewardData.description || '';
        });
    }

    function applyCustomRewardSelections(selections) {
        if (!Array.isArray(selections)) return;
        app.elements.rewardsContainer.querySelectorAll('.info-item').forEach((item, index) => {
            const idInput = item.querySelector('.custom-reward-id-store');
            if (!idInput) return;
            const rawValue = selections[index];
            const parsedValue = rawValue != null ? parseInt(rawValue, 10) : null;
            idInput.value = Number.isNaN(parsedValue) ? '' : parsedValue;
        });
    }

    function getCustomRewardLibraryData() {
        return getCustomRewardLibrary()
            .filter(item => item.name && item.name.trim())
            .map(item => ({
                id: item.id,
                name: item.name.trim(),
                description: item.description || ''
            }));
    }

    function applyCustomRewardLibraryData(libraryData) {
        if (!Array.isArray(libraryData)) return;
        app.state.customRewards = libraryData
            .map(item => {
                if (!item) return null;
                const parsedId = typeof item.id === 'number' ? item.id : parseInt(item.id, 10);
                return Number.isNaN(parsedId) ? null : {
                    id: parsedId,
                    name: item.name || '',
                    description: item.description || ''
                };
            })
            .filter(item => item && item.name && item.name.trim())
            .map(item => ({
                id: item.id,
                name: item.name.trim(),
                description: item.description || ''
            }));
        refreshCustomRewardNextId();
    }

    function generateVirtueSelectors(count, culture) {
        const safeCount = clampFeatureCount(count);
        lastValidWisdom = safeCount;
        const virtuesContainer = document.getElementById('virtues_container');
        virtuesContainer.innerHTML = '';

        const cultureVirtues = (culture && cultureSpecificVirtuesData[culture])
            ? cultureSpecificVirtuesData[culture]
            : null;

        for (let i = 1; i <= safeCount; i++) {
            const allowCultural = i >= 2;
            const infoItem = document.createElement('div');
            infoItem.className = allowCultural ? 'info-item' : 'info-item is-general-only';

            const select = document.createElement('select');
            select.id = `virtue_select_${i}`;
            select.className = 'virtue-select';
            select.dataset.descId = `virtue_desc_${i}`;
            select.dataset.allowCultural = allowCultural ? 'true' : 'false';
            select.setAttribute('aria-label', allowCultural ? `美德 ${i}` : `美德 ${i}（仅限通用美德）`);

            const option = document.createElement('option');
            option.value = "";
            option.textContent = allowCultural ? "选择美德" : "选择通用美德";
            select.appendChild(option);

            const generalGroup = document.createElement('optgroup');
            generalGroup.label = '通用美德';
            for (const key in generalVirtuesData) {
                const virtueOption = document.createElement('option');
                virtueOption.value = key;
                virtueOption.textContent = key;
                generalGroup.appendChild(virtueOption);
            }
            select.appendChild(generalGroup);

            if (cultureVirtues) {
                const culturalGroup = document.createElement('optgroup');
                culturalGroup.label = allowCultural ? '文化美德' : '文化美德（智慧2级起可选）';
                if (!allowCultural) {
                    culturalGroup.disabled = true;
                }
                for (const key in cultureVirtues) {
                    const virtueOption = document.createElement('option');
                    virtueOption.value = key;
                    virtueOption.textContent = key;
                    if (!allowCultural) {
                        virtueOption.disabled = true;
                        virtueOption.dataset.culturalLocked = 'true';
                    }
                    culturalGroup.appendChild(virtueOption);
                }
                select.appendChild(culturalGroup);
            } else {
                const hintGroup = document.createElement('optgroup');
                hintGroup.label = allowCultural
                    ? '文化美德（请先选择英雄所属文化）'
                    : '文化美德（智慧2级起可选）';
                hintGroup.disabled = true;
                const hintOption = document.createElement('option');
                hintOption.value = allowCultural ? '__no_culture_hint__' : '__cultural_locked_hint__';
                hintOption.textContent = allowCultural
                    ? '选择英雄文化后显示对应文化美德'
                    : '选择英雄文化后，智慧 2 级起可选';
                hintOption.disabled = true;
                hintOption.dataset.culturalLocked = 'true';
                hintGroup.appendChild(hintOption);
                select.appendChild(hintGroup);
            }

            const descBox = document.createElement('div');
            descBox.id = `virtue_desc_${i}`;
            descBox.className = 'description-box';

            infoItem.appendChild(select);
            if (!allowCultural) {
                const slotTag = document.createElement('span');
                slotTag.className = 'virtue-slot-tag';
                slotTag.setAttribute('aria-hidden', 'true');
                slotTag.textContent = '仅通用';
                infoItem.appendChild(slotTag);
            }
            infoItem.appendChild(descBox);
            updateVirtueDescriptionBox(select, descBox, culture);
            virtuesContainer.appendChild(infoItem);
        }
    }

    function init() {
        const { valourInput, rewardsContainer, heroicCultureSelect, wisdomInput } = app.elements;
        customRewardModal = document.getElementById('customRewardModal');
        customRewardForm = document.getElementById('customRewardForm');
        customRewardNameInput = document.getElementById('custom_reward_modal_name');
        customRewardDescInput = document.getElementById('custom_reward_modal_desc');
        customRewardList = document.getElementById('custom_reward_list');
        customRewardAddButton = document.getElementById('custom_reward_add');
        customRewardDeleteButton = document.getElementById('custom_reward_delete');
        customRewardSaveButton = document.getElementById('custom_reward_modal_save');
        customRewardCancelButton = document.getElementById('custom_reward_modal_cancel');

        if (customRewardList) {
            customRewardList.addEventListener('click', (event) => {
                const button = event.target.closest('.custom-reward-list-item');
                if (!button) return;
                const idValue = parseInt(button.dataset.id, 10);
                if (!Number.isNaN(idValue)) {
                    selectCustomRewardById(idValue);
                }
            });
        }
        if (customRewardAddButton) {
            customRewardAddButton.addEventListener('click', () => {
                activeCustomRewardId = null;
                if (customRewardNameInput) customRewardNameInput.value = '';
                if (customRewardDescInput) customRewardDescInput.value = '';
                renderCustomRewardList();
                if (customRewardNameInput) customRewardNameInput.focus();
            });
        }
        if (customRewardDeleteButton) {
            customRewardDeleteButton.addEventListener('click', () => {
                if (activeCustomRewardId != null) {
                    deleteCustomRewardById(activeCustomRewardId);
                }
            });
        }
        if (customRewardForm) {
            customRewardForm.addEventListener('submit', (event) => {
                event.preventDefault();
                saveCustomRewardModal();
            });
        }
        if (customRewardSaveButton) {
            customRewardSaveButton.addEventListener('click', (event) => {
                event.preventDefault();
                saveCustomRewardModal();
            });
        }
        if (customRewardCancelButton) {
            customRewardCancelButton.addEventListener('click', (event) => {
                event.preventDefault();
                closeCustomRewardModal();
            });
        }
        if (customRewardModal) {
            customRewardModal.addEventListener('click', (event) => {
                if (event.target === customRewardModal) {
                    closeCustomRewardModal();
                }
            });
        }

        function applyValourCount(count) {
            const currentRewardValues = [];
            const currentRewardTargets = getRewardTargets();
            const currentCustomRewards = getCustomRewards();
            const currentCustomRewardSelections = getCustomRewardSelections();
            rewardsContainer.querySelectorAll('.reward-select').forEach(select => {
                currentRewardValues.push(select.value);
            });

            generateRewardSelectors(count);
            applyCustomRewards(currentCustomRewards);
            applyCustomRewardSelections(currentCustomRewardSelections);

            const newRewardSelects = rewardsContainer.querySelectorAll('.reward-select');
            newRewardSelects.forEach((select, index) => {
                if (currentRewardValues[index]) {
                    select.value = currentRewardValues[index];
                    select.dataset.prevValue = select.value;
                    updateCustomRewardDisplay(select);
                }
            });

            applyRewardTargets(currentRewardTargets);
            updateRewardOptions();
        }

        function commitValourInput() {
            const parsed = parseFeatureCount(valourInput.value);
            if (parsed === null) {
                valourInput.value = String(lastValidValour);
                return;
            }
            valourInput.value = String(parsed);
            if (rewardsContainer.querySelectorAll('.reward-select').length !== parsed) {
                applyValourCount(parsed);
            } else {
                lastValidValour = parsed;
            }
        }

        function applyWisdomCount(count) {
            const currentCulture = heroicCultureSelect.value;
            const currentVirtueValues = [];
            const prevSelects = document.querySelectorAll('.virtue-select');
            const prevCount = prevSelects.length;
            prevSelects.forEach(select => {
                currentVirtueValues.push(select.value);
            });

            generateVirtueSelectors(count, currentCulture);

            const newVirtueSelects = document.querySelectorAll('.virtue-select');
            newVirtueSelects.forEach((select, index) => {
                const candidate = currentVirtueValues[index];
                if (candidate && isVirtueAllowedInSelect(select, candidate) && hasSelectableVirtueOption(select, candidate)) {
                    select.value = candidate;
                    select.dispatchEvent(new Event('change', { bubbles: true }));
                }
            });

            if (!app.state.isRestoring && prevCount < 2 && count >= 2) {
                const unlockedSlot = document.getElementById('virtue_select_2');
                const unlockedItem = unlockedSlot ? unlockedSlot.closest('.info-item') : null;
                if (unlockedItem) {
                    unlockedItem.classList.add('just-unlocked-cultural');
                    if (wisdomUnlockTimer) clearTimeout(wisdomUnlockTimer);
                    wisdomUnlockTimer = setTimeout(() => {
                        wisdomUnlockTimer = null;
                        unlockedItem.classList.remove('just-unlocked-cultural');
                    }, 550);
                }
            }

            updateVirtueOptions();
            if (app.core && app.core.updateAttributes) {
                app.core.updateAttributes();
            }
        }

        function commitWisdomInput() {
            const parsed = parseFeatureCount(wisdomInput.value);
            if (parsed === null) {
                wisdomInput.value = String(lastValidWisdom);
                if (app.core && app.core.updateAttributes) {
                    app.core.updateAttributes();
                }
                return;
            }
            wisdomInput.value = String(parsed);
            if (document.querySelectorAll('.virtue-select').length !== parsed) {
                applyWisdomCount(parsed);
            } else {
                lastValidWisdom = parsed;
                if (app.core && app.core.updateAttributes) {
                    app.core.updateAttributes();
                }
            }
        }

        lastValidValour = clampFeatureCount(valourInput.value);
        lastValidWisdom = clampFeatureCount(wisdomInput.value);

        valourInput.addEventListener('input', () => {
            const parsed = parseFeatureCount(valourInput.value);
            if (parsed === null) return;
            applyValourCount(parsed);
        });
        valourInput.addEventListener('change', commitValourInput);
        valourInput.addEventListener('blur', commitValourInput);

        wisdomInput.addEventListener('input', () => {
            const parsed = parseFeatureCount(wisdomInput.value);
            if (parsed === null) return;
            applyWisdomCount(parsed);
        });
        wisdomInput.addEventListener('change', commitWisdomInput);
        wisdomInput.addEventListener('blur', commitWisdomInput);

        rewardsContainer.addEventListener('focusin', (e) => {
            if (e.target.matches('.reward-select')) {
                e.target.dataset.prevValue = e.target.value;
            }
        });

        rewardsContainer.addEventListener('change', (e) => {
            if (e.target.matches('.reward-target-select')) {
                refreshRewardTargetSelectors({ recalculate: true });
                if (!app.state.isRestoring && app.storage && app.storage.scheduleAutoSave) {
                    app.storage.scheduleAutoSave(200);
                }
                return;
            }
            if (!e.target.matches('.reward-select')) return;
            const infoItem = e.target.closest('.info-item');
            if (e.target.value === customRewardEditKey && !app.state.isRestoring) {
                const previousValue = e.target.dataset.prevValue || '';
                e.target.value = previousValue;
                updateCustomRewardDisplay(e.target);
                updateRewardOptions();
                openCustomRewardModal(e.target);
                return;
            }
            const selectedCustomId = parseCustomRewardOptionValue(e.target.value);
            if (selectedCustomId && !app.state.isRestoring) {
                const rewardItem = getCustomRewardById(selectedCustomId);
                if (infoItem && rewardItem) {
                    setSlotCustomReward(infoItem, rewardItem);
                    e.target.value = customRewardKey;
                    updateCustomRewardDisplay(e.target);
                    updateRewardOptions();
                    e.target.dataset.prevValue = e.target.value;
                    return;
                }
            }
            if (e.target.value !== customRewardKey && infoItem) {
                setSlotCustomReward(infoItem, null);
            }
            if (infoItem && e.target.value !== (e.target.dataset.prevValue || '')) {
                const targetSelect = infoItem.querySelector('.reward-target-select');
                if (targetSelect && !app.state.isRestoring) {
                    targetSelect.value = '';
                }
            }
            updateCustomRewardDisplay(e.target);
            updateRewardOptions();
            if (e.target.value === customRewardKey && !app.state.isRestoring && e.isTrusted) {
                openCustomRewardModal(e.target);
            }
            e.target.dataset.prevValue = e.target.value;
        });

        const virtuesContainerEl = document.getElementById('virtues_container');
        if (virtuesContainerEl) {
            virtuesContainerEl.addEventListener('click', (event) => {
                const btn = event.target.closest('.prowess-attr-btn');
                if (!btn || !hasProwessVirtue()) return;
                const attrKey = btn.dataset.attr;
                const nextAttr = app.state.prowessAttribute === attrKey ? '' : attrKey;
                setProwessAttribute(nextAttr);
                if (!app.state.isRestoring && app.storage && app.storage.scheduleAutoSave) {
                    app.storage.scheduleAutoSave(200);
                }
            });
        }

        ensureBeorningSpellControls();
        ensureBrokenSpellsControls();

        const strengthCol = document.getElementById('strength_skills_column');
        if (strengthCol) {
            strengthCol.addEventListener('click', (event) => {
                const btn = event.target.closest('.bear-paw-btn');
                if (!btn) return;
                toggleBeorningSpellMark(btn.dataset.skillId);
            });
        }

        const skillsSection = document.getElementById('skills_section');
        if (skillsSection) {
            skillsSection.addEventListener('click', (event) => {
                const btn = event.target.closest('.anvil-mark-btn');
                if (!btn) return;
                toggleBrokenSpellMark(btn.dataset.skillId);
            });
        }

        document.addEventListener('change', (e) => {
            if (e.target.matches('.virtue-select')) {
                if (e.target.value && !isVirtueAllowedInSelect(e.target, e.target.value)) {
                    e.target.value = '';
                }
                const descId = e.target.dataset.descId;
                const descBox = document.getElementById(descId);
                updateVirtueDescriptionBox(e.target, descBox);
                updateVirtueOptions();
                if (!app.state.isRestoring && app.core && app.core.updateAttributes) {
                    app.core.updateAttributes();
                }
            }
        });
    }

    app.rewards = {
        parseFeatureCount,
        clampFeatureCount,
        getEffectiveValour,
        getEffectiveWisdom,
        syncFeatureCounts,
        updateRewardOptions,
        getRewardTargetRules,
        getRewardTargets,
        applyRewardTargets,
        getBoundRewardsForTarget,
        refreshRewardTargetSelectors,
        isGeneralVirtue,
        isVirtueAllowedInSelect,
        hasSelectableVirtueOption,
        normalizeSavedVirtuesForSlots,
        describeVirtueSlotNormalization,
        updateVirtueOptions,
        getVirtueModifiersFromData,
        getVirtueModifiers,
        hasProwessVirtue,
        getProwessAttribute,
        getProwessTNBonus,
        setProwessAttribute,
        syncProwessUI,
        generateRewardSelectors,
        generateVirtueSelectors,
        getCustomRewards,
        applyCustomRewards,
        getCustomRewardSelections,
        applyCustomRewardSelections,
        getCustomRewardLibraryData,
        applyCustomRewardLibraryData,
        hasBeorningSpellVirtue,
        getBeorningSpellMarks,
        setBeorningSpellMarks,
        toggleBeorningSpellMark,
        syncBeorningSpellUI,
        hasBrokenSpellsVirtue,
        getBrokenSpellMarks,
        setBrokenSpellMarks,
        toggleBrokenSpellMark,
        syncBrokenSpellsUI,
        init
    };
})();
