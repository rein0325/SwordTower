/** 用 Web Audio 即時合成的簡單音效，不需要任何音檔 */
export class Sfx {
  constructor() {
    this.ctx = null;
    this.noiseBuf = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35 * (this.volume ?? 1); // volume：設定的音量倍率
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, dur, type = 'sine', vol = 0.3, slideTo = null, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noise(dur, vol, freq, type = 'bandpass', q = 1) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  /** 設定頁：音效、音樂、環境音 */
  setVolumes({ volume, music, ambience }) {
    this.volume = volume;
    if (this.master) this.master.gain.value = 0.35 * volume;
    this.volMusic = music;
    this.volAmb = ambience;
    this.music?.setVolumes(music, ambience);
  }

  /** 主動技能的施放聲 */
  skill(kind) {
    if (kind === 'thrust') {
      this.noise(0.35, 0.35, 1400, 'bandpass', 0.6);
      this.tone(320, 0.25, 'sawtooth', 0.06, 1200, 0.08);
    } else if (kind === 'wave') {
      this.noise(0.25, 0.3, 2200, 'bandpass', 0.8);
      this.tone(1100, 0.5, 'triangle', 0.16, 420, 0.18);
    } else if (kind === 'slam') {
      this.tone(90, 0.5, 'sawtooth', 0.1, 220);
    } else this.swing(true);
  }

  swing(heavy = false) {
    this.noise(heavy ? 0.22 : 0.14, heavy ? 0.35 : 0.22, heavy ? 900 : 1600, 'bandpass', 0.8);
  }
  hit(crit = false) {
    this.noise(0.1, 0.5, 700, 'lowpass');
    this.tone(crit ? 240 : 170, 0.12, 'square', 0.12, 60);
  }
  parry() {
    this.tone(1320, 0.4, 'triangle', 0.35);
    this.tone(1980, 0.6, 'sine', 0.2, null, 0.03);
    this.noise(0.08, 0.3, 3000, 'highpass');
  }
  block() {
    this.tone(520, 0.1, 'square', 0.12, 300);
    this.noise(0.08, 0.25, 2000, 'bandpass');
  }
  blockUp() {
    this.noise(0.05, 0.08, 2500, 'highpass');
  }
  guardBreak() {
    this.tone(300, 0.35, 'sawtooth', 0.2, 80);
    this.noise(0.2, 0.4, 600, 'lowpass');
  }
  hurt() {
    this.tone(220, 0.2, 'sawtooth', 0.18, 90);
  }
  dodge() {
    this.noise(0.18, 0.15, 800, 'bandpass', 0.5);
  }
  warn() {
    this.tone(880, 0.12, 'square', 0.1);
    this.tone(660, 0.18, 'square', 0.08, null, 0.08);
  }
  slam() {
    this.noise(0.5, 0.6, 220, 'lowpass');
    this.tone(70, 0.5, 'sine', 0.5, 30);
  }
  roar() {
    this.tone(90, 0.9, 'sawtooth', 0.22, 55);
    this.noise(0.8, 0.25, 300, 'lowpass');
  }
  heal() {
    this.tone(660, 0.15, 'sine', 0.2);
    this.tone(990, 0.25, 'sine', 0.18, null, 0.1);
  }
  victory() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.2, null, i * 0.14));
  }

  // ---- 登入演出「登塔同步」 ----
  /** 心跳 */
  bootPulse() {
    this.tone(58, 0.32, 'sine', 0.55, 38);
    this.tone(52, 0.26, 'sine', 0.4, 36, 0.18);
  }
  /** 塔的第 i 層亮起：五聲音階往上爬 */
  bootStep(i) {
    const semis = [0, 2, 4, 7, 9, 12, 14, 16];
    this.tone(392 * 2 ** (semis[i % semis.length] / 12), 0.4, 'triangle', 0.13);
  }
  /** 系統檢查通過的短嗶聲 */
  bootCheck() {
    this.tone(1320, 0.06, 'square', 0.05);
    this.tone(1760, 0.08, 'square', 0.04, null, 0.07);
  }
  /** 往上衝刺的風聲 */
  bootRush() {
    this.noise(1.3, 0.28, 700, 'bandpass', 0.5);
    this.tone(110, 1.2, 'sawtooth', 0.05, 880);
  }
  /** 白光散開的和弦 */
  bootChord() {
    [392, 494, 587, 784, 988].forEach((f, i) => this.tone(f, 2.2, 'triangle', 0.1, null, i * 0.05));
    this.noise(0.6, 0.15, 3000, 'highpass', 0.7);
  }
}
