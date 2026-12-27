import { seeded } from '../core/materials.js';

/**
 * 起始之鎮的配置與街道網（城鎮中心為原點的局部座標，x 朝東、z 朝南）。
 *
 * 中心區（見 docs/企畫/第一層設計.md）：
 *   - 圓形大廣場，正中央是祭壇（重生點＋傳送石）
 *   - 南：黑鐵宮（正門朝北，裡面有攻略進度石碑），宮後是噴水池花園，花園往南接南門大街
 *   - 北：攤販市集街，盡頭有酒館
 *   - 西：西街商店（旅館、公會、鐵匠鋪、餐廳、藥水鋪）
 *   - 東：民宅與教堂；東北某條死巷底藏著情報商
 * 其他街道：一張略為扭曲的棋盤格，交叉點各自亂移、隨機拿掉路段，街廓大小不一。
 *
 * 地面著色（terrain.js）、小地圖（mapData.js）、蓋房子（startTown.js）都讀這一份。
 * NPC 與設施的世界座標寫在 data/quests.js、world/nature/placements.js，數字要和 TOWN 對得上。
 */

/** 地標（局部座標） */
export const TOWN = {
  plazaR: 45, // 圓形廣場半徑
  altar: { x: 0, z: 0, steps: [8.6, 7.6, 6.6], stepH: 0.3 }, // 三層八角台階（半徑）
  palace: { x: 0, z: 76, hx: 34, hz: 22, wallH: 13, door: 4 }, // 黑鐵宮：東西長 68（約廣場直徑 3/4）、南北深 44，正門朝北
  stele: { x: 0, z: 80 },
  garden: { x0: -34, x1: 34, z0: 104, z1: 142, fountain: [0, 123] },
  market: { x0: -13, x1: 13, z0: -112, z1: -44 }, // 北邊市集街
  tavern: { x: -26, z: -104, ry: Math.PI / 2 }, // 市集盡頭，正面朝東
  church: { x: 82, z: 74, ry: Math.PI },
  // 西街商店：x 中心、在街的哪一側（-1 北、1 南）、寬、深
  shops: [
    { id: 'inn', name: '旅館', x: -68, side: -1, w: 18, d: 13 },
    { id: 'guild', name: '公會', x: -104, side: -1, w: 20, d: 14 },
    { id: 'smith', name: '鐵匠鋪', x: -64, side: 1, w: 15, d: 12 },
    { id: 'restaurant', name: '餐廳', x: -92, side: 1, w: 15, d: 12 },
    { id: 'apothecary', name: '藥水鋪', x: -118, side: 1, w: 13, d: 11 },
  ],
  alley: [[80, -5], [80, -26], [96, -26]], // 情報商的死巷（從東街往北再往東）
  merchant: { x: 95, z: -26 },
};

/** 商店中心（局部座標）：正面朝西街 */
export function shopSpot(s) {
  const z = s.side * (WEST_W + 1 + s.d / 2);
  return { x: s.x, z, ry: s.side < 0 ? 0 : Math.PI };
}
const WEST_W = 5; // 西街半寬

/** 不蓋房子的範圍 [x, z, r]；block = true 的也會拿掉穿過去的小路 */
export const TOWN_RESERVED = [
  [TOWN.church.x, TOWN.church.z, 22, true],
  [TOWN.tavern.x, TOWN.tavern.z, 10, true],
  ...TOWN.shops.map((s) => {
    const p = shopSpot(s);
    return [p.x, p.z, Math.hypot(s.w, s.d) / 2 + 1, true];
  }),
  [TOWN.merchant.x, TOWN.merchant.z, 3.5, false],
];

/** 大塊保留區（矩形），穿過去的路段（含主街）都拿掉 */
const BLOCKS = [
  { x0: -44, x1: 44, z0: 46, z1: 144 }, // 黑鐵宮＋花園
];

