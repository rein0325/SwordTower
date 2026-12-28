// 距離場雕刻工具：基本形狀、平滑融合、網格化（surface nets）、GLB 輸出。給 build-hero.mjs 用（沿用自 Yggdrasil）。
/** 比 Math.hypot 快很多（V8 的 hypot 會做溢位處理） */
export const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);
export const hypA = (v) => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const gauss = (d, s) => Math.exp(-(d * d) / (s * s));

export function ell(x, y, z, cx, cy, cz, rx, ry, rz) {
  x -= cx; y -= cy; z -= cz;
  const a = x / rx, b = y / ry, c = z / rz;
  const k0 = Math.sqrt(a * a + b * b + c * c);
  const d = x / (rx * rx), e = y / (ry * ry), f = z / (rz * rz);
  const k1 = Math.sqrt(d * d + e * e + f * f);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}
/** 兩端半徑不同的膠囊 */
export function cap(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  return hyp(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
}
/** 折線膠囊：pts = [[x,y,z,r]...] */
export function poly(x, y, z, pts, k = 0.004) {
  let d = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const e = cap(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3]);
    d = i ? smin(d, e, k) : e;
  }
  return d;
}
export function box(x, y, z, hx, hy, hz, r) {
  const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r, c = Math.abs(z) - hz + r;
  return hyp(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
}

/** 剖面圈 [y, 左右, 前, 中心z, 後] → 距離場；先查表，速度快 */
export function rings(list, { capK = 0.01, open = false } = {}) {
  const R = list.map((r) => [r[0], r[1], r[2], r[3] ?? 0, r[4] ?? r[2]]);
  const n = R.length, y0 = R[0][0], y1 = R[n - 1][0], N = 256;
  const T = new Float64Array((N + 1) * 4);
  for (let q = 0; q <= N; q++) {
    const y = y0 + ((y1 - y0) * q) / N;
    let i = 0;
    while (i < n - 2 && y > R[i + 1][0]) i++;
    const A = R[i], B = R[i + 1], P = R[Math.max(0, i - 1)], Q = R[Math.min(n - 1, i + 2)];
    const h = B[0] - A[0], t = (y - A[0]) / h, t2 = t * t, t3 = t2 * t;
    for (let k = 1; k < 5; k++) {
      const ma = ((B[k] - P[k]) / (B[0] - P[0])) * h, mb = ((Q[k] - A[k]) / (Q[0] - A[0])) * h;
      T[q * 4 + k - 1] = (2 * t3 - 3 * t2 + 1) * A[k] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * B[k] + (t3 - t2) * mb;
    }
  }
  return (x, y, z) => {
    const f = clamp((y - y0) / (y1 - y0)) * N, i = Math.min(N - 1, f | 0), u = f - i, o = i * 4;
    const rx = lerp(T[o], T[o + 4], u), rf = lerp(T[o + 1], T[o + 5], u), cz = lerp(T[o + 2], T[o + 6], u), rb = lerp(T[o + 3], T[o + 7], u);
    const dz = z - cz, rz = dz > 0 ? rf : rb;
    const a = x / rx, c = dz / rz, k0 = Math.sqrt(a * a + c * c), k1 = Math.sqrt((a / rx) ** 2 + (c / rz) ** 2);
    const d = k1 < 1e-9 ? -Math.min(rx, rz) : (k0 * (k0 - 1)) / k1;
    return open ? d : smax(d, Math.max(y0 - y, y - y1), capK);
  };
}

// ---------- 雜訊 ----------
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** -1~1 */
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let a = x - i, b = y - j, c = z - k;
  a = a * a * a * (a * (a * 6 - 15) + 10); b = b * b * b * (b * (b * 6 - 15) + 10); c = c * c * c * (c * (c * 6 - 15) + 10);
  const L = lerp;
  return 2 * L(L(L(hash(i, j, k), hash(i + 1, j, k), a), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), a), b),
    L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), a), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), a), b), c) - 1;
}
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function grad(f, x, y, z, e) {
  const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e);
  const l = hyp(a, b, c) || 1;
  return [a / l, b / l, c / l, l / (2 * e)];
}
/** 把點推到距離場 = off 的表面 */
export function project(f, p, off = 0, it = 6, e = 0.0008) {
  let [x, y, z] = p;
  for (let i = 0; i < it; i++) {
    const g = grad(f, x, y, z, e), d = (f(x, y, z) - off) / Math.max(0.5, g[3]);
    x -= g[0] * d; y -= g[1] * d; z -= g[2] * d;
  }
  return [x, y, z];
}

