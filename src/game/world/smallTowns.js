import * as THREE from 'three';
import { MINE_TOWN, TOWER_TOWN, TOWER } from '../../data/worldMap.js';
import { toon, seeded, farFog } from './materials.js';
import { Kit, rectCollider } from './kit.js';
import { mazeLayout } from './mazeLayout.js';

/**
 * 礦工小鎮（木樁圍牆、木屋、熔爐）、塔下小鎮（石牆、旅店、攤販）、
 * 迷宮高塔外觀，以及塔周圍的露天迷宮廢墟。
 */
const M = {
  log: toon('#7a5432'),
  logDark: toon('#5e3f25'),
  roof: toon('#6a4a34'),
  roofSlate: toon('#58657e'),
  stone: toon('#b4ab9b'),
  stoneDark: toon('#8a8275'),
  ruin: toon('#9d978a'),
  moss: toon('#5e8a3e'),
  plaster: toon('#ece2cc'),
  window: toon('#2c3d5a'),
  door: toon('#6b4226'),
  glow: new THREE.MeshBasicMaterial({ color: '#ff9a3a' }),
  awning: ['#d9483b', '#3b7bd9', '#e0b23a'].map((c) => toon(c)),
  cloth: toon('#f4efe2'),
};

export function buildSmallTowns(scene, obstacles) {
  buildMineTown(scene, obstacles);
  const maze = mazeLayout();
  buildMaze(scene, obstacles, maze);
  buildTowerTown(scene, obstacles, maze.exit.angle);
}

/** 一圈圍牆：每 step 公尺一段，gates 是開口的角度（a = 0 朝南、π/2 朝東），回傳每段的 [a, x, z] */
function ring(cx, cz, r, step, gates, gateHalf) {
  const out = [];
  const n = Math.ceil((2 * Math.PI * r) / step);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    if (gates.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < gateHalf / r)) continue;
    out.push([a, cx + Math.sin(a) * r, cz + Math.cos(a) * r, (2 * Math.PI * r) / n]);
  }
  return out;
}

/** 小木屋（正面 +z） */
function cabin(kit, F, w, d) {
  kit.box(M.stoneDark, w + 0.3, 0.5, d + 0.3, F);
  for (let y = 0.5; y < 3.2; y += 0.45) kit.box(y % 0.9 < 0.45 ? M.log : M.logDark, w, 0.45, d, F, 0, y, 0, 0, 0, 0, false);
  const pitch = 0.6;
  const half = d / 2 + 0.6;
  for (const s of [-1, 1]) kit.box(M.roof, w + 0.9, 0.3, half / Math.cos(pitch), F, 0, 3.2 + (Math.tan(pitch) * half) / 2 - 0.15, (s * half) / 2, s * pitch);
  const rise = Math.tan(pitch) * half;
  for (let k = 0; k < 3; k++) kit.box(M.log, w - 0.1, rise / 3, d * (1 - (k + 0.5) / 3), F, 0, 3.2 + (k * rise) / 3, 0, 0, 0, 0, false);
  kit.box(M.door, 1.2, 2.1, 0.2, F, 0, 0.5, d / 2 + 0.05, 0, 0, 0, false);
  kit.box(M.window, 0.9, 0.9, 0.2, F, w * 0.28, 1.6, d / 2 + 0.05, 0, 0, 0, false);
}

