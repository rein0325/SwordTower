import * as THREE from 'three';
import { toon, mesh, addOutline } from '../world/materials.js';

/**
 * 野豬模型（基本幾何體拼成），面向 +Z，腳底在 y = 0。
 * opts.color：毛色；opts.armor：背上長岩甲（岩甲野豬）。
 * 攻擊預告一律由眼睛閃紅光（eyeMat / glowMat / glows），身體不變色。
 */
export function buildBoar(opts = {}) {
  const base = new THREE.Color(opts.color || '#8a5a3c');
  const fur = toon(base.clone(), { emissive: '#000000' });
  const furDark = toon(base.clone().multiplyScalar(0.6), { emissive: '#000000' });
  const furLight = toon(base.clone().lerp(new THREE.Color('#f3dcc0'), 0.45), { emissive: '#000000' });
  const snoutMat = toon('#e7a48f', { emissive: '#000000' });
  const tuskMat = toon('#fbf4e2', { emissive: '#000000' });
  const hoofMat = toon('#3a2a24', { emissive: '#000000' });
  const mats = [fur, furDark, furLight, snoutMat, tuskMat, hoofMat];

  const root = new THREE.Group();
  // body 的原點在身體中心，方便做前傾、翻倒
  const body = new THREE.Group();
  body.position.y = 0.72;
  root.add(body);

  // 軀幹：橫放的膠囊，前胸略大
  const torso = mesh(new THREE.CapsuleGeometry(0.4, 0.62, 6, 16), fur);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(0.95, 1, 1);
  body.add(torso);
  const chest = mesh(new THREE.SphereGeometry(0.43, 16, 12), fur);
  chest.position.set(0, 0.04, 0.32);
  body.add(chest);
  const belly = mesh(new THREE.SphereGeometry(0.33, 14, 10), furLight);
  belly.scale.set(1, 0.6, 1.5);
  belly.position.set(0, -0.2, 0.05);
  body.add(belly);

  // 背上的鬃毛：一排向後倒的尖刺
  for (let i = 0; i < 7; i++) {
    const k = i / 6;
    const spike = mesh(new THREE.ConeGeometry(0.075 - k * 0.025, 0.3 - k * 0.1, 5), furDark);
    spike.position.set(0, 0.42 - k * 0.06, 0.5 - k * 0.85);
    spike.rotation.x = -0.75;
    body.add(spike);
  }

  // 尾巴
  const tail = mesh(new THREE.TorusGeometry(0.07, 0.025, 6, 10, Math.PI * 1.5), furDark);
  tail.position.set(0, 0.12, -0.74);
  tail.rotation.y = Math.PI / 2;
  body.add(tail);

  // 頭
  const head = new THREE.Group();
  head.position.set(0, 0.05, 0.68);
  body.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.3, 16, 12), fur);
  skull.scale.set(1, 0.95, 1.1);
  head.add(skull);
  const cheek = mesh(new THREE.SphereGeometry(0.22, 12, 10), furLight);
  cheek.scale.set(1.25, 0.8, 1);
  cheek.position.set(0, -0.12, 0.12);
  head.add(cheek);
  const snout = mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.3, 14), fur);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.06, 0.32);
  head.add(snout);
  const nose = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16), snoutMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.06, 0.48);
  head.add(nose);
  const nostrilMat = new THREE.MeshBasicMaterial({ color: '#5a2c2a' });
  for (const sx of [-1, 1]) {
    const n = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), nostrilMat);
    n.scale.y = 1.5;
    n.position.set(sx * 0.055, -0.06, 0.506);
    head.add(n);
  }
  // 獠牙：從嘴角往上翹
  for (const sx of [-1, 1]) {
    const tusk = mesh(new THREE.ConeGeometry(0.04, 0.24, 6), tuskMat);
    tusk.position.set(sx * 0.15, -0.08, 0.36);
    tusk.rotation.set(-0.35, 0, sx * -0.45);
    head.add(tusk);
  }
  // 耳朵
  for (const sx of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.1, 0.22, 4), furDark);
    ear.position.set(sx * 0.2, 0.24, -0.04);
    ear.rotation.set(-0.5, 0, sx * -0.55);
    ear.scale.z = 0.45;
    head.add(ear);
  }

  // 眼睛：凶狠的上吊眼＋粗眉，攻擊前閃紅光
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#2a1612' });
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#fff7ea' });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glows = [];
  for (const sx of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(sx * 0.15, 0.08, 0.255);
    eye.rotation.set(-0.15, sx * 0.5, sx * 0.3);
    const white = new THREE.Mesh(new THREE.CircleGeometry(0.065, 14), whiteMat);
    white.scale.set(1.25, 0.75, 1);
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.042, 12), eyeMat);
    pupil.position.set(-sx * 0.012, -0.005, 0.003);
    const brow = mesh(new THREE.BoxGeometry(0.15, 0.035, 0.04), furDark);
    brow.position.set(sx * 0.01, 0.06, 0.005);
    brow.rotation.z = sx * -0.35;
    eye.add(white, pupil, brow);
    head.add(eye);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), glowMat);
    glow.position.copy(eye.position);
    head.add(glow);
    glows.push(glow);
  }

  // 腿：四隻，各自有樞紐方便擺動。順序：左前、右前、左後、右後
  const legs = [];
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.22, -0.18, sz * 0.36);
    const leg = mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.42, 8), furDark);
    leg.position.y = -0.2;
    const hoof = mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 8), hoofMat);
    hoof.position.y = -0.44;
    pivot.add(leg, hoof);
    body.add(pivot);
    legs.push(pivot);
  }

  // 岩甲：背上覆蓋幾塊扁平岩石
  if (opts.armor) {
    const rock = toon('#8f8a80', { emissive: '#000000' });
    const rockDark = toon('#6c675f', { emissive: '#000000' });
    mats.push(rock, rockDark);
    const plates = [[0, 0.42, 0.25, 0.26], [-0.2, 0.36, -0.05, 0.22], [0.2, 0.36, -0.05, 0.22], [0, 0.4, -0.35, 0.24], [0, 0.32, 0.55, 0.18]];
    plates.forEach(([x, y, z, r], i) => {
      const p = mesh(new THREE.DodecahedronGeometry(r, 0), i % 2 ? rockDark : rock);
      p.scale.set(1.1, 0.55, 1);
      p.position.set(x, y, z);
      p.rotation.set(i * 0.7, i * 1.3, x * 0.8);
      body.add(p);
    });
    // 額頭的岩角
    const horn = mesh(new THREE.ConeGeometry(0.09, 0.22, 5), rock);
    horn.position.set(0, 0.3, 0.12);
    horn.rotation.x = 0.4;
    head.add(horn);
  }

  addOutline(root, 0.02);
  return { root, body, head, legs, tail, eyeMat, glowMat, glows, mats };
}
