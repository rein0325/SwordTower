// 主角劍士的衣甲距離場（公尺，臉朝 +z，+x 是角色左側，手臂張開 30 度站姿）。身體、頭、手在 body-shape.mjs。
import { hyp, clamp, sstep, lerp, smin, smax, gauss, ell, cap, poly, box, rings, noise } from './sdf.mjs';
import * as B from './body-shape.mjs';

const ang = (x, z) => Math.atan2(x, z);
/** 2D 折線距離（浮雕花紋用） */
const line2 = (x, y, P) => { let d = 1e9; for (let i = 0; i < P.length - 1; i++) d = Math.min(d, cap(x, y, 0, P[i][0], P[i][1], 0, P[i + 1][0], P[i + 1][1], 0, 0, 0)); return d; };
/** 捲草紋：從 (0,0) 往上長、尾端捲起來 */
const scroll = (s, turn = 1.6) => Array.from({ length: 22 }, (_, i) => { const t = i / 21, a = -Math.PI / 2 + t * turn * Math.PI * 2, r = s * (1 - 0.82 * t); return [s + Math.cos(a + Math.PI / 2 * 0) * r - Math.cos(-Math.PI / 2) * s, s + Math.sin(a) * r]; });

// ---------- 長外套（無袖，前面敞開，後面開衩） ----------
export const HEM = 0.45;
const skirtR = rings([[0.36, 0.29, 0.222, -0.012, 0.25], [0.5, 0.262, 0.194, -0.01, 0.222], [0.66, 0.23, 0.164, -0.008, 0.186], [0.8, 0.204, 0.143, -0.006, 0.156], [0.92, 0.176, 0.12, -0.005, 0.128], [1.0, 0.154, 0.108, -0.004, 0.107], [1.08, 0.147, 0.108, -0.003, 0.102]], { open: true });
export function coatField(x, y, z) {
  const s = skirtR(x, y, z), t = Math.min(B.torso(x, y, z) - 0.0215, B.bodyBase(x, y, z) - 0.0185), k = sstep(1.0, 1.07, y);
  const a = ang(x, z), q = sstep(0.98, 0.6, y);
  // 直向褶子：越往下越深；腰帶上下有擠壓紋
  const f = Math.sin(a * 9 + 1.4 * noise(a * 1.5, y * 2, 4)) * 0.65 + Math.sin(a * 5 + 1.1 + noise(a, y * 2.4, 9)) * 0.55 + 0.45 * noise(x * 8, y * 4, z * 8);
  const pinch = 0.0035 * gauss(y - 0.93, 0.045) * Math.sin(a * 24 + 3 * noise(x * 9, y * 9, z * 9));
  return lerp(s, t, k) - 0.0125 * q * f - pinch - 0.0022 * noise(x * 15, y * 11, z * 15);
}
export function coatEdge(x, y, z) {
  const ax = Math.abs(x);
  let e = Math.max(HEM + 0.008 * Math.sin(ang(x, z) * 3) - y, y - 1.44, 0.034 - B.armOf(x, y, z));
  if (z > 0) e = Math.max(e, (y > 0.985 ? 0.05 + (y - 0.985) * 0.12 : 0.05 + (0.985 - y) * 0.2) - ax);
  else if (y < 0.86) e = Math.max(e, 0.002 + (0.86 - y) * 0.1 - ax);
  return e;
}
export function coat(x, y, z) {
  const f = coatField(x, y, z), e = coatEdge(x, y, z);
  return smax(Math.abs(f) - 0.0046 - 0.002 * gauss(e + 0.007, 0.0035), e, 0.003);
}

// ---------- 前襟：腰帶下垂的長布 ----------
export const tabardEdge = (x, y) => Math.max(Math.abs(x) - 0.052 - 0.05 * (0.96 - y), y - 0.985, 0.535 + 0.35 * Math.abs(x) - y);
export function tabard(x, y, z) {
  if (z < 0) return 0.05 - z * 0.5;
  const e = tabardEdge(x, y), q = sstep(0.95, 0.6, y);
  const f = skirtR(x, y, z) + 0.004 - 0.014 * q + 0.004 * q * Math.sin(x * 75 + 1.5 * Math.sin(y * 9));
  return smax(Math.abs(f) - 0.0032 - 0.0022 * gauss(e + 0.006, 0.0032), e, 0.003);
}

