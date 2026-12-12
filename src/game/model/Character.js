import { BASE_STATS, LEVEL_GROWTH, LEVEL, ATTRIBUTES, START_POTIONS, BAG_SIZE } from '../../data/progression.js';
import { makeUnique } from '../../data/items.js';
import { PROFICIENCY, PROF_LEVEL } from '../../data/lifeskills.js';

const freshSkills = () => Object.fromEntries(Object.keys(PROFICIENCY).map((id) => [id, { lv: 1, xp: 0 }]));

/** 角色的成長資料：等級、屬性點、裝備、背包、材料、消耗品、熟練度。可存檔。 */
export class Character {
  constructor() {
    this.reset();
  }

  reset() {
    this.name = '';
    this.level = 1;
    this.exp = 0;
    this.points = 0;
    this.attrs = Object.fromEntries(ATTRIBUTES.map((a) => [a.id, 0]));
    this.equipment = { weapon: makeUnique('starter_sword'), armor: null, accessory: null };
    this.inventory = [];
    this.materials = {};
    this.potionsMax = START_POTIONS;
    this.consumables = {};
    this.quickItem = null; // 快捷欄 Q 的消耗品 id；null 代表回復藥水
    this.skills = freshSkills();
    this.flags = {};
    this.recalc();
  }

  /**
   * 重新計算能力值。mods 為暫時效果（料理、藥劑），不存檔：
   * { stats: { def: 12, ... }, atkPct: 0.15 }
   */
  recalc(mods = this.mods) {
    this.mods = mods || null;
    const s = { ...BASE_STATS };
    for (const [k, v] of Object.entries(LEVEL_GROWTH)) s[k] += v * (this.level - 1);
    for (const a of ATTRIBUTES) {
      for (const [k, v] of Object.entries(a.per)) s[k] += v * this.attrs[a.id];
    }
    for (const item of Object.values(this.equipment)) {
      if (!item) continue;
      for (const [k, v] of Object.entries(item.stats)) s[k] += v;
    }
    if (this.mods) {
      for (const [k, v] of Object.entries(this.mods.stats || {})) s[k] += v;
      if (this.mods.atkPct) s.atk = Math.round(s.atk * (1 + this.mods.atkPct));
    }
    this.stats = s;
  }

  get expToNext() {
    return LEVEL.expToNext(this.level);
  }

  /** 回傳升了幾級 */
  addExp(n) {
    if (this.level >= LEVEL.max) return 0;
    this.exp += n;
    let gained = 0;
    while (this.level < LEVEL.max && this.exp >= this.expToNext) {
      this.exp -= this.expToNext;
      this.level++;
      this.points += LEVEL.pointsPerLevel;
      gained++;
    }
    if (this.level >= LEVEL.max) this.exp = 0;
    if (gained) this.recalc();
    return gained;
  }

  allocate(id) {
    if (this.points <= 0 || !(id in this.attrs)) return false;
    this.attrs[id]++;
    this.points--;
    this.recalc();
    return true;
  }

  get bagFull() {
    return this.inventory.length >= BAG_SIZE;
  }

  addItem(item) {
    if (this.bagFull) return false;
    this.inventory.push(item);
    return true;
  }

  equip(uid) {
    const idx = this.inventory.findIndex((i) => i.uid === uid);
    if (idx < 0) return false;
    const item = this.inventory[idx];
    const prev = this.equipment[item.slot];
    this.equipment[item.slot] = item;
    this.inventory.splice(idx, 1);
    if (prev) this.inventory.splice(idx, 0, prev);
    this.recalc();
    return true;
  }

  unequip(slot) {
    const item = this.equipment[slot];
    if (!item || this.bagFull) return false;
    this.equipment[slot] = null;
    this.inventory.push(item);
    this.recalc();
    return true;
  }

  discard(uid) {
    const idx = this.inventory.findIndex((i) => i.uid === uid);
    if (idx < 0) return false;
    this.inventory.splice(idx, 1);
    return true;
  }

  addMaterial(id, n = 1) {
    this.materials[id] = (this.materials[id] || 0) + n;
  }

  useMaterial(id, n) {
    if ((this.materials[id] || 0) < n) return false;
    this.materials[id] -= n;
    return true;
  }

  hasMaterials(inputs) {
    return Object.entries(inputs).every(([id, n]) => (this.materials[id] || 0) >= n);
  }

  // ---------- 消耗品 ----------
  addConsumable(id, n = 1) {
    this.consumables[id] = (this.consumables[id] || 0) + n;
  }

  takeConsumable(id) {
    if (!this.consumables[id]) return false;
    this.consumables[id]--;
    return true;
  }

  // ---------- 熟練度 ----------
  skillLevel(id) {
    return this.skills[id]?.lv ?? 1;
  }

  /** 增加熟練度，回傳升了幾級 */
  addSkillXp(id, n) {
    const s = this.skills[id];
    if (!s || s.lv >= PROF_LEVEL.max) return 0;
    s.xp += n;
    let gained = 0;
    while (s.lv < PROF_LEVEL.max && s.xp >= PROF_LEVEL.xpToNext(s.lv)) {
      s.xp -= PROF_LEVEL.xpToNext(s.lv);
      s.lv++;
      gained++;
    }
    if (s.lv >= PROF_LEVEL.max) s.xp = 0;
    return gained;
  }

  serialize() {
    const { name, level, exp, points, attrs, equipment, inventory, materials, potionsMax, consumables, quickItem, skills, flags } = this;
    return { name, level, exp, points, attrs, equipment, inventory, materials, potionsMax, consumables, quickItem, skills, flags };
  }

  load(d) {
    this.reset();
    if (!d) return;
    this.name = d.name ?? '';
    this.level = d.level ?? 1;
    this.exp = d.exp ?? 0;
    this.points = d.points ?? 0;
    this.attrs = { ...this.attrs, ...d.attrs };
    this.equipment = { ...this.equipment, ...d.equipment };
    this.inventory = d.inventory ?? [];
    this.materials = d.materials ?? {};
    // 舊存檔：史萊姆凝膠改為野豬獸脂
    if (this.materials.gel) {
      this.materials.tallow = (this.materials.tallow || 0) + this.materials.gel;
      delete this.materials.gel;
    }
    this.potionsMax = d.potionsMax ?? START_POTIONS;
    this.consumables = d.consumables ?? {};
    this.quickItem = d.quickItem ?? null;
    for (const [id, v] of Object.entries(d.skills ?? {})) if (this.skills[id]) this.skills[id] = { ...v };
    this.flags = d.flags ?? {};
    this.recalc();
  }
}
