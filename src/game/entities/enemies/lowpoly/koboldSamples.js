import * as THREE from 'three';
import { addOutline } from '../../../world/core/materials.js';
import { angryEyes } from '../enemyParts.js';
import { createKit, loft, slab, cone, ball, box, cyl, ring } from './kit.js';

/**
 * 狗頭人模型，面向 +Z，腳底 y = 0，身高約 1.5（領主放大到約 4.3）。
 * kind：'miner' | 'scout' | 'warrior' | 'lord'。
 * 回傳的 body（腰，含腿）、head、legs、arms（領主另給 armR / armL）角度都是 0，給 Enemy / Boss 直接覆寫；
 * knees、elbows、torso 帶有原本的姿勢角度（userData.rest），要加減著用。
 */
export function buildKoboldSample(kind = 'warrior', fur = '#a8683a') {
  const { mat, add, group, bake } = createKit();
  const C = {
    fur, furDark: '#' + new THREE.Color(fur).multiplyScalar(0.55).getHexString(),
    belly: '#d9b07e', muzzle: '#e3bd8a', earIn: '#d98a78', nose: '#2a2024',
    iron: '#5d6573', ironDark: '#363b47', leather: '#5a3a26', red: '#8a2a2e', green: '#3f6a48',
    wood: '#6e4a2c', steel: '#b9c2cf', bone: '#f0e4c8', brass: '#d9a63a', rust: '#a4532b',
  };
  const lord = kind === 'lord';
  const cloth = { miner: '#5a6a3a', scout: C.green, warrior: C.red, lord: '#5a1e2a' }[kind];

  const root = new THREE.Group();
  const size = lord ? 3.1 : 1;
  const hips = group(root, 0, 0.58 * size, 0);
  hips.scale.setScalar(size);

  // ── 腿：屈膝、腳掌踩地 ──
  const legs = [];
  const knees = [];
  for (const sx of [-1, 1]) {
    const hip = group(hips, sx * 0.15, 0, 0);
    const leg = group(hip, 0, 0, 0, -0.7, sx * 0.18, sx * 0.04);
    add(leg, loft([[-0.3, 0.07, 0.07], [-0.16, 0.11, 0.12], [0.04, 0.11, 0.12]]), C.fur);
    const knee = group(leg, 0, -0.3, 0, 1.25);
    add(knee, loft([[-0.3, 0.05, 0.05], [-0.12, 0.085, 0.095], [0.02, 0.075, 0.08]]), C.fur);
    add(knee, loft([[-0.27, 0.066, 0.066], [-0.17, 0.092, 0.1]]), lord ? C.ironDark : C.leather);
    const foot = group(knee, 0, -0.3, 0, -0.55);
    add(foot, loft([[-0.09, 0.1, 0.15, 0.06], [-0.02, 0.085, 0.11, 0.04], [0.04, 0.055, 0.06]]), C.furDark);
    for (const k of [-1, 0, 1]) add(foot, cone(0.025, 0.08, 4), C.bone, k * 0.052, -0.07, 0.22, Math.PI / 2);
    legs.push(hip);
    knees.push(knee);
  }

  // ── 腰：皮帶、破布、腰包、尾巴 ──
  add(hips, loft([[-0.07, 0.17, 0.14], [0.07, 0.2, 0.16]]), C.furDark);
  add(hips, loft([[0.02, 0.215, 0.175], [0.11, 0.215, 0.175]]), C.leather);
  add(hips, box(0.1, 0.09, 0.04), C.brass, 0, 0.065, 0.18);
  add(hips, slab([[-0.11, 0.03], [0.11, 0.03], [0.13, -0.24], [0.06, -0.18], [0.01, -0.32], [-0.06, -0.2], [-0.12, -0.27]], 0.03), cloth, 0, 0, 0.19, 0, Math.PI / 2);
  add(hips, slab([[-0.14, 0.03], [0.14, 0.03], [0.15, -0.18], [0.04, -0.25], [-0.05, -0.17], [-0.15, -0.22]], 0.03), C.leather, 0, 0, -0.18, 0.12, Math.PI / 2);
  add(hips, loft([[-0.07, 0.05, 0.04], [0, 0.07, 0.055], [0.05, 0.04, 0.035]], 6), C.leather, -0.22, -0.02, 0.06);
  let tail = group(hips, 0, 0.02, -0.14, -1.9);
  [0.055, 0.085, 0.075, 0.05].forEach((r, i) => {
    add(tail, loft([[0, r * 0.75, r * 0.75], [0.07, r, r], [0.16, r * 0.7, r * 0.7]], 6), i === 3 ? C.belly : C.fur);
    tail = group(tail, 0, 0.13, 0, 0.3);
  });

  // ── 上身：前傾駝背 ──
  const body = group(hips, 0, 0.06, 0, kind === 'scout' ? 0.55 : 0.36);
  add(body, loft([[0, 0.17, 0.13], [0.14, 0.19, 0.15], [0.34, 0.31, 0.23, -0.01], [0.48, 0.3, 0.2, -0.04], [0.57, 0.12, 0.11]], 10), C.fur);
  add(body, loft([[0.02, 0.1, 0.03, 0.125], [0.16, 0.13, 0.04, 0.14], [0.34, 0.14, 0.03, 0.2], [0.44, 0.07, 0.02, 0.15]], 8), C.belly);

  if (kind === 'miner') {
    // 皮背心、背上的礦石簍
    for (const sx of [-1, 1]) add(body, box(0.11, 0.4, 0.05), C.leather, sx * 0.14, 0.29, 0.22, -0.1, 0, sx * 0.1);
    add(body, loft([[0.04, 0.13, 0.1], [0.42, 0.19, 0.14]], 8), C.wood, 0, 0, -0.33);
    add(body, ring(0.19, 0.022), C.ironDark, 0, 0.42, -0.33, Math.PI / 2);
    for (const [x, y, z, c] of [[-0.07, 0.46, -0.33, '#8b93a3'], [0.08, 0.45, -0.3, '#c98a4a'], [0, 0.49, -0.38, '#6fd0e8']]) add(body, ball(0.08), c, x, y, z);
  } else if (kind === 'scout') {
    // 領巾、斜背飛刀帶
    add(body, loft([[0.44, 0.2, 0.18, 0.04], [0.55, 0.15, 0.14, 0.05]], 8), C.green);
    add(body, slab([[-0.1, 0], [0.1, 0], [0.02, -0.2]], 0.03), C.green, 0, 0.47, 0.24, -0.15, Math.PI / 2);
    add(body, box(0.07, 0.55, 0.045), C.leather, 0, 0.26, 0.22, -0.08, 0, -0.72);
    for (let k = 0; k < 3; k++) add(body, cone(0.022, 0.13, 4), C.steel, -0.09 + k * 0.08, 0.17 + k * 0.085, 0.26, Math.PI);
  } else {
    add(body, box(0.09, 0.56, 0.05), C.leather, 0, 0.28, 0.225, -0.08, 0, 0.75);
    add(body, ring(0.05, 0.016), C.brass, 0.02, 0.29, 0.26);
    for (let k = -2; k <= 2; k++) add(body, cone(0.022, 0.09 - Math.abs(k) * 0.012, 4), C.bone, k * 0.065, 0.44 + Math.abs(k) * 0.018, 0.2 - Math.abs(k) * 0.012, Math.PI, 0, k * -0.12);
  }
  if (lord) {
    // 鐵胸甲、破斗篷、金色紋章
    add(body, loft([[0.18, 0.22, 0.17], [0.36, 0.33, 0.25, -0.01], [0.47, 0.3, 0.21, -0.03]], 10), C.iron);
    add(body, ball(0.055), C.brass, 0, 0.34, 0.25);
    add(body, slab([[-0.3, 0.52], [0.3, 0.52], [0.42, -0.34], [0.26, -0.22], [0.14, -0.46], [0, -0.3], [-0.16, -0.44], [-0.26, -0.24], [-0.42, -0.36]], 0.03), '#6a2430', 0, 0, -0.3, 0.16, Math.PI / 2);
  }
  // 背上鬃毛
  for (let k = 0; k < 5; k++) add(body, cone((lord ? 0.11 : 0.06) - k * 0.006, (lord ? 0.3 : 0.2) - k * 0.018, 4), C.furDark, 0, 0.55 - k * 0.09, -0.17 - (k === 1 || k === 2 ? 0.05 : 0.01), -1.15 - k * 0.14);

  // ── 頭：放大、吻部前突、短尖耳 ──
  const neck = group(body, 0, 0.66, 0.13);
  const head = group(neck, 0, 0, 0, kind === 'scout' ? -0.53 : -0.34);
  add(body, loft([[0.5, 0.13, 0.12], [0.7, 0.09, 0.09, 0.09]], 8), C.fur);
  head.scale.setScalar(lord ? 1 : 1.12);
  add(head, loft([[-0.03, 0.12, 0.11], [0.07, 0.19, 0.17], [0.19, 0.19, 0.17], [0.3, 0.13, 0.12, -0.01]], 10), C.fur);
  add(head, loft([[0, 0.12, 0.085], [0.12, 0.085, 0.062], [0.23, 0.066, 0.05]], 8), C.muzzle, 0, 0.065, 0.12, Math.PI / 2);
  add(head, loft([[0, 0.1, 0.035], [0.19, 0.055, 0.025]], 8), C.belly, 0, -0.035, 0.11, Math.PI / 2 + 0.16);
  add(head, ball(0.055), C.nose, 0, 0.098, 0.36);
  for (const sx of [-1, 1]) {
    add(head, cone(0.019, 0.07, 4), C.bone, sx * 0.048, 0.015, 0.28, Math.PI);
    add(head, cone(0.015, 0.05, 4), C.bone, sx * 0.04, -0.01, 0.265);
    add(head, cone(0.06, lord ? 0.24 : 0.16, 4), lord ? C.furDark : C.belly, sx * 0.2, 0.07, 0.03, 0, 0, sx * -2.1);
    const ear = group(head, sx * 0.16, 0.22, -0.03, -0.15, 0, sx * -0.6);
    add(ear, cone(0.115, 0.23, 4), C.fur, 0, 0.11, 0, 0, Math.PI / 4).scale.set(1, 1, 0.5);
    add(ear, cone(0.07, 0.15, 4), C.earIn, 0, 0.085, 0.034, 0, Math.PI / 4).scale.set(1, 1, 0.3);
    if (sx === 1 && kind !== 'miner') add(ear, ring(0.035, 0.01), C.brass, 0.085, 0.07, 0.01);
  }
  const eyes = angryEyes(head, { at: [0.088, 0.158, 0.186], size: lord ? 0.075 : 0.082, iris: lord ? '#ff9a3a' : '#ffd23a', brow: 0.5 });
  if (lord) add(head, box(0.018, 0.17, 0.012), C.belly, 0.12, 0.14, 0.192, 0, 0, 0.35); // 刀疤

  // ── 頭飾 ──
  if (kind === 'warrior') {
    add(head, loft([[0.215, 0.195, 0.18], [0.29, 0.17, 0.155], [0.36, 0.08, 0.075, -0.01]], 10), C.iron);
    add(head, loft([[0.2, 0.205, 0.19], [0.235, 0.205, 0.19]], 10), C.ironDark);
  } else if (kind === 'miner') {
    add(head, loft([[0.22, 0.2, 0.19], [0.32, 0.17, 0.16], [0.38, 0.08, 0.08]], 10), '#d8a838');
    add(head, loft([[0.205, 0.235, 0.24, 0.02], [0.23, 0.23, 0.235, 0.02]], 10), '#d8a838');
    add(head, box(0.1, 0.09, 0.07), C.ironDark, 0, 0.28, 0.19);
    add(head, ball(0.038), '#fff6c8', 0, 0.28, 0.235);
  } else if (kind === 'scout') {
    add(head, loft([[0.21, 0.2, 0.185], [0.29, 0.16, 0.15, -0.01], [0.34, 0.07, 0.07, -0.03]], 10), C.green);
    add(head, slab([[0, 0.05], [0, -0.05], [-0.3, -0.16], [-0.2, 0.01]], 0.05), C.green, 0, 0.26, -0.15);
  } else {
    add(head, loft([[0.24, 0.17, 0.155], [0.3, 0.18, 0.165]], 10), C.brass);
    [-0.13, -0.065, 0, 0.065, 0.13].forEach((x, k) => { if (k !== 3) add(head, cone(0.032, k === 2 ? 0.17 : 0.12, 4), C.brass, x, 0.36, 0.15 - Math.abs(x) * 0.4); });
    add(head, ball(0.028), '#c0283a', 0, 0.27, 0.17);
  }

  // ── 手臂：肩、肘兩段 ──
  const arms = [];
  const elbows = [];
  for (const sx of [-1, 1]) {
    const shoulder = group(body, sx * 0.31, 0.45, -0.02);
    const arm = group(shoulder, 0, 0, 0, -0.34, 0, sx * 0.3);
    add(arm, ball(0.095), C.fur);
    add(arm, loft([[-0.25, 0.052, 0.055], [-0.12, 0.082, 0.085], [0.02, 0.072, 0.072]]), C.fur);
    const elbow = group(arm, 0, -0.25, 0, -0.6, 0, sx * -0.12);
    add(elbow, loft([[-0.23, 0.058, 0.058], [-0.09, 0.096, 0.096], [0.02, 0.055, 0.055]]), C.fur);
    add(elbow, loft([[-0.22, 0.073, 0.073], [-0.1, 0.104, 0.104]]), lord ? C.iron : C.leather);
    if (kind === 'warrior' || lord) add(elbow, loft([[-0.12, 0.107, 0.107], [-0.095, 0.107, 0.107]]), C.brass);
    add(elbow, loft([[-0.36, 0.05, 0.055], [-0.29, 0.09, 0.092], [-0.21, 0.065, 0.065]]), C.furDark);
    arms.push(shoulder);
    elbows.push(elbow);
  }
  // 武器手：一般狗頭人在 +X；領主比照 Boss.js 的慣例在 -X
  const W = lord ? 0 : 1;
  const inner = arms.map((a) => a.children[0]);

  // 肩甲（不對稱）
  const pauldron = (arm, sx, size, spikes) => {
    const pad = group(arm, sx * 0.035, 0.05, 0, 0, 0, sx * -0.34);
    pad.scale.setScalar(size);
    add(pad, loft([[-0.07, 0.165, 0.165], [0.02, 0.145, 0.145], [0.085, 0.07, 0.07]], 8), C.iron);
    add(pad, loft([[-0.09, 0.175, 0.175], [-0.06, 0.175, 0.175]], 8), C.ironDark);
    for (const [z, h] of spikes) add(pad, cone(0.033, h, 5), C.bone, sx * 0.05, 0.06 + h / 2, z, z * 2, 0, sx * -0.3);
  };
  if (kind === 'warrior') pauldron(inner[0], -1, 1, [[-0.09, 0.15], [0, 0.22], [0.09, 0.13]]);
  if (lord) {
    pauldron(inner[0], -1, 1.35, [[-0.09, 0.2], [0, 0.28], [0.09, 0.18]]);
    pauldron(inner[1], 1, 1.05, [[0, 0.16]]);
  }

  // ── 武器 ──
  const hand = group(elbows[W], 0, -0.29, 0, lord ? 2.5 : 1.2);
  if (kind === 'warrior') {
    add(hand, loft([[-0.2, 0.026, 0.026], [0.62, 0.032, 0.032]], 6), C.wood);
    add(hand, loft([[-0.24, 0.045, 0.045], [-0.19, 0.035, 0.035]], 6), C.ironDark);
    add(hand, loft([[0.4, 0.045, 0.045], [0.56, 0.045, 0.045]], 6), C.ironDark);
    add(hand, slab([[0.02, 0.4], [0.17, 0.31], [0.29, 0.26], [0.34, 0.45], [0.31, 0.62], [0.2, 0.74], [0.16, 0.6], [0.02, 0.56]], 0.05), C.steel);
    add(hand, slab([[-0.02, 0.43], [-0.2, 0.5], [-0.02, 0.55]], 0.04), C.ironDark);
    add(hand, cone(0.035, 0.14, 4), C.steel, 0, 0.69, 0);
    const shield = group(elbows[0], -0.15, -0.17, 0.02, 0.55, -1.25, 0);
    shield.scale.setScalar(0.86);
    add(shield, cyl(0.25, 0.25, 0.05, 9), C.wood, 0, 0, 0, Math.PI / 2);
    add(shield, ring(0.25, 0.028, 9, Math.PI * 1.82), C.iron, 0, 0, 0, 0, 0, 1.9);
    add(shield, box(0.07, 0.46, 0.015), C.red, 0, 0, 0.035, 0, 0, -0.5);
    add(shield, cone(0.075, 0.12, 6), C.steel, 0, 0, 0.085, Math.PI / 2);
  } else if (kind === 'miner') {
    add(hand, loft([[-0.18, 0.028, 0.028], [0.6, 0.034, 0.034]], 6), C.wood);
    add(hand, box(0.09, 0.11, 0.12), C.ironDark, 0, 0.55, 0);
    add(hand, slab([[0.04, 0.6], [0.24, 0.57], [0.4, 0.4], [0.24, 0.49], [0.04, 0.5]], 0.055), C.steel);
    add(hand, slab([[-0.04, 0.6], [-0.22, 0.56], [-0.3, 0.45], [-0.18, 0.5], [-0.04, 0.5]], 0.055), C.steel);
  } else if (kind === 'scout') {
    // 雙短刀
    const dagger = (h) => {
      add(h, loft([[-0.07, 0.022, 0.022], [0.06, 0.022, 0.022]], 6), C.leather);
      add(h, box(0.05, 0.03, 0.15), C.brass, 0, 0.07, 0);
      add(h, slab([[-0.035, 0.08], [0.04, 0.08], [0.085, 0.26], [0.05, 0.42], [-0.01, 0.26]], 0.025), C.steel);
    };
    dagger(hand);
    dagger(group(elbows[0], 0, -0.29, 0, 1.6));
  } else {
    // 鏽牙：鋸齒大刀
    add(hand, loft([[-0.22, 0.04, 0.04], [0.14, 0.04, 0.04]], 6), '#2e2420');
    add(hand, ball(0.055), C.brass, 0, -0.24, 0);
    add(hand, box(0.11, 0.06, 0.34), C.ironDark, 0, 0.16, 0);
    add(hand, slab([[-0.09, 0.18], [0.11, 0.18], [0.2, 0.36], [0.12, 0.4], [0.23, 0.56], [0.14, 0.6], [0.26, 0.78], [0.17, 0.82], [0.24, 1.02], [0.04, 1.2], [-0.11, 0.95]], 0.055), C.rust);
    add(hand, slab([[-0.09, 0.2], [-0.04, 0.2], [-0.06, 0.95], [-0.11, 0.95]], 0.075), C.ironDark);
    // 左手鐵拳套＋斷鏈
    add(elbows[1], loft([[-0.38, 0.08, 0.085], [-0.3, 0.125, 0.125], [-0.2, 0.095, 0.095]], 8), C.iron);
    for (let k = 0; k < 4; k++) add(elbows[1], ring(0.045, 0.014, 6), C.ironDark, 0.09, -0.42 - k * 0.07, 0, 0, k % 2 ? Math.PI / 2 : 0);
  }

  bake(root, [hips, body, neck, ...legs, ...knees, ...arms, ...elbows], eyes.glows);
  addOutline(root, 0.02);
  [body, ...knees, ...elbows].forEach((o) => { o.userData.rest = o.rotation.x; });
  const out = { root, body: hips, torso: body, head: neck, legs, knees, elbows, biped: true, ...eyes, mats: [mat] };
  // Boss.js 用 armR / armL；Enemy.js 用 arms（有 arms 就會套小怪的手臂動作）
  return lord ? { ...out, armR: arms[0], armL: arms[1], hip: 0.58 * size } : { ...out, arms };
}
