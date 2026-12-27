// 人形共用的距離場：頭、手、身體、上衣、護腕、褲子、靴子（沿用自 Yggdrasil）（公尺，臉朝 +z，+x 是角色左側，手臂張開 30 度的 A 字站姿）
import { hyp, hypA, clamp, sstep, lerp, smin, smax, gauss, ell, cap, poly, box, rings, noise } from './sdf.mjs';

// ---------- 骨架位置 ----------
export const HEAD = [0, 1.63, 0.012]; // 頭部座標原點（兩眼中間的高度、耳朵的深度）
export const NECK = [0, 1.535, -0.004];
export const SH = [0.163, 1.395, -0.008]; // 左肩
export const ARM_A = Math.PI / 6;
export const T_ELBOW = 0.275, T_WRIST = 0.52;
export const HIP = [0.085, 0.87, 0], KNEE_Y = 0.475;
const CA = Math.cos(ARM_A), SA = Math.sin(ARM_A);
/** 世界座標 → 左手臂座標（原點肩膀、手臂朝 -y） */
export const toArm = (x, y, z) => { const a = x - SH[0], b = y - SH[1]; return [CA * a + SA * b, -SA * a + CA * b, z - SH[2]]; };
export const fromArm = (x, y, z) => [CA * x - SA * y + SH[0], SA * x + CA * y + SH[1], z + SH[2]];

// ---------- 眼睛 ----------
export const EYE = { x: 0.0312, y: 0, z: 0.0604, r: 0.0166, w: 0.0149 };
export const lidUp = (u) => 0.0004 + 0.0015 * u + 0.0053 * Math.max(0, 1 - Math.abs(u + 0.1 * (1 - u * u)) ** 2.5) - 0.0004;
export const lidLo = (u) => 0.0004 + 0.0015 * u - 0.0040 * Math.max(0, 1 - Math.abs(u - 0.16 * (1 - u * u)) ** 2.2) - 0.0004;
function almond(ax, y) {
  const u0 = (ax - EYE.x) / EYE.w, u = clamp(u0, -1, 1), ex = (Math.abs(u0) - 1) * EYE.w;
  const dy = Math.max(y - lidUp(u), lidLo(u) - y);
  return dy > 0 || ex > 0 ? hyp(Math.max(0, dy), Math.max(0, ex)) : dy * 0.85;
}

