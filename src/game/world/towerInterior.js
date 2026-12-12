import * as THREE from 'three';
import { toon, seeded } from './materials.js';
import { Kit } from './kit.js';
import { towerLayout } from './towerLayout.js';

/**
 * 高塔內部：三層石造迷宮＋塔頂王座之間（版面在 towerLayout.js）。
 * 內牆做得比較矮（第三人稱鏡頭看得到牆後），外牆高；樓梯在每層東北角，傳送點由 TowerSystem 放。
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

const INNER_H = 3.4;
const OUTER_H = 9;

function wallBox(kit, mat, ax, az, bx, bz, h, t) {
  const dx = bx - ax;
  const dz = bz - az;
  const L = Math.hypot(dx, dz);
  const F = kit.frame((ax + bx) / 2, (az + bz) / 2, Math.atan2(-dz, dx));
  kit.box(mat, L + t, h, t, F, 0, 0, 0);
  return F;
}

export function buildTowerInterior(scene, obstacles) {
  const L = towerLayout();
  const rand = seeded(91);
  const kit = new Kit();

  for (const f of L.floors) {
    const s = f.half * 2;
    const F = kit.frame(f.x, f.z);
    kit.box(M.floor, s + 4, 0.3, s + 4, F, 0, -0.3, 0, 0, 0, 0, false);
    // 地板石磚紋：隔行的淺色方塊
    for (let k = 0; k < 40; k++) {
      kit.box(M.tile, 1.6, 0.02, 1.6, F, (rand() - 0.5) * s, 0, (rand() - 0.5) * s, 0, rand() * 0.3, 0, false);
    }
    for (const [ax, az, bx, bz] of f.walls) {
      const outer = (ax === bx && Math.abs(ax - f.x) > f.half - 0.1) || (az === bz && Math.abs(az - f.z) > f.half - 0.1);
      const h = outer ? OUTER_H : INNER_H;
      wallBox(kit, outer ? M.wallDark : M.wall, ax, az, bx, bz, h, outer ? 1.6 : 1.1);
      if (!outer) wallBox(kit, M.trim, ax, az, bx, bz, 0.25, 1.3);
      if (!outer) {
        // 牆頂收邊
        const dx = bx - ax;
        const dz = bz - az;
        const Ft = kit.frame((ax + bx) / 2, (az + bz) / 2, Math.atan2(-dz, dx), INNER_H);
        kit.box(M.trim, Math.hypot(dx, dz) + 1.3, 0.22, 1.3, Ft, 0, 0, 0);
      }
      obstacles.push({ ax, az, bx, bz, r: outer ? 0.8 : 0.55, h, map: 'twall' });
    }
    // 外牆上的火把（只是發光方塊，不打光）
    for (let k = 0; k < 16; k++) {
      const side = k % 4;
      const t = ((Math.floor(k / 4) + 0.5) / 4) * s - f.half;
      const w = f.half - 0.9;
      const [x, z] = side === 0 ? [t, -w] : side === 1 ? [t, w] : side === 2 ? [-w, t] : [w, t];
      const T = kit.frame(f.x + x, f.z + z);
      kit.box(M.iron, 0.18, 0.6, 0.18, T, 0, 2.6, 0, 0, 0, 0, false);
      kit.box(M.flame, 0.26, 0.34, 0.26, T, 0, 3.2, 0, 0, 0, 0, false);
    }
    // 往上的樓梯（東北角）與往下的樓梯（西南角）
    stairs(kit, f.exit[0], f.exit[1], 1);
    stairs(kit, f.entry[0], f.entry[1], -1);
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
