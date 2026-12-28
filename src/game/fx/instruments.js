/**
 * 配樂用的樂器音色（Web Audio 即時合成，沒有音檔）：吉他、豎琴、弦樂、長笛、號角、合唱、低音、戰鼓。
 * 撥弦與鼓先算成一小段聲音（AudioBuffer）存起來重複用；拉的、吹的即時發聲。由 fx/music.js 呼叫。
 */
const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** 撥弦（Karplus-Strong 弦振動模擬）：bright 音色亮度、sustain 餘音秒數、len 長度、pick 撥弦位置 */
const PLUCKS = {
  guitar: { bright: 0.42, sustain: 1.5, len: 2.4, pick: 0.21, vol: 0.5 },
  steel: { bright: 0.8, sustain: 1.7, len: 2.2, pick: 0.13, vol: 0.42 },
  harp: { bright: 0.3, sustain: 2.6, len: 3.4, pick: 0.42, vol: 0.5 },
  lowGuitar: { bright: 0.35, sustain: 1.9, len: 2.4, pick: 0.27, vol: 0.6 },
};

/** 拉、吹、唱：det 幾個略為走音的聲部、cut 濾波、atk 起音、rel 收音、vib 抖音（音分） */
const SUSTAINS = {
  strings: { det: [-9, 0, 8], cut: 2100, atk: 0.22, rel: 0.45, vib: 5, vol: 0.11 },
  softStrings: { det: [-7, 0, 6], cut: 950, atk: 0.9, rel: 1.2, vib: 4, vol: 0.075 },
  fiddle: { det: [-3, 3], cut: 2600, atk: 0.07, rel: 0.14, vib: 13, vol: 0.125 },
  cello: { det: [-4, 4], cut: 750, atk: 0.3, rel: 0.6, vib: 8, vol: 0.13 },
  horn: { det: [-4, 4], cut: 900, open: 1.5, atk: 0.09, rel: 0.25, vib: 3, vol: 0.2 },
  brass: { det: [-7, 0, 7], cut: 1500, open: 2, atk: 0.035, rel: 0.16, vib: 5, vol: 0.155 },
  choir: { det: [-11, -3, 9], formant: [[640, 5, 1], [1080, 7, 0.6], [2650, 9, 0.22]], atk: 0.45, rel: 0.7, vib: 9, vol: 0.36 },
};