// ---------- 礦工小鎮 ----------
function buildMineTown(scene, obstacles) {
  const kit = new Kit();
  const { x: cx, z: cz, radius: R } = MINE_TOWN;
  // 開口：西南（往隧道）與東北（往高地）
  const gates = [Math.atan2(-1, 1), Math.atan2(1, -1)];
  for (const [a, x, z, len] of ring(cx, cz, R, 1.05, gates, 6)) {
    const F = kit.frame(x, z, a);
    kit.cyl(M.log, 0.5, 3.6 + ((x * 7.1 + z) % 1) * 0.8, F, 0, 0, 0, 6);
    kit.cone(M.logDark, 0.5, 0.7, F, 0, 3.6 + ((x * 7.1 + z) % 1) * 0.8, 0, 6, false);
  }
  for (const [a, x, z, len] of ring(cx, cz, R, 6, gates, 6)) {
    const a0 = a - len / R / 2;
    const a1 = a + len / R / 2;
    obstacles.push({ ax: cx + Math.sin(a0) * R, az: cz + Math.cos(a0) * R, bx: cx + Math.sin(a1) * R, bz: cz + Math.cos(a1) * R, r: 0.7, map: 'palisade' });
  }
  // 門柱
  for (const g of gates) {
    for (const s of [-1, 1]) {
      const a = g + (s * 6.6) / R;
      const F = kit.frame(cx + Math.sin(a) * R, cz + Math.cos(a) * R, g);
      kit.cyl(M.logDark, 0.7, 5.5, F, 0, 0, 0, 6);
    }
    const F = kit.frame(cx + Math.sin(g) * R, cz + Math.cos(g) * R, g);
    kit.box(M.logDark, 14, 0.8, 0.8, F, 0, 5, 0);
  }
  // 木屋
  const cabins = [[-30, -16, 0.4], [-24, 22, 2.2], [6, 34, 3.1], [30, 18, -2.4], [-6, -36, -0.2], [34, -6, -1.6]];
  for (const [dx, dz, ry] of cabins) {
    const F = kit.frame(cx + dx, cz + dz, ry);
    cabin(kit, F, 8, 6.5);
    obstacles.push({ ...rectCollider(F, 0, 0, 8.4, 6.9), map: 'cabin' });
  }
  // 熔爐（鍛造台旁邊）：石砌高爐＋火光
  {
    const F = kit.frame(cx + 22, cz - 24, -0.8);
    kit.cyl(M.stoneDark, 2.4, 6, F, 0, 0, 0, 8, true, 1.6);
    kit.box(M.glow, 1.3, 1.1, 0.3, F, 0, 0.6, 2.25, 0, 0, 0, false);
    obstacles.push({ x: cx + 22, z: cz - 24, r: 2.5, map: 'tower' });
  }
  // 補給攤
  stall(kit, obstacles, cx - 12, cz + 6, 1.2, 0);
  stall(kit, obstacles, cx + 2, cz - 14, -0.4, 1);
  // 礦車軌道（西南門 → 中央）
  {
    const g = gates[0];
    const F = kit.frame(cx + Math.sin(g) * 30, cz + Math.cos(g) * 30, g);
    for (const s of [-0.75, 0.75]) kit.box(toon('#4a4a52'), 0.12, 0.12, 60, F, s, 0.05, 0, 0, 0, 0, false);
    for (let k = -29; k < 30; k += 1.4) kit.box(M.log, 2.2, 0.08, 0.35, F, 0, 0, k, 0, 0, 0, false);
  }
  kit.build(scene);
}

function stall(kit, obstacles, x, z, ry, color) {
  const S = kit.frame(x, z, ry);
  kit.box(M.log, 3.6, 1, 1.6, S, 0, 0, 0.3);
  for (const sx of [-1.7, 1.7]) for (const sz of [-0.5, 1.1]) kit.box(M.logDark, 0.18, 2.6, 0.18, S, sx, 0, sz);
  for (let k = 0; k < 4; k++) kit.box(k % 2 ? M.cloth : M.awning[color % M.awning.length], 0.95, 0.12, 2.4, S, -1.45 + k * 0.97, 2.6, 0.5, -0.28, 0, 0, k === 0);
  obstacles.push({ ...rectCollider(S, 0, 0.3, 3.8, 1.8), map: 'stall' });
}

// ---------- 迷宮廢墟 ----------
function buildMaze(scene, obstacles, maze) {
  const kit = new Kit({ outline: 0.08 });
  const rand = seeded(77);
  for (const w of maze.walls) {
    const len = Math.hypot(w.bx - w.ax, w.bz - w.az);
    const ang = Math.atan2(w.bx - w.ax, w.bz - w.az);
    const F = kit.frame((w.ax + w.bx) / 2, (w.az + w.bz) / 2, ang);
    // 牆分成幾截，高度不一（崩塌的廢墟）
    const pieces = 4;
    for (let k = 0; k < pieces; k++) {
      const h = 2.8 + rand() * 1.8;
      const z = -len / 2 + (k + 0.5) * (len / pieces);
      kit.box(M.ruin, 1.5, h, len / pieces + 0.05, F, 0, 0, z, 0, 0, 0, k === 0);
      if (rand() < 0.3) kit.box(M.moss, 1.6, 0.25, len / pieces * 0.7, F, 0, h, z, 0, 0, 0, false);
    }
    kit.box(M.stoneDark, 2.1, 5, 2.1, F, 0, 0, -len / 2);
    obstacles.push({ ax: w.ax, az: w.az, bx: w.bx, bz: w.bz, r: 0.95, map: 'ruin' });
  }
  // 入口兩側的高柱
  const e = maze.entrance;
  for (const s of [-1, 1]) {
    const F = kit.frame(e.x, e.z, 0);
    kit.box(M.stoneDark, 2.4, 7, 2.4, F, s * 6, 0, 0);
  }
  kit.build(scene);
}

