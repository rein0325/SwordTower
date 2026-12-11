import * as THREE from 'three';
import { WORLD } from '../../data/config.js';

/**
 * 地面與草地。
 * 地面和草用同一套 GLSL 配色函式（依世界座標的雜訊混出深淺草色、乾草、土路、廣場石板），
 * 所以草會自然融進地面，土路邊緣也是不規則的。
 * 不長草的地方（土路、營地、BOSS 廣場、池塘）由 bareMask 決定，JS 版 isBare 給擺放花朵用。
 */

const [CAMP_X, , CAMP_Z] = WORLD.camp;
const [ARENA_X, , ARENA_Z] = WORLD.bossSpawn;
const POND = WORLD.gatherNodes.find(([t]) => t === 'pond')?.[1] || [999, 0, 999];
const v = (n) => n.toFixed(2);

export const TERRAIN_GLSL = /* glsl */ `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vn(p); p *= 2.03; a *= 0.5; } return s; }

vec3 grassCol(vec2 w){
  float n = fbm(w*0.07);
  vec3 g = mix(vec3(0.06, 0.19, 0.03), vec3(0.20, 0.42, 0.07), n);
  g = mix(g, vec3(0.38, 0.40, 0.10), smoothstep(0.55, 0.8, fbm(w*0.025 + 3.0))*0.55); // 偏黃的乾草區
  return g * (0.88 + 0.24*fbm(w*0.6 + 7.0));
}
// 土路與營地：0 = 草地，1 = 泥土
float pathMask(vec2 w){
  float d = abs(w.x + sin(w.y*0.15)*0.4);
  float edge = 2.0 + (vn(w*1.3) - 0.5)*0.9;
  float m = 1.0 - smoothstep(edge - 0.6, edge + 0.25, d);
  m *= smoothstep(-18.0, -15.0, w.y) * (1.0 - smoothstep(${v(CAMP_Z - 1)}, ${v(CAMP_Z + 2)}, w.y));
  float camp = 1.0 - smoothstep(7.0, 9.5 + (vn(w*1.1) - 0.5)*1.5, length(w - vec2(${v(CAMP_X)}, ${v(CAMP_Z)})));
  return max(m, camp);
}
// BOSS 廣場的石板：0 = 外面，1 = 廣場
float arenaMask(vec2 w){
  return 1.0 - smoothstep(14.2, 15.4 + (vn(w*0.9) - 0.5)*1.2, length(w - vec2(${v(ARENA_X)}, ${v(ARENA_Z)})));
}
// 不長草：土路、營地、廣場、池塘
float bareMask(vec2 w){
  float pond = 1.0 - smoothstep(4.6, 5.4, length(w - vec2(${v(POND[0])}, ${v(POND[2])})));
  return max(max(pathMask(w), arenaMask(w)), pond);
}
vec3 pathCol(vec2 w){
  vec3 p = mix(vec3(0.30, 0.20, 0.10), vec3(0.50, 0.37, 0.20), fbm(w*0.9));
  return p * (0.9 + 0.2*vn(w*7.0)); // 細碎的土粒
}
vec3 arenaCol(vec2 w){
  vec2 q = w - vec2(${v(ARENA_X)}, ${v(ARENA_Z)});
  vec2 cell = floor(q / 1.6);
  vec2 f = fract(q / 1.6);
  float seam = 1.0 - smoothstep(0.0, 0.06, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
  vec3 s = mix(vec3(0.33, 0.30, 0.27), vec3(0.46, 0.43, 0.38), h21(cell)) * (0.92 + 0.16*vn(w*3.0));
  s = mix(s, vec3(0.16, 0.24, 0.08), smoothstep(0.62, 0.8, fbm(w*0.5 + 11.0))*0.7); // 石縫長苔
  return s * (1.0 - seam*0.45);
}
vec3 groundCol(vec2 w){
  vec3 c = mix(grassCol(w) * 0.85, pathCol(w), pathMask(w));
  return mix(c, arenaCol(w), arenaMask(w));
}
`;

