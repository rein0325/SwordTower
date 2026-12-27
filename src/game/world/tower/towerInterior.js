import * as THREE from 'three';
import { toon, seeded } from '../core/materials.js';
import { Kit } from '../core/kit.js';
import { towerLayout, towerCapDist } from './towerLayout.js';
import { TOWER_INSIDE as TI } from '../../../data/worldMap.js';

const segD = (x, z, c) => {
  const ex = c.bx - c.ax;
  const ez = c.bz - c.az;
  const t = Math.max(0, Math.min(1, ((x - c.ax) * ex + (z - c.az) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(x - c.ax - ex * t, z - c.az - ez * t);
};

/**
 * 高塔內部：三層圓形的岩洞迷宮＋塔頂王座之間（版面在 towerLayout.js）。傳送點由 TowerSystem 放。
 * 整座塔是藍黑色調；火把是冷藍色的火，魔王之門與王座附近用紅光。
 */
const M = {
  floor: toon('#1c2234'),
  tile: toon('#262f48'),
  wall: toon('#2f3a58'),
  wallDark: toon('#232a40'),
  trim: toon('#4a5c8a'),
  rug: toon('#5c1526'),
  gold: toon('#c9a24a'),
  banner: toon('#2b1d4a'),
  iron: toon('#2c3246'),
  flame: new THREE.MeshBasicMaterial({ color: '#8fd0ff' }),
  redFlame: new THREE.MeshBasicMaterial({ color: '#ff3a3a' }),
  rune: new THREE.MeshBasicMaterial({ color: '#ff2a2a' }),
  ceilHole: new THREE.MeshBasicMaterial({ color: '#05060a' }),
  spiralLight: new THREE.MeshBasicMaterial({ color: '#cfe4ff' }),
};

/** 彩繪玻璃的顏色（不受光，看起來像透光） */
const GLASS = ['#16357a', '#8e1530', '#c48a1c', '#176a46', '#4e2290', '#1f7f96'].map((c) => new THREE.MeshBasicMaterial({ color: c }));

/** 大理石地板貼圖：灰白石面、淡淡的紋路，每張貼圖是一塊石板（邊緣有細縫） */
function marbleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const rand = seeded(311);
  x.fillStyle = '#b9bdc6';
  x.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 900; k++) {
    x.fillStyle = `rgba(${rand() < 0.5 ? '255,255,255' : '90,96,112'},${0.03 + rand() * 0.04})`;
    x.fillRect(rand() * 256, rand() * 256, 6 + rand() * 30, 6 + rand() * 30);
  }
  // 紋路
  for (let k = 0; k < 7; k++) {
    x.strokeStyle = `rgba(${rand() < 0.6 ? '110,116,134' : '235,238,245'},${0.35 + rand() * 0.3})`;
    x.lineWidth = 0.6 + rand() * 1.4;
    x.beginPath();
    let px = rand() * 256;
    let py = rand() * 256;
    x.moveTo(px, py);
    for (let s = 0; s < 10; s++) {
      px += (rand() - 0.3) * 40;
      py += (rand() - 0.5) * 40;
      x.lineTo(px, py);
    }
    x.stroke();
  }
  x.strokeStyle = 'rgba(60,64,78,0.55)';
  x.lineWidth = 2;
  x.strokeRect(1, 1, 254, 254);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}


function wallBox(kit, mat, ax, az, bx, bz, h, t) {
  const dx = bx - ax;
  const dz = bz - az;
  const L = Math.hypot(dx, dz);
  const F = kit.frame((ax + bx) / 2, (az + bz) / 2, Math.atan2(-dz, dx));
  kit.box(mat, L + t, h, t, F, 0, 0, 0);
  return F;
}

/**
 * 每層：圓形石地板、彎曲的岩洞通道（像礦坑：沿通道兩側排一塊塊岩壁，落在別條通道裡的自動不放）、
 * 岩頂、通道裡的火把、往上／往下的石階。碰撞用 constraints：在這層的圓裡只能走在通道內。
 */
export function buildTowerInterior(scene, obstacles, constraints = []) {
  const L = towerLayout();
  const rand = seeded(91);
  const kit = new Kit({ outline: 0.05 });
  const H = TI.wallH;
  const rockA = toon('#1f2639', { flatShading: true });
  const rockB = toon('#29324b', { flatShading: true });
  const ceil = toon('#0b0e16');

  for (const f of L.floors) {
    const F = kit.frame(f.x, f.z);
    kit.cyl(M.floor, f.R + 4, 0.3, F, 0, -0.3, 0, 64, false);
    kit.cyl(ceil, f.R + 4, 1, F, 0, H, 0, 64, false);
    // 外牆（圓）
    const seg = 96;
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2;
      const a1 = ((k + 1) / seg) * Math.PI * 2;
      wallBox(kit, M.wallDark, f.x + Math.sin(a0) * f.R, f.z + Math.cos(a0) * f.R, f.x + Math.sin(a1) * f.R, f.z + Math.cos(a1) * f.R, H, 2);
    }
    const inside = (x, z, m) => f.caps.some((c) => segD(x, z, c) < c.hw + m);
    const rockAt = (x, z, ang) => {
      if (Math.hypot(x - f.x, z - f.z) > f.R - 1 || inside(x, z, 0.4)) return;
      const RF = kit.frame(x, z, ang);
      kit.box(rand() < 0.5 ? rockA : rockB, 2.2 + rand() * 0.8, H + 0.2, 2.8, RF, (rand() - 0.5) * 0.3, 0, 0, rand() * 0.12, 0, 0, false);
    };
    for (const c of f.caps) {
      const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
      const ang = Math.atan2(c.bx - c.ax, c.bz - c.az);
      const nx = Math.cos(ang);
      const nz = -Math.sin(ang);
      for (let t = 0; t <= len; t += 2.2) {
        const x = c.ax + ((c.bx - c.ax) * t) / len;
        const z = c.az + ((c.bz - c.az) * t) / len;
        for (const sd of [-1, 1]) rockAt(x + nx * sd * (c.hw + 1), z + nz * sd * (c.hw + 1), ang);
      }
      for (const [x, z] of [[c.ax, c.az], [c.bx, c.bz]]) {
        for (let a = 0; a < Math.PI * 2; a += 0.45) rockAt(x + Math.sin(a) * (c.hw + 1), z + Math.cos(a) * (c.hw + 1), a + Math.PI / 2);
      }
    }
    // 通道裡的火把（只是發光方塊，不打光）
    f.caps.forEach((c, i) => {
      if (i % 3) return;
      const len = Math.hypot(c.bx - c.ax, c.bz - c.az) || 1;
      const nx = (c.bz - c.az) / len;
      const nz = -(c.bx - c.ax) / len;
      const T = kit.frame((c.ax + c.bx) / 2 + nx * (c.hw - 0.3), (c.az + c.bz) / 2 + nz * (c.hw - 0.3));
      kit.box(M.iron, 0.18, 0.6, 0.18, T, 0, 2.6, 0, 0, 0, 0, false);
      kit.box(M.flame, 0.26, 0.34, 0.26, T, 0, 3.2, 0, 0, 0, 0, false);
    });
    // 往上的樓梯（最深處）與往下的樓梯（入口）
    // 樓梯朝向：從連到出口的那條通道，往死路底端
    const cap = f.caps.find((c) => Math.hypot(c.bx - f.exit[0], c.bz - f.exit[1]) < 0.5 || Math.hypot(c.ax - f.exit[0], c.az - f.exit[1]) < 0.5);
    let ry = 0;
    if (cap) {
      const [ox, oz] = Math.hypot(cap.bx - f.exit[0], cap.bz - f.exit[1]) < 0.5 ? [cap.ax, cap.az] : [cap.bx, cap.bz];
      ry = Math.atan2(f.exit[0] - ox, f.exit[1] - oz);
    }
    if (f.gate) bossGate(kit, obstacles, f.gate.x, f.gate.z, f.gate.ry, H);
    else stairs(kit, f.exit[0], f.exit[1], 1, ry);
    stairs(kit, f.entry[0], f.entry[1], -1);

    // 碰撞：在這層的圓裡只能走通道
    constraints.push((b) => {
      if (Math.abs(b.pos.x - f.x) > f.R + 10 || Math.abs(b.pos.z - f.z) > f.R + 10) return;
      const { d, cap } = towerCapDist(f, b.pos.x, b.pos.z);
      if (d + b.radius <= 0 || !cap) return;
      const ex = cap.bx - cap.ax;
      const ez = cap.bz - cap.az;
      const t = Math.max(0, Math.min(1, ((b.pos.x - cap.ax) * ex + (b.pos.z - cap.az) * ez) / (ex * ex + ez * ez || 1)));
      const px = cap.ax + ex * t;
      const pz = cap.az + ez * t;
      const dx = b.pos.x - px;
      const dz = b.pos.z - pz;
      const dd = Math.hypot(dx, dz) || 1;
      const k = (cap.hw - b.radius) / dd;
      b.pos.x = px + dx * k;
      b.pos.z = pz + dz * k;
    });
  }

  // ---------- 塔頂王座之間：長方形大廳，彩繪玻璃天花板 ----------
  buildThroneHall(kit, obstacles, L.throne);

  kit.build(scene);
}

