import * as THREE from 'three';
import { charToon as toon, mesh, addOutline } from '../../src/game/world/core/materials.js';
import { rbox } from '../../src/game/entities/player/playerModel.js';

/**
 * 積木風野豬，面向 +Z，腳底在 y = 0。
 * 厚實的肩膀塊＋稍窄的後半身、壓低的方頭、琥珀色怒眼加斜眉、兩節往上彎的獠牙、一排方塊鬃毛。
 * opts.color：毛色；opts.armor：背上長岩甲（岩甲野豬）。
 * 攻擊預告一律由眼睛閃紅光（eyeMat 是瞳孔，glowMat / glows 是紅光），身體不變色。
 */
export function buildBoar(opts = {}) {
  const base = new THREE.Color(opts.color || '#8a5a3c').multiplyScalar(0.85);
  const E = { emissive: '#000000' }; // 受擊閃白用
  const fur = toon(base.clone(), E);
  const furDark = toon(base.clone().multiplyScalar(0.5), E);
  const furLight = toon(base.clone().lerp(new THREE.Color('#e6cfb2'), 0.35), E);
  const snoutMat = toon('#c88778', E);
  const tuskMat = toon('#f3e6c6', E);
  const hoofMat = toon('#2a1f1b', E);
  const mats = [fur, furDark, furLight, snoutMat, tuskMat, hoofMat];

  const root = new THREE.Group();
  // body 的原點在身體中心，方便做前傾、翻倒
  const body = new THREE.Group();
  body.position.y = 0.72;
  root.add(body);
  const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  // 身體：前高後低，背線往後斜下
  add(body, rbox(0.82, 0.78, 0.7, 0.1), fur, 0, 0.06, 0.25);
  add(body, rbox(0.72, 0.62, 0.72, 0.1), fur, 0, -0.03, -0.38);
  add(body, rbox(0.6, 0.12, 1.1, 0.05), furLight, 0, -0.33, -0.05);
  // 鬃毛：一排往後倒的方塊
  for (let i = 0; i < 6; i++) {
    const k = i / 5;
    add(body, rbox(0.12, 0.26 - k * 0.12, 0.14, 0.02), furDark, 0, 0.5 - k * 0.12, 0.5 - k * 0.8, -0.5);
  }
  const tail = add(body, rbox(0.06, 0.2, 0.06, 0.02), furDark, 0, 0.05, -0.76, -0.6);

  // 頭：head 的旋轉留給 Enemy 做低頭動作，臉另外再往下壓
  const head = new THREE.Group();
  head.position.set(0, -0.02, 0.68);
  body.add(head);
  const face = new THREE.Group();
  face.rotation.x = 0.2;
  head.add(face);
  add(face, rbox(0.56, 0.5, 0.42, 0.07), fur, 0, 0, 0);
  add(face, rbox(0.36, 0.28, 0.3, 0.05), fur, 0, -0.08, 0.32);
  add(face, rbox(0.3, 0.22, 0.06, 0.04), snoutMat, 0, -0.07, 0.49);
  add(face, rbox(0.42, 0.12, 0.34, 0.03), furLight, 0, -0.24, 0.16);
  for (const sx of [-1, 1]) {
    add(face, rbox(0.05, 0.08, 0.02, 0.01), hoofMat, sx * 0.07, -0.07, 0.52);
    // 獠牙：兩節方塊往上彎
    add(face, rbox(0.06, 0.16, 0.06, 0.02), tuskMat, sx * 0.2, -0.12, 0.38, 0, 0, sx * -0.3);
    add(face, rbox(0.05, 0.14, 0.05, 0.02), tuskMat, sx * 0.26, 0.0, 0.36, -0.4, 0, sx * -0.7);
    // 耳朵往後貼
    add(face, rbox(0.12, 0.18, 0.05, 0.02), furDark, sx * 0.24, 0.27, -0.1, -0.6, 0, sx * -0.4);
  }

  // 眼睛：深色眼框＋琥珀色眼睛＋瞳孔＋往鼻樑壓的斜眉；攻擊前瞳孔變紅、紅光亮起
  const rimMat = new THREE.MeshBasicMaterial({ color: '#1a0e0a' });
  const irisMat = new THREE.MeshBasicMaterial({ color: '#ffb93a' });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#2a1612' });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glows = [];
  const size = 0.1;
  for (const sx of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(sx * 0.17, 0.08, 0.213);
    const rim = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.35, size * 0.8), rimMat);
    const iris = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.5), irisMat);
    iris.position.z = 0.002;
    const pupil = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.25, size * 0.5), eyeMat);
    pupil.position.z = 0.004;
    const brow = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.6, size * 0.32), rimMat);
    brow.position.set(0, size * 0.5, 0.005);
    brow.rotation.z = sx * 0.4;
    g.add(rim, iris, pupil, brow);
    face.add(g);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), glowMat);
    glow.position.copy(g.position);
    face.add(glow);
    glows.push(glow);
  }

  // 腿：關節在身體下緣，順序 左前、右前、左後、右後（Enemy 依對角線擺動）
  const legs = [];
  for (const [x, z] of [[0.26, 0.38], [-0.26, 0.38], [0.24, -0.5], [-0.24, -0.5]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.27, z);
    add(pivot, rbox(0.18, 0.42, 0.2, 0.04), fur, 0, -0.2, 0);
    add(pivot, rbox(0.2, 0.1, 0.22, 0.03), hoofMat, 0, -0.41, 0.01);
    body.add(pivot);
    legs.push(pivot);
  }

  if (opts.armor) {
    const rock = toon('#8f8f86', E);
    const moss = toon('#6f9a4a', E);
    mats.push(rock, moss);
    for (const [x, y, z, w] of [[0, 0.5, 0.2, 0.6], [0, 0.42, -0.35, 0.52], [0.3, 0.28, 0.0, 0.3], [-0.3, 0.3, -0.1, 0.3]]) {
      const r = add(body, rbox(w, 0.2, w * 0.9, 0.05), rock, x, y, z, 0.1, x * 0.6, x * 0.4);
      add(r, rbox(w * 0.7, 0.06, w * 0.6, 0.03), moss, 0, 0.12, 0);
    }
    add(face, new THREE.ConeGeometry(0.07, 0.2, 4), rock, 0, 0.3, 0.12);
  }

  addOutline(root, 0.02);
  return { root, body, head, legs, tail, eyeMat, glowMat, glows, mats };
}
