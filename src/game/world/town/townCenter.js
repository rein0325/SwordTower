import { START_TOWN } from '../../../data/worldMap.js';
import { toon } from '../core/materials.js';
import { rectCollider } from '../core/kit.js';
import { STREETS, SQUARES, TOWN, shopSpot, inPalaceBlock, streetDist } from './startStreets.js';
import { M, house, stall, sign, subFrame } from './townParts.js';
import { bench } from './benches.js';

/**
 * 起始之鎮中心區（配置數字都在 startStreets.js › TOWN）：
 *   - 圓形廣場正中央的祭壇：三層八角台階＋四根石柱（重生點、傳送石在台上）
 *   - 廣場外圍一圈神殿式柱廊，柱頂用環形石樑連成一圈（路口不放柱子，石樑照樣跨過去）
 *   - 南：黑鐵宮（黑色石牆＋圓頂，正門朝北，可以走進去；中央的進度石碑由 TownSystem 建立）
 *   - 黑鐵宮後面的花園：噴水池與花圃，兩側小路通往南門大街
 *   - 北：攤販市集街，盡頭是酒館
 *   - 西街：旅館、公會、鐵匠鋪、餐廳、藥水鋪（前面是開放式騎樓，設施與 NPC 站在騎樓下）
 *   - 東：教堂（背景建築）
 */
const T = START_TOWN;
const W = (lx, lz) => [T.x + lx, T.z + lz]; // 局部 → 世界

const P = {
  black: toon('#26262e'),
  blackTrim: toon('#3c3c48'),
  iron: toon('#55535e'),
  bronze: toon('#8a7446'),
  lining: toon('#8a857c'),
  floor: toon('#4a4852'),
  altar: toon('#d6cfbe'),
  altarDark: toon('#a8a08e'),
  hedge: toon('#3f7a34'),
  flowers: ['#e0484a', '#f2c94a', '#f08ab8', '#b58af0', '#ffffff'].map((c) => toon(c)),
};

export function buildTownCenter(scene, kit, obstacles, occupied, rand) {
  buildAltar(kit, obstacles, occupied);
  buildColonnade(kit, obstacles, occupied);
  buildPalace(kit, obstacles);
  buildGarden(kit, obstacles);
  buildMarket(kit, obstacles, rand);
  buildTavern(scene, kit, obstacles);
  buildChurch(kit, obstacles);
  buildShops(scene, kit, obstacles);
  buildLamps(kit, occupied);
  buildBenches(kit, obstacles, occupied);
}

// ---------- 長椅（按 E 坐下，world/town/benches.js） ----------
function buildBenches(kit, obstacles, occupied) {
  // 圓形廣場：一圈面向祭壇（街道進來的地方不放）
  const r = TOWN.plazaR - 5;
  for (let k = 0; k < 20; k++) {
    const a = ((k + 0.5) / 20) * Math.PI * 2;
    const lx = Math.sin(a) * r;
    const lz = Math.cos(a) * r;
    if (streetDist(lx, lz, false) < 3.5) continue;
    bench(kit, obstacles, ...W(lx, lz), a + Math.PI);
  }
  // 黑鐵宮後花園：噴水池四周
  const [fx, fz] = TOWN.garden.fountain;
  for (const a of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
    bench(kit, obstacles, ...W(fx + Math.sin(a) * 10, fz + Math.cos(a) * 10), a + Math.PI);
  }
  occupied.push([0, 0, TOWN.plazaR]);
}

