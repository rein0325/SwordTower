import * as THREE from 'three';
import { charToon as toon, addOutline } from '../../src/game/world/core/materials.js';
import { rbox } from '../../src/game/entities/player/playerModel.js';
import { part, angryEyes } from '../../src/game/entities/enemies/enemyParts.js';

/**
 * 積木風野狼，面向 +Z，腳底在 y = 0。細長的身體、厚頸毛、尖耳、長吻、往上翹的尾巴。
 * opts.color：毛色；opts.mane：頸毛顏色（灰鬃狼用深色）。
 * 回傳的結構和野豬相同（Enemy 共用同一套動作）。
 */
export function buildWolf(opts = {}) {
  const base = new THREE.Color(opts.color || '#8a8178');
  const E = { emissive: '#000000' };
  const fur = toon(base.clone(), E);
  const furDark = toon(new THREE.Color(opts.mane || base.clone().multiplyScalar(0.55)), E);
  const furLight = toon(base.clone().lerp(new THREE.Color('#efe6d8'), 0.55), E);
  const noseMat = toon('#1e1a1a', E);
  const fangMat = toon('#f3ead8', E);
  const mats = [fur, furDark, furLight, noseMat, fangMat];

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.66;
  root.add(body);

  part(body, rbox(0.46, 0.44, 0.95, 0.08), fur, 0, 0, -0.1);
  part(body, rbox(0.56, 0.56, 0.42, 0.09), furDark, 0, 0.06, 0.34); // 頸毛
  part(body, rbox(0.36, 0.12, 0.8, 0.04), furLight, 0, -0.22, 0.0);
  const tail = new THREE.Group();
  tail.position.set(0, 0.12, -0.56);
  body.add(tail);
  part(tail, rbox(0.12, 0.12, 0.5, 0.04), fur, 0, 0.12, -0.2, 0.7);
  part(tail, rbox(0.1, 0.1, 0.18, 0.03), furLight, 0, 0.3, -0.38, 0.7);

  const head = new THREE.Group();
  head.position.set(0, 0.2, 0.66);
  body.add(head);
  const face = new THREE.Group();
  face.rotation.x = 0.1;
  head.add(face);
  part(face, rbox(0.4, 0.36, 0.36, 0.06), fur, 0, 0, 0);
  part(face, rbox(0.22, 0.18, 0.34, 0.04), fur, 0, -0.07, 0.3);
  part(face, rbox(0.2, 0.08, 0.3, 0.03), furLight, 0, -0.17, 0.28); // 下顎
  part(face, rbox(0.1, 0.07, 0.06, 0.02), noseMat, 0, -0.02, 0.48);
  for (const sx of [-1, 1]) {
    part(face, new THREE.ConeGeometry(0.08, 0.24, 4), furDark, sx * 0.13, 0.27, -0.06, -0.15, Math.PI / 4, sx * -0.2);
    part(face, rbox(0.03, 0.08, 0.03, 0.01), fangMat, sx * 0.07, -0.14, 0.42);
  }
  const eyes = angryEyes(face, { at: [0.11, 0.06, 0.183], size: 0.085, iris: '#ffd23a', brow: 0.45 });

  const legs = [];
  for (const [x, z] of [[0.15, 0.3], [-0.15, 0.3], [0.15, -0.42], [-0.15, -0.42]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.2, z);
    part(pivot, rbox(0.13, 0.42, 0.14, 0.03), fur, 0, -0.2, 0);
    part(pivot, rbox(0.15, 0.07, 0.18, 0.02), furDark, 0, -0.42, 0.02);
    body.add(pivot);
    legs.push(pivot);
  }

  addOutline(root, 0.02);
  return { root, body, head, legs, tail, ...eyes, mats };
}
