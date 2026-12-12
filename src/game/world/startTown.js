import * as THREE from 'three';
import { START_TOWN, TOWN_GATES, GATE_HALF } from '../../data/worldMap.js';
import { toon, seeded } from './materials.js';
import { Kit, rectCollider } from './kit.js';
import { STREETS, SQUARES, PLAZA, TOWN_RESERVED, streetDist } from './startStreets.js';

/**
 * 起始之鎮（中古世紀風格）：護城河、石砌城牆與塔樓、四座城門與吊橋、
 * 中央市集廣場（噴水池、攤販）、鐘樓教堂、酒館、工匠廣場，
 * 以及沿著土黃色磚塊街道（startStreets.js）一棟棟排開的木架構房屋。
 * 全部用 Kit 合併成少數幾個網格。碰撞（牆、房屋、攤販）推進 obstacles；
 * 護城河只能從橋上過（constraints）。
 */
const T = START_TOWN;
const R_WALL = T.radius;

const M = {
  stone: toon('#b9b0a0'),
  stoneDark: toon('#8f877a'),
  plaster: toon('#efe6d2'),
  plaster2: toon('#e8d6b4'),
  timber: toon('#5a3a24'),
  wood: toon('#8a5c38'),
  roofRed: toon('#a4553a'),
  roofSlate: toon('#5d6a86'),
  roofBrown: toon('#7a4a32'),
  window: toon('#2c3d5a'),
  door: toon('#6b4226'),
  water: new THREE.MeshLambertMaterial({ color: '#4f8fc0' }),
  waterLight: new THREE.MeshLambertMaterial({ color: '#7fc0e8' }),
  green: toon('#5f9a3c'),
  soil: toon('#6b4a2e'),
  lantern: new THREE.MeshBasicMaterial({ color: '#ffd97a' }),
  awning: ['#d9483b', '#3b7bd9', '#e0b23a', '#4caa5a', '#9a4ad0'].map((c) => toon(c)),
  cloth: toon('#f4efe2'),
  goods: ['#e04a3a', '#f0a030', '#8ac040', '#c060a0', '#f0e070'].map((c) => toon(c)),
};

/** 城鎮中心為原點的角度：a = 0 朝南（+z），a = π/2 朝東 */
const polar = (a, r) => [T.x + Math.sin(a) * r, T.z + Math.cos(a) * r];
const gateAngle = (g) => Math.atan2(g.dir[0], g.dir[1]);

export function buildStartTown(scene, obstacles, constraints) {
  const rand = seeded(9001);
  const walls = new Kit({ outline: 0.12 });
  const center = new Kit();
  const occupied = []; // 房子要避開的小東西 [x, z, r]（局部座標）

  buildMoatAndBridges(scene, walls, constraints);
  buildWalls(walls, obstacles);
  buildPlaza(center, obstacles, rand);
  buildChurch(center, obstacles);
  buildTavern(center, obstacles);
  buildSmithy(center, obstacles);
  buildLamps(center, occupied);
  walls.build(scene);
  center.build(scene);

  // 房子：分成 8 個扇形各自合併（視錐剔除比較有效）
  const sectors = Array.from({ length: 8 }, () => new Kit());
  buildHouses(sectors, obstacles, rand, occupied);
  sectors.forEach((k) => k.build(scene));
}

