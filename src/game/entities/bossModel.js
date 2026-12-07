import * as THREE from 'three';
import { toon, mesh, addOutline } from '../world/materials.js';

/** 髖關節高度：身體旋轉的支點 */
export const HIP = 1.5;

/** 苔岩守衛的模型（基本幾何體拼成），面向 +Z */
export function buildGolem() {
  const root = new THREE.Group();
  const stone = toon('#8d9098', { emissive: '#000000' });
  const stoneDark = toon('#666a73', { emissive: '#000000' });
  const moss = toon('#6f9d4c', { emissive: '#000000' });
  const mats = [stone, stoneDark, moss];

  const legs = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.6, HIP, 0);
    const leg = mesh(new THREE.BoxGeometry(0.75, 1.5, 0.85), stoneDark);
    leg.position.y = -0.75;
    pivot.add(leg);
    root.add(pivot);
    legs.push(pivot);
  }

  const body = new THREE.Group();
  body.position.y = HIP;
  root.add(body);
  body.add(mesh(new THREE.BoxGeometry(1.7, 0.6, 1.15), stoneDark));
  const torso = mesh(new THREE.BoxGeometry(2.4, 1.7, 1.45), stone);
  torso.position.y = 1.15;
  body.add(torso);
  const mossTop = mesh(new THREE.BoxGeometry(2.55, 0.28, 1.6), moss);
  mossTop.position.y = 2.0;
  body.add(mossTop);
  const core = mesh(new THREE.OctahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: '#7fe3ff' }), { cast: false });
  core.position.set(0, 1.15, 0.74);
  body.add(core);

  const head = new THREE.Group();
  head.position.set(0, 2.35, 0.15);
  body.add(head);
  head.add(mesh(new THREE.BoxGeometry(0.95, 0.8, 0.9), stone));
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff9a4a' });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glows = [];
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.05), eyeMat);
    eye.position.set(sx * 0.22, 0.05, 0.46);
    head.add(eye);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), glowMat);
    glow.position.copy(eye.position);
    head.add(glow);
    glows.push(glow);
  }

  const arms = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.rotation.order = 'YXZ';
    pivot.position.set(sx * 1.5, 1.75, 0);
    const upper = mesh(new THREE.BoxGeometry(0.65, 1.4, 0.65), stone);
    upper.position.y = -0.65;
    const fist = mesh(new THREE.BoxGeometry(0.9, 0.8, 0.9), stoneDark);
    fist.position.y = -1.65;
    const shoulder = mesh(new THREE.BoxGeometry(0.85, 0.5, 0.85), moss);
    shoulder.position.y = 0.05;
    pivot.add(upper, fist, shoulder);
    body.add(pivot);
    arms.push(pivot);
  }
  addOutline(root, 0.035);
  // arms[0] 在 -X，也就是守衛的右手
  return { root, body, head, legs, armR: arms[0], armL: arms[1], eyeMat, glowMat, glows, core, mats };
}
