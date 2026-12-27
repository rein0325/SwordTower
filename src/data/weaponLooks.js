// 武器外觀：用零件組合（劍身 × 護手 × 握柄 × 柄頭 × 金屬），每把武器拿到時就決定外觀並存進物品的 look。
// 規則：拿在手上的武器一律「沒有特效」（不發光、不冒粒子），稀有度只影響造型華麗程度與寶石顏色。
// 模型由 game/entities/items/weaponModel.js 依這裡的資料組裝。

import { RARITY } from './items.js';

/** 金屬：blade 劍身色、fitting 護手與柄頭色；translucent 為半透明結晶 */
export const METALS = {
  iron: { name: '鐵', blade: '#d5dde6', fitting: '#7d838d' },
  steel: { name: '鋼', blade: '#eef3f8', fitting: '#c9a24a' },
  copper: { name: '銅', blade: '#e3a576', fitting: '#9a5a32' },
  darksteel: { name: '精鐵', blade: '#a3afbd', fitting: '#4c525e' },
  crystal: { name: '魔晶', blade: '#9fdcff', fitting: '#cfd9f2', translucent: true },
  mossstone: { name: '苔岩', blade: '#7fb877', fitting: '#8d9098' },
};

/** 劍身：length 長度、width 半寬（公尺） */
export const BLADES = {
  straight: { name: '直劍', length: 0.95, width: 0.04 },
  broad: { name: '寬刃', length: 0.9, width: 0.058 },
  rapier: { name: '細劍', length: 1.02, width: 0.022 },
  saber: { name: '彎刀', length: 0.95, width: 0.038 },
  leaf: { name: '葉形', length: 0.9, width: 0.04 },
  serrated: { name: '鋸齒刃', length: 0.95, width: 0.045 },
  forked: { name: '雙叉刃', length: 0.95, width: 0.05 },
  crystal: { name: '結晶刃', length: 0.95, width: 0.05 },
};

export const GUARDS = {
  collar: { name: '環扣護手' },
  cross: { name: '十字護手' },
  disc: { name: '圓盤護手' },
  crescent: { name: '彎月護手' },
  wing: { name: '翼形護手' },
};

export const GRIPS = {
  leather: { name: '皮革纏柄', color: '#6b4429' },
  wood: { name: '木柄', color: '#8a5a36' },
  metal: { name: '金屬柄', color: null }, // null：用金屬的 fitting 色
};

export const POMMELS = {
  ball: { name: '圓球柄頭' },
  spike: { name: '尖錐柄頭' },
  ring: { name: '圓環柄頭' },
  gem: { name: '寶石柄頭' },
};

// 樸素與華麗的零件：稀有度越高，越常抽到華麗零件
const PLAIN = { guards: ['collar', 'cross', 'disc'], pommels: ['ball', 'spike'], grips: ['leather', 'wood'] };
const FANCY = { guards: ['crescent', 'wing', 'cross'], pommels: ['gem', 'ring'], grips: ['leather', 'metal'] };

/** 稀有度 → 華麗程度（0～1）：影響華麗零件、血槽、金色配件的機率 */
export const ORNATE = { common: 0, uncommon: 0.15, rare: 0.3, superior: 0.5, epic: 0.65, legendary: 0.8, mythic: 1 };

/** 每種武器底材的外觀規則：金屬與可能的劍身；fixed 為固定外觀（任務、BOSS 武器） */
export const WEAPON_BASE_LOOKS = {
  starter_sword: { fixed: { blade: 'straight', guard: 'cross', grip: 'leather', pommel: 'ball', metal: 'iron' } },
  iron_sword: { metal: 'iron', blades: ['straight', 'broad', 'leaf'] },
  knight_sword: { metal: 'steel', blades: ['straight', 'broad', 'rapier'] },
  copper_sword: { metal: 'copper', blades: ['leaf', 'saber', 'broad'] },
  iron_blade: { metal: 'darksteel', blades: ['straight', 'saber', 'serrated', 'rapier'] },
  steel_sword: { metal: 'steel', blades: ['straight', 'saber', 'forked'] },
  tower_sword: { metal: 'darksteel', blades: ['broad', 'serrated', 'straight'] },
  crystal_edge: { metal: 'crystal', blades: ['crystal', 'forked', 'rapier'] },
  moss_blade: { fixed: { blade: 'broad', guard: 'wing', grip: 'metal', pommel: 'gem', metal: 'mossstone', gem: '#5fd0c8', fuller: true } },
};
const DEFAULT_RULE = { metal: 'iron', blades: Object.keys(BLADES) };

/** 寶石顏色：跟稀有度走；神話是珍珠白（手上不做變色特效） */
function gemColor(rarity) {
  if (rarity === 'mythic') return '#f6ecff';
  return RARITY[rarity]?.color || '#5fb0ff';
}

/** 抽一把武器的外觀。rand 可傳入固定種子的亂數，讓同一把武器每次結果一樣 */
export function rollWeaponLook(baseKey, rarity = 'common', rand = Math.random) {
  const rule = WEAPON_BASE_LOOKS[baseKey] || DEFAULT_RULE;
  if (rule.fixed) return { ...rule.fixed };
  const o = ORNATE[rarity] ?? 0;
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const pool = (key) => (rand() < o ? FANCY[key] : PLAIN[key]);
  const look = {
    blade: pick(rule.blades),
    guard: pick(pool('guards')),
    grip: pick(pool('grips')),
    pommel: pick(pool('pommels')),
    metal: rule.metal,
    fuller: rand() < o, // 劍身中央的血槽
    gilded: rand() < o - 0.4, // 金色配件（極品以上才可能出現）
  };
  if (look.pommel === 'gem' || rarity === 'mythic') {
    look.pommel = 'gem';
    look.gem = gemColor(rarity);
  }
  return look;
}

/** 由字串產生固定亂數（舊存檔沒有 look 的武器用 uid 當種子，外觀才不會每次載入都變） */
export function seededRandom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 取得武器物品的外觀；舊物品沒有 look 時補上（之後存檔就會寫入） */
export function weaponLookOf(item) {
  if (!item) return WEAPON_BASE_LOOKS.starter_sword.fixed;
  if (!item.look) item.look = rollWeaponLook(item.key, item.rarity, seededRandom(item.uid || item.key || 'x'));
  return item.look;
}

/** 介面用的外觀描述，例如「精鐵・彎刀・翼形護手・寶石柄頭」 */
export function describeWeaponLook(look) {
  return [METALS[look.metal]?.name, BLADES[look.blade]?.name, GUARDS[look.guard]?.name, POMMELS[look.pommel]?.name].filter(Boolean).join('・');
}