// ---------- 塔下小鎮與高塔 ----------
function buildTowerTown(scene, obstacles, gateA) {
  const kit = new Kit({ outline: 0.08 });
  const { x: cx, z: cz, radius: R } = TOWER_TOWN;
  // 石牆（城門朝向迷宮出口）
  for (const [a, x, z, len] of ring(cx, cz, R, 7, [gateA], 6)) {
    const F = kit.frame(x, z, a);
    kit.box(M.stone, len + 0.2, 6, 2.2, F);
    for (const k of [-1, 1]) kit.box(M.stone, len * 0.3, 1.1, 2.4, F, k * len * 0.25, 6);
    const a0 = a - len / R / 2;
    const a1 = a + len / R / 2;
    obstacles.push({ ax: cx + Math.sin(a0) * R, az: cz + Math.cos(a0) * R, bx: cx + Math.sin(a1) * R, bz: cz + Math.cos(a1) * R, r: 1.4, map: 'wall' });
  }
  {
    const F = kit.frame(cx + Math.sin(gateA) * R, cz + Math.cos(gateA) * R, gateA);
    for (const s of [-1, 1]) {
      kit.box(M.stoneDark, 4, 9, 4, F, s * 8, 0, 0);
      obstacles.push({ ...rectCollider(F, s * 8, 0, 4, 4), map: 'wall' });
    }
    kit.box(M.stone, 20, 2.5, 3, F, 0, 7, 0);
  }
  // 旅店、民宅、攤販（避開設施與高塔門口）
  const blocks = [
    [-0.4, 48, 12, 9, 2],
    [0.9, 50, 9, 7, 1],
    [2.2, 46, 9, 7, 1],
    [-1.6, 50, 9, 7, 2],
    [-2.6, 48, 8, 7, 1],
  ];
  for (const [a0, r, w, d, floors] of blocks) {
    const a = gateA + a0 + Math.PI;
    const F = kit.frame(cx + Math.sin(a) * r, cz + Math.cos(a) * r, a + Math.PI);
    townHouse(kit, F, w, d, floors);
    obstacles.push({ ...rectCollider(F, 0, 0, w + 0.4, d + 0.4), map: 'house' });
  }
  for (const [da, r] of [[0.35, 36], [-0.35, 36], [0.6, 40]]) {
    const a = gateA + da;
    stall(kit, obstacles, cx + Math.sin(a) * r, cz + Math.cos(a) * r, a + Math.PI, Math.round(da * 10));
  }
  kit.build(scene);

  // 高塔：很高的白色石塔，霧很淡（整張地圖都看得到）
  const towerKit = new Kit({ outline: 0 });
  const white = farFog(toon('#e9e4f2'), 0.08);
  const band = farFog(toon('#b7c6e6'), 0.08);
  const F = towerKit.frame(TOWER.x, TOWER.z);
  towerKit.cyl(white, TOWER.radius, TOWER.height, F, 0, 0, 0, 24, false, TOWER.radius * 0.62);
  for (let i = 0; i < 12; i++) {
    const y = 8 + i * 34;
    const rr = TOWER.radius - (TOWER.radius * 0.38 * y) / TOWER.height + 0.9;
    towerKit.cyl(band, rr, 2.4, F, 0, y, 0, 24, false);
  }
  // 入口（朝城門）
  const D = towerKit.frame(TOWER.x + Math.sin(gateA) * (TOWER.radius - 0.4), TOWER.z + Math.cos(gateA) * (TOWER.radius - 0.4), gateA);
  towerKit.box(toon('#3a3550'), 6, 8, 1.2, D, 0, 0, 0, 0, 0, 0, false);
  towerKit.box(band, 8, 1.2, 2, D, 0, 8, 0, 0, 0, 0, false);
  towerKit.build(scene, { cast: false });
  obstacles.push({ x: TOWER.x, z: TOWER.z, r: TOWER.radius, map: 'bigtower' });
}

function townHouse(kit, F, w, d, floors) {
  const h = floors * 3.2;
  kit.box(M.stoneDark, w + 0.3, 0.6, d + 0.3, F);
  kit.box(M.plaster, w, h - 0.6, d, F, 0, 0.6, 0);
  kit.box(M.door, 1.4, 2.3, 0.2, F, 0, 0.6, d / 2 + 0.05, 0, 0, 0, false);
  for (let f = 0; f < floors; f++) for (const sx of [-w * 0.3, w * 0.3]) kit.box(M.window, 1, 1.1, 0.2, F, sx, f * 3.2 + 1.6, d / 2 + 0.05, 0, 0, 0, false);
  const pitch = 0.62;
  const half = d / 2 + 0.7;
  const rise = Math.tan(pitch) * half;
  for (const s of [-1, 1]) kit.box(M.roofSlate, w + 1, 0.35, half / Math.cos(pitch), F, 0, h + rise / 2 - 0.2, (s * half) / 2, s * pitch);
  for (let k = 0; k < 3; k++) kit.box(M.plaster, w - 0.1, rise / 3, d * (1 - (k + 0.5) / 3), F, 0, h + (k * rise) / 3, 0, 0, 0, 0, false);
}

