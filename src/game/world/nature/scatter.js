import * as THREE from 'three';
import { heightAt } from './height.js';
import { zoneAt, MAP_RADIUS } from '../../../data/worldMap.js';

const MAP_R2 = (MAP_RADIUS + 60) ** 2;
import { toon, seeded } from '../core/materials.js';
import { isBuiltUp, vnoise } from '../core/layout.js';
import { buildCanopies, NO_FLIP_NORMAL } from './foliage.js';

/**
 * 野外植被：地圖切成 CHUNK 公尺的區塊，玩家附近的區塊才建立（樹、松樹、石頭、灌木、小花）。
 * 每個區塊用 InstancedMesh 一次畫完；遠的區塊只畫樹冠球，近的才加上葉片（貼圖卡片）。
 * 樹幹、石頭會加進碰撞（onObstacle）。
 */
const CHUNK = 96;
const VIEW = 330; // 顯示半徑
const LEAF_NEAR = 120; // 葉片卡片顯示距離
const DROP = 460; // 超過這個距離就釋放區塊

/** 各區域每個區塊的數量（之後再乘上雜訊疏密） */
const DENSITY = {
  forest: { trees: 70, pines: 6, rocks: 3, bushes: 14, flowers: 30 },
  plains: { trees: 6, pines: 0, rocks: 3, bushes: 5, flowers: 140 },
  plaza: { trees: 2, pines: 0, rocks: 2, bushes: 2, flowers: 30 },
  highland: { trees: 3, pines: 26, rocks: 10, bushes: 4, flowers: 40 },
  maze: { trees: 22, pines: 16, rocks: 8, bushes: 10, flowers: 50 }, // 高塔周邊：樹林與松樹
};