/** 鋪磚的矩形 { x0, x1, z0, z1 } */
export const SQUARES = [
  { x0: -10, x1: 10, z0: 40, z1: 56 }, // 黑鐵宮正門前
  { x0: -33, x1: 33, z0: 54, z1: 98 }, // 黑鐵宮室內（地板下不長草）
  TOWN.market,
];
/** 鋪磚的圓 [x, z, r] */
export const CIRCLES = [[0, 0, TOWN.plazaR]];

const LINES = [-212, -158, -104, -52, 0, 52, 104, 158, 212];
const INNER = 226;
const CLIP = 236;

function buildStreets() {
  const rand = seeded(4242);
  const n = LINES.length;
  const node = [];
  for (let i = 0; i < n; i++) {
    node.push([]);
    for (let j = 0; j < n; j++) {
      const x = LINES[i];
      const z = LINES[j];
      let jx = (rand() - 0.5) * 16;
      let jz = (rand() - 0.5) * 16;
      if (x === 0) jx = Math.abs(z) === 158 ? (rand() < 0.5 ? -5 : 5) : 0; // 主街只在遠處彎一下
      if (z === 0) jz = x === 104 ? (rand() < 0.5 ? -5 : 5) : 0; // 西街保持筆直（兩旁是商店）
      if (x === 0 && Math.abs(z) <= 104) jz = 0;
      if (z === 0 && Math.abs(x) <= 52) jx = 0;
      node[i].push([x + jx, z + jz]);
    }
  }
  const inside = (p) => Math.hypot(p[0], p[1]) < INNER;
  const streets = [];
  const add = (a, b, w, main = false) => streets.push({ a, b, w, main });

  const clipTo = (a, b) => {
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 20; k++) {
      const t = (lo + hi) / 2;
      if (Math.hypot(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) < CLIP) lo = t;
      else hi = t;
    }
    return [a[0] + (b[0] - a[0]) * lo, a[1] + (b[1] - a[1]) * lo];
  };
  const crosses = (a, b, main) => {
    for (let k = 0; k <= 20; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / 20;
      const z = a[1] + ((b[1] - a[1]) * k) / 20;
      if (BLOCKS.some((s) => x > s.x0 - 2 && x < s.x1 + 2 && z > s.z0 - 2 && z < s.z1 + 2)) return true;
      if (main) continue;
      if (TOWN_RESERVED.some(([rx, rz, r, block]) => block && Math.hypot(x - rx, z - rz) < r + 3)) return true;
      if (x > TOWN.market.x0 - 3 && x < TOWN.market.x1 + 3 && z > TOWN.market.z0 && z < TOWN.market.z1) return true;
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
        if (crosses(a, b, main)) continue;
        if (main) {
          if (inside(a) || inside(b)) add(a, b, 5, true);
          continue;
        }
        const ia = inside(a);
        const ib = inside(b);
        if (!ia && !ib) continue;
        if (ia && ib) {
          if (r < 0.2) continue;
          add(a, b, r < 0.55 ? 2.4 : 3.2);
        } else if (r < 0.65) {
          add(ia ? a : b, clipTo(ia ? a : b, ia ? b : a), 2.2);
        }
      }
    }
  }
  const mid = (n - 1) / 2;
  const at = (x, z) => node[LINES.indexOf(x)][LINES.indexOf(z)];
  // 主街延伸過城門
  for (const [i, j, gx, gz] of [[mid, 0, 0, -272], [mid, n - 1, 0, 272], [0, mid, -272, 0], [n - 1, mid, 272, 0]]) {
    const p = node[i][j];
    add(inside(p) ? p : [Math.sign(gx) * 200, Math.sign(gz) * 200], [gx, gz], 5, true);
  }
  // 黑鐵宮兩側的路通到後花園，花園往南接南門大街，往東西接回棋盤
  const G = TOWN.garden;
  const side = TOWN.palace.hx + 6;
  for (const s of [-1, 1]) {
    add([s * side, 40], [s * side, G.fountain[1]], 3, true);
    add([s * side, G.fountain[1]], at(s * 52, 104), 2.6);
  }
  add([-side, G.fountain[1]], [side, G.fountain[1]], 2.6, true);
  add([0, G.fountain[1]], at(0, 158), 5, true);
  // 情報商的死巷
  for (let k = 0; k < TOWN.alley.length - 1; k++) add(TOWN.alley[k], TOWN.alley[k + 1], 1.5);
  return streets;
}

