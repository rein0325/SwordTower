import * as THREE from 'three';
import { addOutline } from '../../../world/core/materials.js';
import { angryEyes } from '../enemyParts.js';
import { createKit, loft, tube, rock, cone, ball, ring } from './kit.js';

/** 野豬／野狼模型，面向 +Z，腳底 y = 0。腿的順序同現行模型：左前、右前、左後、右後。 */

const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
const mix = (hex, to, k) => '#' + new THREE.Color(hex).lerp(new THREE.Color(to), k).getHexString();

export function buildBoarSample({ color = '#8a5a3c', armor = false } = {}) {
  const { mat, add, group, bake } = createKit();
  const fur = color;
  const dark = shade(color, 0.45);
  const light = mix(color, '#e6cfb2', 0.4);
  const snout = '#c88778';
  const bone = '#f3e6c6';
  const hoof = '#2a1f1b';

  const root = new THREE.Group();
  const body = group(root, 0, 0.72, 0);
  // 身體：高聳的肩峰，往後收窄
  add(body, tube([[-0.72, 0.16, 0.17, 0], [-0.52, 0.33, 0.31, 0], [-0.12, 0.32, 0.31, -0.01], [0.24, 0.46, 0.47, 0.09], [0.52, 0.4, 0.4, 0.05], [0.72, 0.24, 0.26, -0.04]], 10), fur);
  add(body, tube([[-0.55, 0.2, 0.08, -0.25], [0.1, 0.27, 0.11, -0.3], [0.55, 0.24, 0.1, -0.27]], 8), light);
  // 鬃毛：沿背脊往後倒
  for (let i = 0; i < 9; i++) {
    const z = 0.55 - i * 0.14;
    const y = i < 4 ? 0.52 - Math.abs(i - 2) * 0.03 : 0.46 - (i - 3) * 0.05;
    add(body, cone(0.08 - i * 0.005, 0.3 - i * 0.022, 4), dark, 0, y, z, -0.75);
  }
  const tail = group(body, 0, 0.06, -0.72, -0.9);
  add(tail, loft([[-0.22, 0.015, 0.015], [0, 0.04, 0.04]], 5), fur);
  add(tail, cone(0.055, 0.14, 4), dark, 0, -0.27, 0, Math.PI);

  // 頭：低垂、楔形、大鼻盤、上彎獠牙
  const head = group(body, 0, -0.02, 0.68);
  const face = group(head, 0, 0, 0, 0.2);
  add(face, tube([[-0.18, 0.28, 0.27, 0.02], [0.1, 0.29, 0.26, 0], [0.3, 0.18, 0.16, -0.07], [0.48, 0.14, 0.12, -0.08]], 8), fur);
  add(face, tube([[0.46, 0.165, 0.135, -0.08], [0.54, 0.165, 0.135, -0.08]], 8), snout);
  add(face, tube([[-0.02, 0.19, 0.06, -0.22], [0.4, 0.09, 0.04, -0.21]], 6), light);
  for (const sx of [-1, 1]) {
    add(face, ball(0.032), hoof, sx * 0.062, -0.08, 0.545);
    const tusk = group(face, sx * 0.17, -0.16, 0.34, 0, 0, sx * -1.0);
    add(tusk, loft([[0, 0.045, 0.045], [0.14, 0.033, 0.033]], 5), bone);
    add(group(tusk, 0, 0.14, 0, -0.25, 0, sx * 0.85), cone(0.033, 0.17, 5), bone, 0, 0.07, 0);
    const ear = group(face, sx * 0.23, 0.2, -0.05, -0.55, 0, sx * -0.75);
    add(ear, cone(0.11, 0.24, 4), dark, 0, 0.1, 0, 0, Math.PI / 4).scale.z = 0.45;
    add(face, cone(0.07, 0.2, 4), light, sx * 0.27, -0.1, 0.02, 0, 0, sx * -2.0); // 臉頰硬毛
  }
  const eyes = angryEyes(face, { at: [0.15, 0.07, 0.262], size: 0.09, iris: '#ffb93a', brow: 0.45 });

  const legs = [];
  for (const [x, z] of [[0.27, 0.38], [-0.27, 0.38], [0.23, -0.48], [-0.23, -0.48]]) {
    const leg = group(body, x, -0.2, z);
    const front = z > 0;
    add(leg, loft([[-0.27, 0.07, 0.08, front ? 0 : -0.05], [-0.1, 0.13, 0.16], [0.08, 0.13, 0.17]], 8), fur);
    add(leg, loft([[-0.45, 0.065, 0.07, 0.02], [-0.25, 0.07, 0.078, front ? 0 : -0.05]], 6), dark);
    add(leg, loft([[-0.52, 0.098, 0.11, 0.04], [-0.43, 0.075, 0.08, 0.02]], 6), hoof);
    legs.push(leg);
  }

  if (armor) {
    const stone = '#8f8f86';
    for (const [x, y, z, r] of [[0, 0.57, 0.22, 0.3], [0, 0.4, -0.27, 0.27], [0.32, 0.36, 0.14, 0.19], [-0.32, 0.36, 0.14, 0.19], [0, 0.32, -0.56, 0.18]]) {
      add(body, rock(r, r * 0.45, r * 1.05), stone, x, y, z, 0.1, x * 0.6, x * -1.6);
      add(body, rock(r * 0.55, r * 0.18, r * 0.6), '#6f9a4a', x * 0.95, y + r * 0.4, z, 0.1, 0, x * -1.6);
    }
    add(face, cone(0.085, 0.3, 5), stone, 0, 0.3, 0.17, 0.5);
    for (const sx of [-1, 1]) add(legs[sx > 0 ? 0 : 1], rock(0.12, 0.15, 0.13), stone, sx * 0.07, -0.04, 0.05);
  }

  bake(root, [body, head, tail, ...legs], eyes.glows);
  addOutline(root, 0.02);
  return { root, body, head, legs, tail, ...eyes, mats: [mat] };
}