// ---------- 祭壇（重生點） ----------
function buildAltar(kit, obstacles, occupied) {
  const A = TOWN.altar;
  const [x, z] = W(A.x, A.z);
  const F = kit.frame(x, z, Math.PI / 8); // 八角形的邊對齊四條主街
  A.steps.forEach((r, k) => {
    kit.cyl(k % 2 ? P.altarDark : M.stone, r, A.stepH, F, 0, k * A.stepH, 0, 8);
    // 站得上去的台階（step：整個半徑都踩得到）；半徑取八角形的內切圓，下一階的推擠範圍在上一階的站立範圍內，才能一路走上去
    obstacles.push({ x, z, r: r * 0.93, h: (k + 1) * A.stepH, step: true, map: k === 0 ? 'altar' : undefined });
  });
  const top = A.steps.length * A.stepH;
  const rp = A.steps[A.steps.length - 1] - 1.1; // 柱子離中心的距離
  const H = 7;
  const corners = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4].map((a) => [Math.sin(a) * rp, Math.cos(a) * rp]);
  const G = kit.frame(x, z);
  for (const [cx, cz] of corners) {
    kit.box(P.altarDark, 1.5, 0.5, 1.5, G, cx, top, cz);
    kit.box(P.altar, 1.05, H, 1.05, G, cx, top + 0.5, cz);
    kit.box(P.altarDark, 1.5, 0.6, 1.5, G, cx, top + 0.5 + H, cz);
    obstacles.push({ x: x + cx, z: z + cz, r: 0.75, map: 'pillar' });
  }
  occupied.push([A.x, A.z, A.steps[0] + 2]);
}

// ---------- 廣場外圍的柱廊 ----------
function buildColonnade(kit, obstacles, occupied) {
  const R = TOWN.plazaR + 1.5;
  const H = 7.2; // 柱身高
  const n = Math.round((Math.PI * 2 * R) / 5.2);
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    const lx = Math.sin(a) * R;
    const lz = Math.cos(a) * R;
    if (streetDist(lx, lz, false) < 1.2) continue; // 路口留空
    const [x, z] = W(lx, lz);
    const F = kit.frame(x, z, a);
    kit.box(P.altarDark, 1.6, 0.45, 1.6, F, 0, 0, 0); // 柱礎
    kit.cyl(P.altar, 0.58, H, F, 0, 0.45, 0, 12, true, 0.5); // 柱身（上細）
    kit.box(P.altarDark, 1.1, 0.25, 1.1, F, 0, 0.45 + H, 0);
    kit.box(P.altar, 1.5, 0.35, 1.5, F, 0, 0.7 + H, 0); // 柱頭
    obstacles.push({ x, z, r: 0.65, map: 'pillar' });
  }
  // 環形石樑：整圈連續（跨過路口）
  const m = 96;
  const chord = 2 * R * Math.sin(Math.PI / m) + 0.12;
  const y = 1.05 + H;
  for (let k = 0; k < m; k++) {
    const a = (k / m) * Math.PI * 2;
    const F = kit.frame(...W(Math.sin(a) * R, Math.cos(a) * R), a);
    kit.box(P.altar, chord, 0.9, 1.3, F, 0, y, 0, 0, 0, 0, k % 4 === 0);
    kit.box(P.altarDark, chord + 0.05, 0.12, 1.45, F, 0, y + 0.9, 0, 0, 0, 0, false);
    kit.box(P.altar, chord + 0.1, 0.4, 1.75, F, 0, y + 1.02, 0, 0, 0, 0, k % 4 === 0);
  }
  occupied.push([0, 0, R + 4]); // 民宅不要貼著柱廊
}

