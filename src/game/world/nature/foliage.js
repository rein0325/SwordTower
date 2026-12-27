import * as THREE from 'three';
import { skipInOverridePasses } from './terrain.js';

/**
 * 樹冠：用很多片葉子貼圖堆成蓬鬆的一團。
 * 每片葉子的法線改成「從樹冠中心往外」，整團的明暗才會像一顆球，而不是一片片亂閃。
 * blobs：[{ x, y, z, r }]（世界座標的樹冠球）
 */
let leafMat = null;
/** 葉片材質（所有樹冠共用一份） */
export function leafMaterial(rand) {
  if (leafMat) return leafMat;
  const lc = document.createElement('canvas');
  lc.width = lc.height = 64;
  const lx = lc.getContext('2d');
  for (let k = 0; k < 9; k++) {
    const g = 200 + Math.floor(rand() * 55);
    lx.fillStyle = `rgb(${g},${g},${g})`;
    lx.beginPath();
    lx.ellipse(12 + rand() * 40, 12 + rand() * 40, 7 + rand() * 5, 4 + rand() * 3, rand() * 3, 0, Math.PI * 2);
    lx.fill();
  }
  const leafTex = new THREE.CanvasTexture(lc);
  leafTex.colorSpace = THREE.SRGBColorSpace;
  leafMat = new THREE.MeshLambertMaterial({ map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide });
  leafMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec3 aN;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = aN;');
    // 雙面葉片：背面不翻轉法線（樹冠法線朝外），否則從背面看到的葉子會變黑
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', NO_FLIP_NORMAL);
  };
  return leafMat;
}

/** 雙面材質共用：背面也用原本的法線打光 */
export const NO_FLIP_NORMAL = 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;';

const SUN = new THREE.Vector3(0.5, 0.8, 0.3).normalize();
const DARK = new THREE.Color('#2f6a2a');
const LIGHT = new THREE.Color('#b4dc62');
const _c = new THREE.Vector3();

/**
 * 樹冠：用很多片葉子貼圖堆成蓬鬆的一團。
 * 每片葉子的法線改成「從樹冠中心往外」，整團的明暗才會像一顆球，而不是一片片亂閃。
 * blobs：[{ x, y, z, r, tint? }]（世界座標的樹冠球）；density = 每平方公尺半徑的葉片數
 */
export function buildCanopies(scene, blobs, rand, { density = 55, shadow = true } = {}) {
  const cards = [];
  for (const b of blobs) {
    _c.set(b.x, b.y, b.z);
    const n = Math.round(density * b.r * b.r);
    for (let i = 0; i < n; i++) {
      const d = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
      const p = _c.clone().addScaledVector(d, b.r * (0.6 + 0.4 * Math.sqrt(rand())));
      const nrm = p.clone().sub(_c).add(new THREE.Vector3(0, b.r * 0.4, 0)).normalize();
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6.28, rand() * 6.28, rand() * 6.28));
      const local = nrm.clone().applyQuaternion(q.clone().invert()); // 抵銷葉片自己的旋轉
      const k = THREE.MathUtils.clamp(((p.y - (_c.y - b.r)) / (2 * b.r)) * 0.6 + Math.max(0, nrm.dot(SUN)) * 0.5, 0, 1);
      const col = DARK.clone().lerp(LIGHT, k).offsetHSL((rand() - 0.5) * 0.035, (rand() - 0.5) * 0.10, (rand() - 0.5) * 0.075);
      if (b.tint) col.multiply(b.tint);
      cards.push({ p, q, s: (0.7 + rand() * 0.5) * Math.max(0.8, b.r / 1.4), local, col });
    }
  }

  const geo = new THREE.PlaneGeometry(1, 1);
  const aN = new Float32Array(cards.length * 3);
  cards.forEach((cd, i) => aN.set([cd.local.x, cd.local.y, cd.local.z], i * 3));
  geo.setAttribute('aN', new THREE.InstancedBufferAttribute(aN, 3));
  const leaves = new THREE.InstancedMesh(geo, leafMaterial(rand), cards.length);
  const M = new THREE.Matrix4();
  const S = new THREE.Vector3();
  cards.forEach((cd, i) => {
    leaves.setMatrixAt(i, M.compose(cd.p, cd.q, S.setScalar(cd.s)));
    leaves.setColorAt(i, cd.col);
  });
  leaves.computeBoundingSphere();
  leaves.castShadow = shadow;
  leaves.receiveShadow = true;
  skipInOverridePasses(leaves, geo);
  scene.add(leaves);
  return leaves;
}