export const STREETS = buildStreets();

function segDist(px, pz, a, b) {
  const ex = b[0] - a[0];
  const ez = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * ex + (pz - a[1]) * ez) / (ex * ex + ez * ez)));
  return Math.hypot(px - a[0] - ex * t, pz - a[1] - ez * t);
}

/** 到最近路面邊緣的距離（負值表示在路面上）。局部座標；withPlaza = false 時不算圓形廣場（找路口用） */
export function streetDist(lx, lz, withPlaza = true) {
  let d = Infinity;
  for (const s of STREETS) d = Math.min(d, segDist(lx, lz, s.a, s.b) - s.w);
  for (const s of SQUARES) {
    const qx = Math.max(s.x0 - lx, 0, lx - s.x1);
    const qz = Math.max(s.z0 - lz, 0, lz - s.z1);
    const out = Math.hypot(qx, qz);
    const inn = Math.min(lx - s.x0, s.x1 - lx, lz - s.z0, s.z1 - lz);
    d = Math.min(d, out > 0 ? out : -inn);
  }
  if (withPlaza) for (const [cx, cz, r] of CIRCLES) d = Math.min(d, Math.hypot(lx - cx, lz - cz) - r);
  return d;
}

/** 在黑鐵宮＋花園範圍裡（不蓋民宅） */
export function inPalaceBlock(lx, lz) {
  return BLOCKS.some((s) => lx > s.x0 && lx < s.x1 && lz > s.z0 && lz < s.z1);
}

/**
 * 街道距離表（局部座標 ±half 公尺，每 px 公尺一格）：值 = 離街道邊緣多遠，負的在街上，夾在 ±limit。
 * terrain.js 烘成貼圖；以前在 shader 裡逐段算，每個像素要跑上百段，是整個遊戲最慢的地方。
 */
export function streetDistanceField(half, px, limit) {
  const n = Math.round((half * 2) / px);
  const out = new Float32Array(n * n).fill(limit);
  const fill = (x0, z0, x1, z1, dist) => {
    const idx = (v) => Math.floor((v + half) / px);
    for (let j = Math.max(0, idx(z0 - limit)); j <= Math.min(n - 1, idx(z1 + limit)); j++) {
      for (let i = Math.max(0, idx(x0 - limit)); i <= Math.min(n - 1, idx(x1 + limit)); i++) {
        const d = dist(-half + (i + 0.5) * px, -half + (j + 0.5) * px);
        if (d < out[j * n + i]) out[j * n + i] = Math.max(-limit, d);
      }
    }
  };
  for (const { a, b, w } of STREETS) {
    const ex = b[0] - a[0];
    const ez = b[1] - a[1];
    const ee = ex * ex + ez * ez || 1;
    fill(Math.min(a[0], b[0]) - w, Math.min(a[1], b[1]) - w, Math.max(a[0], b[0]) + w, Math.max(a[1], b[1]) + w, (x, z) => {
      const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / ee));
      return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) - w;
    });
  }
  for (const s of SQUARES) {
    fill(s.x0, s.z0, s.x1, s.z1, (x, z) => {
      const dx = Math.abs(x - (s.x0 + s.x1) / 2) - (s.x1 - s.x0) / 2;
      const dz = Math.abs(z - (s.z0 + s.z1) / 2) - (s.z1 - s.z0) / 2;
      return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
    });
  }
  const R = TOWN.plazaR;
  fill(-R, -R, R, R, (x, z) => Math.hypot(x, z) - R);
  return { data: out, n };
}
