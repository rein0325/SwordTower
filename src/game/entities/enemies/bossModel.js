// 舊版積木苔岩守衛（只剩 HIP 給 Boss.js 用）
import * as THREE from 'three';
import { charToon as toon, mesh, addOutline } from '../../world/core/materials.js';
import { rbox, taperBox } from '../player/playerModel.js';

/** 髖關節高度：身體旋轉的支點 */
export const HIP = 1.5;

/**
 * 苔岩守衛（積木風），面向 +Z。
 * 倒梯形石塊胸膛、肩上與頭頂長苔、胸口石核；眼睛是斜眼加壓低的石眉。
 * 攻擊預告由 Boss.js 把 eyeMat 換成紅色、亮起 glows，身體不變色。
 */
export function buildGolem() {
  const root = new THREE.Group();
  const E = { emissive: '#000000' };
  const stone = toon('#8d8d82', E);
  const stoneDark = toon('#6a6a62', E);
  const moss = toon('#6f9a4a', E);
  const mats = [stone, stoneDark, moss];
  const add = (parent, geo, mat, x, y, z) => {
    const m = mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const legs = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.6, HIP, 0);
    add(pivot, rbox(0.75, 1.3, 0.85, 0.1), stoneDark, 0, -0.65, 0);
    add(pivot, rbox(0.85, 0.25, 1.0, 0.06), stone, 0, -1.37, 0.05);
    root.add(pivot);
    legs.push(pivot);
  }

  const body = new THREE.Group();
  body.position.y = HIP;
  root.add(body);
  add(body, rbox(1.7, 0.6, 1.15, 0.1), stoneDark, 0, 0, 0);
  add(body, taperBox(2.5, 1.7, 1.75, 1.4, 0.12), stone, 0, 1.15, 0);
  add(body, rbox(2.3, 0.26, 1.5, 0.08), moss, 0, 2.05, -0.02);
  const core = mesh(rbox(0.34, 0.34, 0.34, 0.04), new THREE.MeshBasicMaterial({ color: '#7fe3ff' }), { cast: false });
  core.position.set(0, 1.2, 0.76);
  core.rotation.z = Math.PI / 4; // 斜放成菱形，Boss 會讓它繞 Y 軸轉
  body.add(core);

  const head = new THREE.Group();
  head.position.set(0, 2.45, 0.2);
  body.add(head);
  add(head, rbox(1.0, 0.8, 0.9, 0.1), stone, 0, 0, 0);
  add(head, rbox(1.06, 0.18, 0.96, 0.05), moss, 0, 0.42, 0);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff9a4a' });
  const rimMat = new THREE.MeshBasicMaterial({ color: '#1c1a18' });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glows = [];
  for (const sx of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(sx * 0.23, 0.02, 0.452);
    const rim = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.16), rimMat);
    const eye = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.09), eyeMat);
    eye.position.z = 0.002;
    g.add(rim, eye);
    head.add(g);
    // 石眉：往鼻樑壓下
    const brow = add(head, rbox(0.34, 0.09, 0.1, 0.03), stoneDark, sx * 0.23, 0.17, 0.44);
    brow.rotation.z = sx * 0.35;
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), glowMat);
    glow.position.copy(g.position);
    head.add(glow);
    glows.push(glow);
  }

  const arms = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.rotation.order = 'YXZ';
    pivot.position.set(sx * 1.55, 1.75, 0);
    add(pivot, rbox(0.85, 0.6, 0.85, 0.1), stone, 0, 0.05, 0);
    add(pivot, rbox(0.75, 0.2, 0.75, 0.06), moss, 0, 0.42, 0);
    add(pivot, rbox(0.55, 1.1, 0.55, 0.08), stoneDark, 0, -0.75, 0);
    add(pivot, rbox(0.9, 0.8, 0.9, 0.12), stone, 0, -1.65, 0.05);
    body.add(pivot);
    arms.push(pivot);
  }
  addOutline(root, 0.035);
  // arms[0] 在 -X，也就是守衛的右手
  return { root, body, head, legs, armR: arms[0], armL: arms[1], eyeMat, glowMat, glows, core, mats };
}