// ---------- 護城河與吊橋 ----------
function buildMoatAndBridges(scene, kit, constraints) {
  const [r0, r1] = T.moat;
  const water = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 160), M.water);
  water.rotation.x = -Math.PI / 2;
  water.position.set(T.x, 0.04, T.z);
  water.receiveShadow = true;
  scene.add(water);
  for (const [a, b] of [[r0 - 1.4, r0], [r1, r1 + 1.4]]) {
    const rim = new THREE.Mesh(new THREE.RingGeometry(a, b, 160), M.stoneDark);
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(T.x, 0.07, T.z);
    rim.receiveShadow = true;
    scene.add(rim);
  }
  // 吊橋：木板橋面＋兩側欄杆
  for (const g of TOWN_GATES) {
    const a = gateAngle(g);
    const [cx, cz] = polar(a, (r0 + r1) / 2);
    const F = kit.frame(cx, cz, a);
    const len = r1 - r0 + 8;
    kit.box(M.wood, GATE_HALF * 2 - 1, 0.3, len, F, 0, 0, 0);
    for (const s of [-1, 1]) {
      kit.box(M.timber, 0.35, 1.1, len, F, s * (GATE_HALF - 0.7), 0.3, 0);
      for (let k = -2; k <= 2; k++) kit.box(M.timber, 0.5, 1.4, 0.5, F, s * (GATE_HALF - 0.7), 0.3, k * (len / 4.4));
    }
  }
  // 護城河：在河面上只能走橋
  constraints.push((b) => {
    const dx = b.pos.x - T.x;
    const dz = b.pos.z - T.z;
    const d = Math.hypot(dx, dz);
    const lo = r0 - b.radius;
    const hi = r1 + b.radius;
    if (d < lo || d > hi) return;
    for (const g of TOWN_GATES) {
      const lateral = Math.abs(dx * g.dir[1] - dz * g.dir[0]);
      const along = dx * g.dir[0] + dz * g.dir[1];
      if (along > 0 && lateral < GATE_HALF - 1.2 - b.radius * 0.5) return;
    }
    const k = (d - lo < hi - d ? lo : hi) / d;
    b.pos.x = T.x + dx * k;
    b.pos.z = T.z + dz * k;
  });
}

// ---------- 城牆、塔樓、城門 ----------
function buildWalls(kit, obstacles) {
  const H = 9;
  const gateHalfA = (GATE_HALF + 0.5) / R_WALL;
  const nearGate = (a, pad) => TOWN_GATES.some((g) => Math.abs(Math.atan2(Math.sin(a - gateAngle(g)), Math.cos(a - gateAngle(g)))) < gateHalfA + pad);
  // 城牆從一座城門的方塔外緣一路接到下一座城門的方塔外緣，平均切段（不會在城門旁留缺口）
  const edge = (GATE_HALF + 6.5) / R_WALL; // 方塔外緣（往內 0.5 公尺，讓牆塞進塔裡）
  const gates = TOWN_GATES.map(gateAngle).sort((p, q) => p - q);
  for (let gi = 0; gi < gates.length; gi++) {
    const g0 = gates[gi] + edge;
    let g1 = gates[(gi + 1) % gates.length] - edge;
    if (g1 < g0) g1 += Math.PI * 2;
    const n = Math.max(1, Math.ceil(((g1 - g0) * R_WALL) / 14));
    const da = (g1 - g0) / n;
    const seg = 2 * R_WALL * Math.sin(da / 2);
    for (let i = 0; i < n; i++) {
      const a = g0 + (i + 0.5) * da;
      const [x, z] = polar(a, R_WALL);
      const F = kit.frame(x, z, a);
      kit.box(M.stone, seg + 0.4, H, 3, F);
      // 城垛
      for (const k of [-1, 1]) kit.box(M.stone, seg * 0.28, 1.4, 3.2, F, k * seg * 0.25, H);
      const [ax, az] = polar(a - da / 2, R_WALL);
      const [bx, bz] = polar(a + da / 2, R_WALL);
      obstacles.push({ ax, az, bx, bz, r: 1.8, map: 'wall' });
    }
  }
  // 圓塔
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    if (nearGate(a, 0.06)) continue;
    const [x, z] = polar(a, R_WALL);
    const F = kit.frame(x, z, a);
    kit.cyl(M.stone, 5, 14, F, 0, 0, 0, 10);
    kit.cyl(M.stoneDark, 5.6, 1, F, 0, 14, 0, 10);
    kit.cone(M.roofSlate, 6, 8, F, 0, 15, 0, 10);
    obstacles.push({ x, z, r: 5.2, map: 'tower' });
  }
  // 城門：兩座方塔＋門拱
  for (const g of TOWN_GATES) {
    const a = gateAngle(g);
    const [x, z] = polar(a, R_WALL);
    const F = kit.frame(x, z, a);
    for (const s of [-1, 1]) {
      const ox = s * (GATE_HALF + 3.5);
      kit.box(M.stone, 7, 13, 8, F, ox, 0, 0);
      kit.box(M.stoneDark, 7.6, 1, 8.6, F, ox, 13, 0);
      for (const k of [-1, 1]) kit.box(M.stone, 1.6, 1.4, 8.6, F, ox + k * 2.6, 14, 0);
      const c = rectCollider(F, ox, 0, 7, 8);
      obstacles.push({ ...c, map: 'wall' });
    }
    kit.box(M.stone, GATE_HALF * 2 + 1, 4, 6, F, 0, 9);
    kit.box(M.timber, GATE_HALF * 2 - 1, 1.2, 0.6, F, 0, 7.9, 2.6); // 拉起的閘門
    kit.box(M.awning[1], 2.2, 3.2, 0.2, F, -GATE_HALF - 3.5, 7, 4.05, 0, 0, 0, false); // 旗幟
    kit.box(M.awning[1], 2.2, 3.2, 0.2, F, GATE_HALF + 3.5, 7, 4.05, 0, 0, 0, false);
  }
}

