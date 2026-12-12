import * as THREE from 'three';
import { MOUNTAIN, TUNNEL, BOSS_PLAZA, MAP_RADIUS, toAxis, toWorld } from '../../data/worldMap.js';
import { toon, seeded, farFog } from './materials.js';
import { Kit } from './kit.js';
import { TUNNEL_CAPS, segDist } from './layout.js';

/**
 * 斜向山脈（西北 ↔ 東南，u = 150 ~ 400）、中央的礦坑隧道、地圖外圈的斷崖高山、山腳的苔岩廣場。
 * - 山：低面數圓錐（積木風）＋雪頂，霧比較淡，遠遠就看得到
 * - 隧道：沿 TUNNEL.caps 的膠囊蓋牆、天花板、木支架、鐵軌；南口有柵欄（打倒小 BOSS 才打開）
 * - 碰撞：山脈範圍內只能走隧道（constraints）
 * 回傳 { tunnelGate }。
 */
const BOULDER = new THREE.DodecahedronGeometry(1, 0);

export function buildMountains(scene, obstacles, constraints) {
  const rand = seeded(4242);
  const rock = farFog(toon('#8a8178', { flatShading: true }), 0.18);
  const rockDark = farFog(toon('#6f675f', { flatShading: true }), 0.18);
  const snow = farFog(toon('#f4f6fa', { flatShading: true }), 0.18);
  const peaks = new Kit({ outline: 0 });

  const peak = (x, z, r, h, mat = rock, seg = 6) => {
    const F = peaks.frame(x, z, rand() * 6.28);
    peaks.cone(mat, r, h, F, 0, 0, 0, seg, false);
    if (h > 70) peaks.cone(snow, r * 0.27, h * 0.27, F, 0, h * 0.731, 0, seg, false);
  };
  const tunnelClear = 64; // 隧道上方不放山峰（改用山脊蓋住）
  const { u0, u1 } = MOUNTAIN;
  const um = (u0 + u1) / 2;
  const L = Math.sqrt(MAP_RADIUS * MAP_RADIUS - um * um) + 120;
  // 主峰一排＋兩側較矮的山
  for (let v = -L; v < L; v += 62 + rand() * 20) {
    const r = 95 + rand() * 30;
    if (Math.abs(v) < tunnelClear + r) continue;
    const [x, z] = toWorld(um + (rand() - 0.5) * 20, v);
    peak(x, z, r, 120 + rand() * 110);
  }
  for (const [uu, rr] of [[u0 + 30, 26], [u1 - 30, 26]]) {
    for (let v = -L; v < L; v += 34 + rand() * 16) {
      const r = rr + rand() * 8;
      if (Math.abs(v) < tunnelClear + r) continue;
      const [x, z] = toWorld(uu + (rand() - 0.5) * 8, v);
      peak(x, z, r, 40 + rand() * 50, rockDark, 5);
    }
  }
  // 隧道上方的山脊：大方塊＋幾座山峰
  {
    const [x, z] = toWorld(um, 0);
    const F = peaks.frame(x, z, Math.PI / 4); // 局部 x = 主軸 u、局部 z = 側向 v
    peaks.box(rockDark, u1 - u0, 22, tunnelClear * 2, F, 0, TUNNEL.ceiling + 1, 0, 0, 0, 0, false);
    for (const [du, dv, r, h] of [[-60, -30, 60, 120], [10, 20, 75, 170], [70, -10, 55, 110], [-20, 45, 45, 90]]) {
      const [px, pz] = toWorld(um + du, dv);
      const P = peaks.frame(px, pz);
      peaks.cone(rock, r, h, P, 0, TUNNEL.ceiling + 20, 0, 6, false);
      peaks.cone(snow, r * 0.27, h * 0.27, P, 0, TUNNEL.ceiling + 20 + h * 0.731, 0, 6, false);
    }
  }
  // 隧道口兩側的山壁：堆一些大石塊，不要是一整面平牆
  for (const u of [u0 + 1.5, u1 - 1.5]) {
    for (let v = -tunnelClear; v <= tunnelClear; v += 5 + rand() * 4) {
      if (Math.abs(v) < 9) continue;
      const [x, z] = toWorld(u, v);
      const F = peaks.frame(x, z, rand() * 6.28);
      const r = 4 + rand() * 4;
      peaks.add(rockDark, BOULDER, F, 0, r * 0.4, 0, r, r * 0.9, r, rand(), rand(), rand(), false);
      if (rand() < 0.7) peaks.add(rock, BOULDER, F, (rand() - 0.5) * 3, r + 3 + rand() * 5, (rand() - 0.5) * 3, r * 0.8, r * 0.8, r * 0.8, rand(), rand(), 0, false);
    }
  }
  // 地圖外圈的斷崖高山
  for (let a = 0; a < Math.PI * 2; a += 0.04 + rand() * 0.02) {
    const r = MAP_RADIUS + 40 + rand() * 50;
    peak(Math.sin(a) * r, Math.cos(a) * r, 70 + rand() * 50, 110 + rand() * 160, rand() < 0.5 ? rock : rockDark, 6);
  }
  peaks.build(scene, { cast: false });

  const gate = buildTunnel(scene, obstacles);
  buildBossPlaza(scene, obstacles, rand);

  // 碰撞：山脈範圍內只能在隧道膠囊裡
  constraints.push((b) => {
    const [u, v] = toAxis(b.pos.x, b.pos.z);
    if (u < u0 || u > u1) return;
    let best = null;
    let bestE = Infinity;
    for (const c of TUNNEL_CAPS) {
      const e = segDist(b.pos.x, b.pos.z, c.ax, c.az, c.bx, c.bz) - (c.hw - b.radius);
      if (e < bestE) {
        bestE = e;
        best = c;
      }
    }
    if (bestE <= 0) return;
    if (bestE < 4) {
      // 擠回最近的坑道
      const ex = best.bx - best.ax;
      const ez = best.bz - best.az;
      const t = Math.max(0, Math.min(1, ((b.pos.x - best.ax) * ex + (b.pos.z - best.az) * ez) / (ex * ex + ez * ez)));
      const px = best.ax + ex * t;
      const pz = best.az + ez * t;
      const dx = b.pos.x - px;
      const dz = b.pos.z - pz;
      const d = Math.hypot(dx, dz) || 1;
      const k = (best.hw - b.radius) / d;
      b.pos.x = px + dx * k;
      b.pos.z = pz + dz * k;
      return;
    }
    // 撞到山壁：推回山腳
    const nu = u - u0 < u1 - u ? u0 - 0.05 : u1 + 0.05;
    const [x, z] = toWorld(nu, v);
    b.pos.x = x;
    b.pos.z = z;
  });

  return { tunnelGate: gate };
}

