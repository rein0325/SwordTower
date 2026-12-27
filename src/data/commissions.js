// 公會委託（可重複）：委託板會依玩家等級隨機開出這些範本。數值都在這裡，流程在 systems/quest/CommissionSystem.js。

/** 公會階級：points 是累積貢獻；升階送一件裝備（minRarity 起跳）與 col */
export const GUILD_RANKS = [
  { id: 'novice', name: '見習', points: 0 },
  { id: 'copper', name: '銅階', points: 6, col: 200, minRarity: 'uncommon' },
  { id: 'iron', name: '鐵階', points: 18, col: 500, minRarity: 'rare' },
  { id: 'silver', name: '銀階', points: 40, col: 1000, minRarity: 'rare' },
  { id: 'gold', name: '金階', points: 80, col: 2000, minRarity: 'superior' },
  { id: 'crystal', name: '晶階', points: 140, col: 4000, minRarity: 'epic' },
];

export const BOARD_SIZE = 4; // 板子上同時有幾張
export const MAX_ACTIVE = 3; // 最多同時接幾張
export const REROLL_COST = 25; // 換一批的費用（col）

/**
 * kind：kill 討伐 / collect 收集（交出材料）
 * target：ENEMY_TYPES 的 id（boar_any = 所有野豬）或材料 id；boss / lord = 頭目再戰
 * n：[最少, 最多]；lv：[出現的最低等級, 最高等級]；needs：要先有的 char.flags
 * exp / col：每 1 隻（個）的報酬；points：公會貢獻；where：去哪裡找（介面顯示）
 */
export const COMMISSIONS = [
  { id: 'boar', kind: 'kill', target: 'boar_any', name: '野豬', n: [5, 8], lv: [1, 5], exp: 13, col: 14, points: 1, where: '西北森林、東南平原' },
  { id: 'wolf', kind: 'kill', target: 'wolf', name: '野狼', n: [5, 8], lv: [2, 7], exp: 20, col: 20, points: 1, where: '西北森林' },
  { id: 'rockboar', kind: 'kill', target: 'rockboar', name: '岩甲野豬', n: [3, 5], lv: [3, 8], exp: 36, col: 34, points: 2, where: '東南平原靠近起始之鎮的一側' },
  { id: 'miner', kind: 'kill', target: 'kobold_miner', name: '狗頭人礦工', n: [5, 8], lv: [5, 10], exp: 42, col: 36, points: 2, where: '礦坑隧道', needs: 'bossDefeated' },
  { id: 'greywolf', kind: 'kill', target: 'greywolf', name: '灰鬃狼', n: [5, 8], lv: [6, 12], exp: 50, col: 42, points: 2, where: '東北高地', needs: 'bossDefeated' },
  { id: 'scout', kind: 'kill', target: 'kobold_scout', name: '狗頭人斥候', n: [5, 8], lv: [8, 15], exp: 66, col: 52, points: 3, where: '東北高地、高塔周邊', needs: 'bossDefeated' },
  { id: 'warrior', kind: 'kill', target: 'kobold_warrior', name: '狗頭人戰士', n: [4, 6], lv: [10, 20], exp: 105, col: 80, points: 4, where: '迷宮高塔', needs: 'bossDefeated' },
  { id: 'boss', kind: 'kill', target: 'boss', name: '苔岩守衛（再戰）', n: [1, 1], lv: [6, 20], exp: 320, col: 420, points: 4, where: '苔岩廣場，擊倒後約 2 分鐘會再出現', needs: 'bossDefeated' },
  { id: 'lord', kind: 'kill', target: 'lord', name: '鏽牙領主（再戰）', n: [1, 1], lv: [12, 20], exp: 1300, col: 1500, points: 10, where: '塔頂 王座之間', needs: 'lordDefeated' },
  { id: 'herb', kind: 'collect', target: 'herb', name: '藥草', n: [6, 10], lv: [1, 8], exp: 8, col: 9, points: 1, where: '野外的藥草叢' },
  { id: 'tallow', kind: 'collect', target: 'tallow', name: '野豬獸脂', n: [4, 7], lv: [1, 7], exp: 10, col: 12, points: 1, where: '野豬身上' },
  { id: 'fish', kind: 'collect', target: 'fish', name: '河魚', n: [3, 5], lv: [1, 12], exp: 18, col: 18, points: 1, where: '池塘、護城河的棧橋' },
  { id: 'pelt', kind: 'collect', target: 'pelt', name: '狼皮', n: [3, 6], lv: [3, 12], exp: 22, col: 22, points: 1, where: '野狼、灰鬃狼身上' },
  { id: 'iron', kind: 'collect', target: 'iron', name: '鐵礦石', n: [3, 6], lv: [4, 20], exp: 30, col: 28, points: 2, where: '高地的礦脈（挖礦 Lv 2）、礦坑裡的狗頭人' },
  { id: 'badge', kind: 'collect', target: 'badge', name: '狗頭人徽章', n: [4, 7], lv: [7, 20], exp: 44, col: 38, points: 2, where: '高地與高塔的狗頭人', needs: 'bossDefeated' },
  { id: 'crystal', kind: 'collect', target: 'crystal', name: '魔晶石', n: [2, 3], lv: [9, 20], exp: 120, col: 110, points: 4, where: '礦脈（挖礦 Lv 4）、狗頭人戰士', needs: 'bossDefeated' },
];