export function buildWolfSample({ color = '#8a8178', mane, scar = false } = {}) {
  const { mat, add, group, bake } = createKit();
  const fur = color;
  const dark = mane || shade(color, 0.55);
  const light = mix(color, '#efe6d8', 0.6);
  const nose = '#1e1a1a';
  const fang = '#f3ead8';

  const root = new THREE.Group();
  const body = group(root, 0, 0.66, 0);
  // 身體：深胸、細腰、後臀再鼓起
  add(body, tube([[-0.62, 0.11, 0.12, 0.04], [-0.44, 0.21, 0.23, 0.02], [-0.14, 0.15, 0.16, 0.03], [0.18, 0.26, 0.29, -0.01], [0.42, 0.25, 0.28, 0.02], [0.6, 0.16, 0.18, 0.1]], 10), fur);
  add(body, tube([[-0.4, 0.11, 0.05, -0.16], [-0.1, 0.1, 0.05, -0.11], [0.2, 0.17, 0.08, -0.24], [0.46, 0.15, 0.09, -0.21]], 8), light);
  // 頸毛：一圈往後的尖毛
  const neck = group(body, 0, 0.13, 0.5, 0.75);
  add(neck, loft([[-0.2, 0.24, 0.25], [0.02, 0.21, 0.22], [0.22, 0.14, 0.15]], 9), dark);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    add(neck, cone(0.075, 0.24, 4), i % 2 ? dark : fur, Math.sin(a) * 0.21, -0.13, Math.cos(a) * 0.22, Math.PI - Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45);
  }
  for (let i = 0; i < 6; i++) add(body, cone(0.05 - i * 0.004, 0.17 - i * 0.012, 4), dark, 0, 0.29 - i * 0.022, 0.2 - i * 0.12, -1.0);

  // 蓬尾
  const tail = group(body, 0, 0.1, -0.6, -2.0);
  add(tail, loft([[0, 0.05, 0.05], [0.2, 0.12, 0.12], [0.4, 0.09, 0.09]], 7), fur);
  add(tail, loft([[0.38, 0.09, 0.09], [0.48, 0.06, 0.06], [0.6, 0.004, 0.004]], 7), light);

  const head = group(body, 0, 0.3, 0.72);
  const face = group(head, 0, 0, 0, 0.1);
  add(face, tube([[-0.16, 0.16, 0.16, 0], [0.02, 0.2, 0.18, 0], [0.17, 0.15, 0.13, -0.02]], 10), fur);
  add(face, tube([[0.12, 0.11, 0.09, -0.055], [0.34, 0.075, 0.062, -0.07], [0.48, 0.058, 0.048, -0.06]], 8), fur);
  add(face, tube([[0.08, 0.09, 0.045, -0.15], [0.44, 0.045, 0.025, -0.16]], 6), light);
  add(face, ball(0.052), nose, 0, -0.025, 0.49);
  for (const sx of [-1, 1]) {
    add(face, cone(0.018, 0.09, 4), fang, sx * 0.045, -0.125, 0.4, Math.PI);
    add(face, cone(0.015, 0.06, 4), fang, sx * 0.038, -0.115, 0.34);
    add(face, cone(0.065, 0.2, 4), light, sx * 0.2, -0.06, 0.0, 0, 0, sx * -2.0);
    const ear = group(face, sx * 0.13, 0.13, -0.05, -0.2, 0, sx * -0.3);
    add(ear, cone(0.09, 0.26, 4), dark, 0, 0.12, 0, 0, Math.PI / 4).scale.z = 0.5;
    add(ear, cone(0.052, 0.16, 4), '#c98a80', 0, 0.09, 0.028, 0, Math.PI / 4).scale.z = 0.3;
    if (scar && sx === 1) add(ear, ring(0.03, 0.009), '#d9a63a', 0.06, 0.09, 0);
  }
  const eyes = angryEyes(face, { at: [0.095, 0.035, 0.178], size: 0.085, iris: '#ffd23a', brow: 0.5 });

  const legs = [];
  for (const [x, z] of [[0.17, 0.34], [-0.17, 0.34], [0.16, -0.44], [-0.16, -0.44]]) {
    const leg = group(body, x, -0.08, z);
    const front = z > 0;
    if (front) {
      add(leg, loft([[-0.28, 0.05, 0.055], [0.06, 0.09, 0.12]], 7), fur);
      add(leg, loft([[-0.55, 0.042, 0.045, 0.04], [-0.27, 0.052, 0.057]], 6), fur);
    } else {
      add(leg, loft([[-0.22, 0.06, 0.065, 0.06], [0, 0.11, 0.15]], 7), fur);
      add(leg, loft([[-0.42, 0.045, 0.05, -0.08], [-0.2, 0.06, 0.066, 0.06]], 6), fur);
      add(leg, loft([[-0.55, 0.04, 0.045, -0.02], [-0.41, 0.046, 0.05, -0.08]], 6), dark);
    }
    add(leg, loft([[-0.58, 0.07, 0.1, front ? 0.07 : 0.02], [-0.51, 0.045, 0.055, front ? 0.04 : -0.02]], 6), light);
    legs.push(leg);
  }

  bake(root, [body, head, tail, ...legs], eyes.glows);
  addOutline(root, 0.02);
  return { root, body, head, legs, tail, ...eyes, mats: [mat] };
}
