const CHAMPION_ENEMY_LORE_OPTIONS = [
    '邪恶人类',
    '奥克',
    '蜘蛛',
    '食人妖',
    '座狼',
    '亡灵'
];

const callingFeatures = {
    '领袖': {
        name: '领导力',
        description: '你拥有引领他人行动的能力。在面对压力时，其他人会自然而然地向你寻求指导。',
        shadowPath: '权力的诱惑',
        favouredSkills: ['spec_battle', 'spec_enhearten', 'spec_persuade'],
    },
    '勇士': {
        name: '宿敌知识',
        description: '宿敌知识并不是一种单独的特质，你必须选择其适用的敌人种类。你可以从邪恶人类、奥克、蜘蛛、食人妖、座狼和亡灵中进行选择。这种额外特质可让你了解所选敌人的特点、习性、优势与弱点。',
        shadowPath: '复仇的诅咒',
        favouredSkills: ['spec_awe', 'spec_athletics', 'spec_hunting'],
        enemyLoreOptions: CHAMPION_ENEMY_LORE_OPTIONS,
    },
    '信使': {
        name: '民间知识',
        description: '四处游历让你对各个自由之民族群的许多传统习俗、信仰和故事都略知一二。在你与陌生人打交道时，这些信息可能会有所帮助。你可能会刚巧知道一些他们的民俗，或者恰好掌握了一部分他们的语言。',
        shadowPath: '漫游狂热',
        favouredSkills: ['spec_courtesy', 'spec_song', 'spec_travel'],
    },
    '学者': {
        name: '学识诗歌',
        description: '许多文化都曾创作过一种名为学识诗歌的短诗，用以铭记那些重要历史事件，以免它们湮没于岁月的长河中。中洲的学者们认为，诸多古代知识能留存至今、而未曾随着岁月流逝而散佚，很大程度上要归功于这些诗歌。',
        shadowPath: '秘密的诱惑',
        favouredSkills: ['spec_craft', 'spec_lore', 'spec_riddle'],
    },
    '寻宝客': {
        name: '飞贼',
        description: '这项令人敬畏的技艺包含了扒窃、开锁，以及总的来说，任何能够偷偷摸摸获取他人财产或进入被看守区域的手段。',
        shadowPath: '恶龙病',
        favouredSkills: ['spec_explore', 'spec_search', 'spec_stealth'],
    },
    '守望者': {
        name: '魔影知识',
        description: '你已经察觉到，中洲大多数邪恶、黑暗和可怖之事背后似乎都有一条隐秘的脉络将它们勾连在一起，而这条看不见的纽带正日渐滋长、愈加粗壮。中洲土地上的有智之士皆背负着这份洞察之禀赋，而这份知识背后的可怖真相也在随着时间推移变得愈发清晰。',
        shadowPath: '绝望之路',
        favouredSkills: ['spec_awareness', 'spec_healing', 'spec_insight'],
    },
    '': {
        name: '',
        description: '由您的职业决定。',
        shadowPath: '',
        favouredSkills: [],
    },
};

const callingDefaultShadowPaths = new Set(
    Object.values(callingFeatures)
        .map(item => item.shadowPath)
        .filter(Boolean)
);
