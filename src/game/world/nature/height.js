import * as THREE from 'three';
import { MAP_RADIUS, START_TOWN, MINE_TOWN, TOWER, TOWER_TOWN, BOSS_PLAZA, MOUNTAIN, PONDS, toAxis } from '../../../data/worldMap.js';
import { vnoise, roadDist, HOMESTEADS } from '../core/layout.js';

/**
 * 地形起伏（純計算）：整張地圖的高度表，每 CELL 公尺一個取樣點。
 * - 城鎮、苔岩廣場、水池、山脈一帶是平地（高度 0），往外慢慢變成丘陵
 * - 道路上的起伏壓低成 35%，走起來比較平順
 * - 野外房子腳下整平（HOMESTEADS 的 y 會記下平台高度）
 * - 地面網格、草、樹、石頭、角色、鏡頭都用同一張表（heightAt），所以不會浮空或陷進地裡
 * 地圖圈外（高塔內部）一律是 0。
 */
export const EXT = MAP_RADIUS + 200; // 高度表涵蓋 [-EXT, EXT]
export const CELL = 4;
export const N = Math.round((EXT * 2) / CELL) + 1;
const HILL = 30; // 丘陵最高（公尺）

let H = null;

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const dist = (x, z, o) => Math.hypot(x - o.x, z - o.z);

/** 平地遮罩：0 = 一定要平（城鎮等），1 = 自由起伏 */
function flatMask(x, z) {
  let m = smooth(START_TOWN.moat[1] + 14, START_TOWN.moat[1] + 110, dist(x, z, START_TOWN));
  m *= smooth(MINE_TOWN.radius + 16, MINE_TOWN.radius + 80, dist(x, z, MINE_TOWN));
  m *= smooth(TOWER_TOWN.radius + 12, TOWER_TOWN.radius + 80, dist(x, z, TOWER_TOWN));
  m *= smooth(TOWER.radius + 10, TOWER.radius + 90, dist(x, z, TOWER)); // 高塔腳下是平地
  m *= smooth(BOSS_PLAZA.radius + 14, BOSS_PLAZA.radius + 70, dist(x, z, BOSS_PLAZA));
  for (const p of PONDS) m *= smooth(p.r + 4, p.r + 40, dist(x, z, p));
  const [u] = toAxis(x, z);
  m *= smooth(0, 80, Math.max(MOUNTAIN.u0 - 16 - u, u - MOUNTAIN.u1 - 16));
  m *= smooth(MAP_RADIUS - 10, MAP_RADIUS - 120, Math.hypot(x, z)) * 0.6 + 0.4; // 地圖邊緣稍微壓低
  return m;
}

/** 原始高度（沒有快取，建表用） */
function rawHeight(x, z) {
  let h = hillHeight(x, z);
  // 野外房子（layout.js › HOMESTEADS）：腳下整平成一塊平台，往外慢慢接回原本的起伏
  for (const p of HOMESTEADS) {
    if (Math.abs(x - p.x) > p.r + 28 || Math.abs(z - p.z) > p.r + 28) continue;
    const d = Math.hypot(x - p.x, z - p.z);
    if (p.y === undefined) p.y = hillHeight(p.x, p.z);
    h = p.y + (h - p.y) * smooth(p.r - 4, p.r + 28, d);
  }
  return h;
}

/** 丘陵高度（不含房子的整平） */
function hillHeight(x, z) {
  if (Math.hypot(x, z) > MAP_RADIUS + 150) return 0;
  const m = flatMask(x, z);
  if (m <= 0) return 0;
  const n = vnoise(x / 300 + 11.3, z / 300 + 7.1) * 0.5 + vnoise(x / 120 + 3.7, z / 120 + 19.2) * 0.35 + vnoise(x / 50 + 1.1, z / 50 + 5.4) * 0.15;
  let h = HILL * smooth(0.28, 0.82, n) + 2.5 * vnoise(x / 30 + 8.8, z / 30 + 2.2);
  h *= m;
  if (h > 0.05) h *= 0.35 + 0.65 * smooth(2, 36, roadDist(x, z)); // 道路比較平
  return h;
}

function build() {
  H = new Float32Array(N * N);
  for (let j = 0; j < N; j++) {
    const z = -EXT + j * CELL;
    for (let i = 0; i < N; i++) H[j * N + i] = rawHeight(-EXT + i * CELL, z);
  }
}