// ---------- 頭（頭部座標） ----------
export const mouthY = (ax) => -0.0668 + 0.0011 * gauss(ax - 0.0085, 0.006) - 0.0006 * gauss(ax, 0.004) + 0.0011 * sstep(0.013, 0.024, ax);
export function skull(x, y, z) {
  const ax = Math.abs(x);
  let d = ell(ax, y, z, 0, 0.031, -0.012, 0.0715, 0.0835, 0.0925);
  d = smin(d, ell(ax, y, z, 0, 0.03, 0.026, 0.0615, 0.058, 0.0605), 0.03); // 額頭
  return d;
}
function ear(ax, y, z) {
  // 耳朵平面：u 往後、v 往上、n 往外
  const px = ax - 0.0695, py = y + 0.012, pz = z + 0.006;
  if (px * px + py * py + pz * pz > 0.0064) return Math.sqrt(px * px + py * py + pz * pz) - 0.04;
  const c = 0.88, s = 0.475; // 往外張開
  const u = -pz * c + px * s, n = px * c + pz * s;
  const v = py * 0.985 - u * 0.17, w = u * 0.985 + py * 0.17;
  let d = ell(w, v, n, 0.002, 0.002, 0.001, 0.0145, 0.0255, 0.0032);
  d = smin(d, poly(w, v, n, [[-0.0085, 0.004, 0.0015, 0.0022], [-0.0125, 0.014, 0.003, 0.0026], [-0.005, 0.0262, 0.0045, 0.0028], [0.0065, 0.0265, 0.0055, 0.0028], [0.0145, 0.0165, 0.0062, 0.0027], [0.0155, 0.003, 0.0055, 0.0025], [0.0105, -0.011, 0.004, 0.0025], [0.002, -0.021, 0.002, 0.003]], 0.002), 0.0035);
  d = smin(d, poly(w, v, n, [[0.002, 0.018, 0.0035, 0.0018], [0.0075, 0.009, 0.0045, 0.0024], [0.0065, -0.005, 0.004, 0.0024], [0.001, -0.013, 0.003, 0.0026]], 0.002), 0.003);
  d = smin(d, ell(w, v, n, -0.001, -0.0225, 0.0018, 0.0072, 0.0085, 0.0036), 0.005); // 耳垂
  d = smin(d, ell(w, v, n, -0.0095, -0.005, 0.003, 0.004, 0.0055, 0.003), 0.004); // 耳屏
  d = smax(d, -ell(w, v, n, -0.0025, -0.003, 0.0052, 0.0062, 0.0085, 0.0052), 0.003); // 耳甲
  return d;
}
/** 眼睛以下稍微縮短（shader 裡的 faceY 要一致） */
export const faceY = (y) => (y < -0.012 ? -0.012 + (y + 0.012) * 1.08 : y);
/** 眼睛放大：以眼睛為中心把座標往內拉（檢視頁的材質要用同一組數字） */
export const EYE_GROW = 0.15, EYE_FALL = 0.027;
export function headSdf(x, y, z) {
  if (z > 0.02) { const s = x < 0 ? -1 : 1, u = x * s - EYE.x, k = EYE_GROW * Math.exp(-(u * u + y * y) / (EYE_FALL * EYE_FALL)); x = s * (EYE.x + u * (1 - k)); y *= 1 - k; }
  y = faceY(y);
  const ax = Math.abs(x);
  let d = skull(x, y, z);
  // 臉的大形
  d = smin(d, ell(ax, y, z, 0, -0.024, 0.034, 0.0525, 0.064, 0.0485), 0.026);
  d = smin(d, cap(ax, y, z, 0.0405, -0.054, 0.012, 0.0065, -0.0935, 0.0695, 0.0095, 0.0105), 0.026); // 下顎線
  d = smin(d, ell(ax, y, z, 0, -0.066, 0.038, 0.031, 0.032, 0.038), 0.02);
  d = smin(d, ell(ax, y, z, 0.043, -0.0205, 0.0575, 0.0185, 0.0125, 0.018), 0.018); // 顴骨
  d = smin(d, ell(ax, y, z, 0.034, -0.037, 0.062, 0.018, 0.02, 0.0165), 0.018); // 蘋果肌
  d = smin(d, ell(ax, y, z, 0, -0.0945, 0.0735, 0.0115, 0.0112, 0.0118), 0.016); // 下巴
  if (z > 0.02) {
    d = smin(d, ell(ax, y, z, 0, -0.064, 0.0635, 0.03, 0.022, 0.0235), 0.016); // 嘴部隆起
    // 眉骨、眼窩
    d = smin(d, cap(ax, y, z, 0.012, 0.0165, 0.0755, 0.047, 0.0195, 0.0585, 0.0075, 0.006), 0.014);
    d = smax(d, -ell(ax, y, z, 0.0305, 0.0005, 0.0945, 0.0185, 0.0125, 0.0165), 0.014);
    // 鼻子
    d = smin(d, ell(ax, y, z, 0, -0.025, 0.0755, 0.0112, 0.026, 0.0165), 0.012);
    d = smin(d, poly(ax, y, z, [[0, 0.012, 0.0755, 0.0055], [0, -0.006, 0.0832, 0.0048], [0, -0.023, 0.093, 0.005], [0, -0.0365, 0.0995, 0.006]], 0.006), 0.0095);
    d = smin(d, ell(ax, y, z, 0.002, -0.0378, 0.1, 0.0052, 0.0052, 0.0056), 0.007); // 鼻頭
    d = smin(d, ell(ax, y, z, 0.0096, -0.0415, 0.0905, 0.0043, 0.0052, 0.0086), 0.0085); // 鼻翼
    d = smin(d, cap(ax, y, z, 0, -0.048, 0.0885, 0, -0.0442, 0.0995, 0.0033, 0.0034), 0.005); // 鼻小柱
    d = smax(d, -ell(ax, y + 0.35 * (ax - 0.0062), z - 0.2 * (ax - 0.006), 0.006, -0.0472, 0.0945, 0.0027, 0.0036, 0.0052), 0.002); // 鼻孔
    d += 0.0006 * gauss(hyp(ax - 0.0158, y + 0.0398, (z - 0.084) * 0.7), 0.0035); // 鼻翼溝
    // 人中
    d = smax(d, -cap(ax, y, z, 0, -0.0505, 0.0945, 0, -0.0575, 0.0955, 0.002, 0.0024), 0.004);
    // 嘴唇
    if (y < -0.045 && y > -0.09) {
      const up = poly(ax, y, z, [[0, -0.0628, 0.0868, 0.0043], [0.0055, -0.0618, 0.0866, 0.0044], [0.013, -0.0632, 0.0835, 0.0036], [0.0228, -0.0655, 0.0738, 0.0011]], 0.003);
      const lo = poly(ax, y, z, [[0, -0.0722, 0.0848, 0.0049], [0.007, -0.0721, 0.0842, 0.0049], [0.0145, -0.0702, 0.081, 0.0035], [0.0225, -0.0664, 0.0738, 0.0011]], 0.003);
      d = smin(d, up, 0.0045); d = smin(d, lo, 0.0045);
      const s = clamp(ax / 0.0248);
      if (s < 1) d += 0.0021 * gauss(y - mouthY(ax), 0.00115) * (1 - s ** 4) * sstep(0.066, 0.074, z) - 0;
      d += 0.0012 * gauss(hyp(ax - 0.0252, y + 0.0656), 0.0035); // 嘴角
      d += 0.0012 * gauss(y + 0.0825, 0.0045) * gauss(ax, 0.014); // 下唇溝
    }
    // 眼皮：包住眼球的殼，再切出眼睛的開口
    const ex = ax - EYE.x, ey = y - EYE.y, ez = z - EYE.z, r = hyp(ex, ey, ez);
    if (r < 0.035) {
      d = smin(d, r - EYE.r - 0.0017, 0.0055);
      const u = clamp((ax - EYE.x) / EYE.w, -1.1, 1.15);
      const up = lidUp(clamp(u, -1, 1));
      d += 0.0014 * gauss(y - up - 0.0036 - 0.0012 * u, 0.00105) * sstep(-1.05, -0.5, u) * (1 - sstep(0.85, 1.15, u)) * sstep(0, 0.006, ez); // 雙眼皮
      d += 0.0005 * gauss(y - lidLo(clamp(u, -1, 1)) + 0.0052, 0.0016) * (1 - u * u * 0.6); // 臥蠶下緣
      if (ez > 0) {
        const floor = EYE.z + EYE.r - 0.0048 - 0.04 * Math.max(0, u + 0.66); // 內眼角的淚阜
        d = smax(d, Math.min(-almond(ax, y), 0.9) * 1 > 0 && z > floor ? Math.min(-almond(ax, y), z - floor) : -hyp(Math.max(0, almond(ax, y)), Math.max(0, floor - z)), 0.0009);
      }
    }
  }
  if (ax > 0.052) d = smin(d, ear(ax, y, z), 0.004);
  return d;
}
/** 頭＋脖子（世界座標） */
export function headWorld(X, Y, Z) {
  const x = X - HEAD[0], y = Y - HEAD[1], z = Z - HEAD[2], ax = Math.abs(x);
  let d = y > -0.2 ? headSdf(x, y, z) : 1;
  if (y < 0) {
    let n = cap(x, y, z, 0, -0.045, -0.026, 0, -0.24, -0.032, 0.0435, 0.053);
    n = smin(n, cap(ax, y, z, 0.052, -0.04, -0.02, 0.014, -0.195, 0.018, 0.0085, 0.008), 0.018); // 胸鎖乳突肌
    n = smin(n, ell(ax, y, z, 0, -0.128, 0.016, 0.011, 0.014, 0.011), 0.014);
    d = smin(d, n, 0.022);
  }
  return d;
}

