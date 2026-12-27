import * as THREE from 'three';
import { START_TOWN, TOWN_GATES, GATE_HALF } from '../../../data/worldMap.js';
import { seeded, flowingWater } from '../core/materials.js';
import { MOAT_DOCKS } from '../nature/placements.js';
import { Kit, rectCollider } from '../core/kit.js';
import { STREETS, TOWN_RESERVED, streetDist, inPalaceBlock } from './startStreets.js';
import { M, house, garden, woodpile } from './townParts.js';
import { buildTownCenter } from './townCenter.js';

/**
 * 起始之鎮（中古世紀風格）：護城河、石砌城牆與塔樓、四座城門與吊橋，
 * 以及沿著土黃色磚塊街道（startStreets.js）一棟棟排開的木架構房屋。
 * 中心區（祭壇廣場、黑鐵宮與花園、北邊市集、西街商店、酒館、教堂）在 townCenter.js。
 * 全部用 Kit 合併成少數幾個網格。碰撞（牆、房屋、攤販）推進 obstacles；
 * 護城河只能從橋上過（constraints）。
 */
const T = START_TOWN;
const R_WALL = T.radius;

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
  buildTownCenter(scene, center, obstacles, occupied, rand);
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
  // 水面會沿著護城河流動（materials.js › flowingWater），比地面低一點，岸邊才有高低差
  const water = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 240, 4), flowingWater('#3f86b8', [T.x, T.z], 1.4));
  water.rotation.x = -Math.PI / 2;
  water.position.set(T.x, 0.02, T.z);
  water.receiveShadow = true;
  scene.add(water);
  for (const [a, b] of [[r0 - 1.4, r0], [r1, r1 + 1.4]]) {
    const rim = new THREE.Mesh(new THREE.RingGeometry(a, b, 160), M.stoneDark);
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(T.x, 0.07, T.z);
    rim.receiveShadow = true;
    scene.add(rim);
  }
  // 岸邊裝飾：大小石頭、蘆葦叢、水上的睡蓮（避開吊橋）
  const rand = seeded(311);
  const nearBridge = (a) => TOWN_GATES.some((g) => Math.abs(Math.atan2(Math.sin(a - gateAngle(g)), Math.cos(a - gateAngle(g)))) < (GATE_HALF + 4) / r1);
  const rockMats = [M.stone, M.stoneDark, M.rock];
  for (let i = 0; i < 260; i++) {
    const a = rand() * Math.PI * 2;
    if (nearBridge(a)) continue;
    const outer = rand() < 0.55;
    const r = outer ? r1 + 0.4 + rand() * 1.6 : r0 - 0.4 - rand() * 1.4;
    const F = kit.frame(...polar(a, r), rand() * 6);
    const k = rand();
    if (k < 0.5) {
      const sz = 0.35 + rand() * 0.9;
      kit.cyl(rockMats[i % 3], sz, sz * (0.5 + rand() * 0.6), F, 0, -0.1, 0, 5 + (i % 3), true, sz * (0.4 + rand() * 0.3));
    } else if (k < 0.85) {
      for (let j = 0; j < 7; j++) kit.box(M.reed, 0.08, 0.9 + rand() * 0.9, 0.08, F, (rand() - 0.5) * 1.2, 0, (rand() - 0.5) * 1.2, (rand() - 0.5) * 0.3, 0, (rand() - 0.5) * 0.3, false);
    } else {
      const L = kit.frame(...polar(a, r0 + 1 + rand() * (r1 - r0 - 2)));
      kit.cyl(M.lily, 0.45 + rand() * 0.3, 0.04, L, 0, 0.03, 0, 9, false);
      if (rand() < 0.4) kit.box(M.goods[3], 0.2, 0.15, 0.2, L, 0.15, 0.07, 0, 0, 0.6, 0, false);
    }
  }
  // 釣魚棧橋：外岸往水面伸出去的小木台（釣魚點在 placements.js › MOAT_DOCKS）
  for (const a of MOAT_DOCKS) {
    const F = kit.frame(...polar(a, r1 - 1.2), a);
    kit.box(M.wood, 2.4, 0.2, 4.4, F, 0, 0.25, 0);
    for (const sx of [-1.05, 1.05]) for (const sz of [-1.9, 0.6]) kit.box(M.timber, 0.22, 0.9, 0.22, F, sx, -0.5, sz);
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
  const H = 18; // 城牆高度（原本 9，加高兩倍）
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
      kit.box(M.stone, seg + 0.4, H, 3.6, F);
      kit.box(M.stoneDark, seg + 0.5, 0.8, 3.9, F, 0, H * 0.48); // 中段腰線
      kit.box(M.stoneDark, seg + 0.6, 1.6, 4.4, F, 0, 0); // 牆腳
      // 城垛
      for (const k of [-1, 1]) kit.box(M.stone, seg * 0.28, 1.6, 3.8, F, k * seg * 0.25, H);
      const [ax, az] = polar(a - da / 2, R_WALL);
      const [bx, bz] = polar(a + da / 2, R_WALL);
      obstacles.push({ ax, az, bx, bz, r: 2.2, map: 'wall' });
    }
  }
  // 圓塔
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    if (nearGate(a, 0.06)) continue;
    const [x, z] = polar(a, R_WALL);
    const F = kit.frame(x, z, a);
    kit.cyl(M.stone, 5.6, 28, F, 0, 0, 0, 10);
    kit.cyl(M.stoneDark, 6.2, 1.2, F, 0, 28, 0, 10);
    kit.cone(M.roofSlate, 6.6, 10, F, 0, 29.2, 0, 10);
    obstacles.push({ x, z, r: 5.8, map: 'tower' });
  }
  // 城門：兩座方塔＋門拱
  for (const g of TOWN_GATES) {
    const a = gateAngle(g);
    const [x, z] = polar(a, R_WALL);
    const F = kit.frame(x, z, a);
    for (const s of [-1, 1]) {
      const ox = s * (GATE_HALF + 3.5);
      kit.box(M.stone, 7, 26, 8, F, ox, 0, 0);
      kit.box(M.stoneDark, 7.6, 1, 8.6, F, ox, 26, 0);
      for (const k of [-1, 1]) kit.box(M.stone, 1.6, 1.6, 8.6, F, ox + k * 2.6, 27, 0);
      const c = rectCollider(F, ox, 0, 7, 8);
      obstacles.push({ ...c, map: 'wall' });
    }
    kit.box(M.stone, GATE_HALF * 2 + 1, 26 - 10, 6, F, 0, 10); // 門洞上方（門洞高 10）
    kit.box(M.timber, GATE_HALF * 2 - 1, 1.2, 0.6, F, 0, 8.9, 2.6); // 拉起的閘門
    for (const s of [-1, 1]) kit.box(M.awning[1], 2.4, 6, 0.2, F, s * (GATE_HALF + 3.5), 14, 4.05, 0, 0, 0, false); // 旗幟
  }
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
        if (inPalaceBlock(x, z) || TOWN_RESERVED.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) return false;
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
        const GF = kitAt(x, z).frame(T.x + x, T.z + z, ry);
        garden(kitAt(x, z), GF, w, d);
        obstacles.push({ ...rectCollider(GF, 0, 0, w, d), map: 'garden' }); // 木籬圍起來，不能走進去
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

