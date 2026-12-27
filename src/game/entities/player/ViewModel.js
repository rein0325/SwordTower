import * as THREE from 'three';
import { PLAYER } from '../../../data/config.js';
import { charToon as toon, addOutline } from '../../world/core/materials.js';
import { buildWeapon, disposeWeapon } from '../items/weaponModel.js';
import { SwordTrail, rbox } from './playerModel.js';

/**
 * 第一人稱的手臂與武器（view model）。
 * 放在自己的小場景裡，以鏡頭為原點（看向 -Z），由 PostFX 畫在最上層，不會穿進牆或怪物。
 * 每幀依玩家狀態（Player.state）算出目標姿勢，再平滑過去。
 *
 * 姿勢欄位（都在鏡頭座標）：
 *   rp / rr：右手臂位置／旋轉（手臂沿 -Z 往前伸，原點在手肘附近）
 *   hr：右手腕旋轉（劍身預設朝 +Y）
 *   lp / lr：左手臂位置／旋轉
 */

const COAT = '#2f6a91';
const ease = (k) => k * k * (3 - 2 * k);
const lerp = (a, b, k) => a + (b - a) * k;
const v3 = (x, y, z) => [x, y, z];

// 基本姿勢：右手持劍在右下，劍身往左上斜；左手在畫面外
const REST = { rp: v3(0.36, -0.42, -0.5), rr: v3(0.45, 0.32, -0.1), hr: v3(-1.05, -0.2, -0.55), lp: v3(-0.4, -0.9, -0.45), lr: v3(0.3, -0.3, 0) };
// 揮劍：劍身沿手臂往前（hr.x = -π/2），整隻手臂掃過畫面
const SWING_POSES = {
  rightToLeft: {
    from: { rp: v3(0.5, -0.22, -0.32), rr: v3(0.35, -1.05, 0.5), hr: v3(-1.45, 0, 0.3) },
    to: { rp: v3(-0.12, -0.42, -0.38), rr: v3(-0.15, 0.85, 0.4), hr: v3(-1.45, 0, 0.3) },
  },
  leftToRight: {
    from: { rp: v3(-0.08, -0.22, -0.38), rr: v3(0.3, 0.85, -0.5), hr: v3(-1.45, 0, -0.3) },
    to: { rp: v3(0.52, -0.45, -0.32), rr: v3(-0.2, -1.0, -0.4), hr: v3(-1.45, 0, -0.3) },
  },
  overhead: {
    from: { rp: v3(0.22, -0.05, -0.3), rr: v3(1.35, 0.15, 0), hr: v3(-1.3, 0, 0) },
    to: { rp: v3(0.12, -0.5, -0.38), rr: v3(-0.65, 0.12, 0), hr: v3(-1.4, 0, 0) },
  },
};

