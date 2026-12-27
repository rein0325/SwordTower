// 產生主角模型 public/models/hero.glb（純程式雕刻，不用外部素材）。
// 用法：node scripts/character/build-hero.mjs [--q=1 細緻度，越大越粗] [--only=hair,coat 只重做這幾組，其他用快取]
// COLOR_0 不是顏色，是給卡通材質的資料：r 凹縫（畫墨線）、g 大範圍遮蔽（決定陰影位置）、b／a 兩種圖案遮罩。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import v8 from 'node:v8';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { hyp, hypA, clamp, sstep, lerp, smin, ell, cap, rng, project, polygonize, cull, mirror, join, decimate, writeGlb } from './sdf.mjs';
import * as W from './body-shape.mjs';
import * as S from './hero-shape.mjs';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const Q = isMainThread ? Number(arg('q', 1)) : workerData.Q;
const OUT = 'public/models/hero.glb';
const CACHE = path.join(os.tmpdir(), 'tower-hero');
const { HEAD, NECK, SH, HIP, KNEE_Y, T_ELBOW, T_WRIST, ARM_A, EYE, toArm, fromArm } = W;
const CA = Math.cos(ARM_A), SA = Math.sin(ARM_A);

// ---------- 骨架 ----------
const arm = (s, k) => [
  { name: 'arm' + s, parent: 'body', pos: [k * SH[0], SH[1] - 0.9, SH[2]], rotZ: k * ARM_A },
  { name: 'elbow' + s, parent: 'arm' + s, pos: [0, -T_ELBOW, 0] },
  { name: 'hand' + s, parent: 'elbow' + s, pos: [0, -(T_WRIST - T_ELBOW), 0] },
  { name: 'grip' + s, parent: 'hand' + s, pos: [k * 0.002, -0.086, 0] },
  { name: 'grip2' + s, parent: 'grip' + s, pos: [k * -0.012, -0.04, 0] },
];
const leg = (s, k) => [{ name: 'leg' + s, parent: 'body', pos: [k * HIP[0], HIP[1] - 0.9, 0] }, { name: 'knee' + s, parent: 'leg' + s, pos: [0, KNEE_Y - HIP[1], 0] }];
const bones = [{ name: 'body', pos: [0, 0.9, 0] }, { name: 'head', parent: 'body', pos: [0, NECK[1] - 0.9, NECK[2]] }, ...arm('L', 1), ...arm('R', -1), ...leg('L', 1), ...leg('R', -1)];
const B = Object.fromEntries(bones.map((b, i) => [b.name, i]));
function top4(w) {
  const l = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((a, b) => a + b[1], 0);
  while (l.length < 4) l.push([0, 0]);
  return [l.map((v) => v[0]), l.map((v) => v[1] / s)];
}
/** 權重只看靜止位置：內外層在同一點的權重相同，會一起動 */
function weigh(x, y, z) {
  const s = x > 0 ? 'L' : 'R', ax = Math.abs(x), [px, py] = toArm(ax, y, z), t = -py, w = new Map();
  const add = (b, v) => v > 1e-3 && w.set(b, (w.get(b) || 0) + v);
  const u = sstep(0.15, 0.31, t);
  const a = ax > 0.06 ? sstep(-0.045, 0.085, t) * sstep(lerp(-0.1, -0.17, u), lerp(-0.035, -0.08, u), px) : 0;
  const e = sstep(T_ELBOW - 0.045, T_ELBOW + 0.045, t), h = sstep(T_WRIST - 0.012, T_WRIST + 0.018, t);
  add(B['arm' + s], a * (1 - e)); add(B['elbow' + s], a * e * (1 - h)); add(B['hand' + s], a * e * h);
  let rest = 1 - a;
  const hd = ax < 0.09 ? sstep(1.468, 1.545, y) : 0, lg = 1 - sstep(0.79, 0.945, y);
  add(B.head, rest * hd); rest *= 1 - hd;
  const lw = lerp(0.004, 0.05, sstep(0.72, 0.9, y)), l = sstep(-lw, lw, x), k = 1 - sstep(KNEE_Y - 0.055, KNEE_Y + 0.055, y);
  for (const [q, v] of [['L', l], ['R', 1 - l]]) { add(B['leg' + q], rest * lg * v * (1 - k)); add(B['knee' + q], rest * lg * v * k); }
  add(B.body, rest * (1 - lg));
  return top4(w);
}
const solid = (b) => () => [[b, 0, 0, 0], [1, 0, 0, 0]];
/** 外套下襬只微微跟著大腿，不會被腿切成兩半 */
const coatWeigh = (x, y, z) => { if (y > 0.93) return weigh(x, y, z); const k = 0.55 * sstep(0.93, 0.6, y), l = sstep(-0.07, 0.07, x); return top4(new Map([[B.body, 1 - k], [B.legL, k * l], [B.legR, k * (1 - l)]])); };

