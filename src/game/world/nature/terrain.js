import { GrassMask } from './grassMask.js';
import * as THREE from 'three';
import { heightTexture, HEIGHT_GLSL, EXT } from './height.js';
import { START_TOWN, MINE_TOWN, TOWER_TOWN, BOSS_PLAZA, MOUNTAIN, PONDS } from '../../../data/worldMap.js';
import { ROAD_SEGS } from '../core/layout.js';
import { TOWN, streetDistanceField } from '../town/startStreets.js';
import { PBR_LOOK } from '../core/pbrLook.js';

/**
 * 地面與草地。
 * 地面和草用同一套 GLSL 配色函式（依世界座標與區域混出草色、土路、城鎮石板街、山岩、迷宮廢墟石板），
 * 所以草會自然融進地面，土路邊緣也是不規則的。
 * 不長草的地方由 bareMask 決定；JS 版的判斷在 world/core/layout.js（isBuiltUp）。
 */

const f = (n) => n.toFixed(2);
const vec2 = (x, z) => `vec2(${f(x)}, ${f(z)})`;
const NP = PONDS.length;

/**
 * 道路距離貼圖：道路是幾百段的彎曲折線，shader 每個像素逐段算太慢，
 * 所以先在 JS 算好「離路邊多遠」存成貼圖（每 ROAD_PX 公尺一格，涵蓋 ±EXT，線性內插）。
 * 存的是 clamp(距離, ROAD_LO, ROAD_HI) 對應到 0~255。
 */
const ROAD_PX = 2;
const ROAD_LO = -6;
const ROAD_HI = 10;
const ROAD_N = Math.round((EXT * 2) / ROAD_PX);
let roadTex = null;
export function roadTexture() {
  if (roadTex) return roadTex;
  const data = new Uint8Array(ROAD_N * ROAD_N).fill(255);
  const k = 255 / (ROAD_HI - ROAD_LO);
  for (const s of ROAD_SEGS) {
    const reach = s.w + ROAD_HI;
    const i0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - reach + EXT) / ROAD_PX));
    const i1 = Math.min(ROAD_N - 1, Math.ceil((Math.max(s.ax, s.bx) + reach + EXT) / ROAD_PX));
    const j0 = Math.max(0, Math.floor((Math.min(s.az, s.bz) - reach + EXT) / ROAD_PX));
    const j1 = Math.min(ROAD_N - 1, Math.ceil((Math.max(s.az, s.bz) + reach + EXT) / ROAD_PX));
    const ex = s.bx - s.ax;
    const ez = s.bz - s.az;
    const ee = ex * ex + ez * ez || 1;
    for (let j = j0; j <= j1; j++) {
      const z = -EXT + (j + 0.5) * ROAD_PX;
      for (let i = i0; i <= i1; i++) {
        const x = -EXT + (i + 0.5) * ROAD_PX;
        const t = Math.max(0, Math.min(1, ((x - s.ax) * ex + (z - s.az) * ez) / ee));
        const d = Math.hypot(x - s.ax - ex * t, z - s.az - ez * t) - s.w;
        const v = Math.round((Math.max(ROAD_LO, Math.min(ROAD_HI, d)) - ROAD_LO) * k);
        const idx = j * ROAD_N + i;
        if (v < data[idx]) data[idx] = v;
      }
    }
  }
  roadTex = new THREE.DataTexture(data, ROAD_N, ROAD_N, THREE.RedFormat, THREE.UnsignedByteType);
  roadTex.magFilter = roadTex.minFilter = THREE.LinearFilter;
  roadTex.needsUpdate = true;
  return roadTex;
}

/** 起始之鎮的街道距離貼圖（局部座標 ±ST_HALF 公尺） */
const ST_HALF = 280;
const ST_PX = 0.5;
const ST_LIMIT = 2;
let streetTex = null;
function streetTexture() {
  if (streetTex) return streetTex;
  const { data, n } = streetDistanceField(ST_HALF, ST_PX, ST_LIMIT);
  streetTex = new THREE.DataTexture(Uint8Array.from(data, (d) => Math.round(((d + ST_LIMIT) / (ST_LIMIT * 2)) * 255)), n, n, THREE.RedFormat, THREE.UnsignedByteType);
  streetTex.magFilter = streetTex.minFilter = THREE.LinearFilter;
  streetTex.needsUpdate = true;
  return streetTex;
}

