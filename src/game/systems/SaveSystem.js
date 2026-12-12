const SAVE_KEY = 'project-tower-save-v1';

/**
 * 本機存檔（localStorage）。收到 'progress' 事件就自動存檔。
 * 存的內容：角色成長、任務狀態、遊玩統計。格式見 docs/程式架構/存檔格式.md。
 */
export class SaveSystem {
  constructor(game) {
    this.game = game;
    this.key = window.__TOWER_DEBUG ? SAVE_KEY + '-debug' : SAVE_KEY; // 除錯版（debug.html）用自己的存檔
    this.hasSave = !!this.read();
    game.events.on('progress', () => this.save());
  }

  read() {
    try {
      return JSON.parse(localStorage.getItem(this.key));
    } catch {
      return null;
    }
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
    g.stats = { playTime: 0, kills: 0, parries: 0, ...data?.stats };
  }

  clear() {
    localStorage.removeItem(this.key);
    this.hasSave = false;
  }
}
