import * as THREE from 'three';
import { MOUNTAIN, TUNNEL, BOSS_PLAZA, MAP_RADIUS, toAxis, toWorld } from '../../../data/worldMap.js';
import { toon, seeded, farFog } from '../core/materials.js';
import { Kit } from '../core/kit.js';
import { TUNNEL_CAPS, segDist } from '../core/layout.js';
import { tunnelLayout } from './tunnelLayout.js';

/**
 * 斜向山脈（西北 ↔ 東南，u = 150 ~ 400）、中央的礦坑隧道、地圖外圈的斷崖高山、山腳的苔岩廣場。
 * - 山：低面數圓錐（積木風）＋雪頂，霧比較淡，遠遠就看得到
 * - 隧道：彎曲的迷宮坑道（tunnelLayout.js），岩壁、岩頂、木支架、油燈；南口有柵欄（打倒小 BOSS 才打開）
 * - 山脊方塊兩側用岩壁一路蓋到地面，山不會懸空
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

  const CONE = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0);
  /**
   * 一座山：主峰＋2～3 座偏移、略為傾斜的副峰，輪廓才會參差不齊；高的山有雪頂。
   * y0 是山腳高度（蓋在隧道岩頂上的山從岩頂起算）。
   */
  const peak = (x, z, r, h, mat = rock, seg = 6, y0 = 0) => {
    const F = peaks.frame(x, z, rand() * 6.28);
    peaks.cone(mat, r, h, F, 0, y0, 0, seg, false);
    if (h > 70) peaks.cone(snow, r * 0.27, h * 0.27, F, 0, y0 + h * 0.731, 0, seg, false);
    const subs = 2 + Math.floor(rand() * 2);
    for (let k = 0; k < subs; k++) {
      const a = rand() * Math.PI * 2;
      const d = r * (0.35 + rand() * 0.3);
      const sr = r * (0.45 + rand() * 0.25);
      const sh = h * (0.45 + rand() * 0.35);
      const m = rand() < 0.5 ? rock : rockDark;
      peaks.add(m, CONE, F, Math.sin(a) * d, y0, Math.cos(a) * d, sr, sh, sr, (rand() - 0.5) * 0.25, rand() * 6, (rand() - 0.5) * 0.25, false);
      if (sh > 80) peaks.add(snow, CONE, F, Math.sin(a) * d, y0 + sh * 0.74, Math.cos(a) * d, sr * 0.26, sh * 0.26, sr * 0.26, 0, 0, 0, false);
    }
  };
  const tunnelClear = 64; // 隧道上方不放落地的山峰（改用蓋在岩頂上的山）
  const { u0, u1 } = MOUNTAIN;
  const um = (u0 + u1) / 2;
  const L = Math.sqrt(MAP_RADIUS * MAP_RADIUS - um * um) + 120;
  // 主峰一排（間距比半徑小，山脈連成一片）＋兩側較矮的山
  for (let v = -L; v < L; v += 48 + rand() * 18) {
    const r = 95 + rand() * 30;
    if (Math.abs(v) < tunnelClear + r * 0.75) continue;
    const [x, z] = toWorld(um + (rand() - 0.5) * 40, v);
    peak(x, z, r, 120 + rand() * 120);
  }
  for (const [uu, rr] of [[u0 + 30, 26], [u1 - 30, 26]]) {
    for (let v = -L; v < L; v += 26 + rand() * 12) {
      const r = rr + rand() * 10;
      if (Math.abs(v) < tunnelClear + r) continue;
      const [x, z] = toWorld(uu + (rand() - 0.5) * 10, v);
      peak(x, z, r, 40 + rand() * 60, rockDark, 5);
    }
  }
  // 隧道兩旁：落地的山一路接到隧道邊（v = ±60 以外，不會碰到坑道）
  for (const sv of [-1, 1]) {
    for (let u = u0 + 10; u < u1 - 10; u += 24 + rand() * 14) {
      const r = 26 + rand() * 18;
      const [x, z] = toWorld(u + (rand() - 0.5) * 6, sv * (60 + r * 0.95));
      peak(x, z, r, 60 + rand() * 70, rand() < 0.5 ? rock : rockDark, 6);
    }
  }
  // 隧道上方：沒有方塊山脊，改成一座座蓋在岩頂上的山（山腳在岩頂高度，從外面看和兩旁的山連成一片）
  {
    const y0 = TUNNEL.ceiling + 0.6;
    for (let u = u0 + 34; u <= u1 - 34; u += 30 + rand() * 12) {
      for (let v = -48; v <= 48; v += 30 + rand() * 12) {
        const r = Math.min(30 + rand() * 18, u - u0 - 4, u1 - u - 4);
        const [x, z] = toWorld(u + (rand() - 0.5) * 8, v + (rand() - 0.5) * 8);
        peak(x, z, r, 50 + rand() * 90, rand() < 0.6 ? rock : rockDark, 6, y0);
      }
    }
    const [x, z] = toWorld(um, 0);
    const F = peaks.frame(x, z, Math.PI / 4); // 局部 x = 主軸 u、局部 z = 側向 v
    // 岩頂上面的山體（低矮、被上面的山蓋住），兩側山壁從地面接到岩頂，外面再堆石塊與山
    peaks.box(rockDark, u1 - u0 - 6, 4, tunnelClear * 2 - 4, F, 0, TUNNEL.ceiling + 0.6, 0, 0, 0, 0, false);
    for (const sv of [-1, 1]) peaks.box(rockDark, u1 - u0 + 2, TUNNEL.ceiling + 4, 6, F, 0, 0, sv * (tunnelClear - 3), 0, 0, 0, false);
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
  // 山脊兩側的山壁前也堆大石塊，看起來是岩山而不是方塊
  for (const sv of [-1, 1]) {
    for (let u = u0 + 4; u < u1 - 2; u += 4 + rand() * 3) {
      const [x, z] = toWorld(u, sv * (tunnelClear + 1));
      const F = peaks.frame(x, z, rand() * 6.28);
      const r = 6 + rand() * 5;
      peaks.add(rockDark, BOULDER, F, 0, r * 0.4, 0, r, r * 0.9, r, rand(), rand(), rand(), false);
      if (rand() < 0.6) peaks.add(rock, BOULDER, F, (rand() - 0.5) * 3, r + 4 + rand() * 5, (rand() - 0.5) * 3, r * 0.8, r * 0.8, r * 0.8, rand(), rand(), 0, false);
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
/**
 * 迷宮坑道（版面 world/nature/tunnelLayout.js）：沿每條通道兩側排一塊塊岩壁（落在別條通道裡的就不放，
 * 岔路自然打通），轉角再補一圈；整片山脈下方蓋一層岩頂；木支架與油燈沿通道擺。沒有鐵軌。
 */
function buildTunnel(scene, obstacles) {
  const kit = new Kit({ outline: 0.05 });
  const wall = toon('#5d554d', { flatShading: true });
  const wall2 = toon('#6b6258', { flatShading: true });
  const ceil = toon('#3f3a35');
  const wood = toon('#7a5432');
  const iron = toon('#4a4a52');
  const lamp = new THREE.MeshBasicMaterial({ color: '#ffcf6a' });
  const rand = seeded(5150);
  const H = TUNNEL.ceiling;
  const { u0, u1 } = MOUNTAIN;
  const L = tunnelLayout();
  const mouthHw = TUNNEL.maze.mouthHw;
  const inside = (x, z, m) => L.caps.some((c) => segDist(x, z, c.ax, c.az, c.bx, c.bz) < c.hw + m);
  const inBand = (x, z) => {
    const [u] = toAxis(x, z);
    return u > u0 + 0.5 && u < u1 - 0.5;
  };
  const rockAt = (x, z, ang) => {
    if (!inBand(x, z) || inside(x, z, 0.5)) return;
    const F = kit.frame(x, z, ang);
    kit.box(rand() < 0.5 ? wall : wall2, 1.8 + rand() * 0.6, H + 0.3, 2.6, F, (rand() - 0.5) * 0.3, 0, 0, rand() * 0.15, 0, 0, false);
  };

  // 岩壁：每條通道兩側
  for (const c of L.caps) {
    const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
    const ang = Math.atan2(c.bx - c.ax, c.bz - c.az);
    const nx = Math.cos(ang);
    const nz = -Math.sin(ang);
    for (let t = 0; t <= len; t += 1.9) {
      const x = c.ax + ((c.bx - c.ax) * t) / len;
      const z = c.az + ((c.bz - c.az) * t) / len;
      for (const s of [-1, 1]) rockAt(x + nx * s * (c.hw + 0.9), z + nz * s * (c.hw + 0.9), ang);
    }
  }
  // 轉角與死路盡頭：通道端點補一圈岩壁
  for (const c of L.caps) {
    for (const [x, z] of [[c.ax, c.az], [c.bx, c.bz]]) {
      for (let a = 0; a < Math.PI * 2; a += 0.4) rockAt(x + Math.sin(a) * (c.hw + 0.9), z + Math.cos(a) * (c.hw + 0.9), a + Math.PI / 2);
    }
  }
  // 岩頂：整片山脈下方一層
  {
    const [x, z] = toWorld((u0 + u1) / 2, 0);
    kit.box(ceil, u1 - u0, 1.2, 140, kit.frame(x, z, Math.PI / 4), 0, H, 0, 0, 0, 0, false);
  }
  // 木支架（離岔路遠一點才放）與油燈
  let n = 0;
  for (const c of L.caps) {
    const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
    const ang = Math.atan2(c.bx - c.ax, c.bz - c.az);
    for (let t = c.hw + 2; t < len - c.hw - 2; t += 8) {
      const x = c.ax + ((c.bx - c.ax) * t) / len;
      const z = c.az + ((c.bz - c.az) * t) / len;
      if (!inBand(x, z)) continue;
      const F = kit.frame(x, z, ang); // 局部 z 沿通道
      for (const s of [-1, 1]) kit.box(wood, 0.45, H, 0.45, F, s * (c.hw - 0.2), 0, 0);
      kit.box(wood, c.hw * 2 + 0.4, 0.5, 0.5, F, 0, H - 0.5, 0);
      if (n++ % 2 === 0) kit.box(lamp, 0.3, 0.4, 0.3, F, c.hw - 0.55, H - 1.4, 0, 0, 0, 0, false);
    }
  }
  // 兩端洞口：山壁＋木框
  for (const [u, sgn] of [[u0, -1], [u1, 1]]) {
    for (const s of [-1, 1]) {
      const [x, z] = toWorld(u, s * (mouthHw + 32));
      kit.box(wall, 2, H + 1, 60, kit.frame(x, z, Math.PI / 4), 0, 0, 0, 0, 0, 0, false);
    }
    const [x, z] = toWorld(u + sgn * 0.6, 0);
    const F = kit.frame(x, z, Math.PI / 4);
    for (const s of [-1, 1]) kit.box(wood, 0.9, H + 0.5, 0.9, F, 0, 0, s * (mouthHw + 0.3));
    kit.box(wood, 1, 1, mouthHw * 2 + 2.6, F, 0, H - 0.2, 0);
  }
  // 礦車：停在幾個死路裡
  L.deadEnds.slice(0, 3).forEach((d, i) => {
    const F = kit.frame(d.x + 1.2, d.z + 1.2, i * 1.3);
    kit.box(iron, 1.8, 0.9, 1.3, F, 0, 0.35, 0);
    kit.box(toon('#6a6a72'), 1.4, 0.5, 0.9, F, 0, 1.0, 0, 0, 0, 0, false);
    obstacles.push({ x: d.x + 1.2, z: d.z + 1.2, r: 0.9 });
  });
  kit.build(scene, { cast: true });

  // 南口柵欄：打倒小 BOSS 前關著
  const gateMesh = new Kit({ outline: 0.04 });
  const [gx, gz] = toWorld(TUNNEL.gateU, 0);
  const GF = gateMesh.frame(0, 0, Math.PI / 4);
  for (let k = -3; k <= 3; k++) gateMesh.box(iron, 0.25, H - 0.6, 0.25, GF, 0, 0, k * 1.05);
  for (const y of [1.2, 3.6, 5.8]) gateMesh.box(iron, 0.3, 0.3, mouthHw * 2, GF, 0, y, 0);
  const g = gateMesh.build(scene);
  g.position.set(gx, 0, gz);
  const [ax, az] = toWorld(TUNNEL.gateU, -mouthHw);
  const [bx, bz] = toWorld(TUNNEL.gateU, mouthHw);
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