export class ViewModel {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.01, 20);
    this.scene.add(new THREE.HemisphereLight('#d4ebff', '#6f8a4a', 1.35));
    const sun = new THREE.DirectionalLight('#fff0d4', 2.0);
    sun.position.set(0.6, 1, 0.4);
    this.scene.add(sun);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.sleeveMat = toon(COAT);
    const cuff = toon('#24506f');
    const skin = toon('#f6cfa8');

    // ---- 右手 ----
    this.right = new THREE.Group();
    // 積木風：方塊袖子＋袖口＋方塊拳頭（和第三人稱的人物一樣）
    const fore = new THREE.Mesh(rbox(0.11, 0.11, 0.5, 0.025), this.sleeveMat);
    fore.position.z = 0.1;
    const cf = new THREE.Mesh(rbox(0.12, 0.12, 0.05, 0.015), cuff);
    cf.position.z = -0.15;
    this.bracerR = new THREE.Group(); // 防具的護腕（鎖甲、板甲才有）
    this.bracerR.position.z = -0.06;
    this.hand = new THREE.Group();
    this.hand.position.z = -0.23;
    this.hand.add(fist(skin));
    this.weaponHolder = new THREE.Group(); // 握柄穿過拳頭，劍身朝 +Y
    this.weaponHolder.position.set(-0.01, 0, -0.04);
    this.hand.add(this.weaponHolder);
    this.baseMarker = new THREE.Object3D();
    this.tipMarker = new THREE.Object3D();
    this.weaponHolder.add(this.baseMarker, this.tipMarker);
    // 釣竿（釣魚時取代武器）
    this.rod = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.018, 1.5, 8), toon('#8a6a42'));
    stick.position.y = 0.7;
    this.rodTip = new THREE.Object3D();
    this.rodTip.position.y = 1.45;
    this.rod.add(stick, this.rodTip);
    this.rod.visible = false;
    this.hand.add(this.rod);
    this.right.add(fore, cf, this.bracerR, this.hand);

    // ---- 左手（格檔扶劍、喝藥、採集時出現）----
    this.left = new THREE.Group();
    const lfore = fore.clone();
    const lcf = cf.clone();
    this.bracerL = new THREE.Group();
    this.bracerL.position.z = -0.06;
    this.leftHand = new THREE.Group();
    this.leftHand.position.z = -0.23;
    this.leftHand.add(fist(skin));
    // 藥水瓶
    this.potion = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), toon('#ff6b8a', { transparent: true, opacity: 0.9 }));
    glass.position.y = 0.05;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.05, 10), toon('#cfe8f0'));
    neck.position.y = 0.12;
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.025, 8), toon('#a07a50'));
    cork.position.y = 0.155;
    this.potion.add(glass, neck, cork);
    this.potion.position.set(0, 0.02, -0.06);
    this.potion.visible = false;
    this.leftHand.add(this.potion);
    this.left.add(lfore, lcf, this.bracerL, this.leftHand);

    this.root.add(this.right, this.left);
    addOutline(this.root, 0.006);
    this.root.traverse((o) => {
      if (o.isMesh) o.frustumCulled = false;
    });

    this.trail = new SwordTrail(this.scene, 10, '#4f7590'); // 離鏡頭近，顏色調淡才不會一片白
    this.pose = clonePose(REST);
    this.sway = new THREE.Vector2();
    this.lastYaw = null;
    this.lastPitch = null;
    this.weapon = null;
    this.applyPose(0, 0);
  }

  /** 換武器外觀（ProgressionSystem 換裝 → Player.applyGearLooks） */
  setWeapon(look) {
    if (this.weapon) {
      this.weaponHolder.remove(this.weapon);
      disposeWeapon(this.weapon);
    }
    const { group, tipY } = buildWeapon(look);
    group.rotation.x = Math.PI; // 模型的劍尖朝 -Y（垂在手下），第一人稱要朝上
    group.scale.setScalar(0.8); // 離鏡頭很近，縮小一點才不會擋住畫面
    group.traverse((o) => {
      if (o.isMesh) o.frustumCulled = false;
    });
    this.weaponHolder.add(group);
    this.weapon = group;
    this.baseMarker.position.y = 0.25;
    this.tipMarker.position.y = (-tipY - 0.03) * 0.8;
  }

  /** 防具外觀：袖子顏色、護腕 */
  setArmor(look) {
    for (const g of [this.bracerR, this.bracerL]) g.clear();
    this.sleeveMat.color.set(COAT);
    if (!look || look.type === 'coat') {
      if (look?.color) this.sleeveMat.color.set(look.color);
      return;
    }
    const plate = look.type === 'plate';
    const mat = plate ? toon(look.color) : toon('#5a3a24');
    for (const g of [this.bracerR, this.bracerL]) {
      const b = new THREE.Mesh(rbox(0.13, 0.13, 0.16, 0.025), mat);
      b.frustumCulled = false;
      g.add(b);
      addOutline(g, 0.006);
    }
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** 釣竿尖端的世界座標（釣線從這裡拉到水面） */
  rodTipWorld(out, mainCamera) {
    this.root.updateMatrixWorld(true);
    this.rodTip.getWorldPosition(out);
    return out.applyMatrix4(mainCamera.matrixWorld);
  }

  update(dt, p, cam, time) {
    const target = this.targetPose(p, time);
    const rate = target.rate ?? 18;
    const k = 1 - Math.exp(-rate * dt);
    for (const key of ['rp', 'rr', 'hr', 'lp', 'lr']) for (let i = 0; i < 3; i++) this.pose[key][i] = lerp(this.pose[key][i], target[key][i], k);

    // 轉動視角時手臂稍微落後，比較有重量感
    if (this.lastYaw !== null) {
      this.sway.x = THREE.MathUtils.clamp(this.sway.x + angleDiff(cam.yaw, this.lastYaw) * 0.6, -0.08, 0.08);
      this.sway.y = THREE.MathUtils.clamp(this.sway.y + (cam.pitch - this.lastPitch) * 0.5, -0.06, 0.06);
    }
    this.lastYaw = cam.yaw;
    this.lastPitch = cam.pitch;
    this.sway.multiplyScalar(Math.exp(-8 * dt));

    // 走路晃動、呼吸
    const moving = p.state === 'move';
    const run = p.speedNow > 6 ? 1.6 : 1;
    const bob = moving ? Math.sin(p.walkPhase) * 0.012 * run : 0;
    const bobY = moving ? -Math.abs(Math.cos(p.walkPhase)) * 0.014 * run : Math.sin(time * 1.6) * 0.004;

    this.applyPose(bob, bobY);

    const fishing = p.state === 'work' && p.workKind === 'fishing';
    this.rod.visible = fishing;
    if (this.weapon) this.weapon.visible = !fishing;
    this.potion.visible = p.state === 'potion';

    // 刀光（畫在手臂場景裡，跟著畫面走）
    if (target.trail && this.weapon) {
      this.root.updateMatrixWorld(true);
      this.trail.push(this.baseMarker.getWorldPosition(new THREE.Vector3()), this.tipMarker.getWorldPosition(new THREE.Vector3()));
    } else this.trail.decay();
  }

  /** 把目前的姿勢套到手臂上（bob：走路晃動） */
  applyPose(bob, bobY) {
    const P = this.pose;
    this.right.position.set(P.rp[0] + bob + this.sway.x, P.rp[1] + bobY - this.sway.y, P.rp[2]);
    this.right.rotation.set(P.rr[0], P.rr[1], P.rr[2]);
    this.hand.rotation.set(P.hr[0], P.hr[1], P.hr[2]);
    this.left.position.set(P.lp[0] + bob + this.sway.x, P.lp[1] + bobY - this.sway.y, P.lp[2]);
    this.left.rotation.set(P.lr[0], P.lr[1], P.lr[2]);
    this.left.visible = P.lp[1] > -0.85;
  }

  /** 依玩家狀態算出目標姿勢 */
  targetPose(p, time) {
    const t = p.stateTime;
    const out = clonePose(REST);
    switch (p.state) {
      case 'attack': {
        const def = PLAYER.combo[p.comboIndex];
        const sw = SWING_POSES[def.swing] || SWING_POSES.rightToLeft;
        const s0 = def.hitStart - 0.07;
        const s1 = def.hitEnd + 0.03;
        if (t < s0) {
          Object.assign(out, clonePose(sw.from));
          out.rate = 30;
        } else {
          const k = ease(Math.min(1, (t - s0) / (s1 - s0)));
          for (const key of ['rp', 'rr', 'hr']) out[key] = sw.from[key].map((a, i) => lerp(a, sw.to[key][i], k));
          out.rate = t < s1 + 0.05 ? 60 : 14;
          out.trail = t >= s0 - 0.02 && t <= s1 + 0.05;
        }
        out.lp = REST.lp.slice();
        out.lr = REST.lr.slice();
        break;
      }
      case 'skill': {
        const dur = p.skill.duration;
        if (p.skill.kind === 'thrust') {
          // 疾風突：劍尖朝前，往前刺出
          const go = t >= p.skill.lunge.from;
          Object.assign(out, go ? { rp: v3(0.14, -0.26, -0.72), rr: v3(0.05, 0.12, 0), hr: v3(-1.5, 0, 0) } : { rp: v3(0.34, -0.3, -0.1), rr: v3(0.1, 0.1, 0), hr: v3(-1.5, 0, 0) });
          out.rate = go ? 38 : 26;
          out.trail = go && t < dur - 0.1;
          break;
        }
        if (p.skill.kind !== 'spin') {
          // 弧月斬橫掃、崩岩擊高舉砸下
          const sw = p.skill.kind === 'wave' ? SWING_POSES.rightToLeft : SWING_POSES.overhead;
          const s1 = p.skill.hits[0] + 0.03;
          const s0 = s1 - 0.14;
          const k = t < s0 ? 0 : ease(Math.min(1, (t - s0) / (s1 - s0)));
          for (const key of ['rp', 'rr', 'hr']) out[key] = sw.from[key].map((a, i) => lerp(a, sw.to[key][i], k));
          if (p.skill.kind === 'slam' && k === 0) out.rp = v3(0.2, 0.05 + Math.sin(time * 50) * 0.006, -0.28); // 蓄力微微顫動
          out.rate = k > 0 ? 60 : 16;
          out.trail = k > 0 && t < s1 + 0.08;
          break;
        }
        // 旋風斬：連續橫掃
        const ph = ((t / dur) * 3) % 1;
        const sw = SWING_POSES.rightToLeft;
        const k = ease(ph);
        for (const key of ['rp', 'rr', 'hr']) out[key] = sw.from[key].map((a, i) => lerp(a, sw.to[key][i], k));
        out.rate = 50;
        out.trail = t > 0.05 && t < dur - 0.08;
        break;
      }
      case 'block':
        // 劍橫在面前，左手托著
        Object.assign(out, { rp: v3(0.22, -0.3, -0.42), rr: v3(0.25, 0.75, 0), hr: v3(0, 0, 1.45), lp: v3(-0.24, -0.33, -0.42), lr: v3(0.25, -0.7, 0), rate: 26 });
        break;
      case 'potion': {
        // 右手放低，左手把藥水舉到嘴邊
        const k = ease(Math.min(1, t / (PLAYER.potion.useTime * 0.45)));
        out.rp = v3(0.42, -0.62, -0.45);
        out.lp = v3(lerp(-0.3, -0.06, k), lerp(-0.75, -0.16, k), lerp(-0.45, -0.3, k));
        out.lr = v3(lerp(0.2, 1.05, k), -0.25, 0);
        break;
      }
      case 'work': {
        if (p.workKind === 'fishing') {
          const bite = p.workBite;
          Object.assign(out, { rp: v3(0.2, -0.38, -0.4), rr: v3(0.55 + (bite ? Math.sin(time * 40) * 0.06 : Math.sin(time * 1.5) * 0.02), 0.25, 0), hr: v3(-0.35, 0, 0.1) });
        } else if (p.workKind === 'mining') {
          // 用劍柄敲礦
          const k = (t % 0.5) / 0.5;
          const down = k < 0.35 ? ease(k / 0.35) : 1 - ease((k - 0.35) / 0.65) * 0.9;
          Object.assign(out, { rp: v3(0.2, lerp(-0.1, -0.45, down), -0.4), rr: v3(lerp(1.1, -0.5, down), 0.15, 0), hr: v3(1.2, 0, 0), rate: 40 });
        } else {
          // 採集：左手往地上伸
          out.rp = v3(0.42, -0.62, -0.45);
          out.lp = v3(-0.12, -0.5 + Math.sin(time * 6) * 0.03, -0.5);
          out.lr = v3(-0.7, 0.1, 0);
        }
        break;
      }
      case 'dash':
        // 衝刺：劍往下收到腰側
        out.rp = v3(0.45, -0.7, -0.35);
        out.rr = v3(0.5, 0.2, -0.2);
        out.rate = 20;
        break;
      case 'hurt':
        out.rp = v3(0.42, -0.5, -0.42);
        out.rr = v3(0.7, 0.1, -0.3);
        out.rate = 25;
        break;
      case 'guardbreak':
        out.rp = v3(0.5, -0.15, -0.4);
        out.rr = v3(1.0, -0.6, -0.3);
        out.rate = 20;
        break;
      case 'dead':
        out.rp = v3(0.4, -1.2, -0.4);
        out.rate = 4;
        break;
    }
    return out;
  }
}

/** 方塊拳頭（握柄從中間穿過） */
function fist(skin) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(rbox(0.12, 0.11, 0.12, 0.03), skin));
  return g;
}

function clonePose(p) {
  const o = {};
  for (const key of Object.keys(p)) o[key] = Array.isArray(p[key]) ? p[key].slice() : p[key];
  return o;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
