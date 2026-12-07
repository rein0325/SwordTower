// 防具與飾品的外觀（目前只用在背包縮圖；之後角色換裝也可以沿用）。
// 寶石顏色跟稀有度走，一樣沒有發光特效。

/** 防具：type 決定造型（coat 外套、mail 鎖甲、plate 胸甲），color 主色，trim 鑲邊色 */
export const ARMOR_LOOKS = {
  leather_coat: { type: 'coat', color: '#8a5a3a', trim: '#d9c7a4' },
  guide_coat: { type: 'coat', color: '#a8413a', trim: '#f1efe6' },
  chain_coat: { type: 'mail', color: '#a9b2bd', trim: '#6b4429' },
  copper_mail: { type: 'mail', color: '#d08a5a', trim: '#6b4429' },
  iron_plate: { type: 'plate', color: '#a3afbd', trim: '#4c525e' },
};
const DEFAULT_ARMOR = { type: 'coat', color: '#2f6b94', trim: '#f1efe6' };

/** 飾品：type 決定造型（ring 戒指、charm 護符、pendant 墜飾），metal 金屬色，gem 寶石色（null 用稀有度色） */
export const ACCESSORY_LOOKS = {
  copper_ring: { type: 'ring', metal: '#d08a5a', gem: null },
  hunter_charm: { type: 'charm', metal: '#6b4429', gem: '#f3e6c8' }, // 獸牙
  green_pendant: { type: 'pendant', metal: '#c9a24a', gem: '#4fd17a' },
  crystal_charm: { type: 'charm', metal: '#cfd9f2', gem: '#7fd8ff' },
  wind_charm: { type: 'charm', metal: '#c9a24a', gem: '#7fe8d0' },
};
const DEFAULT_ACCESSORY = { type: 'ring', metal: '#c9a24a', gem: null };

export const armorLookOf = (item) => ARMOR_LOOKS[item.key] || DEFAULT_ARMOR;
export const accessoryLookOf = (item) => ACCESSORY_LOOKS[item.key] || DEFAULT_ACCESSORY;