// ---------- 遮蔽與凹縫 ----------
const armF = (f) => (x, y, z) => f(...toArm(Math.abs(x), y, z));
const PARTS = [ // [距離場, 包圍盒 |x| 上限, y0, z0, y1, z1]
  [W.headWorld, 0.095, 1.4, -0.12, 1.76, 0.14], [W.tunic, 0.42, 0.94, -0.14, 1.48, 0.14], [S.coat, 0.32, 0.43, -0.29, 1.45, 0.25], [S.tabard, 0.085, 0.52, 0, 1.0, 0.26], [S.plate, 0.14, 1.0, 0, 1.37, 0.16],
  [armF((x, y, z) => S.pauldron(x, y, z)), 0.36, 1.2, -0.12, 1.53, 0.11], [S.belt, 0.2, 0.95, -0.15, 1.02, 0.15], [S.belt2, 0.24, 0.84, -0.17, 0.97, 0.17], [S.buckle, 0.13, 0.95, 0, 1.02, 0.15],
  [S.pouch, 0.28, 0.77, -0.2, 0.9, 0.12], [S.scarf, 0.14, 0.92, -0.25, 1.54, 0.13], [armF(W.bracer), 0.5, 0.92, -0.08, 1.15, 0.08], [armF(W.bracerStraps), 0.5, 0.92, -0.08, 1.15, 0.08],
  [armF(W.handSdf), 0.56, 0.74, -0.09, 0.99, 0.08], [W.pants, 0.2, 0.29, -0.13, 1, 0.12], [W.boot, 0.16, 0, -0.1, 0.45, 0.2], [W.sole, 0.16, -0.01, -0.1, 0.04, 0.2], [W.bootStraps, 0.17, 0.1, -0.1, 0.38, 0.1],
];
const total = (x, y, z) => {
  let d = 1;
  for (const [f, X, y0, z0, y1, z1] of PARTS) { const o = Math.max(Math.abs(x) - X, y0 - y, y - y1, z0 - z, z - z1); d = Math.min(d, o > 0.01 ? o : f(x, y, z)); }
  return d;
};
/** 寫 COLOR_0 並減面。inkR：凹縫取樣距離；mask(p) 回傳 [b, a] */
function paint(m, { f = total, inkR = 0.006, mask, map = (p) => p, dec = {} } = {}) {
  m.col = [];
  for (let i = 0; i < m.pos.length; i += 3) {
    const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], n = [m.nor[i], m.nor[i + 1], m.nor[i + 2]];
    const at = (s) => clamp(f(p[0] + n[0] * s, p[1] + n[1] * s, p[2] + n[2] * s) / s);
    m.col.push(at(inkR), clamp(0.3 * at(0.015) + 0.35 * at(0.035) + 0.35 * at(0.07)), ...(mask ? mask(p) : [0, 0]));
  }
  return Object.assign(m, decimate(m, { err: 0.0003 * Q, ang: 0.32, maxLen: 0.016 * Q, colTol: 0.16, ...dec }));
}
const meshes = [];
function put(name, m, w = weigh) {
  m.name = name; m.joints = []; m.weights = [];
  for (let i = 0; i < m.pos.length; i += 3) { const [j, k] = w(m.pos[i], m.pos[i + 1], m.pos[i + 2]); m.joints.push(...j); m.weights.push(...k); }
  meshes.push(m);
}
const sculpt = (f, bb, h, o) => paint(polygonize(f, bb, h * Q, { ne: h * Q * 0.4 }), o);
const edgeMask = (e, w) => clamp(0.5 + (e + w) / 0.012); // 距邊緣 w 以內 = 滾邊
/** 手臂座標的網格 → 左臂世界座標 */
function armToWorld(m) {
  for (let i = 0; i < m.pos.length; i += 3) {
    const p = fromArm(m.pos[i], m.pos[i + 1], m.pos[i + 2]), a = m.nor[i], b = m.nor[i + 1];
    m.pos[i] = p[0]; m.pos[i + 1] = p[1]; m.pos[i + 2] = p[2]; m.nor[i] = CA * a - SA * b; m.nor[i + 1] = SA * a + CA * b;
  }
  return m;
}

