(function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};

    const CREATION_POINTS_TOTAL = 10;

    const ALL_CREATION_CONTAINERS = skillRankContainers.concat(proficiencyRankContainers);

    const SKILL_STEP_COSTS = [1, 2, 3, 5, 5];
    const PROF_STEP_COSTS = [2, 4, 6, 6, 6];

    function isProficiencyId(containerId) {
        return containerId.startsWith('prof_');
    }

    function costForStep(containerId, stepIndex) {
        const table = isProficiencyId(containerId) ? PROF_STEP_COSTS : SKILL_STEP_COSTS;
        const idx = Math.min(Math.max(0, stepIndex), table.length - 1);
        return table[idx];
    }

    function computeCostFromTo(containerId, fromRank, toRank) {
        const from = Math.max(0, Math.min(fromRank, 5));
        const to = Math.max(0, Math.min(toRank, 5));
        if (to <= from) return 0;
        let total = 0;
        for (let step = from; step < to; step++) {
            total += costForStep(containerId, step);
        }
        return total;
    }

    function getRankFromContainer(containerId) {
        const container = document.getElementById(containerId);
        if (!container) return 0;
        return container.querySelectorAll('input:checked').length;
    }

    function parsePositiveInt(elementId) {
        const el = document.getElementById(elementId);
        if (!el) return 0;
        const v = parseInt(el.value, 10);
        return Number.isNaN(v) ? 0 : v;
    }

    /**
     * 成长信号判定：任一成长后字段变化（技能点/冒险点 > 0，或英勇/智慧 >= 2）
     * 即说明角色已度过开卡阶段，永久关闭开卡指引，避免团后成长加点误报超支。
     */
    function hasGrowthSignal() {
        return parsePositiveInt('skill_points') > 0
            || parsePositiveInt('adventure_points') > 0
            || parsePositiveInt('valour') >= 2
            || parsePositiveInt('wisdom') >= 2;
    }

    /**
     * 文化战斗熟练免费部分：「或」类 2 级 +「任选一种」1 级，共 3 点。
     * 同时对未点满 2 级的中间态和双侧 >=2 场景平滑分配免费额度，避免加点过程跳变。
     */
    function computeCultureProfBaseline(culture, ranks) {
        const out = { prof_axes: 0, prof_bows: 0, prof_spears: 0, prof_swords: 0 };
        const pair = typeof cultureCombatProficiencyOrPair !== 'undefined'
            ? cultureCombatProficiencyOrPair[culture]
            : null;
        if (!pair) return out;
        const [a, b] = pair;
        const ra = ranks[a] ?? 0;
        const rb = ranks[b] ?? 0;

        if (ra >= 2 && rb <= 1) {
            if (rb === 1) {
                out[a] = 2;
                out[b] = 1;
            } else {
                out[a] = Math.min(ra, 3);
            }
        } else if (rb >= 2 && ra <= 1) {
            if (ra === 1) {
                out[b] = 2;
                out[a] = 1;
            } else {
                out[b] = Math.min(rb, 3);
            }
        } else if (ra < 2 && rb < 2) {
            if (ra > 0) {
                out[a] = ra;
                if (rb > 0) out[b] = rb;
            } else if (rb > 0) {
                out[b] = rb;
            }
            const pairBothUsed = ra > 0 && rb > 0;
            if (!pairBothUsed) {
                for (const id of proficiencyRankContainers) {
                    if (id === a || id === b) continue;
                    if ((ranks[id] ?? 0) > 0) {
                        out[id] = 1;
                        break;
                    }
                }
            }
            return out;
        } else {
            if (rb > ra) {
                out[b] = 2;
                out[a] = 1;
            } else {
                out[a] = 2;
                out[b] = 1;
            }
            return out;
        }

        let budget = 3 - (out.prof_axes + out.prof_bows + out.prof_spears + out.prof_swords);
        for (const id of proficiencyRankContainers) {
            const have = ranks[id] ?? 0;
            const assigned = out[id];
            const surplus = have - assigned;
            if (surplus > 0 && budget > 0) {
                const take = Math.min(budget, surplus);
                out[id] += take;
                budget -= take;
                if (budget <= 0) break;
            }
        }
        return out;
    }

    function computeSpentPoints(baseRanks, currentRanks) {
        let spent = 0;
        for (const id of ALL_CREATION_CONTAINERS) {
            const base = baseRanks[id] ?? 0;
            const current = currentRanks[id] ?? 0;
            if (current > base) {
                spent += computeCostFromTo(id, base, current);
            }
        }
        return spent;
    }

    function getCurrentRanksMap() {
        const current = {};
        for (const id of ALL_CREATION_CONTAINERS) {
            current[id] = getRankFromContainer(id);
        }
        return current;
    }

    function getEffectiveCreationBaseRanks(cultureOverride) {
        const cultureEl = document.getElementById('heroic_culture');
        const culture = cultureOverride !== undefined
            ? String(cultureOverride || '').trim()
            : (cultureEl ? cultureEl.value.trim() : '');
        const skillBase = {};
        const sr = typeof cultureSkillRanks !== 'undefined' ? cultureSkillRanks[culture] : null;
        skillRankContainers.forEach((id) => {
            skillBase[id] = sr && Object.prototype.hasOwnProperty.call(sr, id) ? sr[id] : 0;
        });
        const current = getCurrentRanksMap();
        const profFree = computeCultureProfBaseline(culture, current);
        return { ...skillBase, ...profFree };
    }

    function getCurrentSpentPoints(cultureOverride) {
        const base = getEffectiveCreationBaseRanks(cultureOverride);
        const current = getCurrentRanksMap();
        return computeSpentPoints(base, current);
    }

    function setGuideDone(done) {
        app.state.creationGuideDone = Boolean(done);
    }

    function syncChoiceHints() {
        if (app.core && app.core.updateCreationChoiceHints) {
            app.core.updateCreationChoiceHints();
        }
    }

    function syncGuideStateFromLoadedData(charData) {
        const data = charData && typeof charData === 'object' ? charData : {};
        const culture = (data.heroic_culture || '').toString().trim();
        if (typeof data.creationGuideDone === 'boolean') {
            app.state.creationGuideDone = data.creationGuideDone || hasGrowthSignal();
        } else {
            // 老存档无显式字段：若已出现成长信号或已花费 >= 10 点，默认视为已过开卡期
            const spent = culture ? getCurrentSpentPoints(culture) : 0;
            app.state.creationGuideDone = hasGrowthSignal() || spent >= CREATION_POINTS_TOTAL;
        }
        updateCreationPointsUI();
    }

    function resetGuideForCultureChange() {
        app.state.creationGuideDone = hasGrowthSignal();
        updateCreationPointsUI();
        syncChoiceHints();
    }

    function dismissGuide() {
        app.state.creationGuideDone = true;
        updateCreationPointsUI();
        syncChoiceHints();
        if (app.storage && app.storage.scheduleAutoSave) {
            app.storage.scheduleAutoSave(200);
        }
    }

    function updateCreationPointsUI() {
        const row = document.getElementById('creation_points_row');
        const remainingEl = document.getElementById('creation_points_remaining');
        const spentEl = document.getElementById('creation_points_spent');
        if (!row || !remainingEl) return;

        const cultureEl = document.getElementById('heroic_culture');
        const culture = cultureEl ? cultureEl.value.trim() : '';
        if (!culture || typeof cultureSkillRanks === 'undefined' || !cultureSkillRanks[culture]) {
            row.classList.add('creation-points-inactive');
            row.classList.remove('creation-points-overspent');
            return;
        }

        if (hasGrowthSignal()) {
            app.state.creationGuideDone = true;
        }
        if (app.state.creationGuideDone) {
            row.classList.add('creation-points-inactive');
            row.classList.remove('creation-points-overspent');
            return;
        }

        const spent = getCurrentSpentPoints(culture);
        const remaining = CREATION_POINTS_TOTAL - spent;

        remainingEl.textContent = String(remaining);
        if (spentEl) spentEl.textContent = String(spent);

        // 刚好花满 10 点自动隐藏；若玩家反悔减点回到 > 0 则重新浮现
        if (remaining === 0) {
            row.classList.add('creation-points-inactive');
            row.classList.remove('creation-points-overspent');
            return;
        }

        row.classList.remove('creation-points-inactive');
        row.classList.toggle('creation-points-overspent', remaining < 0);
    }

    function init() {
        if (typeof app.state.creationGuideDone !== 'boolean') {
            app.state.creationGuideDone = false;
        }
        const growthSignalIds = ['skill_points', 'adventure_points', 'valour', 'wisdom'];
        growthSignalIds.forEach((id) => {
            const el = document.getElementById(id);
            if (!el) return;
            const onGrowthFieldChange = () => {
                if (app.state.isRestoring) return;
                if (hasGrowthSignal()) {
                    app.state.creationGuideDone = true;
                }
                updateCreationPointsUI();
                syncChoiceHints();
            };
            el.addEventListener('input', onGrowthFieldChange);
            el.addEventListener('change', onGrowthFieldChange);
        });

        const dismissBtn = document.getElementById('creation_points_dismiss');
        if (dismissBtn) {
            dismissBtn.addEventListener('click', dismissGuide);
        }

        updateCreationPointsUI();
    }

    function reset() {
        app.state.creationGuideDone = false;
        updateCreationPointsUI();
        syncChoiceHints();
    }

    app.creation = {
        CREATION_POINTS_TOTAL,
        hasGrowthSignal,
        computeCultureProfBaseline,
        computeSpentPoints,
        getEffectiveCreationBaseRanks,
        getCurrentSpentPoints,
        setGuideDone,
        syncGuideStateFromLoadedData,
        resetGuideForCultureChange,
        dismissGuide,
        updateCreationPointsUI,
        init,
        reset
    };
})();
