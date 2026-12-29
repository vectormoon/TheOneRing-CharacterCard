(function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};
    const lastValidAttributes = { body: 0, heart: 0, wits: 0 };
    const attrEditBaselines = { endurance: null, hope: null };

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
        updateProficiencyOrHints();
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

    /** 文化初始战斗熟练二选一：未有任一侧升至 2 级前，在两项熟练容器上显示开卡提示。 */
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
        if (!isCreationChoiceHintActive()) return;
        const cultureEl = document.getElementById('heroic_culture');
        const culture = cultureEl ? cultureEl.value : '';
        const pair = typeof cultureCombatProficiencyOrPair !== 'undefined'
            ? cultureCombatProficiencyOrPair[culture]
            : null;
        if (!pair) return;
        const [a, b] = pair;
        const ra = getProficiencyRank(a);
        const rb = getProficiencyRank(b);
        if (ra >= 2 || rb >= 2) return;
        [a, b].forEach((id) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.classList.add('prof-or-hint');
            el.setAttribute('title', '文化初始战斗熟练二选一（择一升至 2 级）');
            el.dataset.orHintTitle = '1';
        });
    }

    /** 文化初始专精技能二选一：未勾选对应两项专精菱形框中的任一项前，显示开卡提示。 */
    function updateFavouredSkillOrHints() {
        const ids = typeof specCheckboxIds !== 'undefined' ? specCheckboxIds : [];
        ids.forEach((id) => {
            const input = document.getElementById(id);
            const container = input ? input.closest('.specialization-container') : null;
            if (!container) return;
            container.classList.remove('spec-or-hint');
            if (container.dataset.orHintTitle === '1') {
                container.removeAttribute('title');
                delete container.dataset.orHintTitle;
            }
        });
        if (!isCreationChoiceHintActive()) return;
        const cultureEl = document.getElementById('heroic_culture');
        const culture = cultureEl ? cultureEl.value : '';
        const pair = typeof cultureFavouredSkillOrPair !== 'undefined'
            ? cultureFavouredSkillOrPair[culture]
            : null;
        if (!pair) return;
        const inputs = pair.map((id) => document.getElementById(id)).filter(Boolean);
        if (inputs.some((input) => input.checked)) return;
        inputs.forEach((input) => {
            const container = input.closest('.specialization-container');
            if (!container) return;
            container.classList.add('spec-or-hint');
            container.setAttribute('title', '文化初始专精技能二选一（择一勾选）');
            container.dataset.orHintTitle = '1';
        });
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

        if (document.activeElement !== bodyTN) bodyTN.value = app.state.baseTN - bVal;
        if (document.activeElement !== heartTN) heartTN.value = app.state.baseTN - hVal;
        if (document.activeElement !== witsTN) witsTN.value = app.state.baseTN - wVal;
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
    }

    function updateFromTN(sourceTN, targetVal) {
        const tnVal = parseIntegerInput(sourceTN.value);
        if (tnVal === null) return;
        targetVal.value = app.state.baseTN - tnVal;
        updateAttributes();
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
            tnInput.addEventListener('input', () => updateFromTN(tnInput, valInput));
            tnInput.addEventListener('blur', () => {
                if (parseIntegerInput(tnInput.value) === null) {
                    tnInput.value = String(app.state.baseTN - lastValidAttributes[attrKey]);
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
            });
        }
        const currentHopeInput = document.getElementById('current_hope');
        if (currentHopeInput) {
            currentHopeInput.addEventListener('input', () => {
                attrEditBaselines.hope = null;
            });
        }

        document.querySelectorAll('input[name="game_mode"]').forEach(radio => {
            radio.addEventListener('change', handleModeChange);
        });

        heroicCultureSelect.addEventListener('change', (event) => {
            const selectedCulture = event.target.value;
            applyCultureSelection(selectedCulture, { clearTraits: true, clearCurrent: true });
        });

        callingSelect.addEventListener('change', (event) => {
            const selectedCalling = event.target.value;
            const featureData = callingFeatures[selectedCalling] || callingFeatures[''];
            trait3Feature.value = featureData.name;
            trait3Desc.textContent = featureData.description;
        });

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
        init
    };
})();
