// 碰撞：障礙物、地面高度、安全區與地圖邊界、角色互推
import { MAP_RADIUS, TOWER_INSIDE } from '../../../data/worldMap.js';
import { heightAt } from '../../world/nature/height.js';
import { towerLayout, towerCapDist } from '../../world/tower/towerLayout.js';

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
  twall: 23,
  palace: 34,
};

/**
 * 碰撞：
 * - 圓形障礙物（樹、石頭、柱子）與線段牆（城牆、房屋、迷宮牆），放進空間格子只檢查附近的
 * - 地形限制（山脈只能走隧道、護城河只能走橋）：world.constraints，每個是 (body) => void
 * - NPC、安全區、地圖邊界、角色互推
 *
 * 障礙物格式：圓 { x, z, r, h? }；牆 { ax, az, bx, bz, r, h?, off?, box? }（box = 直角方框，rectCollider 產生）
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
      const r = o.box ? o.r * 1.5 : o.r; // 方框的轉角比圓頭多出去
      x0 = Math.min(o.ax, o.bx) - r;
      x1 = Math.max(o.ax, o.bx) + r;
      z0 = Math.min(o.az, o.bz) - r;
      z1 = Math.max(o.az, o.bz) + r;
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
      if (segDistance(o, x, z)[0] < 0.3) return true;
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
    const [d, px, pz] = segDistance(s, body.pos.x, body.pos.z);
    if (d >= body.radius) return;
    // 往最近點的外側推到剛好貼著（在裡面時方向反過來）
    let nx = body.pos.x - px;
    let nz = body.pos.z - pz;
    const n = Math.hypot(nx, nz);
    if (n < 1e-5) return;
    if (d < 0) {
      nx = -nx;
      nz = -nz;
    }
    body.pos.x = px + (nx / n) * body.radius;
    body.pos.z = pz + (nz / n) * body.radius;
  }

  /**
   * 地面高度：地形起伏（world/nature/height.js）；有高度 h（絕對高度）的障礙物（矮石頭、台階）站得上去。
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
      } else if (segDistance(o, x, z)[0] < 0) return true;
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

/**
 * (x, z) 到線段牆的有號距離（負值 = 在裡面）。
 * box: true（rectCollider 產生的矩形建築）用方框算，轉角是直角；其他是兩端圓頭的膠囊。
 * 回傳 [距離, 最近點 x, 最近點 z]；在方框裡面時最近點是最近的那一面上的點。
 */
export function segDistance(o, x, z) {
  const ex = o.bx - o.ax;
  const ez = o.bz - o.az;
  const len = Math.hypot(ex, ez);
  if (!o.box || len < 1e-4) {
    const len2 = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((x - o.ax) * ex + (z - o.az) * ez) / len2));
    const px = o.ax + ex * t;
    const pz = o.az + ez * t;
    const d = Math.hypot(x - px, z - pz);
    const k = d > 1e-6 ? o.r / d : 0;
    return [d - o.r, px + (x - px) * k, pz + (z - pz) * k];
  }
  const ux = ex / len;
  const uz = ez / len;
  const mx = (o.ax + o.bx) / 2;
  const mz = (o.az + o.bz) / 2;
  const du = (x - mx) * ux + (z - mz) * uz; // 沿長邊
  const dv = (x - mx) * -uz + (z - mz) * ux; // 沿短邊
  const U = len / 2 + o.r;
  const V = o.r;
  const ou = Math.abs(du) - U;
  const ov = Math.abs(dv) - V;
  let cu, cv, d;
  if (ou > 0 || ov > 0) {
    cu = Math.max(-U, Math.min(U, du));
    cv = Math.max(-V, Math.min(V, dv));
    d = Math.hypot(Math.max(ou, 0), Math.max(ov, 0));
  } else if (ou > ov) {
    cu = Math.sign(du) * U;
    cv = dv;
    d = ou;
  } else {
    cu = du;
    cv = Math.sign(dv) * V;
    d = ov;
  }
  return [d, mx + ux * cu - uz * cv, mz + uz * cu + ux * cv];
}
