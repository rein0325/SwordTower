// 熟練度（戰鬥技能＋生活技能）與採集點資料
// 企畫書：所有技能都有熟練度，反覆使用提升，逐步解鎖更高階的配方與能力。

/**
 * group：combat 戰鬥 / gather 採集 / craft 製作
 * how：怎麼提升（介面顯示）
 * perLevel：每級效果（介面顯示；實際計算在 systems/growth/ProficiencySystem.js）
 */
export const PROFICIENCY = {
  sword: { name: '單手劍', group: 'combat', how: '普通攻擊命中敵人', perLevel: '普通攻擊傷害 +3%' },
  whirlwind: { name: '旋風斬', group: 'combat', how: '旋風斬命中敵人', perLevel: '傷害 +5%、冷卻 -0.3 秒；Lv 5 起多斬一刀' },
  thrust: { name: '疾風突', group: 'combat', how: '疾風突命中敵人', perLevel: '傷害 +5%、冷卻 -0.3 秒' },
  crescent: { name: '弧月斬', group: 'combat', how: '弧月斬命中敵人', perLevel: '傷害 +5%、冷卻 -0.35 秒' },
  quake: { name: '崩岩擊', group: 'combat', how: '崩岩擊命中敵人', perLevel: '傷害 +5%、冷卻 -0.6 秒' },
  gathering: { name: '採集', group: 'gather', how: '在藥草叢採集', perLevel: '採集速度 +6%、額外收穫機率 +6%' },
  mining: { name: '挖礦', group: 'gather', how: '在礦脈挖礦', perLevel: '挖礦速度 +6%、額外收穫機率 +6%' },
  fishing: { name: '釣魚', group: 'gather', how: '在池塘或護城河的棧橋釣魚', perLevel: '上鉤更快、收竿時間 +0.06 秒' },
  forging: { name: '鍛造', group: 'craft', how: '在鍛造台製作裝備', perLevel: '解鎖配方、成品稀有度與數值提高' },
  cooking: { name: '烹飪', group: 'craft', how: '在營火鍋烹飪料理', perLevel: '解鎖配方、料理效果時間 +6%' },
  alchemy: { name: '製藥', group: 'craft', how: '在調藥桌調製藥劑', perLevel: '解鎖配方、多做一份的機率 +6%' },
};
export const PROFICIENCY_ORDER = ['sword', 'whirlwind', 'thrust', 'crescent', 'quake', 'gathering', 'mining', 'fishing', 'forging', 'cooking', 'alchemy'];
export const PROFICIENCY_GROUPS = { combat: '戰鬥技能', gather: '採集技能', craft: '製作技能' };

export const PROF_LEVEL = {
  max: 10,
  xpToNext: (lv) => Math.round(20 * Math.pow(lv, 1.5)),
};

// 戰鬥熟練度：每次命中獲得的熟練度
export const COMBAT_XP = { sword: 2, whirlwind: 4, thrust: 5, crescent: 5, quake: 6 };

/**
 * 採集點種類
 * yields：{ id: 材料, n: [最少, 最多], chance?: 機率, minLevel?: 需要的熟練度 }
 * 釣魚的 yields 只會取一種（由上往下判定，都沒中就拿最後一種）
 */
export const GATHER_TYPES = {
  herb: {
    name: '藥草叢',
    skill: 'gathering',
    verb: '採集',
    time: 1.6,
    xp: 12,
    respawn: 45,
    radius: 0, // 碰撞半徑（0 = 可穿過）
    interactRadius: 0.6,
    yields: [
      { id: 'herb', n: [1, 2] },
      { id: 'berry', n: [1, 2], chance: 0.6 },
      { id: 'moonleaf', n: [1, 1], chance: 0.3, minLevel: 3 },
    ],
  },
  ore: {
    name: '礦脈',
    skill: 'mining',
    verb: '挖礦',
    time: 2.2,
    xp: 14,
    respawn: 60,
    radius: 0.9,
    interactRadius: 1.1,
    yields: [
      { id: 'copper', n: [1, 2] },
      { id: 'iron', n: [1, 1], chance: 0.55, minLevel: 2 },
      { id: 'crystal', n: [1, 1], chance: 0.22, minLevel: 4 },
    ],
  },
  pond: {
    name: '池塘',
    skill: 'fishing',
    verb: '釣魚',
    xp: 15,
    respawn: 0, // 不會釣完
    radius: 3.4,
    interactRadius: 3.9,
    wait: [2, 5], // 等待上鉤的秒數
    window: 0.9, // 上鉤後多久內要按 E
    yields: [
      { id: 'silverfish', n: [1, 1], chance: 0.3, minLevel: 3 },
      { id: 'fish', n: [1, 1] },
    ],
  },  // 護城河的釣魚棧橋：和池塘一樣，只是沒有水池模型（站在棧橋邊釣）
  moat: {
    name: '護城河',
    skill: 'fishing',
    verb: '釣魚',
    xp: 15,
    respawn: 0, // 不會釣完
    radius: 0,
    interactRadius: 3.2,
    wait: [2, 5], // 等待上鉤的秒數
    window: 0.9, // 上鉤後多久內要按 E
    yields: [
      { id: 'silverfish', n: [1, 1], chance: 0.3, minLevel: 3 },
      { id: 'fish', n: [1, 1] },
    ],
  },
};
