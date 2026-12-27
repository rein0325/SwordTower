import { rollWeaponLook } from './weaponLooks.js';

// 裝備與材料資料
// 規則（企畫書 9.2）：任務、寶箱、BOSS 給固定詞條；野外怪物與玩家製作為隨機詞條。
// 稀有度七級：普通(白) → 優秀(綠) → 精良(藍) → 極品(黃) → 史詩(紫) → 傳說(紅) → 神話(彩虹變色)
// 傳說的掉落權重為 0：只能由玩家鍛造取得（企畫書 9.2），玩家鍛造的上限就是傳說。
// 神話：全遊戲只有 14 把固定的神話武器（之後在 UNIQUE_ITEMS 逐一設計），不會隨機掉落，也鍛造不出來。
// rainbow: true 的稀有度在介面上會循環變色（styles/ › .rainbow-text / .rainbow-border），color 只是備用色。

export const RARITY = {
  common: { name: '普通', color: '#e8ecf2', mult: 1, affixes: 0, weight: 52 },
  uncommon: { name: '優秀', color: '#6fe07a', mult: 1.12, affixes: 1, weight: 30 },
  rare: { name: '精良', color: '#5fb0ff', mult: 1.25, affixes: 2, weight: 12 },
  superior: { name: '極品', color: '#ffd84d', mult: 1.4, affixes: 3, weight: 4.5 },
  epic: { name: '史詩', color: '#c77dff', mult: 1.55, affixes: 3, weight: 1.5 },
  legendary: { name: '傳說', color: '#ff5a4d', mult: 1.75, affixes: 4, weight: 0 },
  mythic: { name: '神話', color: '#ff7ad9', mult: 2, affixes: 5, weight: 0, rainbow: true },
};
export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'superior', 'epic', 'legendary', 'mythic'];

/** 介面用：彩虹稀有度要加的 class（kind：'text' 或 'border'） */
export function rarityClass(rarity, kind = 'text') {
  return RARITY[rarity]?.rainbow ? `rainbow-${kind}` : '';
}

// 裝備欄（共 11 格）：武器 1 ＋ 防具 5（固定部位）＋ 飾品 5（耳環、戒指、手環、項鍊混放，各有上限）
// 防具的身體部位沿用舊的 slot id 'armor'。
export const SLOT_NAMES = { weapon: '武器', offhand: '副手', head: '頭部', armor: '身體', legs: '褲子', feet: '鞋子', hands: '手套', accessory: '飾品' };
export const ARMOR_SLOTS = ['head', 'armor', 'legs', 'feet', 'hands'];
export const ACC_SLOTS = ['acc0', 'acc1', 'acc2', 'acc3', 'acc4'];
export const EQUIP_SLOTS = ['weapon', 'offhand', ...ARMOR_SLOTS, ...ACC_SLOTS];
export const ACC_KINDS = {
  earring: { name: '耳環', max: 2 },
  ring: { name: '戒指', max: 2 },
  bracelet: { name: '手環', max: 2 },
  necklace: { name: '項鍊', max: 1 },
};
/** 飾品種類：底材上的 kind；舊存檔沒有 kind 時查底材，查不到就算項鍊 */
export function accKind(item) {
  return item.kind || BASES.find((b) => b.id === item.key)?.kind || CRAFT_BASES[item.key]?.kind || UNIQUE_ITEMS[item.key]?.kind || 'necklace';
}
/** 裝備欄位的顯示名稱（飾品顯示種類） */
export function slotLabel(item) {
  return item.slot === 'accessory' ? ACC_KINDS[accKind(item)].name : SLOT_NAMES[item.slot];
}

export const STATS = {
  hp: { name: '生命上限' },
  atk: { name: '攻擊力' },
  def: { name: '防禦力' },
  crit: { name: '暴擊率', pct: true },
  critDmg: { name: '暴擊傷害', pct: true },
  aspd: { name: '攻擊速度', pct: true },
  stamina: { name: '耐力上限' },
};
export const STAT_ORDER = ['hp', 'atk', 'def', 'crit', 'critDmg', 'aspd', 'stamina'];

export function formatStat(stat, v) {
  if (STATS[stat]?.pct) return `${+(v * 100).toFixed(1)}%`;
  return `${Math.round(v)}`;
}

