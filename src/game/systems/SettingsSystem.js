const KEY = 'project-tower-settings';
const DEFAULTS = { sensitivity: 1, volume: 1, quality: 'high' };

/**
 * 設定（選單 › 設定）：滑鼠靈敏度、音量、畫質、視角。存在 localStorage，和存檔分開。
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
    this.values = { ...DEFAULTS, ...saved };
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
    g.audio.volume = v.volume;
    if (g.audio.master) g.audio.master.gain.value = 0.35 * v.volume;
    const pr = v.quality === 'low' ? 1 : Math.min(window.devicePixelRatio, 2);
    if (g.renderer.getPixelRatio() !== pr) {
      g.renderer.setPixelRatio(pr);
      g.post.setSize(window.innerWidth, window.innerHeight);
    }
    if (g.post.ao) g.post.ao.enabled = v.quality !== 'low';
  }

  snapshot() {
    return { ...this.values, view: this.game.camera.mode };
  }
}
