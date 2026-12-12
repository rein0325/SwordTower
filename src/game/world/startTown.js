import * as THREE from 'three';
import { START_TOWN, TOWN_GATES, GATE_HALF } from '../../data/worldMap.js';
import { toon, seeded } from './materials.js';
import { Kit, rectCollider } from './kit.js';

/**
 * 起始之鎮（中古世紀風格）：護城河、石砌城牆與塔樓、四座城門與吊橋、
 * 中央市集廣場（噴水池、攤販）、鐘樓教堂、酒館、工匠街、成排的木架構房屋。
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

/** 保留區（不放房子）：城鎮局部座標的圓 [dx, dz, r] */
const RESERVED = [
  [0, -66, 24], // 教堂
  [42, -44, 14], // 酒館
  [58, 44, 14], // 鐵匠鋪
  [36, 34, 18], // 工匠街的設施與 NPC
];

export function buildStartTown(scene, obstacles, constraints) {
  const rand = seeded(9001);
  const walls = new Kit({ outline: 0.12 });
  const center = new Kit();

  buildMoatAndBridges(scene, walls, constraints);
  buildWalls(walls, obstacles);
  buildPlaza(center, obstacles, rand);
  buildChurch(center, obstacles);
  buildTavern(center, obstacles);
  buildSmithy(center, obstacles);
  buildLamps(center);
  walls.build(scene);
  center.build(scene);

  // 房子：分成 8 個扇形各自合併（視錐剔除比較有效）
  const sectors = Array.from({ length: 8 }, () => new Kit());
  buildHouses(sectors, obstacles, rand);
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
  const N = 110;
  const H = 9;
  const gateHalfA = (GATE_HALF + 0.5) / R_WALL;
  const nearGate = (a, pad) => TOWN_GATES.some((g) => Math.abs(Math.atan2(Math.sin(a - gateAngle(g)), Math.cos(a - gateAngle(g)))) < gateHalfA + pad);
  const seg = (2 * Math.PI * R_WALL) / N;
  for (let i = 0; i < N; i++) {
    const a = (i + 0.5) * ((Math.PI * 2) / N);
    if (nearGate(a, seg / R_WALL / 2)) continue;
    const [x, z] = polar(a, R_WALL);
    const F = kit.frame(x, z, a);
    kit.box(M.stone, seg + 0.3, H, 3, F);
    // 城垛
    for (const k of [-1, 1]) kit.box(M.stone, seg * 0.28, 1.4, 3.2, F, k * seg * 0.25, H);
    const [ax, az] = polar(a - Math.PI / N, R_WALL);
    const [bx, bz] = polar(a + Math.PI / N, R_WALL);
    obstacles.push({ ax, az, bx, bz, r: 1.8, map: 'wall' });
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

  // 攤販：一圈，避開四條主街
  const colors = M.awning;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + 0.08;
    const off = Math.abs(Math.sin(2 * a));
    if (off < 0.36) continue; // 主街方向留空
    const r = 27 + (i % 2) * 2;
    const [x, z] = polar(a, r);
    const S = kit.frame(x, z, a + Math.PI); // 正面朝廣場中央
    const awn = colors[i % colors.length];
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
    obstacles.push({ ...rectCollider(S, 0, 0.3, 3.8, 1.8), map: 'stall' });
  }
}

// ---------- 教堂 ----------
function buildChurch(kit, obstacles) {
  const F = kit.frame(T.x, T.z - 66, Math.PI); // 正面朝南（廣場）
  const w = 16;
  const l = 30;
  kit.box(M.stone, w, 10, l, F, 0, 0, 0);
  // 斜屋頂（陡）
  for (const s of [-1, 1]) kit.box(M.roofSlate, w / 2 / Math.cos(0.9) + 0.8, 0.5, l + 1, F, s * w * 0.24, 9.4 + w * 0.32, 0, 0, 0, -s * 0.9);
  for (let k = 0; k < 4; k++) kit.box(M.stone, w - 2 - k * 3.6, 1.8, 0.8, F, 0, 10 + k * 1.8, -l / 2 + 0.4);
  // 鐘樓（正面）
  kit.box(M.stone, 7, 24, 7, F, 0, 0, -l / 2 - 2);
  kit.box(M.window, 2, 3, 7.2, F, 0, 18, -l / 2 - 2, 0, 0, 0, false);
  kit.box(M.window, 7.2, 3, 2, F, 0, 18, -l / 2 - 2, 0, 0, 0, false);
  kit.cone(M.roofSlate, 5.4, 12, F, 0, 24, -l / 2 - 2, 4);
  kit.box(M.door, 3, 4.5, 0.4, F, 0, 0, -l / 2 - 5.6);
  for (const z of [-8, 0, 8]) for (const s of [-1, 1]) kit.box(M.window, 0.3, 4, 1.6, F, s * (w / 2 + 0.05), 4, z, 0, 0, 0, false);
  obstacles.push({ ...rectCollider(F, 0, 0, w, l), map: 'church' }, { ...rectCollider(F, 0, -l / 2 - 2, 7, 7), map: 'church' });
}