// 隨機裝備的底材
export const BASES = [
  { id: 'iron_sword', slot: 'weapon', name: '鐵製單手劍', level: 1, stats: { atk: 6 } },
  { id: 'knight_sword', slot: 'weapon', name: '騎士長劍', level: 3, stats: { atk: 11 } },
  { id: 'leather_coat', slot: 'armor', name: '皮革外套', level: 1, stats: { def: 5, hp: 10 } },
  { id: 'chain_coat', slot: 'armor', name: '鎖子甲外衣', level: 3, stats: { def: 10, hp: 22 } },
  { id: 'leather_cap', slot: 'head', name: '皮革帽', level: 1, stats: { def: 3, hp: 6 } },
  { id: 'iron_helm', slot: 'head', name: '鐵盔', level: 3, stats: { def: 6, hp: 12 } },
  { id: 'cloth_pants', slot: 'legs', name: '旅人布褲', level: 1, stats: { def: 3, stamina: 5 } },
  { id: 'chain_greaves', slot: 'legs', name: '鎖子護腿', level: 3, stats: { def: 6, hp: 10 } },
  { id: 'leather_boots', slot: 'feet', name: '皮靴', level: 1, stats: { def: 2, stamina: 8 } },
  { id: 'iron_boots', slot: 'feet', name: '鐵靴', level: 3, stats: { def: 5, hp: 8 } },
  { id: 'leather_gloves', slot: 'hands', name: '皮手套', level: 1, stats: { def: 2, crit: 0.02 } },
  { id: 'iron_gauntlets', slot: 'hands', name: '鐵護手', level: 3, stats: { def: 4, atk: 2 } },
  { id: 'wood_buckler', slot: 'offhand', name: '木製圓盾', level: 1, stats: { def: 3, hp: 8 } },
  { id: 'iron_kite', slot: 'offhand', name: '鐵製鳶盾', level: 3, stats: { def: 7, hp: 14 } },
  { id: 'copper_ring', slot: 'accessory', kind: 'ring', name: '銅戒指', level: 1, stats: { crit: 0.03 } },
  { id: 'bone_bracelet', slot: 'accessory', kind: 'bracelet', name: '獸骨手環', level: 1, stats: { atk: 2 } },
  { id: 'hunter_charm', slot: 'accessory', kind: 'earring', name: '獵人耳飾', level: 2, stats: { critDmg: 0.15 } },
  { id: 'green_pendant', slot: 'accessory', kind: 'necklace', name: '翠綠墜飾', level: 3, stats: { hp: 25, stamina: 10 } },
  { id: 'silver_ring', slot: 'accessory', kind: 'ring', name: '銀戒指', level: 3, stats: { critDmg: 0.12 } },
  // Lv 6：礦坑、高地
  { id: 'steel_sword', slot: 'weapon', name: '鋼刃長劍', level: 6, stats: { atk: 17 } },
  { id: 'steel_plate', slot: 'armor', name: '鋼製胸甲', level: 6, stats: { def: 15, hp: 36 } },
  { id: 'steel_helm', slot: 'head', name: '鋼盔', level: 6, stats: { def: 9, hp: 18 } },
  { id: 'steel_greaves', slot: 'legs', name: '鋼片護腿', level: 6, stats: { def: 9, hp: 16 } },
  { id: 'steel_boots', slot: 'feet', name: '鋼靴', level: 6, stats: { def: 7, hp: 12 } },
  { id: 'steel_gauntlets', slot: 'hands', name: '鋼護手', level: 6, stats: { def: 6, atk: 4 } },
  { id: 'steel_kite', slot: 'offhand', name: '鋼製鳶盾', level: 6, stats: { def: 10, hp: 24 } },
  { id: 'amber_ring', slot: 'accessory', kind: 'ring', name: '琥珀戒指', level: 6, stats: { atk: 4, crit: 0.03 } },
  { id: 'wolf_necklace', slot: 'accessory', kind: 'necklace', name: '灰鬃牙鍊', level: 6, stats: { atk: 5, critDmg: 0.12 } },
  // Lv 10：高塔
  { id: 'tower_sword', slot: 'weapon', name: '塔衛長劍', level: 10, stats: { atk: 25 } },
  { id: 'tower_plate', slot: 'armor', name: '塔衛重鎧', level: 10, stats: { def: 21, hp: 56 } },
  { id: 'tower_helm', slot: 'head', name: '塔衛頭盔', level: 10, stats: { def: 13, hp: 28 } },
  { id: 'tower_greaves', slot: 'legs', name: '塔衛護腿', level: 10, stats: { def: 13, hp: 26 } },
  { id: 'tower_boots', slot: 'feet', name: '塔衛戰靴', level: 10, stats: { def: 10, stamina: 14 } },
  { id: 'tower_gauntlets', slot: 'hands', name: '塔衛護手', level: 10, stats: { def: 9, atk: 6 } },
  { id: 'tower_shield', slot: 'offhand', name: '塔衛大盾', level: 10, stats: { def: 15, hp: 40 } },
  { id: 'moon_earring', slot: 'accessory', kind: 'earring', name: '月光耳墜', level: 10, stats: { crit: 0.05, critDmg: 0.15 } },
];

