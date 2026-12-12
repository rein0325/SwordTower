import { ROADS, START_TOWN, MINE_TOWN, TOWER_TOWN, MAZE, BOSS_PLAZA, MOUNTAIN, PONDS, TUNNEL, toAxis, toWorld } from '../../data/worldMap.js';

/**
 * 地圖版面的 JS 判斷（擺放樹木、花、怪物、採集點用），和 terrain.js 的 GLSL 對應。
 * 道路是 ROADS 折線拆成的線段。
 */

export const ROAD_SEGS = [];
for (const r of ROADS) {
  for (let i = 0; i < r.pts.length - 1; i++) {
    const [ax, az] = r.pts[i];
    const [bx, bz] = r.pts[i + 1];
    ROAD_SEGS.push({ ax, az, bx, bz, w: r.w });
  }
}

export function segDist(x, z, ax, az, bx, bz) {
  const ex = bx - ax;
  const ez = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(x - ax - ex * t, z - az - ez * t);
}

/** 離道路邊緣多遠（負值 = 在路上） */
export function roadDist(x, z) {
  let d = Infinity;
  for (const s of ROAD_SEGS) d = Math.min(d, segDist(x, z, s.ax, s.az, s.bx, s.bz) - s.w);
  return d;
}

const dist = (x, z, o) => Math.hypot(x - o.x, z - o.z);

/** 隧道膠囊（世界座標） */
export const TUNNEL_CAPS = TUNNEL.caps.map(([u1, v1, u2, v2, hw]) => {
  const [ax, az] = toWorld(u1, v1);
  const [bx, bz] = toWorld(u2, v2);
  return { ax, az, bx, bz, hw };
});

/** 是否在隧道裡（含半寬） */
export function inTunnel(x, z, margin = 0) {
  return TUNNEL_CAPS.some((c) => segDist(x, z, c.ax, c.az, c.bx, c.bz) < c.hw + margin);
}

export function inMountain(x, z) {
  const [u] = toAxis(x, z);
  return u >= MOUNTAIN.u0 && u <= MOUNTAIN.u1;
}

/** 是否是「人造或特殊地面」：不擺樹、花、怪物（城鎮、廣場、道路、山脈、水池、迷宮區） */
export function isBuiltUp(x, z, margin = 0) {
  if (dist(x, z, START_TOWN) < START_TOWN.moat[1] + 12 + margin) return true;
  if (dist(x, z, MINE_TOWN) < MINE_TOWN.radius + 8 + margin) return true;
  if (dist(x, z, TOWER_TOWN) < MAZE.outer + 6 + margin) return true;
  if (dist(x, z, BOSS_PLAZA) < BOSS_PLAZA.radius + 10 + margin) return true;
  const [u] = toAxis(x, z);
  if (u > MOUNTAIN.u0 - 14 - margin && u < MOUNTAIN.u1 + 14 + margin) return true;
  if (PONDS.some((p) => dist(x, z, p) < p.r + 3 + margin)) return true;
  return roadDist(x, z) < 1.5 + margin;
}

/** 可重現的 2D 雜訊（0~1），給樹林疏密、花叢用 */
function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function vnoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  let fx = x - ix;
  let fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
