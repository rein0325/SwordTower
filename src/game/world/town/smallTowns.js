import * as THREE from 'three';
import { MINE_TOWN, TOWER_TOWN, TOWER, TOWER_GATE_ANGLE, TOWER_TOWN_PLAN, mineRadius, towerTownAt } from '../../../data/worldMap.js';
import { ROAD_SEGS, segDist } from '../core/layout.js';
import { toon, seeded, farFog } from '../core/materials.js';
import { Kit, rectCollider } from '../core/kit.js';
import { bench } from './benches.js';

/**
 * 礦工小鎮（不規則的木樁圍牆、泥土路、木屋、熔爐）、塔下小鎮（背靠高塔、石牆、房子、攤販）、
 * 迷宮高塔外觀（直徑 500，接到第二層的底部；迷宮在塔裡面，見 towerInterior.js）。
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
  buildTowerTown(scene, obstacles, TOWER_GATE_ANGLE);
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

/** 小木屋（正面 +z）；野外的木屋（wildHouses.js）也用這個 */
export function cabin(kit, F, w, d) {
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
/**
 * 外形不規則（worldMap.js › mineRadius），木樁圍牆沿著外形走；鎮裡是踩出來的草地＋泥土小路（ROADS 裡 mine: true 的那幾條），
 * 木屋沿著路兩旁排（正面朝路），再補幾棟在空地。熔爐、補給攤、傳送石、鍛造台的位置保留不蓋房子。
 */
function buildMineTown(scene, obstacles) {
  const kit = new Kit();
  const rand = seeded(5151);
  const { x: cx, z: cz } = MINE_TOWN;
  const at = (a, r) => [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
  // 開口：西南（往隧道）與東北（往高地）
  const gates = [Math.atan2(-1, 1), Math.atan2(1, -1)];
  const isGate = (a, half) => gates.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < half / mineRadius(g));
  // 木樁：沿不規則外形，依實際弧長每 0.85 公尺一根（直徑 1 公尺，彼此重疊，不會有縫），後面再釘兩道橫木
  const N = 4000;
  let prev = at(0, mineRadius(0));
  let walked = 0.85;
  let last = null;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const p = at(a, mineRadius(a));
    walked += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
    if (walked < 0.85) continue;
    walked = 0;
    if (isGate(a, 6)) {
      last = null;
      continue;
    }
    const F = kit.frame(p[0], p[1], a);
    const h = 3.4 + rand() * 1;
    kit.cyl(M.log, 0.5, h, F, 0, 0, 0, 7);
    kit.cone(M.logDark, 0.5, 0.7, F, 0, h, 0, 7, false);
    if (last) {
      // 橫木：釘在木樁內側
      const dx = p[0] - last[0];
      const dz = p[1] - last[1];
      const len = Math.hypot(dx, dz);
      const nx = cx - (p[0] + last[0]) / 2;
      const nz = cz - (p[1] + last[1]) / 2;
      const nl = Math.hypot(nx, nz) || 1;
      const R = kit.frame((p[0] + last[0]) / 2 + (nx / nl) * 0.45, (p[1] + last[1]) / 2 + (nz / nl) * 0.45, Math.atan2(dx, dz));
      for (const y of [0.9, 2.5]) kit.box(M.logDark, 0.28, 0.32, len + 0.3, R, 0, y, 0, 0, 0, 0, false);
    }
    last = p;
  }
  for (let i = 0; i < 120; i++) {
    const a0 = (i / 120) * Math.PI * 2;
    const a1 = ((i + 1) / 120) * Math.PI * 2;
    if (isGate((a0 + a1) / 2, 6.5)) continue;
    const [ax, az] = at(a0, mineRadius(a0));
    const [bx, bz] = at(a1, mineRadius(a1));
    obstacles.push({ ax, az, bx, bz, r: 0.7, map: 'palisade' });
  }
  // 門柱
  for (const g of gates) {
    const R = mineRadius(g);
    for (const s of [-1, 1]) {
      const a = g + (s * 6.6) / R;
      kit.cyl(M.logDark, 0.7, 5.5, kit.frame(...at(a, R), g), 0, 0, 0, 6);
    }
    kit.box(M.logDark, 14, 0.8, 0.8, kit.frame(...at(g, R), g), 0, 5, 0);
  }
  // 保留區：熔爐、鍛造台、傳送石、補給攤
  const keep = [[cx + 22, cz - 24, 6], [cx + 16, cz - 18, 4], [cx + 10, cz + 10, 5], [cx - 12, cz + 6, 4], [cx + 2, cz - 14, 4], [cx, cz, 8]];
  // 鎮中心的長椅（面向中心）
  for (const a of [0.8, 2.85, 4.7]) {
    const [x, z] = at(a, 9);
    bench(kit, obstacles, x, z, a + Math.PI);
    keep.push([x, z, 2]);
  }
  const lanes = ROAD_SEGS.filter((sg) => Math.hypot((sg.ax + sg.bx) / 2 - cx, (sg.az + sg.bz) / 2 - cz) < MINE_TOWN.radius + 20);
  const placed = [];
  const fits = (x, z, w, d, ry) => {
    const rr = Math.hypot(w, d) / 2;
    const a = Math.atan2(x - cx, z - cz);
    if (Math.hypot(x - cx, z - cz) + rr > mineRadius(a) - 3) return false;
    if (keep.some(([kx, kz, r]) => Math.hypot(x - kx, z - kz) < r + rr)) return false;
    if (placed.some(([px, pz, pr]) => Math.hypot(x - px, z - pz) < pr + rr + 0.8)) return false;
    // 四個角都不能壓到路
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, 0]]) {
      const px = x + lx * c + lz * sn;
      const pz = z - lx * sn + lz * c;
      if (lanes.some((sg) => segDist(px, pz, sg.ax, sg.az, sg.bx, sg.bz) < sg.w + 1.2)) return false;
    }
    return true;
  };
  const putCabin = (x, z, ry, w, d) => {
    if (!fits(x, z, w, d, ry)) return false;
    placed.push([x, z, Math.hypot(w, d) / 2]);
    const F = kit.frame(x, z, ry);
    cabin(kit, F, w, d);
    obstacles.push({ ...rectCollider(F, 0, 0, w + 0.4, d + 0.4), map: 'cabin' });
    return true;
  };
  // 沿路兩旁：每隔一段放一棟，正面朝路
  for (const sg of lanes) {
    const len = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az);
    const dir = Math.atan2(sg.bx - sg.ax, sg.bz - sg.az);
    for (let t = 6; t < len - 3; t += 9 + rand() * 4) {
      const px = sg.ax + ((sg.bx - sg.ax) * t) / len;
      const pz = sg.az + ((sg.bz - sg.az) * t) / len;
      for (const side of [-1, 1]) {
        if (rand() < 0.15) continue;
        const w = 6.5 + rand() * 2.5;
        const d = 5.5 + rand() * 1.5;
        const off = sg.w + 2 + d / 2;
        const nx = Math.cos(dir) * side;
        const nz = -Math.sin(dir) * side;
        // 正面（局部 +z）朝向路：ry 讓 +z 指向 -n
        const ry = Math.atan2(-nx, -nz) + (rand() - 0.5) * 0.25;
        putCabin(px + nx * off, pz + nz * off, ry, w, d);
      }
    }
  }
  // 空地再補幾棟（隨意的方向，小鎮看起來比較雜亂）
  for (let k = 0; k < 120; k++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * mineRadius(a);
    putCabin(...at(a, r), rand() * Math.PI * 2, 6 + rand() * 2.5, 5 + rand() * 1.5);
  }
  // 礦車、木箱、柴堆等小東西
  for (let k = 0; k < 40; k++) {
    const a = rand() * Math.PI * 2;
    const [x, z] = at(a, Math.sqrt(rand()) * (mineRadius(a) - 4));
    if (!fits(x, z, 1.6, 1.6, 0)) continue;
    placed.push([x, z, 1.2]);
    const F = kit.frame(x, z, rand() * 6);
    if (rand() < 0.5) kit.box(M.log, 1.1, 0.9, 1.1, F, 0, 0, 0);
    else kit.cyl(M.logDark, 0.45, 1, F, 0, 0, 0, 8);
    obstacles.push({ x, z, r: 0.8 });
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
  kit.build(scene);
}

