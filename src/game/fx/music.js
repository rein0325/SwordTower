import { SONGS } from '../../data/music.js';
import { Instruments } from './instruments.js';

/**
 * 配樂播放器與環境音（Web Audio，沒有音檔）：把 data/music.js 的樂譜排成音符，交給 fx/instruments.js 演奏。
 * 播哪一首由 systems/app/SoundscapeSystem.js 決定；切到別首再回來，會從上次的段落接著播。
 */
const MUSIC_GAIN = 0.4; // 設定音量 1 時的大小（使用者試聽後選的：第一版的 2 倍）
const AMB_GAIN = 1;
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const CHORD = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7] };

const pc = (s) => NOTE[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);
/** 'F#5' → MIDI 音高 */
export const midiOf = (s) => pc(s) + 12 * (Number(s.at(-1)) + 1);

/** 'G/B' → { root, bass, tones } */
export function parseChord(name) {
  const [main, slash] = name.split('/');
  const [, root, kind] = main.match(/^([A-G][#b]?)(.*)$/);
  return { root: pc(root), bass: pc(slash || root), tones: CHORD[kind].map((i) => (pc(root) + i + 12) % 12) };
}

/** 主旋律文字 → 每小節的音符 [{ at, len, midi }]（單位：八分音符） */
export function parseTune(text) {
  return text.split('|').map((bar) => {
    let at = 0;
    const out = [];
    for (const tok of bar.trim().split(/\s+/)) {
      const [name, len] = tok.split(':');
      if (name !== '_') out.push({ at, len: Number(len), midi: midiOf(name) });
      at += Number(len);
    }
    out.total = at;
    return out;
  });
}

/** 從 low 往上數第 i 個和弦音 */
function chordTone(ch, low, i) {
  const list = [];
  for (let m = low; list.length <= i; m++) if (ch.tones.includes(((m % 12) + 12) % 12)) list.push(m);
  return list[i];
}
const rootFrom = (p, low) => low + ((((p - low) % 12) + 12) % 12);

const songs = {};
function song(id) {
  if (!songs[id]) {
    const S = SONGS[id];
    const parts = {};
    for (const [k, p] of Object.entries(S.parts)) parts[k] = { chords: p.chords.split(' ').map(parseChord), tune: p.tune ? parseTune(p.tune) : null };
    const line = []; // 整首攤平成一小節一格
    for (const [k, band] of S.form) parts[k].chords.forEach((ch, i) => line.push({ ch, tune: parts[k].tune?.[i], band, i, last: i === parts[k].chords.length - 1 }));
    songs[id] = { line };
  }
  return songs[id];
}

export class Music {
  /** sfx：fx/audio.js 的 Sfx（共用 AudioContext） */
  constructor(sfx) {
    this.sfx = sfx;
    this.mood = null;
    this.volume = 0.7;
    this.ambVolume = 0.8;
    this.hot = false; // BOSS 狂暴：加入 hot 樂器、速度變快
    this.mix = {}; // 試聽頁用：各類樂器的音量倍率 { tune, chord, low, drum }
    this.speed = 1;
    this.shift = 0;
    this.resume = {}; // 每首上次播到第幾小節
    this.amb = {};
    this.ambTarget = {};
    this.nextBird = 0;
  }

  setup() {
    if (this.out) return true;
    const ctx = this.sfx.ctx;
    if (!ctx || ctx.state !== 'running') return false;
    this.build(ctx);
    return true;
  }

  build(ctx) {
    this.ctx = ctx;
    this.band = new Instruments(ctx);
    this.out = ctx.createGain();
    this.out.gain.value = MUSIC_GAIN * this.volume;
    // 所有樂器先進來這裡：壓住突然變大的瞬間，再加殘響
    this.input = ctx.createDynamicsCompressor();
    this.input.threshold.value = -16;
    this.input.ratio.value = 3;
    this.input.attack.value = 0.008;
    this.input.release.value = 0.2;
    this.input.connect(this.out).connect(ctx.destination);
    // 殘響：左右不同、高頻先消失的亂數脈衝
    const len = Math.floor(ctx.sampleRate * 2.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        lp += (Math.random() * 2 - 1 - lp) * (0.75 - 0.6 * k);
        d[i] = lp * (1 - k) ** 3.2 * Math.min(1, i / 500);
      }
    }
    this.verb = ctx.createConvolver();
    this.verb.buffer = ir;
    this.verb.connect(this.out);
    // 環境音：同一份雜訊經過不同濾波器
    this.ambOut = ctx.createGain();
    this.ambOut.gain.value = AMB_GAIN * this.ambVolume;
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
  }

  setVolumes(music, ambience) {
    this.volume = music;
    this.ambVolume = ambience;
    if (!this.out) return;
    this.out.gain.setTargetAtTime(MUSIC_GAIN * music, this.ctx.currentTime, 0.1);
    this.ambOut.gain.setTargetAtTime(AMB_GAIN * ambience, this.ctx.currentTime, 0.1);
  }

  /** 換曲子（SONGS 的 id；null 停止）：舊的淡出 */
  play(mood) {
    if (mood === this.mood) return;
    if (this.mood && this.bus) this.resume[this.mood] = this.sectionStart(this.mood, this.bar);
    this.mood = mood;
    if (!this.out) return;
    const t = this.ctx.currentTime;
    if (this.bus) {
      const old = this.bus;
      old.gain.cancelScheduledValues(t);
      old.gain.setTargetAtTime(0, t, 0.45);
      setTimeout(() => old.disconnect(), 4000);
      this.bus = null;
    }
    if (!mood) return;
    const S = SONGS[mood];
    this.bus = this.ctx.createGain();
    this.bus.gain.setValueAtTime(0, t);
    this.bus.gain.setTargetAtTime(S.gain, t, S.bpm > 125 ? 0.12 : 0.6);
    this.bus.connect(this.input);
    const send = this.ctx.createGain();
    send.gain.value = S.verb;
    this.bus.connect(send).connect(this.verb);
    // 戰鬥類每次從頭開始，其他接著上次的段落
    this.bar = /^(battle|boss)/.test(mood) ? 0 : this.resume[mood] || 0;
    this.step = 0;
    this.next = t + 0.12;
  }

  /** 跳到下一段（試聽頁用） */
  skip() {
    if (!this.bus) return;
    const { line } = song(this.mood);
    do this.bar = (this.bar + 1) % line.length; while (line[this.bar].i > 0);
    this.step = 0;
  }

  sectionStart(id, bar) {
    const { line } = song(id);
    let i = bar % line.length;
    while (line[i].i > 0) i--;
    return i;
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
    if (this.next < now - 0.3) this.next = now + 0.1; // 分頁在背景停過：不要補一大串音
    this.fill(now + 0.5);
  }

  /** 把 until 之前的音符排進去（一次一格十六分音符） */
  fill(until) {
    const S = SONGS[this.mood];
    const { line } = song(this.mood);
    while (this.next < until) {
      const sixteenth = 60 / (S.bpm * this.speed * (this.hot ? 1.06 : 1)) / 4;
      const cell = line[this.bar % line.length];
      for (const part of S.bands[cell.band]) if (!part.hot || this.hot) this.playPart(part, cell, S.bar * 2, this.next, sixteenth);
      this.next += sixteenth;
      if (++this.step >= S.bar * 2) {
        this.step = 0;
        this.bar = (this.bar + 1) % line.length;
      }
    }
  }

  /** 一個樂器在這一格要彈什麼 */
  playPart(P, { ch, tune, i }, steps, t0, dt) {
    const s = this.step;
    const group = P.play === 'tune' ? 'tune' : P.play === 'drum' ? 'drum' : P.play === 'bass' ? 'low' : 'chord';
    const vol = P.vol * (this.mix[group] ?? 1);
    if (vol <= 0) return;
    const t = t0 + Math.random() * 0.008; // 真人不會完全準時
    const human = 0.9 + Math.random() * 0.2;
    const note = (midi, dur, vel, pan) => this.band.play(P.inst, this.bus, midi + this.shift, t, dur, vel * vol * human, pan);
    if (P.play === 'drum') {
      const v = P.seq[s % P.seq.length];
      if (v > '0' && i % (P.every || 1) === 0) this.band.drum(P.inst, this.bus, t, (v / 9) * vol * human);
      return;
    }
    if (P.play === 'ost') {
      const v = P.seq.replace(' ', '')[s];
      if (v >= '0') note(chordTone(ch, P.low, Number(v)), dt, s % 4 === 0 ? 1 : 0.65, -0.25);
      return;
    }
    if (P.play === 'pad') {
      if (s === 0) for (let k = 0; k < P.n; k++) note(chordTone(ch, P.low, k), dt * steps, 0.8, P.n > 1 ? -0.5 + k / (P.n - 1) : 0);
      return;
    }
    if (s % 2) return; // 以下都是八分音符
    const e = s / 2;
    if (P.play === 'tune') {
      const n = tune?.find((x) => x.at === e);
      if (n) note(n.midi + 12 * (P.oct || 0), n.len * dt * 2 * 0.96, n.at % 4 === 0 ? 1 : 0.88, 0.1);
      return;
    }
    const v = P.seq[e];
    if (!v || v === '.') return;
    let hold = 1;
    while (e + hold < P.seq.length && P.seq[e + hold] === '.') hold++;
    const dur = hold * dt * 2;
    if (P.play === 'arp') note(chordTone(ch, P.low, Number(v)), dur + 0.9, e === 0 ? 1 : 0.75, 0.3);
    else if (P.play === 'bass') {
      const root = rootFrom(ch.bass, P.low || (P.inst === 'lowGuitar' ? 40 : 33));
      note(root + [0, 7, 12][v], dur * 0.95, e === 0 ? 1 : 0.8, 0);
    } else if (P.play === 'strum') {
      // 刷弦：一條一條弦掃過去；上刷只掃高音弦
      const up = v === 'u';
      const strings = up ? [4, 3, 2] : [0, 1, 2, 3, 4];
      strings.forEach((k, j) => this.band.play(P.inst, this.bus, chordTone(ch, P.low, k) + this.shift, t + j * 0.011, dur + 0.15, vol * human * (up ? 0.55 : e % 4 === 0 ? 0.9 : 0.7), 0.35));
    }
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
