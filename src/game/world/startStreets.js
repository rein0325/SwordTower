import { seeded } from './materials.js';

/**
 * 起始之鎮的街道網（城鎮中心為原點的局部座標，x 朝東、z 朝南）。
 *
 * 做法：一張略為扭曲的棋盤格。
 *   - 四條主街（十字）從城門通到市集廣場，中段稍微彎一下。
 *   - 其他格線的交叉點各自亂移幾公尺，再隨機拿掉一些路段，
 *     所以街廓大小不一、有死巷、有歪斜，看起來像慢慢長出來的城鎮。
 *   - 廣場與幾塊小廣場（教堂前、工匠廣場）用矩形表示。
 *
 * 地面著色（terrain.js）、小地圖（mapData.js）、蓋房子（startTown.js）都讀這一份。
 */

/** 不蓋房子的建築與 NPC 位置 [x, z, r] */
export const TOWN_RESERVED = [
  [-30, -58, 20], // 教堂
  [22, -38, 11], // 酒館
  [50, 42, 10], // 鐵匠鋪
  [6, 20, 3],
  [-6, 20, 3],
  [30, 38, 3],
];

/** 鋪磚的矩形廣場 { x0, x1, z0, z1 } */
export const SQUARES = [
  { x0: -34, x1: 34, z0: -28, z1: 28, name: 'plaza' }, // 市集廣場
  { x0: -42, x1: -18, z0: -42, z1: -26 }, // 教堂前
  { x0: 22, x1: 60, z0: 10, z1: 50 }, // 工匠廣場（鍛造台、烹飪爐、調藥桌）
];

export const PLAZA = SQUARES[0];

const LINES = [-212, -158, -104, -52, 0, 52, 104, 158, 212];
const INNER = 226; // 交叉點要在這個半徑內
const CLIP = 236; // 通往城牆的死巷最遠到這裡

function buildStreets() {
  const rand = seeded(4242);
  const n = LINES.length;
  // 交叉點：主街上的點只在垂直方向小幅彎曲，城門附近保持筆直
  const node = [];
  for (let i = 0; i < n; i++) {
    node.push([]);
    for (let j = 0; j < n; j++) {
      const x = LINES[i];
      const z = LINES[j];
      let jx = (rand() - 0.5) * 16;
      let jz = (rand() - 0.5) * 16;
      if (x === 0) jx = Math.abs(z) === 104 ? (rand() < 0.5 ? -5 : 5) : 0;
      if (z === 0) jz = Math.abs(x) === 104 ? (rand() < 0.5 ? -5 : 5) : 0;
      if (x === 0 && Math.abs(z) <= 52) jz = 0;
      if (z === 0 && Math.abs(x) <= 52) jx = 0;
      node[i].push([x + jx, z + jz]);
    }
  }
  const inside = (p) => Math.hypot(p[0], p[1]) < INNER;
  const streets = [];
  const add = (a, b, w, main = false) => streets.push({ a, b, w, main });

  const clipTo = (a, b) => {
    // a 在裡面、b 在外面：截到半徑 CLIP
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 20; k++) {
      const t = (lo + hi) / 2;
      const x = a[0] + (b[0] - a[0]) * t;
      const z = a[1] + (b[1] - a[1]) * t;
      if (Math.hypot(x, z) < CLIP) lo = t;
      else hi = t;
    }
    return [a[0] + (b[0] - a[0]) * lo, a[1] + (b[1] - a[1]) * lo];
  };

  const blockedByYard = (a, b) => {
    // 穿過工匠廣場、教堂、酒館的路段拿掉
    for (let k = 0; k <= 10; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / 10;
      const z = a[1] + ((b[1] - a[1]) * k) / 10;
      if (TOWN_RESERVED.slice(0, 3).some(([rx, rz, r]) => Math.hypot(x - rx, z - rz) < r + 2)) return true;
      if (SQUARES.slice(1).some((s) => x > s.x0 - 1 && x < s.x1 + 1 && z > s.z0 - 1 && z < s.z1 + 1)) return true;
    }
    return false;
  };

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      for (const [di, dj] of [[1, 0], [0, 1]]) {
        const i2 = i + di;
        const j2 = j + dj;
        if (i2 >= n || j2 >= n) continue;
        const a = node[i][j];
        const b = node[i2][j2];
        const main = (dj === 1 && LINES[i] === 0) || (di === 1 && LINES[j] === 0);
        const r = rand();
        if (main) {
          if (inside(a) || inside(b)) add(a, b, 5, true);
          continue;
        }
        const ia = inside(a);
        const ib = inside(b);
        if (!ia && !ib) continue;
        if (blockedByYard(a, b)) continue;
        if (ia && ib) {
          if (r < 0.2) continue; // 隨機拿掉一些，街廓才會大小不一
          add(a, b, r < 0.55 ? 2.4 : 3.2);
        } else if (r < 0.65) {
          add(ia ? a : b, clipTo(ia ? a : b, ia ? b : a), 2.2); // 通往城牆的小巷
        }
      }
    }
  }
  // 主街一路延伸過城門與吊橋
  const mid = (n - 1) / 2;
  for (const [i, j, gx, gz] of [[mid, 0, 0, -272], [mid, n - 1, 0, 272], [0, mid, -272, 0], [n - 1, mid, 272, 0]]) {
    const p = node[i][j];
    const q = inside(p) ? p : [Math.sign(gx) * 200, Math.sign(gz) * 200];
    add(q, [gx, gz], 5, true);
  }
  return streets;
}

