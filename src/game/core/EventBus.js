/**
 * 簡單的事件匯流排，讓各系統互相通知而不用直接依賴彼此。
 *
 * 目前使用的事件：
 *   'enemyKilled'   (enemy)            敵人被擊倒（Slime / Boss 發出）
 *   'levelUp'       ({ level, gained }) 升級（ProgressionSystem 發出）
 *   'bossFirstKill' (boss)             第一次擊敗 BOSS（ProgressionSystem 發出）
 *   'progress'      ()                 需要存檔的進度變化（各系統發出，SaveSystem 接收）
 */
export class EventBus {
  constructor() {
    this.handlers = new Map();
  }

  /** 訂閱事件，回傳取消訂閱的函式 */
  on(name, fn) {
    if (!this.handlers.has(name)) this.handlers.set(name, new Set());
    this.handlers.get(name).add(fn);
    return () => this.handlers.get(name)?.delete(fn);
  }

  emit(name, payload) {
    const set = this.handlers.get(name);
    if (set) for (const fn of [...set]) fn(payload);
  }

  clear() {
    this.handlers.clear();
  }
}