// ---------- 胸甲：中線稜、斜向肋、捲草浮雕、捲邊 ----------
const SCR = scroll(0.017), SC2 = scroll(0.012);
export const plateEdge = (x, y) => { const ax = Math.abs(x); return Math.max(y - 1.352 + 0.35 * Math.max(0, 0.05 - ax), 1.045 - y - 0.25 * ax, ax - 0.128); };
export function plateOrn(x, y) { // 到花紋中線的距離
  const ax = Math.abs(x);
  return Math.min(line2(ax - 0.014, y - 1.235, SCR), line2(ax - 0.012, -(y - 1.2), SC2), line2(ax, y, [[0.006, 1.13], [0.05, 1.178], [0.1, 1.19]]), line2(ax, y, [[0.006, 1.1], [0.05, 1.142], [0.1, 1.152]]));
}
export function plate(x, y, z) {
  if (z < -0.02) return 0.02 - z * 0.5;
  const e = plateEdge(x, y), ax = Math.abs(x);
  let d = B.torso(x, y, z) - 0.0165 - 0.004 * gauss(ax - 0.062, 0.045) * gauss(y - 1.27, 0.05);
  d -= 0.003 * Math.exp(-ax / 0.006) + 0.0024 * gauss(e + 0.006, 0.004) + 0.0021 * (1 - sstep(0.0012, 0.0034, plateOrn(x, y)));
  return smax(smax(d, e, 0.003), 0.004 - z, 0.003);
}

// ---------- 肩甲（手臂座標，外側 +x）：三片疊甲 ----------
const LAME = [[-0.12, 0.034, 0.0135], [0.012, 0.079, 0.0065], [0.056, 0.124, 0]];
const PSC = scroll(0.0125);
function lame(px, py, pz, i) {
  const [a, b, off] = LAME[i], t = -py;
  const low = b - 0.014 * (pz / 0.08) ** 2; // 下緣中間較長
  const e = Math.max(t - low, a - t, -px - 0.012 - (i ? 0 : 0.03), i ? -1 : t - low);
  let f = ell(px, py, pz, 0.0, -0.042, 0, 0.075, 0.112, 0.083) - off - 0.05 * Math.max(0, t - a) * (i ? 1 : 0.1);
  let orn = 1;
  if (!i) { // 肩頂：放射狀肋
    const r = Math.atan2(pz, px + 0.03) * 5.2, rib = Math.cos(r * 2) * 0.5 + 0.5;
    orn = (1 - rib) * 0.012; f -= 0.0022 * rib ** 6;
  } else { const q = line2(Math.abs(pz) - 0.007, (t - a - 0.024) * 1, PSC); orn = q; f -= 0.0017 * (1 - sstep(0.001, 0.0028, q)); }
  const roll = Math.abs(t - low + 0.005);
  f -= 0.003 * gauss(roll, 0.0036);
  return { d: smax(smax(f, -(f + 0.0055), 0.001), e, 0.0025), e: roll, orn };
}
export const pauldronAt = (px, py, pz, n = 3) => { let r = null; for (let i = 0; i < n; i++) { const l = lame(px, py, pz, i); if (!r || l.d < r.d) r = l; } return r; };
export const pauldron = (px, py, pz, n) => pauldronAt(px, py, pz, n).d;

// ---------- 腰帶、扣環、斜皮帶、腰包 ----------
export function belt(x, y, z) {
  const b = coatField(x, y, z), e = Math.abs(y - 0.985) - 0.023;
  return smax(smax(b - 0.0085 - 0.0014 * gauss(e + 0.004, 0.002), -(b + 0.004), 0.001), e, 0.003);
}
const frame = (x, y, w, h, t) => Math.abs(box(x, y, 0, w, h, 1, 0.009)) - t;
export function buckle(x, y, z) {
  const b = coatField(x, y, z), v = y - 0.985;
  if (z < 0) return 0.05;
  let q = Math.min(frame(x, v, 0.031, 0.027, 0.0048), Math.max(Math.abs(v) - 0.0035, Math.abs(x) - 0.03));
  let d = smax(b - 0.0145 + 0.25 * Math.max(0, Math.abs(q) - 0.004), q, 0.003);
  for (const s of [-1, 1]) for (const u of [0.052, 0.07, 0.088, 0.106]) d = Math.min(d, hyp(x - s * u, v) > 0.012 ? 1 : smax(b - 0.0115, hyp(x - s * u, v) - 0.0042, 0.002)); // 鉚釘
  return d;
}
const tilt = (x, y, z) => (y - 0.905 - 0.2 * x - 0.03 * z) / 1.02;
export function belt2(x, y, z) {
  const b = coatField(x, y, z), e = Math.abs(tilt(x, y, z)) - 0.0125;
  return smax(smax(b - 0.0095 - 0.001 * gauss(e + 0.0035, 0.002), -(b + 0.002), 0.001), e, 0.0025);
}
const P1 = { a: -1.25, y: 0.842 }, P2 = { a: -2.0, y: 0.826 };
export function pouch(x, y, z) {
  let d = 1;
  for (const [p, w, h] of [[P1, 0.036, 0.045], [P2, 0.03, 0.038]]) {
    const s = Math.sin(p.a), c = Math.cos(p.a), R = 1 / Math.sqrt((s / 0.212) ** 2 + (c / 0.15) ** 2);
    const u = (x - s * R) * c - (z - c * R) * s, n = (x - s * R) * s + (z - c * R) * c, v = y - p.y;
    let q = box(u, v, n - 0.014, w + 0.004 * gauss(v + 0.015, 0.02), h, 0.021, 0.012);
    const flap = smax(box(u, v - h * 0.45, n - 0.016, w + 0.0035, h * 0.62, 0.0235, 0.012), -(v + 0.004 + 0.012 * (u / w) ** 2 * -1 + 0.006), 0.002);
    q = Math.min(q, flap);
    q = Math.min(q, box(u, v + 0.002, n - 0.04, 0.007, 0.018, 0.003, 0.002));
    d = Math.min(d, q);
  }
  return d;
}

