import { BASE_STATS, LEVEL_GROWTH, LEVEL, ATTRIBUTES, START_POTIONS, BAG_SIZE } from '../../data/progression.js';
import { makeUnique, EQUIP_SLOTS, ACC_SLOTS, ACC_KINDS, accKind } from '../../data/items.js';
import { START_COL } from '../../data/economy.js';

const emptyEquipment = () => Object.fromEntries(EQUIP_SLOTS.map((s) => [s, null]));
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
    this.equipment = { ...emptyEquipment(), weapon: makeUnique('starter_sword') };
    this.col = START_COL;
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

  get bagFull() {
    return this.inventory.length >= BAG_SIZE;
  }

  addItem(item) {
    if (this.bagFull) return false;
    this.inventory.push(item);
    return true;
  }

  /** 某種飾品目前戴了幾個（except：不算這一格） */
  accCount(kind, except = null) {
    return ACC_SLOTS.filter((s) => s !== except && this.equipment[s] && accKind(this.equipment[s]) === kind).length;
  }

  /**
   * 飾品要放哪一格：指定格子就檢查上限；沒指定時，該種類已達上限就換掉同種的第一個，否則放第一個空格。
   * 回傳格子 id，或錯誤訊息 { error }
   */
  accTarget(item, target) {
    const kind = accKind(item);
    const k = ACC_KINDS[kind];
    if (target) {
      if (!ACC_SLOTS.includes(target)) return { error: '這一格不能放飾品' };
      if (this.accCount(kind, target) >= k.max) return { error: `${k.name}最多只能戴 ${k.max} 個` };
      return target;
    }
    if (this.accCount(kind) >= k.max) return ACC_SLOTS.find((s) => this.equipment[s] && accKind(this.equipment[s]) === kind);
    const empty = ACC_SLOTS.find((s) => !this.equipment[s]);
    return empty || { error: '飾品欄已滿（最多 5 個），請先卸下一個飾品' };
  }

  /** 從背包裝備；target 為飾品格（可省略）。成功回傳 true，失敗回傳錯誤訊息字串 */
  equip(uid, target = null) {
    const idx = this.inventory.findIndex((i) => i.uid === uid);
    if (idx < 0) return '找不到這件裝備';
    const item = this.inventory[idx];
    let slot = item.slot;
    if (item.slot === 'accessory') {
      const t = this.accTarget(item, target);
      if (t.error) return t.error;
      slot = t;
    }
    const prev = this.equipment[slot];
    this.equipment[slot] = item;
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
    const { name, level, exp, points, attrs, equipment, inventory, materials, potionsMax, consumables, quickItem, skills, flags, col } = this;
    return { name, level, exp, points, attrs, equipment, inventory, materials, potionsMax, consumables, quickItem, skills, flags, col };
  }

  load(d) {
    this.reset();
    if (!d) return;
    this.name = d.name ?? '';
    this.level = d.level ?? 1;
    this.exp = d.exp ?? 0;
    this.points = d.points ?? 0;
    this.attrs = { ...this.attrs, ...d.attrs };
    // 舊存檔：只有一格飾品（accessory）→ 放到第一個飾品格
    const eq = { ...d.equipment };
    if ('accessory' in eq) {
      eq.acc0 = eq.acc0 || eq.accessory;
      delete eq.accessory;
    }
    this.equipment = { ...emptyEquipment(), ...eq };
    this.col = d.col ?? START_COL;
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