/**
 * 王座之間：南北向的長方形大廳（南端是魔王之門內側、北端是王座，王座後方是往第二層的螺旋階梯）。
 * 大理石地板＋中間紅毯；兩側一排高柱，柱頂有橫樑；橫樑之間是一格格的彩繪玻璃天花板。
 */
function buildThroneHall(kit, obstacles, T) {
  const { hw, hl, h: H } = T;
  const F = kit.frame(T.x, T.z);
  const tex = marbleTexture();
  tex.repeat.set((hw * 2 + 4) / 6, (hl * 2 + 4) / 6); // 6 公尺一塊石板
  const marble = toon('#a3a8b5', { map: tex }); // 灰色大理石
  kit.box(marble, hw * 2 + 4, 0.3, hl * 2 + 4, F, 0, -0.3, 0, 0, 0, 0, false);
  // 紅毯：從南邊的門一路鋪到王座台前
  const rugN = T.throneZ - T.z + 5;
  const rugS = hl - 2;
  const rugL = rugS - rugN;
  kit.box(M.rug, 5, 0.04, rugL, F, 0, 0.03, rugN + rugL / 2, 0, 0, 0, false);
  for (const s of [-1, 1]) kit.box(M.gold, 0.25, 0.05, rugL, F, s * 2.6, 0.03, rugN + rugL / 2, 0, 0, 0, false);

  // 四面牆
  const walls = [
    [-hw, -hl, hw, -hl],
    [hw, -hl, hw, hl],
    [hw, hl, -hw, hl],
    [-hw, hl, -hw, -hl],
  ];
  for (const [ax, az, bx, bz] of walls) {
    wallBox(kit, M.wallDark, T.x + ax, T.z + az, T.x + bx, T.z + bz, H + 1, 2);
    obstacles.push({ ax: T.x + ax, az: T.z + az, bx: T.x + bx, bz: T.z + bz, r: 1, h: H, map: 'twall', box: true });
  }
  // 牆腳與牆頂的飾帶
  for (const s of [-1, 1]) {
    kit.box(M.trim, 1, 1.2, hl * 2, F, s * (hw - 1), 0, 0, 0, 0, 0, false);
    kit.box(M.trim, 1.2, 0.8, hl * 2, F, s * (hw - 1), H - 1.6, 0, 0, 0, 0, false);
  }

  // 兩排高柱：柱間掛旗幟、冷藍色壁燈；柱頂的橫樑撐起玻璃天花板
  const bay = 8.4;
  const n = Math.floor((hl * 2 - 6) / bay);
  const z0 = -((n - 1) * bay) / 2;
  for (let k = 0; k < n; k++) {
    const z = z0 + k * bay;
    for (const s of [-1, 1]) {
      const x = s * (hw - 4);
      kit.box(M.trim, 3, 0.8, 3, F, x, 0, z);
      kit.cyl(M.wall, 1.15, H - 2.4, F, x, 0.8, z, 10);
      kit.box(M.trim, 2.8, 0.8, 2.8, F, x, H - 1.6, z);
      obstacles.push({ x: T.x + x, z: T.z + z, r: 1.4, map: 'pillar' });
      if (k < n - 1) {
        const bz = z + bay / 2;
        kit.box(M.banner, 2.4, 7, 0.1, kit.frame(T.x + s * (hw - 1.05), T.z + bz, s * Math.PI / 2), 0, 6, 0, 0, 0, 0, false);
        kit.box(M.gold, 2.4, 0.3, 0.14, kit.frame(T.x + s * (hw - 1.05), T.z + bz, s * Math.PI / 2), 0, 12.6, 0, 0, 0, 0, false);
        kit.box(M.iron, 0.25, 0.8, 0.5, F, s * (hw - 1.3), 3.4, bz + 2.6, 0, 0, 0, false);
        kit.box(M.flame, 0.32, 0.4, 0.32, F, s * (hw - 1.4), 4.2, bz + 2.6, 0, 0, 0, false);
      }
    }
    kit.box(M.trim, hw * 2, 1, 1, F, 0, H - 0.4, z); // 橫樑
  }
  // 彩繪玻璃：整片天花板切成小格，花紋左右對稱；格與格之間是黑色鉛條
  const cell = 2.75;
  const nx = Math.round((hw * 2) / cell);
  const nz = Math.round((hl * 2) / cell);
  const gw = (hw * 2) / nx;
  const gd = (hl * 2) / nz;
  // 花紋：外圈兩排深藍，中間每 7 排一個菱形圖樣（金心、紅、紫、藍綠一圈圈往外）
  const ORDER = [2, 1, 4, 5, 1, 3, 0];
  const pick = (i, j) => {
    const m = Math.min(i, nx - 1 - i); // 左右對稱
    if (m < 2) return 0;
    const d = Math.abs(i - (nx - 1) / 2) + Math.abs((j % 7) - 3);
    return ORDER[Math.floor(d) % ORDER.length];
  };
  const sx = T.spiral[0] - T.x;
  const sz = T.spiral[1] - T.z;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const x = -hw + gw * (i + 0.5);
      const z = -hl + gd * (j + 0.5);
      // 螺旋階梯正上方開一個洞（黑色），階梯從這裡通往上面
      if (Math.abs(x - sx) < 6 && Math.abs(z - sz) < 6) {
        kit.box(M.ceilHole, gw, 0.1, gd, F, x, H + 0.4, z, 0, 0, 0, false);
        continue;
      }
      kit.box(GLASS[pick(i, j)], gw, 0.1, gd, F, x, H + 0.4, z, 0, 0, 0, false);
    }
  }
  for (let i = 0; i <= nx; i++) kit.box(M.iron, 0.18, 0.2, hl * 2, F, -hw + gw * i, H + 0.3, 0, 0, 0, 0, false);
  for (let j = 0; j <= nz; j++) kit.box(M.iron, hw * 2, 0.2, 0.18, F, 0, H + 0.3, -hl + gd * j, 0, 0, 0, false);
  kit.box(M.wallDark, hw * 2 + 4, 0.6, hl * 2 + 4, F, 0, H + 0.55, 0, 0, 0, 0, false); // 玻璃上方封頂

  // 北牆：圓形玫瑰窗
  const RW = kit.frame(T.x, T.z - hl + 1.05);
  const cy = H - 7;
  kit.box(M.iron, 0.6, 0.6, 0.12, RW, 0, cy - 0.3, 0, 0, 0, 0, false);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    kit.box(GLASS[k % 2 ? 0 : 4], 1.3, 2.6, 0.1, RW, Math.sin(a) * 2.2, cy + Math.cos(a) * 2.2 - 1.3, 0, 0, 0, -a, false);
    kit.box(GLASS[k % 3 === 0 ? 2 : 1], 0.9, 1.2, 0.1, RW, Math.sin(a + 0.26) * 4.1, cy + Math.cos(a + 0.26) * 4.1 - 0.6, 0, 0, 0, -a - 0.26, false);
  }
  kit.box(GLASS[2], 1.6, 1.6, 0.1, RW, 0, cy - 0.8, 0.02, 0, 0, Math.PI / 4, false);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    kit.box(M.trim, 1.3, 0.5, 0.4, RW, Math.sin(a) * 5.2, cy + Math.cos(a) * 5.2 - 0.25, 0, 0, 0, -a + Math.PI / 2);
  }

  // 王座（北端）：三層台階、高背王座、兩旁紅色火盆
  const TH = kit.frame(T.x, T.throneZ);
  kit.box(M.trim, 14, 0.4, 9, TH, 0, 0, 0.5);
  kit.box(M.wall, 11, 0.4, 7, TH, 0, 0.4, 0);
  kit.box(M.trim, 8, 0.4, 5, TH, 0, 0.8, -0.4);
  kit.box(M.iron, 3, 1.3, 2, TH, 0, 1.2, -0.4);
  kit.box(M.iron, 3, 6.5, 0.6, TH, 0, 1.2, -1.4);
  kit.box(M.gold, 3.3, 0.3, 0.7, TH, 0, 7.7, -1.4);
  for (const s of [-1, 1]) {
    kit.box(M.gold, 0.4, 1.4, 0.4, TH, s * 1.4, 7.7, -1.4);
    kit.box(M.iron, 0.5, 1.6, 2, TH, s * 1.5, 1.2, -0.4);
    kit.cyl(M.iron, 0.9, 1.4, TH, s * 5.5, 0.4, 2.5, 8, true, 1.3);
    kit.box(M.redFlame, 0.9, 0.8, 0.9, TH, s * 5.5, 1.8, 2.5, 0, 0.4, 0, false);
  }
  kit.box(M.rug, 2.4, 0.2, 1.7, TH, 0, 2.5, -0.3);
  obstacles.push({ x: T.x, z: T.throneZ - 0.5, r: 3.4, map: 'throne' });

  spiralStairs(kit, obstacles, T.spiral[0], T.spiral[1], H);

  // 南牆：魔王之門的內側（門關著，進來後在背後）
  bossGate(kit, null, T.x, T.z + hl - 0.6, 0, H);
}