/** 距離場 → 網格。bb = [x0,y0,z0,x1,y1,z1]，h 格子大小，ne 法線取樣距離 */
export function polygonize(f, bb, h, { ne = h * 0.5, slack = 1.7 } = {}) {
  const B = 8;
  const nb = [0, 1, 2].map((k) => Math.ceil((bb[k + 3] - bb[k]) / h / B));
  const [nx, ny, nz] = nb.map((v) => v * B + 1);
  const V = new Float32Array(nx * ny * nz).fill(1);
  const X = (i) => bb[0] + i * h, Y = (j) => bb[1] + j * h, Z = (k) => bb[2] + k * h;
  const at = (i, j, k) => (k * ny + j) * nx + i;
  const act = [];
  const done = new Uint8Array(V.length);
  const lim = (B / 2) * h * 1.7321 * slack;
  for (let c = 0; c < nb[2]; c++) for (let b = 0; b < nb[1]; b++) for (let a = 0; a < nb[0]; a++) {
    const d = f(X((a + 0.5) * B), Y((b + 0.5) * B), Z((c + 0.5) * B));
    const on = Math.abs(d) < lim;
    if (on) act.push([a, b, c]);
    for (let k = c * B; k <= (c + 1) * B; k++) for (let j = b * B; j <= (b + 1) * B; j++) for (let i = a * B; i <= (a + 1) * B; i++) {
      const o = at(i, j, k);
      if (done[o]) continue;
      if (on) { V[o] = f(X(i), Y(j), Z(k)); done[o] = 1; } else V[o] = d;
    }
  }
  const vid = new Int32Array(V.length).fill(-1), pos = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v8 = new Float64Array(8);
  for (const [a, b, c] of act) for (let k = c * B; k < (c + 1) * B; k++) for (let j = b * B; j < (b + 1) * B; j++) for (let i = a * B; i < (a + 1) * B; i++) {
    let m = 0;
    for (let q = 0; q < 8; q++) { v8[q] = V[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (v8[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [p, q] of E) {
      if ((v8[p] < 0) === (v8[q] < 0)) continue;
      const t = v8[p] / (v8[p] - v8[q]);
      sx += lerp(p & 1, q & 1, t); sy += lerp((p >> 1) & 1, (q >> 1) & 1, t); sz += lerp(p >> 2, q >> 2, t); n++;
    }
    vid[at(i, j, k)] = pos.length / 3;
    pos.push(X(i + sx / n), Y(j + sy / n), Z(k + sz / n));
  }
  const sy = nx, sz = nx * ny;
  for (const [a, b, c] of act) for (let k = c * B; k < (c + 1) * B; k++) for (let j = b * B; j < (b + 1) * B; j++) for (let i = a * B; i < (a + 1) * B; i++) {
    const o = at(i, j, k), s = V[o] < 0;
    const quad = (n, u, w) => {
      if (V[n] < 0 === s) return;
      const p = vid[o], q = vid[o - u], r = vid[o - u - w], t = vid[o - w];
      if (p < 0 || q < 0 || r < 0 || t < 0) return;
      if (s) idx.push(p, q, r, p, r, t); else idx.push(p, r, q, p, t, r);
    };
    if (j && k) quad(o + 1, sy, sz);
    if (i && k) quad(o + sy, sz, 1);
    if (i && j) quad(o + sz, 1, sy);
  }
  // 貼回真正的表面＋用距離場算法線（比面法線細緻很多）
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    for (let it = 0; it < 1; it++) {
      const d = f(pos[i], pos[i + 1], pos[i + 2]);
      const g = grad(f, pos[i], pos[i + 1], pos[i + 2], ne), s = clamp(d / Math.max(0.6, g[3]), -h * 0.5, h * 0.5);
      for (let q = 0; q < 3; q++) pos[i + q] -= g[q] * s;
    }
    const g = grad(f, pos[i], pos[i + 1], pos[i + 2], ne);
    nor[i] = g[0]; nor[i + 1] = g[1]; nor[i + 2] = g[2];
  }
  return { pos, nor: Array.from(nor), idx };
}

/** 丟掉不要的三角形（drop(x,y,z) 三個頂點都成立才丟），並清掉沒用到的頂點 */
export function cull(m, drop) {
  const n = m.pos.length / 3, f = new Uint8Array(n);
  for (let i = 0; i < n; i++) f[i] = drop(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]) ? 1 : 0;
  const map = new Int32Array(n).fill(-1), idx = [], pos = [], nor = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
    if (f[t[0]] && f[t[1]] && f[t[2]]) continue;
    for (const v of t) {
      if (map[v] < 0) { map[v] = pos.length / 3; for (let q = 0; q < 3; q++) { pos.push(m.pos[v * 3 + q]); nor.push(m.nor[v * 3 + q]); } }
      idx.push(map[v]);
    }
  }
  return { pos, nor, idx };
}
export function mirror(m) {
  const pos = m.pos.map((v, i) => (i % 3 ? v : -v)), nor = m.nor.map((v, i) => (i % 3 ? v : -v)), idx = [];
  for (let i = 0; i < m.idx.length; i += 3) idx.push(m.idx[i], m.idx[i + 2], m.idx[i + 1]);
  return { ...m, pos, nor, idx };
}
export function join(...ms) {
  const o = { pos: [], nor: [], idx: [], uv: [], col: [] };
  for (const m of ms) {
    const b = o.pos.length / 3;
    for (const k of ['pos', 'nor', 'uv', 'col']) if (m[k]) for (const v of m[k]) o[k].push(v);
    for (const v of m.idx) o.idx.push(v + b);
  }
  if (!o.uv.length) delete o.uv;
  if (!o.col.length) delete o.col;
  return o;
}