// ---------- 市集廣場 ----------
function buildPlaza(kit, obstacles, rand) {
  const F = kit.frame(T.x, T.z);
  // 噴水池
  kit.cyl(M.stone, 6.2, 0.9, F, 0, 0, 0, 16);
  kit.cyl(M.water, 5.5, 0.92, F, 0, 0.02, 0, 16, false);
  kit.cyl(M.stoneDark, 0.9, 3.4, F, 0, 0, 0, 8);
  kit.cyl(M.stone, 2.3, 0.4, F, 0, 3.2, 0, 12);
  kit.cyl(M.waterLight, 1.9, 0.42, F, 0, 3.22, 0, 12, false);
  kit.cyl(M.stone, 0.5, 1.6, F, 0, 3.6, 0, 8);
  obstacles.push({ x: T.x, z: T.z, r: 6.4, h: 0.9, map: 'fountain' });

  // 攤販：沿廣場四邊排成一列，面向噴水池；主街出口和通往工匠廣場的角落留空
  const spots = [];
  const ix = PLAZA.x1 - 5;
  const iz = PLAZA.z1 - 5;
  for (let z = -iz + 2; z <= iz - 2; z += 6.5) {
    spots.push([-ix, z, Math.PI / 2]);
    spots.push([ix, z, -Math.PI / 2]);
  }
  for (let x = -ix + 6; x <= ix - 6; x += 6.5) {
    spots.push([x, -iz, 0]);
    spots.push([x, iz, Math.PI]);
  }
  let i = 0;
  for (const [lx, lz, ry] of spots) {
    if (Math.abs(lx) < 8 || Math.abs(lz) < 8) continue; // 主街出口
    if (lx > 16 && lz > 6) continue; // 通往工匠廣場
    const S = kit.frame(T.x + lx + (rand() - 0.5) * 0.8, T.z + lz + (rand() - 0.5) * 0.8, ry + (rand() - 0.5) * 0.12);
    stall(kit, S, M.awning[i++ % M.awning.length], rand);
    obstacles.push({ ...rectCollider(S, 0, 0.3, 3.8, 1.8), map: 'stall' });
  }
}

/** 一座攤販（正面朝局部 +z） */
function stall(kit, S, awn, rand) {
  kit.box(M.wood, 3.6, 1, 1.6, S, 0, 0, 0.3);
  for (const sx of [-1.7, 1.7]) for (const sz of [-0.5, 1.1]) kit.box(M.timber, 0.18, 2.6, 0.18, S, sx, 0, sz);
  // 條紋遮陽棚（白色與攤販顏色交錯）
  for (let k = 0; k < 4; k++) kit.box(k % 2 ? M.cloth : awn, 0.95, 0.12, 2.4, S, -1.45 + k * 0.97, 2.6, 0.5, -0.28, 0, 0, k === 0);
  // 貨品：木箱、木桶、水果堆
  for (let k = 0; k < 3; k++) {
    const g = M.goods[Math.floor(rand() * M.goods.length)];
    kit.box(g, 0.7, 0.35, 0.6, S, -1.1 + k * 1.1, 1, 0.1, 0, 0, 0, false);
  }
  kit.box(M.wood, 0.9, 0.8, 0.9, S, 2.4, 0, 1.2);
  kit.cyl(M.timber, 0.4, 1, S, -2.4, 0, 1.3, 8);
}

