/**
 * 持續效果（料理、藥劑）：計時、每秒回血、能力值加成。
 * 能力值加成透過 char.mods 交給 Character.recalc() 計算；不存檔，死亡重生時清除。
 * buff 格式：{ id, name, duration, timeLeft, color, stats?, atkPct?, regen?, staminaRegen? }
 */
export class BuffSystem {
  constructor(game) {
    this.game = game;
    this.buffs = [];
  }

  /** 加入效果；同 id 的效果會被取代（刷新時間） */
  add(def, durationMult = 1, color) {
    const duration = def.duration * durationMult;
    this.buffs = this.buffs.filter((b) => b.id !== def.id);
    this.buffs.push({ ...def, duration, timeLeft: duration, color });
    this.applyMods();
  }

  clear() {
    this.buffs = [];
    this.applyMods();
  }

  /** 耐力回復速度加成（Player 讀取） */
  get staminaRegenBonus() {
    return this.buffs.reduce((s, b) => s + (b.staminaRegen || 0), 0);
  }

  update(dt) {
    if (!this.buffs.length || dt <= 0) return;
    const p = this.game.player;
    let expired = false;
    for (const b of this.buffs) {
      b.timeLeft -= dt;
      if (b.regen && !p.dead) p.hp = Math.min(p.stats.hp, p.hp + b.regen * dt);
      if (b.timeLeft <= 0) expired = true;
    }
    if (expired) {
      for (const b of this.buffs.filter((x) => x.timeLeft <= 0)) this.game.effects.toast(`「${b.name}」效果結束了`, '#aab6c8');
      this.buffs = this.buffs.filter((b) => b.timeLeft > 0);
      this.applyMods();
    }
  }

  applyMods() {
    const stats = {};
    let atkPct = 0;
    for (const b of this.buffs) {
      for (const [k, v] of Object.entries(b.stats || {})) stats[k] = (stats[k] || 0) + v;
      atkPct += b.atkPct || 0;
    }
    this.game.char.mods = { stats, atkPct };
    this.game.progression.applyStats();
  }

  /** HUD 顯示用 */
  list() {
    return this.buffs.map((b) => ({ id: b.id, name: b.name, timeLeft: b.timeLeft, duration: b.duration, color: b.color }));
  }
}