/** 地面高度（雙線性內插，和地面網格、草的 shader 一致） */
export function heightAt(x, z) {
  if (!H) build();
  const fx = (x + EXT) / CELL;
  const fz = (z + EXT) / CELL;
  if (fx < 0 || fz < 0 || fx >= N - 1 || fz >= N - 1) return 0;
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const tx = fx - i;
  const tz = fz - j;
  const k = j * N + i;
  const a = H[k] + (H[k + 1] - H[k]) * tx;
  const b = H[k + N] + (H[k + N + 1] - H[k + N]) * tx;
  return a + (b - a) * tz;
}

/**
 * 地面網格，切成一塊塊回傳（THREE.LOD 陣列）：鏡頭看不到的塊不畫；超過 CHUNK_FAR 的遠塊（已經整個在霧裡）
 * 改用一半密度的網格（三角形剩 1/4）。整張一次畫要 60 萬個三角形，是掉幀的主因之一。
 * 法線先在整張網格上算好再切，塊與塊之間不會有接縫。
 */
const CHUNK_SEG = 50; // 每塊幾格（每格 step × CELL 公尺）；切太細繪製次數會變多
const CHUNK_FAR = 650; // 距離鏡頭多遠換成粗網格；霧在 320 公尺全滿（world/nature/sky.js），調霧要一起看
export function terrainChunks(material, step = 2) {
  if (!H) build();
  const seg = Math.floor((N - 1) / step);
  const size = seg * step * CELL;
  const full = new THREE.PlaneGeometry(size, size, seg, seg);
  full.rotateX(-Math.PI / 2);
  full.translate(-EXT + size / 2, 0, -EXT + size / 2);
  const p = full.attributes.position;
  for (let k = 0; k < p.count; k++) p.setY(k, heightAt(p.getX(k), p.getZ(k)));
  full.computeVertexNormals();
  const n = full.attributes.normal;

  /** 切出 [i0, i0+w] × [j0, j0+d] 格，每 skip 格取一點；座標改成相對 (cx, cz) */
  const cut = (i0, j0, w, d, skip, cx, cz) => {
    const line = (from, len) => {
      const a = [];
      for (let t = 0; t < len; t += skip) a.push(from + t);
      a.push(from + len);
      return a;
    };
    const xs = line(i0, w), zs = line(j0, d);
    const pos = [], nor = [], index = [];
    for (const j of zs) for (const i of xs) {
      const k = j * (seg + 1) + i;
      pos.push(p.getX(k) - cx, p.getY(k), p.getZ(k) - cz);
      nor.push(n.getX(k), n.getY(k), n.getZ(k));
    }
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
      const a = j * xs.length + i, b = a + xs.length;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setIndex(index);
    return geo;
  };

  const chunks = [];
  for (let j0 = 0; j0 < seg; j0 += CHUNK_SEG) for (let i0 = 0; i0 < seg; i0 += CHUNK_SEG) {
    const w = Math.min(CHUNK_SEG, seg - i0), d = Math.min(CHUNK_SEG, seg - j0);
    const cx = -EXT + (i0 + w / 2) * step * CELL, cz = -EXT + (j0 + d / 2) * step * CELL;
    const lod = new THREE.LOD();
    lod.position.set(cx, 0, cz);
    [1, 2].forEach((skip, level) => {
      const m = new THREE.Mesh(cut(i0, j0, w, d, skip, cx, cz), material);
      m.receiveShadow = true;
      lod.addLevel(m, level * CHUNK_FAR);
    });
    chunks.push(lod);
  }
  full.dispose();
  return chunks;
}

let tex = null;
/** 給 shader 用的高度貼圖（半精度浮點、線性內插）：uv = ((x + EXT) / CELL + 0.5) / N */
export function heightTexture() {
  if (tex) return tex;
  if (!H) build();
  const data = new Uint16Array(N * N);
  for (let k = 0; k < H.length; k++) data[k] = THREE.DataUtils.toHalfFloat(H[k]);
  tex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** GLSL：在 shader 裡取高度（要搭配 uniform sampler2D uHeight） */
export const HEIGHT_GLSL = /* glsl */ `
uniform sampler2D uHeight;
float terrainH(vec2 w){
  vec2 uv = ((w + ${EXT.toFixed(1)}) / ${CELL.toFixed(1)} + 0.5) / ${N.toFixed(1)};
  return texture2D(uHeight, uv).r;
}
`;
