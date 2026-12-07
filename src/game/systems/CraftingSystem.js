import { WORLD } from '../../data/config.js';
import { MATERIALS, RARITY, CRAFT_BASES, craftItem } from '../../data/items.js';
import { CONSUMABLES } from '../../data/consumables.js';
import { RECIPES, SALVAGE } from '../../data/recipes.js';
import { CraftStation } from '../entities/CraftStation.js';

/**
 * 製作類生活技能：鍛造（鍛造台）、烹飪（營火鍋）、製藥（調藥桌），以及裝備分解。
 * 在設施前按 F 開啟製作介面（遊戲狀態 'craft'，遊戲暫停）。
 * - 鍛造：產出玩家製作的隨機詞條裝備，稀有度與數值受鍛造熟練度影響（data/items.js › craftItem）
 * - 烹飪：料理（data/consumables.js），料理效果時間受烹飪熟練度影響（ConsumableSystem）
 * - 製藥：藥劑，製藥熟練度越高越可能多做一份
 */
export class CraftingSystem {
  constructor(game) {
    this.game = game;
    this.stations = WORLD.stations.map(([type, pos]) => new CraftStation(game.scene, type, pos, game.world.obstacles));
    this.station = null; // 開啟中的設施
    this.lastResult = null; // { text, color }
  }

  update(dt) {
    for (const s of this.stations) s.update(dt);
  }

  open(station) {
    this.station = station;
    this.lastResult = null;
    this.game.openOverlay('craft');
  }

  close() {
    this.station = null;
  }

  /** 製作一次；成功回傳 true */
  craft(recipeId) {
    const g = this.game;
    const r = RECIPES.find((x) => x.id === recipeId);
    if (!r || !this.station || r.station !== this.station.typeId) return false;
    const skill = this.station.cfg.skill;
    const lv = g.proficiency.level(skill);
    if (lv < r.level || !g.char.hasMaterials(r.inputs)) return false;
    if (r.output.equip && g.char.bagFull) {
      this.lastResult = { text: '背包滿了，先整理一下背包吧。', color: '#ff9a8a' };
      g.emitHud();
      return false;
    }

    for (const [id, n] of Object.entries(r.inputs)) g.char.useMaterial(id, n);

    if (r.output.equip) {
      const item = craftItem(r.output.equip, lv);
      g.progression.giveItem(item);
      const rr = RARITY[item.rarity];
      this.lastResult = { text: `鍛造完成：【${rr.name}】${item.name}`, color: rr.color, rainbow: !!rr.rainbow };
      if (item.rarity === 'legendary') g.effects.banner('傳說級裝備誕生！', 'victory', 2);
    } else {
      const c = CONSUMABLES[r.output.consumable];
      let n = r.output.n || 1;
      if (skill === 'alchemy' && Math.random() < g.proficiency.alchemyBonusChance()) n++;
      g.char.addConsumable(r.output.consumable, n);
      if (!g.char.quickItem) g.char.quickItem = r.output.consumable;
      this.lastResult = { text: `製作完成：${c.name} ×${n}${n > (r.output.n || 1) ? '（多做了一份！）' : ''}`, color: c.color };
      g.audio.heal();
    }
    g.proficiency.gain(skill, r.xp);
    g.events.emit('materialsChanged');
    g.events.emit('progress');
    g.emitHud();
    return true;
  }

  /** 分解裝備，回收材料（背包介面呼叫） */
  salvage(uid) {
    const g = this.game;
    const item = g.char.inventory.find((i) => i.uid === uid);
    if (!item || RARITY[item.rarity]?.rainbow) return false; // 神話武器不能分解
    if (!g.char.discard(uid)) return false;
    const parts = [];
    for (const [id, n] of Object.entries(SALVAGE[item.rarity] || {})) {
      g.char.addMaterial(id, n);
      parts.push(`${MATERIALS[id].name} ×${n}`);
    }
    g.effects.toast(`分解 ${item.name}：${parts.join('、')}`, '#e0975e');
    g.audio.block();
    g.events.emit('materialsChanged');
    g.events.emit('progress');
    g.emitHud();
    return true;
  }

  /** 分解可得的材料文字（介面用） */
  salvagePreview(rarity) {
    return Object.entries(SALVAGE[rarity] || {})
      .map(([id, n]) => `${MATERIALS[id].name} ×${n}`)
      .join('、');
  }

  /** 製作介面的快照 */
  snapshot() {
    const g = this.game;
    const st = this.station;
    if (!st) return null;
    const skill = st.cfg.skill;
    const lv = g.proficiency.level(skill);
    const recipes = RECIPES.filter((r) => r.station === st.typeId).map((r) => {
      const inputs = Object.entries(r.inputs).map(([id, need]) => ({ id, name: MATERIALS[id].name, color: MATERIALS[id].color, need, have: g.char.materials[id] || 0 }));
      const out = r.output.equip
        ? { name: CRAFT_BASES[r.output.equip].name, desc: '隨機詞條裝備，鍛造熟練度越高越容易出高稀有度', color: '#e7eef8', base: CRAFT_BASES[r.output.equip] }
        : { name: `${CONSUMABLES[r.output.consumable].name} ×${r.output.n || 1}`, desc: CONSUMABLES[r.output.consumable].desc, color: CONSUMABLES[r.output.consumable].color };
      const locked = lv < r.level;
      return { id: r.id, level: r.level, xp: r.xp, inputs, out, locked, canCraft: !locked && inputs.every((i) => i.have >= i.need) };
    });
    const prof = g.proficiency.list().find((p) => p.id === skill);
    return { name: st.name, verb: st.cfg.verb, skill: prof, recipes, result: this.lastResult };
  }
}