// ---------- 礦坑隧道 ----------
function buildTunnel(scene, obstacles) {
  const kit = new Kit({ outline: 0.05 });
  const wall = toon('#5d554d', { flatShading: true });
  const ceil = toon('#3f3a35');
  const wood = toon('#7a5432');
  const iron = toon('#4a4a52');
  const lamp = new THREE.MeshBasicMaterial({ color: '#ffcf6a' });
  const H = TUNNEL.ceiling;
  const { u0, u1 } = MOUNTAIN;
  const [main, ...branches] = TUNNEL.caps;
  const mainHw = main[4];

  // 主坑道的牆在支道接口留開口
  const gaps = { 1: [], [-1]: [] };
  for (const [bu1, , bu2, bv2, hw] of branches) gaps[Math.sign(bv2)].push([Math.min(bu1, bu2) - hw - 0.4, Math.max(bu1, bu2) + hw + 0.4]);
  const wallRun = (s, ua, ub) => {
    if (ub - ua < 0.3) return;
    const [x, z] = toWorld((ua + ub) / 2, s * (mainHw + 0.8));
    const F = kit.frame(x, z, Math.PI / 4);
    kit.box(wall, ub - ua, H, 1.6, F, 0, 0, 0, 0, 0, 0, false);
  };
  for (const s of [1, -1]) {
    const gl = gaps[s].sort((a, b) => a[0] - b[0]);
    let ua = u0;
    for (const [g0, g1] of gl) {
      wallRun(s, ua, g0);
      ua = g1;
    }
    wallRun(s, ua, u1);
  }
  // 主坑道天花板、木支架、鐵軌、油燈
  {
    const [x, z] = toWorld((u0 + u1) / 2, 0);
    const F = kit.frame(x, z, Math.PI / 4);
    kit.box(ceil, u1 - u0, 1.2, mainHw * 2 + 3.2, F, 0, H, 0, 0, 0, 0, false);
    for (const s of [-0.75, 0.75]) kit.box(iron, u1 - u0 + 10, 0.12, 0.12, F, 5, 0.05, s, 0, 0, 0, false);
    for (let u = u0 - 6; u < u1 + 6; u += 1.4) {
      const [sx, sz] = toWorld(u, 0);
      kit.box(wood, 0.35, 0.08, 2.2, kit.frame(sx, sz, Math.PI / 4), 0, 0, 0, 0, 0, 0, false);
    }
  }
  for (let u = u0 + 4; u < u1; u += 9) {
    const [x, z] = toWorld(u, 0);
    const F = kit.frame(x, z, Math.PI / 4);
    let open = false;
    for (const s of [1, -1]) if (gaps[s].some(([g0, g1]) => u > g0 - 1 && u < g1 + 1)) open = true;
    if (open) continue;
    for (const s of [-1, 1]) kit.box(wood, 0.5, H, 0.5, F, 0, 0, s * (mainHw - 0.2));
    kit.box(wood, 0.6, 0.6, mainHw * 2 + 0.4, F, 0, H - 0.6, 0);
    if (Math.round(u / 9) % 2 === 0) kit.box(lamp, 0.35, 0.45, 0.35, F, 0, H - 1.3, mainHw - 0.6, 0, 0, 0, false);
  }
  // 支道：兩側牆、盡頭封住、天花板、支架
  for (const [bu1, bv1, bu2, bv2, hw] of branches) {
    const s = Math.sign(bv2);
    const [ax, az] = toWorld(bu1, bv1 + s * mainHw);
    const [bx, bz] = toWorld(bu2, bv2);
    const len = Math.hypot(bx - ax, bz - az);
    const ang = Math.atan2(bx - ax, bz - az);
    const F = kit.frame((ax + bx) / 2, (az + bz) / 2, ang); // 局部 z 沿支道
    for (const side of [-1, 1]) kit.box(wall, 1.6, H, len + 1.6, F, side * (hw + 0.8), 0, 0, 0, 0, 0, false);
    kit.box(wall, hw * 2 + 3.2, H, 1.6, F, 0, 0, len / 2 + 0.8, 0, 0, 0, false);
    kit.box(ceil, hw * 2 + 3.2, 1.2, len + 3, F, 0, H, 0, 0, 0, 0, false);
    for (let k = -len / 2 + 3; k < len / 2; k += 7) {
      for (const side of [-1, 1]) kit.box(wood, 0.45, H, 0.45, F, side * (hw - 0.2), 0, k);
      kit.box(wood, hw * 2 + 0.4, 0.5, 0.5, F, 0, H - 0.5, k);
    }
    kit.box(lamp, 0.3, 0.4, 0.3, F, hw - 0.5, H - 1.5, len / 2 - 1.5, 0, 0, 0, false);
  }
  // 兩端洞口：山壁＋木框
  for (const [u, sgn] of [[u0, -1], [u1, 1]]) {
    for (const s of [-1, 1]) {
      const [x, z] = toWorld(u, s * (mainHw + 32));
      kit.box(wall, 2, H + 1, 60, kit.frame(x, z, Math.PI / 4), 0, 0, 0, 0, 0, 0, false);
    }
    const [x, z] = toWorld(u + sgn * 0.6, 0);
    const F = kit.frame(x, z, Math.PI / 4);
    for (const s of [-1, 1]) kit.box(wood, 0.9, H + 0.5, 0.9, F, 0, 0, s * (mainHw + 0.3));
    kit.box(wood, 1, 1, mainHw * 2 + 2.6, F, 0, H - 0.2, 0);
  }
  // 礦車
  for (const u of [178, 318]) {
    const [x, z] = toWorld(u, 0);
    const F = kit.frame(x, z, Math.PI / 4);
    kit.box(iron, 1.8, 0.9, 1.3, F, 0, 0.35, 0);
    kit.box(toon('#6a6a72'), 1.4, 0.5, 0.9, F, 0, 1.0, 0, 0, 0, 0, false);
    obstacles.push({ x, z, r: 0.9 });
  }
  kit.build(scene, { cast: true });

  // 南口柵欄：打倒小 BOSS 前關著
  const gateMesh = new Kit({ outline: 0.04 });
  const [gx, gz] = toWorld(TUNNEL.gateU, 0);
  const GF = gateMesh.frame(0, 0, Math.PI / 4);
  for (let k = -4; k <= 4; k++) gateMesh.box(iron, 0.25, H - 0.6, 0.25, GF, 0, 0, k * 1.05);
  for (const y of [1.2, 3.6, 5.8]) gateMesh.box(iron, 0.3, 0.3, mainHw * 2, GF, 0, y, 0);
  const g = gateMesh.build(scene);
  g.position.set(gx, 0, gz);
  const [ax, az] = toWorld(TUNNEL.gateU, -mainHw);
  const [bx, bz] = toWorld(TUNNEL.gateU, mainHw);
  const col = { ax, az, bx, bz, r: 0.6 };
  obstacles.push(col);
  return {
    open: false,
    setOpen(on) {
      this.open = on;
      col.off = on;
      g.position.y = on ? H - 1.2 : 0;
    },
  };
}