// ---------- 教堂（廣場西北，正面朝南） ----------
function buildChurch(kit, obstacles) {
  const F = kit.frame(T.x - 30, T.z - 58, Math.PI);
  const w = 16;
  const l = 30;
  kit.box(M.stone, w, 10, l, F, 0, 0, 0);
  // 斜屋頂（陡）＋兩端三角山牆
  const pitch = 0.9;
  const rise = Math.tan(pitch) * (w / 2);
  for (const s of [-1, 1]) kit.box(M.roofSlate, w / 2 / Math.cos(pitch) + 0.8, 0.5, l + 1, F, s * w * 0.24, 9.4 + w * 0.32, 0, 0, 0, -s * pitch);
  kit.prism(M.stone, l - 0.2, rise - 0.6, w, F, 0, 10, 0, Math.PI / 2, false);
  // 鐘樓（正面）
  kit.box(M.stone, 7, 24, 7, F, 0, 0, -l / 2 - 2);
  kit.box(M.window, 2, 3, 7.2, F, 0, 18, -l / 2 - 2, 0, 0, 0, false);
  kit.box(M.window, 7.2, 3, 2, F, 0, 18, -l / 2 - 2, 0, 0, 0, false);
  kit.cone(M.roofSlate, 5.4, 12, F, 0, 24, -l / 2 - 2, 4);
  kit.box(M.door, 3, 4.5, 0.4, F, 0, 0, -l / 2 - 5.6);
  for (const z of [-8, 0, 8]) for (const s of [-1, 1]) kit.box(M.window, 0.3, 4, 1.6, F, s * (w / 2 + 0.05), 4, z, 0, 0, 0, false);
  obstacles.push({ ...rectCollider(F, 0, 0, w, l), map: 'church' }, { ...rectCollider(F, 0, -l / 2 - 2, 7, 7), map: 'church' });
}

// ---------- 酒館（廣場東北，正面朝南） ----------
function buildTavern(kit, obstacles) {
  const F = kit.frame(T.x + 22, T.z - 38, 0);
  house(kit, F, 14, 10, 2, M.plaster2, M.roofBrown);
  // 招牌與門口的酒桶
  kit.box(M.timber, 0.2, 0.2, 2, F, 3, 4.5, 5.6);
  kit.box(M.wood, 1.4, 1, 0.15, F, 3, 3.3, 6.5);
  for (const k of [-4.5, -3.3, 4.6]) kit.cyl(M.wood, 0.5, 1.1, F, k, 0, 6.2, 8);
  obstacles.push({ ...rectCollider(F, 0, 0, 14, 10), map: 'house' });
}

// ---------- 鐵匠鋪（工匠廣場裡的開放式工棚＋煙囪） ----------
function buildSmithy(kit, obstacles) {
  const [x, z] = [T.x + 50, T.z + 42];
  const F = kit.frame(x, z, Math.atan2(-50, -42));
  kit.box(M.stone, 12, 4.5, 1, F, 0, 0, -4);
  for (const sx of [-5.6, 5.6]) kit.box(M.timber, 0.5, 4.5, 0.5, F, sx, 0, 3.5);
  kit.box(M.roofBrown, 13, 0.4, 9.5, F, 0, 4.6, -0.2, 0.18);
  kit.box(M.stoneDark, 2.4, 8.5, 2.4, F, -4.4, 0, -3.4);
  obstacles.push({ ...rectCollider(F, 0, -4, 12, 1.2), map: 'house' }, { ...rectCollider(F, -4.4, -3.4, 2.4, 2.4), map: 'house' });
}

