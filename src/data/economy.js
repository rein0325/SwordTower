// 金錢、商店價格、地圖情報
// 貨幣名稱集中在這裡，要改名只改 CURRENCY。

import { RARITY } from './items.js';

export const CURRENCY = 'col';
export const START_COL = 50;

/** 擊殺給的金錢：依怪物等級，頭目另外加倍 */
export function killCol(level, isBoss = false) {
  const base = 3 + level * 2 + Math.floor(Math.random() * (level + 2));
  return isBoss ? base * 8 : base;
}

/** 材料收購價（每個） */
export const MATERIAL_PRICE = {
  tallow: 4,
  shard: 8,
  fang: 6,
  pelt: 7,
  badge: 12,
  herb: 3,
  berry: 2,
  moonleaf: 15,
  copper: 5,
  iron: 10,
  crystal: 30,
  fish: 4,
  silverfish: 14,
};

/** 裝備收購價：依稀有度與數值總量 */
export function itemPrice(item) {
  const mult = RARITY[item.rarity]?.mult || 1;
  const order = ['common', 'uncommon', 'rare', 'superior', 'epic', 'legendary', 'mythic'].indexOf(item.rarity);
  return Math.round((15 + Object.keys(item.stats).length * 6) * mult * (1 + order * 0.6));
}

/** 地圖情報：買了就把該區域（ZONES 的 key）整塊點亮；起始之鎮一開始就探索過，不賣 */
export const MAP_INFO = [
  { id: 'forest', zones: ['forest'], price: 40 },
  { id: 'plains', zones: ['plains'], price: 40 },
  { id: 'plaza', zones: ['plaza'], price: 60 },
  { id: 'tunnel', zones: ['tunnel', 'mine'], price: 120 },
  { id: 'highland', zones: ['highland'], price: 180 },
  { id: 'maze', zones: ['maze', 'tower'], price: 260 },
];

/** 探索：玩家周圍多少公尺內會點亮 */
export const EXPLORE_RADIUS = 60;
