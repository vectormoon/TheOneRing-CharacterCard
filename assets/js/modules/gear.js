(function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};
    const PROTECTIVE_SLOT_LABELS = {
        armor: '护甲',
        helmet: '头盔',
        shield: '盾牌'
    };

    function allocateCombatGearId(preferredId, ignoreRow = null) {
        if (!app.state) app.state = {};
        if (!app.state.nextCombatGearId) app.state.nextCombatGearId = 1;
        const existingIds = new Set(
            Array.from(document.querySelectorAll('#combat_gear_body tr'))
                .filter(row => row !== ignoreRow)
                .map(row => row.dataset.gearId)
                .filter(Boolean)
        );
        if (preferredId && typeof preferredId === 'string' && !existingIds.has(preferredId)) {
            const match = preferredId.match(/^weapon_(\d+)$/);
            if (match) {
                const n = parseInt(match[1], 10);
                if (!Number.isNaN(n) && n >= app.state.nextCombatGearId) {
                    app.state.nextCombatGearId = n + 1;
                }
            }
            return preferredId;
        }
        let candidate = `weapon_${app.state.nextCombatGearId++}`;
        while (existingIds.has(candidate)) {
            candidate = `weapon_${app.state.nextCombatGearId++}`;
        }
        return candidate;
    }

    function parseParryBonusFromValue(value) {
        const text = (value || '').toString().trim();
        if (!text) return 0;
        if (!text.includes('招架') && !/^[+-]?\d+$/.test(text)) return 0;
        const match = text.match(/[+-]?\d+/);
        if (!match) return 0;
        const parsed = parseInt(match[0], 10);
        return Number.isNaN(parsed) ? 0 : parsed;
    }

    function parseProtectionValue(rawValue) {
        const text = (rawValue || '').toString().trim();
        if (!text) return { dice: 0, flat: 0, parsed: false, empty: true };
        const diceMatch = text.match(/^(\d+)\s*[dD](?:\s*([+-])\s*(\d+))?$/);
        if (diceMatch) {
            const dice = parseInt(diceMatch[1], 10) || 0;
            const sign = diceMatch[2] === '-' ? -1 : 1;
            const flat = diceMatch[3] ? sign * (parseInt(diceMatch[3], 10) || 0) : 0;
            return { dice, flat, parsed: true, empty: false };
        }
        const flatMatch = text.match(/^([+-]?\d+)$/);
        if (flatMatch) {
            return { dice: 0, flat: parseInt(flatMatch[1], 10) || 0, parsed: true, empty: false };
        }
        return { dice: 0, flat: 0, parsed: false, empty: false };
    }

    function formatProtectionValue(dice, flat) {
        if (dice > 0 && flat > 0) return `${dice}D+${flat}`;
        if (dice > 0 && flat < 0) return `${dice}D${flat}`;
        if (dice > 0) return `${dice}D`;
        if (flat > 0) return `+${flat}`;
        if (flat < 0) return `${flat}`;
        return '0D';
    }

    function applyNumericDeltaToText(rawText, delta) {
        const text = (rawText ?? '').toString();
        if (!text.trim() || !/\d/.test(text)) return text;
        return text.replace(/\d+/g, (match) => String(parseInt(match, 10) + delta));
    }

    function formatShieldEffectiveValue(baseValue, effectiveParry, hasReinforced) {
        const text = (baseValue ?? '').toString().trim();
        if (!hasReinforced) return text;
        const signed = `${effectiveParry >= 0 ? '+' : ''}${effectiveParry}`;
        if (text.includes('招架') && /[+-]?\d+/.test(text)) {
            return text.replace(/[+-]?\d+/, signed);
        }
        if (/^[+-]?\d+$/.test(text)) {
            return signed;
        }
        return text ? `${text} (+1招架)` : '+1招架';
    }

    function getBoundRewards(targetKey) {
        if (!app.rewards || !app.rewards.getBoundRewardsForTarget) return [];
        return app.rewards.getBoundRewardsForTarget(targetKey);
    }

    function getCombatGearBaseValues(row) {
        if (!row) return {};
        return {
            id: row.dataset.gearId || '',
            name: row.querySelector('input[data-key="name"]').value,
            damage: row.dataset.baseDamage !== undefined
                ? row.dataset.baseDamage
                : row.querySelector('input[data-key="damage"]').value,
            injury: row.dataset.baseInjury !== undefined
                ? row.dataset.baseInjury
                : row.querySelector('input[data-key="injury"]').value,
            load: row.dataset.baseLoad !== undefined
                ? row.dataset.baseLoad
                : row.querySelector('input[data-key="load"]').value,
            notes: row.dataset.baseNotes !== undefined
                ? row.dataset.baseNotes
                : row.querySelector('input[data-key="notes"]').value
        };
    }

    function setCombatGearBaseValues(row, data) {
        if (!row) return;
        row.dataset.gearId = allocateCombatGearId(data.id || row.dataset.gearId, row);
        row.querySelector('input[data-key="name"]').value = data.name ?? '';
        const baseDamage = data.baseDamage !== undefined ? String(data.baseDamage ?? '') : String(data.damage ?? '');
        const baseInjury = data.baseInjury !== undefined ? String(data.baseInjury ?? '') : String(data.injury ?? '');
        const baseLoad = data.baseLoad !== undefined ? String(data.baseLoad ?? '') : String(data.load ?? '');
        const baseNotes = data.baseNotes !== undefined ? String(data.baseNotes ?? '') : String(data.notes ?? '');
        row.dataset.baseDamage = baseDamage;
        row.dataset.baseInjury = baseInjury;
        row.dataset.baseLoad = baseLoad;
        row.dataset.baseNotes = baseNotes;
        applyCombatRowDisplay(row);
    }

    function syncCombatGearTooltips(row, boundRewards = []) {
        const base = getCombatGearBaseValues(row);
        const damageInput = row.querySelector('input[data-key="damage"]');
        const injuryInput = row.querySelector('input[data-key="injury"]');
        const notesInput = row.querySelector('input[data-key="notes"]');
        const nameInput = row.querySelector('input[data-key="name"]');

        if (nameInput) {
            if (boundRewards.length > 0) {
                nameInput.title = `已绑定勋绩：${boundRewards.join('、')}`;
            } else {
                nameInput.removeAttribute('title');
            }
        }
        if (damageInput) {
            if (boundRewards.includes('深化')) {
                damageInput.title = `基础 ${base.damage || '—'} + 深化 (+1)`;
            } else {
                damageInput.removeAttribute('title');
            }
        }
        if (injuryInput) {
            const value = injuryInput.value.trim();
            if (boundRewards.includes('致命')) {
                injuryInput.title = `基础 ${base.injury || '—'} + 致命 (+2) → ${value}`;
            } else if (value) {
                injuryInput.title = value;
            } else {
                injuryInput.removeAttribute('title');
            }
        }
        if (notesInput) {
            const value = notesInput.value.trim();
            if (value) {
                notesInput.title = value;
            } else {
                notesInput.removeAttribute('title');
            }
        }
    }

    function applyCombatRowDisplay(row) {
        if (!row) return;
        const base = getCombatGearBaseValues(row);
        const targetKey = row.dataset.gearId ? `combat:${row.dataset.gearId}` : '';
        const bound = getBoundRewards(targetKey);

        const effectiveDamage = bound.includes('深化')
            ? applyNumericDeltaToText(base.damage, 1)
            : base.damage;
        const effectiveInjury = bound.includes('致命')
            ? applyNumericDeltaToText(base.injury, 2)
            : base.injury;
        const effectiveLoad = base.load;
        const notes = base.notes.trim();
        const userNotes = notes === '—' || notes === '-' ? '' : notes;
        const keenNote = bound.includes('利刃') ? '利刃：攻击命中时，若技艺骰结果为 9，则造成致命一击。' : '';
        const effectiveNotes = keenNote ? [userNotes, keenNote].filter(Boolean).join('；') : base.notes;

        row.querySelector('input[data-key="damage"]').value = effectiveDamage;
        row.querySelector('input[data-key="injury"]').value = effectiveInjury;
        row.querySelector('input[data-key="load"]').value = effectiveLoad;
        row.querySelector('input[data-key="notes"]').value = effectiveNotes;
        row.querySelector('.combat-gear-notes').textContent = userNotes;
        row.querySelector('.combat-gear-effect').textContent = keenNote;
        const editButton = row.querySelector('.combat-gear-edit');
        if (editButton) {
            const name = base.name || '未命名装备';
            editButton.querySelector('.combat-gear-card-name').textContent = name;
            editButton.setAttribute('aria-label', `编辑${name}`);
        }
        row.classList.toggle('has-bound-rewards', bound.length > 0);
        syncCombatGearTooltips(row, bound);
    }

    function getProtectiveGearBaseValues(row) {
        if (!row) return {};
        const slot = row.id ? row.id.replace('_slot', '') : '';
        const name = row.querySelector('input[data-key="name"]').value;
        const baseValue = row.dataset.baseValue !== undefined
            ? row.dataset.baseValue
            : row.querySelector('input[data-key="value"]').value;
        const baseLoad = row.dataset.baseLoad !== undefined
            ? row.dataset.baseLoad
            : row.querySelector('input[data-key="load"]').value;
        const baseParryBonus = slot === 'shield'
            ? (row.dataset.baseParryBonus !== undefined
                ? parseInt(row.dataset.baseParryBonus, 10)
                : parseParryBonusFromValue(baseValue))
            : NaN;
        return {
            name,
            value: baseValue,
            load: baseLoad,
            notes: row.dataset.notes || '',
            parryBonus: Number.isNaN(baseParryBonus) ? undefined : baseParryBonus
        };
    }

    function setProtectiveGearSlotData(slot, gearData) {
        const targetRow = document.getElementById(`${slot}_slot`);
        if (!targetRow) return;
        const data = gearData || {};
        const name = data.name ?? '';
        const baseValue = data.baseValue !== undefined ? String(data.baseValue ?? '') : String(data.value ?? '');
        const baseLoad = data.baseLoad !== undefined ? String(data.baseLoad ?? '') : String(data.load ?? '');
        const notes = data.notes ?? '';

        targetRow.querySelector('input[data-key="name"]').value = name;
        targetRow.dataset.baseValue = baseValue;
        targetRow.dataset.baseLoad = baseLoad;
        targetRow.dataset.notes = notes;
        const notesInput = targetRow.querySelector('input[data-key="notes"]');
        if (notesInput) notesInput.value = notes;

        if (slot === 'shield') {
            const explicitBaseParry = data.baseParryBonus !== undefined
                ? parseInt(data.baseParryBonus, 10)
                : (data.parryBonus !== undefined ? parseInt(data.parryBonus, 10) : parseParryBonusFromValue(baseValue));
            if (!Number.isNaN(explicitBaseParry) && (name.trim() || baseValue.trim())) {
                targetRow.dataset.baseParryBonus = String(explicitBaseParry);
            } else {
                delete targetRow.dataset.baseParryBonus;
            }
        } else {
            delete targetRow.dataset.baseParryBonus;
        }
        applyProtectiveSlotDisplay(slot);
    }

    function clearProtectiveGearSlotData(slot) {
        const targetRow = document.getElementById(`${slot}_slot`);
        if (!targetRow) return;
        targetRow.querySelectorAll('input[data-key]').forEach(input => { input.value = ''; });
        targetRow.dataset.notes = '';
        delete targetRow.dataset.baseValue;
        delete targetRow.dataset.baseLoad;
        delete targetRow.dataset.baseParryBonus;
        delete targetRow.dataset.parryBonus;
        targetRow.classList.remove('has-bound-rewards');
        targetRow.querySelectorAll('input[data-key]').forEach(input => input.removeAttribute('title'));
    }

    function applyProtectiveSlotDisplay(slot) {
        const row = document.getElementById(`${slot}_slot`);
        if (!row) return;
        const nameInput = row.querySelector('input[data-key="name"]');
        const valueInput = row.querySelector('input[data-key="value"]');
        const loadInput = row.querySelector('input[data-key="load"]');
        const name = nameInput ? nameInput.value : '';
        const baseValue = row.dataset.baseValue !== undefined ? row.dataset.baseValue : (valueInput ? valueInput.value : '');
        const baseLoadStr = row.dataset.baseLoad !== undefined ? row.dataset.baseLoad : (loadInput ? loadInput.value : '');

        const isEmpty = !name.trim() && !baseValue.trim() && !String(baseLoadStr).trim();
        if (isEmpty) {
            if (valueInput) {
                valueInput.value = '';
                valueInput.removeAttribute('title');
            }
            if (loadInput) {
                loadInput.value = '';
                loadInput.removeAttribute('title');
            }
            if (nameInput) nameInput.removeAttribute('title');
            delete row.dataset.parryBonus;
            row.classList.remove('has-bound-rewards');
            return;
        }

        const bound = getBoundRewards(`protective:${slot}`);
        const hasCunning = bound.includes('精工');
        const hasCloseFitting = bound.includes('贴身');
        const hasReinforced = bound.includes('加固');

        let effectiveLoadStr = baseLoadStr;
        const parsedBaseLoad = parseInt(baseLoadStr, 10);
        if (!Number.isNaN(parsedBaseLoad) && hasCunning) {
            effectiveLoadStr = String(Math.max(0, parsedBaseLoad - 2));
        }
        if (loadInput) {
            loadInput.value = effectiveLoadStr;
            if (hasCunning && !Number.isNaN(parsedBaseLoad)) {
                loadInput.title = `基础负重 ${parsedBaseLoad} - 精工 (2) = ${effectiveLoadStr}`;
            } else {
                loadInput.removeAttribute('title');
            }
        }

        if (slot === 'shield') {
            const parsedBaseParry = row.dataset.baseParryBonus !== undefined
                ? parseInt(row.dataset.baseParryBonus, 10)
                : parseParryBonusFromValue(baseValue);
            const baseParry = Number.isNaN(parsedBaseParry) ? 0 : parsedBaseParry;
            const effectiveParry = baseParry + (hasReinforced ? 1 : 0);
            if (effectiveParry !== 0 || hasReinforced) {
                row.dataset.parryBonus = String(effectiveParry);
            } else {
                delete row.dataset.parryBonus;
            }
            const effectiveVal = formatShieldEffectiveValue(baseValue, effectiveParry, hasReinforced);
            if (valueInput) {
                valueInput.value = effectiveVal;
                if (hasReinforced) {
                    valueInput.title = `基础招架 +${baseParry} + 加固 (+1) = +${effectiveParry}`;
                } else {
                    valueInput.removeAttribute('title');
                }
            }
        } else {
            const parsed = parseProtectionValue(baseValue);
            let effectiveVal = parsed.parsed && /[dD]/.test(baseValue)
                ? formatProtectionValue(parsed.dice, parsed.flat)
                : baseValue;
            if (hasCloseFitting) {
                if (parsed.parsed) {
                    effectiveVal = formatProtectionValue(parsed.dice, parsed.flat + 2);
                } else if (baseValue.trim()) {
                    effectiveVal = `${baseValue.trim()}+2`;
                } else {
                    effectiveVal = '+2';
                }
            }
            if (valueInput) {
                valueInput.value = effectiveVal;
                if (hasCloseFitting) {
                    const normalizedBase = parsed.parsed && /[dD]/.test(baseValue)
                        ? formatProtectionValue(parsed.dice, parsed.flat)
                        : (baseValue || '0D');
                    valueInput.title = `基础防护 ${normalizedBase} + 贴身 (+2) = ${effectiveVal}`;
                } else {
                    valueInput.removeAttribute('title');
                }
            }
        }

        if (nameInput) {
            if (bound.length > 0) {
                nameInput.title = `已绑定勋绩：${bound.join('、')}`;
            } else {
                nameInput.removeAttribute('title');
            }
        }
        row.classList.toggle('has-bound-rewards', bound.length > 0);
    }

    function computeTotalProtectionSummary() {
        const parts = [];
        let totalDice = 0;
        let totalFlat = 0;
        let hasAny = false;

        ['armor', 'helmet'].forEach((slot) => {
            const row = document.getElementById(`${slot}_slot`);
            if (!row) return;
            const name = (row.querySelector('input[data-key="name"]')?.value || '').trim();
            const valStr = (row.querySelector('input[data-key="value"]')?.value || '').trim();
            if (!name && !valStr) return;
            const parsed = parseProtectionValue(valStr);
            if (parsed.parsed) {
                totalDice += parsed.dice;
                totalFlat += parsed.flat;
                hasAny = true;
                parts.push(`${PROTECTIVE_SLOT_LABELS[slot]} ${valStr}`);
            }
        });

        const text = hasAny ? formatProtectionValue(totalDice, totalFlat) : '0D';
        return {
            dice: totalDice,
            flat: totalFlat,
            hasAny,
            text,
            breakdown: parts.length > 0 ? `${parts.join(' + ')} = ${text}` : '未穿戴护甲或头盔'
        };
    }

    function updateTotalProtection() {
        const summary = computeTotalProtectionSummary();
        const totalEl = document.getElementById('total_protection_val');
        if (totalEl) {
            totalEl.textContent = summary.text;
            totalEl.title = summary.breakdown;
        }
        const hudProt = document.getElementById('mobile_hud_protection');
        if (hudProt) {
            hudProt.textContent = summary.text;
        }
        return summary;
    }

    function updateTotalLoad() {
        let combatLoad = 0;
        let protectiveLoad = 0;
        const isDwarf = app.elements && app.elements.heroicCultureSelect
            && app.elements.heroicCultureSelect.value === '都林一族的矮人';

        document.querySelectorAll('#combat_gear_body input[data-key="load"]').forEach(input => {
            const load = parseInt(input.value, 10);
            if (!isNaN(load)) {
                combatLoad += load;
            }
        });

        const armorLoadVal = parseInt(document.querySelector('#armor_slot input[data-key="load"]').value, 10);
        if (!isNaN(armorLoadVal)) {
            protectiveLoad += isDwarf ? Math.ceil(armorLoadVal / 2) : armorLoadVal;
        }

        const helmetLoadVal = parseInt(document.querySelector('#helmet_slot input[data-key="load"]').value, 10);
        if (!isNaN(helmetLoadVal)) {
            protectiveLoad += isDwarf ? Math.ceil(helmetLoadVal / 2) : helmetLoadVal;
        }

        const shieldLoadVal = parseInt(document.querySelector('#shield_slot input[data-key="load"]').value, 10);
        if (!isNaN(shieldLoadVal)) {
            protectiveLoad += shieldLoadVal;
        }

        const totalLoad = combatLoad + protectiveLoad;
        const loadEl = document.getElementById('load_val');
        if (loadEl) loadEl.value = totalLoad;

        const protLoadEl = document.getElementById('total_protective_load_val');
        if (protLoadEl) {
            protLoadEl.textContent = String(protectiveLoad);
            protLoadEl.title = isDwarf
                ? '护具总负重（已含矮人「锐不可当」护甲与头盔负重减半向上取整）'
                : '护具总负重';
        }

        if (app.core && app.core.syncStatusConditions) {
            app.core.syncStatusConditions();
        }
        if (app.mobileUI && app.mobileUI.syncMobileHudValues) {
            app.mobileUI.syncMobileHudValues();
        }
    }

    function recalculateGearEffects() {
        document.querySelectorAll('#combat_gear_body tr').forEach((row) => {
            applyCombatRowDisplay(row);
        });
        ['armor', 'helmet', 'shield'].forEach((slot) => {
            applyProtectiveSlotDisplay(slot);
        });
        updateTotalProtection();
        updateTotalLoad();
    }

    function shortenGearPillName(rawName) {
        const text = (rawName || '').trim();
        if (!text) return '';
        return text.replace(/[（(][^）)]*[）)]\s*$/, '').trim() || text;
    }

    function getBindableGearList() {
        const combat = [];
        const nameCounts = new Map();
        const combatRows = Array.from(document.querySelectorAll('#combat_gear_body tr'));
        combatRows.forEach((row) => {
            if (!row.dataset.gearId) row.dataset.gearId = allocateCombatGearId();
            const rawName = (row.querySelector('input[data-key="name"]')?.value || '').trim() || '未命名武器';
            nameCounts.set(rawName, (nameCounts.get(rawName) || 0) + 1);
        });
        const seenCounts = new Map();
        combatRows.forEach((row) => {
            const rawName = (row.querySelector('input[data-key="name"]')?.value || '').trim() || '未命名武器';
            const totalForName = nameCounts.get(rawName) || 1;
            const seq = (seenCounts.get(rawName) || 0) + 1;
            seenCounts.set(rawName, seq);
            const displayName = totalForName > 1 ? `${rawName} #${seq}` : rawName;
            const pillBase = shortenGearPillName(rawName);
            const pillLabel = totalForName > 1 ? `${pillBase}#${seq}` : pillBase;
            combat.push({
                key: `combat:${row.dataset.gearId}`,
                id: row.dataset.gearId,
                name: rawName,
                label: displayName,
                pillLabel
            });
        });

        const protective = {};
        ['armor', 'helmet', 'shield'].forEach((slot) => {
            const row = document.getElementById(`${slot}_slot`);
            const rawName = row ? (row.querySelector('input[data-key="name"]')?.value || '').trim() : '';
            const rawVal = row ? (row.querySelector('input[data-key="value"]')?.value || '').trim() : '';
            const equipped = Boolean(rawName || rawVal);
            const fullName = rawName || PROTECTIVE_SLOT_LABELS[slot];
            protective[slot] = {
                key: `protective:${slot}`,
                slot,
                name: fullName,
                label: fullName,
                pillLabel: shortenGearPillName(fullName),
                equipped
            };
        });

        return { combat, protective };
    }

    function getShieldParryBonus() {
        const shieldRow = document.getElementById('shield_slot');
        if (!shieldRow) return 0;
        const datasetBonus = parseInt(shieldRow.dataset.parryBonus, 10);
        if (!Number.isNaN(datasetBonus)) return datasetBonus;
        const valueInput = shieldRow.querySelector('input[data-key="value"]');
        return parseParryBonusFromValue(valueInput ? valueInput.value : '');
    }

    function setCombatGearFormValues(form, data) {
        document.getElementById('modal_combat_name').value = data.name || '';
        document.getElementById('modal_combat_damage').value = data.damage || '';
        document.getElementById('modal_combat_injury').value = data.injury || '';
        document.getElementById('modal_combat_load').value = data.load || '';
        document.getElementById('modal_combat_notes').value = data.notes || '';
        if (form) form.querySelector('#modal_combat_preset').value = '';
    }

    function setProtectiveGearFormValues(form, data) {
        document.getElementById('modal_protective_name').value = data.name || '';
        document.getElementById('modal_protective_value').value = data.value || '';
        document.getElementById('modal_protective_load').value = data.load || '';
        document.getElementById('modal_protective_notes').value = data.notes || '';
        if (form) form.querySelector('#modal_protective_preset').value = '';
    }

    function renderModalBoundRewardsNotice(containerId, boundRewards) {
        const el = document.getElementById(containerId);
        if (!el) return;
        if (!boundRewards || boundRewards.length === 0) {
            el.hidden = true;
            el.textContent = '';
            return;
        }
        const rules = app.rewards && app.rewards.getRewardTargetRules ? app.rewards.getRewardTargetRules() : {};
        const descList = boundRewards.map((name) => {
            const effect = rules[name] ? `（${rules[name].effectLabel}）` : '';
            return `${name}${effect}`;
        });
        el.textContent = `当前编辑的是基础值；已绑定勋绩：${descList.join('、')}，保存后将自动叠加生效。`;
        el.hidden = false;
    }

    function addCombatGearRow(data = {}) {
        const tableBody = document.getElementById('combat_gear_body');
        const newRow = tableBody.insertRow();
        [
            ['name', 'text', ''],
            ['damage', 'text', 'short-input'],
            ['injury', 'text', ''],
            ['load', 'number', 'short-input'],
            ['notes', 'text', '']
        ].forEach(([key, type, extraClass]) => {
            const cell = newRow.insertCell();
            const input = document.createElement('input');
            input.type = type;
            input.dataset.key = key;
            input.value = data[key] ?? '';
            input.className = extraClass ? `readonly ${extraClass}` : 'readonly';
            input.readOnly = true;
            if (type === 'number') input.min = '0';
            cell.appendChild(input);
            if (key === 'name') {
                const editButton = document.createElement('button');
                editButton.type = 'button';
                editButton.className = 'combat-gear-edit';
                editButton.setAttribute('aria-haspopup', 'dialog');

                const name = document.createElement('span');
                name.className = 'combat-gear-card-name';
                const caption = document.createElement('span');
                caption.className = 'combat-gear-edit-caption';
                caption.textContent = '编辑';
                editButton.appendChild(name);
                editButton.appendChild(caption);
                cell.appendChild(editButton);
            } else if (key === 'notes') {
                const notes = document.createElement('span');
                notes.className = 'combat-gear-notes';
                const effect = document.createElement('span');
                effect.className = 'combat-gear-effect';
                cell.appendChild(notes);
                cell.appendChild(effect);
            }
        });
        setCombatGearBaseValues(newRow, data);
        return newRow;
    }

    function populateCombatGearPresets() {
        app.elements.combatPresetSelect.innerHTML = '<option value="">--自定义或选择一项--</option>';
        combatGearPresets.forEach(gear => {
            const option = document.createElement('option');
            option.value = gear.name;
            option.textContent = gear.name;
            app.elements.combatPresetSelect.appendChild(option);
        });
    }

    function init() {
        const {
            combatGearModal,
            combatGearForm,
            clearCombatGearBtn,
            cancelCombatGearBtn,
            combatPresetSelect,
            protectiveGearModal,
            protectiveGearForm,
            clearProtectiveGearBtn,
            cancelProtectiveGearBtn,
            protectivePresetSelect
        } = app.elements;

        const combatGearBody = document.getElementById('combat_gear_body');
        const addCombatGearBtn = document.getElementById('add_combat_gear_btn');
        let combatEditorTrigger = null;
        const closeCombatEditor = () => {
            combatGearModal.classList.add('hidden');
            app.state.currentCombatGearRow = null;
            if (combatEditorTrigger) {
                const target = combatEditorTrigger.isConnected ? combatEditorTrigger : addCombatGearBtn;
                target.focus();
                combatEditorTrigger = null;
            }
        };
        combatGearBody.addEventListener('click', e => {
            const row = e.target.closest('tr');
            if (!row) return;
            combatEditorTrigger = e.target.closest('.combat-gear-edit');
            app.state.currentCombatGearRow = row;
            combatGearForm.reset();
            const baseValues = getCombatGearBaseValues(row);
            setCombatGearFormValues(combatGearForm, baseValues);
            const bound = row.dataset.gearId ? getBoundRewards(`combat:${row.dataset.gearId}`) : [];
            renderModalBoundRewardsNotice('modal_combat_bound_rewards', bound);
            combatGearModal.classList.remove('hidden');
            if (combatEditorTrigger) combatPresetSelect.focus();
        });

        populateCombatGearPresets();

        addCombatGearBtn.addEventListener('click', () => {
            app.state.currentCombatGearRow = null;
            combatGearForm.reset();
            combatPresetSelect.dispatchEvent(new Event('change'));
            renderModalBoundRewardsNotice('modal_combat_bound_rewards', []);
            combatGearModal.classList.remove('hidden');
        });
        combatGearForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const gearData = {
                name: document.getElementById('modal_combat_name').value,
                damage: document.getElementById('modal_combat_damage').value,
                injury: document.getElementById('modal_combat_injury').value,
                load: document.getElementById('modal_combat_load').value,
                notes: document.getElementById('modal_combat_notes').value
            };
            if (app.state.currentCombatGearRow) {
                setCombatGearBaseValues(app.state.currentCombatGearRow, gearData);
            } else {
                addCombatGearRow(gearData);
            }
            closeCombatEditor();
            if (app.rewards && app.rewards.refreshRewardTargetSelectors) {
                app.rewards.refreshRewardTargetSelectors({ recalculate: false });
            }
            recalculateGearEffects();
            if (app.storage && app.storage.saveToLocalStorage) {
                app.storage.saveToLocalStorage();
            }
        });
        clearCombatGearBtn.addEventListener('click', () => {
            if (app.state.currentCombatGearRow) {
                app.state.currentCombatGearRow.remove();
                closeCombatEditor();
                if (app.rewards && app.rewards.refreshRewardTargetSelectors) {
                    app.rewards.refreshRewardTargetSelectors({ recalculate: false });
                }
                recalculateGearEffects();
                if (app.storage && app.storage.saveToLocalStorage) {
                    app.storage.saveToLocalStorage();
                }
                return;
            }
            combatGearForm.reset();
            combatPresetSelect.value = '';
            combatPresetSelect.dispatchEvent(new Event('change'));
        });
        cancelCombatGearBtn.addEventListener('click', () => {
            closeCombatEditor();
        });
        combatGearModal.addEventListener('click', (e) => {
            if (e.target !== combatGearModal) return;
            closeCombatEditor();
        });
        combatPresetSelect.addEventListener('change', function() {
            const selectedName = this.value;
            const selectedGear = combatGearPresets.find(gear => gear.name === selectedName);
            if (selectedGear) {
                document.getElementById('modal_combat_name').value = selectedGear.name;
                document.getElementById('modal_combat_damage').value = selectedGear.damage;
                document.getElementById('modal_combat_injury').value = selectedGear.injury;
                document.getElementById('modal_combat_load').value = selectedGear.load;
                document.getElementById('modal_combat_notes').value = selectedGear.notes;
            } else {
                combatGearForm.reset();
            }
        });

        document.getElementById('protective_gear_body').addEventListener('click', (e) => {
            const row = e.target.closest('tr');
            if (!row) return;
            const slot = row.id ? row.id.replace('_slot', '') : '';
            if (!slot) return;

            app.state.currentProtectiveSlot = slot;
            protectiveGearForm.reset();
            const existingGear = getProtectiveGearBaseValues(row);

            protectivePresetSelect.innerHTML = '<option value="">--自定义或选择一项--</option>';
            const filteredPresets = protectiveGearPresets.filter(gear => {
                const type = gear.type.toLowerCase();
                if (app.state.currentProtectiveSlot === 'armor' && (type.includes('甲') || type.includes('衣'))) return true;
                if (app.state.currentProtectiveSlot === 'helmet' && type.includes('头')) return true;
                if (app.state.currentProtectiveSlot === 'shield' && type.includes('盾')) return true;
                return false;
            });
            filteredPresets.forEach(gear => {
                const option = document.createElement('option');
                option.value = gear.name;
                option.textContent = gear.name;
                protectivePresetSelect.appendChild(option);
            });

            setProtectiveGearFormValues(protectiveGearForm, existingGear);
            if (app.state.currentProtectiveSlot === 'shield') {
                if (existingGear.parryBonus !== undefined) {
                    protectiveGearForm.dataset.parryBonus = existingGear.parryBonus;
                } else {
                    delete protectiveGearForm.dataset.parryBonus;
                }
            } else {
                delete protectiveGearForm.dataset.parryBonus;
            }
            const bound = getBoundRewards(`protective:${slot}`);
            renderModalBoundRewardsNotice('modal_protective_bound_rewards', bound);
            protectiveGearModal.classList.remove('hidden');
        });

        protectiveGearForm.addEventListener('submit', (e) => {
            e.preventDefault();
            if (!app.state.currentProtectiveSlot) return;
            const slot = app.state.currentProtectiveSlot;
            const gearData = {
                name: document.getElementById('modal_protective_name').value,
                value: document.getElementById('modal_protective_value').value,
                load: document.getElementById('modal_protective_load').value,
                notes: document.getElementById('modal_protective_notes').value
            };
            if (slot === 'shield') {
                const finalBonus = parseParryBonusFromValue(gearData.value);
                if (finalBonus) {
                    gearData.baseParryBonus = finalBonus;
                }
            }
            setProtectiveGearSlotData(slot, gearData);
            protectiveGearModal.classList.add('hidden');
            app.state.currentProtectiveSlot = null;
            if (app.rewards && app.rewards.refreshRewardTargetSelectors) {
                app.rewards.refreshRewardTargetSelectors({ recalculate: false });
            }
            recalculateGearEffects();
            if (app.core && app.core.updateAttributes) app.core.updateAttributes();
            if (app.storage && app.storage.saveToLocalStorage) {
                app.storage.saveToLocalStorage();
            }
        });
        clearProtectiveGearBtn.addEventListener('click', () => {
            if (!app.state.currentProtectiveSlot) return;
            const slot = app.state.currentProtectiveSlot;
            clearProtectiveGearSlotData(slot);
            protectiveGearModal.classList.add('hidden');
            app.state.currentProtectiveSlot = null;
            if (app.rewards && app.rewards.refreshRewardTargetSelectors) {
                app.rewards.refreshRewardTargetSelectors({ recalculate: false });
            }
            recalculateGearEffects();
            if (app.core && app.core.updateAttributes) app.core.updateAttributes();
            if (app.storage && app.storage.saveToLocalStorage) {
                app.storage.saveToLocalStorage();
            }
        });
        cancelProtectiveGearBtn.addEventListener('click', () => {
            app.state.currentProtectiveSlot = null;
            protectiveGearModal.classList.add('hidden');
        });
        protectiveGearModal.addEventListener('click', (e) => {
            if (e.target === protectiveGearModal) {
                app.state.currentProtectiveSlot = null;
                protectiveGearModal.classList.add('hidden');
            }
        });
        protectivePresetSelect.addEventListener('change', function() {
            const selectedName = this.value;
            const selectedGear = protectiveGearPresets.find(gear => gear.name === selectedName);
            if (selectedGear) {
                document.getElementById('modal_protective_name').value = selectedGear.name;
                document.getElementById('modal_protective_value').value = selectedGear.value;
                document.getElementById('modal_protective_load').value = selectedGear.load;
                document.getElementById('modal_protective_notes').value = selectedGear.type;
                if (selectedGear.parryBonus != null) {
                    protectiveGearForm.dataset.parryBonus = selectedGear.parryBonus;
                } else {
                    delete protectiveGearForm.dataset.parryBonus;
                }
            } else {
                protectiveGearForm.reset();
                delete protectiveGearForm.dataset.parryBonus;
            }
        });
    }

    app.gear = {
        updateTotalLoad,
        updateTotalProtection,
        computeTotalProtectionSummary,
        recalculateGearEffects,
        getBindableGearList,
        getCombatGearBaseValues,
        getProtectiveGearBaseValues,
        setProtectiveGearSlotData,
        clearProtectiveGearSlotData,
        getShieldParryBonus,
        addCombatGearRow,
        populateCombatGearPresets,
        init
    };
})();
