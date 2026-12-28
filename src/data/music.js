/**
 * 配樂的曲子（原創，樂譜寫成文字）。播放在 game/fx/music.js，什麼時候播在 systems/app/SoundscapeSystem.js。
 * 改完用 /tools/music-test.html 試聽，`node scripts/check-music.mjs` 檢查小節長度與和弦。
 *
 * bpm 速度｜bar 一小節幾個八分音符（8 = 四拍、6 = 三拍）｜gain 整首音量｜verb 殘響
 * parts：段落。chords 每小節一個和弦；tune 主旋律「音名:長度」，長度單位是八分音符，_ 是休止，| 分小節
 * form：演奏順序 [段落, 編制]；bands：編制，每一列是一個樂器：
 *   tune（oct 升降八度）、pad 長音（n 幾個音、low 最低音）、arp 分解和弦（seq 每個八分音符彈第幾個和弦音，. 不彈）、
 *   ost 同 arp 但十六分音符、bass（seq：0 根音 1 五度 2 高八度）、strum 刷弦（seq：d 下 u 上）、drum（seq：每格十六分音符，1~9 力度）
 *   hot：BOSS 進入狂暴後才加入
 */
export const SONGS = {
  title: {
    name: '標題：啟程', bpm: 134, bar: 8, gain: 0.56, verb: 0.4,
    parts: {
      I: { chords: 'Bm G D A' },
      A: {
        chords: 'D D G A Bm G Em A',
        tune: 'A4:2 D5:3 E5:1 F#5:2 | A5:4 F#5:2 D5:2 | B5:3 A5:1 G5:2 F#5:2 | E5:6 A4:2 | F#5:3 E5:1 D5:2 B4:2 | D5:3 E5:1 F#5:2 G5:2 | G5:3 F#5:1 E5:2 G5:2 | A5:4 E5:4',
      },
      B: {
        chords: 'G A F#m Bm G A D A',
        tune: 'B5:3 A5:1 B5:2 D6:2 | C#6:3 B5:1 A5:4 | A5:3 F#5:1 C#5:2 F#5:2 | F#5:2 E5:2 D5:4 | B4:2 D5:2 G5:2 B5:2 | A5:3 G5:1 F#5:2 E5:2 | F#5:2 A5:2 D6:4 | C#6:2 B5:2 A5:4',
      },
    },
    form: [['I', 'rise'], ['A', 'march'], ['A', 'full'], ['B', 'full'], ['A', 'calm'], ['I', 'rise'], ['B', 'full']],
    bands: {
      rise: [
        { inst: 'spicc', play: 'ost', low: 50, seq: '0.102010 0.102010', vol: 0.8 },
        { inst: 'strings', play: 'pad', low: 57, n: 3, vol: 0.39 },
        { inst: 'taiko', play: 'drum', seq: '7...4...7...4.45', vol: 0.8 },
        { inst: 'swell', play: 'drum', seq: '........6.......', every: 4, vol: 1 },
      ],
      march: [
        { inst: 'horn', play: 'tune', oct: -1, vol: 1.1 },
        { inst: 'spicc', play: 'ost', low: 50, seq: '0.102010 0.102010', vol: 0.7 },
        { inst: 'strings', play: 'pad', low: 57, n: 3, vol: 0.33 },
        { inst: 'steel', play: 'strum', low: 50, seq: 'd.du.udu', vol: 0.55 },
        { inst: 'bass', play: 'bass', seq: '0..00.1.', vol: 0.8 },
        { inst: 'taiko', play: 'drum', seq: '8.....5.7.....4.', vol: 0.8 },
        { inst: 'snare', play: 'drum', seq: '....6..2....6.33', vol: 0.8 },
      ],
      full: [
        { inst: 'strings', play: 'tune', vol: 1.5 },
        { inst: 'brass', play: 'tune', oct: -1, vol: 0.9 },
        { inst: 'spicc', play: 'ost', low: 50, seq: '0010201000102012', vol: 0.75 },
        { inst: 'horn', play: 'pad', low: 50, n: 3, vol: 0.4 },
        { inst: 'steel', play: 'strum', low: 50, seq: 'd.du.udu', vol: 0.55 },
        { inst: 'bass', play: 'bass', seq: '00.00.12', vol: 0.9 },
        { inst: 'taiko', play: 'drum', seq: '9...4.6.8...4.55', vol: 0.9 },
        { inst: 'snare', play: 'drum', seq: '....7..3....7.34', vol: 0.9 },
        { inst: 'crash', play: 'drum', seq: '8...............', every: 8, vol: 1 },
      ],
      calm: [
        { inst: 'flute', play: 'tune', vol: 0.9 },
        { inst: 'guitar', play: 'arp', low: 50, seq: '01232123', vol: 0.8 },
        { inst: 'softStrings', play: 'pad', low: 55, n: 3, vol: 0.8 },
        { inst: 'bass', play: 'bass', seq: '0...1...', vol: 0.5 },
        { inst: 'taiko', play: 'drum', seq: '4.......3.......', vol: 0.6 },
      ],
    },
  },

  town_start: {
    name: '起始之鎮：冒險的第一天', bpm: 112, bar: 6, gain: 0.7, verb: 0.35,
    parts: {
      I: { chords: 'G Em C D' },
      A: {
        chords: 'G Em C D G Bm C D Em Bm C G Am C D D',
        tune: 'D5:3 B4:1 D5:2 | E5:4 G5:2 | E5:3 D5:1 C5:2 | D5:4 A4:2 | B4:3 A4:1 B4:2 | D5:4 F#5:2 | G5:3 F#5:1 E5:2 | D5:6 | G5:3 F#5:1 G5:2 | F#5:4 D5:2 | E5:3 D5:1 E5:2 | D5:4 B4:2 | C5:3 B4:1 A4:2 | G4:2 C5:2 E5:2 | D5:3 E5:1 F#5:2 | A5:6',
      },
      B: {
        chords: 'C D Bm Em C D G D',
        tune: 'G5:3 E5:1 G5:2 | A5:4 F#5:2 | D5:2 F#5:2 B5:2 | B5:3 A5:1 G5:2 | E5:3 G5:1 C6:2 | A5:3 G5:1 F#5:2 | G5:3 A5:1 B5:2 | A5:6',
      },
    },
    form: [['I', 'open'], ['A', 'walk'], ['B', 'walk'], ['A', 'wide'], ['B', 'wide'], ['I', 'open']],
    bands: {
      open: [
        { inst: 'guitar', play: 'arp', low: 50, seq: '012321', vol: 1 },
        { inst: 'lowGuitar', play: 'bass', seq: '0.....', vol: 0.9 },
      ],
      walk: [
        { inst: 'flute', play: 'tune', vol: 1 },
        { inst: 'guitar', play: 'arp', low: 50, seq: '012321', vol: 0.9 },
        { inst: 'lowGuitar', play: 'bass', seq: '0...1.', vol: 0.9 },
        { inst: 'softStrings', play: 'pad', low: 55, n: 3, vol: 0.5 },
        { inst: 'frame', play: 'drum', seq: '5.....2.3...', vol: 0.6 },
      ],
      wide: [
        { inst: 'fiddle', play: 'tune', vol: 0.95 },
        { inst: 'flute', play: 'tune', vol: 0.45 },
        { inst: 'guitar', play: 'strum', low: 50, seq: 'd.d.du', vol: 0.5 },
        { inst: 'harp', play: 'arp', low: 55, seq: '012345', vol: 0.5 },
        { inst: 'lowGuitar', play: 'bass', seq: '0...1.', vol: 1 },
        { inst: 'strings', play: 'pad', low: 55, n: 3, vol: 0.30 },
        { inst: 'frame', play: 'drum', seq: '7...3.4.5.3.', vol: 0.7 },
        { inst: 'shaker', play: 'drum', seq: '4...6...6...', vol: 0.8 },
      ],
    },
  },

  town_mine: {
    name: '礦工小鎮：收工的酒館', bpm: 104, bar: 8, gain: 0.82, verb: 0.25,
    parts: {
      I: { chords: 'Dm C Dm G' },
      A: {
        chords: 'Dm C Dm G F C G Dm',
        tune: 'D4:2 F4:1 G4:1 A4:4 | G4:2 E4:1 G4:1 C5:4 | A4:2 D5:2 C5:1 A4:1 F4:2 | G4:3 A4:1 B4:4 | C5:3 A4:1 F4:2 A4:2 | G4:3 E4:1 C4:2 E4:2 | D4:2 G4:2 B4:2 A4:2 | D4:6 _:2',
      },
      B: {
        chords: 'F C Dm Am F C G Am',
        tune: 'A4:2 C5:2 F5:3 E5:1 | E5:2 C5:2 G4:4 | F5:3 E5:1 D5:2 A4:2 | C5:4 A4:4 | A4:2 C5:2 F5:2 G5:2 | G5:3 E5:1 C5:4 | D5:2 B4:2 G4:2 B4:2 | A4:6 _:2',
      },
    },
    form: [['I', 'stomp'], ['A', 'duo'], ['A', 'party'], ['B', 'party'], ['A', 'duo'], ['B', 'party']],
    bands: {
      stomp: [
        { inst: 'steel', play: 'strum', low: 50, seq: 'd.dud.du', vol: 0.5 },
        { inst: 'lowGuitar', play: 'bass', seq: '0...1...', vol: 1 },
        { inst: 'frame', play: 'drum', seq: '8...3...8...3.4.', vol: 1 },
      ],
      duo: [
        { inst: 'lowGuitar', play: 'tune', vol: 0.9 },
        { inst: 'guitar', play: 'arp', low: 50, seq: '.1.2.1.2', vol: 0.7 },
        { inst: 'lowGuitar', play: 'bass', seq: '0...1...', vol: 0.9 },
        { inst: 'frame', play: 'drum', seq: '6...3...6...3...', vol: 0.8 },
      ],
      party: [
        { inst: 'fiddle', play: 'tune', vol: 1.05 },
        { inst: 'steel', play: 'strum', low: 50, seq: 'd.dud.du', vol: 0.45 },
        { inst: 'lowGuitar', play: 'bass', seq: '0..01...', vol: 1 },
        { inst: 'frame', play: 'drum', seq: '8...4.2.8...4.44', vol: 0.95 },
        { inst: 'shaker', play: 'drum', seq: '3.5.3.5.3.5.3.5.', vol: 0.8 },
      ],
    },
  },

  town_tower: {
    name: '塔下小鎮：高塔的影子', bpm: 84, bar: 8, gain: 0.9, verb: 0.5,
    parts: {
      A: {
        chords: 'Em Em C D Em G Am B',
        tune: 'E4:4 B4:4 | G4:2 F#4:2 E4:4 | E4:2 G4:2 C5:4 | A4:4 F#4:2 D4:2 | E4:4 B4:4 | D5:4 B4:2 G4:2 | C5:3 B4:1 A4:2 E4:2 | F#4:4 D#4:4',
      },
      B: {
        chords: 'C D G Em Am D Em Em',
        tune: 'G4:2 C5:2 E5:4 | D5:3 C5:1 A4:4 | B4:2 D5:2 G5:4 | E5:4 B4:4 | C5:3 B4:1 A4:2 C5:2 | D5:4 F#4:2 A4:2 | G4:2 F#4:2 E4:4 | _:8',
      },
    },
    form: [['A', 'lute'], ['B', 'court'], ['A', 'court'], ['B', 'lute']],
    bands: {
      lute: [
        { inst: 'cello', play: 'tune', vol: 0.8 },
        { inst: 'guitar', play: 'arp', low: 47, seq: '0.213.21', vol: 0.8 },
        { inst: 'softStrings', play: 'pad', low: 52, n: 3, vol: 0.6 },
      ],
      court: [
        { inst: 'horn', play: 'tune', vol: 0.8 },
        { inst: 'harp', play: 'arp', low: 52, seq: '01234321', vol: 0.55 },
        { inst: 'strings', play: 'pad', low: 52, n: 3, vol: 0.30 },
        { inst: 'cello', play: 'bass', seq: '0.......', vol: 0.5, low: 40 },
        { inst: 'taiko', play: 'drum', seq: '4...........2.3.', vol: 0.6 },
      ],
    },
  },

  field: {
    name: '野外：風吹過草原', bpm: 88, bar: 8, gain: 1.05, verb: 0.35,
    parts: {
      I: { chords: 'C G/B Am G' },
      A: {
        chords: 'C G/B Am Em F C/E Dm G',
        tune: 'E5:3 D5:1 C5:2 G4:2 | D5:6 _:2 | C5:3 B4:1 A4:2 E4:2 | G4:6 _:2 | A4:2 C5:2 F5:3 E5:1 | E5:4 C5:2 G4:2 | A4:2 F4:2 A4:2 C5:2 | B4:6 _:2',
      },
      B: {
        chords: 'F G Em Am F G C C',
        tune: 'C5:2 A4:2 C5:2 F5:2 | G5:3 F5:1 D5:4 | E5:3 D5:1 B4:4 | C5:2 B4:2 A4:4 | F4:2 A4:2 C5:2 A4:2 | B4:2 D5:2 G5:4 | E5:4 D5:2 C5:2 | C5:6 _:2',
      },
    },
    form: [['I', 'solo'], ['A', 'duet'], ['B', 'soft'], ['I', 'solo'], ['A', 'soft'], ['B', 'duet']],
    bands: {
      solo: [{ inst: 'guitar', play: 'arp', low: 48, seq: '02132123', vol: 0.95 }, { inst: 'lowGuitar', play: 'bass', seq: '0.......', vol: 0.8 }],
      duet: [
        { inst: 'guitar', play: 'tune', vol: 1.15 },
        { inst: 'guitar', play: 'arp', low: 48, seq: '0.1.2.1.', vol: 0.6 },
        { inst: 'lowGuitar', play: 'bass', seq: '0...1...', vol: 0.75 },
        { inst: 'softStrings', play: 'pad', low: 52, n: 2, vol: 0.4 },
      ],
      soft: [
        { inst: 'flute', play: 'tune', vol: 0.7 },
        { inst: 'guitar', play: 'arp', low: 48, seq: '02132123', vol: 0.75 },
        { inst: 'lowGuitar', play: 'bass', seq: '0...1...', vol: 0.75 },
        { inst: 'softStrings', play: 'pad', low: 52, n: 3, vol: 0.6 },
      ],
    },
  },

  highland: {
    name: '高地：狼煙', bpm: 116, bar: 8, gain: 0.95, verb: 0.4,
    parts: {
      I: { chords: 'Em Em F Em' },
      A: {
        chords: 'Em Em C C Am Am F B',
        tune: 'B4:4 C5:2 B4:2 | G4:6 _:2 | C5:4 D5:2 C5:2 | G4:4 E4:4 | A4:4 B4:2 C5:2 | E5:6 _:2 | F5:3 E5:1 C5:4 | B4:4 D#5:4',
      },
      B: {
        chords: 'Em F Em F Am G F B',
        tune: 'E5:3 F#5:1 G5:4 | F5:4 C5:4 | E5:3 D5:1 B4:4 | A4:2 C5:2 F5:4 | E5:4 C5:2 E5:2 | D5:4 B4:2 D5:2 | C5:4 A4:4 | B4:8',
      },
    },
    form: [['I', 'stalk'], ['A', 'watch'], ['I', 'stalk'], ['B', 'close'], ['A', 'close']],
    bands: {
      stalk: [
        { inst: 'spicc', play: 'ost', low: 40, seq: '0...0.0.0...0.1.', vol: 0.75 },
        { inst: 'cello', play: 'pad', low: 40, n: 2, vol: 0.45 },
        { inst: 'taiko', play: 'drum', seq: '5.....3.........', vol: 0.7 },
      ],
      watch: [
        { inst: 'horn', play: 'tune', oct: -1, vol: 0.85 },
        { inst: 'spicc', play: 'ost', low: 40, seq: '0.0.0.1.0.0.0.2.', vol: 0.7 },
        { inst: 'strings', play: 'pad', low: 52, n: 3, vol: 0.25 },
        { inst: 'taiko', play: 'drum', seq: '6.....3...4.....', vol: 0.75 },
      ],
      close: [
        { inst: 'strings', play: 'tune', vol: 1.05 },
        { inst: 'spicc', play: 'ost', low: 40, seq: '0.001.000.002.10', vol: 0.8 },
        { inst: 'cello', play: 'pad', low: 40, n: 2, vol: 0.5 },
        { inst: 'taiko', play: 'drum', seq: '7.....4...5...33', vol: 0.8 },
        { inst: 'shaker', play: 'drum', seq: '..4...4...4...4.', vol: 0.7 },
      ],
    },
  },

  night: {
    name: '夜晚：星空下', bpm: 62, bar: 8, gain: 0.95, verb: 0.6,
    parts: {
      A: {
        chords: 'Am Fmaj7 C G Am Fmaj7 Dm Em',
        tune: 'E5:6 D5:2 | C5:8 | G4:4 C5:4 | B4:4 D5:4 | E5:4 A5:4 | G5:2 F5:2 C5:4 | D5:4 F5:4 | E5:8',
      },
    },
    form: [['A', 'still'], ['A', 'song'], ['A', 'still'], ['A', 'low']],
    bands: {
      still: [{ inst: 'softStrings', play: 'pad', low: 53, n: 4, vol: 0.9 }, { inst: 'cello', play: 'bass', low: 40, seq: '0.......', vol: 0.5 }],
      song: [
        { inst: 'flute', play: 'tune', vol: 0.55 },
        { inst: 'softStrings', play: 'pad', low: 53, n: 4, vol: 0.8 },
        { inst: 'cello', play: 'bass', low: 40, seq: '0.......', vol: 0.5 },
      ],
      low: [{ inst: 'cello', play: 'tune', oct: -1, vol: 0.6 }, { inst: 'softStrings', play: 'pad', low: 55, n: 3, vol: 0.8 }],
    },
  },

  cave: {
    name: '礦坑隧道：深處的回聲', bpm: 54, bar: 8, gain: 1.05, verb: 0.8,
    parts: {
      A: {
        chords: 'Dm Dm Bb Dm Gm Dm Eb A',
        tune: 'D3:4 F3:4 | E3:2 D3:6 | D3:4 F3:4 | A3:8 | G3:4 Bb3:4 | A3:8 | G3:4 Eb3:4 | E3:4 C#3:4',
      },
    },
    form: [['A', 'hollow'], ['A', 'voice']],
    bands: {
      hollow: [{ inst: 'softStrings', play: 'pad', low: 45, n: 3, vol: 0.8 }, { inst: 'cello', play: 'bass', low: 36, seq: '0.......', vol: 0.6 }, { inst: 'taiko', play: 'drum', seq: '3...............', every: 2, vol: 0.6 }],
      voice: [
        { inst: 'cello', play: 'tune', vol: 0.75 },
        { inst: 'choir', play: 'pad', low: 57, n: 2, vol: 0.32 },
        { inst: 'softStrings', play: 'pad', low: 45, n: 3, vol: 0.6 },
      ],
    },
  },

  labyrinth: {
    name: '迷宮高塔：沒有盡頭的階梯', bpm: 80, bar: 8, gain: 1.1, verb: 0.65,
    parts: {
      A: {
        chords: 'Cm Cm Ab Ab Fm Fm G G',
        tune: 'G4:4 Eb4:4 | F4:2 Eb4:2 C4:4 | C5:4 Ab4:4 | Eb4:8 | Ab4:4 G4:2 F4:2 | C5:8 | B4:4 D5:4 | G4:8',
      },
    },
    form: [['A', 'steps'], ['A', 'call'], ['A', 'steps'], ['A', 'chant']],
    bands: {
      steps: [
        { inst: 'spicc', play: 'ost', low: 36, seq: '0.......1.......', vol: 0.7 },
        { inst: 'softStrings', play: 'pad', low: 48, n: 3, vol: 0.8 },
        { inst: 'taiko', play: 'drum', seq: '4.....2.........', vol: 0.6 },
      ],
      call: [
        { inst: 'horn', play: 'tune', oct: -1, vol: 0.7 },
        { inst: 'spicc', play: 'ost', low: 36, seq: '0...0...1...0...', vol: 0.65 },
        { inst: 'softStrings', play: 'pad', low: 48, n: 3, vol: 0.7 },
        { inst: 'taiko', play: 'drum', seq: '4.....2...3.....', vol: 0.65 },
      ],
      chant: [
        { inst: 'choir', play: 'tune', vol: 0.6 },
        { inst: 'spicc', play: 'ost', low: 36, seq: '0...0...1...0.0.', vol: 0.65 },
        { inst: 'cello', play: 'pad', low: 36, n: 2, vol: 0.45 },
        { inst: 'taiko', play: 'drum', seq: '5.....3...3...2.', vol: 0.7 },
      ],
    },
  },

  battle: {
    name: '戰鬥：拔劍', bpm: 156, bar: 8, gain: 0.5, verb: 0.25,
    parts: {
      I: { chords: 'Am Am' },
      A: {
        chords: 'Am F G Am Am F G E',
        tune: 'A4:2 C5:1 D5:1 E5:3 D5:1 | C5:2 A4:2 F5:4 | D5:2 B4:1 D5:1 G5:3 F5:1 | E5:6 _:2 | A5:3 G5:1 E5:2 C5:2 | F5:3 E5:1 C5:2 A4:2 | B4:2 D5:2 G5:2 D5:2 | E5:4 G#5:4',
      },
      B: {
        chords: 'F G Em Am Dm Em F E',
        tune: 'A5:3 G5:1 F5:2 A5:2 | B5:3 A5:1 G5:2 D5:2 | G5:3 A5:1 B5:4 | C6:2 B5:2 A5:4 | F5:3 E5:1 D5:2 F5:2 | G5:3 E5:1 B4:2 E5:2 | A5:3 G5:1 F5:2 C5:2 | B4:2 E5:2 G#5:4',
      },
    },
    form: [['I', 'charge'], ['A', 'clash'], ['B', 'surge'], ['A', 'surge'], ['B', 'surge']],
    bands: {
      charge: [
        { inst: 'spicc', play: 'ost', low: 45, seq: '0010001000100210', vol: 1 },
        { inst: 'taiko', play: 'drum', seq: '9..5..7.9..5.777', vol: 1 },
        { inst: 'crash', play: 'drum', seq: '8...............', every: 8, vol: 1 },
      ],
      clash: [
        { inst: 'brass', play: 'tune', oct: -1, vol: 1.25 },
        { inst: 'spicc', play: 'ost', low: 45, seq: '0010001000100210', vol: 0.85 },
        { inst: 'steel', play: 'strum', low: 45, seq: 'ddudd.du', vol: 0.6 },
        { inst: 'bass', play: 'bass', seq: '00000012', vol: 0.95 },
        { inst: 'taiko', play: 'drum', seq: '9...4.6.8..5..5.', vol: 0.95 },
        { inst: 'snare', play: 'drum', seq: '....8..3....8.34', vol: 1 },
      ],
      surge: [
        { inst: 'strings', play: 'tune', vol: 1.6 },
        { inst: 'brass', play: 'tune', oct: -1, vol: 1 },
        { inst: 'spicc', play: 'ost', low: 45, seq: '0010201000102012', vol: 0.85 },
        { inst: 'steel', play: 'strum', low: 45, seq: 'ddudd.du', vol: 0.6 },
        { inst: 'bass', play: 'bass', seq: '00000012', vol: 1 },
        { inst: 'taiko', play: 'drum', seq: '9.4.4.6.8.45..55', vol: 0.95 },
        { inst: 'snare', play: 'drum', seq: '....8..3....8.34', vol: 1 },
        { inst: 'crash', play: 'drum', seq: '8...............', every: 8, vol: 1 },
      ],
    },
  },

  boss_guard: {
    name: '苔岩守衛：會走路的山', bpm: 142, bar: 8, gain: 0.5, verb: 0.4,
    parts: {
      I: { chords: 'Dm Dm Bb A' },
      A: {
        chords: 'Dm Dm Bb C Dm Gm Bb A',
        tune: 'D4:3 D4:1 F4:2 A4:2 | G4:3 F4:1 D4:4 | D4:3 F4:1 Bb4:4 | C5:3 Bb4:1 G4:4 | A4:3 A4:1 D5:4 | D5:2 C5:2 Bb4:2 G4:2 | F4:2 Bb4:2 D5:4 | C#5:4 E5:4',
      },
      B: {
        chords: 'Bb C Am Dm Gm Am Bb A',
        tune: 'F5:3 D5:1 Bb4:4 | G5:3 E5:1 C5:4 | E5:2 C5:2 A4:2 E5:2 | F5:3 E5:1 D5:4 | G5:3 F5:1 D5:2 Bb4:2 | E5:3 C5:1 A4:4 | D5:2 F5:2 Bb5:4 | A5:4 C#5:4',
      },
    },
    form: [['I', 'quake'], ['A', 'stone'], ['B', 'epic'], ['A', 'epic'], ['I', 'quake'], ['B', 'epic']],
    bands: {
      quake: [
        { inst: 'taiko', play: 'drum', seq: '9.....8...9.7.7.', vol: 1.1 },
        { inst: 'spicc', play: 'ost', low: 38, seq: '0..0..0.0..0..1.', vol: 1.1 },
        { inst: 'choir', play: 'pad', low: 50, n: 3, vol: 0.56 },
        { inst: 'swell', play: 'drum', seq: '........7.......', every: 4, vol: 1 },
        { inst: 'tom', play: 'drum', seq: '..5.5...5.5...55', vol: 0.9, hot: true },
      ],
      stone: [
        { inst: 'brass', play: 'tune', oct: 0, vol: 1.1 },
        { inst: 'brass', play: 'tune', oct: -1, vol: 0.9 },
        { inst: 'spicc', play: 'ost', low: 38, seq: '0.000.000.000.10', vol: 0.95 },
        { inst: 'bass', play: 'bass', seq: '0.00.012', vol: 1 },
        { inst: 'taiko', play: 'drum', seq: '9..5..7.9..5..66', vol: 1.05 },
        { inst: 'tom', play: 'drum', seq: '..4.6...4.4.6.55', vol: 0.8 },
        { inst: 'choir', play: 'pad', low: 57, n: 3, vol: 0.44, hot: true },
      ],
      epic: [
        { inst: 'strings', play: 'tune', vol: 1.5 },
        { inst: 'brass', play: 'tune', oct: -1, vol: 1.15 },
        { inst: 'choir', play: 'pad', low: 57, n: 3, vol: 0.60 },
        { inst: 'spicc', play: 'ost', low: 38, seq: '0010001000100210', vol: 0.95 },
        { inst: 'bass', play: 'bass', seq: '00000012', vol: 1 },
        { inst: 'taiko', play: 'drum', seq: '9..5..7.9..57.77', vol: 1.05 },
        { inst: 'snare', play: 'drum', seq: '....8..3....8.44', vol: 0.9 },
        { inst: 'crash', play: 'drum', seq: '9...............', every: 4, vol: 1 },
        { inst: 'tom', play: 'drum', seq: '..5.5...5.5.5.55', vol: 0.8, hot: true },
      ],
    },
  },

  boss_lord: {
    name: '鏽牙領主：王座之戰', bpm: 164, bar: 8, gain: 0.46, verb: 0.45,
    parts: {
      I: { chords: 'Em C Am B' },
      A: {
        chords: 'Em C D Em Em C Am B',
        tune: 'B4:2 E5:3 F#5:1 G5:2 | G5:3 E5:1 C5:4 | A5:3 G5:1 F#5:2 D5:2 | B5:6 B4:2 | E5:3 F#5:1 G5:2 B5:2 | C6:3 B5:1 G5:4 | A5:3 G5:1 E5:2 C5:2 | D#5:4 F#5:4',
      },
      B: {
        chords: 'C D Bm Em C D Am B',
        tune: 'G5:2 C6:2 E6:4 | D6:3 C6:1 A5:4 | D6:3 B5:1 F#5:4 | G5:2 F#5:2 E5:4 | E5:2 G5:2 C6:4 | D6:3 A5:1 F#5:4 | C6:3 B5:1 A5:4 | B5:4 D#6:4',
      },
    },
    form: [['I', 'throne'], ['A', 'duel'], ['A', 'epic'], ['B', 'epic'], ['I', 'throne'], ['A', 'epic'], ['B', 'epic']],
    bands: {
      throne: [
        { inst: 'choir', play: 'pad', low: 52, n: 4, vol: 0.80 },
        { inst: 'brass', play: 'pad', low: 40, n: 2, vol: 0.7 },
        { inst: 'taiko', play: 'drum', seq: '9...9...9.7.7777', vol: 1.05 },
        { inst: 'spicc', play: 'ost', low: 40, seq: '0123210001232101', vol: 0.8 },
        { inst: 'swell', play: 'drum', seq: '........8.......', every: 4, vol: 1 },
      ],
      duel: [
        { inst: 'brass', play: 'tune', oct: -1, vol: 1.3 },
        { inst: 'spicc', play: 'ost', low: 40, seq: '0010201000102012', vol: 0.95 },
        { inst: 'steel', play: 'strum', low: 40, seq: 'ddudd.du', vol: 0.55 },
        { inst: 'bass', play: 'bass', seq: '00000012', vol: 1 },
        { inst: 'taiko', play: 'drum', seq: '9.4.4.7.9.44..77', vol: 1 },
        { inst: 'snare', play: 'drum', seq: '....8..3....8.34', vol: 1 },
        { inst: 'choir', play: 'pad', low: 57, n: 3, vol: 0.56, hot: true },
      ],
      epic: [
        { inst: 'strings', play: 'tune', vol: 1.6 },
        { inst: 'brass', play: 'tune', oct: -1, vol: 1.1 },
        { inst: 'choir', play: 'pad', low: 57, n: 3, vol: 0.72 },
        { inst: 'horn', play: 'pad', low: 47, n: 2, vol: 0.4 },
        { inst: 'spicc', play: 'ost', low: 40, seq: '0010201000102012', vol: 0.9 },
        { inst: 'bass', play: 'bass', seq: '00000012', vol: 1 },
        { inst: 'taiko', play: 'drum', seq: '9.5.5.7.9.55.777', vol: 1.05 },
        { inst: 'snare', play: 'drum', seq: '....8.34....8344', vol: 1 },
        { inst: 'crash', play: 'drum', seq: '9...............', every: 4, vol: 1 },
        { inst: 'tom', play: 'drum', seq: '5.5.5.5.5.5.5.55', vol: 0.7, hot: true },
      ],
    },
  },
};

/**
 * 每一層塔的配樂：區域 id（data/worldMap.js › ZONES）、night、battle、boss（依 BOSS id）→ 曲子。
 * 新增樓層時加一筆，沒寫到的沿用第一層。
 */
export const FLOOR_MUSIC = {
  1: {
    start: 'town_start', mine: 'town_mine', tower: 'town_tower',
    forest: 'field', plains: 'field', plaza: 'field', highland: 'highland', maze: 'highland',
    tunnel: 'cave', tower1: 'labyrinth', tower2: 'labyrinth', tower3: 'labyrinth', towerTop: 'labyrinth',
    night: 'night', battle: 'battle', boss: 'boss_guard', lord: 'boss_lord',
  },
};
