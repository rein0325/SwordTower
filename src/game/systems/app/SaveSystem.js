const SAVE_KEY = 'project-tower-save-v1';

/**
 * 本機存檔（localStorage）。收到 'progress' 事件就自動存檔。
 * 存的內容：角色成長、任務狀態、遊玩統計、地圖探索、公會委託、地上的裝備。格式見 docs/程式架構/存檔格式.md。
 */
export class SaveSystem {
  constructor(game) {
    this.game = game;
    this.key = window.__TOWER_DEBUG ? SAVE_KEY + '-debug' : SAVE_KEY; // 除錯版（debug.html）用自己的存檔
    this.hasSave = !!this.read();
    game.events.on('progress', () => this.save());
    // 關掉分頁前、每分鐘各存一次（遊玩時間、地上的裝備）
    this.auto = () => ['playing', 'paused', 'menu'].includes(game.state) && !game.player.dead && this.save();
    window.addEventListener('pagehide', this.auto);
    this.timer = setInterval(this.auto, 60000);
  }

  dispose() {
    window.removeEventListener('pagehide', this.auto);
    clearInterval(this.timer);
  }

  /** 讀主存檔；壞掉就用上一次成功載入時留的備份 */
  read() {
    for (const k of [this.key, this.key + '-bak']) {
      try {
        const d = JSON.parse(localStorage.getItem(k));
        if (d?.char) return d;
      } catch {
        /* 試下一份 */
      }
    }
    return null;
  }

  /** 標題畫面顯示的存檔摘要 */
  info() {
    const d = this.hasSave ? this.read() : null;
    return d && { name: d.char.name, level: d.char.level || 1, playTime: d.stats?.playTime || 0, savedAt: d.savedAt };
  }

  save() {
    const g = this.game;
    try {
      const data = {
        version: 1,
        char: g.char.serialize(),
        quests: g.questLog.serialize(),
        stats: { ...g.stats },
        explore: g.explore.serialize(),
        guild: g.commissions.serialize(),
        loot: g.loot.serialize(),
        savedAt: Date.now(),
      };
      localStorage.setItem(this.key, JSON.stringify(data));
      this.hasSave = true;
    } catch {
      /* 儲存空間不可用時略過 */
    }
  }

  /** 讀檔到 game.char / game.questLog / game.stats，沒有存檔就重置 */
  load() {
    const g = this.game;
    const data = this.read();
    g.char.load(data?.char);
    g.questLog.load(data?.quests);
    g.explore.load(data?.explore);
    g.commissions.load(data?.guild);
    g.stats = { playTime: 0, kills: 0, parries: 0, ...data?.stats };
    this.loot = data?.loot || [];
    if (data) {
      try {
        localStorage.setItem(this.key + '-bak', JSON.stringify(data));
      } catch {
        /* 空間不夠就不留備份 */
      }
    }
  }

  /** 地上沒撿的裝備放回原位（要在 resetWorld 清空場景之後呼叫） */
  restoreLoot() {
    for (const d of this.loot || []) this.game.loot.place(d.x, d.z, d.item);
    this.loot = null;
  }

  clear() {
    localStorage.removeItem(this.key);
    localStorage.removeItem(this.key + '-bak');
    this.hasSave = false;
  }
}