// ---------- 主街路燈 ----------
function buildLamps(kit, occupied) {
  for (const st of STREETS) {
    if (!st.main) continue;
    const dx = st.b[0] - st.a[0];
    const dz = st.b[1] - st.a[1];
    const len = Math.hypot(dx, dz);
    const ry = Math.atan2(dx, dz);
    for (let t = 11; t < len; t += 22) {
      const lx = st.a[0] + (dx * t) / len;
      const lz = st.a[1] + (dz * t) / len;
      if (Math.hypot(lx, lz) > 240 || streetDist(lx, lz) < -st.w - 1) continue; // 廣場裡、城外不放
      if (SQUARES.some((q) => lx > q.x0 - 3 && lx < q.x1 + 3 && lz > q.z0 - 3 && lz < q.z1 + 3)) continue;
      const F = kit.frame(T.x + lx, T.z + lz, ry);
      for (const s of [-1, 1]) {
        const off = s * (st.w + 1.4);
        kit.cyl(M.timber, 0.13, 3.4, F, off, 0, 0, 6);
        kit.box(M.timber, 0.9, 0.12, 0.12, F, off - s * 0.4, 3.3, 0);
        kit.box(M.lantern, 0.4, 0.5, 0.4, F, off - s * 0.8, 2.75, 0, 0, 0, 0, false);
        occupied.push([lx + Math.cos(ry) * off, lz - Math.sin(ry) * off, 0.8]);
      }
    }
  }
}

/**
 * 一棟木架構房屋（局部座標原點在房子中心地面，正面朝 +z）。
 * 屋頂下的山牆是實心三角柱，斜撐只放在二樓以上的牆面，都不會穿出屋頂。
 */
function house(kit, F, w, d, floors, wall, roof, { beams = true, pitch = 0.62 } = {}) {
  const fh = 3.2;
  const h = floors * fh;
  kit.box(M.stoneDark, w + 0.3, 0.6, d + 0.3, F, 0, 0, 0); // 石砌地基
  kit.box(wall, w, h - 0.6, d, F, 0, 0.6, 0);
  // 二樓以上略為外推（中古房屋常見）
  if (floors > 1) kit.box(wall, w + 0.6, h - fh - 0.2, d + 0.6, F, 0, fh + 0.2, 0);
  if (beams) {
    for (let f = 1; f <= floors; f++) kit.box(M.timber, w + 0.8, 0.3, d + 0.8, F, 0, f * fh - 0.1, 0, 0, 0, 0, false);
    for (const sx of [-w / 2, w / 2]) kit.box(M.timber, 0.35, h - 0.6, 0.35, F, sx, 0.6, d / 2 + 0.2, 0, 0, 0, false);
    // 斜撐：只在樓上的牆面（每層高 fh，斜撐轉 0.5 弧度後仍在該層之內）
    for (let f = 1; f < floors; f++) {
      kit.box(M.timber, 0.3, fh - 0.5, 0.3, F, -w / 4 + 0.6, f * fh + 0.2, d / 2 + 0.35, 0, 0, 0.5, false);
      kit.box(M.timber, 0.3, fh - 0.5, 0.3, F, w / 4 - 0.6, f * fh + 0.2, d / 2 + 0.35, 0, 0, -0.5, false);
    }
  }
  // 門、窗
  kit.box(M.door, 1.4, 2.3, 0.2, F, 0, 0.6, d / 2 + 0.05, 0, 0, 0, false);
  for (let f = 0; f < floors; f++) {
    for (const sx of [-w * 0.3, w * 0.3]) kit.box(M.window, 1, 1.1, 0.2, F, sx, f * fh + 1.6, d / 2 + 0.05 + (f ? 0.3 : 0), 0, 0, 0, false);
  }
  // 雙斜屋頂＋三角山牆（山牆頂點略低於屋脊，藏在屋頂下）
  const dd = floors > 1 ? d + 0.6 : d;
  const half = dd / 2 + 0.7;
  const slab = half / Math.cos(pitch);
  const rise = Math.tan(pitch) * half;
  for (const s of [-1, 1]) kit.box(roof, w + 1.2, 0.35, slab, F, 0, h + rise / 2 - 0.2, (s * half) / 2, s * pitch);
  kit.prism(wall, (floors > 1 ? w + 0.6 : w) - 0.05, Math.tan(pitch) * (dd / 2), dd, F, 0, h, 0, 0, false);
  // 煙囪
  kit.box(M.stoneDark, 0.9, rise + 1.6, 0.9, F, w * 0.3, h, -d * 0.15);
}

// ---------- 民宅：沿每條街的兩側排開，正面朝街；街廓中間塞菜園、小屋、柴堆 ----------
const PALETTES = [
  [M.plaster, M.roofRed],
  [M.plaster2, M.roofBrown],
  [M.plaster, M.roofSlate],
  [M.plaster2, M.roofRed],
  [M.plaster, M.roofBrown],
];

