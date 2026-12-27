/**
 * 畫質：分級設定＋「自動」。數值都在這張表，改畫質只改這裡。
 * - scale：相對螢幕解析度的倍率上限（1 = 每個 CSS 像素一點；high 會用到螢幕的原生解析度）
 * - ao 環境光遮蔽、bloom 光暈、grass 草葉數、shadow 陰影貼圖大小、shadowEvery 幾幀更新一次陰影、leaf 葉片顯示距離倍率
 */
export const QUALITY = {
  high: { name: '高', scale: 2, ao: true, bloom: true, grass: 90000, shadow: 2048, shadowEvery: 1, leaf: 1 },
  medium: { name: '中', scale: 1, ao: false, bloom: true, grass: 50000, shadow: 2048, shadowEvery: 2, leaf: 0.75 },
  low: { name: '低', scale: 0.8, ao: false, bloom: false, grass: 20000, shadow: 1024, shadowEvery: 3, leaf: 0.45 },
};

const MIN_SCALE = 0.6; // 自動降解析度的下限（再低就看得出糊）
const SLOW_MS = 20; // 平均一幀超過這個毫秒數（50 FPS）就降
const FAST_MS = 17.6; // 低於這個就試著升回去

/** 套用畫質，並在「自動」時依實際幀率調整解析度；也計算 FPS 給畫面顯示 */
export class QualitySystem {
  constructor(game) {
    this.game = game;
    this.mode = 'auto';
    this.tier = 'medium';
    this.scale = 1;
    this.fps = 0;
    this.frames = 0;
    this.since = performance.now();
    this.holdUntil = 0; // 這個時間之前不嘗試升解析度
    this.lastRaise = 0;
    this.tick = 0;
  }

  setMode(mode) {
    if (this.mode === mode && this.applied) return;
    this.mode = mode;
    this.tier = QUALITY[mode] ? mode : 'medium';
    this.scale = QUALITY[this.tier].scale;
    this.apply();
  }

  apply() {
    const g = this.game;
    const q = QUALITY[this.tier];
    this.applied = true;
    g.post.ao.enabled = q.ao;
    g.post.bloom.enabled = q.bloom;
    g.world.grass.setCount(q.grass);
    g.world.scatter.leafScale = q.leaf;
    const sh = g.world.sun.shadow;
    if (sh.mapSize.x !== q.shadow) {
      sh.mapSize.set(q.shadow, q.shadow);
      sh.map?.dispose();
      sh.map = null;
    }
    this.applyScale();
  }

  applyScale() {
    const g = this.game;
    const pr = Math.min(window.devicePixelRatio, this.scale);
    if (Math.abs(g.renderer.getPixelRatio() - pr) < 0.001) return;
    g.renderer.setPixelRatio(pr);
    g.resize();
  }

  /** 每次畫面更新呼叫一次（Game.loop） */
  update() {
    const g = this.game;
    const every = QUALITY[this.tier].shadowEvery;
    g.renderer.shadowMap.autoUpdate = false;
    if (this.tick++ % every === 0) g.renderer.shadowMap.needsUpdate = true;

    this.frames++;
    const now = performance.now();
    const span = now - this.since;
    if (span < 1000) return;
    const ms = span / this.frames;
    this.fps = Math.round(1000 / ms);
    this.frames = 0;
    this.since = now;
    if (g.state !== 'playing') this.settle = now + 4000; // 剛進遊戲的前 4 秒還在編譯 shader，不算數
    // 切到別的分頁的卡頓也不算數
    if (now < (this.settle || 0)) return;
    if (this.mode !== 'auto' || g.state !== 'playing' || span > 2500 || document.hidden) return;
    this.adapt(ms, now);
  }

  adapt(ms, now) {
    const max = Math.min(window.devicePixelRatio, QUALITY[this.tier].scale);
    if (ms > SLOW_MS) {
      if (now - this.lastRaise < 4000) this.holdUntil = now + 60000; // 剛升就變慢：一分鐘內別再試
      if (this.scale > MIN_SCALE + 0.01) {
        this.scale = Math.max(MIN_SCALE, Math.min(this.scale, max) - (ms > 28 ? 0.2 : 0.1));
        this.applyScale();
      } else if (this.tier !== 'low' && ms > 24) {
        this.tier = 'low';
        this.apply();
        this.scale = MIN_SCALE;
        this.applyScale();
      }
      this.good = 0;
    } else if (ms < FAST_MS && this.scale < max && now > this.holdUntil) {
      this.good = (this.good || 0) + 1;
      if (this.good < 5) return;
      this.good = 0;
      this.scale = Math.min(max, this.scale + 0.1);
      this.lastRaise = now;
      this.applyScale();
    }
  }
}
