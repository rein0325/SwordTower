import * as THREE from 'three';
import { PLAYER } from '../../../data/config.js';
import { lerp, ease, wrapAngle } from '../../utils/math.js';
import { updateBlink } from './playerModel.js';

// 玩家的程序化動畫：依 Player.state 計算手臂、劍、身體、腿的姿勢，並更新刀光。
// 想調整揮劍軌跡或姿勢，改下面的 POSE / SWINGS。

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

// 右手姿勢：手臂 x/y/z、劍 sx/sz
const POSE = {
  idle: { x: -0.25, y: -0.2, z: 0.15, sx: -1.15, sz: 0 },
  run: { x: 0.35, y: -0.1, z: 0.2, sx: -1.35, sz: 0 },
  block: { x: -1.15, y: 0.55, z: 0, sx: -1.5, sz: 0.55 },
  potion: { x: -0.1, y: -0.2, z: 0.2, sx: -1.2, sz: 0 },
};
const SWINGS = {
  rightToLeft: { from: { x: -1.5, y: -1.7 }, to: { x: -1.3, y: 1.45 } },
  leftToRight: { from: { x: -1.25, y: 1.45 }, to: { x: -1.55, y: -1.7 } },
  overhead: { from: { x: -3.05, y: -0.15 }, to: { x: -0.8, y: 0.1 } },
};