// ---------- 頭髮：貼著頭骨長的髮束，每束有細溝 ----------
const smoothSkull = (x, y, z) => { let d = W.skull(x, y, z); d = smin(d, ell(Math.abs(x), y, z, 0, -0.026, 0.02, 0.0575, 0.07, 0.05), 0.03); return smin(d, cap(x, y, z, 0, -0.045, -0.026, 0, -0.2, -0.032, 0.047, 0.05), 0.03); };
const add3 = (a, b, s = 1) => a.map((v, i) => v + b[i] * s), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (a) => { const l = hypA(a) || 1; return a.map((v) => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function lock(m, pts, w, th, tw = 0) {
  const N = 18, M = 14, C = [0, 0.02, -0.01], cr = (k, t) => { const g = (i) => pts[clamp(i, 0, pts.length - 1)], i = Math.min(pts.length - 2, Math.floor(t)), u = t - i, [a, b, c, d] = [g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k]]; return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3); };
  const P = Array.from({ length: N + 1 }, (_, i) => [0, 1, 2].map((k) => cr(k, (i / N) * (pts.length - 1)))), base = m.pos.length / 3;
  for (let i = 0; i <= N; i++) {
    const s = i / N, T = nrm(add3(P[Math.min(N, i + 1)], P[Math.max(0, i - 1)], -1));
    let O = add3(P[i], C, -1); O = nrm(add3(O, T, -dot(O, T)));
    let X = cross(O, T); const c = Math.cos(tw * s), q = Math.sin(tw * s); [X, O] = [add3(X.map((v) => v * c), O, q), add3(O.map((v) => v * c), X, -q)];
    const k = Math.max(0.015, s < 0.3 ? 0.55 + 1.5 * s : (1 - ((s - 0.3) / 0.7) ** 1.7));
    for (let j = 0; j < M; j++) {
      const a = (j / M) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), g = j % 2 ? 0.84 : 1.04; // 溝
      const d = add3(X.map((v) => v * ca * w * k * g), O, sa * th * k * g);
      m.pos.push(...add3(add3(P[i], d), HEAD)); m.nor.push(...nrm(add3(X.map((v) => (v * ca) / w), O, sa / th)));
      m.col.push(j % 2 ? 0.15 : 1, clamp(0.55 + 0.45 * sa) * (0.75 + 0.25 * clamp(P[i][1] / 0.05 + 1)), s, 0);
      if (i < N) { const o = base + i * M, j2 = (j + 1) % M; m.idx.push(o + j, o + j2, o + M + j2, o + j, o + M + j2, o + M + j); }
    }
  }
}
function buildHair() {
  const m = { pos: [], nor: [], idx: [], col: [] }, R = rng(11), rr = (a, b) => lerp(a, b, R());
  const on = (az, el, off) => { const d = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]; return project(smoothSkull, add3([0, 0.025, -0.012], d, 0.1), off, 8); };
  const D = Math.PI / 180;
  // 一束：從髮旋附近往外流，沿頭骨到 el1，再離開頭皮到尾端
  const flow = (az, el0, el1, tip, w, th, lift = 0.012, bend = 0) => {
    const pts = [0, 0.33, 0.66, 1].map((t) => on((az + bend * t * t) * D, lerp(el0, el1, t) * D, lift * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.1)))));
    lock(m, [...pts, tip(pts[3])], w, th, rr(-0.5, 0.5));
  };
  const out = (az, r, dy, twist = 0) => (p) => [p[0] + Math.sin((az + twist) * D) * r, p[1] + dy, p[2] + Math.cos((az + twist) * D) * r];
  // 底層（蓋住頭皮）
  for (let i = 0; i < 30; i++) { const az = 62 + (i / 29) * 236; flow(az, 78, az > 105 && az < 255 ? -34 : -4, out(az, 0.004, -0.03), 0.016, 0.006, 0.005); }
  for (let i = 0; i < 13; i++) { const az = -66 + i * 11; flow(az, 80, 44, out(az, 0.004, -0.008), 0.015, 0.006, 0.006); }
  // 後腦、側邊三層：尾端外翹、長短不一
  for (const [n, e0, e1, r, dy, w, l] of [[17, 60, -30, 0.012, -0.05, 0.017, 0.013], [16, 74, -6, 0.017, -0.06, 0.018, 0.02], [14, 84, 20, 0.022, -0.056, 0.019, 0.026]])
    for (let i = 0; i < n; i++) { const az = 84 + ((i + rr(-0.25, 0.25)) / (n - 1)) * 192; flow(az, e0, e1 + rr(-6, 6), out(az, r * rr(0.7, 1.3), dy * rr(0.7, 1.25), rr(-25, 25)), w * rr(0.8, 1.15), 0.0075, l, rr(-10, 10)); }
  // 鬢角
  for (const s of [-1, 1]) for (const [az, e1, dy, w] of [[60, 14, -0.07, 0.012], [72, 6, -0.078, 0.013], [88, 0, -0.06, 0.015]]) flow(s * az, 76, e1, out(s * az, 0.004, dy, s * -14), w, 0.0065, 0.018);
  // 瀏海：從左側分線往右撥
  for (const [az, e1, dx, dy, dz, w] of [
    [-54, 32, -0.008, -0.075, 0.0, 0.016], [-41, 36, -0.012, -0.072, 0.006, 0.0165], [-27, 38, -0.014, -0.066, 0.02, 0.0165], [-13, 40, -0.016, -0.078, 0.03, 0.016], [0, 42, -0.014, -0.066, 0.033, 0.0155],
    [10, 42, 0.002, -0.084, 0.033, 0.0125], [21, 40, 0.012, -0.07, 0.026, 0.016], [34, 37, 0.015, -0.074, 0.009, 0.0165], [48, 33, 0.011, -0.078, 0.002, 0.016],
    [-5, 38, 0.004, -0.074, 0.035, 0.0135], [-19, 39, 0.004, -0.07, 0.028, 0.012], [-33, 38, -0.024, -0.05, 0.016, 0.0095], [-6, 43, 0.006, -0.056, 0.035, 0.009], [28, 39, 0.022, -0.048, 0.015, 0.0095],
  ]) flow(az, 88, e1, (p) => [p[0] + dx, p[1] + dy, p[2] + dz], w, 0.0075, 0.025);
  // 頭頂翹起的短束
  for (let i = 0; i < 12; i++) { const az = i * 30 + rr(-8, 8); flow(az, 88, rr(42, 54), out(az, rr(0.012, 0.018), rr(-0.03, -0.016)), 0.0165, 0.0075, 0.029); }
  return m;
}

