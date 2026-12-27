import { ROADS, START_TOWN, MINE_TOWN, TOWER, TOWER_TOWN, BOSS_PLAZA, MOUNTAIN, PONDS, MAP_RADIUS, WAYPOINTS, toAxis } from '../../../data/worldMap.js';
import { tunnelLayout } from '../nature/tunnelLayout.js';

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

/** 道路線段的空間格子（每格 ROAD_CELL 公尺，線段登記到它外擴 ROAD_REACH 範圍內的每一格） */
const ROAD_CELL = 64;
export const ROAD_REACH = 48;
const roadGrid = new Map();
const cellKey = (i, j) => i * 100003 + j;
for (const s of ROAD_SEGS) {
  const i0 = Math.floor((Math.min(s.ax, s.bx) - ROAD_REACH - s.w) / ROAD_CELL);
  const i1 = Math.floor((Math.max(s.ax, s.bx) + ROAD_REACH + s.w) / ROAD_CELL);
  const j0 = Math.floor((Math.min(s.az, s.bz) - ROAD_REACH - s.w) / ROAD_CELL);
  const j1 = Math.floor((Math.max(s.az, s.bz) + ROAD_REACH + s.w) / ROAD_CELL);
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const k = cellKey(i, j);
      if (!roadGrid.has(k)) roadGrid.set(k, []);
      roadGrid.get(k).push(s);
    }
  }
}

/** 離道路邊緣多遠（負值 = 在路上）；超過 ROAD_REACH 公尺一律回傳 ROAD_REACH */
export function roadDist(x, z) {
  const list = roadGrid.get(cellKey(Math.floor(x / ROAD_CELL), Math.floor(z / ROAD_CELL)));
  if (!list) return ROAD_REACH;
  let d = ROAD_REACH;
  for (const s of list) d = Math.min(d, segDist(x, z, s.ax, s.az, s.bx, s.bz) - s.w);
  return d;
}

const dist = (x, z, o) => Math.hypot(x - o.x, z - o.z);

/** 隧道膠囊（世界座標，迷宮版面在 tunnelLayout.js） */
export const TUNNEL_CAPS = tunnelLayout().caps;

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
  if (dist(x, z, TOWER_TOWN) < TOWER_TOWN.radius + 10 + margin) return true;
  if (dist(x, z, TOWER) < TOWER.radius + 8 + margin) return true;
  if (dist(x, z, BOSS_PLAZA) < BOSS_PLAZA.radius + 10 + margin) return true;
  const [u] = toAxis(x, z);
  if (u > MOUNTAIN.u0 - 14 - margin && u < MOUNTAIN.u1 + 14 + margin) return true;
  if (PONDS.some((p) => dist(x, z, p) < p.r + 3 + margin)) return true;
  if (homes.some((h) => dist(x, z, h) < h.r + margin)) return true;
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

/**
 * 野外的房子（木屋或起始之鎮那種木架構房屋）：沿著道路偶爾一戶，再撒幾戶在離路比較遠的野地。
 * 每戶 { x, z, ry（正面朝向）, kind: 'cabin' | 'house', w, d, floors, extra: 'woodpile' | 'garden' | null, r（佔地半徑） }。
 * 只是位置資料（不碰 Three.js）：地形在這裡整平（height.js）、樹和怪物避開（isBuiltUp），建模在 wildHouses.js。
 */
let homes = []; // isBuiltUp 用（HOMESTEADS 產生時還是空的）
export const HOMESTEADS = (() => {
  let a = 90210;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [];
  const ok = (x, z, r) =>
    Math.hypot(x, z) < MAP_RADIUS - 80 &&
    !isBuiltUp(x, z, r) &&
    roadDist(x, z) > r + 1 &&
    [MINE_TOWN, TOWER_TOWN, BOSS_PLAZA].every((t) => dist(x, z, t) > t.radius + 70) &&
    Math.abs(toAxis(x, z)[0] - (MOUNTAIN.u0 + MOUNTAIN.u1) / 2) > (MOUNTAIN.u1 - MOUNTAIN.u0) / 2 + 40 &&
    !PONDS.some((p) => dist(x, z, p) < p.r + r + 10) &&
    dist(x, z, START_TOWN) > START_TOWN.moat[1] + 90 &&
    dist(x, z, TOWER) > TOWER.radius + 120 &&
    !WAYPOINTS.some((w) => dist(x, z, w) < 60) &&
    out.every((h) => dist(x, z, h) > 150);
  const make = (x, z, ry) => {
    const cabin = rnd() < 0.55;
    const w = cabin ? 5 + rnd() * 2 : 6 + rnd() * 2.5;
    const d = cabin ? 4.5 + rnd() * 1.5 : 5.5 + rnd() * 2;
    const ex = rnd();
    return { x, z, ry, kind: cabin ? 'cabin' : 'house', w, d, floors: cabin ? 1 : 1 + (rnd() < 0.5 ? 1 : 0), extra: ex < 0.4 ? 'woodpile' : ex < 0.75 ? 'garden' : null, r: Math.hypot(w, d) / 2 + 7 };
  };
  // 沿路：每隔一段路考慮一次，房子在路旁 15~22 公尺、正面朝路
  for (const road of ROADS) {
    if (road.mine) continue;
    let next = 120 + rnd() * 200;
    let walked = 0;
    for (let i = 0; i < road.pts.length - 1; i++) {
      const [ax, az] = road.pts[i];
      const [bx, bz] = road.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      walked += len;
      if (walked < next) continue;
      walked = 0;
      next = 260 + rnd() * 380;
      const side = rnd() < 0.5 ? -1 : 1;
      const off = road.w + 15 + rnd() * 7;
      const nx = (-(bz - az) / len) * side;
      const nz = ((bx - ax) / len) * side;
      const x = ax + nx * off;
      const z = az + nz * off;
      const h = make(x, z, Math.atan2(-nx, -nz) + (rnd() - 0.5) * 0.3);
      if (ok(x, z, h.r)) out.push(h);
    }
  }
  // 野地：離路遠一點的獨棟（正面朝向隨機）
  for (let k = 0, placed = 0; k < 400 && placed < 7; k++) {
    const ang = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * (MAP_RADIUS - 100);
    const x = Math.sin(ang) * rr;
    const z = Math.cos(ang) * rr;
    const h = make(x, z, rnd() * Math.PI * 2);
    if (roadDist(x, z) > 40 && ok(x, z, h.r)) {
      out.push(h);
      placed++;
    }
  }
  return out;
})();
homes = HOMESTEADS;
