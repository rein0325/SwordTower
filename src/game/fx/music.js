/**
 * 即時作曲的背景音樂與環境音（Web Audio，沒有音檔）。
 * 每種氣氛 = 調性＋和弦進行＋速度＋樂器；旋律每次都用亂數重新走一遍，不會一直重複同一段。
 * 播哪一種由 systems/app/SoundscapeSystem.js 決定。
 */
const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10] };

/** root：主音（MIDI）；chords：和弦級數（0 = 主和弦），每個和弦一小節；arp 撥弦密度、lead 旋律機率、drum 鼓組 */
export const MOODS = {
  title: { root: 50, scale: 'major', bpm: 66, chords: [0, 4, 5, 3], pad: 0.5, arp: 0.5, lead: 0.35, drum: null },
  town: { root: 53, scale: 'major', bpm: 84, chords: [0, 3, 5, 4, 0, 5, 3, 4], pad: 0.3, arp: 0.75, lead: 0.5, drum: null },
  field: { root: 50, scale: 'major', bpm: 76, chords: [0, 5, 3, 4, 0, 2, 3, 4], pad: 0.42, arp: 0.4, lead: 0.4, drum: null },
  highland: { root: 52, scale: 'dorian', bpm: 72, chords: [0, 3, 6, 4], pad: 0.5, arp: 0.3, lead: 0.35, drum: null },
  night: { root: 45, scale: 'dorian', bpm: 58, chords: [0, 3, 5, 6], pad: 0.5, arp: 0.25, lead: 0.2, drum: null },
  dark: { root: 41, scale: 'minor', bpm: 52, chords: [0, 0, 5, 4], pad: 0.6, arp: 0.1, lead: 0.1, drum: null },
  battle: { root: 45, scale: 'minor', bpm: 126, chords: [0, 5, 3, 4], pad: 0.22, arp: 0.9, lead: 0.3, drum: 'light', bass: true },
  boss: { root: 40, scale: 'minor', bpm: 144, chords: [0, 0, 5, 6, 0, 3, 4, 4], pad: 0.3, arp: 1, lead: 0.55, drum: 'heavy', bass: true },
};

const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

export class Music {
  /** sfx：fx/audio.js 的 Sfx（共用 AudioContext） */
  constructor(sfx) {
    this.sfx = sfx;
    this.mood = null;
    this.volume = 0.7;
    this.ambVolume = 0.8;
    this.amb = {};
    this.ambTarget = {};
    this.nextBird = 0;
  }

  setup() {
    if (this.out) return true;
    const ctx = this.sfx.ctx;
    if (!ctx || ctx.state !== 'running') return false;
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0.32 * this.volume;
    // 簡單的殘響：亂數衰減的脈衝
    const len = ctx.sampleRate * 2.4;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.out.connect(ctx.destination);
    this.out.connect(verb).connect(wet).connect(ctx.destination);
    // 環境音：同一份雜訊經過不同濾波器
    this.ambOut = ctx.createGain();
    this.ambOut.gain.value = 0.5 * this.ambVolume;
    this.ambOut.connect(ctx.destination);
    for (const [id, type, f, q] of [['wind', 'bandpass', 420, 0.6], ['leaves', 'highpass', 3200, 0.4], ['cave', 'lowpass', 160, 0.8]]) {
      const src = ctx.createBufferSource();
      src.buffer = this.sfx.noiseBuf;
      src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = type;
      flt.frequency.value = f;
      flt.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(flt).connect(g).connect(this.ambOut);
      src.start();
      this.amb[id] = { g, flt, f };
    }
    return true;
  }

  setVolumes(music, ambience) {
    this.volume = music;
    this.ambVolume = ambience;
    if (!this.out) return;
    this.out.gain.setTargetAtTime(0.32 * music, this.ctx.currentTime, 0.1);
    this.ambOut.gain.setTargetAtTime(0.5 * ambience, this.ctx.currentTime, 0.1);
  }

  /** 換氣氛：舊的淡出、新的從頭開始 */
  play(mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    if (!this.out) return;
    const t = this.ctx.currentTime;
    if (this.bus) {
      const old = this.bus;
      old.gain.setTargetAtTime(0, t, 0.5);
      setTimeout(() => old.disconnect(), 4000);
    }
    this.bus = this.ctx.createGain();
    this.bus.gain.setValueAtTime(0, t);
    this.bus.gain.setTargetAtTime(1, t, 0.6);
    this.bus.connect(this.out);
    this.step = 0;
    this.next = t + 0.15;
    this.note = 7;
  }

  /** wind / leaves / cave：0~1 的目標音量；birds：白天野外 */
  ambience(levels) {
    this.ambTarget = levels;
  }