function stall(kit, obstacles, x, z, ry, color) {
  const S = kit.frame(x, z, ry);
  kit.box(M.log, 3.6, 1, 1.6, S, 0, 0, 0.3);
  for (const sx of [-1.7, 1.7]) for (const sz of [-0.5, 1.1]) kit.box(M.logDark, 0.18, 2.6, 0.18, S, sx, 0, sz);
  for (let k = 0; k < 4; k++) kit.box(k % 2 ? M.cloth : M.awning[color % M.awning.length], 0.95, 0.12, 2.4, S, -1.45 + k * 0.97, 2.6, 0.5, -0.28, 0, 0, k === 0);
  obstacles.push({ ...rectCollider(S, 0, 0.3, 3.8, 1.8), map: 'stall' });
}

// ---------- 塔下小鎮與高塔 ----------
/**
 * 塔下小鎮背靠高塔西南面：外側一道半圓石牆（靠塔那一側直接用塔牆），城門朝西南。
 * 一條大街從城門直通高塔大門，中間是圓形廣場（傳送石、鍛造台、製藥台、攤販）；
 * 一排房子背貼著塔牆，大街兩旁與兩條橫街也排滿房子。局部座標見 worldMap.js › towerTownAt。
 */
function buildTowerTown(scene, obstacles, gateA) {
  const kit = new Kit({ outline: 0.08 });
  const rand = seeded(8080);
  const { x: cx, z: cz, radius: R, back } = TOWER_TOWN;
  const TR = TOWER.radius;
  const W = towerTownAt;
  const insideTower = (x, z, m = 0) => Math.hypot(x - TOWER.x, z - TOWER.z) < TR + m;
  // 石牆（城門朝西南，面向來的道路；伸進塔裡的那段不蓋）
  for (const [a, x, z, len] of ring(cx, cz, R, 7, [gateA], 7)) {
    if (insideTower(x, z, 1)) continue;
    const F = kit.frame(x, z, a);
    kit.box(M.stone, len + 0.2, 7, 2.4, F);
    for (const k of [-1, 1]) kit.box(M.stone, len * 0.3, 1.2, 2.6, F, k * len * 0.25, 7);
    const a0 = a - len / R / 2;
    const a1 = a + len / R / 2;
    obstacles.push({ ax: cx + Math.sin(a0) * R, az: cz + Math.cos(a0) * R, bx: cx + Math.sin(a1) * R, bz: cz + Math.cos(a1) * R, r: 1.4, map: 'wall' });
  }
  {
    const F = kit.frame(cx + Math.sin(gateA) * R, cz + Math.cos(gateA) * R, gateA);
    for (const s of [-1, 1]) {
      kit.box(M.stoneDark, 4.5, 11, 4.5, F, s * 8.5, 0, 0);
      obstacles.push({ ...rectCollider(F, s * 8.5, 0, 4.5, 4.5), map: 'wall' });
    }
    kit.box(M.stone, 21.5, 2.5, 3, F, 0, 8.5, 0);
  }
  // 街道（局部座標）：大街＋兩條橫街；房子不壓街
  const wallZ = (lx) => -(back + TR) + Math.sqrt(Math.max(0, TR * TR - lx * lx)); // 塔牆在局部 z 的位置
  const streets = [
    [0, R, 0, wallZ(0), 4.5],
    [-R, 34, R, 34, 3],
    [-R, -4, R, -4, 3],
  ];
  const plazaR = TOWER_TOWN_PLAN.plazaR;
  const placed = [];
  const fits = (lx, lz, w, d, ry) => {
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (const [px, pz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, 0]]) {
      const x = lx + px * c + pz * sn;
      const z = lz - px * sn + pz * c;
      if (Math.hypot(x, z) > R - 4) return false;
      if (z < wallZ(x) + 1.5) return false; // 不能伸進塔裡
      if (Math.hypot(x, z) < plazaR + 2) return false;
      if (streets.some(([ax, az, bx, bz, sw]) => segDist(x, z, ax, az, bx, bz) < sw + 1)) return false;
      if (placed.some(([qx, qz, qr]) => Math.hypot(x - qx, z - qz) < qr)) return false;
    }
    if (placed.some(([qx, qz, qr]) => Math.hypot(lx - qx, lz - qz) < qr + Math.hypot(w, d) / 2)) return false;
    return true;
  };
  const put = (lx, lz, ry, w, d, floors) => {
    if (!fits(lx, lz, w, d, ry)) return false;
    placed.push([lx, lz, Math.hypot(w, d) / 2 + 0.5]);
    const [x, z] = W(lx, lz);
    const F = kit.frame(x, z, gateA + ry);
    townHouse(kit, F, w, d, floors);
    obstacles.push({ ...rectCollider(F, 0, 0, w + 0.4, d + 0.4), map: 'house' });
    return true;
  };
  // 1) 背貼塔牆的一排（正面朝外 = 局部 +z）
  for (let lx = -R; lx < R; ) {
    const w = 8 + rand() * 4;
    const d = 7 + rand() * 2;
    const x = lx + w / 2;
    if (Math.abs(x) > 6 + w / 2) put(x, wallZ(x) + d / 2 + 2, 0, w, d, 2 + (rand() < 0.4 ? 1 : 0));
    lx += w + 0.6;
  }
  // 2) 街道兩旁（正面朝街）
  for (const [ax, az, bx, bz, sw] of streets) {
    const len = Math.hypot(bx - ax, bz - az);
    const dir = Math.atan2(bx - ax, bz - az);
    for (let t = 2; t < len; ) {
      const w = 7 + rand() * 3;
      const d = 6 + rand() * 2;
      const px = ax + ((bx - ax) * (t + w / 2)) / len;
      const pz = az + ((bz - az) * (t + w / 2)) / len;
      for (const side of [-1, 1]) {
        const nx = Math.cos(dir) * side;
        const nz = -Math.sin(dir) * side;
        const off = sw + 1.4 + d / 2;
        put(px + nx * off, pz + nz * off, Math.atan2(-nx, -nz), w, d, rand() < 0.5 ? 2 : 1);
      }
      t += w + 0.5 + (rand() < 0.2 ? 3 : 0);
    }
  }
  // 3) 廣場：長椅（兩側，面向傳送石）與一圈攤販
  for (const a of [Math.PI / 2 - 0.35, Math.PI / 2 + 0.35, -Math.PI / 2 - 0.35, -Math.PI / 2 + 0.35]) {
    const [x, z] = W(Math.sin(a) * 8, Math.cos(a) * 8);
    bench(kit, obstacles, x, z, gateA + a + Math.PI);
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.5;
    if (Math.abs(Math.sin(a)) < 0.3) continue; // 大街經過的地方不放
    const lx = Math.sin(a) * (plazaR - 2.5);
    const lz = Math.cos(a) * (plazaR - 2.5);
    const [x, z] = W(lx, lz);
    stall(kit, obstacles, x, z, gateA + a + Math.PI, k);
  }
  kit.build(scene);

  buildBigTower(scene, obstacles, gateA);
}