/**
 * 螺旋階梯：中央一根石柱，石階繞著它轉兩圈爬到天花板的洞口（往第二層）。
 * 階梯口在南側偏東（TowerSystem 的 throneUp 傳送點），整座階梯是一個圓形障礙物。
 */
function spiralStairs(kit, obstacles, x, z, H) {
  const F = kit.frame(x, z);
  const n = 40;
  const rise = (H - 0.3) / n;
  kit.cyl(M.trim, 1.6, 0.6, F, 0, 0, 0, 12);
  kit.cyl(M.wall, 0.9, H + 1, F, 0, 0, 0, 12);
  for (let k = 0; k < n; k++) {
    const a = 0.6 + (k / n) * Math.PI * 4; // 轉兩圈
    const S = kit.frame(x, z, a);
    kit.box(M.trim, 1.25, 0.28, 4.1, S, 0, rise * k + 0.02, 2.75); // 石階（從柱子往外伸）
    if (k % 2 === 0) {
      kit.box(M.iron, 0.12, 1.1, 0.12, S, 0, rise * (k + 1), 4.7, 0, 0, 0, false); // 欄杆
      if (k % 8 === 0) kit.box(M.spiralLight, 0.22, 0.3, 0.22, S, 0, rise * (k + 1) + 1.1, 4.7, 0, 0, 0, false);
    }
  }
  // 天花板洞口的框
  for (let k = 0; k < 4; k++) kit.box(M.gold, 12.4, 0.5, 0.5, kit.frame(x, z, (k * Math.PI) / 2), 0, H - 0.2, 6, 0, 0, 0, false);
  obstacles.push({ x, z, r: 4.9, map: 'pillar' });
}

