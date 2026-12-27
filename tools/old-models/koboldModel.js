import * as THREE from 'three';
import { charToon as toon, addOutline } from '../../src/game/world/core/materials.js';
import { rbox, taperBox } from '../../src/game/entities/player/playerModel.js';
import { part, angryEyes } from '../../src/game/entities/enemies/enemyParts.js';

/**
 * 積木風狗頭人（兩腳站立），面向 +Z，腳底在 y = 0，身高約 1.5。
 * opts.kind：'miner'（安全帽＋十字鎬）、'scout'（頭巾＋短刀）、'warrior'（鐵甲＋圓盾＋戰斧）、'lord'（王冠＋大劍）
 * opts.color：毛色。
 * 比野豬多了手臂（arms）與 biped 標記；攻擊時右手揮武器（Enemy › updateVisual 驅動）。
 */
export function buildKobold(opts = {}) {
  const kind = opts.kind || 'miner';
  const base = new THREE.Color(opts.color || '#9a6a44');
  const E = { emissive: '#000000' };
  const fur = toon(base.clone(), E);
  const furDark = toon(base.clone().multiplyScalar(0.6), E);
  const furLight = toon(base.clone().lerp(new THREE.Color('#f0dcc0'), 0.5), E);
  const cloth = toon(opts.cloth || { miner: '#5a6a3a', scout: '#3f6a52', warrior: '#5a3a3a', lord: '#6a2a3a' }[kind], E);
  const metal = toon('#8c939e', E);
  const metalDark = toon('#5a5f68', E);
  const wood = toon('#7a5432', E);
  const noseMat = toon('#1e1a1a', E);
  const gold = toon('#e0b23a', E);
  const mats = [fur, furDark, furLight, cloth, metal, metalDark, wood, noseMat, gold];

  const root = new THREE.Group();
  const body = new THREE.Group(); // 原點在腰
  body.position.y = 0.72;
  root.add(body);

  // 身體：梯形胸膛＋腰布
  part(body, taperBox(0.5, 0.38, 0.52, 0.3, 0.06), fur, 0, 0.3, 0);
  part(body, rbox(0.3, 0.3, 0.05, 0.02), furLight, 0, 0.3, 0.15);
  part(body, taperBox(0.42, 0.5, 0.26, 0.34, 0.04), cloth, 0, -0.02, 0);
  if (kind === 'warrior' || kind === 'lord') {
    part(body, taperBox(0.56, 0.44, 0.4, 0.36, 0.05), kind === 'lord' ? metalDark : metal, 0, 0.36, 0);
    for (const sx of [-1, 1]) part(body, rbox(0.22, 0.12, 0.3, 0.04), metalDark, sx * 0.33, 0.6, 0, 0, 0, sx * -0.35);
  }
  // 尾巴
  part(body, rbox(0.08, 0.08, 0.32, 0.03), fur, 0, -0.06, -0.24, 0.6);

  // 頭
  const head = new THREE.Group();
  head.position.set(0, 0.68, 0.02);
  body.add(head);
  const face = new THREE.Group();
  head.add(face);
  part(face, rbox(0.38, 0.34, 0.34, 0.06), fur, 0, 0.1, 0);
  part(face, rbox(0.2, 0.15, 0.26, 0.04), fur, 0, 0.03, 0.26);
  part(face, rbox(0.18, 0.06, 0.22, 0.02), furLight, 0, -0.05, 0.24);
  part(face, rbox(0.09, 0.07, 0.05, 0.02), noseMat, 0, 0.08, 0.4);
  for (const sx of [-1, 1]) part(face, new THREE.ConeGeometry(0.08, 0.28, 4), furDark, sx * 0.14, 0.38, -0.04, 0, Math.PI / 4, sx * -0.25);
  const eyes = angryEyes(face, { at: [0.1, 0.16, 0.173], size: 0.08, iris: kind === 'lord' ? '#ff9a3a' : '#ffd23a' });
  // 頭飾
  if (kind === 'miner') {
    part(face, rbox(0.42, 0.12, 0.42, 0.05), toon('#e0b23a', E), 0, 0.3, 0);
    part(face, rbox(0.1, 0.08, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: '#fff2b0' }), 0, 0.3, 0.22);
  } else if (kind === 'scout') {
    part(face, rbox(0.42, 0.1, 0.4, 0.04), cloth, 0, 0.24, -0.02);
    part(face, rbox(0.1, 0.3, 0.05, 0.02), cloth, 0.12, 0.12, -0.22, 0.3);
  } else if (kind === 'warrior') {
    part(face, rbox(0.42, 0.16, 0.4, 0.05), metal, 0, 0.27, -0.02);
    part(face, rbox(0.05, 0.12, 0.2, 0.02), metalDark, 0, 0.4, 0);
  } else if (kind === 'lord') {
    for (let k = 0; k < 5; k++) part(face, new THREE.ConeGeometry(0.05, 0.16, 4), gold, -0.16 + k * 0.08, 0.38, 0.12);
    part(face, rbox(0.42, 0.07, 0.4, 0.02), gold, 0, 0.29, 0);
  }

  // 手臂：肩膀關節；右手拿武器
  const arms = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.32, 0.52, 0);
    part(pivot, rbox(0.13, 0.42, 0.14, 0.04), fur, 0, -0.2, 0);
    part(pivot, rbox(0.14, 0.12, 0.15, 0.04), furDark, 0, -0.43, 0.01);
    body.add(pivot);
    arms.push(pivot);
  }
  const [leftArm, rightArm] = arms;
  const hand = new THREE.Group();
  hand.position.set(0, -0.46, 0.04);
  rightArm.add(hand);
  if (kind === 'miner') {
    part(hand, rbox(0.05, 0.05, 0.9, 0.02), wood, 0, 0, 0.3, 0, 0, 0);
    part(hand, rbox(0.06, 0.6, 0.07, 0.02), metal, 0, 0, 0.72, 0, 0, 0);
  } else if (kind === 'scout') {
    part(hand, rbox(0.06, 0.06, 0.16, 0.02), wood, 0, 0, 0.05);
    part(hand, rbox(0.03, 0.1, 0.5, 0.01), metal, 0, 0, 0.36);
  } else if (kind === 'warrior') {
    part(hand, rbox(0.06, 0.06, 1.0, 0.02), wood, 0, 0, 0.36);
    part(hand, rbox(0.05, 0.42, 0.3, 0.02), metal, 0, 0.08, 0.78);
    // 左手圓盾
    part(leftArm, new THREE.CylinderGeometry(0.34, 0.34, 0.07, 10), wood, -0.06, -0.3, 0.12, Math.PI / 2, 0, Math.PI / 2);
    part(leftArm, new THREE.CylinderGeometry(0.12, 0.12, 0.09, 8), metal, -0.1, -0.3, 0.12, Math.PI / 2, 0, Math.PI / 2);
  } else if (kind === 'lord') {
    part(hand, rbox(0.07, 0.07, 0.26, 0.02), toon('#3a2a2a', E), 0, 0, 0.1);
    part(hand, rbox(0.3, 0.06, 0.06, 0.02), gold, 0, 0, 0.25);
    part(hand, rbox(0.06, 0.16, 1.6, 0.02), metal, 0, 0, 1.05);
  }

  // 腿
  const legs = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.13, -0.12, 0);
    part(pivot, rbox(0.16, 0.5, 0.18, 0.04), fur, 0, -0.26, 0);
    part(pivot, rbox(0.18, 0.08, 0.28, 0.03), furDark, 0, -0.56, 0.05);
    body.add(pivot);
    legs.push(pivot);
  }

  addOutline(root, 0.02);
  return { root, body, head, legs, arms, biped: true, ...eyes, mats };
}
