import * as THREE from 'three';
import { BOSS } from '../../../data/config.js';
import { RARITY, MATERIALS, rollItem, makeUnique } from '../../../data/items.js';
import { weaponLookOf } from '../../../data/weaponLooks.js';
import { armorLookOf } from '../../../data/gearLooks.js';
import { LEVEL } from '../../../data/progression.js';
import { CURRENCY, killCol } from '../../../data/economy.js';

/**
 * 角色成長：經驗與升級、擊殺掉落（材料／裝備）、撿取、能力值套用、
 * 以及角色面板的操作（配點、裝備、卸下、丟棄）。
 * 資料本身存在 game.char（model/Character.js）。
 */
export class ProgressionSystem {
  constructor(game) {
    this.game = game;
    game.events.on('enemyKilled', (e) => this.onEnemyKilled(e));
  }

  get char() {
    return this.game.char;
  }

  // ---------- 擊殺獎勵 ----------
  onEnemyKilled(e) {
    const g = this.game;
    const cfg = e.cfg;
    if (!e.isBoss) g.stats.kills++;
    this.gainExp(cfg.exp);
    this.addCol(killCol(cfg.level, e.isBoss));

    for (const m of cfg.drops?.materials || []) {
      if (Math.random() < m.chance) {
        this.char.addMaterial(m.id, 1);
        g.effects.toast(`獲得 ${MATERIALS[m.id].name} ×1`, MATERIALS[m.id].color);
      }
    }

    // 野外怪物：隨機詞條
    if (!e.isBoss && Math.random() < (cfg.drops?.itemChance || 0)) {
      g.loot.spawn(e.pos, rollItem(cfg.level));
    }

    // BOSS：首殺掉落固定詞條武器，之後掉落精良（rare）以上的隨機裝備
    if (e.isBoss) {
      const first = !this.char.flags[cfg.flag];
      this.char.flags[cfg.flag] = true;
      g.loot.spawn(e.pos, first ? makeUnique(cfg.firstKillDrop) : rollItem(cfg.level, 'rare'));
      if (first) g.events.emit(cfg.firstKillEvent, e);
      else g.effects.banner('樓層守衛 擊破！', 'victory', 1.8);
    }
    g.events.emit('progress');
  }

  // ---------- 經驗 ----------
  /** 回傳升了幾級 */
  gainExp(n) {
    const g = this.game;
    const gained = this.char.addExp(n);
    g.effects.toast(`經驗值 +${n}`, '#9fd4ff');
    if (!gained) return 0;

    this.applyStats();
    g.player.hp = this.char.stats.hp;
    g.player.stamina = this.char.stats.stamina;
    g.effects.banner(`等級提升！ Lv ${this.char.level}`, 'parry', 1.6);
    g.effects.ring(g.player.pos, '#ffe27a', 3, 0.6);
    g.effects.sparks(new THREE.Vector3(g.player.pos.x, g.player.pos.y + 1, g.player.pos.z), '#ffe27a', 30, 5);
    g.effects.toast(`屬性點 +${gained * LEVEL.pointsPerLevel}，按 Tab 開啟角色面板分配`, '#ffe27a');
    g.audio.victory();
    g.events.emit('levelUp', { level: this.char.level, gained });
    return gained;
  }

  // ---------- 金錢 ----------
  addCol(n, silent = false) {
    if (!n) return;
    this.char.col += n;
    if (!silent) this.game.effects.toast(`${n > 0 ? '+' : ''}${n} ${CURRENCY}`, '#ffd76a');
  }

  // ---------- 物品 ----------
  /** 撿取物品；背包滿了回傳 false */
  pickUpItem(item) {
    const g = this.game;
    if (!this.char.addItem(item)) return false;
    const r = RARITY[item.rarity];
    g.effects.toast(`獲得【${r.name}】${item.name}`, r.color, r.rainbow);
    g.audio.heal();
    g.events.emit('progress');
    return true;
  }

  /** 給予物品，背包滿了就掉在玩家腳邊 */
  giveItem(item) {
    if (!this.pickUpItem(item)) this.game.loot.spawn(this.game.player.pos, item);
  }

  /** 重新計算能力值並套用到玩家（血量上限、手上武器外觀） */
  applyStats() {
    const p = this.game.player;
    this.char.recalc();
    const s = this.char.stats;
    p.stats = s;
    p.hp = Math.min(p.hp, s.hp);
    p.stamina = Math.min(p.stamina, s.stamina);
    // 手上武器、身上防具換成裝備的外觀（沒有特效，只換造型）
    const eq = this.char.equipment;
    p.setGearLooks(weaponLookOf(eq.weapon), eq.armor ? armorLookOf(eq.armor) : null);
  }

  // ---------- 角色面板操作（UI 呼叫） ----------
  allocate(attrId) {
    const p = this.game.player;
    const hpBefore = this.char.stats.hp;
    if (!this.char.allocate(attrId)) return;
    this.applyStats();
    p.hp += Math.max(0, this.char.stats.hp - hpBefore);
    this.changed();
  }

  /** target：飾品要放的格子（acc0～acc4），可省略；失敗回傳錯誤訊息 */
  equip(uid, target = null) {
    const p = this.game.player;
    const hpRatio = p.hp / this.char.stats.hp;
    const res = this.char.equip(uid, target);
    if (res !== true) {
      this.game.effects.toast(res, '#ff8a7a');
      this.game.emitHud();
      return res;
    }
    this.applyStats();
    p.hp = Math.round(hpRatio * this.char.stats.hp);
    this.game.audio.blockUp();
    this.changed();
  }

  unequip(slot) {
    if (!this.char.unequip(slot)) return;
    this.applyStats();
    this.changed();
  }

  discard(uid) {
    const item = this.char.inventory.find((i) => i.uid === uid);
    if (item && RARITY[item.rarity]?.rainbow) return; // 神話武器不能丟棄
    if (this.char.discard(uid)) this.changed();
  }

  changed() {
    this.game.events.emit('progress');
    this.game.emitHud();
  }
}
