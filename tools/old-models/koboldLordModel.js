import * as THREE from 'three';
import { charToon as toon, addOutline } from '../../src/game/world/core/materials.js';
import { rbox, taperBox } from '../../src/game/entities/player/playerModel.js';
import { part, angryEyes } from '../../src/game/entities/enemies/enemyParts.js';

/** 髖關節高度 */
export const LORD_HIP = 1.75;

/**
 * 鏽牙領主·葛倫多（積木風狗頭人王），面向 +Z，身高約 4.3 公尺。
 * 深色鬃毛、缺了一角的鐵王冠、生鏽的鐵甲與破斗篷；右手一把鋸齒狀的鏽色大刀「鏽牙」，左手套著拖著斷鏈的鐵拳套。
 * 結構和苔岩守衛相同（Boss.js 共用）：armR 在 -X（領主的右手）。攻擊預告一律眼睛閃紅光。
 */
export function buildKoboldLord() {
  const E = { emissive: '#000000' };
  const fur = toon('#7d5636', E);
  const furDark = toon('#3e2a1e', E);
  const furLight = toon('#c9a47a', E);
  const iron = toon('#6c6f78', E);
  const ironDark = toon('#43454c', E);
  const rust = toon('#a4532b', E);
  const rustDark = toon('#6e3418', E);
  const gold = toon('#d9a83a', E);
  const cape = toon('#5a1e2a', E);
  const nose = toon('#1a1414', E);
  const fang = toon('#f2e8d2', E);
  const mats = [fur, furDark, furLight, iron, ironDark, rust, rustDark, gold, cape, nose, fang];

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = LORD_HIP;
  root.add(body);

  // 軀幹：倒梯形胸甲＋護腹＋腰帶＋鐵片裙
  part(body, taperBox(1.75, 1.25, 1.45, 1.05, 0.12), fur, 0, 0.95, 0);
  part(body, taperBox(1.85, 1.35, 1.1, 1.12, 0.1), iron, 0, 1.05, 0.02);
  part(body, rbox(0.9, 0.7, 0.08, 0.03), ironDark, 0, 1.1, 0.6);
  part(body, rbox(0.2, 0.2, 0.06, 0.03), gold, 0, 1.15, 0.65);
  part(body, rbox(1.35, 0.26, 1.0, 0.06), rustDark, 0, 0.2, 0);
  for (let k = 0; k < 5; k++) {
    const a = -0.5 + k * 0.25;
    part(body, rbox(0.34, 0.6, 0.08, 0.03), k % 2 ? iron : ironDark, Math.sin(a) * 0.65, -0.18, Math.cos(a) * 0.5, 0.15, a, 0);
  }
  // 肩甲（不對稱：右肩比較大、帶尖刺）
  part(body, rbox(0.8, 0.45, 0.9, 0.1), iron, -1.0, 1.72, 0, 0, 0, 0.35);
  part(body, new THREE.ConeGeometry(0.16, 0.6, 4), ironDark, -1.15, 2.1, 0, 0, Math.PI / 4, 0.5);
  part(body, rbox(0.65, 0.35, 0.75, 0.08), ironDark, 1.0, 1.66, 0, 0, 0, -0.3);
  // 破斗篷
  part(body, rbox(1.6, 2.2, 0.08, 0.03), cape, 0, 0.55, -0.6, 0.12);
  for (let k = 0; k < 4; k++) part(body, rbox(0.3, 0.3 + (k % 2) * 0.2, 0.08, 0.02), cape, -0.6 + k * 0.4, -0.65, -0.74, 0.12);
  // 尾巴
  part(body, rbox(0.2, 0.2, 0.9, 0.06), fur, 0, 0.05, -0.7, 0.7);

  // 頭與鬃毛
  const head = new THREE.Group();
  head.position.set(0, 1.95, 0.08);
  body.add(head);
  part(head, rbox(1.4, 1.1, 0.7, 0.1), furDark, 0, 0.1, -0.35); // 鬃毛
  part(head, rbox(1.0, 0.95, 0.95, 0.12), fur, 0, 0.3, 0.05);
  part(head, rbox(0.6, 0.45, 0.7, 0.08), fur, 0, 0.12, 0.75);
  part(head, rbox(0.55, 0.16, 0.62, 0.05), furLight, 0, -0.08, 0.7); // 下顎
  part(head, rbox(0.28, 0.2, 0.12, 0.04), nose, 0, 0.3, 1.1);
  for (const sx of [-1, 1]) {
    part(head, rbox(0.08, 0.22, 0.08, 0.02), fang, sx * 0.2, -0.05, 0.98, 0, 0, sx * 0.15);
    part(head, new THREE.ConeGeometry(0.2, 0.7, 4), furDark, sx * 0.4, 0.95, -0.05, -0.2, Math.PI / 4, sx * -0.35);
    part(head, rbox(0.3, 0.1, 0.1, 0.03), furDark, sx * 0.25, 0.58, 0.53, 0, 0, sx * 0.4); // 眉
  }
  // 缺角的鐵王冠
  part(head, rbox(1.05, 0.18, 1.0, 0.04), gold, 0, 0.82, 0.05);
  for (let k = 0; k < 5; k++) {
    if (k === 3) continue;
    part(head, new THREE.ConeGeometry(0.1, 0.38, 4), gold, -0.4 + k * 0.2, 1.08, 0.5, 0, Math.PI / 4, 0);
  }
  part(head, new THREE.OctahedronGeometry(0.12), toon('#c0283a', E), -0.2, 0.84, 0.56);
  // 刀疤
  part(head, rbox(0.05, 0.45, 0.04, 0.01), furLight, 0.28, 0.38, 0.53, 0, 0, 0.3);
  const eyes = angryEyes(head, { at: [0.25, 0.42, 0.53], size: 0.2, iris: '#ff9a3a', brow: 0.5 });

  // 手臂：右手（-X）握鏽牙大刀，左手（+X）鐵拳套＋斷鏈
  const arms = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.rotation.order = 'YXZ';
    pivot.position.set(sx * 1.08, 1.5, 0);
    part(pivot, rbox(0.48, 1.0, 0.52, 0.08), fur, 0, -0.45, 0);
    part(pivot, rbox(0.58, 0.7, 0.62, 0.08), iron, 0, -1.15, 0.02);
    part(pivot, rbox(0.6, 0.38, 0.62, 0.08), ironDark, 0, -1.62, 0.05);
    body.add(pivot);
    arms.push(pivot);
  }
  const [armR, armL] = arms;
  // 斷鏈
  for (let k = 0; k < 4; k++) part(armL, rbox(0.12, 0.26, 0.06, 0.02), ironDark, 0.08, -1.95 - k * 0.22, 0.05, 0, k % 2 ? Math.PI / 2 : 0, 0);
  // 鏽牙：刀身斜向前下方
  const sword = new THREE.Group();
  sword.position.set(0, -1.62, 0.1);
  sword.rotation.x = -1.0;
  armR.add(sword);
  part(sword, rbox(0.18, 0.7, 0.18, 0.04), toon('#2e2420', E), 0, 0.05, 0);
  part(sword, rbox(0.9, 0.18, 0.3, 0.05), ironDark, 0, -0.35, 0);
  part(sword, rbox(0.14, 2.5, 0.62, 0.04), rust, 0, -1.7, 0.06);
  part(sword, rbox(0.15, 2.3, 0.14, 0.03), rustDark, 0, -1.65, -0.22); // 刀背
  for (let k = 0; k < 6; k++) {
    part(sword, rbox(0.12, 0.22, 0.2, 0.02), rustDark, 0, -0.75 - k * 0.38, 0.42, 0.6);
  }
  part(sword, new THREE.ConeGeometry(0.32, 0.5, 4), rust, 0, -3.15, 0.06, Math.PI, Math.PI / 4, 0);

  // 腿
  const legs = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.42, 0, 0);
    part(pivot, rbox(0.56, 1.25, 0.62, 0.08), fur, 0, -0.65, 0);
    part(pivot, rbox(0.62, 0.42, 0.66, 0.06), ironDark, 0, -0.75, 0.04);
    part(pivot, rbox(0.66, 0.4, 0.92, 0.08), furDark, 0, -1.55, 0.14);
    body.add(pivot);
    legs.push(pivot);
  }

  addOutline(root, 0.035);
  return { root, body, head, legs, armR, armL, ...eyes, mats, hip: LORD_HIP };
}
