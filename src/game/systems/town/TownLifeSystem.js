import { START_TOWN, TOWN_GATES, GATE_HALF, TOWER_TOWN, TOWER_GATE_ANGLE, MINE_TOWN, mineRadius } from '../../../data/worldMap.js';
import { SEATS } from '../../world/town/benches.js';
import { Guard } from '../../entities/town/Guard.js';

const SEAT_R = 0.5; // 坐下的互動距離（從座位邊緣算）

/**
 * 城鎮生活：
 *   - 長椅：走到長椅前按 E 坐下（Player 的 'sit' 狀態），移動、跳、再按 E 就站起來。座位在 world/town/benches.js › SEATS。
 *   - 城門警衛：起始之鎮四座城門、塔下小鎮城門各兩名，礦工小鎮兩個入口各一名（entities/town/Guard.js）。
 */
export class TownLifeSystem {
  constructor(game) {
    this.game = game;
    this.seats = SEATS.map((s) => ({ ...s, pos: { x: s.x, z: s.z } }));
    this.guards = [];
    let town = 'start'; // 警衛風格依城鎮（Guard.js › STYLES）
    const add = (x, z, facing) => this.guards.push(new Guard(game.scene, x, z, facing, this.guards.length, town));
    // 起始之鎮：城門內側兩邊，面朝城外
    for (const g of TOWN_GATES) {
      const a = Math.atan2(g.dir[0], g.dir[1]);
      const r = START_TOWN.radius - 6;
      for (const s of [-1, 1]) {
        const lat = s * (GATE_HALF - 1.6);
        add(START_TOWN.x + g.dir[0] * r + Math.cos(a) * lat, START_TOWN.z + g.dir[1] * r - Math.sin(a) * lat, a);
      }
    }
    // 塔下小鎮：城門內側
    town = 'tower';
    {
      const a = TOWER_GATE_ANGLE;
      const r = TOWER_TOWN.radius - 5;
      for (const s of [-1, 1]) add(TOWER_TOWN.x + Math.sin(a) * r + Math.cos(a) * s * 5, TOWER_TOWN.z + Math.cos(a) * r - Math.sin(a) * s * 5, a);
    }
    // 礦工小鎮：兩個入口各一名
    town = 'mine';
    for (const a of [Math.atan2(-1, 1), Math.atan2(1, -1)]) {
      const r = mineRadius(a) - 4;
      add(MINE_TOWN.x + Math.sin(a) * r + Math.cos(a) * 5, MINE_TOWN.z + Math.cos(a) * r - Math.sin(a) * 5, a);
    }
    for (const gd of this.guards) game.collision.push({ x: gd.pos.x, z: gd.pos.z, r: 0.45 });
  }

  /** E 鍵互動：附近的空座位 */
  interactables() {
    const p = this.game.player;
    if (p.state === 'sit') return [];
    const out = [];
    for (const s of this.seats) {
      if (Math.abs(s.x - p.pos.x) > 4 || Math.abs(s.z - p.pos.z) > 4) continue;
      out.push({ kind: 'seat', obj: s, r: SEAT_R, text: '坐下' });
    }
    return out;
  }

  sit(seat) {
    this.game.player.sitAt(seat, this.game);
  }

  update(dt) {
    const t = this.game.time;
    const p = this.game.player.pos;
    for (const g of this.guards) {
      if (Math.abs(g.pos.x - p.x) > 120 || Math.abs(g.pos.z - p.z) > 120) continue;
      g.update(dt, t);
    }
  }
}
