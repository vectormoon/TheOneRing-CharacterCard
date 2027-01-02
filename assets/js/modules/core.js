(function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};
    const lastValidAttributes = { body: 0, heart: 0, wits: 0 };
    const attrEditBaselines = { endurance: null, hope: null };
    const conditionAutoState = {
        weary: { autoActive: false, manualOverrideOff: false, lastTriggered: false },
        miserable: { autoActive: false, manualOverrideOff: false, lastTriggered: false }
    };

    function getProwessTNBonus(attrKey) {
        return app.rewards && app.rewards.getProwessTNBonus
            ? app.rewards.getProwessTNBonus(attrKey)
            : 0;
    }

    function syncProwessTNBadges() {
        const pairs = [
            ['body', 'body_tn', 'body_tn_prowess_badge'],
            ['heart', 'heart_tn', 'heart_tn_prowess_badge'],
            ['wits', 'wits_tn', 'wits_tn_prowess_badge']
        ];
        pairs.forEach(([attrKey, tnId, badgeId]) => {
            const active = getProwessTNBonus(attrKey) > 0;
            const badge = document.getElementById(badgeId);
            const tnInput = document.getElementById(tnId);
            const attrTnWrap = tnInput ? tnInput.closest('.attr-tn') : null;
            if (badge) badge.hidden = !active;
            if (attrTnWrap) attrTnWrap.classList.toggle('has-prowess-tn', active);
        });
    }

    function evaluateConditionThresholds() {
        const enduranceMax = parseInt((app.elements && app.elements.enduranceVal && app.elements.enduranceVal.textContent) || '0', 10) || 0;
        const hopeMax = parseInt((app.elements && app.elements.hopeVal && app.elements.hopeVal.textContent) || '0', 10) || 0;

        const curEndEl = document.getElementById('current_endurance');
        const loadEl = document.getElementById('load_val');
        const fatigueEl = document.getElementById('fatigue_val');
        const curEndurance = curEndEl ? parseIntegerInput(curEndEl.value) : null;
        const load = (loadEl ? parseIntegerInput(loadEl.value) : null) ?? 0;
        const fatigue = (fatigueEl ? parseIntegerInput(fatigueEl.value) : null) ?? 0;
        const loadTotal = load + fatigue;
        const wearyTriggered = enduranceMax > 0 && curEndurance !== null && curEndurance <= loadTotal;

        const curHopeEl = document.getElementById('current_hope');
        const shadowEl = document.getElementById('shadow_val');
        const scarEl = document.getElementById('shadow_scar_val');
        const curHope = curHopeEl ? parseIntegerInput(curHopeEl.value) : null;
        const shadow = (shadowEl ? parseIntegerInput(shadowEl.value) : null) ?? 0;
        const scars = (scarEl ? parseIntegerInput(scarEl.value) : null) ?? 0;
        const shadowTotal = shadow + scars;
        const miserableTriggered = hopeMax > 0 && curHope !== null && curHope <= shadowTotal;

        return {
            weary: {
                triggered: wearyTriggered,
                current: curEndurance,
                threshold: loadTotal,
                reason: curEndurance !== null
                    ? `当前耐力 (${curEndurance}) ≤ 负重+劳顿 (${loadTotal})`
                    : ''
            },
            miserable: {
                triggered: miserableTriggered,
                current: curHope,
                threshold: shadowTotal,
                reason: curHope !== null
                    ? `当前希望 (${curHope}) ≤ 魔影+伤疤 (${shadowTotal})`
                    : ''
            }
        };
    }

    function updateConditionVisuals(key, evalInfo) {
        const isWeary = key === 'weary';
        const checkbox = document.getElementById(isWeary ? 'status_weary' : 'status_miserable');
        const tile = document.getElementById(isWeary ? 'status_weary_tile' : 'status_miserable_tile');
        const pill = document.getElementById(isWeary ? 'status_weary_pill' : 'status_miserable_pill');
        const statBox = document.getElementById(isWeary ? 'endurance_status_box' : 'hope_status_box');
        if (!checkbox) return;

        const triggered = Boolean(evalInfo && evalInfo.triggered);
        const isAutoHighlight = triggered && checkbox.checked;
        const isOverriddenOff = triggered && !checkbox.checked;
        const label = isWeary ? '疲惫' : '痛苦';

        if (tile) {
            tile.classList.toggle('is-auto-triggered', isAutoHighlight);
            tile.classList.toggle('is-threshold-overridden', isOverriddenOff);
            if (isAutoHighlight) {
                tile.title = `已自动触发${label}：${evalInfo.reason}`;
            } else if (isOverriddenOff) {
                tile.title = `数值已达${label}阈值（${evalInfo.reason}），当前已手动取消`;
            } else {
                tile.removeAttribute('title');
            }
        }
        if (pill) {
            if (isAutoHighlight) {
                pill.hidden = false;
                pill.textContent = '阈值';
                pill.className = 'status-auto-pill is-triggered';
            } else if (isOverriddenOff) {
                pill.hidden = false;
                pill.textContent = '已忽略';
                pill.className = 'status-auto-pill is-overridden';
            } else {
                pill.hidden = true;
                pill.textContent = '';
                pill.className = 'status-auto-pill';
            }
        }
        if (statBox) {
            statBox.classList.toggle('is-condition-active', isAutoHighlight);
            statBox.classList.toggle('is-condition-warning', isOverriddenOff);
        }
    }

    function resetStatusConditionState() {
        ['weary', 'miserable'].forEach((key) => {
            conditionAutoState[key].autoActive = false;
            conditionAutoState[key].manualOverrideOff = false;
            conditionAutoState[key].lastTriggered = false;
            updateConditionVisuals(key, { triggered: false, reason: '' });
        });
    }

    function syncStatusConditions(options = {}) {
        const { isRestore = false } = options;
        const evalMap = evaluateConditionThresholds();

        ['weary', 'miserable'].forEach((key) => {
            const checkbox = document.getElementById(key === 'weary' ? 'status_weary' : 'status_miserable');
            if (!checkbox) return;
            const info = evalMap[key];
            const state = conditionAutoState[key];

            if (isRestore || (app.state && app.state.isRestoring)) {
                state.lastTriggered = info.triggered;
                if (info.triggered && checkbox.checked) {
                    state.autoActive = true;
                    state.manualOverrideOff = false;
                } else if (info.triggered && !checkbox.checked) {
                    state.autoActive = false;
                    state.manualOverrideOff = true;
                } else {
                    state.autoActive = false;
                    state.manualOverrideOff = false;
                }
                updateConditionVisuals(key, info);
                return;
            }

            if (info.triggered) {
                if (!state.lastTriggered) {
                    state.manualOverrideOff = false;
                    if (!checkbox.checked) {
                        checkbox.checked = true;
                        state.autoActive = true;
                    }
                } else if (!checkbox.checked && !state.manualOverrideOff) {
                    checkbox.checked = true;
                    state.autoActive = true;
                }
            } else {
                state.manualOverrideOff = false;
                if (state.autoActive) {
                    checkbox.checked = false;
                    state.autoActive = false;
                }
            }

            state.lastTriggered = info.triggered;
            updateConditionVisuals(key, info);
        });

        if (app.mobileUI && app.mobileUI.syncMobileHudValues) {
            app.mobileUI.syncMobileHudValues();
        }
    }

    function handleStatusCheckboxUserChange(key) {
        const checkbox = document.getElementById(key === 'weary' ? 'status_weary' : 'status_miserable');
        if (!checkbox) return;
        const evalMap = evaluateConditionThresholds();
        const info = evalMap[key];
        const state = conditionAutoState[key];
        state.lastTriggered = info.triggered;

        if (info.triggered) {
            if (!checkbox.checked) {
                state.manualOverrideOff = true;
                state.autoActive = false;
            } else {
                state.manualOverrideOff = false;
                state.autoActive = true;
            }
        } else {
            state.manualOverrideOff = false;
            state.autoActive = false;
        }
        updateConditionVisuals(key, info);
        if (app.mobileUI && app.mobileUI.syncMobileHudValues) {
            app.mobileUI.syncMobileHudValues();
        }
    }

    function parseIntegerInput(rawValue) {
        if (rawValue === null || rawValue === undefined) return null;
        const text = String(rawValue).trim();
        if (text === '') return null;
        const parsed = Number(text);
        if (!Number.isFinite(parsed)) return null;
        return Math.trunc(parsed);
    }

    function clearAttributeEditBaselines() {
        attrEditBaselines.endurance = null;
        attrEditBaselines.hope = null;
    }

    function captureEditBaseline(statKey) {
        const maxEl = statKey === 'endurance' ? app.elements.enduranceVal : app.elements.hopeVal;
        const currentEl = document.getElementById(statKey === 'endurance' ? 'current_endurance' : 'current_hope');
        if (!maxEl || !currentEl) return;
        const rawCurrent = currentEl.value.trim();
        const parsedCurrent = rawCurrent === '' ? null : parseInt(rawCurrent, 10);
        attrEditBaselines[statKey] = {
            max: parseInt(maxEl.textContent, 10) || 0,
            current: (parsedCurrent !== null && !Number.isNaN(parsedCurrent)) ? parsedCurrent : null
        };
    }

    function syncValidAttributes() {
        const { bodyVal, heartVal, witsVal } = app.elements || {};
        if (bodyVal) {
            const parsed = parseIntegerInput(bodyVal.value);
            lastValidAttributes.body = parsed === null ? 0 : parsed;
        }
        if (heartVal) {
            const parsed = parseIntegerInput(heartVal.value);
            lastValidAttributes.heart = parsed === null ? 0 : parsed;
        }
        if (witsVal) {
            const parsed = parseIntegerInput(witsVal.value);
            lastValidAttributes.wits = parsed === null ? 0 : parsed;
        }
        clearAttributeEditBaselines();
    }

    function getEffectiveAttributes() {
        const { bodyVal, heartVal, witsVal } = app.elements || {};
        const bParsed = bodyVal ? parseIntegerInput(bodyVal.value) : null;
        const hParsed = heartVal ? parseIntegerInput(heartVal.value) : null;
        const wParsed = witsVal ? parseIntegerInput(witsVal.value) : null;
        return {
            body: bParsed === null ? lastValidAttributes.body : bParsed,
            heart: hParsed === null ? lastValidAttributes.heart : hParsed,
            wits: wParsed === null ? lastValidAttributes.wits : wParsed
        };
    }

    function handleRankClick(event) {
        const checkbox = event.target;
        if (checkbox.type !== 'checkbox') return;
        const checkboxes = Array.from(checkbox.parentNode.children);
        const currentIndex = checkboxes.indexOf(checkbox);
        const isChecking = checkbox.checked;
        const hasHigherChecked = checkboxes.slice(currentIndex + 1).some(cb => cb.checked);
        for (let i = 0; i < checkboxes.length; i++) {
            if (isChecking) {
                if (i <= currentIndex) checkboxes[i].checked = true;
            } else if (hasHigherChecked) {
                checkboxes[i].checked = i <= currentIndex;
            } else {
                if (i >= currentIndex) checkboxes[i].checked = false;
            }
        }
        if (app.creation && app.creation.updateCreationPointsUI) {
            app.creation.updateCreationPointsUI();
        }
        if (app.rewards && app.rewards.syncBrokenSpellsUI) {
            app.rewards.syncBrokenSpellsUI({ pruneInvalid: true });
        }
        if (proficiencyRankContainers.includes(checkbox.parentNode.id)) {
            updateProficiencyOrHints();
        }
    }

    function getProficiencyRank(containerId) {
        const container = document.getElementById(containerId);
        if (!container) return 0;
        return container.querySelectorAll('input:checked').length;
    }

    function isCreationChoiceHintActive() {
        if (app.state && (app.state.isRestoring || app.state.creationGuideDone)) return false;
        if (app.creation && app.creation.hasGrowthSignal && app.creation.hasGrowthSignal()) return false;
        return true;
    }

    /** 免费等级按开卡计费时的分配结果统计，避免把额外购买的等级计入进度。 */
    function updateProficiencyOrHints() {
        proficiencyRankContainers.forEach((id) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.classList.remove('prof-or-hint');
            if (el.dataset.orHintTitle === '1') {
                el.removeAttribute('title');
                delete el.dataset.orHintTitle;
            }
        });
        const hintBar = document.getElementById('proficiency_hint_bar');
        const cultureEl = document.getElementById('heroic_culture');
        const culture = cultureEl ? cultureEl.value : '';
        const pair = typeof cultureCombatProficiencyOrPair !== 'undefined'
            ? cultureCombatProficiencyOrPair[culture]
            : null;
        if (!pair || !isCreationChoiceHintActive()) {
            if (hintBar) hintBar.hidden = true;
            return;
        }

        const ranks = Object.fromEntries(proficiencyRankContainers.map(id => [id, getProficiencyRank(id)]));
        const baseline = app.creation.computeCultureProfBaseline(culture, ranks);
        const pairRank = Math.min(2, Math.max(...pair.map(id => baseline[id])));
        const used = Object.values(baseline).reduce((sum, rank) => sum + rank, 0);
        if (hintBar) {
            if (used < 3) {
                const names = pair.map(id =>
                    document.getElementById(id).closest('.skill-item').querySelector('label').textContent
                ).join('、');
                const setHint = (id, text) => {
                    const el = document.getElementById(id);
                    if (el.textContent !== text) el.textContent = text;
                };
                setHint('proficiency_pair_hint', `${names}二选一 ${pairRank}/2 级`);
                setHint('proficiency_free_progress', `${used - pairRank}/1 级`);
                setHint('proficiency_remaining', `剩余免费等级 ${3 - used} / 3`);
            }
            hintBar.hidden = used >= 3;
        }

        if (pairRank >= 2) return;
        pair.forEach((id) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.classList.add('prof-or-hint');
            el.setAttribute('title', '文化初始战斗熟练二选一（择一升至 2 级）');
            el.dataset.orHintTitle = '1';
        });
    }

    /** 文化（2选1）与呼召（3选2）专精技能候选高亮引导。 */
    function updateFavouredSkillOrHints() {
        const ids = typeof specCheckboxIds !== 'undefined' ? specCheckboxIds : [];
        ids.forEach((id) => {
            const input = document.getElementById(id);
            const container = input ? input.closest('.specialization-container') : null;
            if (!container) return;
            container.classList.remove('spec-or-hint', 'spec-calling-hint');
            if (container.dataset.orHintTitle === '1') {
                container.removeAttribute('title');
                delete container.dataset.orHintTitle;
            }
        });

        const hintBar = document.getElementById('favoured_hint_bar');
        const hideHintBar = () => {
            if (hintBar) {
                hintBar.hidden = true;
                hintBar.innerHTML = '';
            }
        };

        if (!isCreationChoiceHintActive()) {
            hideHintBar();
            return;
        }

        const cultureEl = document.getElementById('heroic_culture');
        const culture = cultureEl ? cultureEl.value : '';
        const culturePair = (typeof cultureFavouredSkillOrPair !== 'undefined' && cultureFavouredSkillOrPair[culture])
            ? cultureFavouredSkillOrPair[culture]
            : [];

        const callingEl = document.getElementById('calling');
        const calling = callingEl ? callingEl.value : '';
        const callingList = (typeof callingFeatures !== 'undefined' && callingFeatures[calling] && Array.isArray(callingFeatures[calling].favouredSkills))
            ? callingFeatures[calling].favouredSkills
            : [];

        if (!culturePair.length && !callingList.length) {
            hideHintBar();
            return;
        }

        const isChecked = (id) => {
            const el = document.getElementById(id);
            return Boolean(el && el.checked);
        };

        const callingSet = new Set(callingList);
        const unionSet = new Set([...culturePair, ...callingList]);
        const sharedChoices = culturePair.filter(id => callingSet.has(id) && isChecked(id));

        const checkedInCulture = culturePair.filter(isChecked).length;
        const checkedInCalling = callingList.filter(isChecked).length;
        const checkedInOverlap = sharedChoices.length;
        const checkedInUnion = Array.from(unionSet).filter(isChecked).length;
        const targetCombined = (culturePair.length ? 1 : 0) + (callingList.length ? 2 : 0);

        const needCulture = culturePair.length > 0 && (
            checkedInCulture < 1
            || (callingList.length > 0 && checkedInUnion < targetCombined && checkedInOverlap > 0 && (checkedInCulture - checkedInOverlap) < 1)
        );
        const needCalling = callingList.length > 0 && (
            checkedInCalling < 2
            || (culturePair.length > 0 && checkedInUnion < targetCombined && checkedInOverlap > 0 && (checkedInCalling - checkedInOverlap) < 2)
        );

        const cultureHighlighted = new Set();
        const callingHighlighted = new Set();

        if (needCulture) {
            culturePair.forEach((id) => {
                if (!isChecked(id)) cultureHighlighted.add(id);
            });
        }
        if (needCalling) {
            callingList.forEach((id) => {
                if (!isChecked(id)) callingHighlighted.add(id);
            });
        }

        const allHintIds = new Set([...cultureHighlighted, ...callingHighlighted]);
        allHintIds.forEach((id) => {
            const input = document.getElementById(id);
            const container = input ? input.closest('.specialization-container') : null;
            if (!container) return;
            const inCulture = cultureHighlighted.has(id);
            const inCalling = callingHighlighted.has(id);
            if (inCulture) container.classList.add('spec-or-hint');
            if (inCalling) container.classList.add('spec-calling-hint');
            const titleText = inCulture && inCalling
                ? '文化（2选1）与呼召（3选2）共同候选专精技能'
                : (inCulture ? '文化初始专精技能二选一（择一勾选）' : '呼召专精技能三选二（择二勾选）');
            container.setAttribute('title', titleText);
            container.dataset.orHintTitle = '1';
        });

        if (!hintBar) return;
        if (!needCulture && !needCalling) {
            hideHintBar();
            return;
        }

        const nameOf = (id) => (typeof specSkillNameMap !== 'undefined' && specSkillNameMap[id]) || id;
        const chip = (group, title, text) =>
            `<span class="favoured-hint-chip is-${group}" title="${title}">` +
            `<span class="favoured-hint-swatch" aria-hidden="true"></span>${text}</span>`;
        const cultureNames = culturePair.map(nameOf).join('/');
        const callingNames = callingList.map(nameOf).join('/');

        // 两组都能补足名额时，共同专精的归属尚未确定，只显示去重后的总进度。
        if (checkedInOverlap && needCulture && needCalling) {
            const remaining = targetCombined - checkedInUnion;
            const choices = [
                chip('culture', `文化候选：${cultureNames}`, `文化专精（${[...cultureHighlighted].map(nameOf).join('、')}）`),
                chip('calling', `呼召候选：${callingNames}`, `呼召专精（${[...callingHighlighted].map(nameOf).join('、')}）`)
            ];
            hintBar.innerHTML =
                `<span class="favoured-hint-prefix">专精 ${checkedInUnion}/${targetCombined}</span>` +
                `<span class="favoured-hint-overlap">${sharedChoices.map(nameOf).join('、')}只计一次，再选 ${remaining} 项` +
                `<span class="favoured-hint-options">${choices.join(remaining === 1 ? '或' : '')}</span></span>`;
        } else {
            const parts = [];
            if (needCulture) {
                parts.push(chip('culture', `文化候选：${cultureNames}`, `文化专精 ${checkedInCulture}/1（${cultureNames}）`));
            }
            if (needCalling) {
                parts.push(chip('calling', `呼召候选：${callingNames}`, `呼召专精 ${checkedInCalling}/2（${callingNames}）`));
            }
            hintBar.innerHTML = `<span class="favoured-hint-prefix">待选专精</span>${parts.join('')}`;
        }
        hintBar.hidden = false;
    }

    function updateCreationChoiceHints() {
        updateProficiencyOrHints();
        updateFavouredSkillOrHints();
    }

    function computeDerivedStats({ culture = '', body = 0, heart = 0, wits = 0, virtueModifiers = null, shieldParryBonus = 0 } = {}) {
        const cultureKey = String(culture || '').trim();
        const hasCulture = Boolean(cultureKey && typeof cultureData !== 'undefined' && cultureData[cultureKey]);
        const fallbackModifiers = (typeof cultureData !== 'undefined' && cultureData[''] && cultureData[''].modifiers)
            ? cultureData[''].modifiers
            : { endurance: 0, hope: 0, parry: 0 };
        const modifiers = hasCulture ? cultureData[cultureKey].modifiers : fallbackModifiers;
        const vMods = virtueModifiers || { endurance: 0, hope: 0, parry: 0 };
        return {
            hasCulture,
            enduranceMax: body + modifiers.endurance + (vMods.endurance || 0),
            hopeMax: heart + modifiers.hope + (vMods.hope || 0),
            parry: wits + modifiers.parry + (vMods.parry || 0) + (shieldParryBonus || 0)
        };
    }

    function computeDerivedStatsFromData(charData) {
        const data = charData && typeof charData === 'object' ? charData : {};
        const body = parseIntegerInput(data.body_val) ?? 0;
        const heart = parseIntegerInput(data.heart_val) ?? 0;
        const wits = parseIntegerInput(data.wits_val) ?? 0;
        const virtueModifiers = app.rewards && app.rewards.getVirtueModifiersFromData
            ? app.rewards.getVirtueModifiersFromData(data.virtues, data.wisdom)
            : { endurance: 0, hope: 0, parry: 0 };
        return computeDerivedStats({
            culture: data.heroic_culture,
            body,
            heart,
            wits,
            virtueModifiers
        });
    }

    function createRankCheckboxes(containerId, count = 5) {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.innerHTML = '';
        for (let i = 1; i <= count; i++) {
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.name = `${containerId}_rank`;
            checkbox.value = i;
            container.appendChild(checkbox);
        }
        container.addEventListener('click', handleRankClick);
    }

    function setSkillRanks(containerId, rank) {
        const container = document.getElementById(containerId);
        if (!container) return;
        const checkboxes = Array.from(container.querySelectorAll('input[type="checkbox"]'));
        const targetRank = Math.max(0, Math.min(rank, checkboxes.length));
        checkboxes.forEach((checkbox, index) => {
            checkbox.checked = index < targetRank;
        });
    }

    function clearAllSpecializations() {
        const ids = typeof specCheckboxIds !== 'undefined' ? specCheckboxIds : [];
        ids.forEach((id) => {
            const input = document.getElementById(id);
            if (input) input.checked = false;
        });
    }

    function applyCultureSkillRanks(selectedCulture) {
        if (app.state.isRestoring) return;
        const ranks = cultureSkillRanks[selectedCulture];
        clearAllSpecializations();
        if (!ranks) {
            skillRankContainers.forEach(containerId => setSkillRanks(containerId, 0));
            proficiencyRankContainers.forEach((id) => setSkillRanks(id, 0));
            if (app.creation && app.creation.resetGuideForCultureChange) {
                app.creation.resetGuideForCultureChange();
            }
            if (app.rewards && app.rewards.syncBrokenSpellsUI) {
                app.rewards.syncBrokenSpellsUI({ pruneInvalid: true });
            }
            updateCreationChoiceHints();
            return;
        }
        skillRankContainers.forEach(containerId => {
            const rank = Object.prototype.hasOwnProperty.call(ranks, containerId) ? ranks[containerId] : 0;
            setSkillRanks(containerId, rank);
        });
        proficiencyRankContainers.forEach((id) => setSkillRanks(id, 0));
        if (app.creation && app.creation.resetGuideForCultureChange) {
            app.creation.resetGuideForCultureChange();
        }
        if (app.rewards && app.rewards.syncBrokenSpellsUI) {
            app.rewards.syncBrokenSpellsUI({ pruneInvalid: true });
        }
        updateCreationChoiceHints();
    }

    function handleModeChange() {
        const selectedMode = document.querySelector('input[name="game_mode"]:checked');
        app.state.baseTN = selectedMode ? parseInt(selectedMode.value, 10) : 20;
        updateAttributes();
    }

    function updateAttributes() {
        const {
            bodyVal,
            bodyTN,
            heartVal,
            heartTN,
            witsVal,
            witsTN,
            enduranceVal,
            hopeVal,
            parryVal,
            heroicCultureSelect
        } = app.elements;
        const previousEnduranceMax = parseInt(enduranceVal.textContent, 10) || 0;
        const previousHopeMax = parseInt(hopeVal.textContent, 10) || 0;

        const parsedBody = parseIntegerInput(bodyVal.value);
        const parsedHeart = parseIntegerInput(heartVal.value);
        const parsedWits = parseIntegerInput(witsVal.value);

        let bVal;
        let hVal;
        let wVal;
        if (app.state.isRestoring) {
            bVal = parsedBody === null ? 0 : parsedBody;
            hVal = parsedHeart === null ? 0 : parsedHeart;
            wVal = parsedWits === null ? 0 : parsedWits;
            lastValidAttributes.body = bVal;
            lastValidAttributes.heart = hVal;
            lastValidAttributes.wits = wVal;
            clearAttributeEditBaselines();
        } else {
            bVal = parsedBody === null ? lastValidAttributes.body : parsedBody;
            hVal = parsedHeart === null ? lastValidAttributes.heart : parsedHeart;
            wVal = parsedWits === null ? lastValidAttributes.wits : parsedWits;
            if (parsedBody !== null) lastValidAttributes.body = bVal;
            if (parsedHeart !== null) lastValidAttributes.heart = hVal;
            if (parsedWits !== null) lastValidAttributes.wits = wVal;
        }

        if (document.activeElement !== bodyTN) bodyTN.value = app.state.baseTN - bVal - getProwessTNBonus('body');
        if (document.activeElement !== heartTN) heartTN.value = app.state.baseTN - hVal - getProwessTNBonus('heart');
        if (document.activeElement !== witsTN) witsTN.value = app.state.baseTN - wVal - getProwessTNBonus('wits');
        syncProwessTNBadges();
        const selectedCulture = heroicCultureSelect.value;
        const virtueModifiers = app.rewards && app.rewards.getVirtueModifiers
            ? app.rewards.getVirtueModifiers()
            : { endurance: 0, hope: 0, parry: 0 };
        const shieldParryBonus = app.gear && app.gear.getShieldParryBonus
            ? app.gear.getShieldParryBonus()
            : 0;
        const { enduranceMax, hopeMax, parry } = computeDerivedStats({
            culture: selectedCulture,
            body: bVal,
            heart: hVal,
            wits: wVal,
            virtueModifiers,
            shieldParryBonus
        });
        enduranceVal.textContent = enduranceMax;
        hopeVal.textContent = hopeMax;
        parryVal.textContent = parry;

        const currentEnduranceInput = document.getElementById('current_endurance');
        if (currentEnduranceInput) {
            const baseline = attrEditBaselines.endurance;
            const rawEndurance = currentEnduranceInput.value.trim();
            if (!app.state.isRestoring && baseline) {
                if (baseline.current === null || (baseline.current === 0 && baseline.max === 0 && enduranceMax > 0)) {
                    currentEnduranceInput.value = enduranceMax;
                } else {
                    const adjustedEndurance = baseline.current + (enduranceMax - baseline.max);
                    currentEnduranceInput.value = Math.max(0, Math.min(enduranceMax, adjustedEndurance));
                }
            } else {
                const shouldAutoFillEndurance = rawEndurance === ''
                    || (!app.state.isRestoring && rawEndurance === '0' && previousEnduranceMax === 0 && enduranceMax > 0);
                if (shouldAutoFillEndurance) {
                    currentEnduranceInput.value = enduranceMax;
                } else {
                    const currentEndurance = parseInt(rawEndurance, 10);
                    if (Number.isNaN(currentEndurance)) {
                        currentEnduranceInput.value = enduranceMax;
                    } else if (app.state.isRestoring) {
                        currentEnduranceInput.value = Math.max(0, Math.min(enduranceMax, currentEndurance));
                    } else if (enduranceMax !== previousEnduranceMax) {
                        const adjustedEndurance = currentEndurance + (enduranceMax - previousEnduranceMax);
                        currentEnduranceInput.value = Math.max(0, Math.min(enduranceMax, adjustedEndurance));
                    }
                }
            }
        }
        const currentHopeInput = document.getElementById('current_hope');
        if (currentHopeInput) {
            const baseline = attrEditBaselines.hope;
            const rawHope = currentHopeInput.value.trim();
            if (!app.state.isRestoring && baseline) {
                if (baseline.current === null || (baseline.current === 0 && baseline.max === 0 && hopeMax > 0)) {
                    currentHopeInput.value = hopeMax;
                } else {
                    const adjustedHope = baseline.current + (hopeMax - baseline.max);
                    currentHopeInput.value = Math.max(0, Math.min(hopeMax, adjustedHope));
                }
            } else {
                const shouldAutoFillHope = rawHope === ''
                    || (!app.state.isRestoring && rawHope === '0' && previousHopeMax === 0 && hopeMax > 0);
                if (shouldAutoFillHope) {
                    currentHopeInput.value = hopeMax;
                } else {
                    const currentHope = parseInt(rawHope, 10);
                    if (Number.isNaN(currentHope)) {
                        currentHopeInput.value = hopeMax;
                    } else if (app.state.isRestoring) {
                        currentHopeInput.value = Math.max(0, Math.min(hopeMax, currentHope));
                    } else if (hopeMax !== previousHopeMax) {
                        const adjustedHope = currentHope + (hopeMax - previousHopeMax);
                        currentHopeInput.value = Math.max(0, Math.min(hopeMax, adjustedHope));
                    }
                }
            }
        }
        syncStatusConditions();
    }

    function updateFromTN(sourceTN, targetVal, attrKey) {
        const tnVal = parseIntegerInput(sourceTN.value);
        if (tnVal === null) return;
        targetVal.value = app.state.baseTN - getProwessTNBonus(attrKey) - tnVal;
        updateAttributes();
    }

    function syncCallingFeatureAndEnemyLore(options = {}) {
        const { updateShadowPath = false } = options;
        const { callingSelect, trait3Feature, trait3Desc } = app.elements || {};
        if (!callingSelect || !trait3Feature || !trait3Desc) return;
        const selectedCalling = callingSelect.value;
        const featureData = callingFeatures[selectedCalling] || callingFeatures[''];
        trait3Desc.textContent = featureData.description;

        const enemyLoreSelect = document.getElementById('champion_enemy_lore');
        const isChampion = selectedCalling === '勇士';
        if (enemyLoreSelect) {
            enemyLoreSelect.hidden = !isChampion;
            if (!isChampion && !app.state.isRestoring) {
                enemyLoreSelect.value = '';
            }
        }

        trait3Feature.value = featureData.name;

        if (updateShadowPath && !app.state.isRestoring) {
            const shadowPathInput = document.getElementById('shadow_path');
            if (shadowPathInput) {
                const currentVal = shadowPathInput.value.trim();
                const isDefaultOrEmpty = currentVal === ''
                    || (typeof callingDefaultShadowPaths !== 'undefined' && callingDefaultShadowPaths.has(currentVal));
                if (isDefaultOrEmpty) {
                    shadowPathInput.value = featureData.shadowPath || '';
                }
            }
        }
    }

    function populateTraitSelectors(traitList) {
        const { trait1Select, trait2Select } = app.elements;
        [trait1Select, trait2Select].forEach(select => {
            const currentValue = select.value;
            select.innerHTML = '<option value="">--请选择特质--</option>';
            traitList.forEach(trait => {
                const option = document.createElement('option');
                option.value = trait;
                option.textContent = trait;
                select.appendChild(option);
            });
            select.value = traitList.includes(currentValue) ? currentValue : '';
            select.disabled = traitList.length === 0;
        });
        updateTraitDescriptionsAndDuplicates();
    }

    function updateTraitDescriptionsAndDuplicates() {
        const { trait1Select, trait1Desc, trait2Select, trait2Desc } = app.elements;
        const emptyTraitText = '请选择您的特质';
        trait1Desc.textContent = trait1Select.value ? (traitsData[trait1Select.value] || '') : emptyTraitText;
        trait2Desc.textContent = trait2Select.value ? (traitsData[trait2Select.value] || '') : emptyTraitText;
        const val1 = trait1Select.value;
        const val2 = trait2Select.value;
        for (const option of trait2Select.options) { option.disabled = (option.value !== '' && option.value === val1); }
        for (const option of trait1Select.options) { option.disabled = (option.value !== '' && option.value === val2); }
    }

    function applyCultureSelection(selectedCulture, options = {}) {
        const { clearTraits = true, clearCurrent = true, applyLivingStandard = true } = options;
        const data = cultureData[selectedCulture] || cultureData[""];
        const { culturalBlessingInput, culturalBlessingDesc } = app.elements;
        culturalBlessingInput.value = data.blessing.name;
        culturalBlessingDesc.textContent = data.blessing.description;
        if (applyLivingStandard) {
            document.getElementById('char_living_standard').value = data.livingStandard;
        }

        if (clearCurrent) {
            clearAttributeEditBaselines();
            document.getElementById('current_endurance').value = '';
            document.getElementById('current_hope').value = '';
        }

        if (clearTraits) {
            app.elements.trait1Select.value = '';
            app.elements.trait2Select.value = '';
        }
        populateTraitSelectors(data.traits);

        const wisdomCount = app.rewards && app.rewards.clampFeatureCount
            ? app.rewards.clampFeatureCount(app.elements.wisdomInput.value)
            : (parseInt(app.elements.wisdomInput.value, 10) || 0);
        if (app.rewards && app.rewards.generateVirtueSelectors) {
            app.rewards.generateVirtueSelectors(wisdomCount, selectedCulture);
            app.rewards.updateVirtueOptions();
        }

        if (!app.state.isRestoring) {
            updateAttributes();
        }
        if (app.gear && app.gear.updateTotalLoad) app.gear.updateTotalLoad();
        applyCultureSkillRanks(selectedCulture);
    }

    function init() {
        const {
            bodyVal,
            bodyTN,
            heartVal,
            heartTN,
            witsVal,
            witsTN,
            heroicCultureSelect,
            callingSelect,
            trait1Select,
            trait2Select,
            trait3Feature,
            trait3Desc
        } = app.elements;

        function bindAttributeField(valInput, tnInput, attrKey, statKey) {
            valInput.addEventListener('focus', () => {
                if (statKey) captureEditBaseline(statKey);
            });
            valInput.addEventListener('input', updateAttributes);
            valInput.addEventListener('blur', () => {
                if (parseIntegerInput(valInput.value) === null) {
                    valInput.value = String(lastValidAttributes[attrKey]);
                }
                if (statKey) attrEditBaselines[statKey] = null;
                updateAttributes();
            });

            tnInput.addEventListener('focus', () => {
                if (statKey) captureEditBaseline(statKey);
            });
            tnInput.addEventListener('input', () => updateFromTN(tnInput, valInput, attrKey));
            tnInput.addEventListener('blur', () => {
                if (parseIntegerInput(tnInput.value) === null) {
                    tnInput.value = String(app.state.baseTN - lastValidAttributes[attrKey] - getProwessTNBonus(attrKey));
                }
                if (statKey) attrEditBaselines[statKey] = null;
                updateAttributes();
            });
        }

        syncValidAttributes();
        bindAttributeField(bodyVal, bodyTN, 'body', 'endurance');
        bindAttributeField(heartVal, heartTN, 'heart', 'hope');
        bindAttributeField(witsVal, witsTN, 'wits', null);

        const currentEnduranceInput = document.getElementById('current_endurance');
        if (currentEnduranceInput) {
            currentEnduranceInput.addEventListener('input', () => {
                attrEditBaselines.endurance = null;
                syncStatusConditions();
            });
            currentEnduranceInput.addEventListener('change', () => syncStatusConditions());
        }
        const currentHopeInput = document.getElementById('current_hope');
        if (currentHopeInput) {
            currentHopeInput.addEventListener('input', () => {
                attrEditBaselines.hope = null;
                syncStatusConditions();
            });
            currentHopeInput.addEventListener('change', () => syncStatusConditions());
        }

        ['fatigue_val', 'shadow_val', 'shadow_scar_val'].forEach((id) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('input', () => syncStatusConditions());
            el.addEventListener('change', () => syncStatusConditions());
        });

        const wearyCheckbox = document.getElementById('status_weary');
        if (wearyCheckbox) {
            wearyCheckbox.addEventListener('change', () => handleStatusCheckboxUserChange('weary'));
        }
        const miserableCheckbox = document.getElementById('status_miserable');
        if (miserableCheckbox) {
            miserableCheckbox.addEventListener('change', () => handleStatusCheckboxUserChange('miserable'));
        }

        document.querySelectorAll('input[name="game_mode"]').forEach(radio => {
            radio.addEventListener('change', handleModeChange);
        });

        heroicCultureSelect.addEventListener('change', (event) => {
            const selectedCulture = event.target.value;
            applyCultureSelection(selectedCulture, { clearTraits: true, clearCurrent: true });
        });

        callingSelect.addEventListener('change', () => {
            syncCallingFeatureAndEnemyLore({ updateShadowPath: true });
            updateFavouredSkillOrHints();
        });

        const enemyLoreSelect = document.getElementById('champion_enemy_lore');
        if (enemyLoreSelect) {
            enemyLoreSelect.addEventListener('change', () => {
                syncCallingFeatureAndEnemyLore({ updateShadowPath: false });
            });
        }

        trait1Select.addEventListener('change', updateTraitDescriptionsAndDuplicates);
        trait2Select.addEventListener('change', updateTraitDescriptionsAndDuplicates);

        const specIds = typeof specCheckboxIds !== 'undefined' ? specCheckboxIds : [];
        specIds.forEach((id) => {
            const input = document.getElementById(id);
            if (!input) return;
            input.addEventListener('change', updateFavouredSkillOrHints);
        });
    }

    app.core = {
        handleRankClick,
        createRankCheckboxes,
        setSkillRanks,
        applyCultureSkillRanks,
        updateProficiencyOrHints,
        updateFavouredSkillOrHints,
        updateCreationChoiceHints,
        computeDerivedStats,
        computeDerivedStatsFromData,
        handleModeChange,
        syncValidAttributes,
        getEffectiveAttributes,
        updateAttributes,
        updateFromTN,
        populateTraitSelectors,
        updateTraitDescriptionsAndDuplicates,
        applyCultureSelection,
        syncCallingFeatureAndEnemyLore,
        syncStatusConditions,
        resetStatusConditionState,
        syncProwessTNBadges,
        init
    };
})();
