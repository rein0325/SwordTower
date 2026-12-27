import { Music } from '../../fx/music.js';

const FIGHTING = ['chase', 'windup', 'lunge', 'recover', 'flinch', 'stagger'];

/**
 * 配樂與環境音的選擇：依遊戲狀態、區域、日夜、是否在戰鬥，決定播哪一種氣氛（fx/music.js › MOODS）。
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
    if (g.state === 'title' || g.state === 'boot') return 'title';
    if (g.bosses.some((b) => b.alive && b.engaged)) return 'boss';
    const now = performance.now();
    if (g.fieldEnemies.some((e) => e.alive && FIGHTING.includes(e.state))) this.fightUntil = now + 5000;
    if (now < this.fightUntil && !g.player.dead) return 'battle';
    const z = g.zones.zone;
    if (g.player.area || z === 'tunnel') return 'dark';
    if (g.dayNight.phase === 'night') return 'night';
    if (g.zones.info?.safe) return 'town';
    return z === 'highland' || z === 'maze' ? 'highland' : 'field';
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