/**
 * 魔王之門：兩根黑鐵門柱（頂上尖刺）、兩扇刻著紅色符文的鐵門，門縫透出紅光，
 * 門楣上一塊有角的紋章，兩道紅眼一樣的光縫；兩旁紅火盆。門面朝局部 -z（玩家走來的方向）。
 * obstacles 有給時，在門前放一道碰撞，避免走進門裡。按 E 進入由 TowerSystem 處理。
 */
function bossGate(kit, obstacles, x, z, ry, ceilH) {
  const F = kit.frame(x, z, ry);
  const top = Math.min(ceilH, 12) - 0.2;
  const dh = top - 2.6; // 門扇高
  // 門前地板：深紅地毯與鐵框
  kit.box(M.iron, 9, 0.04, 5, F, 0, 0.01, -2.6, 0, 0, 0, false);
  kit.box(M.rug, 3.6, 0.05, 5, F, 0, 0.02, -2.6, 0, 0, 0, false);
  // 門柱
  for (const s of [-1, 1]) {
    kit.box(M.iron, 1.8, top, 2, F, s * 4.3, 0, 0);
    kit.box(M.trim, 2.2, 0.9, 2.4, F, s * 4.3, 0, 0);
    for (let y = 1.6; y < top - 1; y += 1.7) kit.box(M.rune, 0.3, 0.5, 0.05, F, s * 4.3, y, -1.02, 0, 0, 0, false);
    kit.cone(M.iron, 0.6, 1.6, kit.frame(x, z, ry, 0), s * 4.3, top, 0, 6);
    // 火盆
    kit.cyl(M.iron, 0.55, 1.1, F, s * 5.6, 0, -2.4, 8, true, 0.85);
    kit.box(M.redFlame, 0.7, 0.7, 0.7, F, s * 5.6, 1.1, -2.4, 0, 0.5, 0, false);
  }
  // 兩扇門
  for (const s of [-1, 1]) {
    const cx = s * 1.72;
    kit.box(M.wallDark, 3.4, dh, 0.6, F, cx, 0, 0);
    // 鐵條（直、橫）
    for (const ox of [-1.1, 0, 1.1]) kit.box(M.iron, 0.28, dh, 0.16, F, cx + ox, 0, -0.36, 0, 0, 0, false);
    for (const y of [0.6, dh * 0.45, dh - 0.8]) kit.box(M.iron, 3.4, 0.36, 0.18, F, cx, y, -0.37, 0, 0, 0, false);
    // 鉚釘
    for (let y = 1.2; y < dh - 1; y += 1.1) for (const ox of [-0.55, 0.55]) kit.box(M.trim, 0.18, 0.18, 0.12, F, cx + ox, y, -0.42, 0, 0, 0, false);
    // 符文
    for (let k = 0; k < 4; k++) kit.box(M.rune, 0.12, 0.55, 0.04, F, cx, 1.6 + k * 1.2, -0.46, 0, 0, (k % 2 ? 1 : -1) * 0.5 * s, false);
    // 門環
    const ky = dh * 0.45 - 0.4;
    kit.box(M.gold, 0.7, 0.12, 0.12, F, s * 0.7, ky - 0.35, -0.5, 0, 0, 0, false);
    for (const ox of [-0.29, 0.29]) kit.box(M.gold, 0.12, 0.7, 0.12, F, s * 0.7 + ox, ky - 0.35, -0.5, 0, 0, 0, false);
    kit.box(M.gold, 0.7, 0.12, 0.12, F, s * 0.7, ky + 0.23, -0.5, 0, 0, 0, false);
  }
  kit.box(M.rune, 0.1, dh - 0.4, 0.05, F, 0, 0.2, -0.32, 0, 0, 0, false); // 門縫的紅光
  // 門楣與有角的紋章
  kit.box(M.iron, 10.4, top - dh, 2.2, F, 0, dh, 0);
  kit.box(M.trim, 10.8, 0.4, 2.4, F, 0, dh, 0, 0, 0, 0, false);
  const ey = dh + (top - dh) / 2;
  kit.box(M.iron, 1.8, 1.8, 0.5, F, 0, ey - 1.27, -1.3, 0, 0, Math.PI / 4);
  for (const s of [-1, 1]) {
    kit.box(M.rune, 0.42, 0.12, 0.05, F, s * 0.32, ey, -1.56, 0, 0, s * 0.25, false); // 紅眼
    // 角：往外、往上彎的一節節方塊
    let hx = s * 0.9;
    let hy = ey + 0.2;
    for (let k = 0; k < 4; k++) {
      const w = 0.5 - k * 0.09;
      const a = s * (1.1 - k * 0.35);
      kit.box(M.trim, w, 0.8, w, F, hx, hy, -1.3, 0, 0, -a, false);
      hx += Math.sin(a) * 0.7;
      hy += Math.cos(a) * 0.7;
    }
  }
  if (obstacles) {
    const c = Math.cos(ry);
    const sn = Math.sin(ry);
    const at = (lx, lz) => [x + lx * c + lz * sn, z - lx * sn + lz * c];
    const [ax, az] = at(-5, -0.4);
    const [bx, bz] = at(5, -0.4);
    obstacles.push({ ax, az, bx, bz, r: 0.6, h: ceilH, map: 'twall', box: true });
  }
}