  /** 每幀呼叫：把接下來半秒的音符先排好 */
  update() {
    if (!this.setup()) return;
    if (this.mood && !this.bus) {
      const m = this.mood;
      this.mood = null;
      this.play(m);
    }
    const now = this.ctx.currentTime;
    for (const id in this.amb) {
      const a = this.amb[id];
      const gust = 0.7 + 0.3 * Math.sin(now * 0.23 + (id === 'leaves' ? 1 : 0)) * Math.sin(now * 0.11);
      a.g.gain.setTargetAtTime((this.ambTarget[id] || 0) * gust, now, 0.8);
      if (id === 'wind') a.flt.frequency.setTargetAtTime(a.f * (0.8 + 0.5 * gust), now, 1);
    }
    if ((this.ambTarget.birds || 0) > 0 && now > this.nextBird) {
      if (this.nextBird) this.chirp(now, this.ambTarget.birds);
      this.nextBird = now + 2 + Math.random() * 7;
    }
    if ((this.ambTarget.crickets || 0) > 0 && now > (this.nextCricket || 0)) {
      for (let i = 0; i < 4; i++) this.voice(this.ambOut, 4300, now + i * 0.05, 0.03, 'sine', 0.05 * this.ambTarget.crickets, 0.004);
      this.nextCricket = now + 0.7 + Math.random() * 1.4;
    }
    if (!this.bus || this.volume <= 0) return;
    if (this.next < now - 0.5) this.next = now + 0.1; // 分頁在背景停過：不要補一大串音
    const M = MOODS[this.mood];
    const spb = 60 / M.bpm / 2; // 八分音符
    while (this.next < now + 0.5) {
      this.schedule(M, this.step, this.next, spb);
      this.next += spb;
      this.step++;
    }
  }

  /** 音階第 deg 級（可以超過 7，自動升八度）的音高 */
  pitch(M, deg, oct = 0) {
    const s = SCALE[M.scale];
    return M.root + s[((deg % 7) + 7) % 7] + 12 * (Math.floor(deg / 7) + oct);
  }

  schedule(M, step, t, spb) {
    const bar = Math.floor(step / 8);
    const beat = step % 8;
    const ch = M.chords[bar % M.chords.length];
    const barLen = spb * 8;
    if (beat === 0) {
      for (const [i, d] of [0, 2, 4, 6].entries()) {
        if (i === 3 && M.drum) continue;
        this.voice(this.bus, freq(this.pitch(M, ch + d)), t, barLen * 1.15, 'triangle', 0.1 * M.pad, barLen * 0.3);
        this.voice(this.bus, freq(this.pitch(M, ch + d)) * 1.004, t, barLen * 1.15, 'sawtooth', 0.018 * M.pad, barLen * 0.35);
      }
      if (!M.bass) this.voice(this.bus, freq(this.pitch(M, ch, -1)), t, barLen, 'sine', 0.2, 0.05);
    }
    if (M.bass && (beat % 2 === 0 || beat === 7)) this.voice(this.bus, freq(this.pitch(M, ch, -1)), t, spb * 0.9, 'triangle', 0.26, 0.01);
    // 撥弦：和弦內音輪流
    if (Math.random() < M.arp) {
      const tones = [0, 2, 4, 7, 4, 2, 9, 4];
      this.voice(this.bus, freq(this.pitch(M, ch + tones[beat], 1)), t, spb * 2.2, 'triangle', beat % 4 === 0 ? 0.075 : 0.05, 0.005);
    }
    // 旋律：在音階上小步走，重拍靠向和弦音；每四小節休息一小節
    if (bar % 4 !== 3 && beat % 2 === 0 && Math.random() < M.lead) {
      this.note += Math.round((Math.random() - 0.5) * 4);
      this.note = Math.max(5, Math.min(13, this.note));
      if (beat === 0) {
        const rel = (((this.note - ch) % 7) + 7) % 7;
        if (rel % 2 === 1) this.note -= 1;
      }
      const len = spb * (Math.random() < 0.4 ? 4 : 2);
      this.voice(this.bus, freq(this.pitch(M, this.note, 1)), t, len, M.drum ? 'sawtooth' : 'sine', M.drum ? 0.035 : 0.09, 0.03);
    }
    if (M.drum) this.drums(M.drum, beat, t, bar);
  }

  drums(kind, beat, t, bar) {
    const heavy = kind === 'heavy';
    if (beat === 0 || beat === 4 || (heavy && (beat === 3 || beat === 7) && bar % 2)) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.setValueAtTime(heavy ? 120 : 100, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      g.gain.setValueAtTime(heavy ? 0.5 : 0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      o.connect(g).connect(this.bus);
      o.start(t);
      o.stop(t + 0.3);
    }
    if (beat === 2 || beat === 6) this.hiss(t, 0.14, heavy ? 0.2 : 0.11, 1700);
    this.hiss(t, 0.04, beat % 2 ? 0.03 : 0.05, 7000);
  }

  hiss(t, dur, vol, f) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.sfx.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.value = f;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt).connect(g).connect(this.bus);
    src.start(t, Math.random() * 0.5, dur + 0.02);
  }

  voice(out, f, t, dur, type, vol, attack) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(attack, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** 鳥叫：兩三個快速滑音 */
  chirp(now, level) {
    const base = 2200 + Math.random() * 1600;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = now + i * 0.13;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * (Math.random() < 0.5 ? 1.35 : 0.8), t + 0.09);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05 * level, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g).connect(this.ambOut);
      o.start(t);
      o.stop(t + 0.12);
    }
  }
}