// ---------- 左手（手臂座標；手腕在 y = -T_WRIST，手心朝 -x，大拇指朝 +z） ----------
const FING = [
  { b: [0.001, -0.088, 0.0275], s: 0.05, l: [0.038, 0.0225, 0.0195], r: 0.0084, c: [0.16, 0.26, 0.16] },
  { b: [0.003, -0.092, 0.0085], s: 0.012, l: [0.0415, 0.026, 0.0205], r: 0.0086, c: [0.24, 0.34, 0.2] },
  { b: [0.002, -0.089, -0.0105], s: -0.025, l: [0.038, 0.0245, 0.02], r: 0.0082, c: [0.32, 0.4, 0.22] },
  { b: [-0.001, -0.081, -0.0275], s: -0.075, l: [0.0305, 0.0185, 0.018], r: 0.0073, c: [0.4, 0.42, 0.24] },
].map((f) => {
  const P = [f.b]; let a = 0;
  for (let k = 0; k < 3; k++) { a += f.c[k]; const p = P[k]; P.push([p[0] - Math.sin(a) * f.l[k], p[1] - Math.cos(a) * f.l[k], p[2] + f.s * f.l[k]]); }
  return { ...f, P, a, R: [f.r * 1.12, f.r, f.r * 0.93, f.r * 0.8] };
});
const THUMB = [[-0.006, -0.02, 0.026, 0.0125], [-0.0155, -0.052, 0.0475, 0.0105], [-0.0205, -0.082, 0.0565, 0.0094], [-0.0265, -0.107, 0.0575, 0.0078]];
export const FINGERS = FING;
export function handSdf(x, y, z) {
  y += T_WRIST;
  if (y < -0.23 || y > 0.06) return Math.max(-0.21 - y, y - 0.04);
  let palm = 1e9;
  for (const f of FING) palm = smin(palm, cap(x, y, z, 0.001, 0, f.b[2] * 0.42, f.b[0] - 0.001, f.b[1] + 0.006, f.b[2] * 0.97, 0.0135, 0.0098), 0.012);
  palm = smin(palm, ell(x, y, z, -0.0095, -0.042, 0.023, 0.011, 0.028, 0.013), 0.012);
  palm = smin(palm, ell(x, y, z, -0.008, -0.048, -0.02, 0.0095, 0.03, 0.0115), 0.012);
  const wr = hyp(x / 0.0205, (z - 0.001) / 0.027);
  palm = smin(palm, smax((wr - 1) * 0.021, -0.012 - y, 0.01), 0.022);
  let d = palm, fd = 1e9;
  for (const f of FING) {
    let e = 1e9;
    for (let k = 0; k < 3; k++) { const a = f.P[k], b = f.P[k + 1]; e = smin(e, cap(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], f.R[k], f.R[k + 1]), 0.0022); }
    // 指甲：指背（+x 側）壓平後加一片微微隆起
    const p = f.P[2], q = f.P[3], sn = Math.sin(f.a), cs = Math.cos(f.a);
    const m = [lerp(p[0], q[0], 0.72), lerp(p[1], q[1], 0.72), lerp(p[2], q[2], 0.72)];
    const lx = (x - m[0]) * cs - (y - m[1]) * sn, ly = (x - m[0]) * sn + (y - m[1]) * cs, lz = z - m[2];
    const nail = smax(ell(lx, 0, lz, -0.0002, 0, 0, f.r * 0.885, 1, f.r * 0.84), box(lx - f.r, ly - 0.0012, lz, 0.006, 0.005, f.r * 0.6, 0.003), 0.001);
    e = smin(e, nail, 0.0008);
    // 指節皺褶
    for (let k = 1; k < 3; k++) { const c = f.P[k]; e += 0.0002 * gauss(hyp(y - c[1], x - c[0] - f.r) , 0.0035) * Math.sin((y - c[1]) * 2600); }
    fd = Math.min(fd, e);
  }
  d = smin(d, fd, 0.007);
  let t = poly(x, y, z, THUMB, 0.004);
  {
    const p = THUMB[2], q = THUMB[3], m = [lerp(p[0], q[0], 0.72), lerp(p[1], q[1], 0.72), lerp(p[2], q[2], 0.72)];
    const lx = (x - m[0]) * 0.72 + (z - m[2]) * 0.69, lz = -(x - m[0]) * 0.69 + (z - m[2]) * 0.72, ly = y - m[1];
    t = smin(t, smax(ell(lx, 0, lz, -0.0002, 0, 0, 0.0087, 1, 0.0083), box(lx - 0.009, ly - 0.002, lz, 0.006, 0.0062, 0.006, 0.003), 0.001), 0.0008);
  }
  return smin(d, t, 0.009);
}
/** 0~1：這一點屬於四指（1）還是手掌、拇指（0），給握拳的骨頭用 */
export function fingerness(x, y, z) {
  y += T_WRIST; let f = 1e9;
  for (const q of FING) for (let k = 0; k < 3; k++) f = Math.min(f, cap(x, y, z, ...q.P[k], ...q.P[k + 1], q.r, q.r));
  return 1 - sstep(-0.002, 0.002, f - poly(x, y, z, THUMB, 0.004));
}
/** 指甲範圍（上色用） */
export function nailMask(x, y, z) {
  y += T_WRIST; let m = 0;
  for (const f of FING) {
    const p = f.P[2], q = f.P[3], sn = Math.sin(f.a), cs = Math.cos(f.a), c = [lerp(p[0], q[0], 0.72), lerp(p[1], q[1], 0.72), lerp(p[2], q[2], 0.72)];
    const lx = (x - c[0]) * cs - (y - c[1]) * sn, ly = (x - c[0]) * sn + (y - c[1]) * cs, lz = z - c[2];
    if (lx > f.r * 0.45) m = Math.max(m, 1 - sstep(-0.0008, 0.0006, box(0, ly - 0.0012, lz, 1, 0.005, f.r * 0.62, 0.003)));
  }
  const p = THUMB[2], q = THUMB[3], c = [lerp(p[0], q[0], 0.72), lerp(p[1], q[1], 0.72), lerp(p[2], q[2], 0.72)];
  const lx = (x - c[0]) * 0.72 + (z - c[2]) * 0.69, lz = -(x - c[0]) * 0.69 + (z - c[2]) * 0.72;
  if (lx > 0.004) m = Math.max(m, 1 - sstep(-0.0008, 0.0006, box(0, y - c[1] - 0.002, lz, 1, 0.0062, 0.006, 0.003)));
  return m;
}