/**
 * 往上（dir = 1）：8 階寬石階爬到一座石拱門，兩邊火盆，遠遠就看得到；
 * 往下（dir = -1）：入口地上的淺色石板。都只是外觀，按 E 由 TowerSystem 處理。
 */
function stairs(kit, x, z, dir, ry = 0) {
  const F = kit.frame(x, z, ry);
  if (dir < 0) {
    for (let k = 0; k < 5; k++) kit.box(M.trim, 2.6, 0.05, 0.55, F, 0, 0, 1.2 - k * 0.55, 0, 0, 0, false);
    return;
  }
  // 樓梯口（傳送點）在最下面一階前面，石階往死路底端爬
  for (let k = 0; k < 6; k++) kit.box(M.wall, 4.2, 0.3 * (k + 1), 0.45, F, 0, 0, 0.6 + k * 0.45, 0, 0, 0, true);
  const top = 0.3 * 6;
  // 拱門（站在最上面一階後方）
  for (const sx of [-2.6, 2.6]) {
    kit.box(M.trim, 0.9, top + 4.6, 0.9, F, sx, 0, 3.3, 0, 0, 0, true);
    kit.box(M.iron, 0.2, 0.8, 0.2, F, sx * 0.95, 0, -0.4, 0, 0, 0, false);
    kit.box(M.flame, 0.34, 0.4, 0.34, F, sx * 0.95, 0.8, -0.4, 0, 0, 0, false);
  }
  kit.box(M.trim, 6.2, 0.8, 1.1, F, 0, top + 4.6, 3.3, 0, 0, 0, true);
  kit.box(M.wallDark, 4.3, top + 4.6, 0.3, F, 0, 0, 3.6, 0, 0, 0, false); // 門裡面的暗處
}
