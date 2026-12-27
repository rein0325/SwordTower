import * as THREE from 'three';
import { BOSS, WORLD } from '../../../data/config.js';
import { buildGolemSample } from './lowpoly/golemSample.js';
import { HIP } from './bossModel.js';
import { angleLerp, lerp } from '../../utils/math.js';


/**
 * BOSS（共用一套 AI）：cfg 是 config.js 的 BOSS / LORD，build 是模型建構函式。
 * 招式：swipe 橫掃、slam 重擊、charge 衝撞，以及 spin 迴旋斬、leap 躍斬（cfg.attacks 有才會用）。
 */
export class Boss {
  constructor(scene, spawn, cfg = BOSS, build = buildGolemSample) {
    this.cfg = cfg;
    this.name = cfg.name;
    this.typeId = cfg.id;
    this.level = cfg.level;
    this.isBoss = true;
    this.radius = cfg.radius;
    this.hitHeight = cfg.hitHeight || 2.4;
    this.spawn = new THREE.Vector3(...spawn);
    this.pos = this.spawn.clone();
    this.model = build();
    this.hip = this.model.hip ?? HIP;
    this.leapFrom = new THREE.Vector3();
    this.spinAngle = 0;
    this.airY = 0;
    scene.add(this.model.root);

    // 重擊落點警示圈
    this.indicator = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 1, 48),
      new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: 0, depthWrite: false })
    );
    this.indicator.rotation.x = -Math.PI / 2;
    this.indicator.scale.setScalar(cfg.attacks.slam.radius);
    scene.add(this.indicator);
    // 警示圈內由中心往外長的實心圓：長滿就是落下的瞬間
    this.indicatorFill = new THREE.Mesh(
      new THREE.CircleGeometry(1, 48),
      new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: 0, depthWrite: false })
    );
    this.indicatorFill.rotation.x = -Math.PI / 2;
    scene.add(this.indicatorFill);

    this.slamPoint = new THREE.Vector3();
    this.chargeDir = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.pos.copy(this.spawn);
    this.facing = 0;
    this.hp = this.cfg.maxHp;
    this.state = 'dormant';
    this.stateTime = 0;
    this.engaged = false;
    this.phase2 = false;
    this.hitFlash = 0;
    this.idleDur = 1;
    this.atk = null;
    this.deadTime = 0;
    this.indicator.material.opacity = 0;
    this.indicatorFill.material.opacity = 0;
    this.poise = 0;
    this.poiseIdle = 0;
    this.poiseMax = this.cfg.poise.max; // 每倒一次就變長
    this.spinAngle = 0;
    this.airY = 0;
    const m = this.model;
    m.root.visible = true;
    m.root.position.copy(this.pos);
    m.root.rotation.set(0, this.facing, 0);
    m.body.rotation.set(0, 0, 0);
    m.body.position.y = this.hip;
    m.armR.rotation.set(0, 0, 0);
    m.armL.rotation.set(0, 0, 0);
  }

  get alive() {
    return this.state !== 'dead';
  }

  isStaggered() {
    return this.state === 'stagger';
  }

  setState(s) {
    this.state = s;
    this.stateTime = 0;
  }

  get speedMult() {
    return this.phase2 ? this.cfg.phase2.speedMult : 1;
  }

  engage(game) {
    if (this.engaged) return;
    this.engaged = true;
    this.idleDur = 1.2;
    this.setState('idle');
    game.effects.banner(this.name, 'boss');
    game.audio.roar();
    game.camera.shake(0.5);
  }

  update(dt, game) {
    if (dt <= 0) return;
    this.stateTime += dt;
    this.hitFlash -= dt;
    this.poiseIdle += dt;
    if (this.poiseIdle > this.cfg.poise.delay) this.poise = Math.max(0, this.poise - this.cfg.poise.decay * dt);
    const p = game.player;
    const dx = p.pos.x - this.pos.x;
    const dz = p.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const toward = Math.atan2(dx, dz);
    const pose = { lean: 0, twist: 0, y: 0, rx: 0.1, ry: 0, rz: 0.1, lx: 0.1, ly: 0, lz: -0.1, rate: 8, walk: 0, eye: 0, headX: 0 };

    // 脫離追擊判定（攻擊中會先把招式做完）
    if (this.engaged && (this.state === 'idle' || this.state === 'approach')) {
      const leashed = Math.hypot(this.pos.x - this.spawn.x, this.pos.z - this.spawn.z) > WORLD.bossLeash;
      if (p.dead || game.safeZone.isSafe(p.pos) || leashed) this.setState('return');
    }

    switch (this.state) {
      case 'dormant':
        pose.lean = 0.15;
        pose.headX = 0.3;
        if (dist < this.cfg.aggroRange && !p.dead) this.engage(game);
        break;
      case 'return': {
        // 玩家逃進安全區或拉得太遠：走回廣場，回到原位後回滿血重置
        const hx = this.spawn.x - this.pos.x;
        const hz = this.spawn.z - this.pos.z;
        this.facing = angleLerp(this.facing, Math.atan2(hx, hz), this.cfg.turnSpeed * dt);
        const sp = this.cfg.speed * 1.4;
        this.pos.x += Math.sin(this.facing) * sp * dt;
        this.pos.z += Math.cos(this.facing) * sp * dt;
        pose.walk = sp;
        if (Math.hypot(hx, hz) < 1) {
          this.reset();
          return;
        }
        break;
      }
      case 'idle':
        if (!p.dead) this.facing = angleLerp(this.facing, toward, this.cfg.turnSpeed * dt);
        if (this.stateTime >= this.idleDur && !p.dead) this.chooseAction(dist);
        break;
      case 'approach': {
        this.facing = angleLerp(this.facing, toward, this.cfg.turnSpeed * dt);
        const sp = this.cfg.speed * this.speedMult;
        this.pos.x += Math.sin(this.facing) * sp * dt;
        this.pos.z += Math.cos(this.facing) * sp * dt;
        pose.walk = sp;
        if (dist <= 4.3) this.startAttack(this.pickClose());
        else if (this.stateTime > 2.6) this.startAttack(this.cfg.attacks.leap && Math.random() < 0.5 ? 'leap' : 'charge');
        break;
      }
      case 'attack':
        this.updateAttack(dt, game, dist, toward, pose);
        break;
      case 'stagger': {
        const k = Math.min(1, this.stateTime * 5);
        pose.lean = 0.55 * k;
        pose.y = -0.75 * k;
        pose.rx = 0.4;
        pose.lx = 0.4;
        pose.rz = 0.5;
        pose.lz = -0.5;
        pose.headX = 0.5;
        pose.eye = -1;
        if (this.stateTime >= this.cfg.staggerTime) {
          this.idleDur = 0.4;
          this.setState('idle');
        }
        break;
      }
      case 'dead': {
        const k = Math.min(1, this.stateTime / 1.6);
        pose.lean = 0.9 * k;
        pose.y = -1.2 * k;
        pose.rx = 0.8;
        pose.lx = 0.8;
        pose.eye = -1;
        pose.rate = 3;
        if (this.stateTime > 1.6) this.model.root.position.y = -(this.stateTime - 1.6) * 1.2;
        if (this.stateTime > 4) this.model.root.visible = false;
        break;
      }
    }

    this.applyPose(dt, pose, game);
  }

  chooseAction(dist) {
    const A = this.cfg.attacks;
    if (dist > 8) {
      const r = Math.random();
      if (A.leap && r < 0.4) this.startAttack('leap');
      else if (r < 0.55) this.startAttack('charge');
      else this.setState('approach');
    } else if (dist <= 4.6) {
      this.startAttack(this.pickClose());
    } else if (Math.random() < 0.35) this.startAttack(A.leap && Math.random() < 0.5 ? 'leap' : 'slam');
    else this.setState('approach');
  }

  /** 近身時選招：有迴旋斬的 BOSS（領主）暴怒後更常用 */
  pickClose() {
    const r = Math.random();
    if (this.cfg.attacks.spin && r < (this.phase2 ? 0.4 : 0.25)) return 'spin';
    return Math.random() < 0.6 ? 'swipe' : 'slam';
  }

  startAttack(type) {
    const cfg = this.cfg.attacks[type];
    const windup = cfg.windup * (this.phase2 ? this.cfg.phase2.windupMult : 1);
    this.atk = { type, cfg, windup, hit: false, flashed: false, impact: false };
    this.setState('attack');
  }

  updateAttack(dt, game, dist, toward, pose) {
    const a = this.atk;
    const cfg = a.cfg;
    const t = this.stateTime;
    const p = game.player;
    const windup = a.windup;
    const fwdX = Math.sin(this.facing);
    const fwdZ = Math.cos(this.facing);

    // 眼睛紅光：攻擊命中前固定時間閃爍，作為格檔提示
    const hitAt = windup;
    if (t >= hitAt - this.cfg.flashLead && t < hitAt + 0.1) {
      pose.eye = 1;
      if (!a.flashed) {
        a.flashed = true;
        game.audio.warn();
        const eyeWorld = new THREE.Vector3();
        this.model.head.getWorldPosition(eyeWorld);
        eyeWorld.addScaledVector(new THREE.Vector3(fwdX, 0, fwdZ), 0.5);
        game.effects.sparks(eyeWorld, '#ff4040', 10, 2);
      }
    } else if (t < hitAt) pose.eye = 0.25;

    if (a.type === 'swipe') {
      if (t < windup - 0.25) this.facing = angleLerp(this.facing, toward, this.cfg.turnSpeed * 1.3 * dt);
      if (t < windup) {
        const k = t / windup;
        Object.assign(pose, { rx: -1.3, ry: -1.9 * k, rz: 0, twist: -0.5 * k, lean: -0.05 });
        pose.rate = 10;
      } else if (t < windup + cfg.active) {
        Object.assign(pose, { rx: -1.3, ry: 1.3, rz: 0, twist: 0.6, lean: 0.12, rate: 30 });
        if (!a.hit) {
          a.hit = true;
          game.audio.swing(true);
          const dot = (p.pos.x - this.pos.x) * fwdX + (p.pos.z - this.pos.z) * fwdZ;
          const cosHalf = Math.cos((cfg.arc * Math.PI) / 360);
          if (dist - p.radius <= cfg.range && (dist < 1 || dot / dist >= cosHalf)) {
            game.combat.enemyAttackPlayer(this, { damage: cfg.damage, guardable: true, knock: 8 });
          }
        }
      } else {
        Object.assign(pose, { rx: -1.0, ry: 1.0, twist: 0.4, rate: 4 });
      }
      if (this.state === 'attack' && t >= windup + cfg.active + cfg.recover) this.endAttack();
    } else if (a.type === 'slam') {
      if (t < windup - 0.5) {
        this.facing = angleLerp(this.facing, toward, this.cfg.turnSpeed * dt);
      }
      this.slamPoint.set(this.pos.x + fwdX * cfg.offset, 0.05, this.pos.z + fwdZ * cfg.offset);
      if (t < windup) {
        const k = Math.min(1, t / (windup * 0.7));
        Object.assign(pose, { rx: -3.0 * k, lx: -3.0 * k, ry: 0, ly: 0, rz: 0.15, lz: -0.15, lean: -0.25 * k, rate: 7 });
        this.indicator.position.copy(this.slamPoint);
        this.indicator.scale.setScalar(cfg.radius);
        this.indicator.material.opacity = 0.15 + 0.5 * (t / windup) + (pose.eye === 1 ? Math.sin(t * 40) * 0.15 : 0);
        this.indicatorFill.position.set(this.slamPoint.x, 0.04, this.slamPoint.z);
        this.indicatorFill.scale.setScalar(Math.max(0.01, this.cfg.attacks.slam.radius * (t / windup)));
        this.indicatorFill.material.opacity = 0.22;
      } else if (t < windup + cfg.active) {
        Object.assign(pose, { rx: -0.9, lx: -0.9, rz: 0.1, lz: -0.1, lean: 0.45, y: -0.3, rate: 35 });
        if (!a.impact) {
          a.impact = true;
          this.indicator.material.opacity = 0;
          this.indicatorFill.material.opacity = 0;
          game.effects.ring(this.slamPoint, '#ffd08a', cfg.radius, 0.45);
          game.effects.sparks(this.slamPoint.clone().setY(this.pos.y + 0.4), '#c9b18a', 28, 7);
          game.camera.shake(0.7);
          game.audio.slam();
          const d = Math.hypot(p.pos.x - this.slamPoint.x, p.pos.z - this.slamPoint.z);
          if (d - p.radius <= cfg.radius) {
            game.combat.enemyAttackPlayer(this, { damage: cfg.damage, guardable: false, knock: 10, from: this.slamPoint });
          }
        }
      } else {
        Object.assign(pose, { rx: -0.9, lx: -0.9, lean: 0.4, y: -0.25, rate: 3 });
      }
      if (this.state === 'attack' && t >= windup + cfg.active + cfg.recover) this.endAttack();
    } else if (a.type === 'charge') {
      if (t < windup) {
        this.facing = angleLerp(this.facing, toward, this.cfg.turnSpeed * 1.5 * dt);
        Object.assign(pose, { lean: 0.45 * Math.min(1, t * 3), rx: 0.9, lx: 0.9, y: -0.25, rate: 8 });
        this.chargeDir.set(Math.sin(this.facing), 0, Math.cos(this.facing));
      } else if (t < windup + cfg.dash) {
        const k = (t - windup) / cfg.dash;
        const sp = cfg.speed * this.speedMult * (k > 0.8 ? (1 - k) * 5 : 1);
        this.pos.addScaledVector(this.chargeDir, sp * dt);
        // 已經衝過玩家 3 公尺就提早收招
        const ahead = (p.pos.x - this.pos.x) * this.chargeDir.x + (p.pos.z - this.pos.z) * this.chargeDir.z;
        if (ahead < -3 && k < 0.8) this.stateTime = windup + cfg.dash * 0.8;
        Object.assign(pose, { lean: 0.55, rx: 1.1, lx: 1.1, y: -0.2, walk: 14, rate: 12 });
        if (Math.random() < 0.5) game.effects.sparks(new THREE.Vector3(this.pos.x, this.pos.y + 0.2, this.pos.z), '#c9b18a', 1, 2);
        if (!a.hit) {
          const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
          if (d <= cfg.hitRadius + p.radius) {
            a.hit = true;
            const res = game.combat.enemyAttackPlayer(this, { damage: cfg.damage, guardable: cfg.guardable, knock: 12 });
            if (res !== 'parried' && res !== 'dodged') game.camera.shake(0.4);
          }
        }
      } else {
        Object.assign(pose, { lean: 0.2, rate: 3 });
      }
      if (this.state === 'attack' && t >= windup + cfg.dash + cfg.recover) this.endAttack();
    } else if (a.type === 'spin') {
      // 迴旋斬：腳下出現警示圈，刀往後拉蓄力，然後原地轉兩圈；不能格檔，要跳開或衝刺閃過
      if (t < windup) {
        const k = Math.min(1, t / (windup * 0.6));
        if (t < windup - 0.3) this.facing = angleLerp(this.facing, toward, this.cfg.turnSpeed * dt);
        Object.assign(pose, { rx: -1.4, ry: -1.6 * k, rz: 0, lx: -0.6, twist: -0.8 * k, lean: 0.1, y: -0.35 * k, rate: 8 });
        this.indicator.position.set(this.pos.x, 0.05, this.pos.z);
        this.indicator.scale.setScalar(cfg.radius);
        this.indicator.material.opacity = 0.15 + 0.5 * (t / windup) + (pose.eye === 1 ? Math.sin(t * 40) * 0.15 : 0);
        this.indicatorFill.position.set(this.pos.x, 0.04, this.pos.z);
        this.indicatorFill.scale.setScalar(Math.max(0.01, cfg.radius * (t / windup)));
        this.indicatorFill.material.opacity = 0.22;
      } else if (t < windup + cfg.active) {
        Object.assign(pose, { rx: -1.45, ry: 0.6, rz: 0, lx: -0.4, twist: 0.3, lean: 0.05, y: -0.25, rate: 30 });
        this.spinAngle = ((t - windup) / cfg.active) * Math.PI * 4;
        if (!a.impact) {
          a.impact = true;
          this.indicator.material.opacity = 0;
          this.indicatorFill.material.opacity = 0;
          game.effects.ring(new THREE.Vector3(this.pos.x, this.pos.y + 0.1, this.pos.z), '#ffb070', cfg.radius, 0.4);
          game.audio.swing(true);
          game.camera.shake(0.4);
        }
        if (!a.hit && dist - p.radius <= cfg.radius) {
          a.hit = true;
          game.combat.enemyAttackPlayer(this, { damage: cfg.damage, guardable: false, knock: 11 });
        }
      } else {
        this.spinAngle = 0;
        Object.assign(pose, { rx: -0.6, ry: 0.4, lean: 0.25, y: -0.2, rate: 4 });
      }
      if (this.state === 'attack' && t >= windup + cfg.active + cfg.recover) this.endAttack();
    } else if (a.type === 'leap') {
      // 躍斬：蹲低蓄力 → 鎖定玩家位置跳起（落點出現警示圈）→ 落地重劈；不能格檔
      const takeoff = windup - cfg.air;
      if (t < takeoff) {
        this.facing = angleLerp(this.facing, toward, this.cfg.turnSpeed * 1.4 * dt);
        const k = Math.min(1, t / takeoff);
        Object.assign(pose, { rx: 0.7, lx: 0.7, lean: 0.35 * k, y: -0.6 * k, rate: 8 });
        // 落點跟著玩家移動，起跳瞬間固定
        const d = Math.min(cfg.maxDist, Math.max(0, dist - 1.5));
        this.slamPoint.set(this.pos.x + Math.sin(toward) * d, 0.05, this.pos.z + Math.cos(toward) * d);
        this.leapFrom.copy(this.pos);
      } else if (t < windup) {
        const k = (t - takeoff) / cfg.air;
        this.pos.x = lerp(this.leapFrom.x, this.slamPoint.x, k);
        this.pos.z = lerp(this.leapFrom.z, this.slamPoint.z, k);
        this.airY = Math.sin(Math.PI * k) * cfg.height;
        Object.assign(pose, { rx: -3.0, lx: -2.6, lean: -0.2, y: 0, rate: 10 });
      }
      if (t < windup) {
        this.indicator.position.copy(this.slamPoint);
        this.indicator.scale.setScalar(cfg.radius);
        this.indicator.material.opacity = 0.15 + 0.5 * (t / windup) + (pose.eye === 1 ? Math.sin(t * 40) * 0.15 : 0);
        this.indicatorFill.position.set(this.slamPoint.x, 0.04, this.slamPoint.z);
        this.indicatorFill.scale.setScalar(Math.max(0.01, cfg.radius * (t / windup)));
        this.indicatorFill.material.opacity = 0.22;
      } else if (t < windup + cfg.active) {
        this.airY = 0;
        Object.assign(pose, { rx: -0.8, lx: -0.6, lean: 0.5, y: -0.45, rate: 35 });
        if (!a.impact) {
          a.impact = true;
          this.indicator.material.opacity = 0;
          this.indicatorFill.material.opacity = 0;
          game.effects.ring(this.slamPoint, '#ffb070', cfg.radius, 0.5);
          game.effects.sparks(this.slamPoint.clone().setY(this.pos.y + 0.4), '#c9a27a', 34, 8);
          game.camera.shake(0.8);
          game.audio.slam();
          const d = Math.hypot(p.pos.x - this.slamPoint.x, p.pos.z - this.slamPoint.z);
          if (d - p.radius <= cfg.radius) {
            game.combat.enemyAttackPlayer(this, { damage: cfg.damage, guardable: false, knock: 12, from: this.slamPoint });
          }
        }
      } else {
        Object.assign(pose, { rx: -0.8, lx: -0.6, lean: 0.4, y: -0.35, rate: 3 });
      }
      if (this.state === 'attack' && t >= windup + cfg.active + cfg.recover) this.endAttack();
    }
  }

  endAttack() {
    const prev = this.atk?.type;
    this.atk = null;
    this.spinAngle = 0;
    this.airY = 0;
    // 領主暴怒後：橫掃之後有一半機率直接接迴旋斬
    if (this.phase2 && prev === 'swipe' && this.cfg.attacks.spin && Math.random() < 0.5) {
      this.startAttack('spin');
      return;
    }
    this.indicator.material.opacity = 0;
    this.indicatorFill.material.opacity = 0;
    const [lo, hi] = this.cfg.idleTime;
    this.idleDur = (lo + Math.random() * (hi - lo)) * (this.phase2 ? 0.7 : 1);
    this.setState('idle');
  }

  applyPose(dt, pose, game) {
    const m = this.model;
    const r = pose.rate * dt;
    m.armR.rotation.x = lerp(m.armR.rotation.x, pose.rx, r);
    m.armR.rotation.y = lerp(m.armR.rotation.y, pose.ry, r);
    m.armR.rotation.z = lerp(m.armR.rotation.z, pose.rz, r);
    m.armL.rotation.x = lerp(m.armL.rotation.x, pose.lx, r);
    m.armL.rotation.y = lerp(m.armL.rotation.y, pose.ly, r);
    m.armL.rotation.z = lerp(m.armL.rotation.z, pose.lz, r);
    m.body.rotation.x = lerp(m.body.rotation.x, pose.lean, r);
    m.body.rotation.y = lerp(m.body.rotation.y, pose.twist, r);
    m.body.position.y = lerp(m.body.position.y, this.hip + pose.y, r);
    m.head.rotation.x = lerp(m.head.rotation.x, pose.headX, 6 * dt);

    if (pose.walk > 0) {
      const ph = game.time * pose.walk * 1.6;
      m.legs[0].rotation.x = Math.sin(ph) * 0.45;
      m.legs[1].rotation.x = -Math.sin(ph) * 0.45;
      m.body.position.y += Math.abs(Math.sin(ph)) * 0.08;
    } else {
      m.legs[0].rotation.x = lerp(m.legs[0].rotation.x, 0, 8 * dt);
      m.legs[1].rotation.x = lerp(m.legs[1].rotation.x, 0, 8 * dt);
    }

    // 眼睛
    const eye = pose.eye;
    if (eye === 1) {
      const pulse = 0.75 + Math.sin(game.time * 45) * 0.25;
      m.eyeMat.color.set('#ff2020');
      m.glowMat.opacity = 0.9 * pulse;
      m.glows.forEach((g) => g.scale.setScalar(1 + pulse * 0.7));
    } else if (eye === -1) {
      m.eyeMat.color.set('#3a2a2a');
      m.glowMat.opacity = 0;
    } else {
      m.eyeMat.color.set(this.phase2 ? '#ff4a3a' : '#ff9a4a');
      m.glowMat.opacity = this.phase2 ? 0.35 : eye * 0.5;
      m.glows.forEach((g) => g.scale.setScalar(1));
    }
    m.glows.forEach((gl) => { gl.visible = m.glowMat.opacity > 0.01; }); // 沒發光就不畫
    if (m.core) {
      m.core.rotation.y += dt * 2;
      m.core.material.color.set(this.phase2 ? '#ff6b6b' : '#7fe3ff');
    }

    const flash = this.hitFlash > 0 ? 0.6 : 0;
    for (const mat of m.mats) mat.emissive.setRGB(flash, flash, flash);

    m.root.position.x = this.pos.x;
    m.root.position.z = this.pos.z;
    m.root.rotation.y = this.facing + this.spinAngle;
    if (this.state !== 'dead') m.root.position.y = this.airY;
  }

  /** 剩幾條血（cfg.bars 條，每條 maxHp / bars；只有一條時永遠是 1） */
  barsLeft(hp = this.hp) {
    const n = this.cfg.bars || 1;
    return Math.max(1, Math.ceil((hp / this.cfg.maxHp) * n - 1e-6));
  }

  takeDamage(dmg, dir, knockback, game) {
    if (!this.engaged) this.engage(game);
    const before = this.barsLeft();
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp > 0 && this.barsLeft() < before) {
      const left = this.barsLeft();
      game.effects.banner(`${this.cfg.short}的血條剩 ${left} 條`, 'warn', 1.2);
      game.camera.shake(0.45);
    }
    this.hitFlash = 0.08;
    // 硬直條：僵直中不累積；集滿就倒地
    if (this.state !== 'stagger' && this.hp > 0) {
      this.poise += dmg;
      this.poiseIdle = 0;
      if (this.poise >= this.poiseMax) {
        this.poiseMax = Math.min(this.cfg.poise.max * 3, this.poiseMax * this.cfg.poise.grow);
        this.stagger();
        game.effects.banner(`${this.cfg.short}失去平衡！`, 'parry', 0.9);
        game.camera.shake(0.5);
      }
    }
    if (!this.phase2 && this.hp > 0 && this.hp <= this.cfg.maxHp * this.cfg.phase2.hpRatio) {
      this.phase2 = true;
      game.effects.banner(this.cfg.enrageText || `${this.cfg.short}暴怒！攻擊變快了`, 'warn');
      game.audio.roar();
      game.camera.shake(0.6);
    }
    if (this.hp <= 0) {
      this.atk = null;
      this.spinAngle = 0;
      this.airY = 0;
      this.indicator.material.opacity = 0;
      this.indicatorFill.material.opacity = 0;
      this.setState('dead');
      game.effects.sparks(new THREE.Vector3(this.pos.x, this.pos.y + 2.5, this.pos.z), '#ffe08a', 60, 8);
      game.events.emit('enemyKilled', this);
    }
  }

  stagger() {
    this.atk = null;
    this.spinAngle = 0;
    this.airY = 0;
    this.poise = 0;
    this.indicator.material.opacity = 0;
    this.indicatorFill.material.opacity = 0;
    this.setState('stagger');
  }

  /** 頭頂血條：名字、血量（白色殘血）、硬直條；交戰中才顯示 */
  updateUI(game) {
    if (!this.bar) {
      this.bar = document.createElement('div');
      this.bar.className = 'enemy-bar boss-head';
      this.bar.innerHTML =
        `<div class="enemy-label">Lv${this.level} ${this.name}<span class="boss-tag"></span><span class="bar-count"></span></div>` +
        '<div class="enemy-track"><div class="trail"></div><div class="fill"></div></div>' +
        '<div class="poise-row"><div class="poise-track"><div></div></div><span>硬直</span></div>';
      this.barFill = this.bar.querySelector('.fill');
      this.barTrail = this.bar.querySelector('.trail');
      this.barPoise = this.bar.querySelector('.poise-track div');
      this.barTag = this.bar.querySelector('.boss-tag');
      this.barCount = this.bar.querySelector('.bar-count');
      game.effects.overlay.appendChild(this.bar);
    }
    const show = this.engaged && this.alive && game.state !== 'title';
    const sp = show ? game.effects.project(this.pos.x, this.cfg.barHeight || 4.7, this.pos.z) : null;
    if (!sp) {
      this.bar.style.display = 'none';
      return;
    }
    this.bar.style.display = 'block';
    this.bar.style.transform = `translate(${sp.x}px, ${sp.y}px) translate(-50%, -100%)`;
    // 多條血：只畫目前這一條，底色是下一條的顏色，右邊顯示 ×剩餘條數
    const n = this.cfg.bars || 1;
    const left = this.barsLeft();
    const seg = this.cfg.maxHp / n;
    const pct = `${((this.hp - (left - 1) * seg) / seg) * 100}%`;
    if (this.barLayer !== left) {
      this.barLayer = left;
      this.bar.dataset.layer = n > 1 ? left : '';
      this.barCount.textContent = n > 1 ? `×${left}` : '';
      // 換到下一條：殘血直接從滿的開始
      this.barTrail.style.transition = 'none';
      this.barTrail.style.width = pct;
      void this.barTrail.offsetWidth;
      this.barTrail.style.transition = '';
    }
    if (this.barFill.style.width !== pct) {
      this.barFill.style.width = pct;
      this.barTrail.style.width = pct; // CSS transition 讓殘血延遲退下
    }
    const staggered = this.isStaggered();
    this.barPoise.style.width = `${staggered ? 100 : Math.min(100, (this.poise / this.poiseMax) * 100)}%`;
    this.bar.classList.toggle('enraged', this.phase2);
    this.bar.classList.toggle('staggered', staggered);
    const tag = staggered ? '倒地中' : this.phase2 ? '暴怒' : '';
    if (this.barTag.textContent !== tag) this.barTag.textContent = tag;
  }

  dispose(scene) {
    scene.remove(this.model.root, this.indicator, this.indicatorFill);
    this.bar?.remove();
  }
}