function buildHouses(sectors, obstacles, rand, occupied) {
  const placed = [];
  const grid = new Map(); // 20 公尺一格，加速重疊檢查
  const cellKey = (x, z) => `${Math.floor(x / 20)},${Math.floor(z / 20)}`;

  /** 長方形（局部座標中心 x z、朝向 ry、半寬 hw、半深 hd） */
  const rect = (x, z, ry, hw, hd) => ({ x, z, hw, hd, ux: [Math.cos(ry), -Math.sin(ry)], uz: [Math.sin(ry), Math.cos(ry)] });
  const overlap = (a, b) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    for (const ax of [a.ux, a.uz, b.ux, b.uz]) {
      const proj = (r) => r.hw * Math.abs(r.ux[0] * ax[0] + r.ux[1] * ax[1]) + r.hd * Math.abs(r.uz[0] * ax[0] + r.uz[1] * ax[1]);
      if (Math.abs(dx * ax[0] + dz * ax[1]) > proj(a) + proj(b)) return false;
    }
    return true;
  };
  const fits = (r, streetGap = 0.3) => {
    // 邊緣取樣點：都不能壓到街道、廣場、保留區，也不能太靠近城牆
    for (const px of [-1, -0.5, 0, 0.5, 1]) {
      for (const pz of [-1, 0, 1]) {
        const x = r.x + r.ux[0] * px * r.hw + r.uz[0] * pz * r.hd;
        const z = r.z + r.ux[1] * px * r.hw + r.uz[1] * pz * r.hd;
        if (Math.hypot(x, z) > 242) return false;
        if (streetDist(x, z) < streetGap) return false;
        if (TOWN_RESERVED.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) return false;
        if (occupied.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) return false;
      }
    }
    const gx = Math.floor(r.x / 20);
    const gz = Math.floor(r.z / 20);
    for (let i = gx - 1; i <= gx + 1; i++) {
      for (let j = gz - 1; j <= gz + 1; j++) {
        for (const o of grid.get(`${i},${j}`) || []) if (overlap(r, o)) return false;
      }
    }
    return true;
  };
  const claim = (r) => {
    placed.push(r);
    const k = cellKey(r.x, r.z);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(r);
  };
  const kitAt = (x, z) => sectors[Math.floor(((Math.atan2(x, z) + Math.PI) / (Math.PI * 2)) * 8) % 8];

  // 1) 臨街房屋
  for (const st of STREETS) {
    const dx = st.b[0] - st.a[0];
    const dz = st.b[1] - st.a[1];
    const len = Math.hypot(dx, dz);
    const tx = dx / len;
    const tz = dz / len;
    for (const side of [-1, 1]) {
      const nx = -tz * side;
      const nz = tx * side;
      const ry = Math.atan2(-nx, -nz); // 正面朝街
      let t = 1 + rand() * 3;
      while (t < len - 4) {
        const w = 7.5 + rand() * 5;
        const d = 7 + rand() * 3;
        const floors = rand() < 0.5 ? 2 : rand() < 0.75 ? 1 : 3;
        const set = st.w + 0.7 + rand() * 0.9; // 和路邊的距離不一，看起來比較自然
        const cx = st.a[0] + tx * (t + w / 2) + nx * (set + d / 2 + 0.3);
        const cz = st.a[1] + tz * (t + w / 2) + nz * (set + d / 2 + 0.3);
        const yaw = ry + (rand() - 0.5) * 0.07;
        const r = rect(cx, cz, yaw, w / 2 + 0.5, d / 2 + 0.5);
        if (fits(r)) {
          claim(r);
          const kit = kitAt(cx, cz);
          const F = kit.frame(T.x + cx, T.z + cz, yaw);
          const [wall, roof] = PALETTES[Math.floor(rand() * PALETTES.length)];
          house(kit, F, w, d, floors, wall, roof, { pitch: 0.55 + rand() * 0.22 });
          obstacles.push({ ...rectCollider(F, 0, 0, w + 0.6, d + 0.6), map: 'house' });
          t += w + (rand() < 0.15 ? 3 + rand() * 3 : 0.3 + rand() * 1.2); // 偶爾留一條窄巷
        } else {
          t += 2;
        }
      }
    }
  }

  // 2) 街廓裡面的空地：菜園、小屋、柴堆（方向跟著最近的街）
  for (let gx = -236; gx < 236; gx += 12) {
    for (let gz = -236; gz < 236; gz += 12) {
      const x = gx + rand() * 8;
      const z = gz + rand() * 8;
      if (Math.hypot(x, z) > 236 || rand() < 0.3) continue;
      const near = nearestStreet(x, z);
      const ry = Math.atan2(near[0], near[1]) + (rand() < 0.5 ? 0 : Math.PI / 2) + (rand() - 0.5) * 0.15;
      const kind = rand();
      if (kind < 0.5) {
        const w = 6 + rand() * 4;
        const d = 5 + rand() * 3;
        const r = rect(x, z, ry, w / 2 + 0.4, d / 2 + 0.4);
        if (!fits(r, 1.5)) continue;
        claim(r);
        garden(kitAt(x, z), kitAt(x, z).frame(T.x + x, T.z + z, ry), w, d);
      } else if (kind < 0.9) {
        const w = 5 + rand() * 2.5;
        const d = 4.5 + rand() * 1.5;
        const r = rect(x, z, ry, w / 2 + 0.5, d / 2 + 0.5);
        if (!fits(r, 1.5)) continue;
        claim(r);
        const kit = kitAt(x, z);
        const F = kit.frame(T.x + x, T.z + z, ry);
        const [wall, roof] = PALETTES[Math.floor(rand() * PALETTES.length)];
        house(kit, F, w, d, 1, wall, roof, { beams: rand() < 0.5, pitch: 0.6 + rand() * 0.2 });
        obstacles.push({ ...rectCollider(F, 0, 0, w + 0.6, d + 0.6), map: 'house' });
      } else {
        const r = rect(x, z, ry, 1.8, 1.2);
        if (!fits(r, 1)) continue;
        claim(r);
        const kit = kitAt(x, z);
        const F = kit.frame(T.x + x, T.z + z, ry);
        woodpile(kit, F, rand);
        obstacles.push({ ...rectCollider(F, 0, 0, 3.2, 1.8, 1.4) });
      }
    }
  }
}