// ---------- 黑鐵宮 ----------
function buildPalace(kit, obstacles) {
  const S = TOWN.palace;
  const [cx, cz] = W(S.x, S.z);
  const F = kit.frame(cx, cz);
  const hx = S.hx;
  const hz = S.hz;
  const H = S.wallH;
  const t = 1.4; // 牆厚
  const d = S.door;
  // 台基與室內地板：只比地面高一點點（角色走在地面高度上，台基太高腳會陷進去）
  kit.box(P.blackTrim, hx * 2 + 3, 0.26, hz * 2 + 3, F, 0, -0.2, 0);
  kit.box(P.floor, hx * 2 - t, 0.03, hz * 2 - t, F, 0, 0.05, 0, 0, 0, 0, false);
  // 四面牆：外層黑、內層淺色石材（室內才不會一片漆黑）
  const wall = (lx, lz, len, alongX) => {
    const [w, dd] = alongX ? [len, t] : [t, len];
    kit.box(P.black, w, H, dd, F, lx, 0, lz);
    const inset = alongX ? [0, -Math.sign(lz) * 0.75] : [-Math.sign(lx) * 0.75, 0];
    kit.box(P.lining, alongX ? len - 0.2 : 0.1, H - 0.4, alongX ? 0.1 : len - 0.2, F, lx + inset[0], 0.3, lz + inset[1], 0, 0, 0, false);
  };
  wall(0, hz, hx * 2, true); // 南
  wall(-hx, 0, hz * 2, false); // 西
  wall(hx, 0, hz * 2, false); // 東
  const seg = hx - d;
  for (const s of [-1, 1]) wall(s * (d + seg / 2), -hz, seg, true); // 北（中間是正門）
  kit.box(P.black, d * 2, H - 7.5, t, F, 0, 7.5, -hz); // 門楣
  // 正門：銅框、兩側石柱、三角山牆
  for (const s of [-1, 1]) {
    kit.box(P.bronze, 0.5, 7.5, 0.5, F, s * (d + 0.25), 0, -hz - 0.8);
    kit.box(P.blackTrim, 2, 11, 2, F, s * (d + 2.8), 0, -hz - 1.2);
    kit.box(P.bronze, 2.4, 0.6, 2.4, F, s * (d + 2.8), 11, -hz - 1.2);
  }
  kit.box(P.bronze, d * 2 + 1, 0.5, 0.5, F, 0, 7.5, -hz - 0.8);
  kit.prism(P.black, d * 2 + 9, 3.4, 2.8, F, 0, H, -hz - 1.2, 0);
  // 前排扶壁柱（正面不會一整片平）
  for (const k of [-0.82, -0.55, -0.3, 0.3, 0.55, 0.82]) {
    kit.box(P.blackTrim, 1.6, H + 0.6, 1.2, F, k * hx, 0, -hz - 0.9);
    kit.box(P.bronze, 1.9, 0.4, 1.5, F, k * hx, H + 0.6, -hz - 0.9);
  }
  // 窗：細長的深色窗
  const stepX = (hx * 2) / 7;
  for (let i = 1; i < 7; i++) {
    const x = -hx + i * stepX;
    kit.box(M.window, 1.6, 5, 0.2, F, x, 4, hz + 0.72, 0, 0, 0, false);
    if (Math.abs(x) > d + 4) kit.box(M.window, 1.6, 5, 0.2, F, x, 4, -hz - 0.72, 0, 0, 0, false);
  }
  for (const s of [-1, 1]) for (const k of [-0.5, 0, 0.5]) kit.box(M.window, 0.2, 5, 1.6, F, s * (hx + 0.72), 4, k * hz, 0, 0, 0, false);
  // 四角塔
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      kit.box(P.blackTrim, 4.4, H + 4, 4.4, F, sx * hx, 0, sz * hz);
      kit.box(P.bronze, 4.9, 0.5, 4.9, F, sx * hx, H + 4, sz * hz);
      kit.cone(P.iron, 2.9, 4.5, F, sx * hx, H + 4.5, sz * hz, 4);
    }
  }
  // 屋頂、室內天花板、圓頂（主圓頂在中央，左右兩翼各一座小圓頂）
  kit.box(P.black, hx * 2 + 1.4, 0.7, hz * 2 + 1.4, F, 0, H, 0);
  kit.box(P.lining, hx * 2 - t - 0.2, 0.3, hz * 2 - t - 0.2, F, 0, H - 0.3, 0, 0, 0, 0, false);
  const dome = (ox, R) => {
    kit.cyl(P.blackTrim, R + 0.6, 2.6, F, ox, H + 0.7, 0, 20);
    const y0 = H + 3.3;
    const rings = 6;
    for (let k = 0; k < rings; k++) {
      const a0 = (k / rings) * (Math.PI / 2) * 0.92;
      const a1 = ((k + 1) / rings) * (Math.PI / 2) * 0.92;
      kit.cyl(P.black, R * Math.cos(a0), R * (Math.sin(a1) - Math.sin(a0)), F, ox, y0 + R * Math.sin(a0), 0, 20, k === 0, R * Math.cos(a1));
    }
    kit.cyl(P.bronze, R * Math.cos(Math.PI * 0.46) + 0.3, 0.5, F, ox, y0 + R * Math.sin(Math.PI * 0.46), 0, 12);
    kit.cone(P.bronze, R * 0.08, R * 0.32, F, ox, y0 + R + 0.2, 0, 8);
  };
  dome(0, 15);
  for (const s of [-1, 1]) dome(s * hx * 0.66, 6.5);
  // 室內：石碑兩側的銅燈座、兩排石柱
  for (const s of [-1, 1]) {
    kit.cyl(P.bronze, 0.35, 2.4, F, s * 5, 0.05, TOWN.stele.z - S.z, 8);
    kit.box(M.lantern, 0.7, 0.5, 0.7, F, s * 5, 2.45, TOWN.stele.z - S.z, 0, 0, 0, false);
    for (const k of [-0.6, -0.2, 0.2, 0.6]) {
      kit.box(P.lining, 1.4, H - 0.3, 1.4, F, k * hx, 0.05, s * hz * 0.45);
      obstacles.push({ ...rectCollider(kit.frame(...W(S.x + k * hx, S.z + s * hz * 0.45)), 0, 0, 1.4, 1.4), map: 'pillar' });
    }
  }
  // 碰撞：四面牆（北牆留門）＋四角塔＋門柱與扶壁
  const seg2 = (ax, az, bx, bz) => {
    const [x1, z1] = W(S.x + ax, S.z + az);
    const [x2, z2] = W(S.x + bx, S.z + bz);
    obstacles.push({ ax: x1, az: z1, bx: x2, bz: z2, r: 0.9, map: 'palace' });
  };
  seg2(-hx, hz, hx, hz);
  seg2(-hx, -hz, -hx, hz);
  seg2(hx, -hz, hx, hz);
  seg2(-hx, -hz - 0.6, -d - 0.25, -hz - 0.6);
  seg2(d + 0.25, -hz - 0.6, hx, -hz - 0.6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) obstacles.push({ x: cx + sx * hx, z: cz + sz * hz, r: 3, map: 'palace' });
  for (const s of [-1, 1]) obstacles.push({ x: cx + s * (d + 2.8), z: cz - hz - 1.2, r: 1.3, map: 'pillar' });
}

