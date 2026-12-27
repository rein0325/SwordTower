import * as THREE from 'three';
import { CONSUMABLES, CONSUMABLE_USE_COOLDOWN } from '../../../data/consumables.js';

/**
 * 使用消耗品（料理、藥劑）：回血、加上持續效果，以及快捷欄（Q）。
 * 數量存在 game.char.consumables，持續效果交給 BuffSystem。
 */
export class ConsumableSystem {
  constructor(game) {
    this.game = game;
    this.cooldown = 0;
  }

  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
  }

  /** 使用一個消耗品；成功回傳 true */
  use(id) {
    const g = this.game;
    const def = CONSUMABLES[id];
    const p = g.player;
    if (!def || p.dead || !g.char.takeConsumable(id)) return false;

    let heal = def.heal || 0;
    if (def.healPct) heal += p.stats.hp * def.healPct;
    if (heal) {
      const real = Math.min(heal, p.stats.hp - p.hp);
      p.hp += real;
      g.effects.damageNumber(new THREE.Vector3(p.pos.x, p.pos.y + 2.1, p.pos.z), `+${Math.round(real)}`, 'heal');
    }
    if (def.buff) {
      const mult = def.kind === 'food' ? g.proficiency.foodDurationMult() : 1;
      g.buffs.add(def.buff, mult, def.color);
    }
    g.effects.sparks(new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z), def.color, 16, 3);
    g.effects.toast(`使用了 ${def.name}`, def.color);
    g.audio.heal();
    g.events.emit('progress');
    g.emitHud();
    return true;
  }

  /** 快捷鍵 Q：快捷欄放料理／藥劑時使用它（放回復藥水時由 Player 處理） */
  useQuick() {
    const g = this.game;
    const id = g.char.quickItem;
    if (this.cooldown > 0 || !id) return false;
    if (!g.char.consumables[id]) {
      g.effects.toast(`${CONSUMABLES[id].name} 用完了`, '#aab6c8');
      this.cooldown = CONSUMABLE_USE_COOLDOWN;
      return false;
    }
    this.cooldown = CONSUMABLE_USE_COOLDOWN;
    return this.use(id);
  }

  setQuick(id) {
    this.game.char.quickItem = id;
    this.game.events.emit('progress');
    this.game.emitHud();
  }

  /** 背包介面用 */
  list() {
    const c = this.game.char;
    return Object.entries(c.consumables)
      .filter(([, n]) => n > 0)
      .map(([id, n]) => ({ id, n, ...CONSUMABLES[id], quick: c.quickItem === id }));
  }
}