/** 最近那條街的方向（單位向量 [x, z]） */
function nearestStreet(x, z) {
  let best = Infinity;
  let dir = [0, 1];
  for (const s of STREETS) {
    const ex = s.b[0] - s.a[0];
    const ez = s.b[1] - s.a[1];
    const L = Math.hypot(ex, ez);
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * ex + (z - s.a[1]) * ez) / (L * L)));
    const d = Math.hypot(x - s.a[0] - ex * t, z - s.a[1] - ez * t);
    if (d < best) {
      best = d;
      dir = [ex / L, ez / L];
    }
  }
  return dir;
}

/** 菜園：矮木籬＋幾行作物 */
function garden(kit, F, w, d) {
  kit.box(M.soil, w, 0.2, d, F, 0, 0, 0, 0, 0, 0, false);
  const rows = Math.max(2, Math.floor((d - 1.6) / 1.2));
  for (let k = 0; k < rows; k++) kit.box(M.green, w - 1.5, 0.5, 0.6, F, 0, 0.2, -d / 2 + 1.1 + (k * (d - 2.2)) / Math.max(1, rows - 1), 0, 0, 0, false);
  for (const sz of [-d / 2, d / 2]) kit.box(M.wood, w, 0.8, 0.15, F, 0, 0, sz, 0, 0, 0, false);
  for (const sx of [-w / 2, w / 2]) kit.box(M.wood, 0.15, 0.8, d, F, sx, 0, 0, 0, 0, 0, false);
}

/** 柴堆：一層層疊起的木柴加一個小雨棚 */
function woodpile(kit, F, rand) {
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 6 - row; k++) kit.box(M.wood, 2.8, 0.36, 0.36, F, (rand() - 0.5) * 0.2, row * 0.34, -0.9 + (row * 0.18) + k * 0.36, 0, 0, 0, false);
  }
  for (const sx of [-1.5, 1.5]) for (const sz of [-1, 1]) kit.box(M.timber, 0.15, 1.6, 0.15, F, sx, 0, sz);
  kit.box(M.roofBrown, 3.4, 0.15, 2.6, F, 0, 1.6, 0, -0.15);
}