// ---------- 各組零件 ----------
const PIECES = {
  skin() {
    let m = polygonize(W.headWorld, [-0.092, 1.44, -0.115, 0.092, 1.752, 0.13], 0.0013 * Q, { ne: 0.0015 });
    put('skin', paint(m, { inkR: 0.003, dec: { err: 0.00008, ang: 0.2, maxLen: 0.007 } }));
  },
  hands() {
    const m = polygonize(W.handSdf, [-0.075, -0.72, -0.06, 0.04, -0.485, 0.075], 0.0016 * Q, { ne: 0.0007 });
    const l = armToWorld(paint(m, { f: W.handSdf, inkR: 0.004, mask: (p) => [W.nailMask(...p), 0], dec: { err: 0.00015, ang: 0.28, maxLen: 0.008 } }));
    const w = (x, y, z) => { const p = toArm(Math.abs(x), y, z), s = x > 0 ? 'L' : 'R', f = W.fingerness(...p) * sstep(-T_WRIST - 0.078, -T_WRIST - 0.094, p[1]), g = sstep(-T_WRIST - 0.118, -T_WRIST - 0.134, p[1]); return top4(new Map([[B['hand' + s], 1 - f], [B['grip' + s], f * (1 - g)], [B['grip2' + s], f * g]])); };
    put('hands', join(l, mirror(l)), w);
  },
  shirt() { put('shirt', sculpt(W.tunic, [-0.42, 0.95, -0.14, 0.42, 1.48, 0.14], 0.0028, { inkR: 0.007 })); },
  coat() { put('coat', sculpt(S.coat, [-0.33, 0.43, -0.29, 0.33, 1.45, 0.25], 0.0021, { inkR: 0.008, mask: (p) => { const e = S.coatEdge(...p); return [edgeMask(e, 0.013), S.coatField(...p) < 0 ? 1 : 0]; } }), coatWeigh); },
  tabard() { put('tabard', sculpt(S.tabard, [-0.085, 0.52, 0.05, 0.085, 1.0, 0.26], 0.0022, { inkR: 0.006, mask: (p) => [edgeMask(S.tabardEdge(p[0], p[1]), 0.012), 0] }), coatWeigh); },
  plate() { put('plate', sculpt(S.plate, [-0.135, 1.0, 0, 0.135, 1.36, 0.16], 0.0014, { inkR: 0.0035, mask: (p) => [Math.max(edgeMask(S.plateEdge(p[0], p[1]), 0.011), clamp(0.5 + (0.0026 - S.plateOrn(p[0], p[1])) / 0.003)), 0], dec: { err: 0.00014, ang: 0.26, maxLen: 0.009 } }), solid(B.body)); },
  pauldron() {
    const make = (n) => armToWorld(paint(polygonize((x, y, z) => S.pauldron(x, y, z, n), [-0.05, -0.14, -0.11, 0.115, 0.1, 0.11], 0.0016 * Q, { ne: 0.0006 }), { f: (x, y, z) => S.pauldron(x, y, z, n), inkR: 0.004, mask: (p) => { const r = S.pauldronAt(...p, n); return [Math.max(clamp(0.5 + (0.0072 - r.e) / 0.004), clamp(0.5 + (0.0022 - r.orn) / 0.0025)), 0]; }, dec: { err: 0.00016, ang: 0.26, maxLen: 0.01 } }));
    put('pauldronL', make(3), solid(B.armL)); put('pauldronR', mirror(make(2)), solid(B.armR));
  },
  gear() {
    put('leather', join(sculpt(S.belt, [-0.2, 0.95, -0.16, 0.2, 1.02, 0.16], 0.0022, { inkR: 0.005 }), sculpt(S.belt2, [-0.25, 0.83, -0.18, 0.25, 0.98, 0.18], 0.0022, { inkR: 0.005 }), sculpt(S.pouch, [-0.28, 0.77, -0.19, -0.08, 0.9, 0.13], 0.0018, { inkR: 0.005 })), solid(B.body));
    put('brass', sculpt(S.buckle, [-0.12, 0.95, 0.04, 0.12, 1.02, 0.15], 0.0014, { inkR: 0.004 }), solid(B.body));
  },
  scarf() { put('scarf', sculpt(S.scarf, [-0.14, 0.93, -0.26, 0.14, 1.54, 0.14], 0.0026, { inkR: 0.008 }), solid(B.body)); },
  bracer() {
    const bb = [-0.075, -0.515, -0.08, 0.075, -0.3, 0.08];
    const g = armToWorld(paint(polygonize(W.bracer, bb, 0.0019 * Q, { ne: 0.0008 }), { f: W.bracer, inkR: 0.005, mask: (p) => [edgeMask(W.bracerEdge(...p), 0.009), 0] }));
    const s = armToWorld(paint(polygonize(W.bracerStraps, bb, 0.0019 * Q, { ne: 0.0008 }), { f: (...p) => Math.min(W.bracer(...p), W.bracerStraps(...p)), inkR: 0.005, mask: () => [0, 1] }));
    const l = join(g, s); put('bracer', join(l, mirror(l)));
  },
  legs() {
    put('pants', sculpt(W.pants, [-0.2, 0.3, -0.13, 0.2, 0.99, 0.12], 0.0034, { inkR: 0.008 }));
    const half = (f, bb, h, k) => { const l = sculpt(f, bb, h, { inkR: 0.006, mask: () => [0, k] }); return join(l, mirror(l)); };
    put('boots', join(half(W.boot, [0.01, 0, -0.1, 0.16, 0.45, 0.2], 0.0026, 0), half(W.bootStraps, [0.01, 0.1, -0.1, 0.17, 0.38, 0.1], 0.0022, 1), half(W.sole, [0.01, -0.004, -0.1, 0.16, 0.03, 0.2], 0.0026, 1)));
  },
  sword() {
    // 劍座標 → 右手：握把穿過拳心，劍身朝手臂的前方（+z）
    const mk = (k, bb, h, mask) => {
      const f = (x, y, z) => S.swordParts(x, y, z)[k], m = paint(polygonize(f, bb, h * Q, { ne: 0.0004 }), { f: S.sword, inkR: 0.0035, mask, dec: { err: 0.0001, ang: 0.2, maxLen: 0.05 } });
      for (let i = 0; i < m.pos.length; i += 3) { m.pos[i] += -0.031; m.pos[i + 1] += -0.609; m.pos[i + 2] += 0.002; }
      return mirror(armToWorld(m));
    };
    put('blade', mk('blade', [-0.01, -0.032, 0.08, 0.01, 0.032, 0.935], 0.0014), solid(B.handR));
    put('swordBrass', mk('guard', [-0.03, -0.115, -0.115, 0.03, 0.115, 0.13], 0.0014), solid(B.handR));
    put('swordGrip', mk('grip', [-0.02, -0.02, -0.08, 0.02, 0.02, 0.08], 0.0011), solid(B.handR));
  },
  hair() { put('hair', buildHair(), solid(B.head)); },
  eyes() {
    const mk = (s) => {
      const m = { pos: [], nor: [], idx: [], uv: [] }, N = 40, M = 26;
      for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) {
        const a = (j / M) * 1.7, b = (i / N) * Math.PI * 2, n = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)];
        const g = 1 / (1 - W.EYE_GROW);
        m.pos.push(s * EYE.x + n[0] * EYE.r * g, HEAD[1] + EYE.y + n[1] * EYE.r * g, HEAD[2] + EYE.z + n[2] * EYE.r); m.nor.push(...n); m.uv.push(n[0] * s, n[1]);
        if (j < M) { const k = (i + 1) % N, p = j * N; m.idx.push(p + i, p + N + i, p + N + k, p + i, p + N + k, p + k); }
      }
      return m;
    };
    put('eyes', join(mk(1), mk(-1)), solid(B.head));
  },
};