export const STREETS = buildStreets();

function segDist(px, pz, a, b) {
  const ex = b[0] - a[0];
  const ez = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * ex + (pz - a[1]) * ez) / (ex * ex + ez * ez)));
  return Math.hypot(px - a[0] - ex * t, pz - a[1] - ez * t);
}

/** 到最近路面邊緣的距離（負值表示在路面上）。局部座標 */
export function streetDist(lx, lz) {
  let d = Infinity;
  for (const s of STREETS) d = Math.min(d, segDist(lx, lz, s.a, s.b) - s.w);
  for (const s of SQUARES) {
    const qx = Math.max(s.x0 - lx, 0, lx - s.x1);
    const qz = Math.max(s.z0 - lz, 0, lz - s.z1);
    const out = Math.hypot(qx, qz);
    const inn = Math.min(lx - s.x0, s.x1 - lx, lz - s.z0, s.z1 - lz);
    d = Math.min(d, out > 0 ? out : -inn);
  }
  return d;
}

/** 給 terrain.js 的 GLSL：街道線段與廣場 */
export function streetsGLSL(f) {
  const segs = STREETS.map((s) => `vec4(${f(s.a[0])}, ${f(s.a[1])}, ${f(s.b[0])}, ${f(s.b[1])})`).join(', ');
  const ws = STREETS.map((s) => f(s.w)).join(', ');
  const sq = SQUARES.map((s) => `vec4(${f(s.x0)}, ${f(s.z0)}, ${f(s.x1)}, ${f(s.z1)})`).join(', ');
  return `
const int NSS = ${STREETS.length};
const vec4 SSEG[NSS] = vec4[NSS](${segs});
const float SSW[NSS] = float[NSS](${ws});
const int NSQ = ${SQUARES.length};
const vec4 SSQ[NSQ] = vec4[NSQ](${sq});
float startStreetD(vec2 q){
  float d = 1e9;
  for (int i = 0; i < NSS; i++) d = min(d, segD(q, SSEG[i].xy, SSEG[i].zw) - SSW[i]);
  for (int i = 0; i < NSQ; i++){
    vec2 c = (SSQ[i].xy + SSQ[i].zw) * 0.5, h = (SSQ[i].zw - SSQ[i].xy) * 0.5;
    vec2 e = abs(q - c) - h;
    d = min(d, length(max(e, 0.0)) + min(max(e.x, e.y), 0.0));
  }
  return d;
}`;
}