/** 每幀呼叫一次，把 player 的狀態轉成模型姿勢 */
export function animatePlayer(p, dt) {
  const m = p.model;
  p.blinkT = (p.blinkT || 0) + dt;
  updateBlink(m, p.state === 'hurt' || p.state === 'dead' ? 0.05 : p.blinkT);
  const arm = m.rightArm;
  const sword = m.swordPivot;
  const t = p.stateTime;
  let target = POSE.idle;
  let rate = 14;
  let bodyRX = 0;
  let bodyRY = 0;
  let bodyY = m.bodyPivot;
  let legSwing = 0;
  let leftArmX = 0.1;

  const moving = p.state === 'move';
  if (moving) {
    p.walkPhase += dt * (p.speedNow > 6 ? 13 : 10);
    legSwing = Math.sin(p.walkPhase) * (p.speedNow > 6 ? 0.8 : 0.55);
    bodyY += Math.abs(Math.sin(p.walkPhase)) * 0.05;
    bodyRX = p.speedNow > 6 ? 0.18 : 0.06;
    leftArmX = -legSwing * 0.8;
    if (p.speedNow > 6) target = POSE.run;
  }

  let trailOn = false;
  m.rod.visible = p.state === 'work' && p.workKind === 'fishing';
  m.swordPivot.visible = !m.rod.visible;
  switch (p.state) {
    case 'work': {
      if (p.workKind === 'mining') {
        // 用劍柄敲礦：高舉→敲下 循環
        const k = (t % 0.5) / 0.5;
        const down = k < 0.35 ? ease(k / 0.35) : 1 - ease((k - 0.35) / 0.65) * 0.9;
        target = { x: lerp(-2.9, -0.9, down), y: -0.1, z: 0, sx: -1.4, sz: 0 };
        rate = 40;
        bodyRX = down * 0.25;
        legSwing = 0.3;
      } else if (p.workKind === 'fishing') {
        // 雙手持竿，上鉤時抖動
        const bite = p.workBite;
        target = { x: -1.0 + (bite ? Math.sin(t * 40) * 0.12 : Math.sin(t * 1.5) * 0.04), y: 0.25, z: 0, sx: 0, sz: 0 };
        leftArmX = -1.0;
        legSwing = 0.15;
      } else {
        // 採集：蹲下伸手
        target = { x: -0.9 + Math.sin(t * 6) * 0.15, y: 0.1, z: 0, sx: -1.2, sz: 0 };
        leftArmX = -0.8 - Math.sin(t * 6 + 1) * 0.15;
        bodyRX = 0.45;
        bodyY -= 0.32;
        legSwing = 0.6;
      }
      break;
    }
    case 'attack': {
      const def = PLAYER.combo[p.comboIndex];
      const sw = SWINGS[def.swing];
      const s0 = def.hitStart - 0.07;
      const s1 = def.hitEnd + 0.03;
      let k; // 揮劍進度 0~1
      if (t < s0) {
        k = 0;
        rate = 30;
      } else {
        k = ease((t - s0) / (s1 - s0));
        rate = 60;
      }
      target = {
        x: lerp(sw.from.x, sw.to.x, k),
        y: lerp(sw.from.y, sw.to.y, k),
        z: 0,
        sx: 0,
        sz: 0,
      };
      bodyRY = target.y * -0.22;
      bodyRX = def.swing === 'overhead' ? k * 0.3 : 0.08;
      legSwing = 0.35;
      trailOn = t >= s0 - 0.02 && t <= s1 + 0.05;
      break;
    }
    case 'skill': {
      const sk = p.skill;
      rate = 40;
      legSwing = 0.4;
      trailOn = t > 0.05 && t < sk.duration - 0.08;
      if (sk.kind === 'spin') {
        target = { x: -1.55, y: -1.55, z: 0, sx: 0, sz: 0 };
        bodyRY = -ease(t / sk.duration) * Math.PI * 4;
        bodyY -= 0.12;
      } else if (sk.kind === 'thrust') {
        // 先收劍再整個人往前刺
        const go = t >= sk.lunge.from;
        target = go ? { x: -1.55, y: 0.05, z: 0, sx: 0, sz: 0 } : { x: -0.6, y: -0.9, z: 0, sx: -0.5, sz: 0 };
        bodyRX = go ? 0.42 : 0.1;
        bodyRY = go ? -0.25 : 0.5;
        legSwing = 0.9;
      } else {
        // 弧月斬：橫掃；崩岩擊：高舉砸下
        const sw = sk.kind === 'wave' ? SWINGS.rightToLeft : SWINGS.overhead;
        const s1 = sk.hits[0] + 0.03;
        const s0 = s1 - 0.14;
        const k = t < s0 ? 0 : ease(Math.min(1, (t - s0) / (s1 - s0)));
        target = { x: lerp(sw.from.x, sw.to.x, k), y: lerp(sw.from.y, sw.to.y, k), z: 0, sx: 0, sz: 0 };
        rate = k > 0 ? 60 : 18;
        bodyRY = target.y * -0.25;
        bodyRX = sk.kind === 'slam' ? lerp(-0.25, 0.55, k) : 0.1;
        if (sk.kind === 'slam') bodyY += k < 1 ? 0.25 * Math.sin(Math.min(1, t / s1) * Math.PI) : -0.2;
        trailOn = k > 0 && t < s1 + 0.1;
      }
      break;
    }
    case 'dash': {
      // 衝刺：身體前傾、劍往後收、大跨步
      const k = Math.min(1, t / PLAYER.dash.duration);
      target = { x: 0.5, y: -0.3, z: 0.25, sx: -0.6, sz: 0 };
      rate = 30;
      bodyRX = 0.45 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5);
      bodyY -= 0.08;
      leftArmX = 0.7;
      break;
    }
    case 'block':
      target = POSE.block;
      rate = 30;
      bodyRX = -0.05;
      legSwing = 0.25;
      break;
    case 'potion':
      target = POSE.potion;
      leftArmX = -2.4;
      break;
    case 'sit':
      // 坐在長椅上：屁股落到座板高度（0.48），大腿往前伸，雙手放在腿上
      bodyY = m.bodyPivot - 0.36;
      bodyRX = -0.08;
      leftArmX = -0.7;
      target = { x: -0.7, y: 0, z: 0.1, sx: -1.2, sz: 0 };
      break;
    case 'hurt':
      bodyRX = -0.35;
      break;
    case 'guardbreak':
      bodyRX = -0.45 + Math.sin(t * 18) * 0.05;
      target = { x: 0.6, y: -0.6, z: 0.4, sx: -1.2, sz: 0 };
      break;
    case 'dead':
      bodyRX = -Math.PI / 2 * Math.min(1, t * 2.5);
      bodyY = m.bodyPivot - Math.min(1, t * 2.5) * 0.7;
      break;
  }

  arm.rotation.x = lerp(arm.rotation.x, target.x, rate * dt);
  arm.rotation.y = lerp(arm.rotation.y, target.y, rate * dt);
  arm.rotation.z = lerp(arm.rotation.z, target.z, rate * dt);
  sword.rotation.x = lerp(sword.rotation.x, target.sx, rate * dt);
  sword.rotation.z = lerp(sword.rotation.z, target.sz, rate * dt);

  // 空中：雙腿一前一後縮起
  if (!p.onGround && p.state !== 'dead') {
    legSwing = 0.6;
    if (p.state === 'idle' || p.state === 'move') leftArmX = -0.5;
  }
  const airborne = !p.onGround && p.state !== 'dead';
  const fastBody = p.state === 'skill' && p.skill.kind === 'spin';
  if (!fastBody) {
    // 旋風斬結束時身體可能轉了整圈，換算回 -π~π，避免反向轉回去
    m.body.rotation.x = wrapAngle(m.body.rotation.x);
    m.body.rotation.y = wrapAngle(m.body.rotation.y);
  }
  m.body.rotation.x = fastBody ? bodyRX : lerp(m.body.rotation.x, bodyRX, 15 * dt);
  m.body.rotation.y = fastBody ? bodyRY : lerp(m.body.rotation.y, bodyRY, 20 * dt);
  m.body.position.y = lerp(m.body.position.y, bodyY, 20 * dt);
  const stride = (moving && !airborne) || p.state === 'dash';
  if (p.state === 'dash') legSwing = Math.sin(t * 30) * 0.9;
  m.legs[0].rotation.x = lerp(m.legs[0].rotation.x, stride ? legSwing : airborne ? -legSwing : -legSwing * 0.5, 20 * dt);
  m.legs[1].rotation.x = lerp(m.legs[1].rotation.x, stride ? -legSwing : airborne ? legSwing * 0.8 : legSwing * 0.5, 20 * dt);
  if (p.state === 'sit') {
    for (const leg of m.legs) leg.rotation.x = lerp(leg.rotation.x, -1.35, 12 * dt);
  }
  m.leftArm.rotation.x = lerp(m.leftArm.rotation.x, leftArmX, 12 * dt);
  m.leftArm.rotation.z = 0.15;

  m.root.position.copy(p.pos);
  m.root.rotation.y = p.facing;

  if (trailOn) {
    m.root.updateMatrixWorld(true);
    m.baseMarker.getWorldPosition(_a);
    m.tipMarker.getWorldPosition(_b);
    p.trail.push(_a, _b);
  } else p.trail.decay();
}
