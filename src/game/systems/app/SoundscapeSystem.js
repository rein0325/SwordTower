import { FLOOR_MUSIC } from '../../../data/music.js';
import { Music } from '../../fx/music.js';

const FIGHTING = ['chase', 'windup', 'lunge', 'recover', 'flinch', 'stagger'];

/**
 * 配樂與環境音的選擇：依遊戲狀態、區域、日夜、是否在戰鬥，決定播哪一首（data/music.js › SONGS）。
 * 每層塔、每座城鎮、每隻 BOSS 的曲子寫在 FLOOR_MUSIC；BOSS 狂暴後配樂會加速並加入更多樂器。
 * 戰鬥音樂會在脫離戰鬥幾秒後才停，避免一直切換。
 */
export class SoundscapeSystem {
  constructor(game) {
    this.game = game;
    this.music = new Music(game.audio);
    game.audio.music = this.music;
    this.music.setVolumes(game.settings.get('music'), game.settings.get('ambience'));
    this.fightUntil = 0;
    this.timer = 0;
  }

  /** 每個畫面更新都呼叫（包含選單、標題） */
  update(dt) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.4;
      this.music.play(this.pickMood());
      this.music.ambience(this.pickAmbience());
    }
    this.music.update();
  }

  pickMood() {
    const g = this.game;
    const set = FLOOR_MUSIC[g.floor || 1] || FLOOR_MUSIC[1]; // g.floor：之後有第二層時由樓層系統設定
    const song = (id) => set[id] || FLOOR_MUSIC[1][id];
    this.music.hot = false;
    if (g.state === 'title' || g.state === 'boot') return 'title';
    const boss = g.bosses.find((b) => b.alive && b.engaged);
    if (boss) {
      this.music.hot = boss.phase2;
      return song(boss.typeId) || song('boss');
    }
    const now = performance.now();
    if (g.fieldEnemies.some((e) => e.alive && FIGHTING.includes(e.state))) this.fightUntil = now + 5000;
    if (now < this.fightUntil && !g.player.dead && !g.zones.info?.safe) return song('battle');
    const z = g.zones.zone;
    if (g.dayNight.phase === 'night' && !g.player.area && z !== 'tunnel') return song('night');
    return song(z) || song('plains');
  }

  pickAmbience() {
    const g = this.game;
    const z = g.zones.zone;
    if (g.player.area || z === 'tunnel') return { cave: 0.5 };
    const night = g.dayNight.phase === 'night';
    const town = g.zones.info?.safe;
    const forest = z === 'forest' || z === 'maze';
    return { wind: z === 'highland' ? 0.16 : 0.07, leaves: forest ? 0.05 : 0.02, birds: night ? 0 : town ? 0.4 : 1, crickets: night && !town ? 1 : 0 };
  }
}