// ---------- 酒館 ----------
function buildTavern(kit, obstacles) {
  const [x, z] = [T.x + 42, T.z - 44];
  const F = kit.frame(x, z, Math.atan2(-42, 44)); // 正面朝廣場
  house(kit, F, 14, 10, 2, M.plaster2, M.roofBrown, true);
  // 招牌與門口的酒桶
  kit.box(M.timber, 0.2, 0.2, 2, F, 3, 4.5, 5.6);
  kit.box(M.wood, 1.4, 1, 0.15, F, 3, 3.3, 6.5);
  for (const k of [-4.5, -3.3, 4.6]) kit.cyl(M.wood, 0.5, 1.1, F, k, 0, 6.2, 8);
  obstacles.push({ ...rectCollider(F, 0, 0, 14, 10), map: 'house' });
}

// ---------- 鐵匠鋪（開放式工棚＋煙囪） ----------
function buildSmithy(kit, obstacles) {
  const [x, z] = [T.x + 58, T.z + 44];
  const F = kit.frame(x, z, Math.atan2(-58, -44));
  kit.box(M.stone, 12, 4.5, 1, F, 0, 0, -4);
  for (const sx of [-5.6, 5.6]) kit.box(M.timber, 0.5, 4.5, 0.5, F, sx, 0, 3.5);
  kit.box(M.roofBrown, 13, 0.4, 9.5, F, 0, 4.6, -0.2, 0.18);
  kit.box(M.stoneDark, 2.4, 8.5, 2.4, F, -4.4, 0, -3.4);
  obstacles.push({ ...rectCollider(F, 0, -4, 12, 1.2), map: 'house' }, { ...rectCollider(F, -4.4, -3.4, 2.4, 2.4), map: 'house' });
}

// ---------- 主街路燈 ----------
function buildLamps(kit) {
  for (const g of TOWN_GATES) {
    const a = gateAngle(g);
    for (let r = 44; r < 236; r += 24) {
      for (const s of [-1, 1]) {
        const [x, z] = polar(a, r);
        const F = kit.frame(x, z, a);
        kit.cyl(M.timber, 0.13, 3.4, F, s * 6.6, 0, 0, 6);
        kit.box(M.timber, 0.9, 0.12, 0.12, F, s * 6.2, 3.3, 0);
        kit.box(M.lantern, 0.4, 0.5, 0.4, F, s * 5.8, 2.75, 0, 0, 0, 0, false);
      }
    }
  }
}