/** 雜訊貼圖：256×256 個亂數，可無縫平鋪。shader 的 vn() 用一次線性取樣代替四次 sin 雜湊 */
let noiseTex = null;
function noiseTexture() {
  if (noiseTex) return noiseTex;
  const N = 256;
  const data = new Uint16Array(N * N);
  const fr = (v) => v - Math.floor(v);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) data[j * N + i] = THREE.DataUtils.toHalfFloat(fr(Math.sin(i * 127.1 + j * 311.7) * 43758.5453));
  noiseTex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.HalfFloatType);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = noiseTex.minFilter = THREE.LinearFilter;
  noiseTex.needsUpdate = true;
  return noiseTex;
}

/** TERRAIN_GLSL 用到的貼圖（地面、草地都要掛） */
const terrainUniforms = () => ({ uRoad: { value: roadTexture() }, uStreet: { value: streetTexture() }, uNoise: { value: noiseTexture() } });

export const TERRAIN_GLSL = /* glsl */ `
uniform sampler2D uRoad, uStreet, uNoise;
const float PLAZA_R = ${f(TOWN.plazaR)};
const int NP = ${NP};
const vec3 PONDS[NP] = vec3[NP](${PONDS.map((p) => `vec3(${f(p.x)}, ${f(p.z)}, ${f(p.r)})`).join(', ')});
const vec2 ST = ${vec2(START_TOWN.x, START_TOWN.z)};
const vec2 MT = ${vec2(MINE_TOWN.x, MINE_TOWN.z)};
const vec2 TT = ${vec2(TOWER_TOWN.x, TOWER_TOWN.z)};
const vec2 BP = ${vec2(BOSS_PLAZA.x, BOSS_PLAZA.z)};

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return textureLod(uNoise, (i + f + 0.5) / 256.0, 0.0).r; }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vn(p); p *= 2.03; a *= 0.5; } return s; }
vec2 toAxis(vec2 w){ return vec2(w.x - w.y, w.x + w.y) * 0.70710678; }

// 區域權重：西北森林（暗綠）、東北高地（偏黃的乾草）
float forestW(vec2 w){ vec2 a = toAxis(w); return smoothstep(25.0, -25.0, a.y + (fbm(w*0.006) - 0.5)*160.0) * (1.0 - smoothstep(120.0, 150.0, a.x)); }
float highW(vec2 w){ return smoothstep(${f(MOUNTAIN.u1 - 10)}, ${f(MOUNTAIN.u1 + 60)}, toAxis(w).x); }

vec3 grassCol(vec2 w){
  float n = fbm(w*0.07);
  vec3 g = mix(vec3(0.075, 0.205, 0.045), vec3(0.22, 0.43, 0.085), n);
  g = mix(g, vec3(0.38, 0.40, 0.10), smoothstep(0.55, 0.8, fbm(w*0.025 + 3.0))*0.55); // 偏黃的乾草區
  g = mix(g, g*vec3(0.66, 0.84, 0.68), forestW(w));
  g = mix(g, g*vec3(1.12, 0.98, 0.72) + vec3(0.04, 0.03, 0.0), highW(w)*0.85);
  return g * (0.88 + 0.24*fbm(w*0.6 + 7.0));
}
float roadMask(vec2 w){
  float d = texture2D(uRoad, (w + ${f(EXT)}) / ${f(ROAD_N * ROAD_PX)}).r * ${f(ROAD_HI - ROAD_LO)} + ${f(ROAD_LO)}; // 道路距離貼圖（roadTexture）
  float e = (vn(w*1.3) - 0.5)*0.9;
  return 1.0 - smoothstep(-0.6 + e, 0.25 + e, d);
}
// 起始之鎮的磚塊街道（街道網在 startStreets.js），邊緣不規則
float startStreetD(vec2 q){ return texture2D(uStreet, q / ${f(ST_HALF * 2)} + 0.5).r * ${f(ST_LIMIT * 2)} - ${f(ST_LIMIT)}; }
float startStreet(vec2 w){
  vec2 q = w - ST;
  if (dot(q, q) > 278.0*278.0) return 0.0;
  float e = (vn(w*0.9) - 0.5)*0.7;
  return 1.0 - smoothstep(-0.35 + e, 0.2 + e, startStreetD(q));
}
// 土黃色磚塊（順砌），磚縫偏暗、偶爾有幾塊顏色深淺不同、低窪處有泥土
vec3 brickCol(vec2 w){
  vec2 q = w / vec2(0.84, 0.42);
  q.x += floor(q.y) * 0.5;
  vec2 id = floor(q), fr = fract(q);
  float m = min(min(fr.x, 1.0 - fr.x) * 0.84, min(fr.y, 1.0 - fr.y) * 0.42);
  float seam = 1.0 - smoothstep(0.015, 0.045, m);
  float h = h21(id);
  vec3 s = mix(vec3(0.60, 0.41, 0.19), vec3(0.76, 0.56, 0.29), h);
  s = mix(s, vec3(0.58, 0.32, 0.18), step(0.9, h)); // 偶爾一塊偏紅的磚
  s *= 0.9 + 0.16*vn(w*2.7);
  s = mix(s, vec3(0.48, 0.38, 0.25), smoothstep(0.58, 0.82, fbm(w*0.12 + 4.0))*0.4);
  return mix(s, vec3(0.36, 0.28, 0.18), seam*0.85);
}
// 圓形廣場：一圈一圈的弧形磚，每隔幾圈一道深色石帶；祭壇周圍是淺色石板
vec3 ringBrick(vec2 q){
  float r = length(q), a = atan(q.y, q.x);
  float rw = 0.5, ring = floor(r / rw);
  float u = a * max(r, 1.0) / 0.95 + ring * 0.5;
  vec2 id = vec2(floor(u), ring), fr = vec2(fract(u), fract(r / rw));
  float m = min(min(fr.x, 1.0 - fr.x) * 0.95, min(fr.y, 1.0 - fr.y) * rw);
  float seam = 1.0 - smoothstep(0.015, 0.045, m);
  float h = h21(id);
  vec3 s = mix(vec3(0.60, 0.41, 0.19), vec3(0.76, 0.56, 0.29), h) * (0.9 + 0.16*vn(q*2.7));
  float band = step(0.5, fract(ring / 12.0 + 0.04)) * (1.0 - step(1.0/12.0 + 0.5, fract(ring / 12.0 + 0.04)));
  s = mix(s, vec3(0.42, 0.36, 0.30) * (0.9 + 0.2*h), band); // 深色石帶
  s = mix(s, vec3(0.70, 0.66, 0.58) * (0.92 + 0.12*h), 1.0 - step(10.5, r)); // 祭壇周圍的石板
  return mix(s, vec3(0.36, 0.28, 0.18), seam*0.85);
}
vec3 townPave(vec2 w){
  vec2 q = w - ST;
  return length(q) < PLAZA_R ? ringBrick(q) : brickCol(w);
}
float startIn(vec2 w){ return 1.0 - smoothstep(248.0, 251.0, length(w - ST)); }
float mineR(float a){ return 62.0 * (1.0 + 0.17 * sin(2.0 * a + 0.7) + 0.1 * sin(3.0 * a + 2.1) + 0.05 * sin(5.0 * a + 0.3)); }
// 礦工小鎮（外形不規則，和 worldMap.js › mineRadius 一樣）：地面是被踩過的草地，路是泥土路（ROADS）
float mineMask(vec2 w){ vec2 q = w - MT; return 1.0 - smoothstep(-2.0, 2.0, length(q) - mineR(atan(q.x, q.y))); }
float towerTownMask(vec2 w){ return 1.0 - smoothstep(${f(TOWER_TOWN.radius)}, ${f(TOWER_TOWN.radius + 1)}, length(w - TT)); }
float arenaMask(vec2 w){ return 1.0 - smoothstep(${f(BOSS_PLAZA.radius - 1)}, ${f(BOSS_PLAZA.radius + 0.6)} + (vn(w*0.9) - 0.5)*1.2, length(w - BP)); }
float mountMask(vec2 w){ float u = toAxis(w).x; return smoothstep(${f(MOUNTAIN.u0 - 8)}, ${f(MOUNTAIN.u0)}, u) * (1.0 - smoothstep(${f(MOUNTAIN.u1)}, ${f(MOUNTAIN.u1 + 8)}, u)); }
float pondEdge(vec2 w){
  float m = 0.0;
  for (int i = 0; i < NP; i++) m = max(m, 1.0 - smoothstep(PONDS[i].z + 1.0, PONDS[i].z + 3.5, length(w - PONDS[i].xy)));
  return m;
}
// 護城河（含兩岸 1.5 公尺）
float moatMask(vec2 w){ float r = length(w - ST); return 1.0 - smoothstep(${f((START_TOWN.moat[1] - START_TOWN.moat[0]) / 2 + 0.5)}, ${f((START_TOWN.moat[1] - START_TOWN.moat[0]) / 2 + 2)}, abs(r - ${f((START_TOWN.moat[0] + START_TOWN.moat[1]) / 2)})); }
// 不長草：道路、石板街、小鎮、廣場、山脈、水池邊、護城河
float bareMask(vec2 w){
  float m = max(roadMask(w), startStreet(w));
  m = max(m, towerTownMask(w));
  m = max(m, arenaMask(w));
  m = max(m, moatMask(w));
  return max(m, max(mountMask(w), pondEdge(w)));
}
vec3 pathCol(vec2 w){
  vec3 p = mix(vec3(0.30, 0.20, 0.10), vec3(0.50, 0.37, 0.20), fbm(w*0.9));
  return p * (0.9 + 0.2*vn(w*7.0)); // 細碎的土粒
}
// 石板：cell 是石塊大小，row 錯縫
vec3 cobbleCol(vec2 w, float cell, vec3 c1, vec3 c2){
  vec2 q = w / cell;
  q.x += floor(q.y) * 0.5;
  vec2 id = floor(q), fr = fract(q);
  float seam = 1.0 - smoothstep(0.0, 0.07, min(min(fr.x, 1.0 - fr.x), min(fr.y, 1.0 - fr.y)));
  vec3 s = mix(c1, c2, h21(id)) * (0.92 + 0.16*vn(w*3.0));
  return s * (1.0 - seam*0.45);
}
vec3 arenaCol(vec2 w){
  vec3 s = cobbleCol(w - BP, 1.6, vec3(0.33, 0.30, 0.27), vec3(0.46, 0.43, 0.38));
  return mix(s, vec3(0.16, 0.24, 0.08), smoothstep(0.62, 0.8, fbm(w*0.5 + 11.0))*0.7); // 石縫長苔
}
vec3 rockCol(vec2 w){
  vec3 r = mix(vec3(0.30, 0.28, 0.26), vec3(0.45, 0.42, 0.38), fbm(w*0.3));
  return r * (0.85 + 0.2*vn(w*4.0));
}
// 每一層先算遮罩，用得到才算顏色（大部分的像素只會用到一兩層）
vec3 groundCol(vec2 w){
  float pond = pondEdge(w), mount = mountMask(w), arena = arenaMask(w), tt = towerTownMask(w);
  float street = startStreet(w), road = roadMask(w);
  vec3 c = vec3(0.24, 0.19, 0.12);
  if (pond >= 1.0) return c;
  if (mount >= 1.0) return mix(rockCol(w), c, pond);
  if (max(max(street, tt), max(arena, road)) < 1.0) {
    c = grassCol(w) * 0.85;
    float town = startIn(w)*0.6, mine = mineMask(w)*0.55;
    if (max(max(town, mine), road) > 0.0) {
      vec3 p = pathCol(w);
      c = mix(c, c*0.8 + p*0.25, town); // 城裡被踩過的草地
      c = mix(c, c*0.75 + p*0.3, mine); // 礦工小鎮裡被踩過的草地
      c = mix(c, p, road);
    }
  } else if (road >= 1.0) c = pathCol(w);
  if (street > 0.0) c = mix(c, townPave(w), street);
  if (tt > 0.0) c = mix(c, cobbleCol(w, 1.4, vec3(0.45, 0.43, 0.42), vec3(0.62, 0.60, 0.58)), tt);
  if (arena > 0.0) c = mix(c, arenaCol(w), arena);
  if (mount > 0.0) c = mix(c, rockCol(w), mount);
  return mix(c, vec3(0.24, 0.19, 0.12), pond);
}
`;