// ---------- 身體 ----------
const torsoR = rings([
  [0.78, 0.15, 0.092, -0.006, 0.1], [0.86, 0.168, 0.1, -0.006, 0.112], [0.93, 0.161, 0.098, -0.006, 0.102], [1.0, 0.14, 0.092, -0.004, 0.086], [1.07, 0.126, 0.088, -0.002, 0.08],
  [1.15, 0.131, 0.096, -0.002, 0.086], [1.23, 0.143, 0.112, -0.002, 0.094], [1.3, 0.15, 0.102, -0.006, 0.098], [1.36, 0.146, 0.08, -0.01, 0.092], [1.41, 0.118, 0.064, -0.014, 0.076], [1.445, 0.076, 0.056, -0.016, 0.062], [1.48, 0.056, 0.05, -0.016, 0.052],
]);
const armR = rings([[-0.6, 0.026, 0.03], [-0.52, 0.0245, 0.0295], [-0.42, 0.034, 0.037], [-0.34, 0.041, 0.0425], [-0.275, 0.0405, 0.0425], [-0.17, 0.0465, 0.049], [-0.07, 0.051, 0.055], [0, 0.05, 0.054], [0.045, 0.034, 0.038]], { capK: 0.02 });
export const torso = torsoR;
export const armOf = (x, y, z) => { const p = toArm(Math.abs(x), y, z); return armR(p[0], p[1], p[2]); };
/** 裸身大形：衣服都從這裡往外推 */
export const bodyBase = (x, y, z) => smin(torsoR(x, y, z), armOf(x, y, z), 0.045);

