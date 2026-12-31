(function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};
    const LEGACY_TRAIT_ALIASES = {
        '内敛': '隐秘'
    };
    const LEGACY_VIRTUE_ALIASES = {
        '箭无虚发': '烈矢',
        '矮人的战斧啊！': '“矮人的战斧啊！”',
        '破碎咒语': '未全古咒',
        '不屈灵魂': '不屈精魄',
        '旧时之忆': '旧日之忆',
        '销声匿迹': '天生善匿',
        '精确瞄准': '百发百中',
        '王者威势': '王者威严',
        '意志之力': '勇毅魂芒'
    };

    function normalizeLegacyTrait(name) {
        return LEGACY_TRAIT_ALIASES[name] || name;
    }

    function normalizeLegacyVirtue(name) {
        return LEGACY_VIRTUE_ALIASES[name] || name;
    }

    const KNOWN_SPECIAL_KEYS = new Set([
        'gameMode',
        'rewards',
        'rewardTargets',
        'virtues',
        'prowessAttribute',
        'customRewards',
        'customRewardsLibrary',
        'customRewardSelections',
        'combatGear',
        'protectiveGear',
        'portraitSrc',
        'creationGuideDone',
        'beorningSpellMarks',
        'brokenSpellMarks'
    ]);

    function isPlainObject(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }

    function isPrimitiveScalar(value) {
        return value === null
            || value === undefined
            || typeof value === 'string'
            || typeof value === 'number'
            || typeof value === 'boolean';
    }

    function isStringOrNumberOrEmpty(value) {
        return value === null
            || value === undefined
            || typeof value === 'string'
            || (typeof value === 'number' && Number.isFinite(value));
    }

    function isNumericLike(value) {
        if (typeof value === 'number') return Number.isFinite(value);
        if (typeof value === 'string' && value.trim() !== '') {
            return Number.isFinite(Number(value.trim()));
        }
        return false;
    }

    function isQuotaError(err) {
        if (!err) return false;
        return err.name === 'QuotaExceededError'
            || err.name === 'NS_ERROR_DOM_QUOTA_REACHED'
            || err.code === 22
            || err.code === 1014;
    }

    function collectKnownSheetKeys() {
        const scalarKeys = new Set();
        const skillKeys = new Set();
        document.querySelectorAll('input, textarea, select').forEach(element => {
            if (element.type === 'file') return;
            if (element.closest('.gear-table') || element.closest('.modal-content') || element.closest('#rewards_container') || element.closest('.skill-ranks')) {
                return;
            }
            const key = element.id || element.name;
            if (key) scalarKeys.add(key);
        });
        document.querySelectorAll('.skill-ranks').forEach(container => {
            if (container.id) skillKeys.add(container.id);
        });
        return { scalarKeys, skillKeys };
    }

    function validateCharacterData(charData) {
        if (!isPlainObject(charData)) {
            return { valid: false, reason: '顶层数据必须是 JSON 对象，不能是数组或基础类型。' };
        }
        const keys = Object.keys(charData);
        if (keys.length === 0) {
            return { valid: false, reason: '文件为空对象，不包含角色数据。' };
        }

        const { scalarKeys, skillKeys } = collectKnownSheetKeys();
        const hasRecognizedKey = keys.some(
            key => scalarKeys.has(key) || skillKeys.has(key) || KNOWN_SPECIAL_KEYS.has(key)
        );
        if (!hasRecognizedKey) {
            return { valid: false, reason: '文件中未找到可识别的角色卡字段。' };
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'gameMode') && charData.gameMode != null && charData.gameMode !== '') {
            const modeStr = String(charData.gameMode);
            if (modeStr !== '20' && modeStr !== '18') {
                return { valid: false, reason: '游戏模式字段（gameMode）无效。' };
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'portraitSrc') && charData.portraitSrc != null) {
            if (typeof charData.portraitSrc !== 'string') {
                return { valid: false, reason: '头像字段（portraitSrc）必须是字符串。' };
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'creationGuideDone') && charData.creationGuideDone != null) {
            if (typeof charData.creationGuideDone !== 'boolean') {
                return { valid: false, reason: '开卡指引状态字段（creationGuideDone）必须是布尔值。' };
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'rewards') && charData.rewards != null) {
            if (!Array.isArray(charData.rewards) || charData.rewards.some(item => item != null && typeof item !== 'string')) {
                return { valid: false, reason: '勋绩列表（rewards）格式不正确。' };
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'rewardTargets') && charData.rewardTargets != null) {
            if (!Array.isArray(charData.rewardTargets) || charData.rewardTargets.some(item => item != null && typeof item !== 'string')) {
                return { valid: false, reason: '勋绩绑定装备（rewardTargets）格式不正确。' };
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'prowessAttribute') && charData.prowessAttribute != null && charData.prowessAttribute !== '') {
            if (typeof charData.prowessAttribute !== 'string' || !['body', 'heart', 'wits'].includes(charData.prowessAttribute)) {
                return { valid: false, reason: '巧技目标属性（prowessAttribute）格式不正确。' };
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'virtues') && charData.virtues != null) {
            if (!Array.isArray(charData.virtues) || charData.virtues.some(item => item != null && typeof item !== 'string')) {
                return { valid: false, reason: '美德列表（virtues）格式不正确。' };
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'beorningSpellMarks') && charData.beorningSpellMarks != null) {
            if (!Array.isArray(charData.beorningSpellMarks) || charData.beorningSpellMarks.some(item => typeof item !== 'string')) {
                return { valid: false, reason: '贝奥恩的魔咒印记（beorningSpellMarks）格式不正确。' };
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'brokenSpellMarks') && charData.brokenSpellMarks != null) {
            if (!Array.isArray(charData.brokenSpellMarks) || charData.brokenSpellMarks.some(item => typeof item !== 'string')) {
                return { valid: false, reason: '未全古咒印记（brokenSpellMarks）格式不正确。' };
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'customRewards') && charData.customRewards != null) {
            if (!Array.isArray(charData.customRewards)) {
                return { valid: false, reason: '自定义勋绩（customRewards）必须是数组。' };
            }
            for (const item of charData.customRewards) {
                if (item == null) continue;
                if (!isPlainObject(item)) {
                    return { valid: false, reason: '自定义勋绩项（customRewards）格式不正确。' };
                }
                if ((item.name != null && typeof item.name !== 'string') || (item.description != null && typeof item.description !== 'string')) {
                    return { valid: false, reason: '自定义勋绩的名称与效果必须为文本。' };
                }
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'customRewardsLibrary') && charData.customRewardsLibrary != null) {
            if (!Array.isArray(charData.customRewardsLibrary)) {
                return { valid: false, reason: '自定义勋绩库（customRewardsLibrary）必须是数组。' };
            }
            for (const item of charData.customRewardsLibrary) {
                if (!isPlainObject(item)) {
                    return { valid: false, reason: '自定义勋绩库条目格式不正确。' };
                }
                if (!isNumericLike(item.id)) {
                    return { valid: false, reason: '自定义勋绩库条目缺少有效编号（id）。' };
                }
                if ((item.name != null && typeof item.name !== 'string') || (item.description != null && typeof item.description !== 'string')) {
                    return { valid: false, reason: '自定义勋绩库条目的名称与效果必须为文本。' };
                }
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'customRewardSelections') && charData.customRewardSelections != null) {
            if (!Array.isArray(charData.customRewardSelections)) {
                return { valid: false, reason: '自定义勋绩选择记录（customRewardSelections）必须是数组。' };
            }
            for (const item of charData.customRewardSelections) {
                if (item != null && !isNumericLike(item)) {
                    return { valid: false, reason: '自定义勋绩选择记录包含无效编号。' };
                }
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'combatGear') && charData.combatGear != null) {
            if (!Array.isArray(charData.combatGear)) {
                return { valid: false, reason: '作战装备（combatGear）必须是数组。' };
            }
            for (const row of charData.combatGear) {
                if (!isPlainObject(row)) {
                    return { valid: false, reason: '作战装备条目必须是对象。' };
                }
                const fields = ['id', 'name', 'damage', 'injury', 'load', 'notes', 'baseDamage', 'baseInjury', 'baseLoad', 'baseNotes'];
                for (const field of fields) {
                    if (Object.prototype.hasOwnProperty.call(row, field) && !isStringOrNumberOrEmpty(row[field])) {
                        return { valid: false, reason: `作战装备字段（${field}）格式不正确。` };
                    }
                }
            }
        }

        if (Object.prototype.hasOwnProperty.call(charData, 'protectiveGear') && charData.protectiveGear != null) {
            if (!isPlainObject(charData.protectiveGear)) {
                return { valid: false, reason: '防护装备（protectiveGear）必须是对象。' };
            }
            for (const slot of Object.keys(charData.protectiveGear)) {
                const slotData = charData.protectiveGear[slot];
                if (slotData == null) continue;
                if (!isPlainObject(slotData)) {
                    return { valid: false, reason: `防护装备槽位（${slot}）格式不正确。` };
                }
                const fields = ['name', 'value', 'load', 'notes', 'baseValue', 'baseLoad'];
                for (const field of fields) {
                    if (Object.prototype.hasOwnProperty.call(slotData, field) && !isStringOrNumberOrEmpty(slotData[field])) {
                        return { valid: false, reason: `防护装备字段（${slot}.${field}）格式不正确。` };
                    }
                }
                if (Object.prototype.hasOwnProperty.call(slotData, 'parryBonus') && slotData.parryBonus != null && !isNumericLike(slotData.parryBonus)) {
                    return { valid: false, reason: `防护装备招架加值（${slot}.parryBonus）格式不正确。` };
                }
                if (Object.prototype.hasOwnProperty.call(slotData, 'baseParryBonus') && slotData.baseParryBonus != null && !isNumericLike(slotData.baseParryBonus)) {
                    return { valid: false, reason: `防护装备基础招架加值（${slot}.baseParryBonus）格式不正确。` };
                }
            }
        }

        for (const key of keys) {
            if (skillKeys.has(key)) {
                const value = charData[key];
                if (value == null || value === '') continue;
                if (Array.isArray(value)) {
                    if (value.some(v => !isStringOrNumberOrEmpty(v))) {
                        return { valid: false, reason: `技艺等级字段（${key}）格式不正确。` };
                    }
                } else if (!isStringOrNumberOrEmpty(value)) {
                    return { valid: false, reason: `技艺等级字段（${key}）格式不正确。` };
                }
            } else if (scalarKeys.has(key)) {
                if (!isPrimitiveScalar(charData[key])) {
                    return { valid: false, reason: `字段（${key}）格式不正确。` };
                }
            }
        }

        return { valid: true };
    }

    function cancelPendingAutoSave() {
        if (app.state && app.state.autoSaveTimer) {
            clearTimeout(app.state.autoSaveTimer);
            app.state.autoSaveTimer = null;
        }
    }

    function hideStorageNotice(options = {}) {
        const { preserveInfo = false } = options;
        const banner = document.getElementById('storage_status_banner');
        if (!banner) return;
        if (preserveInfo && banner.dataset.kind === 'info') return;
        banner.classList.add('hidden');
        banner.dataset.kind = '';
    }

    function showStorageNotice(kind, message) {
        const banner = document.getElementById('storage_status_banner');
        if (!banner) return;
        const textEl = banner.querySelector('.storage-notice-text');
        const overwriteBtn = banner.querySelector('[data-action="overwrite"]');
        const reloadBtn = banner.querySelector('[data-action="reload"]');
        const exportBtn = banner.querySelector('[data-action="export"]');
        if (textEl) textEl.textContent = message;
        const isConflict = kind === 'conflict';
        const isInfo = kind === 'info';
        if (overwriteBtn) overwriteBtn.hidden = !isConflict;
        if (reloadBtn) reloadBtn.hidden = !isConflict;
        if (exportBtn) exportBtn.hidden = isInfo;
        banner.dataset.kind = kind;
        banner.classList.remove('hidden');
    }

    function markDirty() {
        if (app.state.isRestoring) return;
        app.state.isDirty = true;
    }

    function scheduleAutoSave(delay = 200) {
        if (app.state.isRestoring) return;
        markDirty();
        cancelPendingAutoSave();
        app.state.autoSaveTimer = setTimeout(() => {
            app.state.autoSaveTimer = null;
            saveToLocalStorage({ onlyIfDirty: true });
        }, delay);
    }

    function readAutosaveRecord() {
        const raw = localStorage.getItem(app.state.autoSaveKey);
        if (!raw) {
            return { exists: false, data: null, version: 0, updatedAt: 0, tabId: null };
        }
        const parsed = JSON.parse(raw);
        if (isPlainObject(parsed) && isPlainObject(parsed.__torAutosaveMeta) && isPlainObject(parsed.data)) {
            return {
                exists: true,
                data: parsed.data,
                version: Number(parsed.__torAutosaveMeta.version) || 0,
                updatedAt: Number(parsed.__torAutosaveMeta.updatedAt) || 0,
                tabId: typeof parsed.__torAutosaveMeta.tabId === 'string' ? parsed.__torAutosaveMeta.tabId : null
            };
        }
        return {
            exists: true,
            data: parsed,
            version: 0,
            updatedAt: 0,
            tabId: null
        };
    }

    function hasExternalStorageUpdate(record) {
        if (!record || !record.exists) return false;
        if (record.tabId && record.tabId === app.state.tabId) return false;
        if (record.version > (app.state.storageVersion || 0)) return true;
        if (record.updatedAt > (app.state.storageUpdatedAt || 0) && record.tabId) return true;
        return false;
    }

    function collectTableData(tableBodyId) {
        const rows = document.querySelectorAll(`#${tableBodyId} tr`);
        return Array.from(rows).map(row => {
            const rowData = {};
            row.querySelectorAll('input, select').forEach(input => {
                if (input.dataset.key) {
                    rowData[input.dataset.key] = input.value;
                }
            });
            return rowData;
        });
    }

    function buildCharacterData() {
        const charData = {};
        document.querySelectorAll('input, textarea, select').forEach(element => {
            if (element.type === 'file') return;
            if (element.closest('.gear-table') || element.closest('.modal-content') || element.closest('#rewards_container') || element.closest('.skill-ranks')) {
                return;
            }
            const key = element.id || element.name;
            if (key) {
                if (element.type === 'radio') {
                    if (element.checked) charData[key] = element.value;
                } else if (element.type === 'checkbox') {
                    charData[key] = element.checked;
                } else {
                    charData[key] = element.value;
                }
            }
        });

        const gameModeChecked = document.querySelector('input[name="game_mode"]:checked');
        if (gameModeChecked) charData.gameMode = gameModeChecked.value;
        if (app.core && app.core.getEffectiveAttributes) {
            const effectiveAttrs = app.core.getEffectiveAttributes();
            if (String(charData.body_val ?? '').trim() === '') charData.body_val = String(effectiveAttrs.body);
            if (String(charData.heart_val ?? '').trim() === '') charData.heart_val = String(effectiveAttrs.heart);
            if (String(charData.wits_val ?? '').trim() === '') charData.wits_val = String(effectiveAttrs.wits);
        }
        if (app.rewards) {
            if (app.rewards.getEffectiveValour) {
                charData.valour = String(app.rewards.getEffectiveValour());
            }
            if (app.rewards.getEffectiveWisdom) {
                charData.wisdom = String(app.rewards.getEffectiveWisdom());
            }
        }
        charData.rewards = Array.from(app.elements.rewardsContainer.querySelectorAll('.reward-select')).map(s => s.value);
        if (app.rewards) {
            if (app.rewards.getCustomRewards) {
                charData.customRewards = app.rewards.getCustomRewards();
            }
            if (app.rewards.getCustomRewardLibraryData) {
                charData.customRewardsLibrary = app.rewards.getCustomRewardLibraryData();
            }
            if (app.rewards.getCustomRewardSelections) {
                charData.customRewardSelections = app.rewards.getCustomRewardSelections();
            }
            if (app.rewards.getRewardTargets) {
                const targets = app.rewards.getRewardTargets();
                if (targets.some(Boolean)) {
                    charData.rewardTargets = targets;
                }
            }
        }
        charData.virtues = Array.from(document.querySelectorAll('.virtue-select')).map(s => s.value);
        if (app.rewards && app.rewards.getProwessAttribute) {
            const prowessAttr = app.rewards.getProwessAttribute();
            if (prowessAttr) {
                charData.prowessAttribute = prowessAttr;
            }
        }
        if (app.rewards && app.rewards.getBeorningSpellMarks) {
            const spellMarks = app.rewards.getBeorningSpellMarks();
            if (spellMarks.length > 0) {
                charData.beorningSpellMarks = spellMarks;
            }
        }
        if (app.rewards && app.rewards.getBrokenSpellMarks) {
            const brokenMarks = app.rewards.getBrokenSpellMarks();
            if (brokenMarks.length > 0) {
                charData.brokenSpellMarks = brokenMarks;
            }
        }

        document.querySelectorAll('.skill-ranks').forEach(container => {
            const rankCount = container.querySelectorAll('input:checked').length;
            charData[container.id] = rankCount;
        });

        charData.combatGear = Array.from(document.querySelectorAll('#combat_gear_body tr')).map(row => {
            const rowData = {};
            if (row.dataset.gearId) rowData.id = row.dataset.gearId;
            row.querySelectorAll('input, select').forEach(input => {
                if (input.dataset.key) {
                    rowData[input.dataset.key] = input.value;
                }
            });
            if (row.dataset.baseDamage !== undefined) rowData.baseDamage = row.dataset.baseDamage;
            if (row.dataset.baseInjury !== undefined) rowData.baseInjury = row.dataset.baseInjury;
            if (row.dataset.baseLoad !== undefined) rowData.baseLoad = row.dataset.baseLoad;
            if (row.dataset.baseNotes !== undefined) rowData.baseNotes = row.dataset.baseNotes;
            return rowData;
        });
        charData.protectiveGear = {};
        document.querySelectorAll('#protective_gear_body tr').forEach(row => {
            const slot = row.id.replace('_slot', '');
            if (slot) {
                const notesInput = row.querySelector('input[data-key="notes"]');
                const gearData = {
                    name: row.querySelector('input[data-key="name"]').value,
                    value: row.querySelector('input[data-key="value"]').value,
                    load: row.querySelector('input[data-key="load"]').value,
                    notes: row.dataset.notes || (notesInput ? notesInput.value : ''),
                };
                if (row.dataset.baseValue !== undefined) gearData.baseValue = row.dataset.baseValue;
                if (row.dataset.baseLoad !== undefined) gearData.baseLoad = row.dataset.baseLoad;
                const parryBonus = parseInt(row.dataset.parryBonus, 10);
                if (!Number.isNaN(parryBonus)) {
                    gearData.parryBonus = parryBonus;
                }
                const baseParryBonus = parseInt(row.dataset.baseParryBonus, 10);
                if (!Number.isNaN(baseParryBonus)) {
                    gearData.baseParryBonus = baseParryBonus;
                }
                charData.protectiveGear[slot] = gearData;
            }
        });

        charData.portraitSrc = app.elements.portraitPreview.src;
        charData.creationGuideDone = Boolean(app.state.creationGuideDone);
        return charData;
    }

    function resetSheetBeforeApply() {
        const modeNormal = document.getElementById('mode_normal');
        if (modeNormal) modeNormal.checked = true;
        app.state.baseTN = 20;

        const defaultZeroIds = new Set([
            'body_val',
            'heart_val',
            'wits_val',
            'fatigue_val',
            'shadow_scar_val',
            'valour',
            'wisdom',
            'adventure_points',
            'skill_points',
            'fellowship_points',
            'shadow_val'
        ]);

        document.querySelectorAll('.character-sheet input, .character-sheet textarea, .character-sheet select').forEach(el => {
            if (el.closest('.modal-content') || el.closest('#rewards_container') || el.closest('.gear-table')) return;
            if (el.type === 'file' || ['button', 'submit', 'reset'].includes(el.type)) return;
            if (el.type === 'checkbox' || el.type === 'radio') {
                if (el.name !== 'game_mode') el.checked = false;
            } else if (el.tagName === 'SELECT') {
                el.selectedIndex = 0;
            } else {
                el.value = defaultZeroIds.has(el.id) ? '0' : '';
            }
        });

        if (app.elements.rewardsContainer) {
            app.elements.rewardsContainer.innerHTML = '';
        }
        const virtuesContainer = document.getElementById('virtues_container');
        if (virtuesContainer) {
            virtuesContainer.innerHTML = '';
        }
        app.state.customRewards = [];
        app.state.customRewardNextId = 1;
        app.state.creationGuideDone = false;
        app.state.prowessAttribute = '';
        app.state.nextCombatGearId = 1;
        app.state.beorningSpellMarks = [];
        app.state.brokenSpellMarks = [];
        if (app.rewards && app.rewards.syncBeorningSpellUI) {
            app.rewards.syncBeorningSpellUI();
        }
        if (app.rewards && app.rewards.syncBrokenSpellsUI) {
            app.rewards.syncBrokenSpellsUI();
        }
        if (app.rewards && app.rewards.syncProwessUI) {
            app.rewards.syncProwessUI();
        }

        const enemyLoreSelect = document.getElementById('champion_enemy_lore');
        if (enemyLoreSelect) {
            enemyLoreSelect.value = '';
            enemyLoreSelect.hidden = true;
        }
        if (app.core && app.core.resetStatusConditionState) {
            app.core.resetStatusConditionState();
        }

        const combatBody = document.getElementById('combat_gear_body');
        if (combatBody) combatBody.innerHTML = '';

        ['armor', 'helmet', 'shield'].forEach((slot) => {
            if (app.gear && app.gear.clearProtectiveGearSlotData) {
                app.gear.clearProtectiveGearSlotData(slot);
            }
        });

        const defaultPortraitSrc = app.elements.portraitPreview ? app.elements.portraitPreview.dataset.defaultSrc : '';
        if (defaultPortraitSrc && app.elements.portraitPreview) {
            app.elements.portraitPreview.src = defaultPortraitSrc;
        }
        if (app.elements.portraitUploadInput) {
            app.elements.portraitUploadInput.value = '';
        }
    }

    function applyCharacterData(charData, isSilent = false, options = {}) {
        const { skipRollback = false } = options;
        const validation = validateCharacterData(charData);
        if (!validation.valid) {
            if (!isSilent) {
                alert(`读取失败：角色数据结构不正确（${validation.reason}）`);
            }
            return false;
        }

        cancelPendingAutoSave();
        const rollbackSnapshot = skipRollback ? null : buildCharacterData();
        const wasDirty = Boolean(app.state.isDirty);

        app.state.isRestoring = true;
        let pendingVirtueNoticeText = null;
        try {
            resetSheetBeforeApply();

            if (charData.gameMode != null && charData.gameMode !== '') {
                const modeRadio = document.querySelector(`input[name="game_mode"][value="${String(charData.gameMode)}"]`);
                if (modeRadio) modeRadio.checked = true;
            }
            const selectedMode = document.querySelector('input[name="game_mode"]:checked');
            app.state.baseTN = selectedMode ? parseInt(selectedMode.value, 10) : 20;

            const zeroDefaults = new Set([
                'adventure_points',
                'skill_points',
                'fellowship_points',
                'shadow_val'
            ]);

            document.querySelectorAll('input, textarea, select').forEach(element => {
                if (element.type === 'file') return;
                if (element.closest('.gear-table') || element.closest('.modal-content') || element.closest('#rewards_container') || element.closest('.skill-ranks')) {
                    return;
                }
                const key = element.id || element.name;
                if (Object.prototype.hasOwnProperty.call(charData, key)) {
                    if (element.type === 'radio') return;
                    if (element.id === 'trait1_select' || element.id === 'trait2_select') return;
                    if (element.type === 'checkbox') {
                        element.checked = Boolean(charData[key]);
                    } else {
                        const rawValue = charData[key];
                        element.value = (zeroDefaults.has(element.id) && (rawValue === '' || rawValue == null)) ? '0' : (rawValue ?? '');
                    }
                }
            });

            const normalizedValour = app.rewards && app.rewards.clampFeatureCount
                ? app.rewards.clampFeatureCount(charData.valour)
                : (parseInt(charData.valour, 10) || 0);
            const normalizedWisdom = app.rewards && app.rewards.clampFeatureCount
                ? app.rewards.clampFeatureCount(charData.wisdom)
                : (parseInt(charData.wisdom, 10) || 0);
            if (app.elements.valourInput) app.elements.valourInput.value = String(normalizedValour);
            if (app.elements.wisdomInput) app.elements.wisdomInput.value = String(normalizedWisdom);
            if (app.rewards && app.rewards.syncFeatureCounts) {
                app.rewards.syncFeatureCounts();
            }

            if (charData.heroic_culture) {
                app.elements.heroicCultureSelect.value = charData.heroic_culture;
            }
            const livingStandardSelect = document.getElementById('char_living_standard');
            const savedLivingStandard = typeof charData.char_living_standard === 'string'
                ? charData.char_living_standard.trim()
                : '';
            const hasValidSavedLivingStandard = Boolean(
                livingStandardSelect
                && savedLivingStandard
                && Array.from(livingStandardSelect.options).some(opt => opt.value === savedLivingStandard)
            );
            app.core.applyCultureSelection(app.elements.heroicCultureSelect.value, {
                clearTraits: false,
                clearCurrent: false,
                applyLivingStandard: !hasValidSavedLivingStandard
            });
            if (hasValidSavedLivingStandard && livingStandardSelect) {
                livingStandardSelect.value = savedLivingStandard;
            }

            if (charData.trait1_select) {
                app.elements.trait1Select.value = normalizeLegacyTrait(charData.trait1_select);
            }
            if (charData.trait2_select) {
                app.elements.trait2Select.value = normalizeLegacyTrait(charData.trait2_select);
            }
            app.core.updateTraitDescriptionsAndDuplicates();

            if (app.rewards.applyCustomRewardLibraryData) {
                app.rewards.applyCustomRewardLibraryData(Array.isArray(charData.customRewardsLibrary) ? charData.customRewardsLibrary : []);
            }
            app.rewards.generateRewardSelectors(normalizedValour);
            if (app.rewards.applyCustomRewardSelections) {
                app.rewards.applyCustomRewardSelections(charData.customRewardSelections);
            }
            if (app.rewards.applyCustomRewards) {
                app.rewards.applyCustomRewards(charData.customRewards);
            }
            const savedRewards = Array.isArray(charData.rewards) ? charData.rewards : [];
            const rewardSelects = app.elements.rewardsContainer.querySelectorAll('.reward-select');
            rewardSelects.forEach((select, index) => {
                if (savedRewards[index]) {
                    select.value = savedRewards[index];
                    select.dispatchEvent(new Event('change', { bubbles: true }));
                }
            });
            app.rewards.updateRewardOptions();

            const savedVirtues = Array.isArray(charData.virtues)
                ? charData.virtues.map(v => (v ? normalizeLegacyVirtue(v) : ''))
                : [];
            const virtueSelects = document.querySelectorAll('.virtue-select');
            const resolvedVirtues = app.rewards.normalizeSavedVirtuesForSlots
                ? app.rewards.normalizeSavedVirtuesForSlots(savedVirtues, virtueSelects.length)
                : savedVirtues;
            const virtueAdjustment = app.rewards.describeVirtueSlotNormalization
                ? app.rewards.describeVirtueSlotNormalization(savedVirtues, resolvedVirtues, virtueSelects.length)
                : null;
            virtueSelects.forEach((select, index) => {
                const candidate = resolvedVirtues[index];
                if (
                    candidate
                    && (!app.rewards.isVirtueAllowedInSelect || app.rewards.isVirtueAllowedInSelect(select, candidate))
                    && (!app.rewards.hasSelectableVirtueOption || app.rewards.hasSelectableVirtueOption(select, candidate))
                ) {
                    select.value = candidate;
                    select.dispatchEvent(new Event('change', { bubbles: true }));
                }
            });
            app.rewards.updateVirtueOptions();
            if (virtueAdjustment) {
                pendingVirtueNoticeText = virtueAdjustment.type === 'moved'
                    ? `规则提示：智慧 1 级栏位仅限通用美德，已自动将原第 1 栏的文化美德「${virtueAdjustment.virtue}」调整至第 ${virtueAdjustment.targetSlot} 栏。`
                    : `规则提示：智慧 1 级栏位仅限通用美德，旧存档第 1 栏的文化美德「${virtueAdjustment.virtue}」无法保留，已自动清空（将智慧升至 2 级后可重新选择）。`;
            }
            if (app.rewards && app.rewards.setBeorningSpellMarks) {
                app.rewards.setBeorningSpellMarks(
                    Array.isArray(charData.beorningSpellMarks) ? charData.beorningSpellMarks : []
                );
            }
            if (app.rewards && app.rewards.setProwessAttribute) {
                app.rewards.setProwessAttribute(
                    typeof charData.prowessAttribute === 'string' ? charData.prowessAttribute : ''
                );
            }

            document.querySelectorAll('.skill-ranks').forEach(container => {
                const rawRank = charData[container.id];
                let rankValue = 0;
                if (Array.isArray(rawRank)) {
                    const numericRanks = rawRank.map(value => parseInt(value, 10)).filter(value => !Number.isNaN(value));
                    rankValue = numericRanks.length ? Math.max(...numericRanks) : 0;
                } else if (rawRank != null && rawRank !== '') {
                    const parsedRank = parseInt(rawRank, 10);
                    rankValue = Number.isNaN(parsedRank) ? 0 : parsedRank;
                }
                app.core.setSkillRanks(container.id, rankValue);
            });
            if (app.rewards && app.rewards.setBrokenSpellMarks) {
                app.rewards.setBrokenSpellMarks(
                    Array.isArray(charData.brokenSpellMarks) ? charData.brokenSpellMarks : []
                );
            }

            if (app.creation && app.creation.syncGuideStateFromLoadedData) {
                app.creation.syncGuideStateFromLoadedData(charData);
            }

            (Array.isArray(charData.combatGear) ? charData.combatGear : []).forEach(rowData => app.gear.addCombatGearRow(rowData));

            if (isPlainObject(charData.protectiveGear)) {
                for (const slot in charData.protectiveGear) {
                    const gearData = charData.protectiveGear[slot];
                    if (isPlainObject(gearData) && app.gear && app.gear.setProtectiveGearSlotData) {
                        app.gear.setProtectiveGearSlotData(slot, gearData);
                    }
                }
            }

            if (app.rewards && app.rewards.applyRewardTargets) {
                app.rewards.applyRewardTargets(Array.isArray(charData.rewardTargets) ? charData.rewardTargets : []);
            }
            if (app.rewards && app.rewards.refreshRewardTargetSelectors) {
                app.rewards.refreshRewardTargetSelectors({ recalculate: false });
            }
            if (app.gear && app.gear.recalculateGearEffects) {
                app.gear.recalculateGearEffects();
            }

            if (charData.portraitSrc && app.elements.portraitPreview) {
                app.elements.portraitPreview.src = charData.portraitSrc;
            }
            if (app.portrait && app.portrait.updatePortraitPlaceholder) {
                app.portrait.updatePortraitPlaceholder();
            }

            if (app.core && app.core.syncCallingFeatureAndEnemyLore) {
                app.core.syncCallingFeatureAndEnemyLore({ updateShadowPath: false });
            } else {
                app.elements.callingSelect.dispatchEvent(new Event('change'));
            }
            if (app.core && app.core.syncValidAttributes) {
                app.core.syncValidAttributes();
            }
            app.core.updateAttributes();
            app.gear.updateTotalLoad();
            if (app.core && app.core.syncStatusConditions) {
                app.core.syncStatusConditions({ isRestore: true });
            }
        } catch (err) {
            app.state.isRestoring = false;
            cancelPendingAutoSave();
            if (rollbackSnapshot) {
                applyCharacterData(rollbackSnapshot, true, { skipRollback: true });
                app.state.isDirty = wasDirty;
            }
            if (!isSilent) {
                alert('读取失败：角色数据应用时发生异常，已保留原角色数据。');
            }
            return false;
        } finally {
            app.state.isRestoring = false;
            cancelPendingAutoSave();
        }

        if (app.core && app.core.updateCreationChoiceHints) {
            app.core.updateCreationChoiceHints();
        }
        if (!isSilent) {
            app.state.isDirty = true;
            const saveResult = saveToLocalStorage({ force: true });
            if (saveResult && !saveResult.ok && !saveResult.skipped) {
                alert('角色信息已读取，但浏览器自动暂存失败，请及时使用「导出角色信息」保存备份。');
            } else {
                if (pendingVirtueNoticeText) {
                    showStorageNotice('info', pendingVirtueNoticeText);
                }
                alert('角色信息已读取。');
            }
        } else {
            app.state.isDirty = false;
            if (pendingVirtueNoticeText) {
                showStorageNotice('info', pendingVirtueNoticeText);
            }
        }
        return true;
    }

    function getSafeExportBaseName(charName, heroicCulture, calling, valour, wisdom) {
        const rawName = (charName || '角色').toString().trim();
        const rawCulture = (heroicCulture || '未知文化').toString().trim();
        const rawCalling = (calling || '未知呼召').toString().trim();
        const rawValour = (valour ?? '').toString().trim() || '0';
        const rawWisdom = (wisdom ?? '').toString().trim() || '0';
        const combined = `${rawName}-${rawCulture}-${rawCalling}-英勇${rawValour}-智慧${rawWisdom}`;
        return combined.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim()
            || '角色-未知文化-未知呼召-英勇0-智慧0';
    }

    function downloadJsonFile(payload, fileName) {
        const json = JSON.stringify(payload, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    }

    function exportCharacterData(charData) {
        const safeName = getSafeExportBaseName(
            charData.char_name,
            charData.heroic_culture,
            charData.calling,
            charData.valour,
            charData.wisdom
        );
        downloadJsonFile(charData, `${safeName}.json`);
    }

    function exportCharacter() {
        exportCharacterData(buildCharacterData());
    }

    function saveToLocalStorage(options = {}) {
        const { onlyIfDirty = false, force = false } = options;
        if (app.state.isRestoring) return { ok: false, skipped: true };
        if (onlyIfDirty && !app.state.isDirty) return { ok: false, skipped: true };

        cancelPendingAutoSave();

        let existing = null;
        try {
            existing = readAutosaveRecord();
        } catch (err) {
            if (err instanceof SyntaxError) {
                existing = { exists: false, data: null, version: 0, updatedAt: 0, tabId: null };
            } else {
                app.state.isDirty = true;
                showStorageNotice('error', '自动暂存失败：当前浏览器环境无法访问本地存储，请及时导出 JSON 备份。');
                return { ok: false, reason: 'unavailable', error: err };
            }
        }

        if (!force && hasExternalStorageUpdate(existing)) {
            app.state.storageConflict = true;
            app.state.isDirty = true;
            showStorageNotice(
                'conflict',
                '检测到其他标签页已更新角色暂存数据，自动暂存已暂停以避免覆盖。您可以加载最新数据、覆盖暂存或导出 JSON 备份。'
            );
            return { ok: false, reason: 'conflict' };
        }

        try {
            const charData = buildCharacterData();
            const existingVersion = existing && existing.exists ? existing.version : 0;
            const nextVersion = Math.max(app.state.storageVersion || 0, existingVersion) + 1;
            const now = Date.now();
            const envelope = {
                __torAutosaveMeta: {
                    version: nextVersion,
                    updatedAt: now,
                    tabId: app.state.tabId
                },
                data: charData
            };
            localStorage.setItem(app.state.autoSaveKey, JSON.stringify(envelope));
            app.state.storageVersion = nextVersion;
            app.state.storageUpdatedAt = now;
            app.state.isDirty = false;
            app.state.storageConflict = false;
            hideStorageNotice({ preserveInfo: true });
            if (app.roster && app.roster.syncActiveCharacter) {
                app.roster.syncActiveCharacter(charData);
            }
            return { ok: true };
        } catch (err) {
            app.state.isDirty = true;
            if (isQuotaError(err)) {
                showStorageNotice(
                    'error',
                    '自动暂存失败：浏览器本地存储空间已满（可能是头像图片较大），当前修改未自动保存，请点击导出 JSON 备份。'
                );
                return { ok: false, reason: 'quota', error: err };
            }
            showStorageNotice(
                'error',
                '自动暂存失败：当前浏览器环境无法写入本地存储（可能处于隐私模式或禁用了本地存储），请点击导出 JSON 备份。'
            );
            return { ok: false, reason: 'error', error: err };
        }
    }

    function flushAutoSave() {
        return saveToLocalStorage({ onlyIfDirty: true });
    }

    function clearAutoSave() {
        cancelPendingAutoSave();
        app.state.isDirty = false;
        app.state.storageConflict = false;
        app.state.storageVersion = 0;
        app.state.storageUpdatedAt = 0;
        hideStorageNotice();
        try {
            localStorage.removeItem(app.state.autoSaveKey);
        } catch (err) {
            showStorageNotice(
                'error',
                '无法清理浏览器本地存储（可能处于隐私模式或禁用了本地存储），重置仅作用于当前页面。'
            );
        }
    }

    function loadFromLocalStorage() {
        cancelPendingAutoSave();
        let record;
        try {
            record = readAutosaveRecord();
        } catch (err) {
            if (!(err instanceof SyntaxError)) {
                showStorageNotice(
                    'error',
                    '当前浏览器环境无法访问本地存储，自动暂存功能不可用，请通过「导出角色信息」保存 JSON 备份。'
                );
            }
            return false;
        }
        if (!record.exists || !record.data) {
            app.state.storageVersion = 0;
            app.state.storageUpdatedAt = 0;
            app.state.isDirty = false;
            app.state.storageConflict = false;
            return false;
        }
        const applied = applyCharacterData(record.data, true);
        if (applied) {
            app.state.storageVersion = record.version;
            app.state.storageUpdatedAt = record.updatedAt;
            app.state.isDirty = false;
            app.state.storageConflict = false;
            hideStorageNotice();
        }
        return applied;
    }

    function handleExternalStorageChange(event) {
        if (!event || event.key !== app.state.autoSaveKey) return;
        if (app.state.isDirty) {
            app.state.storageConflict = true;
            showStorageNotice(
                'conflict',
                '检测到其他标签页已更新角色暂存数据，自动暂存已暂停以避免覆盖。您可以加载最新数据、覆盖暂存或导出 JSON 备份。'
            );
        }
    }

    function importCharacter() {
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
                } catch (err) {
                    alert('读取失败：文件不是有效的 JSON。');
                    input.remove();
                    return;
                }
                try {
                    if (app.roster && app.roster.isRosterBundle && app.roster.isRosterBundle(charData)) {
                        alert('这是「人物档案库」的批量备份文件，请在人物档案库中点击「导入为新人物」导入。');
                        return;
                    }
                    applyCharacterData(charData, false);
                } finally {
                    input.remove();
                }
            };
            reader.onerror = () => {
                alert('读取失败：无法读取所选文件。');
                input.remove();
            };
            reader.readAsText(file);
        }, { once: true });
        input.click();
    }

    app.storage = {
        validateCharacterData,
        buildCharacterData,
        applyCharacterData,
        getSafeExportBaseName,
        downloadJsonFile,
        exportCharacterData,
        exportCharacter,
        markDirty,
        cancelPendingAutoSave,
        scheduleAutoSave,
        saveToLocalStorage,
        flushAutoSave,
        clearAutoSave,
        loadFromLocalStorage,
        handleExternalStorageChange,
        showStorageNotice,
        hideStorageNotice,
        importCharacter
    };
})();
