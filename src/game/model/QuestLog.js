import { QUESTS } from '../../data/quests.js';

// 任務狀態：locked → available → active → ready（目標達成）→ completed（已回報）
export class QuestLog {
  constructor() {
    this.reset();
  }

  reset() {
    this.states = {};
  }

  status(id) {
    const s = this.states[id];
    if (s) return s.status;
    const q = QUESTS[id];
    if (q.requires && this.status(q.requires) !== 'completed') return 'locked';
    return 'available';
  }

  progress(id) {
    return this.states[id]?.progress ?? 0;
  }

  accept(id, char) {
    if (this.status(id) !== 'available') return false;
    this.states[id] = { status: 'active', progress: 0 };
    this.refreshCollect(char);
    return true;
  }

  static matches(target, typeId) {
    if (target === typeId) return true;
    return target === 'boar_any' && (typeId === 'boar' || typeId === 'rockboar');
  }

  /** 擊殺時呼叫，回傳剛剛達成目標的任務 */
  onKill(typeId) {
    const done = [];
    for (const [id, s] of Object.entries(this.states)) {
      if (s.status !== 'active') continue;
      const o = QUESTS[id].objective;
      if (o.kind !== 'kill' || !QuestLog.matches(o.target, typeId)) continue;
      s.progress = Math.min(o.count, s.progress + 1);
      if (s.progress >= o.count) {
        s.status = 'ready';
        done.push(QUESTS[id]);
      }
    }
    return done;
  }

  /** 收集類任務依背包材料數量更新 */
  refreshCollect(char) {
    const done = [];
    for (const [id, s] of Object.entries(this.states)) {
      if (s.status !== 'active' && s.status !== 'ready') continue;
      const o = QUESTS[id].objective;
      if (o.kind !== 'collect') continue;
      s.progress = Math.min(o.count, char.materials[o.target] || 0);
      const was = s.status;
      s.status = s.progress >= o.count ? 'ready' : 'active';
      if (was === 'active' && s.status === 'ready') done.push(QUESTS[id]);
    }
    return done;
  }

  complete(id) {
    if (this.status(id) !== 'ready') return false;
    this.states[id].status = 'completed';
    return true;
  }

  /** HUD 任務追蹤：進行中與待回報的任務 */
  tracked() {
    return Object.entries(this.states)
      .filter(([, s]) => s.status === 'active' || s.status === 'ready')
      .map(([id, s]) => {
        const q = QUESTS[id];
        return { id, name: q.name, type: q.type, label: q.objective.label, progress: s.progress, count: q.objective.count, ready: s.status === 'ready', giver: q.giver };
      })
      .sort((a, b) => (a.type === 'main' ? -1 : 1) - (b.type === 'main' ? -1 : 1));
  }

  all() {
    return Object.values(QUESTS).map((q) => ({
      id: q.id,
      name: q.name,
      type: q.type,
      desc: q.desc,
      label: q.objective.label,
      count: q.objective.count,
      progress: this.progress(q.id),
      status: this.status(q.id),
      giver: q.giver,
    }));
  }

  serialize() {
    return { states: this.states };
  }

  load(d) {
    this.reset();
    // 任務改名或刪掉時，舊存檔裡的就忽略
    for (const [id, s] of Object.entries(d?.states || {})) if (QUESTS[id]) this.states[id] = s;
  }
}