/** 布料皺褶：橫過肢體、帶斜度的擠壓紋（回傳往外推多少） */
export function creases(x, y, z, seed, fy, fx) {
  const w = noise(x * 9 + seed, y * 9, z * 9 - seed) * 0.6;
  const n = noise(x * fx + w + seed, y * fy + w * 1.6 + x * fx * 0.7, z * fx - w);
  const r = Math.max(0, 1.12 - Math.sqrt(n * n + 0.02)); // 圓潤的摺峰，不要尖銳的折線
  return r * r * r;
}

// 內袍（束腰羊毛上衣）：軀幹＋袖子
export function tunic(X, Y, Z) {
  const ax = Math.abs(X), [px, py, pz] = toArm(ax, Y, Z);
  const s = X > 0 ? 3.1 : 8.7;
  const el = gauss(py + 0.275, 0.07), cuff = gauss(py + 0.35, 0.05), sh = gauss(py + 0.06, 0.07);
  let a = armR(px, py, pz) - 0.0085 - 0.002 * el;
  if (a < 0.03) a -= (0.0052 * (el + 0.8 * cuff) + 0.003 * sh + 0.0012) * creases(px, py, pz, s, 30, 13) - 0.0015;
  let t = torsoR(X, Y, Z) - 0.0085;
  if (t < 0.03) t -= 0.0045 * creases(X, Y, Z, 5.3, 17, 7) * (0.4 + 0.6 * sstep(1.2, 1.35, Y)) - 0.001;
  let d = smin(t, a, 0.045);
  d = smax(d, 0.955 - Y, 0.004);
  if (Y > 1.36 && ax < 0.11) d = smax(d, Math.max(0.003 - headWorld(X, Y, Z), Y - 1.45), 0.002); // 領口收在亞麻立領底下
  return smax(d, -0.405 - py > -1 && ax > 0.2 ? -0.4 - py : -1, 0.004);
}
// 護腕（手臂座標）
export const bracerEdge = (px, py, pz) => Math.max(py + 0.325 - 0.012 * gauss(pz, 0.03) * (px > 0 ? 1 : 0), -0.502 - py);
export function bracer(px, py, pz) {
  const b = armR(px, py, pz) - 0.0205;
  const e = bracerEdge(px, py, pz);
  let d = smax(b - 0.0018 * gauss(e + 0.004, 0.003) , e, 0.003);
  d = smax(d, -(armR(px, py, pz) - 0.0135), 0.002);
  return d;
}
export function bracerStraps(px, py, pz) {
  let d = 1e9;
  for (const t of [0.365, 0.415, 0.465]) {
    const b = armR(px, py, pz) - 0.0245;
    d = Math.min(d, smax(smax(b, -(b + 0.006), 0.001), Math.abs(py + t) - 0.0065, 0.002));
  }
  return d;
}
export const armRaw = armR;

