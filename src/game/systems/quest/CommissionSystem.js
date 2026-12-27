import { COMMISSIONS, GUILD_RANKS, BOARD_SIZE, MAX_ACTIVE, REROLL_COST } from '../../../data/commissions.js';
import { rollItem } from '../../../data/items.js';
import { CURRENCY } from '../../../data/economy.js';
import { QuestLog } from '../../model/QuestLog.js';

/**
 * 公會委託：委託板（可重複的討伐／收集）、貢獻點數與公會階級。
 * 一張委託：{ key, tpl（範本 id）, count, progress }；offers = 板子上的、active = 接下的。
 * 介面是 ui/panels/BoardPanel.jsx（game.state 'board'）；存檔在 SaveSystem 的 guild 欄位。
 */
export class CommissionSystem {
  constructor(game) {
    this.game = game;
    this.reset();
    game.events.on('enemyKilled', (e) => this.onKill(e.typeId));
  }

  reset() {
    this.offers = [];
    this.active = [];
    this.points = 0;
    this.rank = 0;
    this.done = 0;
  }

  serialize() {
    const { offers, active, points, rank, done } = this;
    return { offers, active, points, rank, done };
  }

  load(d) {
    this.reset();
    if (!d) return;
    const known = (list) => (list || []).filter((c) => this.tpl(c));
    Object.assign(this, { offers: known(d.offers), active: known(d.active), points: d.points || 0, rank: Math.min(d.rank || 0, GUILD_RANKS.length - 1), done: d.done || 0 });
  }

  tpl(c) {
    return COMMISSIONS.find((t) => t.id === c.tpl);
  }

  // ---------- 委託板 ----------
  open() {
    this.fill();
    this.game.dialogs.close();
    this.game.openOverlay('board');
  }

  /** 補滿板子；同一種委託不重複出現 */
  fill() {
    const { level, flags } = this.game.char;
    const used = new Set([...this.offers, ...this.active].map((c) => c.tpl));
    const pool = COMMISSIONS.filter((t) => level >= t.lv[0] && level <= t.lv[1] && (!t.needs || flags[t.needs]) && !used.has(t.id));
    while (this.offers.length < BOARD_SIZE && pool.length) {
      const t = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const count = t.n[0] + Math.floor(Math.random() * (t.n[1] - t.n[0] + 1));
      this.offers.push({ key: `${t.id}-${Date.now().toString(36)}${this.offers.length}`, tpl: t.id, count, progress: 0 });
    }
  }

  reroll() {
    const g = this.game;
    if (g.char.col < REROLL_COST) return g.effects.toast(`${CURRENCY} 不夠`, '#ff8a7a');
    g.char.col -= REROLL_COST;
    this.offers = [];
    this.fill();
    this.changed();
  }

  accept(key) {
    const i = this.offers.findIndex((c) => c.key === key);
    if (i < 0) return;
    if (this.active.length >= MAX_ACTIVE) return this.game.effects.toast(`最多同時接 ${MAX_ACTIVE} 張委託`, '#ff8a7a');
    const [c] = this.offers.splice(i, 1);
    this.active.push(c);
    this.game.effects.toast(`接下委託：${this.title(c)}`, '#ffe27a');
    this.changed();
  }

  abandon(key) {
    this.active = this.active.filter((c) => c.key !== key);
    this.changed();
  }

  onKill(typeId) {
    for (const c of this.active) {
      const t = this.tpl(c);
      if (t.kind !== 'kill' || c.progress >= c.count || !QuestLog.matches(t.target, typeId)) continue;
      c.progress++;
      if (c.progress >= c.count) {
        this.game.effects.toast(`委託達成：${this.title(c)}（回公會領取報酬）`, '#ffe27a');
        this.game.audio.heal();
      }
    }
  }

  progress(c) {
    const t = this.tpl(c);
    return t.kind === 'collect' ? Math.min(c.count, this.game.char.materials[t.target] || 0) : c.progress;
  }

  /** 回報：發報酬、累積貢獻、可能升階 */
  turnIn(key) {
    const g = this.game;
    const c = this.active.find((x) => x.key === key);
    if (!c || this.progress(c) < c.count) return;
    const t = this.tpl(c);
    if (t.kind === 'collect') {
      if (!g.char.useMaterial(t.target, c.count)) return;
      g.events.emit('materialsChanged');
    }
    this.active = this.active.filter((x) => x !== c);
    const r = this.reward(c);
    g.progression.addCol(r.col);
    g.progression.gainExp(r.exp);
    this.done++;
    this.points += t.points;
    this.checkRank();
    this.fill();
    this.changed();
  }

  /** 越高階的冒險者，col 報酬越好（每階 +8%） */
  reward(c) {
    const t = this.tpl(c);
    return { exp: Math.round(t.exp * c.count), col: Math.round(t.col * c.count * (1 + this.rank * 0.08)), points: t.points };
  }

  checkRank() {
    const g = this.game;
    while (GUILD_RANKS[this.rank + 1] && this.points >= GUILD_RANKS[this.rank + 1].points) {
      const r = GUILD_RANKS[++this.rank];
      g.effects.banner(`公會階級提升：${r.name}`, 'parry', 2);
      g.audio.victory();
      g.progression.addCol(r.col);
      g.progression.giveItem(rollItem(g.char.level, r.minRarity));
    }
  }

  changed() {
    this.game.audio.blockUp();
    this.game.events.emit('progress');
    this.game.emitHud();
  }

  // ---------- 介面 ----------
  title(c) {
    const t = this.tpl(c);
    return `${t.kind === 'kill' ? '討伐' : '收集'} ${t.name} ×${c.count}`;
  }

  view(c) {
    const p = this.progress(c);
    return { key: c.key, title: this.title(c), where: this.tpl(c).where, count: c.count, progress: p, ready: p >= c.count, reward: this.reward(c) };
  }

  /** HUD 任務追蹤用 */
  tracked() {
    return this.active.map((c) => {
      const v = this.view(c);
      const t = this.tpl(c);
      return { id: v.key, type: 'guild', name: v.title, label: t.name, progress: v.progress, count: v.count, ready: v.ready, giverName: '公會接待' };
    });
  }

  snapshot() {
    const next = GUILD_RANKS[this.rank + 1];
    return {
      offers: this.offers.map((c) => this.view(c)),
      active: this.active.map((c) => this.view(c)),
      maxActive: MAX_ACTIVE,
      rerollCost: REROLL_COST,
      col: this.game.char.col,
      rank: GUILD_RANKS[this.rank].name,
      next: next ? { name: next.name, points: next.points } : null,
      base: GUILD_RANKS[this.rank].points,
      points: this.points,
      done: this.done,
    };
  }
}