// 鍛造專用底材（不會從怪物身上掉落），配方在 data/recipes.js
export const CRAFT_BASES = {
  copper_sword: { slot: 'weapon', name: '銅刃單手劍', stats: { atk: 8 } },
  copper_mail: { slot: 'armor', name: '銅片護甲', stats: { def: 7, hp: 15 } },
  iron_blade: { slot: 'weapon', name: '精鐵單手劍', stats: { atk: 14 } },
  iron_plate: { slot: 'armor', name: '精鐵胸甲', stats: { def: 13, hp: 30 } },
  copper_helm: { slot: 'head', name: '銅盔', stats: { def: 4, hp: 8 } },
  copper_greaves: { slot: 'legs', name: '銅片護腿', stats: { def: 4, hp: 8 } },
  pelt_boots: { slot: 'feet', name: '狼皮靴', stats: { def: 3, stamina: 10 } },
  pelt_gloves: { slot: 'hands', name: '狼皮手套', stats: { def: 2, crit: 0.02 } },
  fang_earring: { slot: 'accessory', kind: 'earring', name: '狼牙耳環', stats: { critDmg: 0.1 } },
  crystal_charm: { slot: 'accessory', kind: 'bracelet', name: '魔晶手環', stats: { crit: 0.05, critDmg: 0.2 } },
  crystal_edge: { slot: 'weapon', name: '魔晶之刃', stats: { atk: 22, crit: 0.03 } },
};

// 隨機詞條池
export const AFFIXES = [
  { stat: 'atk', min: 2, max: 6 },
  { stat: 'def', min: 2, max: 6 },
  { stat: 'hp', min: 8, max: 25 },
  { stat: 'crit', min: 0.02, max: 0.06 },
  { stat: 'critDmg', min: 0.1, max: 0.3 },
  { stat: 'aspd', min: 0.03, max: 0.08 },
  { stat: 'stamina', min: 8, max: 20 },
];

// 固定詞條的特殊裝備（任務、BOSS）
export const UNIQUE_ITEMS = {
  starter_sword: { name: '練習用單手劍', slot: 'weapon', rarity: 'common', stats: { atk: 3 }, desc: '公會借給新手冒險者的劍。' },
  guide_coat: { name: '嚮導的旅行外套', slot: 'armor', rarity: 'rare', stats: { def: 9, hp: 30, stamina: 10 }, desc: '嚮導艾琳年輕時穿過的外套，口袋裡還有一張舊地圖。' },
  wind_charm: { name: '疾風護符', slot: 'accessory', kind: 'necklace', rarity: 'rare', stats: { aspd: 0.1, crit: 0.04 }, desc: '掛在身上時，揮劍好像變輕了。' },
  rustfang: { name: '鏽牙', slot: 'weapon', rarity: 'legendary', stats: { atk: 46, crit: 0.08, critDmg: 0.45, hp: 60 }, desc: '鏽牙領主葛倫多的鋸齒大刀重新鍛打而成，刀背的鏽紋怎麼磨都磨不掉。' },
  moss_blade: { name: '苔岩之刃', slot: 'weapon', rarity: 'epic', stats: { atk: 24, crit: 0.06, critDmg: 0.3 }, desc: '以守衛核心碎片製成的劍，劍身是帶著苔紋的翠綠岩石。' },
};

