// 商店進貨。NPC 的 service: 'shop'，shop 欄位填這裡的 id；流程在 systems/town/ShopSystem.js。
// tabs：maps 地圖情報、goods 補給（材料與消耗品，固定賣）、gear 裝備（隨機進貨）、materials 收購材料、items 收購裝備
// gear：{ n 件數, level 進貨等級（實際取玩家等級與它的較小值）, minRarity }

export const SHOPS = {
  info: { tabs: ['maps', 'goods', 'materials', 'items'], goods: ['hi_potion', 'grilled_fish', 'berry_pie', 'herb', 'tallow'] },
  smith: { tabs: ['gear', 'goods', 'items', 'materials'], goods: ['copper', 'iron', 'tallow', 'pelt'], gear: { n: 5, level: 6 } },
  mine: { tabs: ['gear', 'goods', 'items', 'materials'], goods: ['hi_potion', 'iron_tonic', 'copper', 'iron', 'shard'], gear: { n: 5, level: 9, minRarity: 'uncommon' } },
  tower: { tabs: ['gear', 'goods', 'items', 'materials'], goods: ['hi_potion', 'iron_tonic', 'fish_soup', 'moon_elixir', 'iron', 'crystal'], gear: { n: 6, level: 13, minRarity: 'rare' } },
};

export const RESTOCK = 900; // 每隔幾秒（遊玩時間）裝備換一批
export const BUY_MULT = 4; // 裝備買價 = 收購價 × 這個倍率
export const MATERIAL_BUY_MULT = 3; // 材料買價倍率
/** 消耗品賣價 */
export const CONSUMABLE_PRICE = { grilled_fish: 25, berry_pie: 30, fish_soup: 70, hi_potion: 45, iron_tonic: 60, moon_elixir: 110 };