// ---------- 苔岩廣場（小 BOSS） ----------
function buildBossPlaza(scene, obstacles, rand) {
  const { x: bx, z: bz, radius } = BOSS_PLAZA;
  const rune = new THREE.Mesh(new THREE.RingGeometry(radius - 6.4, radius - 5.8, 64), new THREE.MeshBasicMaterial({ color: '#9fe0ff', transparent: true, opacity: 0.45 }));
  rune.rotation.x = -Math.PI / 2;
  rune.position.set(bx, 0.03, bz);
  scene.add(rune);

  const kit = new Kit({ outline: 0.06 });
  const stoneMat = toon('#a8a39a');
  const mossMat = toon('#6f9d4c');
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const x = bx + Math.sin(a) * (radius - 1);
    const z = bz + Math.cos(a) * (radius - 1);
    // 西南（往城鎮）與東北（往隧道）留出入口
    const [du] = toAxis(x - bx, z - bz).map((v) => v / (radius - 1));
    if (Math.abs(du) > 0.8) continue;
    const h = 2.5 + rand() * 4;
    const F = kit.frame(x, z, rand());
    kit.cyl(stoneMat, 1, h, F, 0, 0, 0, 8, true, 0.85);
    kit.cyl(mossMat, 0.95, 0.3, F, 0, h, 0, 8);
    obstacles.push({ x, z, r: 1.1 });
  }
  kit.build(scene);
}