// ---------- GLB ----------
/** bones: [{name,parent,pos,rotZ}]（pos 相對父節點）；meshes: [{name,pos,nor,idx,uv,col,joints,weights,morph}] */
export function writeGlb(bones, meshes, extras = {}) {
  const bufs = [], views = [], acc = [];
  let off = 0;
  const push = (ta, type, comp, target, norm, mm) => {
    const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength), pad = (4 - (b.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) });
    bufs.push(b, Buffer.alloc(pad)); off += b.length + pad;
    const per = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type];
    acc.push({ bufferView: views.length - 1, componentType: comp, count: ta.length / per, type, ...(norm ? { normalized: true } : {}), ...(mm || {}) });
    return acc.length - 1;
  };
  const minmax = (p) => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return { min: a, max: b }; };
  const nodes = [{ name: 'hero', children: [] }];
  const world = [];
  bones.forEach((b, i) => {
    nodes.push({ name: b.name, translation: b.pos, rotation: [0, 0, Math.sin((b.rotZ || 0) / 2), Math.cos((b.rotZ || 0) / 2)], children: [] });
    const p = b.parent ? bones.findIndex((q) => q.name === b.parent) : -1;
    nodes[p + 1].children.push(i + 1);
    const w = p < 0 ? { x: 0, y: 0, z: 0, r: 0 } : world[p], c = Math.cos(w.r), s = Math.sin(w.r);
    world.push({ x: w.x + c * b.pos[0] - s * b.pos[1], y: w.y + s * b.pos[0] + c * b.pos[1], z: w.z + b.pos[2], r: w.r + (b.rotZ || 0) });
  });
  const inv = new Float32Array(bones.length * 16);
  world.forEach((w, i) => { const c = Math.cos(w.r), s = Math.sin(w.r); inv.set([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, -(c * w.x + s * w.y), s * w.x - c * w.y, -w.z, 1], i * 16); });
  const ibm = push(inv, 'MAT4', 5126);
  const gm = [], mats = [];
  for (const m of meshes) {
    const n = m.pos.length / 3, P = Float32Array.from(m.pos);
    const N = new Int16Array(n * 4); for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) N[i * 4 + q] = Math.round(clamp(m.nor[i * 3 + q], -1, 1) * 32767);
    const at = { POSITION: push(P, 'VEC3', 5126, 34962, false, minmax(P)) };
    { // 法線 int16、步幅 8
      const id = push(N, 'VEC3', 5122, 34962, true); acc[id].count = n; views[acc[id].bufferView].byteStride = 8; at.NORMAL = id;
    }
    if (m.uv) at.TEXCOORD_0 = push(Float32Array.from(m.uv), 'VEC2', 5126, 34962);
    if (m.col) at.COLOR_0 = push(Uint8Array.from(m.col, (v) => Math.round(clamp(v) * 255)), 'VEC4', 5121, 34962, true);
    if (m.tan) at.TANGENT = push(Float32Array.from(m.tan), 'VEC4', 5126, 34962);
    at.JOINTS_0 = push(Uint8Array.from(m.joints), 'VEC4', 5121, 34962);
    at.WEIGHTS_0 = push(Float32Array.from(m.weights), 'VEC4', 5126, 34962);
    const prim = { attributes: at, indices: push(n > 65535 ? Uint32Array.from(m.idx) : Uint16Array.from(m.idx), 'SCALAR', n > 65535 ? 5125 : 5123, 34963), material: mats.length };
    if (m.morph) { const M = Float32Array.from(m.morph); prim.targets = [{ POSITION: push(M, 'VEC3', 5126, 34962, false, minmax(M)) }]; }
    mats.push({ name: m.name, pbrMetallicRoughness: { baseColorFactor: [0.7, 0.7, 0.7, 1], metallicFactor: 0, roughnessFactor: 0.8 } });
    gm.push({ name: m.name, primitives: [prim], ...(m.morph ? { weights: [0], extras: { targetNames: ['blink'] } } : {}) });
    nodes.push({ name: m.name, mesh: gm.length - 1, skin: 0 });
    nodes[0].children.push(nodes.length - 1);
  }
  for (const n of nodes) if (n.children && !n.children.length) delete n.children;
  const json = { asset: { version: '2.0', generator: 'tower build-hero' }, extras, scene: 0, scenes: [{ nodes: [0] }], nodes, skins: [{ joints: bones.map((_, i) => i + 1), inverseBindMatrices: ibm }], meshes: gm, materials: mats, accessors: acc, bufferViews: views, buffers: [{ byteLength: off }] };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]);
  const bin = Buffer.concat(bufs), head = Buffer.alloc(20), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + bin.length, 8); head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, js, bh, bin]);
}