// ---------- 黑鐵宮後面的花園 ----------
function buildGarden(kit, obstacles) {
  const G = TOWN.garden;
  const [fx, fz] = W(...G.fountain);
  const F = kit.frame(fx, fz);
  // 噴水池（從舊的市集廣場搬來）
  kit.cyl(M.stone, 6.2, 0.9, F, 0, 0, 0, 16);
  kit.cyl(M.water, 5.5, 0.92, F, 0, 0.02, 0, 16, false);
  kit.cyl(M.stoneDark, 0.9, 3.4, F, 0, 0, 0, 8);
  kit.cyl(M.stone, 2.3, 0.4, F, 0, 3.2, 0, 12);
  kit.cyl(M.waterLight, 1.9, 0.42, F, 0, 3.22, 0, 12, false);
  kit.cyl(M.stone, 0.5, 1.6, F, 0, 3.6, 0, 8);
  obstacles.push({ x: fx, z: fz, r: 6.4, h: 0.9, map: 'fountain' });
  // 花圃：石框＋土＋一叢叢花，左右對稱
  let n = 0;
  for (const sx of [-1, 1]) {
    for (const [lx, lz, w, d] of [[10, G.z0 + 9, 7, 3.4], [10, G.z1 - 9, 7, 3.4], [29, G.z0 + 9, 5, 6], [29, G.z1 - 9, 5, 6]]) {
      const B = kit.frame(...W(sx * lx, lz));
      kit.box(M.stone, w + 0.5, 0.45, d + 0.5, B, 0, 0, 0);
      kit.box(M.soil, w, 0.5, d, B, 0, 0.02, 0, 0, 0, 0, false);
      for (let i = 0; i < Math.floor(w / 0.9); i++) {
        for (let j = 0; j < Math.floor(d / 0.9); j++) {
          const mat = P.flowers[(i * 3 + j + n) % P.flowers.length];
          kit.box(P.hedge, 0.55, 0.35, 0.55, B, -w / 2 + 0.45 + i * 0.9, 0.5, -d / 2 + 0.45 + j * 0.9, 0, 0, 0, false);
          kit.box(mat, 0.32, 0.25, 0.32, B, -w / 2 + 0.45 + i * 0.9, 0.82, -d / 2 + 0.45 + j * 0.9, 0, 0.4, 0, false);
        }
      }
      n++;
    }
  }
  // 花園外圍的矮樹籬（留出路口）
  for (const sx of [-1, 1]) {
    const B = kit.frame(...W(sx * (G.x1 - 0.6), (G.z0 + G.z1) / 2));
    kit.box(P.hedge, 1.2, 1.3, G.z1 - G.z0 - 14, B, 0, 0, -3);
  }
  for (const sx of [-1, 1]) {
    const B = kit.frame(...W(sx * 17, G.z1 - 0.6));
    kit.box(P.hedge, 22, 1.3, 1.2, B, 0, 0, 0);
  }
}

