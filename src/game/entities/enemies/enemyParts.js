import * as THREE from 'three';
import { mesh } from '../../world/core/materials.js';

/** 加一個零件到 parent（積木模型共用） */
export function part(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

/**
 * 怪物的怒眼：深色眼框＋虹膜＋瞳孔＋斜眉，後面藏一顆紅光球。
 * 攻擊預告時 Enemy 會把瞳孔（eyeMat）變紅、紅光（glowMat）亮起。
 * at：[x, y, z]（右眼，左眼鏡像）；size：眼睛寬度；iris：虹膜顏色。
 */
export function angryEyes(face, { at, size = 0.1, iris = '#ffb93a', brow = 0.4 }) {
  const rimMat = new THREE.MeshBasicMaterial({ color: '#1a0e0a' });
  const irisMat = new THREE.MeshBasicMaterial({ color: iris });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#2a1612' });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glows = [];
  for (const sx of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(sx * at[0], at[1], at[2]);
    const rim = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.35, size * 0.8), rimMat);
    const ir = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.55), irisMat);
    ir.position.z = 0.002;
    const pupil = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.25, size * 0.5), eyeMat);
    pupil.position.z = 0.004;
    const br = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.6, size * 0.32), rimMat);
    br.position.set(0, size * 0.52, 0.005);
    br.rotation.z = sx * brow;
    g.add(rim, ir, pupil, br);
    face.add(g);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 10), glowMat);
    glow.position.copy(g.position);
    face.add(glow);
    glows.push(glow);
  }
  return { eyeMat, glowMat, glows };
}
