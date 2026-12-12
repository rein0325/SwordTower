import * as THREE from 'three';

const gradients = {};
function getGradient(steps) {
  const key = steps.join(',');
  if (!gradients[key]) {
    const tex = new THREE.DataTexture(new Uint8Array(steps), steps.length, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    gradients[key] = tex;
  }
  return gradients[key];
}

/** 卡通兩階光影材質：亮面／暗面一刀切開，賽璐璐動畫的俐落感 */
export function toon(color, extra = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: getGradient([150, 255]), ...extra });
}

/** 皮膚用：陰影很淡，避免臉上出現鋸齒狀的明暗交界（動漫的臉通常幾乎不打陰影） */
export function skinToon(color, extra = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: getGradient([215, 255]), ...extra });
}

const outlineMats = new Map();
function outlineMat(color) {
  if (!outlineMats.has(color)) outlineMats.set(color, new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }));
  return outlineMats.get(color);
}

/**
 * 動漫描邊（反轉外殼法）：替模型裡每個不透明的卡通材質網格加一層略大、只畫背面的深色外殼。
 * 依幾何體大小換算縮放，讓粗細在不同零件上都接近 thickness。
 * 之後才加上的網格不會自動描邊，要再呼叫一次。
 */
export function addOutline(root, thickness = 0.018, color = '#1c1620') {
  const targets = [];
  root.traverse((o) => {
    if (o.isMesh && !o.userData.outline && !o.userData.noOutline && !o.children.some((c) => c.userData.outline) && o.material?.isMeshToonMaterial && !o.material.transparent) targets.push(o);
  });
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  for (const m of targets) {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    m.geometry.boundingBox.getSize(size);
    m.geometry.boundingBox.getCenter(center);
    const hull = new THREE.Mesh(m.geometry, outlineMat(color));
    hull.userData.outline = true;
    hull.castShadow = false;
    hull.raycast = () => {};
    const s = (v) => (v > 1e-4 ? (v + thickness * 2) / v : 1);
    hull.scale.set(s(size.x), s(size.y), s(size.z));
    // 以幾何中心為縮放中心，偏心的幾何體也不會歪掉
    hull.position.copy(center).multiply(new THREE.Vector3(1 - hull.scale.x, 1 - hull.scale.y, 1 - hull.scale.z));
    m.add(hull);
  }
  return root;
}

/** 把模型所有描邊換成另一個顏色（例如 BOSS 戰時玩家改青色描邊） */
export function setOutlineColor(root, color = '#1c1620') {
  const mat = outlineMat(color);
  root.traverse((o) => {
    if (o.userData.outline) o.material = mat;
  });
}

/**
 * 讓材質的霧變淡：距離乘上 k 再算霧（k < 1 = 更遠才被霧蓋住）。
 * 給遠山、高塔用，整張大地圖從很遠就看得到地標。
 */
export function farFog(mat, k) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
        float fogFactor = smoothstep(fogNear, fogFar, vFogDepth * ${k.toFixed(3)});
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
      #endif`
    );
  };
  mat.customProgramCacheKey = () => `farFog${k}`;
  return mat;
}

/** 全世界共用的時間（秒），給流水等動態材質；Game.frame() 每幀更新 */
export const WORLD_TIME = { value: 0 };

/**
 * 流動的水：沿著以 center 為圓心的圓周方向流（護城河），表面有拉長的波紋與亮光。
 * center 為 null 時沿 +x 方向流。
 */
export function flowingWater(color = '#4f8fc0', center = null, speed = 1.2) {
  const mat = new THREE.MeshLambertMaterial({ color });
  const c = center ? new THREE.Vector2(center[0], center[1]) : null;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = WORLD_TIME;
    sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader =
      `uniform float uTime; varying vec3 vWPos;
       float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
       float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
         return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }\n` +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec2 q = vWPos.xz;
         ${c ? `vec2 d = q - vec2(${c.x.toFixed(2)}, ${c.y.toFixed(2)}); float r = length(d);
         vec2 uv = vec2(atan(d.x, d.y) * r, r);` : 'vec2 uv = q;'}
         uv.x -= uTime * ${speed.toFixed(2)};
         float n = wn(uv * vec2(0.18, 0.9)) * 0.6 + wn(uv * vec2(0.5, 2.2) + 7.0) * 0.4;
         float streak = smoothstep(0.62, 0.8, n);
         float sparkle = smoothstep(0.93, 0.99, wn(uv * vec2(1.4, 4.0) - uTime * 0.3));
         diffuseColor.rgb = mix(diffuseColor.rgb * 0.85, diffuseColor.rgb * 1.25, n) + vec3(0.25, 0.3, 0.32) * streak + vec3(0.5) * sparkle;`
      );
  };
  mat.customProgramCacheKey = () => `flow${center}${speed}`;
  return mat;
}

export function mesh(geo, mat, { cast = true, receive = false } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/** 可重現的亂數，讓場景每次長得一樣 */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