// ---------- 北邊市集街 ----------
function buildMarket(kit, obstacles, rand) {
  const m = TOWN.market;
  let i = 0;
  for (let z = m.z0 + 6; z <= m.z1 - 8; z += 6.5) {
    for (const s of [-1, 1]) {
      const lx = s * (m.x1 - 2.6);
      const S = kit.frame(...W(lx + (rand() - 0.5) * 0.5, z + (rand() - 0.5) * 0.6), (-s * Math.PI) / 2 + (rand() - 0.5) * 0.1);
      stall(kit, S, M.awning[i++ % M.awning.length], rand);
      obstacles.push({ ...rectCollider(S, 0, 0.3, 3.8, 1.8), map: 'stall' });
    }
  }
}

// ---------- 酒館（市集盡頭，正面朝市集） ----------
function buildTavern(scene, kit, obstacles) {
  const { x, z, ry } = TOWN.tavern;
  const [wx, wz] = W(x, z);
  const F = kit.frame(wx, wz, ry);
  house(kit, F, 14, 10, 2, M.plaster2, M.roofBrown);
  for (const k of [-4.5, -3.3, 4.6]) kit.cyl(M.wood, 0.5, 1.1, F, k, 0, 6.2, 8);
  const [sx, sz] = local(wx, wz, ry, 0, 5.6);
  sign(scene, sx, 4.6, sz, ry, '酒館', { w: 3.6, h: 1 });
  obstacles.push({ ...rectCollider(F, 0, 0, 14, 10), map: 'house' });
}

// ---------- 教堂（東邊民宅區，背景建築，正面朝南） ----------
function buildChurch(kit, obstacles) {
  const { x, z, ry } = TOWN.church;
  const F = kit.frame(...W(x, z), ry);
  const w = 16;
  const l = 30;
  kit.box(M.stone, w, 10, l, F, 0, 0, 0);
  const pitch = 0.9;
  const rise = Math.tan(pitch) * (w / 2);
  for (const s of [-1, 1]) kit.box(M.roofSlate, w / 2 / Math.cos(pitch) + 0.8, 0.5, l + 1, F, s * w * 0.24, 9.4 + w * 0.32, 0, 0, 0, -s * pitch);
  kit.prism(M.stone, l - 0.2, rise - 0.6, w, F, 0, 10, 0, Math.PI / 2, false);
  kit.box(M.stone, 7, 24, 7, F, 0, 0, -l / 2 - 2);
  kit.box(M.window, 2, 3, 7.2, F, 0, 18, -l / 2 - 2, 0, 0, 0, false);
  kit.box(M.window, 7.2, 3, 2, F, 0, 18, -l / 2 - 2, 0, 0, 0, false);
  kit.cone(M.roofSlate, 5.4, 12, F, 0, 24, -l / 2 - 2, 4);
  kit.box(M.door, 3, 4.5, 0.4, F, 0, 0, -l / 2 - 5.6);
  for (const zz of [-8, 0, 8]) for (const s of [-1, 1]) kit.box(M.window, 0.3, 4, 1.6, F, s * (w / 2 + 0.05), 4, zz, 0, 0, 0, false);
  obstacles.push({ ...rectCollider(F, 0, 0, w, l), map: 'church' }, { ...rectCollider(F, 0, -l / 2 - 2, 7, 7), map: 'church' });
}

