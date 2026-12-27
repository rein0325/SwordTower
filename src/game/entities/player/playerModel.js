// 積木風人物模型（玩家與 NPC 共用）、手持物、刀光
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { charToon as toon, mesh, addOutline } from '../../world/core/materials.js';
import { buildWeapon, disposeWeapon } from '../items/weaponModel.js';
import { WEAPON_BASE_LOOKS } from '../../../data/weaponLooks.js';

export const BODY_PIVOT = 0.9; // 身體旋轉中心高度

/** 圓角方塊（積木風的基本零件） */
export function rbox(w, h, d, r = 0.03) {
  return new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
}

/** 上窄下寬（或上寬下窄）的梯形方塊：wTop / wBot 是上下寬度 */
export function taperBox(wTop, wBot, h, d, r = 0.035) {
  const w = Math.max(wTop, wBot);
  const g = rbox(w, h, d, r);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + h / 2) / h;
    p.setX(i, (p.getX(i) / w) * (wBot + (wTop - wBot) * t));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * 積木風人物：方頭、梯形身體、方塊手腳，面向 +Z。
 * opts：coat / coatDark（衣服）、pants、hair、skin、eyes（眼睛顏色）、
 *       style（'swordsman' | 'guide' | 'alchemist' | 'smith'，決定髮型與配件）、sword（false = 不拿劍）。
 * 回傳的關節（body、rightArm、leftArm、legs、face）給 PlayerAnimator 與 Npc 驅動。
 */
export function buildPlayerModel(opts = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = BODY_PIVOT;
  root.add(body);
  const at = (obj, x, y, z) => {
    obj.position.set(x, y - BODY_PIVOT, z);
    return obj;
  };
  const style = opts.style || 'swordsman';
  const coat = toon(opts.coat || '#2f6b94');
  const coatDark = toon(opts.coatDark || '#24506f');
  const pants = toon(opts.pants || '#3b3a48');
  const skin = toon(opts.skin || '#f6cfa8');
  const hair = toon(opts.hair || '#6a4630');
  const leather = toon('#6b4a2c');
  const boots = toon('#3a2c24');

  // ===== 腿 =====
  body.add(at(mesh(rbox(0.38, 0.12, 0.22), pants), 0, 0.88, 0));
  const legs = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    at(pivot, sx * 0.095, 0.84, 0);
    const leg = mesh(rbox(0.17, 0.66, 0.2, 0.035), pants);
    leg.position.y = -0.36;
    const boot = mesh(rbox(0.185, 0.16, 0.26, 0.035), boots);
    boot.position.set(0, -0.76, 0.03);
    pivot.add(leg, boot);
    body.add(pivot);
    legs.push(pivot);
  }

  // ===== 身體：上寬下窄的梯形 =====
  body.add(at(mesh(taperBox(0.46, 0.38, 0.56, 0.24), coat), 0, 1.2, 0));
  body.add(at(mesh(rbox(0.41, 0.07, 0.26, 0.02), leather), 0, 0.95, 0)); // 腰帶
  body.add(at(mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.07, 12), skin), 0, 1.51, 0)); // 脖子

  // ===== 頭 =====
  const HEAD_Y = 1.74;
  const S = 0.42;
  const headGroup = new THREE.Group();
  at(headGroup, 0, HEAD_Y, 0);
  body.add(headGroup);
  headGroup.add(mesh(rbox(S, S * 0.95, S * 0.9, 0.07), skin));
  const face = buildBrickFace(HEAD_Y, S * 0.45, opts);
  face.position.y -= BODY_PIVOT;
  body.add(face);
  buildHair(headGroup, style, S, hair, opts);

  // ===== 手臂：方塊袖子＋方塊拳頭；手掌在手臂往下 0.58 =====
  const buildArm = (sx) => {
    const g = new THREE.Group();
    at(g, sx * 0.29, 1.42, 0);
    const upper = mesh(rbox(0.13, 0.5, 0.15, 0.035), coat);
    upper.position.y = -0.25;
    const fist = mesh(rbox(0.13, 0.12, 0.14, 0.035), skin);
    fist.position.y = -0.57;
    g.add(upper, fist);
    body.add(g);
    return g;
  };
  const leftArm = buildArm(1);
  // 右手（持劍），角色右側在 -X
  const rightArm = buildArm(-1);
  rightArm.rotation.order = 'YXZ';

  buildOutfit(body, at, style, { coat, coatDark, leather, hair });

  const hand = buildHandItems();
  hand.swordPivot.position.y = hand.rod.position.y = -0.58;
  hand.swordPivot.visible = opts.sword !== false;
  rightArm.add(hand.swordPivot, hand.rod);

  // 防具零件掛點（entities/player/armorPieces.js）：肩甲掛身上，護腕掛前臂
  const sock = (parent, x, y, z) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const armorSockets = {
    chest: sock(body, 0, 1.15 - BODY_PIVOT, 0),
    shoulderL: sock(leftArm, 0, 0, 0),
    shoulderR: sock(rightArm, 0, 0, 0),
    forearmL: sock(leftArm, 0, 0, 0),
    forearmR: sock(rightArm, 0, 0, 0),
    sizeScale: 1.1,
    forearmY: -0.42,
  };

  addOutline(root, 0.008);
  const model = { root, body, face, rightArm, leftArm, legs, ...hand, bodyPivot: BODY_PIVOT, weapon: null, armor: null, armorSockets };
  if (opts.sword !== false) setWeaponLook(model, opts.weaponLook || WEAPON_BASE_LOOKS.starter_sword.fixed);
  return model;
}