export const MATERIALS = {
  // 怪物掉落
  tallow: { name: '野豬獸脂', color: '#f0d9a8', desc: '熬過的野豬油脂，是藥膏的基底，也能保養護甲皮革。' },
  shard: { name: '岩甲碎片', color: '#d8c39a', desc: '從岩甲野豬背上剝落的硬甲，可以用來鍛造胸甲。' },
  fang: { name: '狼牙', color: '#f3ead8', desc: '野狼的尖牙，磨利後可以鑲在武器上。' },
  pelt: { name: '狼皮', color: '#9a8f82', desc: '厚實的狼皮，能做成保暖的皮甲。' },
  badge: { name: '狗頭人徽章', color: '#e0b23a', desc: '狗頭人身上別著的銅徽章，似乎代表牠們的階級。' },
  // 採集
  herb: { name: '藥草', color: '#8fdc6a', desc: '常見的藥草，製藥和料理的基本材料。' },
  berry: { name: '野莓', color: '#ff7fa8', desc: '酸甜的野莓，可以做成派。' },
  moonleaf: { name: '月光草', color: '#c9b8ff', desc: '葉脈會發光的稀有藥草（採集 Lv 3 起可取得）。' },
  // 挖礦
  copper: { name: '銅礦石', color: '#e0975e', desc: '鍛造入門用的礦石。' },
  iron: { name: '鐵礦石', color: '#b9c3cf', desc: '堅固的礦石（挖礦 Lv 2 起可取得）。' },
  crystal: { name: '魔晶石', color: '#7fd8ff', desc: '蘊含魔力的結晶（挖礦 Lv 4 起可取得）。' },
  // 釣魚
  fish: { name: '河魚', color: '#9fc7e8', desc: '池塘裡的普通魚，烤來吃就很好吃。' },
  silverfish: { name: '銀鱗魚', color: '#e6f3ff', desc: '鱗片閃著銀光的魚（釣魚 Lv 3 起可釣到）。' },
};

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function makeUnique(id) {
  const u = UNIQUE_ITEMS[id];
  const item = { uid: uid(), key: id, name: u.name, slot: u.slot, rarity: u.rarity, stats: { ...u.stats }, desc: u.desc, fixed: true };
  if (u.kind) item.kind = u.kind;
  if (u.slot === 'weapon') item.look = rollWeaponLook(id, u.rarity);
  return item;
}

/** weights：{ 稀有度: 權重 }，沒給就用 RARITY 的掉落權重 */
function pickRarity(minRarity, weights) {
  const w = (r) => (weights ? weights[r] || 0 : RARITY[r].weight);
  const pool = RARITY_ORDER.slice(RARITY_ORDER.indexOf(minRarity || 'common')).filter((r) => w(r) > 0);
  const total = pool.reduce((s, r) => s + w(r), 0);
  let roll = Math.random() * total;
  for (const r of pool) {
    roll -= w(r);
    if (roll <= 0) return r;
  }
  return pool[pool.length - 1];
}

const roundStat = (stat, v) => (STATS[stat].pct ? Math.round(v * 1000) / 1000 : Math.round(v));

/** 底材 × 稀有度 × 品質，再加上隨機詞條 */
function buildRandomItem(key, base, rarity, quality = 1) {
  const r = RARITY[rarity];
  const stats = {};
  for (const [k, v] of Object.entries(base.stats)) stats[k] = roundStat(k, v * r.mult * quality * (0.9 + Math.random() * 0.2));
  const pool = AFFIXES.filter((a) => !(a.stat in base.stats));
  for (let i = 0; i < r.affixes && pool.length; i++) {
    const a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    stats[a.stat] = roundStat(a.stat, (a.min + Math.random() * (a.max - a.min)) * quality);
  }
  const item = { uid: uid(), key, name: base.name, slot: base.slot, rarity, stats, fixed: false };
  if (base.kind) item.kind = base.kind;
  // 武器在誕生時就決定外觀（data/weaponLooks.js），之後跟著存檔
  if (base.slot === 'weapon') item.look = rollWeaponLook(key, rarity);
  return item;
}

/** 依怪物等級產生一件隨機詞條裝備 */
export function rollItem(level, minRarity) {
  const bases = BASES.filter((b) => b.level <= level + 1 && b.level >= level - 6); // 高等怪不再掉新手裝備
  const base = bases[Math.floor(Math.random() * bases.length)];
  return buildRandomItem(base.id, base, pickRarity(minRarity));
}

/** 鍛造熟練度（最高 Lv 10）對應的稀有度權重：等級越高，好東西越多；Lv 6 起有機會出傳說（鍛造上限） */
export function craftRarityWeights(lv) {
  return {
    common: Math.max(5, 50 - lv * 5),
    uncommon: 32,
    rare: 10 + lv * 3,
    superior: 3 + lv * 2,
    epic: 1 + lv * 1.2,
    legendary: lv >= 6 ? (lv - 5) * 1.5 : 0,
  };
}

/** 鍛造一件裝備：稀有度與數值品質都受鍛造熟練度影響 */
export function craftItem(baseId, forgingLevel) {
  const base = CRAFT_BASES[baseId];
  const rarity = pickRarity('common', craftRarityWeights(forgingLevel));
  const quality = 0.95 + forgingLevel * 0.02;
  return { ...buildRandomItem(baseId, base, rarity, quality), crafted: true };
}
