// 等級、屬性點與基礎數值

export const BASE_STATS = {
  hp: 120,
  atk: 10,
  def: 0,
  crit: 0.08,
  critDmg: 0.6, // 暴擊傷害加成：0.6 = 160%
  aspd: 0, // 攻擊速度加成
  stamina: 100,
};

// 每升一級自動成長
export const LEVEL_GROWTH = { hp: 8, atk: 1 };

export const LEVEL = {
  max: 20,
  pointsPerLevel: 3,
  expToNext: (lv) => Math.round(40 * Math.pow(lv, 1.5)),
};

// 自由分配的屬性點
export const ATTRIBUTES = [
  { id: 'vit', name: '體力', desc: '生命上限 +12', per: { hp: 12 } },
  { id: 'str', name: '力量', desc: '攻擊力 +2', per: { atk: 2 } },
  { id: 'tgh', name: '堅韌', desc: '防禦力 +2', per: { def: 2 } },
  { id: 'dex', name: '技巧', desc: '暴擊率 +1.5%、暴擊傷害 +4%', per: { crit: 0.015, critDmg: 0.04 } },
  { id: 'agi', name: '敏捷', desc: '攻擊速度 +3%、耐力上限 +4', per: { aspd: 0.03, stamina: 4 } },
];

export const START_POTIONS = 3;
export const BAG_SIZE = 24;
