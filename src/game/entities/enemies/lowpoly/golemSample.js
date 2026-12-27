import * as THREE from 'three';
import { addOutline } from '../../../world/core/materials.js';
import { createKit, loft, rock, cone } from './kit.js';

/** 苔岩守衛模型，面向 +Z。右手 armR 在 -X，和現行模型相同。 */
export function buildGolemSample() {
  const { mat, add, group, bake } = createKit();
  const stone = '#96958a';
  const dark = '#6b6b66';
  const moss = '#74a04a';
  const HIP = 1.5;
  const root = new THREE.Group();

  const legs = [];
  for (const sx of [-1, 1]) {
    const leg = group(root, sx * 0.62, HIP, 0);
    add(leg, rock(0.42, 0.55, 0.45), dark, 0, -0.38, 0, 0.2, sx, 0);
    add(leg, rock(0.5, 0.45, 0.52), stone, sx * 0.05, -1.02, 0.05, 0, sx * 0.7, 0);
    add(leg, rock(0.62, 0.24, 0.72), stone, sx * 0.08, -1.33, 0.14);
    add(leg, rock(0.3, 0.12, 0.3), moss, sx * 0.1, -0.68, 0.2, 0.3, 0, sx * 0.3);
    legs.push(leg);
  }

  const body = group(root, 0, HIP, 0);
  add(body, rock(0.7, 0.45, 0.55), dark, 0, 0.12, 0);
  // 胸膛：上寬下窄的大岩體，外面再嵌幾塊石板
  add(body, loft([[0.3, 0.6, 0.45], [0.9, 1.05, 0.72], [1.65, 1.38, 0.76, -0.05], [2.15, 0.9, 0.55, -0.1]], 9), stone);
  for (const sx of [-1, 1]) {
    add(body, rock(0.62, 0.45, 0.22), stone, sx * 0.62, 1.52, 0.62, -0.1, sx * 0.3, sx * 0.25);
    add(body, rock(0.36, 0.28, 0.18), dark, sx * 0.48, 0.72, 0.6, 0, sx * 0.4, sx * -0.3);
  }
  // 背上的苔丘與小樹
  add(body, rock(1.15, 0.38, 0.75), moss, -0.1, 2.02, -0.3);
  add(body, rock(0.5, 0.3, 0.45), moss, 0.75, 1.98, -0.18);
  for (const [x, z, h] of [[-0.75, -0.55, 0.8], [-0.35, -0.75, 0.55], [0.5, -0.65, 0.45]]) {
    add(body, loft([[0, 0.06, 0.06], [h * 0.55, 0.035, 0.035]], 5), '#6e4a2c', x, 2.2, z);
    add(body, cone(h * 0.34, h * 0.75, 6), '#4f8a3e', x, 2.2 + h * 0.8, z);
  }
  // 石核：嵌在胸口的水晶（Boss 會讓它繞 Y 軸轉）
  add(body, rock(0.38, 0.38, 0.14, 0.05), '#3a3a38', 0, 1.2, 0.74);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), new THREE.MeshBasicMaterial({ color: '#7fe3ff' }));
  core.position.set(0, 1.2, 0.9);
  body.add(core);

  const head = group(body, 0, 2.3, 0.42);
  add(head, rock(0.55, 0.45, 0.48, 0.08), stone);
  add(head, rock(0.6, 0.18, 0.5), dark, 0, -0.34, 0.08); // 下顎
  add(head, rock(0.5, 0.17, 0.42), moss, 0, 0.4, -0.08);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff9a4a' });
  const rimMat = new THREE.MeshBasicMaterial({ color: '#1c1a18' });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glows = [];
  for (const sx of [-1, 1]) {
    const g = group(head, sx * 0.19, 0.02, 0.5);
    const rim = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.15), rimMat);
    const eye = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.08), eyeMat);
    eye.position.z = 0.002;
    g.add(rim, eye);
    add(head, rock(0.22, 0.08, 0.13), dark, sx * 0.21, 0.17, 0.46, 0, 0, sx * 0.4); // 石眉
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), glowMat);
    glow.position.copy(g.position);
    head.add(glow);
    glows.push(glow);
  }

  // 手臂：細上臂、超大拳頭
  const arms = [];
  for (const sx of [-1, 1]) {
    const arm = group(body, sx * 1.5, 1.72, 0);
    arm.rotation.order = 'YXZ';
    add(arm, rock(0.62, 0.52, 0.6), stone, sx * 0.08, 0.1, 0);
    add(arm, rock(0.42, 0.18, 0.42), moss, sx * 0.1, 0.52, -0.05);
    for (const [x, h] of sx < 0 ? [[-0.28, 0.6], [0, 0.42]] : [[0.2, 0.3]]) add(arm, cone(0.13, h, 5), '#8fd8e8', sx * 0.1 + x, 0.55 + h / 2, -0.15, 0, 0, -x);
    add(arm, rock(0.28, 0.45, 0.3), dark, sx * 0.14, -0.6, 0);
    add(arm, rock(0.44, 0.55, 0.46), stone, sx * 0.18, -1.22, 0.04, 0, sx, 0);
    add(arm, rock(0.58, 0.48, 0.58), stone, sx * 0.2, -1.82, 0.1, 0.3, sx * 0.5, 0);
    for (let k = -1; k <= 1; k++) add(arm, rock(0.16, 0.2, 0.18), dark, sx * 0.2 + k * 0.28, -2.14, 0.38);
    arms.push(arm);
  }

  bake(root, [body, head, ...legs, ...arms], [core, ...glows]);
  addOutline(root, 0.035);
  return { root, body, head, legs, armR: arms[0], armL: arms[1], eyeMat, glowMat, glows, core, mats: [mat] };
}