/** 一棟木架構房屋（局部座標原點在房子中心地面，正面朝 +z） */
function house(kit, F, w, d, floors, wall, roof, beams = true) {
  const fh = 3.2;
  const h = floors * fh;
  kit.box(M.stoneDark, w + 0.3, 0.6, d + 0.3, F, 0, 0, 0); // 石砌地基
  kit.box(wall, w, h - 0.6, d, F, 0, 0.6, 0);
  // 二樓略為外推（中古房屋常見）
  if (floors > 1) kit.box(wall, w + 0.6, fh - 0.2, d + 0.6, F, 0, fh + 0.2, 0);
  if (beams) {
    for (let f = 1; f <= floors; f++) kit.box(M.timber, w + 0.8, 0.3, d + 0.8, F, 0, f * fh - 0.1, 0, 0, 0, 0, false);
    for (const sx of [-w / 2, w / 2]) kit.box(M.timber, 0.35, h, 0.35, F, sx, 0.6, d / 2 + 0.2, 0, 0, 0, false);
    kit.box(M.timber, 0.3, fh, 0.3, F, -w / 4, fh, d / 2 + 0.35, 0, 0, 0.6, false);
    kit.box(M.timber, 0.3, fh, 0.3, F, w / 4, fh, d / 2 + 0.35, 0, 0, -0.6, false);
  }
  // 門、窗
  kit.box(M.door, 1.4, 2.3, 0.2, F, 0, 0.6, d / 2 + 0.05, 0, 0, 0, false);
  for (let f = 0; f < floors; f++) {
    for (const sx of [-w * 0.3, w * 0.3]) kit.box(M.window, 1, 1.1, 0.2, F, sx, f * fh + 1.6, d / 2 + 0.05 + (f ? 0.3 : 0), 0, 0, 0, false);
  }
  // 雙斜屋頂＋階梯狀山牆
  const pitch = 0.62;
  const half = d / 2 + 0.7;
  const slab = half / Math.cos(pitch);
  const rise = Math.tan(pitch) * half;
  for (const s of [-1, 1]) kit.box(roof, w + 1, 0.35, slab, F, 0, h + rise / 2 - 0.2, s * half / 2, s * pitch);
  for (let k = 0; k < 3; k++) {
    const ww = d * (1 - (k + 0.5) / 3);
    kit.box(wall, w - 0.1, rise / 3, ww, F, 0, h + (k * rise) / 3, 0, 0, 0, 0, false);
  }
  // 煙囪
  kit.box(M.stoneDark, 0.9, rise + 1.6, 0.9, F, w * 0.3, h, -d * 0.15);
}

// ---------- 民宅 ----------
function buildHouses(sectors, obstacles, rand) {
  const bands = [64, 90, 116, 139, 170, 196, 222];
  const palettes = [
    [M.plaster, M.roofRed],
    [M.plaster2, M.roofBrown],
    [M.plaster, M.roofSlate],
    [M.plaster2, M.roofRed],
  ];
  const blocked = (lx, lz) => {
    const r = Math.hypot(lx, lz);
    if (Math.abs(lx) < 7.5 || Math.abs(lz) < 7.5) return true; // 十字主街
    if (Math.abs(r - 150) < 5.5 || r > 233 || r < 40) return true; // 環狀街、靠牆的路
    return RESERVED.some(([x, z, rr]) => Math.hypot(lx - x, lz - z) < rr);
  };
  for (const rr of bands) {
    let a = rand() * 0.2;
    while (a < Math.PI * 2) {
      const w = 8 + rand() * 5;
      const d = 7 + rand() * 3;
      const lx = Math.sin(a) * rr;
      const lz = Math.cos(a) * rr;
      const ry = a + Math.PI; // 正面朝城中心
      // 四個角都不能壓到街道或保留區
      const c = Math.cos(ry);
      const s = Math.sin(ry);
      const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, 0]].map(([px, pz]) => [lx + px * c + pz * s, lz - px * s + pz * c]);
      if (!corners.some(([px, pz]) => blocked(px, pz))) {
        const kit = sectors[Math.floor(((a % (Math.PI * 2)) / (Math.PI * 2)) * 8) % 8];
        const F = kit.frame(T.x + lx, T.z + lz, ry);
        if (rand() < 0.12) {
          // 菜園：矮木籬＋幾行作物
          kit.box(M.soil, w, 0.2, d, F, 0, 0, 0, 0, 0, 0, false);
          for (let k = 0; k < 4; k++) kit.box(M.green, w - 1.5, 0.5, 0.6, F, 0, 0.2, -d / 2 + 1.2 + k * ((d - 2.4) / 3), 0, 0, 0, false);
          for (const sz of [-d / 2, d / 2]) kit.box(M.wood, w, 0.8, 0.15, F, 0, 0, sz, 0, 0, 0, false);
        } else {
          const [wall, roof] = palettes[Math.floor(rand() * palettes.length)];
          house(kit, F, w, d, rand() < 0.45 ? 2 : 1, wall, roof);
          obstacles.push({ ...rectCollider(F, 0, 0, w + 0.4, d + 0.4), map: 'house' });
        }
      }
      a += (w + 3 + rand() * 3) / rr;
    }
  }
}