/** 地面材質：依世界座標算顏色 */
export function terrainMaterial() {
  const m = PBR_LOOK
    ? new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0 }) // 半寫實外觀（world/core/pbrLook.js）
    : new THREE.MeshLambertMaterial({ color: '#ffffff' });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, terrainUniforms());
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
    sh.fragmentShader = 'varying vec3 vWP;\n' + TERRAIN_GLSL + sh.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n  diffuseColor.rgb = groundCol(vWP.xz);'
    );
  };
  return m;
}

const BLADE_H = 0.26;

/**
 * 草地：固定數量的草葉，鋪在玩家周圍 radius 公尺內。
 * 每根草有固定的世界座標（用 mod 環繞），玩家走動時遠處的草會「繞」到前方，看起來就是一整片草原。
 * 回傳 { mesh, update(time, center) }。
 */
export function buildGrass(scene, { count = 90000, radius = 24, seed = 3 } = {}) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;

  const blade = new THREE.PlaneGeometry(0.045, BLADE_H, 1, 2);
  blade.translate(0, BLADE_H / 2, 0);
  const bp = blade.attributes.position;
  for (let i = 0; i < bp.count; i++) bp.setX(i, bp.getX(i) * (1 - bp.getY(i) / (BLADE_H * 1.03))); // 往尖端收細

  const geo = new THREE.InstancedBufferGeometry();
  geo.index = blade.index;
  geo.setAttribute('position', blade.attributes.position);
  geo.setAttribute('normal', blade.attributes.normal);
  geo.setAttribute('uv', blade.attributes.uv);
  const off = new Float32Array(count * 2);
  const rndA = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    off[i * 2] = (rnd() * 2 - 1) * radius;
    off[i * 2 + 1] = (rnd() * 2 - 1) * radius;
    rndA.set([rnd() * Math.PI * 2, 0.7 + rnd() * 0.7, 0.6 + rnd() * 0.8, rnd() * 6.28], i * 4);
  }
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rndA, 4));
  geo.instanceCount = count;

  const mask = new GrassMask();
  const uniforms = { uT: { value: 0 }, uCenter: { value: new THREE.Vector2() }, uR: { value: radius }, uHeight: { value: heightTexture() }, ...terrainUniforms(), uMask: { value: mask.texture }, uMaskC: { value: mask.center }, uMaskS: { value: mask.span } };
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader =
      `uniform float uT; uniform vec2 uCenter; uniform float uR;
       uniform sampler2D uMask; uniform vec2 uMaskC; uniform float uMaskS;
       attribute vec2 aOff; attribute vec4 aRnd;
       varying vec3 vWP; varying float vH;\n` +
      TERRAIN_GLSL +
      HEIGHT_GLSL +
      sh.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0); // 草葉法線朝上，背光面不會變黑')
        .replace(
          '#include <begin_vertex>',
          `vec2 rel = mod(aOff - uCenter + uR, 2.0 * uR) - uR;
           vec2 wxz = uCenter + rel;
           float fade = (1.0 - smoothstep(uR * 0.72, uR, length(rel))) * (1.0 - smoothstep(0.3, 0.6, bareMask(wxz)));
           fade *= 1.0 - step(0.5, texture2D(uMask, (wxz - uMaskC) / uMaskS + 0.5).r); // 建築地板、菜園底下（grassMask.js）
           float hh = position.y / ${BLADE_H.toFixed(3)};
           vec3 p = position;
           p.y *= aRnd.z;
           p *= aRnd.y * fade;
           float cs = cos(aRnd.x), sn = sin(aRnd.x);
           p.xz = mat2(cs, -sn, sn, cs) * p.xz;
           p.x += (sin(uT * 1.7 + wxz.x * 0.35 + wxz.y * 0.2 + aRnd.w) * 0.08 + sin(uT * 3.1 + wxz.y * 1.3) * 0.02) * hh * hh * fade;
           vec3 transformed = vec3(wxz.x, terrainH(wxz), wxz.y) + p;
           vWP = transformed;
           vH = hh;`
        );
    sh.fragmentShader =
      'varying vec3 vWP; varying float vH;\n' +
      TERRAIN_GLSL +
      sh.fragmentShader
        // 草葉是雙面的：背面也用朝上的法線打光，不然從背面看到的草葉會整片變黑
        .replace(
          '#include <normal_fragment_begin>',
          'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'
        )
        .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec3 gc = grassCol(vWP.xz);
         diffuseColor.rgb = mix(gc * 0.7, gc * 1.5 + vec3(0.05, 0.05, 0.0), vH); // 根部暗、尖端亮`
      );
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  skipInOverridePasses(mesh, geo);
  scene.add(mesh);

  return {
    mesh,
    /** 草葉數量（畫質設定用；位置是亂數，少畫就是均勻變疏） */
    setCount(n) {
      geo.instanceCount = Math.min(count, n);
    },
    update(time, center) {
      uniforms.uT.value = time;
      uniforms.uCenter.value.set(center.x, center.z);
      mask.update(center.x, center.z);
    },
  };
}

/**
 * 後製的環境光遮蔽會用自己的材質重畫整個場景，草葉的位置是在 shader 裡算的，
 * 換了材質就會全部擠在原點。所以遇到不是自己材質的那一次繪製，就暫時不畫。
 */
export function skipInOverridePasses(mesh, geo) {
  const own = mesh.material;
  const ibg = !!geo.isInstancedBufferGeometry;
  let saved = null;
  mesh.onBeforeRender = (renderer, scene, camera, g, material) => {
    if (material === own) return;
    saved = ibg ? geo.instanceCount : mesh.count;
    if (ibg) geo.instanceCount = 0;
    else mesh.count = 0;
  };
  mesh.onAfterRender = () => {
    if (saved === null) return;
    if (ibg) geo.instanceCount = saved;
    else mesh.count = saved;
    saved = null;
  };
}

