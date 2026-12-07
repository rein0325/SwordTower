import * as THREE from 'three';
import { toon, skinToon, mesh, addOutline } from '../world/materials.js';
import { buildWeapon, disposeWeapon } from './weaponModel.js';
import { WEAPON_BASE_LOOKS } from '../../data/weaponLooks.js';

const BODY_PIVOT = 0.9; // 翻滾時的旋轉中心高度

/** 用基本幾何體拼出的簡化動漫風劍士，面向 +Z */
export function buildPlayerModel(opts = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = BODY_PIVOT;
  root.add(body);
  const at = (obj, x, y, z) => {
    obj.position.set(x, y - BODY_PIVOT, z);
    return obj;
  };

  const coat = toon(opts.coat || '#2f6b94');
  const coatDark = toon(opts.coatDark || '#24506f');
  const trim = toon('#f1efe6');
  const skin = skinToon('#ffe1c9');
  const hair = toon(opts.hair || '#d27a3a');
  const leather = toon('#6b4429');
  const boots = toon('#3b2a22');
  const dark = new THREE.MeshBasicMaterial({ color: '#2a2230' });

  // 身體
  body.add(at(mesh(new THREE.CapsuleGeometry(0.26, 0.42, 4, 12), coat), 0, 1.13, 0));
  body.add(at(mesh(new THREE.CylinderGeometry(0.29, 0.42, 0.46, 14, 1, true), coatDark), 0, 0.78, 0));
  body.add(at(mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.07, 14), leather), 0, 0.93, 0));
  body.add(at(mesh(new THREE.BoxGeometry(0.06, 0.5, 0.04), trim), 0, 1.15, 0.255));
  // 圍巾＋垂在背後的圍巾尾
  body.add(at(mesh(new THREE.TorusGeometry(0.16, 0.065, 8, 16), trim), 0, 1.42, 0).rotateX(Math.PI / 2));
  const scarfTail = mesh(new THREE.BoxGeometry(0.11, 0.36, 0.03), trim);
  scarfTail.rotation.set(0.25, 0, 0.12);
  body.add(at(scarfTail, 0.08, 1.24, -0.27));
  // 肩甲
  for (const sx of [-1, 1]) {
    const pad = mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), coatDark);
    pad.scale.set(1.1, 0.8, 1);
    pad.rotation.z = sx * -0.35;
    body.add(at(pad, sx * 0.33, 1.38, 0));
  }
  // 腰帶扣
  body.add(at(mesh(new THREE.BoxGeometry(0.09, 0.075, 0.03), toon('#d9b24a')), 0, 0.93, 0.285));

  // 頭：動漫比例，頭稍大、下巴略尖
  const HEAD_Y = 1.64;
  const HEAD_R = 0.25;
  const headBall = mesh(new THREE.SphereGeometry(HEAD_R, 20, 16), skin);
  headBall.scale.set(1, 1, 0.98);
  body.add(at(headBall, 0, HEAD_Y, 0));
  const chin = mesh(new THREE.SphereGeometry(0.16, 14, 10), skin);
  chin.scale.set(1, 0.8, 1);
  body.add(at(chin, 0, HEAD_Y - 0.12, 0.07));
  const face = buildAnimeFace(HEAD_Y, HEAD_R, opts, dark);
  face.position.y -= BODY_PIVOT;
  body.add(face);

  // 頭髮：髮帽＋後髮＋尖刺瀏海＋兩側鬢髮＋呆毛＋天使環
  const hairCap = mesh(new THREE.SphereGeometry(0.272, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), hair);
  hairCap.rotation.x = -0.12;
  body.add(at(hairCap, 0, HEAD_Y + 0.02, -0.015));
  const hairBack = mesh(new THREE.SphereGeometry(0.25, 14, 12), hair);
  hairBack.scale.set(1.08, 1.05, 0.85);
  body.add(at(hairBack, 0, HEAD_Y - 0.05, -0.08));
  const bangs = [[-0.15, 0.06, 0.4], [-0.075, 0.08, 0.15], [0, 0.07, -0.05], [0.08, 0.085, -0.2], [0.155, 0.06, -0.4]];
  for (const [x, dy, tilt] of bangs) {
    const bang = mesh(new THREE.ConeGeometry(0.065, 0.2, 4), hair);
    bang.rotation.set(Math.PI + 0.45, 0, tilt);
    body.add(at(bang, x, HEAD_Y + dy, 0.2));
  }
  for (const sx of [-1, 1]) {
    // 鬢髮：垂在臉頰兩側
    const lock = mesh(new THREE.ConeGeometry(0.06, 0.32, 4), hair);
    lock.rotation.set(Math.PI + 0.1, 0, sx * -0.12);
    body.add(at(lock, sx * 0.215, HEAD_Y - 0.1, 0.08));
    // 後腦外翹的髮尖
    for (let i = 0; i < 2; i++) {
      const spike = mesh(new THREE.ConeGeometry(0.075, 0.24, 4), hair);
      spike.rotation.set(-2.2 + i * 0.4, 0, sx * (0.7 + i * 0.3));
      body.add(at(spike, sx * (0.12 + i * 0.06), HEAD_Y - 0.06 - i * 0.08, -0.2));
    }
  }
  const ahoge = mesh(new THREE.ConeGeometry(0.035, 0.2, 4), hair);
  ahoge.rotation.set(-0.6, 0, 0.3);
  body.add(at(ahoge, 0.02, HEAD_Y + 0.3, 0.02));
  const shineMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(opts.hair || '#d27a3a').lerp(new THREE.Color('#ffffff'), 0.45) });
  const shine = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.01, 4, 24, Math.PI * 0.7), shineMat);
  shine.rotation.set(Math.PI / 2 + 0.08, 0, Math.PI * 0.15);
  body.add(at(shine, 0, HEAD_Y + 0.17, -0.01));

  // 腿
  const legs = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    at(pivot, sx * 0.13, 0.8, 0);
    const leg = mesh(new THREE.CapsuleGeometry(0.095, 0.48, 4, 8), coatDark);
    leg.position.y = -0.33;
    const boot = mesh(new THREE.BoxGeometry(0.17, 0.2, 0.28), boots);
    boot.position.set(0, -0.68, 0.04);
    pivot.add(leg, boot);
    body.add(pivot);
    legs.push(pivot);
  }

  // 左手
  const leftArm = new THREE.Group();
  at(leftArm, 0.36, 1.36, 0);
  const la = mesh(new THREE.CapsuleGeometry(0.07, 0.44, 4, 8), coat);
  la.position.y = -0.27;
  const lh = mesh(new THREE.SphereGeometry(0.075, 10, 8), skin);
  lh.position.y = -0.56;
  leftArm.add(la, lh);
  body.add(leftArm);

  // 右手（持劍），角色右側在 -X
  const rightArm = new THREE.Group();
  rightArm.rotation.order = 'YXZ';
  at(rightArm, -0.36, 1.36, 0);
  const ra = mesh(new THREE.CapsuleGeometry(0.07, 0.44, 4, 8), coat);
  ra.position.y = -0.27;
  const rh = mesh(new THREE.SphereGeometry(0.075, 10, 8), skin);
  rh.position.y = -0.56;
  rightArm.add(ra, rh);
  body.add(rightArm);

  // 單手劍：劍身沿著手臂方向延伸
  const swordPivot = new THREE.Group();
  swordPivot.position.y = -0.58;
  rightArm.add(swordPivot);
  swordPivot.visible = opts.sword !== false;

  // 釣竿（釣魚時取代劍顯示）；釣線與浮標由 GatheringSystem 在世界座標繪製，從 rodTip 拉到水面
  const rod = new THREE.Group();
  rod.position.y = -0.58;
  rod.rotation.x = -1.2;
  const rodStick = mesh(new THREE.CylinderGeometry(0.015, 0.025, 1.9, 6), toon('#8a5a36'));
  rodStick.position.y = -0.9;
  const rodTip = new THREE.Object3D();
  rodTip.position.y = -1.85;
  rod.add(rodStick, rodTip);
  rod.visible = false;
  rightArm.add(rod);

  const baseMarker = new THREE.Object3D();
  baseMarker.position.y = -0.25;
  const tipMarker = new THREE.Object3D();
  tipMarker.position.y = -1.18;
  swordPivot.add(baseMarker, tipMarker);

  addOutline(root, 0.012);
  const model = { root, body, face, rightArm, leftArm, swordPivot, rod, rodTip, legs, baseMarker, tipMarker, bodyPivot: BODY_PIVOT, weapon: null };
  // 武器另外組裝（描邊已在 weaponModel 裡加好），換武器時只換這一組
  if (opts.sword !== false) setWeaponLook(model, opts.weaponLook || WEAPON_BASE_LOOKS.starter_sword.fixed);
  return model;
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