/** 平面的臉：大眼睛（含高光）、眉毛、嘴巴，貼在方頭正面；eyes 群組可整組做眨眼 */
function buildBrickFace(headY, frontZ, opts) {
  const face = new THREE.Group();
  face.position.set(0, headY, frontZ + 0.003);
  const flat = (color) => new THREE.MeshBasicMaterial({ color });
  const iris = flat(opts.eyes || '#2a2340');
  const white = flat('#ffffff');
  const browMat = flat(new THREE.Color(opts.hair || '#6a4630').multiplyScalar(0.55));
  const eyes = new THREE.Group();
  face.add(eyes);
  const mood = opts.style === 'smith' ? 0.35 : opts.style === 'swordsman' ? 0.15 : 0;
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.CircleGeometry(0.046, 16), iris);
    e.scale.set(0.75, 1.15, 1);
    e.position.set(sx * 0.092, -0.01, 0);
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.014, 10), white);
    hl.position.set(sx * 0.092 + 0.012, 0.016, 0.001);
    eyes.add(e, hl);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.02), browMat);
    b.position.set(sx * 0.092, 0.075, 0);
    b.rotation.z = sx * mood;
    face.add(b);
  }
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.013), browMat);
  mouth.position.set(0, -0.11, 0);
  face.add(mouth);
  face.userData.eyes = eyes;
  return face;
}

/** 依造型加頭髮與頭上的東西（頭的原點在頭中心） */
function buildHair(head, style, S, hair, opts) {
  const D = S * 0.9;
  const add = (geo, mat, x, y, z, rz = 0, rx = 0) => {
    const m = mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    head.add(m);
    return m;
  };
  if (style === 'smith') {
    add(rbox(S * 0.92, 0.17, 0.08, 0.04), toon(opts.hair || '#5a3a26'), 0, -0.15, D / 2); // 大鬍子
    add(rbox(S + 0.03, 0.065, D + 0.03, 0.02), toon('#9a3a2a'), 0, 0.15, 0); // 頭巾
    return;
  }
  // 髮帽＋後腦
  add(rbox(S + 0.04, 0.14, D + 0.04, 0.05), hair, 0, S * 0.42, 0);
  add(rbox(S + 0.04, S * 0.75, 0.1, 0.04), hair, 0, 0.04, -D / 2);
  if (style === 'alchemist') {
    // 兜帽：罩住頭頂與後面，臉露出來
    const hood = toon(opts.coatDark || '#41602a');
    add(rbox(S + 0.1, 0.1, D + 0.1, 0.04), hood, 0, S * 0.52, -0.01);
    for (const sx of [-1, 1]) add(rbox(0.06, S + 0.04, D + 0.08, 0.03), hood, sx * (S / 2 + 0.04), 0.02, -0.02);
    add(rbox(S + 0.12, S + 0.04, 0.08, 0.03), hood, 0, 0.02, -D / 2 - 0.05);
    return;
  }
  // 瀏海：三塊往兩側斜
  for (const sx of [-1, 0, 1]) add(rbox(0.13, 0.1, 0.06, 0.03), hair, sx * 0.13, S * 0.3, D / 2, sx * -0.15);
  if (style === 'guide') {
    // 側邊長髮＋馬尾
    for (const sx of [-1, 1]) add(rbox(0.07, S * 0.8, D * 0.7, 0.03), hair, sx * (S / 2 + 0.03), -0.02, -0.02);
    add(rbox(0.1, 0.34, 0.1, 0.04), hair, 0, -0.08, -D / 2 - 0.1, 0, 0.25);
    return;
  }
  // 劍士：頭頂幾撮翹起的方塊
  for (const [x, rz] of [[-0.1, 0.35], [0.02, -0.1], [0.12, -0.45]]) add(rbox(0.09, 0.12, 0.12, 0.03), hair, x, S * 0.55, -0.03, rz, -0.3);
}

