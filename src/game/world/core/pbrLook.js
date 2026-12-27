import * as THREE from 'three';
import { seeded } from './materials.js';
import { LOOK } from '../../../data/config.js';

/**
 * 半寫實 PBR 外觀（開關在 data/config.js › LOOK.pbr；網址 ?look=classic / ?look=pbr 可臨時切換）。
 * - 場景的 toon() 改用 MeshStandardMaterial＋共用的表面法線貼圖（石面、灰泥的細小凹凸）
 * - 人物、怪物、武器、防具用 charToon()，一律維持原本的 MeshLambertMaterial
 * - 地面改用 MeshStandardMaterial（同一套依座標算色的 shader）
 * - scene.environment：用 PMREM 烘一個「天空＋太陽＋草地」小場景當環境反射；
 *   強度由 DayNightSystem.apply() 依天光調整（夜晚變暗）
 */
const urlLook = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('look') : null;
export const PBR_LOOK = urlLook === 'pbr' ? true : urlLook === 'classic' ? false : LOOK.pbr;

let normalTex = null;

/** 程式產生的表面法線貼圖：先畫高度（多層雜訊＋小凹洞），再用 Sobel 算法線 */
export function surfaceNormalMap() {
  if (normalTex) return normalTex;
  const N = 256;
  const rand = seeded(11);
  const h = new Float32Array(N * N);
  // 多層數值雜訊（可無縫平鋪）
  for (const [cells, amp] of [[8, 1.0], [16, 0.5], [32, 0.3], [64, 0.18]]) {
    const g = Array.from({ length: cells * cells }, () => rand());
    const at = (x, y) => g[((y + cells) % cells) * cells + ((x + cells) % cells)];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * cells, fy = (y / N) * cells;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        let tx = fx - ix, ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * tx;
        const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * tx;
        h[y * N + x] += (a + (b - a) * ty) * amp;
      }
    }
  }
  // 小凹洞與刮痕感
  for (let i = 0; i < 260; i++) {
    const cx = rand() * N, cy = rand() * N, r = 1 + rand() * 3.5, d = 0.4 + rand() * 0.6;
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
      const k = 1 - Math.hypot(x, y) / r;
      if (k > 0) h[((Math.floor(cy) + y + N) % N) * N + ((Math.floor(cx) + x + N) % N)] -= k * d;
    }
  }
  const H = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  const data = new Uint8Array(N * N * 4);
  const strength = 2.2;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
      let nx = -dx * strength, ny = -dy * strength, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      const i = (y * N + x) * 4;
      data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  normalTex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  normalTex.wrapS = normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(2, 2);
  normalTex.generateMipmaps = true;
  normalTex.minFilter = THREE.LinearMipmapLinearFilter;
  normalTex.magFilter = THREE.LinearFilter;
  normalTex.anisotropy = 4;
  normalTex.needsUpdate = true;
  return normalTex;
}

/** 取代 toon() 的 PBR 材質：粗糙、不帶金屬，帶表面凹凸 */
export function pbrMaterial(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.82,
    metalness: 0,
    normalMap: surfaceNormalMap(),
    normalScale: new THREE.Vector2(0.55, 0.55),
    ...extra,
  });
}

/** 環境反射：把簡單的天空小場景烘成 PMREM，讓所有 Standard 材質帶一點天光 */
export function applyPbrEnvironment(renderer, scene) {
  if (!PBR_LOOK) return;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(20, 32, 16);
  const col = [];
  const pos = skyGeo.attributes.position;
  const top = new THREE.Color('#6fa4dc'), horizon = new THREE.Color('#d9e6ee'), ground = new THREE.Color('#4a5a3a');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / 20;
    if (t >= 0) c.copy(horizon).lerp(top, Math.pow(t, 0.6));
    else c.copy(horizon).lerp(ground, Math.min(1, -t * 4));
    col.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  env.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2d6').multiplyScalar(6) }));
  sunOrb.position.set(9, 10, -10);
  env.add(sunOrb);
  scene.environment = pmrem.fromScene(env, 0.04).texture;
  scene.environmentIntensity = LOOK.envIntensity;
  pmrem.dispose();
}

/** 依天光（半球光強度）調整環境反射：白天 = LOOK.envIntensity，夜晚約剩 1/5 */
export function updatePbrEnvironment(scene, hemiIntensity, dayHemi = 1.35) {
  if (!scene.environment) return;
  const k = Math.min(1, hemiIntensity / dayHemi);
  scene.environmentIntensity = LOOK.envIntensity * k * k;
}