// ---------- 腿 ----------
const thighR = rings([[0.38, 0.05, 0.05, 0, 0.056], [0.45, 0.0525, 0.056, 0, 0.056], [0.5, 0.056, 0.061, 0, 0.058], [0.6, 0.066, 0.071, 0, 0.069], [0.72, 0.077, 0.084, -0.002, 0.083], [0.82, 0.082, 0.09, -0.004, 0.094], [0.92, 0.076, 0.084, -0.006, 0.094]]);
const shinR = rings([[0.03, 0.036, 0.042, -0.004, 0.042], [0.09, 0.035, 0.04, -0.005, 0.042], [0.16, 0.037, 0.041, -0.006, 0.046], [0.26, 0.046, 0.044, -0.006, 0.057], [0.34, 0.051, 0.048, -0.004, 0.06], [0.42, 0.051, 0.052, -0.002, 0.056], [0.48, 0.053, 0.057, 0, 0.055]]);
export function pants(x, y, z) {
  const ax = Math.abs(x) - HIP[0], s = x > 0 ? 1.7 : 6.2;
  let l = Math.min(thighR(ax, y, z), shinR(ax, y, z)) - 0.005;
  if (l < 0.03) l -= (0.0036 * gauss(y - 0.475, 0.08) + 0.0022) * creases(ax, y, z, s, 26, 10) - 0.0015;
  let d = smin(l, torsoR(x, y, z) - 0.003, 0.03);
  return smax(smax(d, y - 0.985, 0.004), 0.3 - y, 0.004);
}
export function boot(x, y, z) {
  const ax = Math.abs(x) - HIP[0], s = x > 0 ? 4 : 9;
  if (y > 0.47) return y - 0.45;
  let shaft = shinR(ax, y, z) - 0.0165;
  if (shaft < 0.03) shaft -= 0.0055 * (gauss(y - 0.12, 0.05) + 0.25) * creases(ax, y, z, s, 30, 9);
  const top = 0.412 + 0.02 * sstep(-0.02, 0.05, z);
  shaft = smax(shaft, y - top, 0.004);
  shaft = smax(shaft, -(shinR(ax, y, z) - 0.0095 + 0.03 * sstep(0.385, 0.36, y)), 0.002);
  const o = ax * 0.985 - (z - 0.03) * 0.1; // 腳尖微微朝外
  let f = ell(o, y, z, 0, 0.05, -0.028, 0.036, 0.046, 0.042);
  f = smin(f, cap(o, y, z, 0, 0.1, 0.004, 0, 0.055, 0.075, 0.04, 0.034), 0.03);
  f = smin(f, ell(o, y, z, -0.001, 0.034, 0.098, 0.0445, 0.031, 0.056), 0.02);
  f = smin(f, ell(o, y, z, -0.005, 0.032, 0.142, 0.034, 0.025, 0.038), 0.02);
  f -= 0.0022 * creases(o, y, z, s, 24, 14) * gauss(z - 0.07, 0.03);
  f = smax(f, 0.016 - y, 0.004);
  return smin(shaft, f, 0.018);
}
export function sole(x, y, z) {
  const ax = Math.abs(x) - HIP[0], o = ax * 0.985 - (z - 0.03) * 0.1;
  let f = Math.min(1, smin(hyp(o / 1, (z + 0.028) * 0.92) - 0.041, smin(hyp(o, (z - 0.098) * 0.8) - 0.049, hyp(o + 0.005, (z - 0.142) * 0.95) - 0.041, 0.02), 0.06));
  const arch = 0.008 * gauss(z - 0.028, 0.022);
  return smax(f, Math.max(y - 0.021, arch - y + 0.0005), 0.003);
}
export function bootStraps(x, y, z) {
  const ax = Math.abs(x) - HIP[0];
  let d = 1e9;
  const b = smin(shinR(ax, y, z) - 0.0245, 1, 0.001);
  for (const [t, w, tilt] of [[0.345, 0.0095, 0.1], [0.245, 0.0095, 0.1], [0.135, 0.0095, -0.25]]) {
    d = Math.min(d, smax(smax(b, -(b + 0.0075), 0.001), Math.abs(y - t - tilt * z) - w, 0.002));
  }
  return d;
}
export const bootSolid = (x, y, z) => Math.max(shinR(Math.abs(x) - HIP[0], y, z) - 0.0125, y - 0.40, 0.05 - y);