export class Instruments {
  constructor(ctx) {
    this.ctx = ctx;
    this.cache = new Map();
    this.vibrato = ctx.createOscillator(); // 全部共用一個抖音來源
    this.vibrato.frequency.value = 5.1;
    this.vibrato.start();
    this.flute = ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.32, 0.14, 0.03, 0.015]));
  }

  /** 演奏一個音。vel 力度 0~1、pan 左右位置 */
  play(inst, out, midi, t, dur, vel, pan = 0) {
    if (PLUCKS[inst]) this.pluck(inst, out, midi, t, dur, vel, pan);
    else if (inst === 'flute') this.blow(out, midi, t, dur, vel, pan);
    else if (inst === 'spicc') this.spicc(out, midi, t, vel, pan);
    else if (inst === 'bass') this.bass(out, midi, t, dur, vel);
    else this.sustain(SUSTAINS[inst], out, midi, t, dur, vel, pan);
  }

  panTo(out, pan) {
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(out);
    return p;
  }

  buffer(key, seconds, fill) {
    let b = this.cache.get(key);
    if (!b) {
      b = this.ctx.createBuffer(1, Math.ceil(this.ctx.sampleRate * seconds), this.ctx.sampleRate);
      fill(b.getChannelData(0), this.ctx.sampleRate);
      this.cache.set(key, b);
    }
    return b;
  }

  shot(buf, out, t, vol, rate = 1, stop = 0) {
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = rate;
    g.gain.setValueAtTime(vol, t);
    if (stop) {
      g.gain.setTargetAtTime(0, t + stop, 0.12);
    }
    src.connect(g).connect(out);
    src.start(t);
    if (stop) src.stop(t + stop + 0.8);
  }

  pluck(inst, out, midi, t, dur, vel, pan) {
    const P = PLUCKS[inst];
    const f = freq(midi);
    const n = Math.round(this.ctx.sampleRate / f + 0.5);
    const buf = this.buffer(`${inst}${midi}`, P.len, (d, sr) => {
      // 撥弦的瞬間：柔化過的雜訊，再扣掉撥弦點的泛音
      const raw = new Float32Array(n);
      let lp = 0;
      for (let i = 0; i < n; i++) raw[i] = lp += (Math.random() * 2 - 1 - lp) * P.bright;
      const k = Math.max(1, Math.round(n * P.pick));
      const line = new Float32Array(n);
      let mean = 0;
      let peak = 0;
      for (let i = 0; i < n; i++) mean += (line[i] = raw[i] - raw[(i + n - k) % n]) / n;
      for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs((line[i] -= mean)));
      const decay = 0.001 ** (1 / (f * P.sustain * 2)); // 低音自然比較長
      let p = 0;
      for (let i = 0; i < d.length; i++) {
        const next = (p + 1) % n;
        const v = line[p];
        d[i] = v / peak;
        line[p] = (v + line[next]) * 0.5 * decay;
        p = next;
      }
      const fade = Math.floor(sr * 0.3);
      for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
      for (let i = 0; i < 60; i++) d[i] *= i / 60;
    });
    // 線長取整數會走音，用播放速度補回來
    this.shot(buf, this.panTo(out, pan), t, P.vol * vel, (f * (n - 0.5)) / this.ctx.sampleRate, Math.max(dur, 0.3));
  }

  sustain(S, out, midi, t, dur, vel, pan) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const atk = Math.min(S.atk, dur * 0.5);
    const end = t + Math.max(dur, atk + 0.02);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(S.vol * vel, t + atk);
    g.gain.setValueAtTime(S.vol * vel, end - 0.01);
    g.gain.setTargetAtTime(0, end - 0.01, S.rel / 3);
    const stop = end + S.rel * 1.6;
    const mix = ctx.createGain();
    if (S.formant) {
      for (const [f, q, v] of S.formant) {
        const b = ctx.createBiquadFilter();
        b.type = 'bandpass';
        b.frequency.value = f;
        b.Q.value = q;
        const w = ctx.createGain();
        w.gain.value = v;
        mix.connect(b).connect(w).connect(g);
      }
    } else {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 0.5;
      const cut = Math.max(S.cut, freq(midi) * 1.6) * (0.75 + 0.35 * vel);
      f.frequency.setValueAtTime(S.open ? cut * 0.45 : cut, t);
      if (S.open) {
        f.frequency.linearRampToValueAtTime(cut * S.open, t + atk * 1.6);
        f.frequency.setTargetAtTime(cut, t + atk * 1.6, 0.25);
      }
      mix.connect(f).connect(g);
    }
    g.connect(this.panTo(out, pan));
    const vib = ctx.createGain();
    vib.gain.setValueAtTime(0, t);
    vib.gain.linearRampToValueAtTime(S.vib, t + atk + 0.35);
    this.vibrato.connect(vib);
    let last;
    for (const c of S.det) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq(midi);
      o.detune.value = c;
      vib.connect(o.detune);
      o.connect(mix);
      o.start(t);
      o.stop(stop);
      last = o;
    }
    last.onended = () => { this.vibrato.disconnect(vib); g.disconnect(); };
  }

  /** 長笛：柔和的波形＋一點氣音，抖音慢慢出現 */
  blow(out, midi, t, dur, vel, pan) {
    const ctx = this.ctx;
    const f = freq(midi);
    const p = this.panTo(out, pan);
    const g = ctx.createGain();
    const v = 0.19 * vel;
    const atk = Math.min(0.09, dur * 0.4);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + atk);
    g.gain.linearRampToValueAtTime(v * 0.82, t + dur * 0.9);
    g.gain.setTargetAtTime(0, t + dur * 0.94, 0.06);
    const o = ctx.createOscillator();
    o.setPeriodicWave(this.flute);
    o.frequency.setValueAtTime(f * 0.985, t);
    o.frequency.linearRampToValueAtTime(f, t + 0.06);
    const vib = ctx.createGain();
    vib.gain.setValueAtTime(0, t);
    vib.gain.linearRampToValueAtTime(11, t + 0.7);
    this.vibrato.connect(vib).connect(o.detune);
    o.connect(g);
    const air = ctx.createBufferSource();
    air.buffer = this.noise();
    air.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 2;
    bp.Q.value = 1.4;
    const ag = ctx.createGain();
    ag.gain.setValueAtTime(0.16, t);
    ag.gain.setTargetAtTime(0.035, t + 0.05, 0.08);
    air.connect(bp).connect(ag).connect(g);
    g.connect(p);
    o.start(t);
    air.start(t, Math.random() * 0.5);
    o.stop(t + dur + 0.4);
    air.stop(t + dur + 0.4);
    o.onended = () => { this.vibrato.disconnect(vib); g.disconnect(); };
  }

  /** 短促的弦樂頓弓 */
  spicc(out, midi, t, vel, pan) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1100 + 2400 * vel, t);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.2);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.15 * vel, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.24);
    for (const c of [-8, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq(midi);
      o.detune.value = c;
      o.connect(f);
      o.start(t);
      o.stop(t + 0.26);
    }
    f.connect(g).connect(this.panTo(out, pan));
  }

  bass(out, midi, t, dur, vel) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(260, t + 0.3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.13 * vel, t + 0.015);
    g.gain.setTargetAtTime(0.075 * vel, t + 0.05, 0.2);
    g.gain.setTargetAtTime(0, t + dur, 0.06);
    for (const [type, c] of [['triangle', 0], ['sawtooth', 5]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq(midi);
      o.detune.value = c;
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.35);
    }
    f.connect(g).connect(out);
  }

  noise() {
    return this.buffer('noise', 1, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  }

  /** 鼓：taiko 大戰鼓、tom 中鼓、frame 手鼓、snare 行軍小鼓、shaker 沙鈴、crash 銅鈸、swell 漸強銅鈸 */
  drum(kind, out, t, vel) {
    const N = () => Math.random() * 2 - 1;
    const skin = (f0, f1, drop, ring, slap, cut) => (d, sr) => {
      let ph = 0;
      let lp = 0;
      for (let i = 0; i < d.length; i++) {
        const s = i / sr;
        const f = f1 + (f0 - f1) * Math.exp(-s / drop);
        ph += (2 * Math.PI * f) / sr;
        lp += (N() - lp) * cut;
        d[i] = Math.tanh((Math.sin(ph) + 0.35 * Math.sin(ph * 1.59) * Math.exp(-s / 0.08)) * Math.exp(-s / ring) + lp * slap * Math.exp(-s / 0.025)) * Math.min(1, i / 40);
      }
    };
    const hiss = (env, hp) => (d, sr) => {
      let lp = 0;
      for (let i = 0; i < d.length; i++) {
        const n = N();
        lp += (n - lp) * hp;
        d[i] = (n - lp) * env(i / sr);
      }
    };
    const K = {
      taiko: [1.3, skin(135, 58, 0.045, 0.3, 1.6, 0.12), 0.62],
      tom: [0.8, skin(190, 98, 0.04, 0.17, 1.2, 0.2), 0.4],
      frame: [0.6, skin(150, 84, 0.03, 0.13, 1.1, 0.16), 0.36],
      snare: [0.35, (d, sr) => { skin(230, 175, 0.02, 0.05, 0, 0.2)(d, sr); for (let i = 0; i < d.length; i++) d[i] = d[i] * 0.5 + N() * 0.55 * Math.exp(-i / sr / 0.06); }, 0.24],
      shaker: [0.12, hiss((s) => Math.min(1, s / 0.02) * Math.exp(-s / 0.03), 0.6), 0.09],
      crash: [2.6, hiss((s) => Math.exp(-s / 0.65), 0.45), 0.17],
      swell: [2, hiss((s) => (s / 1.9) ** 2.5 * (s < 1.9 ? 1 : 0.2), 0.4), 0.13],
    }[kind];
    this.shot(this.buffer(kind, K[0], K[1]), out, t, 0.62 * K[2] * vel, 0.97 + Math.random() * 0.06);
  }
}