/** JS 版的「不長草」判斷（大致對應 bareMask，用來擺放花朵） */
export function isBare(x, z) {
  if (Math.abs(x + Math.sin(z * 0.15) * 0.4) < 2.7 && z > -18 && z < CAMP_Z + 2) return true;
  if (Math.hypot(x - CAMP_X, z - CAMP_Z) < 10) return true;
  if (Math.hypot(x - ARENA_X, z - ARENA_Z) < 16) return true;
  if (Math.hypot(x - POND[0], z - POND[2]) < 5.6) return true;
  return false;
}

/** 地面材質：依世界座標算顏色 */
export function terrainMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  m.onBeforeCompile = (sh) => {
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

  const blade = new THREE.PlaneGeometry(0.045, BLADE_H, 1, 3);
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

  const uniforms = { uT: { value: 0 }, uCenter: { value: new THREE.Vector2() }, uR: { value: radius } };
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader =
      `uniform float uT; uniform vec2 uCenter; uniform float uR;
       attribute vec2 aOff; attribute vec4 aRnd;
       varying vec3 vWP; varying float vH;\n` +
      TERRAIN_GLSL +
      sh.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0); // 草葉法線朝上，背光面不會變黑')
        .replace(
          '#include <begin_vertex>',
          `vec2 rel = mod(aOff - uCenter + uR, 2.0 * uR) - uR;
           vec2 wxz = uCenter + rel;
           float fade = (1.0 - smoothstep(uR * 0.72, uR, length(rel))) * (1.0 - smoothstep(0.3, 0.6, bareMask(wxz)));
           float hh = position.y / ${BLADE_H.toFixed(3)};
           vec3 p = position;
           p.y *= aRnd.z;
           p *= aRnd.y * fade;
           float cs = cos(aRnd.x), sn = sin(aRnd.x);
           p.xz = mat2(cs, -sn, sn, cs) * p.xz;
           p.x += (sin(uT * 1.7 + wxz.x * 0.35 + wxz.y * 0.2 + aRnd.w) * 0.08 + sin(uT * 3.1 + wxz.y * 1.3) * 0.02) * hh * hh * fade;
           vec3 transformed = vec3(wxz.x, 0.0, wxz.y) + p;
           vWP = transformed;
           vH = hh;`
        );
    sh.fragmentShader =
      'varying vec3 vWP; varying float vH;\n' +
      TERRAIN_GLSL +
      sh.fragmentShader.replace(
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
    update(time, center) {
      uniforms.uT.value = time;
      uniforms.uCenter.value.set(center.x, center.z);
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

/** 草叢裡的小花（固定位置） */
export function buildFlowers(scene, rand, { count = 2400 } = {}) {
  const [cx, cz] = WORLD.center;
  const R = WORLD.boundsRadius;
  const colors = ['#ffffff', '#ffe066', '#ff9ec4', '#c4b2ff'];
  const per = Math.ceil(count / colors.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
  const geo = new THREE.PlaneGeometry(0.16, 0.16).rotateX(-Math.PI / 2);
  for (const c of colors) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 32;
    const x = cv.getContext('2d');
    x.fillStyle = c;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      x.beginPath();
      x.ellipse(16 + Math.cos(a) * 7, 16 + Math.sin(a) * 7, 6, 4, a, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = '#ffd84a';
    x.beginPath();
    x.arc(16, 16, 4, 0, Math.PI * 2);
    x.fill();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }), per);
    for (let i = 0; i < per; i++) {
      let px, pz;
      do {
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * R;
        px = cx + Math.sin(a) * r;
        pz = cz + Math.cos(a) * r;
      } while (isBare(px, pz));
      Q.setFromEuler(E.set((rand() - 0.5) * 0.4, rand() * 6.28, (rand() - 0.5) * 0.4));
      mesh.setMatrixAt(i, M.compose(P.set(px, 0.17 + rand() * 0.1, pz), Q, S.setScalar(0.8 + rand() * 0.6)));
    }
    scene.add(mesh);
  }
}