/**
 * 減面：半邊收合（保留下來的頂點完全不動，所以法線、顏色都還是距離場算出來的精確值）。
 * err：允許偏離原表面多少公尺；ang：收合兩端法線的最大夾角；maxLen：最長的邊
 */
export function decimate(m, { err = 0.00015, ang = 0.3, maxLen = 0.012, passes = 14, colTol = 0.1 } = {}) {
  const n = m.pos.length / 3, P = m.pos, N = m.nor, C = m.col, cosA = Math.cos(ang), e2 = err * err;
  let tri = Int32Array.from(m.idx);
  const Qd = new Float64Array(n * 10);
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = hyp(x, y, z); if (l < 1e-14) continue; x /= l; y /= l; z /= l;
    const d = -(x * P[a] + y * P[a + 1] + z * P[a + 2]), q = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d];
    for (const v of [a, b, c]) for (let k = 0; k < 10; k++) Qd[(v / 3) * 10 + k] += q[k];
  }
  const cnt = new Float64Array(n); for (const v of tri) cnt[v]++;
  const cost = (u, v) => { const o = u * 10, x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; return (x * x * Qd[o] + 2 * x * y * Qd[o + 1] + 2 * x * z * Qd[o + 2] + 2 * x * Qd[o + 3] + y * y * Qd[o + 4] + 2 * y * z * Qd[o + 5] + 2 * y * Qd[o + 6] + z * z * Qd[o + 7] + 2 * z * Qd[o + 8] + Qd[o + 9]) / Math.max(1, cnt[u]); };
  for (let pass = 0; pass < passes; pass++) {
    const T = tri.length / 3, start = new Int32Array(n + 1), adj = new Int32Array(tri.length);
    for (const v of tri) start[v + 1]++;
    for (let i = 0; i < n; i++) start[i + 1] += start[i];
    const fill = start.slice(); for (let i = 0; i < tri.length; i++) adj[fill[tri[i]]++] = (i / 3) | 0;
    const cand = [];
    for (let u = 0; u < n; u++) {
      const s = start[u], e = start[u + 1]; if (s === e) continue;
      const seen = new Map();
      for (let i = s; i < e; i++) for (let k = 0; k < 3; k++) { const v = tri[adj[i] * 3 + k]; if (v !== u) seen.set(v, (seen.get(v) || 0) + 1); }
      let border = false; for (const c of seen.values()) if (c !== 2) border = true;
      if (border) continue; // 邊緣不動
      let best = 1e9, bv = -1;
      for (const v of seen.keys()) {
        const L = hyp(P[u * 3] - P[v * 3], P[u * 3 + 1] - P[v * 3 + 1], P[u * 3 + 2] - P[v * 3 + 2]); if (L > maxLen) continue;
        if (N[u * 3] * N[v * 3] + N[u * 3 + 1] * N[v * 3 + 1] + N[u * 3 + 2] * N[v * 3 + 2] < cosA) continue;
        if (C && Math.max(Math.abs(C[u * 4] - C[v * 4]), Math.abs(C[u * 4 + 1] - C[v * 4 + 1]), Math.abs(C[u * 4 + 2] - C[v * 4 + 2])) > colTol) continue;
        const c = Math.max(0, cost(u, v)) + L * L * 1e-4; if (c < best) { best = c; bv = v; }
      }
      if (bv >= 0 && best < e2) cand.push([best, u, bv]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    const lock = new Uint8Array(n), to = new Int32Array(n).fill(-1); let done = 0;
    for (const [, u, v] of cand) {
      if (lock[u] || lock[v]) continue;
      let ok = true; const s = start[u], e = start[u + 1];
      for (let i = s; i < e && ok; i++) {
        const t = adj[i] * 3, q = [tri[t], tri[t + 1], tri[t + 2]]; if (lock[q[0]] || lock[q[1]] || lock[q[2]]) { ok = false; break; } if (q.includes(v)) continue;
        const w = q.map((k) => (k === u ? v : k) * 3), ux = P[w[1]] - P[w[0]], uy = P[w[1] + 1] - P[w[0] + 1], uz = P[w[1] + 2] - P[w[0] + 2], vx = P[w[2]] - P[w[0]], vy = P[w[2] + 1] - P[w[0] + 1], vz = P[w[2] + 2] - P[w[0] + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = hyp(x, y, z), sq = ux * ux + uy * uy + uz * uz + vx * vx + vy * vy + vz * vz;
        if (l < sq * 0.09) { ok = false; break; }
        for (const k of w) if (x * N[k] + y * N[k + 1] + z * N[k + 2] < l * 0.7) { ok = false; break; }
      }
      if (!ok) continue;
      to[u] = v; done++;
      for (let i = s; i < e; i++) for (let k = 0; k < 3; k++) lock[tri[adj[i] * 3 + k]] = 1;
      for (let k = 0; k < 10; k++) Qd[v * 10 + k] += Qd[u * 10 + k]; cnt[v] += cnt[u];
    }
    const out = []; for (let t = 0; t < T; t++) { const q = [0, 1, 2].map((k) => { const v = tri[t * 3 + k]; return to[v] < 0 ? v : to[v]; }); if (q[0] !== q[1] && q[1] !== q[2] && q[0] !== q[2]) out.push(q[0], q[1], q[2]); }
    tri = Int32Array.from(out); if (done < n * 0.004) break;
  }
  const map = new Int32Array(n).fill(-1), o = { pos: [], nor: [], idx: [] }; if (C) o.col = [];
  for (const v of tri) { if (map[v] < 0) { map[v] = o.pos.length / 3; for (let k = 0; k < 3; k++) { o.pos.push(P[v * 3 + k]); o.nor.push(N[v * 3 + k]); } if (C) for (let k = 0; k < 4; k++) o.col.push(C[v * 4 + k]); } o.idx.push(map[v]); }
  return o;
}