/**
 * 迷宮高塔：直徑和起始之鎮一樣大的灰藍黑色石塔，一路往上接進第二層的底部（SKY_CEILING）。
 * 霧很淡（整張地圖都看得到）；外牆是單一顏色、沒有窗也沒有條紋，頂端往外張開接住岩盤。
 */
function buildBigTower(scene, obstacles, gateA) {
  const towerKit = new Kit({ outline: 0 });
  const white = farFog(toon('#4a5162'), 0.06); // 塔身：單一的灰藍黑色
  const dark = farFog(toon('#0c0f18'), 0.06); // 門洞
  // 塔頂接岩盤的部分：和天頂一樣是很淡的半透明灰，看得到後面的天空
  const rockTop = farFog(toon('#d3d5dc', { flatShading: true }), 0.05);
  const rockDeep = farFog(toon('#dfe1e6', { flatShading: true }), 0.05);
  rockDeep.transparent = true;
  rockDeep.opacity = 0.35;
  rockDeep.depthWrite = false;
  const H = TOWER.height;
  const R = TOWER.radius;
  const F = towerKit.frame(TOWER.x, TOWER.z);
  towerKit.cyl(white, R, H - 70, F, 0, 0, 0, 72, false);
  // 頂端往外張開，接進第二層的岩盤
  towerKit.cyl(white, R, 40, F, 0, H - 70, 0, 72, false, R * 1.08);
  // 塔頂被岩盤吞進去：越往上越寬、越暗，最後一層幾乎貼平天頂，像從第二層底部垂下來的岩根
  towerKit.cyl(rockTop, R * 1.08, 18, F, 0, H - 30, 0, 72, false, R * 1.35);
  towerKit.cyl(rockDeep, R * 1.35, 9, F, 0, H - 12, 0, 72, false, R * 2.1);
  towerKit.cyl(rockDeep, R * 2.1, 4, F, 0, H - 3, 0, 72, false, R * 3.2);
  // 垂下來的岩根（倒錐）
  const stal = new THREE.ConeGeometry(1, 1, 6);
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2 + (k % 3) * 0.04;
    const rr = R * (1.25 + (k % 4) * 0.35);
    const len = 14 + ((k * 7) % 5) * 7;
    const w = 6 + (k % 3) * 3;
    const m = new THREE.Mesh(stal, rockDeep);
    m.position.set(TOWER.x + Math.sin(a) * rr, H - len / 2 - 2 + (k % 4) * 2, TOWER.z + Math.cos(a) * rr);
    m.scale.set(w, len, w);
    m.rotation.x = Math.PI;
    scene.add(m);
  }
  // 入口（朝塔下小鎮的城門）：只有一個門洞，塔身沒有任何條紋或格子
  const D = towerKit.frame(TOWER.x + Math.sin(gateA) * (R - 0.4), TOWER.z + Math.cos(gateA) * (R - 0.4), gateA);
  towerKit.box(dark, 10, 14, 1.6, D, 0, 0, 0, 0, 0, 0, false);
  towerKit.build(scene, { cast: false });
  obstacles.push({ x: TOWER.x, z: TOWER.z, r: R, map: 'bigtower' });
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

