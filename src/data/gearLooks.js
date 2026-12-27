// 防具與飾品的外觀（目前只用在背包縮圖；之後角色換裝也可以沿用）。
// 寶石顏色跟稀有度走，一樣沒有發光特效。

/** 防具：type 決定造型（coat 外套、mail 鎖甲、plate 胸甲），color 主色，trim 鑲邊色 */
export const ARMOR_LOOKS = {
  leather_coat: { type: 'coat', color: '#8a5a3a', trim: '#d9c7a4' },
  guide_coat: { type: 'coat', color: '#a8413a', trim: '#f1efe6' },
  chain_coat: { type: 'mail', color: '#a9b2bd', trim: '#6b4429' },
  copper_mail: { type: 'mail', color: '#d08a5a', trim: '#6b4429' },
  iron_plate: { type: 'plate', color: '#a3afbd', trim: '#4c525e' },
  steel_plate: { type: 'plate', color: '#7f93ad', trim: '#c9a24a' },
  tower_plate: { type: 'plate', color: '#3f4a63', trim: '#d9b45a' },
};
const DEFAULT_ARMOR = { type: 'coat', color: '#2f6b94', trim: '#f1efe6' };

/** 飾品：type 決定造型（ring 戒指、charm 護符、pendant 墜飾、bracelet 手環、earring 耳環、necklace 牙鍊），metal 金屬色，gem 寶石色（null 用稀有度色） */
export const ACCESSORY_LOOKS = {
  copper_ring: { type: 'ring', metal: '#d08a5a', gem: null },
  hunter_charm: { type: 'earring', metal: '#c9a24a', gem: '#f3e6c8', drop: 'fang' }, // 獸牙
  green_pendant: { type: 'pendant', metal: '#c9a24a', gem: '#4fd17a' },
  crystal_charm: { type: 'bracelet', metal: '#cfd9f2', gem: '#7fd8ff', beads: 'gem' },
  silver_ring: { type: 'ring', metal: '#dfe6ee', gem: '#6fa8ff' },
  amber_ring: { type: 'ring', metal: '#c9a24a', gem: '#ff9a2e' },
  bone_bracelet: { type: 'bracelet', metal: '#efe3c8', gem: '#c98a5a', beads: 'bone' },
  fang_earring: { type: 'earring', metal: '#d08a5a', gem: '#f6ecd4', drop: 'fang' },
  moon_earring: { type: 'earring', metal: '#dfe6ee', gem: '#c9b8ff', drop: 'moon' },
  wolf_necklace: { type: 'necklace', metal: '#6b4429', gem: '#f3e6c8' },
  wind_charm: { type: 'charm', metal: '#c9a24a', gem: '#7fe8d0' },
};
const DEFAULT_ACCESSORY = { type: 'ring', metal: '#c9a24a', gem: null };

/** 頭、褲子、鞋子、手套、副手：type 決定造型，color 主色，trim 鑲邊／毛邊色（模型在 entities/items/gearPartModels.js） */
export const PART_LOOKS = {
  // 頭：cap 皮帽、helm 金屬盔
  leather_cap: { type: 'cap', color: '#94603c', trim: '#e0cba0' },
  iron_helm: { type: 'helm', color: '#a3afbd', trim: '#5c6472' },
  copper_helm: { type: 'helm', color: '#d08a5a', trim: '#7a4a2c' },
  steel_helm: { type: 'helm', color: '#7f93ad', trim: '#c9a24a' },
  tower_helm: { type: 'helm', color: '#3f4a63', trim: '#d9b45a' },
  steel_greaves: { type: 'plate', color: '#7f93ad', trim: '#c9a24a' },
  tower_greaves: { type: 'plate', color: '#3f4a63', trim: '#d9b45a' },
  steel_boots: { type: 'plate', color: '#7f93ad', trim: '#c9a24a', sole: '#3c424e' },
  tower_boots: { type: 'plate', color: '#3f4a63', trim: '#d9b45a', sole: '#23283a' },
  steel_gauntlets: { type: 'plate', color: '#7f93ad', trim: '#c9a24a' },
  tower_gauntlets: { type: 'plate', color: '#3f4a63', trim: '#d9b45a' },
  steel_kite: { type: 'kite', color: '#7a3f3a', trim: '#c9d3e0' },
  tower_shield: { type: 'kite', color: '#3f4a63', trim: '#d9b45a' },
  // 褲子：cloth 布褲、mail 鎖甲、plate 甲片
  cloth_pants: { type: 'cloth', color: '#5d7391', trim: '#c9b48c' },
  chain_greaves: { type: 'mail', color: '#a9b2bd', trim: '#6b4429' },
  copper_greaves: { type: 'plate', color: '#d08a5a', trim: '#7a4a2c' },
  // 鞋子：leather 皮靴、plate 鐵靴、fur 毛邊
  leather_boots: { type: 'leather', color: '#94603c', trim: '#c79a68' },
  iron_boots: { type: 'plate', color: '#a3afbd', trim: '#5c6472', sole: '#3c424e' },
  pelt_boots: { type: 'fur', color: '#6f5a48', trim: '#c9bfb2' },
  // 手套：同鞋子
  leather_gloves: { type: 'leather', color: '#94603c', trim: '#c79a68' },
  iron_gauntlets: { type: 'plate', color: '#a3afbd', trim: '#5c6472' },
  pelt_gloves: { type: 'fur', color: '#6f5a48', trim: '#c9bfb2' },
  // 副手：round 圓盾、kite 鳶盾
  wood_buckler: { type: 'round', color: '#b07a48', trim: '#7d8794' },
  iron_kite: { type: 'kite', color: '#4a6f9c', trim: '#a3afbd' },
};
const DEFAULT_PARTS = {
  head: PART_LOOKS.leather_cap,
  legs: PART_LOOKS.cloth_pants,
  feet: PART_LOOKS.leather_boots,
  hands: PART_LOOKS.leather_gloves,
  offhand: PART_LOOKS.wood_buckler,
};

export const partLookOf = (item) => PART_LOOKS[item.key] || DEFAULT_PARTS[item.slot];
export const armorLookOf = (item) => ARMOR_LOOKS[item.key] || DEFAULT_ARMOR;
export const accessoryLookOf = (item) => ACCESSORY_LOOKS[item.key] || DEFAULT_ACCESSORY;