if (!isMainThread) {
  PIECES[workerData.name]();
  fs.writeFileSync(path.join(CACHE, workerData.name + '.bin'), v8.serialize(meshes));
} else {
  fs.mkdirSync(CACHE, { recursive: true });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const only = arg('only', '').split(',').filter(Boolean), file = (n) => path.join(CACHE, n + '.bin');
  const todo = Object.keys(PIECES).filter((n) => !only.length || only.includes(n) || !fs.existsSync(file(n)));
  const limit = Math.max(2, Math.min(6, os.cpus().length - 2)); // 留一點 CPU 給其他程式
  const run = (name) => new Promise((ok, no) => { const t = Date.now(); new Worker(fileURLToPath(import.meta.url), { workerData: { name, Q } }).on('error', no).on('exit', (c) => (c ? no(new Error(name)) : ok(console.log(name, ((Date.now() - t) / 1000).toFixed(1) + 's')))); });
  await Promise.all(Array.from({ length: limit }, async () => { while (todo.length) await run(todo.shift()); }));
  const all = Object.keys(PIECES).flatMap((n) => v8.deserialize(fs.readFileSync(file(n))));
  const glb = writeGlb(bones, all);
  fs.writeFileSync(OUT, glb);
  console.table(Object.fromEntries(all.map((m) => [m.name, { 三角形: m.idx.length / 3 }])));
  console.log(OUT, (glb.length / 1e6).toFixed(1) + ' MB', '三角形', all.reduce((a, m) => a + m.idx.length / 3, 0));
}