const geos = {
  trunk: new THREE.CylinderGeometry(0.22, 0.32, 2.2, 7).translate(0, 1.1, 0),
  blob: new THREE.IcosahedronGeometry(1, 1),
  pine: (() => {
    // 三層圓錐疊成的松樹（含短樹幹），高約 1 單位，實際大小用縮放
    const parts = [
      new THREE.CylinderGeometry(0.05, 0.07, 0.25, 6).translate(0, 0.125, 0),
      new THREE.ConeGeometry(0.42, 0.45, 7).translate(0, 0.38, 0),
      new THREE.ConeGeometry(0.33, 0.38, 7).translate(0, 0.62, 0),
      new THREE.ConeGeometry(0.22, 0.32, 7).translate(0, 0.84, 0),
    ];
    const g = mergeSimple(parts);
    // 樹幹著棕色、樹冠著深綠（頂點色）
    const col = new Float32Array(g.attributes.position.count * 3);
    const trunkCount = parts[0].attributes.position.count;
    for (let i = 0; i < g.attributes.position.count; i++) {
      const c = i < trunkCount ? [0.42, 0.28, 0.17] : [1, 1, 1];
      col.set(c, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  })(),
  rock: new THREE.DodecahedronGeometry(1, 0),
  flower: new THREE.PlaneGeometry(0.16, 0.16).rotateX(-Math.PI / 2),
};

/** 把幾個非索引化的幾何體合併成一個（只合併 position、normal） */
const SHARED = new Set();

function mergeSimple(list) {
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const n = flat.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3);
  const nrm = new Float32Array(n * 3);
  let o = 0;
  for (const g of flat) {
    pos.set(g.attributes.position.array, o * 3);
    nrm.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return out;
}

Object.values(geos).forEach((g) => SHARED.add(g));

function flowerTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const x = cv.getContext('2d');
  x.fillStyle = '#ffffff';
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    x.beginPath();
    x.ellipse(16 + Math.cos(a) * 7, 16 + Math.sin(a) * 7, 6, 4, a, 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = '#fff2a0';
  x.beginPath();
  x.arc(16, 16, 4, 0, Math.PI * 2);
  x.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const FLOWER_COLORS = ['#ffffff', '#ffe066', '#ff9ec4', '#c4b2ff'].map((c) => new THREE.Color(c));

export class Scatter {
  /** reserved(x, z)：回傳 true 表示這裡要留空（採集點、設施附近） */
  constructor(scene, { reserved = () => false } = {}) {
    this.scene = scene;
    this.reserved = reserved;
    this.chunks = new Map();
    this.onObstacle = null;
    this.leafScale = 1; // 葉片顯示距離倍率（QualitySystem）
    this.mats = {
      trunk: toon('#8a5a36'),
      blob: toon('#ffffff'),
      pine: toon('#ffffff', { vertexColors: true }),
      rock: toon('#9a978f'),
      bush: toon('#ffffff'),
      flower: new THREE.MeshLambertMaterial({ map: flowerTexture(), alphaTest: 0.5, side: THREE.DoubleSide }),
    };
    this.mats.flower.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', NO_FLIP_NORMAL);
    };
  }

  /** 每幀呼叫：建立附近區塊（每幀最多 budget 個）、切換遠近顯示、釋放太遠的區塊 */
  update(px, pz, budget = 2) {
    const ci = Math.floor(px / CHUNK);
    const cj = Math.floor(pz / CHUNK);
    const R = Math.ceil(VIEW / CHUNK);
    const want = [];
    const leafD = LEAF_NEAR * this.leafScale + CHUNK * 0.5;
    for (let i = ci - R; i <= ci + R; i++) {
      for (let j = cj - R; j <= cj + R; j++) {
        const d = Math.hypot((i + 0.5) * CHUNK - px, (j + 0.5) * CHUNK - pz);
        if (d < VIEW + CHUNK * 0.7 && !this.chunks.has(`${i},${j}`)) want.push([d, i, j]);
      }
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of want.slice(0, budget)) this.build(i, j);

    for (const [k, c] of this.chunks) {
      const d = Math.hypot(c.cx - px, c.cz - pz);
      if (d > DROP) {
        this.release(k, c);
        continue;
      }
      c.group.visible = d < VIEW + CHUNK * 0.7;
      if (c.leaves) c.leaves.visible = d < leafD;
      else if (d < leafD && c.blobs.length) c.leaves = buildCanopies(c.group, c.blobs, seeded(c.seed + 9), { density: 34 });
    }
  }

  /** 傳送後：立刻把玩家附近都建好 */
  warm(px, pz) {
    this.update(px, pz, 999);
    this.update(px, pz, 0);
  }

  release(k, c) {
    this.scene.remove(c.group);
    c.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !SHARED.has(o.geometry)) o.geometry.dispose(); // 葉片卡片的幾何體是每個區塊自己的
    });
    // 碰撞資料保留在 CollisionSystem（同一個區塊再建立時不重複加入）
    this.chunks.delete(k);
    this.releasedKeys = this.releasedKeys || new Set();
    this.releasedKeys.add(k);
  }

  build(i, j) {
    const key = `${i},${j}`;
    const seed = ((i * 73856093) ^ (j * 19349663)) >>> 0;
    const rand = seeded(seed);
    const x0 = i * CHUNK;
    const z0 = j * CHUNK;
    const cx = x0 + CHUNK / 2;
    const cz = z0 + CHUNK / 2;
    const group = new THREE.Group();
    const firstTime = !this.releasedKeys?.has(key);
    const addObstacle = (o) => firstTime && this.onObstacle?.(o);
    const items = { trees: [], pines: [], rocks: [], bushes: [], flowers: [] };
    const blobs = [];

    for (const kind of Object.keys(items)) {
      // 依區塊中心的區域決定基本數量，每個點再各自檢查
      const tries = Math.max(...Object.values(DENSITY).map((d) => d[kind]));
      for (let n = 0; n < tries; n++) {
        const x = x0 + rand() * CHUNK;
        const z = z0 + rand() * CHUNK;
        const r1 = rand();
        const r2 = rand();
        if (x * x + z * z > MAP_R2) continue; // 地圖圈外（高塔內部）不長東西
        const zone = zoneAt(x, z);
        const dens = DENSITY[zone];
        if (!dens || n >= dens[kind]) continue;
        // 森林：雜訊決定林間空地；平原：只在樹叢雜訊高的地方長樹
        const nz = vnoise(x * 0.012, z * 0.012);
        if (kind === 'trees' && zone === 'forest' && nz < 0.32) continue;
        if (kind === 'trees' && zone !== 'forest' && nz < (zone === 'maze' ? 0.42 : 0.62)) continue;
        if (kind === 'pines' && nz < 0.45) continue;
        if (kind === 'flowers' && vnoise(x * 0.05 + 7, z * 0.05) < 0.5) continue;
        const margin = kind === 'flowers' ? 0 : 2;
        if (isBuiltUp(x, z, margin) || (kind !== 'flowers' && this.reserved(x, z))) continue;
        items[kind].push({ x, z, r1, r2 });
      }
    }

    // 闊葉樹：樹幹＋兩顆樹冠球
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const S = new THREE.Vector3();
    const P = new THREE.Vector3();
    const E = new THREE.Euler();
    const C = new THREE.Color();
    if (items.trees.length) {
      const trunks = new THREE.InstancedMesh(geos.trunk, this.mats.trunk, items.trees.length);
      const balls = new THREE.InstancedMesh(geos.blob, this.mats.blob, items.trees.length * 2);
      items.trees.forEach((t, k) => {
        const forest = zoneAt(t.x, t.z) === 'forest';
        const sc = (forest ? 1.0 : 0.85) + t.r1 * (forest ? 1.1 : 0.8);
        const rot = t.r2 * Math.PI * 2;
        const gy = heightAt(t.x, t.z) - 0.15;
        trunks.setMatrixAt(k, M.compose(P.set(t.x, gy, t.z), Q.setFromEuler(E.set(0, rot, 0)), S.set(sc, sc * (forest ? 1.35 : 1), sc)));
        const hy = forest ? 1.35 : 1;
        const ox = 0.3 * sc * Math.cos(rot);
        const oz = -0.3 * sc * Math.sin(rot);
        const tint = forest ? new THREE.Color(0.82, 0.96, 0.82) : null;
        // 同樣兩顆樹冠實例，改用不對稱比例與偏移，減少複製貼上的球形感。
        const crownWide = 0.9 + t.r1 * 0.22;
        const crownLean = (t.r2 - 0.5) * 0.42 * sc;
        const b1 = { x: t.x + crownLean, y: gy + 2.85 * sc * hy, z: t.z - crownLean * 0.45, r: 1.58 * sc, tint };
        const b2 = { x: t.x + ox + crownLean * 0.6, y: gy + (3.75 + t.r2 * 0.28) * sc * hy, z: t.z + oz, r: 1.12 * sc, tint };
        b1.scale = [crownWide, 0.88 + t.r2 * 0.18, 1.08 - t.r1 * 0.16];
        b2.scale = [0.92 + t.r2 * 0.18, 0.92 + t.r1 * 0.16, 1.08 - t.r2 * 0.14];
        blobs.push(b1, b2);
        [b1, b2].forEach((b, m) => {
          balls.setMatrixAt(k * 2 + m, M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set((t.r1 - 0.5) * 0.12, rot, (t.r2 - 0.5) * 0.14)), S.set(b.r * 0.92 * b.scale[0], b.r * 0.92 * b.scale[1], b.r * 0.92 * b.scale[2])));
          C.set(m ? '#639b43' : '#4e8738').offsetHSL((t.r2 - 0.5) * 0.025, (t.r1 - 0.5) * 0.08, (t.r1 - 0.5) * 0.055);
          if (tint) C.multiply(tint);
          balls.setColorAt(k * 2 + m, C);
        });
        addObstacle({ x: t.x, z: t.z, r: 0.45 * sc });
      });
      trunks.castShadow = balls.castShadow = true;
      trunks.computeBoundingSphere();
      balls.computeBoundingSphere();
      group.add(trunks, balls);
    }
    // 松樹（高地）
    if (items.pines.length) {
      const pines = new THREE.InstancedMesh(geos.pine, this.mats.pine, items.pines.length);
      items.pines.forEach((t, k) => {
        const h = 7 + t.r1 * 7;
        pines.setMatrixAt(k, M.compose(P.set(t.x, heightAt(t.x, t.z) - 0.2, t.z), Q.setFromEuler(E.set(0, t.r2 * 6.28, 0)), S.set(h * 0.55, h, h * 0.55)));
        C.setHSL(0.31 + t.r2 * 0.04, 0.45, 0.22 + t.r1 * 0.08);
        pines.setColorAt(k, C);
        addObstacle({ x: t.x, z: t.z, r: 0.5 });
      });
      pines.castShadow = true;
      pines.computeBoundingSphere();
      group.add(pines);
    }
    // 石頭：矮的跳得上去
    if (items.rocks.length) {
      const rocks = new THREE.InstancedMesh(geos.rock, this.mats.rock, items.rocks.length);
      items.rocks.forEach((t, k) => {
        const high = zoneAt(t.x, t.z) === 'highland';
        const r = 0.4 + t.r1 * (high ? 2.2 : 1.1);
        const gy = heightAt(t.x, t.z);
        rocks.setMatrixAt(k, M.compose(P.set(t.x, gy + r * 0.5, t.z), Q.setFromEuler(E.set(t.r2 * 3, t.r1 * 5, t.r2 * 2)), S.set(r, r * 0.7, r)));
        C.setHSL(0.075 + (t.r1 - 0.5) * 0.025, 0.07 + t.r2 * 0.035, 0.43 + t.r2 * 0.16);
        rocks.setColorAt(k, C);
        addObstacle({ x: t.x, z: t.z, r: r * 0.9, h: gy + r * 1.15 }); // h 是絕對高度
      });
      rocks.castShadow = rocks.receiveShadow = true;
      rocks.computeBoundingSphere();
      group.add(rocks);
    }
    // 灌木：可以穿過
    if (items.bushes.length) {
      const bushes = new THREE.InstancedMesh(geos.blob, this.mats.bush, items.bushes.length);
      items.bushes.forEach((t, k) => {
        const r = 0.5 + t.r1 * 0.6;
        bushes.setMatrixAt(k, M.compose(P.set(t.x, heightAt(t.x, t.z) + r * 0.45, t.z), Q.identity(), S.set(r * 1.3, r * 0.8, r * 1.3)));
        C.setHSL(0.25 + t.r2 * 0.075, 0.48 + t.r1 * 0.12, 0.23 + t.r1 * 0.11);
        bushes.setColorAt(k, C);
      });
      bushes.castShadow = true;
      bushes.computeBoundingSphere();
      group.add(bushes);
    }
    // 小花
    if (items.flowers.length) {
      const flowers = new THREE.InstancedMesh(geos.flower, this.mats.flower, items.flowers.length);
      items.flowers.forEach((t, k) => {
        Q.setFromEuler(E.set((t.r1 - 0.5) * 0.4, t.r2 * 6.28, (t.r2 - 0.5) * 0.4));
        flowers.setMatrixAt(k, M.compose(P.set(t.x, heightAt(t.x, t.z) + 0.17 + t.r1 * 0.1, t.z), Q, S.setScalar(0.8 + t.r2 * 0.6)));
        flowers.setColorAt(k, FLOWER_COLORS[Math.floor(t.r1 * 4)]);
      });
      flowers.computeBoundingSphere();
      group.add(flowers);
    }

    this.scene.add(group);
    this.chunks.set(key, { group, blobs, seed, cx, cz, leaves: null });
  }
}
