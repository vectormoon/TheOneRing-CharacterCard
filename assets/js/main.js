document.addEventListener('DOMContentLoaded', function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};

    app.state = {
        currentProtectiveSlot: null,
        currentCombatGearRow: null,
        creationGuideDone: false,
        baseTN: 20,
        isRestoring: false,
        isDirty: false,
        storageVersion: 0,
        storageUpdatedAt: 0,
        storageConflict: false,
        prowessAttribute: '',
        nextCombatGearId: 1,
        beorningSpellMarks: [],
        brokenSpellMarks: [],
        tabId: `tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        autoSaveKey: 'tor_character_autosave',
        autoSaveTimer: null,
        portraitCropState: {
            scale: 1,
            minScale: 1,
            offsetX: 0,
            offsetY: 0,
            dragging: false,
            dragStartX: 0,
            dragStartY: 0,
            startOffsetX: 0,
            startOffsetY: 0
        }
    };

    app.elements = {
        bodyVal: document.getElementById('body_val'),
        bodyTN: document.getElementById('body_tn'),
        heartVal: document.getElementById('heart_val'),
        heartTN: document.getElementById('heart_tn'),
        witsVal: document.getElementById('wits_val'),
        witsTN: document.getElementById('wits_tn'),
        enduranceVal: document.getElementById('endurance_val'),
        hopeVal: document.getElementById('hope_val'),
        parryVal: document.getElementById('parry_val'),
        heroicCultureSelect: document.getElementById('heroic_culture'),
        culturalBlessingInput: document.getElementById('cultural_blessing'),
        culturalBlessingDesc: document.getElementById('cultural_blessing_desc'),
        callingSelect: document.getElementById('calling'),
        trait1Select: document.getElementById('trait1_select'),
        trait1Desc: document.getElementById('trait1_desc'),
        trait2Select: document.getElementById('trait2_select'),
        trait2Desc: document.getElementById('trait2_desc'),
        trait3Feature: document.getElementById('trait3_calling_feature'),
        trait3Desc: document.getElementById('trait3_desc'),
        valourInput: document.getElementById('valour'),
        wisdomInput: document.getElementById('wisdom'),
        rewardsContainer: document.getElementById('rewards_container'),
        combatGearModal: document.getElementById('combatGearModal'),
        combatGearForm: document.getElementById('combatGearForm'),
        clearCombatGearBtn: document.getElementById('clear_combat_gear_btn'),
        cancelCombatGearBtn: document.getElementById('cancel_combat_gear_btn'),
        combatPresetSelect: document.getElementById('modal_combat_preset'),
        protectiveGearModal: document.getElementById('protectiveGearModal'),
        protectiveGearForm: document.getElementById('protectiveGearForm'),
        clearProtectiveGearBtn: document.getElementById('clear_protective_gear_btn'),
        cancelProtectiveGearBtn: document.getElementById('cancel_protective_gear_btn'),
        protectivePresetSelect: document.getElementById('modal_protective_preset'),
        portraitCropModal: document.getElementById('portraitCropModal'),
        portraitCropFrame: document.getElementById('portrait_crop_frame'),
        portraitCropImage: document.getElementById('portrait_crop_image'),
        portraitZoomInput: document.getElementById('portrait_zoom'),
        portraitCropConfirm: document.getElementById('portrait_crop_confirm'),
        portraitCropCancel: document.getElementById('portrait_crop_cancel'),
        portraitUploadInput: document.getElementById('portrait_upload'),
        portraitPreview: document.getElementById('portrait_preview'),
        portraitFrame: document.getElementById('portrait_frame'),
        portraitRemove: document.getElementById('portrait_remove')
    };

    const portraitBox = document.querySelector('.portrait-box');
    const defaultPortraitSrc = app.elements.portraitPreview ? app.elements.portraitPreview.dataset.defaultSrc : '';
    const updatePortraitPlaceholder = () => {
        const currentSrc = app.elements.portraitPreview ? app.elements.portraitPreview.src : '';
        const hasPortrait = Boolean(currentSrc) && currentSrc !== defaultPortraitSrc;
        if (portraitBox) portraitBox.classList.toggle('has-portrait', hasPortrait);
    };
    app.updatePortraitPlaceholder = updatePortraitPlaceholder;
    if (app.elements.portraitPreview) {
        app.elements.portraitPreview.addEventListener('load', updatePortraitPlaceholder);
    }
    updatePortraitPlaceholder();
    if (app.elements.portraitFrame) {
        app.elements.portraitFrame.addEventListener('click', () => {
            if (portraitBox && portraitBox.classList.contains('has-portrait')) return;
            if (app.elements.portraitUploadInput) app.elements.portraitUploadInput.click();
        });
    }
    if (app.elements.portraitRemove) {
        app.elements.portraitRemove.addEventListener('click', (event) => {
            event.stopPropagation();
            if (!defaultPortraitSrc || !app.elements.portraitPreview) return;
            app.elements.portraitPreview.src = defaultPortraitSrc;
            if (app.elements.portraitUploadInput) {
                app.elements.portraitUploadInput.value = '';
            }
            if (app.storage && app.storage.saveToLocalStorage) {
                app.storage.saveToLocalStorage();
            }
            updatePortraitPlaceholder();
        });
    }

    app.core.init();
    app.rewards.init();
    app.gear.init();
    app.portrait.init();
    if (app.mobileUI && app.mobileUI.init) {
        app.mobileUI.init();
    }

    const skillContainers = [
        'skill_awe',
        'skill_athletics',
        'skill_awareness',
        'skill_hunting',
        'skill_song',
        'skill_craft',
        'skill_enhearten',
        'skill_travel',
        'skill_insight',
        'skill_healing',
        'skill_courtesy',
        'skill_battle',
        'skill_persuade',
        'skill_stealth',
        'skill_search',
        'skill_explore',
        'skill_riddle',
        'skill_lore',
        'prof_axes',
        'prof_bows',
        'prof_spears',
        'prof_swords'
    ];
    skillContainers.forEach(id => app.core.createRankCheckboxes(id));

    if (app.creation && app.creation.init) {
        app.creation.init();
    }
    if (app.core && app.core.updateCreationChoiceHints) {
        app.core.updateCreationChoiceHints();
    }

    document.getElementById('save-btn').addEventListener('click', app.storage.exportCharacter);
    document.getElementById('load-btn').addEventListener('click', app.storage.importCharacter);
    // Print the full live values, even when a field is scrolled. Also covers Ctrl+P.
    window.addEventListener('beforeprint', () => {
        const fields = '.header-info .info-item input[type="text"], #wound_severity, .gear-table tbody input, #travel_gear';
        document.querySelectorAll(fields).forEach(field => {
            field.parentNode.dataset.printValue = field.value;
        });
    });
    window.addEventListener('afterprint', () => {
        document.querySelectorAll('[data-print-value]').forEach(el => {
            delete el.dataset.printValue;
        });
    });
    document.getElementById('export-btn').addEventListener('click', () => {
        const originalTitle = document.title;
        const safeName = app.storage.getSafeExportBaseName(
            document.getElementById('char_name').value,
            app.elements.heroicCultureSelect.value,
            app.elements.callingSelect.value,
            app.elements.valourInput.value,
            app.elements.wisdomInput.value
        );
        document.title = safeName;
        const restoreTitle = () => {
            document.title = originalTitle;
            window.removeEventListener('afterprint', restoreTitle);
        };
        window.addEventListener('afterprint', restoreTitle);
        window.print();
        setTimeout(() => {
            document.title = originalTitle;
        }, 1000);
    });
    const resetCurrentSheet = () => {
        app.storage.cancelPendingAutoSave();
        app.state.isRestoring = true;
        try {
            const modeNormal = document.getElementById('mode_normal');
            if (modeNormal) modeNormal.checked = true;
            app.state.baseTN = 20;

            const defaultZeroIds = [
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
            ];

            document.querySelectorAll('.character-sheet input, .character-sheet textarea, .character-sheet select').forEach(el => {
                if (el.closest('.modal-content') || el.closest('#rewards_container')) return;

                if (el.type === 'checkbox' || el.type === 'radio') {
                    if (el.name !== 'game_mode') el.checked = false;
                } else if (el.tagName === 'SELECT') {
                    el.selectedIndex = 0;
                } else if (!['button', 'submit', 'reset', 'file'].includes(el.type)) {
                    if (defaultZeroIds.includes(el.id)) {
                        el.value = '0';
                    } else {
                        el.value = '';
                    }
                }
            });

            app.elements.rewardsContainer.innerHTML = '';
            const virtuesContainer = document.getElementById('virtues_container');
            if (virtuesContainer) virtuesContainer.innerHTML = '';
            app.state.customRewards = [];
            app.state.customRewardNextId = 1;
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
            if (app.rewards && app.rewards.syncFeatureCounts) {
                app.rewards.syncFeatureCounts();
            }
            const enemyLoreSelect = document.getElementById('champion_enemy_lore');
            if (enemyLoreSelect) {
                enemyLoreSelect.value = '';
                enemyLoreSelect.hidden = true;
            }
            if (app.core && app.core.resetStatusConditionState) {
                app.core.resetStatusConditionState();
            }

            if (defaultPortraitSrc) {
                app.elements.portraitPreview.src = defaultPortraitSrc;
            }
            app.elements.portraitUploadInput.value = '';
            updatePortraitPlaceholder();

            document.getElementById('combat_gear_body').innerHTML = '';
            ['armor', 'helmet', 'shield'].forEach((slot) => {
                if (app.gear && app.gear.clearProtectiveGearSlotData) {
                    app.gear.clearProtectiveGearSlotData(slot);
                }
            });

            app.core.applyCultureSelection('', { clearTraits: true, clearCurrent: true, applyLivingStandard: true });
            if (app.core && app.core.syncCallingFeatureAndEnemyLore) {
                app.core.syncCallingFeatureAndEnemyLore({ updateShadowPath: false });
            } else {
                app.elements.callingSelect.dispatchEvent(new Event('change'));
            }

            if (app.core && app.core.syncValidAttributes) {
                app.core.syncValidAttributes();
            }
            app.core.updateAttributes();
            if (app.gear && app.gear.recalculateGearEffects) {
                app.gear.recalculateGearEffects();
            } else {
                app.gear.updateTotalLoad();
            }
            if (app.core && app.core.resetStatusConditionState) {
                app.core.resetStatusConditionState();
            }
            if (app.creation && app.creation.reset) {
                app.creation.reset();
            }
        } finally {
            app.state.isRestoring = false;
        }
        if (app.core && app.core.updateCreationChoiceHints) {
            app.core.updateCreationChoiceHints();
        }
    };
    app.resetCurrentSheet = resetCurrentSheet;

    document.getElementById('reset-btn').addEventListener('click', () => {
        if (confirm('确定要重置所有数据吗？此操作不可撤销。')) {
            resetCurrentSheet();
            app.storage.clearAutoSave();
            if (app.roster && app.roster.onCurrentSheetReset) {
                app.roster.onCurrentSheetReset();
            }
            alert('人物卡已重置。');
        }
    });

    const storageBanner = document.getElementById('storage_status_banner');
    if (storageBanner) {
        storageBanner.addEventListener('click', (event) => {
            const actionBtn = event.target.closest('button[data-action]');
            if (!actionBtn) return;
            const action = actionBtn.dataset.action;
            if (action === 'export') {
                app.storage.exportCharacter();
            } else if (action === 'overwrite') {
                app.storage.saveToLocalStorage({ force: true });
            } else if (action === 'reload') {
                app.storage.loadFromLocalStorage();
                updatePortraitPlaceholder();
                if (app.roster && app.roster.syncActiveCharacter) {
                    app.roster.syncActiveCharacter(app.storage.buildCharacterData(), { persist: false });
                }
            } else if (action === 'dismiss') {
                app.storage.hideStorageNotice();
            }
        });
    }

    app.core.updateAttributes();
    if (app.gear && app.gear.updateTotalProtection) {
        app.gear.updateTotalProtection();
    }
    app.storage.loadFromLocalStorage();
    if (app.core && app.core.syncStatusConditions) {
        app.core.syncStatusConditions({ isRestore: true });
    }
    updatePortraitPlaceholder();
    if (app.roster && app.roster.init) {
        app.roster.init();
    }

    const sheetEl = document.querySelector('.character-sheet');
    const handleSheetEdit = (event) => {
        if (app.state.isRestoring) return;
        if (event.target && event.target.type === 'file') return;
        app.storage.scheduleAutoSave(200);
    };
    sheetEl.addEventListener('input', handleSheetEdit);
    sheetEl.addEventListener('change', handleSheetEdit);
    window.addEventListener('beforeunload', () => {
        app.storage.flushAutoSave();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            app.storage.flushAutoSave();
        }
    });
    window.addEventListener('storage', app.storage.handleExternalStorageChange);
});
