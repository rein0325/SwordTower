import * as THREE from 'three';
import { toon, mesh } from '../world/materials.js';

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
  const skin = toon('#ffe1c9');
  const hair = toon(opts.hair || '#d27a3a');
  const leather = toon('#6b4429');
  const boots = toon('#3b2a22');
  const dark = new THREE.MeshBasicMaterial({ color: '#2a2230' });

  // 身體
  body.add(at(mesh(new THREE.CapsuleGeometry(0.26, 0.42, 4, 12), coat), 0, 1.13, 0));
  body.add(at(mesh(new THREE.CylinderGeometry(0.29, 0.42, 0.46, 14, 1, true), coatDark), 0, 0.78, 0));
  body.add(at(mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.07, 14), leather), 0, 0.93, 0));
  body.add(at(mesh(new THREE.BoxGeometry(0.06, 0.5, 0.04), trim), 0, 1.15, 0.255));
  // 圍巾
  body.add(at(mesh(new THREE.TorusGeometry(0.16, 0.06, 6, 14), trim), 0, 1.42, 0).rotateX(Math.PI / 2));

  // 頭
  body.add(at(mesh(new THREE.SphereGeometry(0.23, 18, 14), skin), 0, 1.62, 0));
  const hairCap = mesh(new THREE.SphereGeometry(0.255, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), hair);
  body.add(at(hairCap, 0, 1.64, -0.01));
  const hairBack = mesh(new THREE.SphereGeometry(0.22, 12, 10), hair);
  hairBack.scale.set(1.1, 1.05, 0.8);
  body.add(at(hairBack, 0, 1.58, -0.09));
  // 瀏海
  for (let i = -1; i <= 1; i++) {
    const bang = mesh(new THREE.ConeGeometry(0.07, 0.18, 5), hair);
    bang.rotation.x = Math.PI + 0.35;
    body.add(at(bang, i * 0.09, 1.69, 0.19));
  }
  // 眼睛
  for (const sx of [-1, 1]) {
    body.add(at(mesh(new THREE.BoxGeometry(0.045, 0.075, 0.02), dark, { cast: false }), sx * 0.08, 1.6, 0.218));
  }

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
  const handle = mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 8), leather);
  handle.position.y = 0.03;
  const pommel = mesh(new THREE.SphereGeometry(0.045, 8, 6), toon('#d9b24a'));
  pommel.position.y = 0.15;
  const guard = mesh(new THREE.BoxGeometry(0.28, 0.05, 0.08), toon('#d9b24a'));
  guard.position.y = -0.09;
  const bladeMat = toon('#e4edf8', { emissive: '#3f74c9', emissiveIntensity: 0.3 });
  const blade = mesh(new THREE.BoxGeometry(0.075, 0.95, 0.025), bladeMat);
  blade.position.y = -0.585;
  const tip = mesh(new THREE.ConeGeometry(0.053, 0.16, 4), bladeMat);
  tip.rotation.set(Math.PI, Math.PI / 4, 0);
  tip.scale.z = 0.35;
  tip.position.y = -1.14;
  swordPivot.add(handle, pommel, guard, blade, tip);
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

  return { root, body, rightArm, leftArm, swordPivot, rod, rodTip, legs, baseMarker, tipMarker, bladeMat, bodyPivot: BODY_PIVOT };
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