/** 依造型加衣服配件 */
function buildOutfit(body, at, style, { coat, coatDark, leather }) {
  if (style === 'swordsman') {
    body.add(at(mesh(rbox(0.2, 0.07, 0.24, 0.025), toon('#b8c2cc')), 0.26, 1.47, 0)); // 左肩甲
    body.add(at(mesh(taperBox(0.4, 0.46, 0.22, 0.26, 0.02), coatDark), 0, 0.8, 0)); // 衣擺
    body.add(at(mesh(rbox(0.06, 0.05, 0.03, 0.01), toon('#d9b24a')), 0, 0.95, 0.135)); // 腰扣
  } else if (style === 'guide') {
    body.add(at(mesh(taperBox(0.42, 0.54, 0.34, 0.28, 0.02), coatDark), 0, 0.72, 0)); // 短裙
    body.add(at(mesh(rbox(0.5, 0.1, 0.3, 0.04), toon('#f1efe6')), 0, 1.46, 0)); // 披肩
  } else if (style === 'alchemist') {
    body.add(at(mesh(taperBox(0.44, 0.56, 0.62, 0.28, 0.03), coatDark), 0, 0.6, 0)); // 長袍
    body.add(at(mesh(rbox(0.14, 0.14, 0.08), leather), 0.27, 0.98, 0.04)); // 腰包
  } else if (style === 'smith') {
    body.add(at(mesh(rbox(0.36, 0.64, 0.03, 0.012), toon('#4a4440')), 0, 1.0, 0.13)); // 圍裙
  }
}

/**
 * 右手拿的東西：劍的掛點（含刀光標記）與釣竿。座標以手掌為原點、手臂方向為 -Y。
 * 程式人物與 VRM 人物共用。
 */
export function buildHandItems() {
  // 單手劍：劍身沿著手臂方向延伸
  const swordPivot = new THREE.Group();
  // 釣竿（釣魚時取代劍顯示）；釣線與浮標由 GatheringSystem 在世界座標繪製，從 rodTip 拉到水面
  const rod = new THREE.Group();
  rod.rotation.x = -1.2;
  const rodStick = mesh(new THREE.CylinderGeometry(0.015, 0.025, 1.9, 6), toon('#8a5a36'));
  rodStick.position.y = -0.9;
  const rodTip = new THREE.Object3D();
  rodTip.position.y = -1.85;
  rod.add(rodStick, rodTip);
  addOutline(rod, 0.012);
  rod.visible = false;

  const baseMarker = new THREE.Object3D();
  baseMarker.position.y = -0.25;
  const tipMarker = new THREE.Object3D();
  tipMarker.position.y = -1.18;
  swordPivot.add(baseMarker, tipMarker);
  return { swordPivot, rod, rodTip, baseMarker, tipMarker };
}

/** 換手上武器的外觀；外觀沒變就不重建 */
export function setWeaponLook(model, look) {
  const key = JSON.stringify(look);
  if (model.weapon?.key === key) return;
  if (model.weapon) {
    model.swordPivot.remove(model.weapon.group);
    disposeWeapon(model.weapon.group);
  }
  const { group, tipY } = buildWeapon(look);
  model.swordPivot.add(group);
  model.tipMarker.position.y = tipY - 0.03;
  model.weapon = { key, group };
}

/** 眨眼：每隔幾秒閉眼一下。t 為累積時間，seed 讓不同角色錯開 */
export function updateBlink(model, t, seed = 0) {
  const closed = (t + seed * 1.7) % 3.6 < 0.12;
  if (model.vrm) {
    model.vrm.expressionManager?.setValue('blink', closed ? 1 : 0);
    return;
  }
  const eyes = model.face?.userData.eyes;
  if (eyes) eyes.scale.y = closed ? 0.12 : 1;
}

/** 揮劍時的刀光拖尾 */
export class SwordTrail {
  constructor(scene, length = 14, color = '#9fd4ff') {
    this.length = length;
    this.points = [];
    this.color = new THREE.Color(color);
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(length * 2 * 3);
    this.colors = new Float32Array(length * 2 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const idx = [];
    for (let i = 0; i < length - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  push(a, b) {
    this.points.unshift({ a: a.clone(), b: b.clone() });
    if (this.points.length > this.length) this.points.pop();
    this.rebuild();
  }

  decay() {
    if (this.points.length) {
      this.points.pop();
      if (this.points.length) this.points.pop();
      this.rebuild();
    }
  }

  clear() {
    this.points.length = 0;
    this.rebuild();
  }

  rebuild() {
    const n = this.points.length;
    this.mesh.visible = n >= 2;
    if (n < 2) return;
    for (let i = 0; i < this.length; i++) {
      const p = this.points[Math.min(i, n - 1)];
      const k = i < n ? Math.pow(1 - i / (n - 1 || 1), 1.5) * 0.9 : 0;
      this.positions.set([p.a.x, p.a.y, p.a.z, p.b.x, p.b.y, p.b.z], i * 6);
      const c = this.color;
      this.colors.set([c.r * k * 0.3, c.g * k * 0.3, c.b * k * 0.3, c.r * k, c.g * k, c.b * k], i * 6);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}
