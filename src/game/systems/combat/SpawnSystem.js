import { ENEMY_TYPES } from '../../../data/config.js';
import { placements } from '../../world/nature/placements.js';
import { Enemy } from '../../entities/enemies/Enemy.js';

const SPAWN_R = 150; // 玩家進入這個距離，怪物群才出現
const DESPAWN_R = 220; // 離開這個距離（且沒在戰鬥）就收起來
const CHECK = 0.4; // 每幾秒檢查一次

/**
 * 野外怪物的出現與收起：地圖上有幾百群怪物（world/nature/placements.js），
 * 只有玩家附近的才建立 Enemy 物件並更新，遠的整群收起來（省效能）。
 * 目前場上的怪物放在 game.fieldEnemies，game.enemies = fieldEnemies + BOSS。
 */
export class SpawnSystem {
  constructor(game) {
    this.game = game;
    this.groups = placements().enemyGroups.filter((gr) => ENEMY_TYPES[gr.type]).map((def, i) => ({ def, i, list: null }));
    this.timer = 0;
  }

  /** 全部收起（換場景、重生時） */
  reset() {
    for (const gr of this.groups) this.despawn(gr);
    this.sync();
    this.timer = 0;
  }

  spawn(gr) {
    const { def } = gr;
    gr.list = [];
    for (let k = 0; k < def.count; k++) {
      let x = def.x;
      let z = def.z;
      if (def.count > 1) {
        const a = (k / def.count) * Math.PI * 2 + gr.i;
        x += Math.sin(a) * def.spread;
        z += Math.cos(a) * def.spread;
      }
      gr.list.push(new Enemy(this.game.scene, def.type, [x, 0, z], this.game));
    }
  }

  despawn(gr) {
    if (!gr.list) return;
    for (const e of gr.list) e.dispose(this.game.scene);
    gr.list = null;
  }

  sync() {
    const g = this.game;
    g.fieldEnemies = this.groups.flatMap((gr) => gr.list || []);
    g.enemies = [...g.fieldEnemies, ...g.bosses];
  }

  /** force = true：立刻檢查（傳送後） */
  update(dt, force = false) {
    this.timer -= dt;
    if (this.timer > 0 && !force) return;
    this.timer = CHECK;
    const p = this.game.player.pos;
    let changed = false;
    for (const gr of this.groups) {
      const d = Math.hypot(gr.def.x - p.x, gr.def.z - p.z);
      if (!gr.list && d < SPAWN_R) {
        this.spawn(gr);
        changed = true;
      } else if (gr.list && d > DESPAWN_R && gr.list.every((e) => e.state === 'idle' || e.state === 'dead' || e.state === 'return')) {
        this.despawn(gr);
        changed = true;
      }
    }
    if (changed) this.sync();
  }
}
