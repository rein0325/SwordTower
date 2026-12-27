const KEY = 'project-tower-settings';
const DEFAULTS = { sensitivity: 1, volume: 1, music: 0.7, ambience: 0.8, quality: 'auto', fov: 60, showFps: false, rev: 2 };

/**
 * 設定（選單 › 設定）：滑鼠靈敏度、視野、音量（音效／音樂／環境音）、畫質（QualitySystem）、FPS 顯示、視角。存在 localStorage，和存檔分開。
 * 視角沿用 CameraController 自己記的設定（V 鍵也能切換）。
 */
export class SettingsSystem {
  constructor(game) {
    this.game = game;
    this.base = { x: game.camera.sensitivityX, y: game.camera.sensitivityY };
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {
      /* 沒有設定就用預設 */
    }
    if (!saved.rev) delete saved.quality; // 舊版預設值是「高」，不是玩家選的：改用自動
    this.values = { ...DEFAULTS, ...saved, rev: DEFAULTS.rev };
    this.apply();
  }

  get(key) {
    return this.values[key];
  }

  set(key, value) {
    if (key === 'view') {
      if (this.game.camera.mode !== value) this.game.camera.toggleMode();
    } else {
      this.values[key] = value;
      try {
        localStorage.setItem(KEY, JSON.stringify(this.values));
      } catch {
        /* 儲存空間不可用時略過 */
      }
    }
    this.apply();
    this.game.emitHud();
  }

  apply() {
    const g = this.game;
    const v = this.values;
    g.camera.sensitivityX = this.base.x * v.sensitivity;
    g.camera.sensitivityY = this.base.y * v.sensitivity;
    g.audio.setVolumes(v);
    g.quality.setMode(v.quality);
    g.camera.baseFov = v.fov;
  }

  snapshot() {
    return { ...this.values, view: this.game.camera.mode };
  }
}