// ---------- 圍巾：繞頸兩圈＋背後兩條尾巴 ----------
const scarfR = rings([[1.372, 0.088, 0.078, 0.0, 0.082], [1.4, 0.116, 0.104, 0.002, 0.106], [1.432, 0.12, 0.108, 0, 0.11], [1.465, 0.1, 0.092, -0.004, 0.096], [1.495, 0.074, 0.071, -0.006, 0.078]], { capK: 0.02 });
export function scarf(x, y, z) {
  const a = ang(x, z), v = y - 0.03 + 0.03 * sstep(-0.02, 0.1, z) - 0.09 * x * 0.5;
  let d = scarfR(x, v, z);
  if (d < 0.05) {
    const p = v * 175 + 1.6 * Math.sin(a + 0.6) + 1.5 * noise(x * 9, y * 9, z * 9), q = 1 - Math.abs(Math.sin(p * 0.5));
    d += 0.0085 * q ** 3 - 0.003 + 0.0025 * noise(x * 28, y * 28, z * 28);
  }
  for (const [cx, w, len, ph] of [[0.028, 0.034, 0.36, 0], [-0.03, 0.03, 0.47, 2]]) {
    const t = clamp((1.43 - y) / len), sx = x - cx * (1 + t * 0.9) - 0.012 * Math.sin(t * 5 + ph);
    const zc = -0.112 - 0.05 * sstep(0, 0.25, t) - 0.055 * t + 0.0075 * Math.sin(sx * 190 + ph + t * 4) * sstep(0, 0.3, t) + 0.012 * Math.sin(t * 7 + ph);
    const e = Math.max(Math.abs(sx) - w * (0.75 + 0.4 * t), 1.43 - len + 0.012 * Math.sin(sx * 90) - y, y - 1.445);
    d = smin(d, smax((Math.abs(z - zc) - 0.0038) * 0.8, e, 0.003), 0.008);
  }
  return d;
}

// ---------- 劍（劍座標：劍身沿 +z，握把中心在原點） ----------
export function sword(x, y, z) {
  const parts = swordParts(x, y, z);
  return Math.min(parts.blade, parts.guard, parts.grip);
}
export function swordParts(x, y, z) {
  const ax = Math.abs(x), ay = Math.abs(y); // 刃在 ±y、劍面在 ±x
  const L = 0.93, w = 0.0265 * (1 - 0.16 * clamp((z - 0.1) / 0.75)) * Math.min(1, Math.max(0, (L - z) / 0.1)) ** 0.75;
  let blade = smax(ay * 0.24 + ax - 0.0064 * Math.min(1, w / 0.02), ay - w, 0.0006) * 0.95;
  blade = smax(blade, -(hyp(ax - 0.0098, ay * 0.9) - 0.0062 - 0 * z) - (z > 0.66 ? (z - 0.66) * 0.2 : 0), 0.0008); // 血槽
  blade = Math.max(blade, 0.085 - z, z - L);
  // 護手：兩翼往劍尖彎、中間有寶石座
  const arch = 0.088 + 2.6 * y * y;
  let guard = smax(hyp(ax * 1.15, z - arch) - lerp(0.0125, 0.0082, clamp(ay / 0.09)), ay - 0.098, 0.004);
  guard = smin(guard, hyp(ax, ay - 0.098, z - 0.113) - 0.0125, 0.006);
  guard = smin(guard, ell(x, y, z, 0, 0, 0.094, 0.0165, 0.026, 0.026), 0.008);
  guard -= 0.0016 * (1 - sstep(0.001, 0.0026, Math.abs(z - arch + 0.002))) * sstep(0.028, 0.034, ay);
  guard = smin(guard, ell(x, y, z, 0, 0, -0.094, 0.0145, 0.0185, 0.0175), 0.003); // 柄頭
  guard = smin(guard, smax(hyp(x, y) - 0.0165, Math.abs(z + 0.074) - 0.004, 0.002), 0.002);
  const tw = Math.sin((z * 420) + Math.atan2(y, x)); // 纏柄
  const grip = smax(hyp(x * 1.12, y * 0.95) - 0.0128 - 0.0012 * tw, Math.abs(z) - 0.075, 0.002);
  return { blade, guard, grip };
}
