// 製作設施、配方與裝備分解
// 鍛造產出「玩家製作」的隨機詞條裝備，稀有度受鍛造熟練度影響；傳說稀有度只能由鍛造取得（企畫書 9.2）。

export const STATIONS = {
  forge: { name: '鍛造台', skill: 'forging', verb: '鍛造' },
  kitchen: { name: '營火鍋', skill: 'cooking', verb: '烹飪' },
  alchemy: { name: '調藥桌', skill: 'alchemy', verb: '調藥' },
};

/**
 * level：需要的熟練度等級；xp：製作一次獲得的熟練度
 * output.equip：data/items.js › CRAFT_BASES 的 id
 * output.consumable：data/consumables.js 的 id，n 為數量
 */
export const RECIPES = [
  // 鍛造
  { id: 'f_copper_sword', station: 'forge', level: 1, xp: 22, inputs: { copper: 3 }, output: { equip: 'copper_sword' } },
  { id: 'f_copper_mail', station: 'forge', level: 1, xp: 22, inputs: { copper: 3, tallow: 2 }, output: { equip: 'copper_mail' } },
  { id: 'f_iron_blade', station: 'forge', level: 2, xp: 35, inputs: { iron: 3, copper: 2 }, output: { equip: 'iron_blade' } },
  { id: 'f_iron_plate', station: 'forge', level: 3, xp: 40, inputs: { iron: 4, shard: 2 }, output: { equip: 'iron_plate' } },
  { id: 'f_copper_helm', station: 'forge', level: 1, xp: 18, inputs: { copper: 2, tallow: 1 }, output: { equip: 'copper_helm' } },
  { id: 'f_copper_greaves', station: 'forge', level: 1, xp: 20, inputs: { copper: 3 }, output: { equip: 'copper_greaves' } },
  { id: 'f_pelt_boots', station: 'forge', level: 2, xp: 22, inputs: { pelt: 2, tallow: 1 }, output: { equip: 'pelt_boots' } },
  { id: 'f_pelt_gloves', station: 'forge', level: 2, xp: 22, inputs: { pelt: 2, fang: 1 }, output: { equip: 'pelt_gloves' } },
  { id: 'f_fang_earring', station: 'forge', level: 3, xp: 30, inputs: { fang: 3, copper: 1 }, output: { equip: 'fang_earring' } },
  { id: 'f_crystal_charm', station: 'forge', level: 4, xp: 50, inputs: { crystal: 2, iron: 2 }, output: { equip: 'crystal_charm' } },
  { id: 'f_crystal_edge', station: 'forge', level: 5, xp: 70, inputs: { crystal: 3, iron: 4, shard: 3 }, output: { equip: 'crystal_edge' } },

  // 烹飪
  { id: 'c_grilled_fish', station: 'kitchen', level: 1, xp: 14, inputs: { fish: 1 }, output: { consumable: 'grilled_fish', n: 1 } },
  { id: 'c_berry_pie', station: 'kitchen', level: 2, xp: 18, inputs: { berry: 3, herb: 1 }, output: { consumable: 'berry_pie', n: 1 } },
  { id: 'c_fish_soup', station: 'kitchen', level: 3, xp: 26, inputs: { silverfish: 1, herb: 2 }, output: { consumable: 'fish_soup', n: 1 } },

  // 製藥
  { id: 'a_hi_potion', station: 'alchemy', level: 1, xp: 14, inputs: { herb: 2, tallow: 1 }, output: { consumable: 'hi_potion', n: 1 } },
  { id: 'a_iron_tonic', station: 'alchemy', level: 2, xp: 20, inputs: { herb: 2, shard: 1 }, output: { consumable: 'iron_tonic', n: 1 } },
  { id: 'a_moon_elixir', station: 'alchemy', level: 3, xp: 28, inputs: { moonleaf: 1, tallow: 2 }, output: { consumable: 'moon_elixir', n: 1 } },
];

// 裝備分解：依稀有度回收的材料（企畫書 10.1：材料來源之一）
export const SALVAGE = {
  common: { copper: 1 },
  uncommon: { copper: 2 },
  rare: { copper: 2, iron: 1 },
  superior: { iron: 2, crystal: 1 },
  epic: { iron: 3, crystal: 1 },
  legendary: { iron: 3, crystal: 2 },
};
