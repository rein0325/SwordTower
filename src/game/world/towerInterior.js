import * as THREE from 'three';
import { toon, seeded } from './materials.js';
import { Kit } from './kit.js';
import { towerLayout, towerCapDist } from './towerLayout.js';
import { TOWER_INSIDE as TI } from '../../data/worldMap.js';

const segD = (x, z, c) => {
  const ex = c.bx - c.ax;
  const ez = c.bz - c.az;
  const t = Math.max(0, Math.min(1, ((x - c.ax) * ex + (z - c.az) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(x - c.ax - ex * t, z - c.az - ez * t);
};

/**
 * 高塔內部：三層圓形的岩洞迷宮＋塔頂王座之間（版面在 towerLayout.js）。傳送點由 TowerSystem 放。
 */
const M = {
  floor: toon('#8f8778'),
  tile: toon('#a39a89'),
  wall: toon('#bdb3a0'),
  wallDark: toon('#958b79'),
  trim: toon('#6f675a'),
  rug: toon('#7a2632'),
  gold: toon('#d8a838'),
  banner: toon('#5a1e2a'),
  iron: toon('#4a4a52'),
  flame: new THREE.MeshBasicMaterial({ color: '#ffb347' }),
};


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
  const rockA = toon('#8a8170', { flatShading: true });
  const rockB = toon('#a09682', { flatShading: true });
  const ceil = toon('#4a453e');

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
    stairs(kit, f.exit[0], f.exit[1], 1);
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

  // ---------- 塔頂王座之間 ----------
  const T = L.throne;
  const FT = kit.frame(T.x, T.z);
  kit.cyl(M.floor, T.r + 3, 0.3, FT, 0, -0.3, 0, 40, false);
  kit.cyl(M.tile, T.r - 4, 0.03, FT, 0, 0, 0, 40, false);
  kit.box(M.rug, 4, 0.04, T.r * 1.4, FT, 0, 0.01, 2, 0, 0, 0, false);
  const seg = 28;
  for (let k = 0; k < seg; k++) {
    const a0 = (k / seg) * Math.PI * 2;
    const a1 = ((k + 1) / seg) * Math.PI * 2;
    const ax = T.x + Math.sin(a0) * T.r;
    const az = T.z + Math.cos(a0) * T.r;
    const bx = T.x + Math.sin(a1) * T.r;
    const bz = T.z + Math.cos(a1) * T.r;
    wallBox(kit, M.wallDark, ax, az, bx, bz, 12, 1.8);
    obstacles.push({ ax, az, bx, bz, r: 0.9, h: 12, map: 'twall' });
  }
  // 柱子＋旗幟
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const x = T.x + Math.sin(a) * (T.r - 4);
    const z = T.z + Math.cos(a) * (T.r - 4);
    const P = kit.frame(x, z, -a);
    kit.cyl(M.wall, 1.1, 10, P, 0, 0, 0, 10);
    kit.box(M.trim, 2.8, 0.6, 2.8, P, 0, 0, 0);
    kit.box(M.trim, 2.6, 0.5, 2.6, P, 0, 9.6, 0);
    kit.box(M.banner, 1.6, 4.2, 0.08, P, 0, 4.4, -1.15, 0, 0, 0, false);
    kit.box(M.gold, 1.6, 0.25, 0.1, P, 0, 8.4, -1.15, 0, 0, 0, false);
    kit.box(M.iron, 0.2, 0.7, 0.2, P, 0, 3, 1.15, 0, 0, 0, false);
    kit.box(M.flame, 0.3, 0.36, 0.3, P, 0, 3.7, 1.15, 0, 0, 0, false);
    obstacles.push({ x, z, r: 1.3, map: 'pillar' });
  }
  // 王座（北側）
  const TH = kit.frame(T.x, T.z - T.r + 3.2);
  kit.box(M.trim, 7, 0.6, 4, TH, 0, 0, 0);
  kit.box(M.trim, 5, 0.5, 3, TH, 0, 0.6, 0);
  kit.box(M.iron, 2.6, 1.2, 1.8, TH, 0, 1.1, 0);
  kit.box(M.iron, 2.6, 4.2, 0.5, TH, 0, 1.1, -0.9);
  kit.box(M.gold, 0.4, 1.0, 0.4, TH, -1.3, 5.3, -0.9);
  kit.box(M.gold, 0.4, 1.0, 0.4, TH, 1.3, 5.3, -0.9);
  kit.box(M.rug, 2.2, 0.2, 1.5, TH, 0, 2.3, 0.1);
  obstacles.push({ x: T.x, z: T.z - T.r + 3.2, r: 3.2, map: 'throne' });

  kit.build(scene);
}

/** 一段往上（dir = 1）或往下（dir = -1）的石階，只是外觀 */
function stairs(kit, x, z, dir) {
  const F = kit.frame(x, z);
  for (let k = 0; k < 5; k++) {
    const h = dir > 0 ? 0.25 * (k + 1) : 0.05;
    kit.box(dir > 0 ? M.wall : M.trim, 2.6, h, 0.55, F, 0, 0, -1.2 + k * 0.55 * (dir > 0 ? 1 : -1) + (dir > 0 ? 0 : 2.4), 0, 0, 0, dir > 0);
  }
}