// ---------- 西街商店：後面是兩層樓房，前面是 4.5 公尺深的騎樓 ----------
const PORCH = 4.5;
const SHOP_LOOK = {
  inn: [M.plaster, M.roofRed, '#5a2e2e'],
  guild: [M.stone, M.roofSlate, '#2e3a5a'],
  smith: [M.plaster2, M.roofBrown, '#3a3a3a'],
  restaurant: [M.plaster, M.roofBrown, '#6a3a1e'],
  apothecary: [M.plaster2, M.roofSlate, '#2e5a3a'],
};
function buildShops(scene, kit, obstacles) {
  for (const s of TOWN.shops) {
    const p = shopSpot(s);
    const [wx, wz] = W(p.x, p.z);
    const [wall, roof, signBg] = SHOP_LOOK[s.id];
    const back = s.d - PORCH;
    const B = subFrame(kit, wx, wz, p.ry, 0, -PORCH / 2);
    house(kit, B, s.w, back, s.id === 'guild' ? 3 : 2, wall, roof);
    // 騎樓：四根柱子、斜遮雨棚、後牆前的長櫃台
    const F = kit.frame(wx, wz, p.ry);
    for (const sx of [-1, 1]) {
      kit.box(M.timber, 0.45, 3.4, 0.45, F, sx * (s.w / 2 - 0.4), 0, s.d / 2 - 0.4);
      kit.box(M.timber, 0.45, 3.4, 0.45, F, sx * (s.w / 6), 0, s.d / 2 - 0.4);
    }
    kit.box(M.wood, s.w, 0.12, PORCH, F, 0, 0, s.d / 2 - PORCH / 2, 0, 0, 0, false); // 木地板
    kit.box(M.timber, s.w, 0.35, 0.4, F, 0, 3.4, s.d / 2 - 0.4);
    kit.box(roof, s.w + 0.6, 0.25, PORCH + 0.6, F, 0, 3.75, s.d / 2 - PORCH / 2, 0.14);
    kit.box(M.wood, s.w * 0.4, 1.05, 0.8, F, s.w * 0.22, 0, s.d / 2 - PORCH + 0.6);
    // 招牌掛在遮雨棚上方
    const [gx, gz] = local(wx, wz, p.ry, 0, s.d / 2 - 0.2);
    sign(scene, gx, 4.75, gz, p.ry, s.name, { w: Math.min(6, s.w * 0.45), h: 1.2, bg: signBg });
    // 碰撞只算後面的樓房，騎樓可以走進去
    obstacles.push({ ...rectCollider(F, 0, -PORCH / 2, s.w + 0.6, back + 0.6), map: 'house' });
    for (const sx of [-1, 1]) {
      const [px, pz] = local(wx, wz, p.ry, sx * (s.w / 2 - 0.4), s.d / 2 - 0.4);
      obstacles.push({ x: px, z: pz, r: 0.35 });
    }
  }
}

/** 世界座標 (x, z) 朝向 ry 的座標系裡，局部 (lx, lz) 的世界位置 */
function local(x, z, ry, lx, lz) {
  return [x + Math.cos(ry) * lx + Math.sin(ry) * lz, z - Math.sin(ry) * lx + Math.cos(ry) * lz];
}

// ---------- 路燈：主街兩側 ----------
function lamp(kit, F, off, s) {
  kit.cyl(M.timber, 0.13, 3.4, F, off, 0, 0, 6);
  kit.box(M.timber, 0.9, 0.12, 0.12, F, off - s * 0.4, 3.3, 0);
  kit.box(M.lantern, 0.4, 0.5, 0.4, F, off - s * 0.8, 2.75, 0, 0, 0, 0, false);
}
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
      if (Math.hypot(lx, lz) > 240 || Math.hypot(lx, lz) < TOWN.plazaR + 7 || inPalaceBlock(lx, lz)) continue;
      if (SQUARES.some((q) => lx > q.x0 - 3 && lx < q.x1 + 3 && lz > q.z0 - 3 && lz < q.z1 + 3)) continue;
      if (lx < -50 && lx > -130 && Math.abs(lz) < 8) continue; // 西街有騎樓，不放路燈
      const F = kit.frame(...W(lx, lz), ry);
      for (const s of [-1, 1]) {
        const off = s * (st.w + 1.4);
        lamp(kit, F, off, s);
        occupied.push([lx + Math.cos(ry) * off, lz - Math.sin(ry) * off, 0.8]);
      }
    }
  }
}