/**
 * 動漫風的臉：大眼睛（眼白、虹膜、瞳孔、高光、上睫毛）、眉毛、小嘴、腮紅。
 * 都是貼在頭部球面前方的平面；回傳的 group 可整組做眨眼（scale.y）。
 */
function buildAnimeFace(headY, headR, opts, dark) {
  const face = new THREE.Group();
  face.position.y = headY;
  const flat = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
  const white = flat('#ffffff');
  const iris = flat(opts.eyes || '#3d78c9');
  const irisDark = flat(new THREE.Color(opts.eyes || '#3d78c9').multiplyScalar(0.45));
  const lash = flat('#2a1f2a');
  const brow = flat(new THREE.Color(opts.hair || '#d27a3a').multiplyScalar(0.6));
  const blush = flat('#ff8f9a', { transparent: true, opacity: 0.45, depthWrite: false });

  const eyes = new THREE.Group();
  face.add(eyes);
  // 貼在球面上的小平面：(x, y) 為臉上座標，lift 為離開表面的距離
  const onFace = (obj, x, y, lift = 0) => {
    const z = Math.sqrt(Math.max(0, headR * headR - x * x - y * y)) + 0.004 + lift;
    obj.position.set(x, y, z);
    obj.rotation.set(-Math.asin(y / headR), Math.asin(x / headR), 0);
    return obj;
  };
  for (const sx of [-1, 1]) {
    const eye = new THREE.Group();
    onFace(eye, sx * 0.092, -0.035);
    const w = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), white);
    w.scale.set(0.9, 1.2, 1);
    const ir = new THREE.Mesh(new THREE.CircleGeometry(0.04, 20), iris);
    ir.scale.set(0.95, 1.25, 1);
    ir.position.set(-sx * 0.004, -0.006, 0.001);
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.022, 14), irisDark);
    pupil.scale.set(0.9, 1.3, 1);
    pupil.position.set(-sx * 0.004, -0.004, 0.002);
    const hi = new THREE.Mesh(new THREE.CircleGeometry(0.012, 10), white);
    hi.position.set(sx * 0.012, 0.02, 0.003);
    const hi2 = new THREE.Mesh(new THREE.CircleGeometry(0.006, 8), white);
    hi2.position.set(-sx * 0.012, -0.03, 0.003);
    const lid = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.018), lash);
    lid.position.set(sx * 0.004, 0.058, 0.004);
    lid.rotation.z = sx * -0.18;
    const flick = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.012), lash);
    flick.position.set(sx * 0.058, 0.05, 0.004);
    flick.rotation.z = sx * 0.5;
    eye.add(w, ir, pupil, hi, hi2, lid, flick);
    eyes.add(eye);

    const b = onFace(new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.014), brow), sx * 0.09, 0.06, 0.012);
    b.rotation.z += sx * -0.12;
    face.add(b);
    const bl = onFace(new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), blush), sx * 0.135, -0.095);
    bl.scale.set(1.4, 0.7, 1);
    face.add(bl);
  }
  const mouth = onFace(new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.009), flat('#9a4a4a')), 0, -0.135, 0.02);
  face.add(mouth);
  face.userData.eyes = eyes;
  void dark;
  return face;
}

/** 眨眼：每隔幾秒閉眼一下。t 為累積時間，seed 讓不同角色錯開 */
export function updateBlink(model, t, seed = 0) {
  const eyes = model.face?.userData.eyes;
  if (!eyes) return;
  const cycle = (t + seed * 1.7) % 3.6;
  eyes.scale.y = cycle < 0.12 ? 0.12 : 1;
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
