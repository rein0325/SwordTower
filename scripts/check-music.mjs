/** 檢查 data/music.js 的樂譜：每小節長度、和弦名稱、編制節奏長度、重拍的旋律音有沒有和和弦打架。 */
import { SONGS, FLOOR_MUSIC } from '../src/data/music.js';
import { parseChord, parseTune } from '../src/game/fx/music.js';

const bad = [];
const warn = [];
for (const [id, S] of Object.entries(SONGS)) {
  for (const [k, P] of Object.entries(S.parts)) {
    const chords = P.chords.split(' ').map(parseChord);
    if (!P.tune) continue;
    const tune = parseTune(P.tune);
    if (tune.length !== chords.length) bad.push(`${id}.${k}：旋律 ${tune.length} 小節、和弦 ${chords.length} 個`);
    tune.forEach((bar, i) => {
      if (bar.total !== S.bar) bad.push(`${id}.${k} 第 ${i + 1} 小節長度 ${bar.total}，應為 ${S.bar}`);
      for (const n of bar) {
        if (n.len < 2 || chords[i].tones.includes(n.midi % 12)) continue;
        // 長音和和弦音差半音最刺耳
        const clash = chords[i].tones.some((c) => [1, 11].includes((n.midi - c + 120) % 12));
        if (clash || n.len >= 4) warn.push(`${id}.${k} 第 ${i + 1} 小節第 ${n.at} 格（長 ${n.len}）不是和弦音${clash ? '，差半音' : ''}`);
      }
    });
  }
  let bars = 0;
  for (const [k, band] of S.form) {
    if (!S.parts[k] || !S.bands[band]) bad.push(`${id}：form 裡的 ${k}/${band} 不存在`);
    else bars += S.parts[k].chords.split(' ').length;
  }
  for (const [b, list] of Object.entries(S.bands)) {
    for (const p of list) {
      const want = { ost: S.bar * 2, drum: S.bar * 2, arp: S.bar, bass: S.bar, strum: S.bar }[p.play];
      const len = p.seq?.replace(' ', '').length;
      if (want && len !== want) bad.push(`${id}.${b} ${p.inst} 的 seq 長度 ${len}，應為 ${want}`);
    }
  }
  console.log(`${id.padEnd(11)} ${S.name}　${Math.round((bars * S.bar * 30) / S.bpm)} 秒`);
}
for (const [f, set] of Object.entries(FLOOR_MUSIC)) for (const [k, id] of Object.entries(set)) if (!SONGS[id]) bad.push(`第 ${f} 層 ${k} 指到不存在的 ${id}`);
if (warn.length) console.log('\n注意（不一定錯）：\n  ' + warn.join('\n  '));
if (bad.length) { console.log('\n錯誤：\n  ' + bad.join('\n  ')); process.exit(1); }
console.log('\n樂譜檢查通過');
