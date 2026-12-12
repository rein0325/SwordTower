import { MAP_RADIUS, TOWER_INSIDE } from '../../data/worldMap.js';
import { heightAt } from '../world/height.js';
import { towerLayout, towerCapDist } from '../world/towerLayout.js';

const CELL = 16;

/** 鏡頭用：沒有填 h 的障礙物，依種類估計的高度（公尺） */
const VIEW_H = {
  house: 14,
  church: 30,
  cabin: 6,
  stall: 2.8,
  wall: 20,
  palisade: 3.2,
  ruin: 4,
  tower: 30,
  bigtower: 700,
  pillar: 10,
  twall: 12,
  palace: 34,
};

/**
 * 碰撞：
 * - 圓形障礙物（樹、石頭、柱子）與線段牆（城牆、房屋、迷宮牆），放進空間格子只檢查附近的
 * - 地形限制（山脈只能走隧道、護城河只能走橋）：world.constraints，每個是 (body) => void
 * - NPC、安全區、地圖邊界、角色互推
 *
 * 障礙物格式：圓 { x, z, r, h? }；牆 { ax, az, bx, bz, r, h?, off? }
 * h：頂部高度，跳得上去就能站（groundAt）；off = true 時暫時不擋（例如打開的柵欄）。
 */
export class CollisionSystem {
  constructor(game) {
    this.game = game;
    this.grid = new Map();
    for (const o of game.world.obstacles) this.add(o);
  }

  key(cx, cz) {
    return cx * 100003 + cz;
  }

  /** 加入障礙物（圓或線段），之後也可以動態加入 */
  add(o) {
    let x0, x1, z0, z1;
    if (o.ax !== undefined) {
      x0 = Math.min(o.ax, o.bx) - o.r;
      x1 = Math.max(o.ax, o.bx) + o.r;
      z0 = Math.min(o.az, o.bz) - o.r;
      z1 = Math.max(o.az, o.bz) + o.r;
    } else {
      x0 = o.x - o.r;
      x1 = o.x + o.r;
      z0 = o.z - o.r;
      z1 = o.z + o.r;
    }
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        const k = this.key(cx, cz);
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(o);
      }
    }
  }

  /** 和陣列一樣的介面：entity 建構時呼叫 obstacles.push(o) */
  push(o) {
    this.add(o);
  }

  /**
   * 鏡頭視線檢查：(x, y, z) 是否在建築或牆裡面。
   * 障礙物沒填 h 時，依小地圖種類 map 用 VIEW_H 的預設高度（房子、城牆、塔都會擋鏡頭）；
   * 沒有種類也沒有高度的（山腳的柵欄柱等）不擋。
   */
  blocksView(x, y, z) {
    // 塔內：通道外面都是岩壁（碰撞用 constraints，不在障礙物格子裡）
    if (z > 4000) {
      for (const f of towerLayout().floors) {
        if (Math.hypot(x - f.x, z - f.z) > f.R + 6) continue;
        if (y < TOWER_INSIDE.wallH && towerCapDist(f, x, z).d > -0.3) return true;
      }
    }
    for (const o of this.near(x, z)) {
      if (o.off) continue;
      const top = o.h || VIEW_H[o.map];
      if (!top || y > top + 0.2) continue;
      if (o.ax === undefined) {
        if (Math.hypot(x - o.x, z - o.z) < o.r + 0.3) return true;
        continue;
      }
      const dx = o.bx - o.ax;
      const dz = o.bz - o.az;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - o.ax) * dx + (z - o.az) * dz) / l2));
      if (Math.hypot(x - o.ax - dx * t, z - o.az - dz * t) < o.r + 0.3) return true;
    }
    return false;
  }

  /** (x, z) 附近的障礙物 */
  near(x, z) {
    return this.grid.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL))) || EMPTY;
  }

  /** 把 body 推出以 (x, z) 為圓心、半徑 r 的圓 */
  static pushFromCircle(body, x, z, r) {
    const dx = body.pos.x - x;
    const dz = body.pos.z - z;
    const d = Math.hypot(dx, dz);
    const min = r + body.radius;
    if (d < min && d > 1e-4) {
      body.pos.x = x + (dx / d) * min;
      body.pos.z = z + (dz / d) * min;
    }
  }

  /** 把 body 推出線段牆（膠囊） */
  static pushFromSegment(body, s) {
    const ex = s.bx - s.ax;
    const ez = s.bz - s.az;
    const len2 = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((body.pos.x - s.ax) * ex + (body.pos.z - s.az) * ez) / len2));
    CollisionSystem.pushFromCircle(body, s.ax + ex * t, s.az + ez * t, s.r);
  }

  /**
   * 地面高度：地形起伏（world/height.js）；有高度 h（絕對高度）的障礙物（矮石頭、台階）站得上去。
   * y 是目前腳底高度，只有從上方落下（或已經站在上面）才算數。
   * 台階（step: true）整個半徑都踩得到，其他的只算 r × 0.8（站在石頭邊緣會滑下來）。
   */
  groundAt(x, z, y = 0) {
    let g = heightAt(x, z);
    for (const o of this.near(x, z)) {
      if (!o.h || o.off || o.h > y + 0.35 || o.ax !== undefined) continue;
      if (Math.hypot(x - o.x, z - o.z) < (o.step ? o.r + 0.3 : o.r * 0.8)) g = Math.max(g, o.h);
    }
    return g;
  }

  /** (x, z) 是否在障礙物裡（生怪位置、採集點擺放檢查用） */
  blocked(x, z) {
    for (const o of this.near(x, z)) {
      if (o.off) continue;
      if (o.ax === undefined) {
        if (Math.hypot(x - o.x, z - o.z) < o.r) return true;
      } else {
        const ex = o.bx - o.ax;
        const ez = o.bz - o.az;
        const t = Math.max(0, Math.min(1, ((x - o.ax) * ex + (z - o.az) * ez) / (ex * ex + ez * ez || 1)));
        if (Math.hypot(x - o.ax - ex * t, z - o.az - ez * t) < o.r) return true;
      }
    }
    return false;
  }

  resolve(b) {
    const g = this.game;
    for (const o of this.near(b.pos.x, b.pos.z)) {
      if (o.off) continue;
      if (o.h && b.pos.y >= o.h - 0.35) continue; // 已經跳上去了，不再推開
      if (o.ax !== undefined) CollisionSystem.pushFromSegment(b, o);
      else CollisionSystem.pushFromCircle(b, o.x, o.z, o.r);
    }
    for (const n of g.npcs) {
      if (Math.abs(n.pos.x - b.pos.x) < 4 && Math.abs(n.pos.z - b.pos.z) < 4) CollisionSystem.pushFromCircle(b, n.pos.x, n.pos.z, n.radius);
    }
    if (b !== g.player) g.safeZone.pushOut(b); // 敵人進不了安全區
    for (const c of g.world.constraints) c(b);

    // 地圖邊界：高塔內部在圈外很遠的地方（圈外 300 公尺以上就不管），由塔內的牆圍住
    const d = Math.hypot(b.pos.x, b.pos.z);
    const R = MAP_RADIUS - 30;
    if (d > R && d < MAP_RADIUS + 300) {
      b.pos.x *= R / d;
      b.pos.z *= R / d;
    }
  }

  update() {
    const g = this.game;
    const bodies = [g.player, ...g.enemies.filter((e) => e.alive && e.active !== false)];
    for (const b of bodies) if (b.state !== 'sit') this.resolve(b); // 坐在長椅上不要被長椅推開

    // 角色互推（BOSS 不會被推動）；只算彼此靠近的
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const min = a.radius + b.radius;
        if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
        const d = Math.hypot(dx, dz);
        if (d >= min || d < 1e-4) continue;
        const push = min - d;
        const nx = dx / d;
        const nz = dz / d;
        const wa = a.isBoss ? 0 : b.isBoss ? 1 : 0.5;
        const wb = b.isBoss ? 0 : a.isBoss ? 1 : 0.5;
        a.pos.x -= nx * push * wa;
        a.pos.z -= nz * push * wa;
        b.pos.x += nx * push * wb;
        b.pos.z += nz * push * wb;
      }
    }
  }
}

const EMPTY = [];
