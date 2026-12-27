// 一般敵人：AI 狀態機、姿勢、眼睛紅光、頭頂血條（野豬、野狼、狗頭人共用）
import * as THREE from 'three';
import { heightAt } from '../../world/nature/height.js';
import { ENEMY_TYPES, WORLD } from '../../../data/config.js';
import { zoneAt } from '../../../data/worldMap.js';
import { angleLerp } from '../../utils/math.js';
import { buildBoarSample, buildWolfSample } from './lowpoly/beastSamples.js';
import { buildKoboldSample } from './lowpoly/koboldSamples.js';

const RESPAWN_FAR = 70; // 重生點要離玩家這麼遠（大約視野外）
const RESPAWN_SPREAD = 30; // 出生點太近時，在原出生點附近多遠內另找位置

const BAR_RANGE = 55; // 血條看得到的距離（公尺）

/** 怪物模型工廠：cfg.model → 建模函式（回傳 root、body、head、legs、eyeMat、glowMat、glows、mats） */
const MODELS = {
  boar: (cfg) => buildBoarSample({ color: cfg.color, armor: cfg.armor }),
  wolf: (cfg) => buildWolfSample({ color: cfg.color, mane: cfg.mane, scar: cfg.id === 'greywolf' }),
  kobold: (cfg) => buildKoboldSample(cfg.kind, cfg.color),
};

/**
 * 一般怪物（野外）：狀態機 idle → chase → windup → lunge（衝撞）→ recover。
 * 攻擊預告：所有怪物一律是「眼睛閃紅光」，身體不變色。
 */
export class Enemy {
  constructor(scene, typeId, spawn, game) {
    const cfg = ENEMY_TYPES[typeId];
    this.cfg = cfg;
    this.typeId = typeId;
    this.name = cfg.name;
    this.level = cfg.level;
    this.isBoss = false;
    this.radius = cfg.radius;
    this.hitHeight = 0.6 * cfg.scale;
    this.spawn = new THREE.Vector3(...spawn);
    this.home = this.spawn.clone(); // 原本的出生點；重生時會在附近另找視野外的位置
    this.pos = this.spawn.clone();
    this.vel = new THREE.Vector3();
    this.lungeDir = new THREE.Vector3();

    // 模型依 cfg.model 選擇（野豬、野狼、狗頭人）
    this.model = MODELS[cfg.model || 'boar'](cfg);
    this.root = this.model.root;
    this.body = this.model.body;
    this.bodyY = this.body.position.y;
    this.root.scale.setScalar(cfg.scale);
    scene.add(this.root);

    this.bar = document.createElement('div');
    this.bar.className = 'enemy-bar';
    this.bar.innerHTML = `<div class="enemy-label">Lv${cfg.level} ${cfg.name}</div><div class="enemy-track"><div class="trail"></div><div class="fill"></div></div>`;
    this.barFill = this.bar.querySelector('.fill');
    this.barTrail = this.bar.querySelector('.trail'); // 白色殘血：受傷後慢慢退
    game.effects.overlay.appendChild(this.bar);

    this.reset();
  }

  reset() {
    this.pos.copy(this.spawn);
    this.vel.set(0, 0, 0);
    this.facing = Math.random() * Math.PI * 2;
    this.hp = this.cfg.maxHp;
    this.state = 'idle';
    this.stateTime = 0;
    this.hitFlash = 0;
    this.attackCd = 0;
    this.wanderR = this.cfg.wander ?? 8; // 遊蕩半徑
    this.wanderTo = null;
    this.wanderT = Math.random() * 4;
    this.hasHit = false;
    this.flashed = false;
    this.lastHurt = -99;
    this.root.visible = true;
    this.root.scale.setScalar(this.cfg.scale);
    this.body.rotation.set(0, 0, 0);
    this.body.position.y = this.bodyY;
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

  update(dt, game) {
    if (dt <= 0) return;
    this.stateTime += dt;
    this.hitFlash -= dt;
    this.attackCd -= dt;
    this.pos.addScaledVector(this.vel, dt);
    this.vel.multiplyScalar(Math.exp(-6 * dt));

    const p = game.player;
    const dx = p.pos.x - this.pos.x;
    const dz = p.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const toward = Math.atan2(dx, dz);
    const a = this.cfg.attack;

    // 每幀的姿勢：gait 腿擺動速度、lean 前傾、headDown 低頭、eye 眼睛（0 平常、0.25 蓄力、1 閃紅光、-1 失神）
    const pose = { gait: 0, stride: 0.5, lean: 0, headDown: 0, eye: 0, bob: 0 };

    switch (this.state) {
      case 'dead': {
        // 翻倒後縮小消失
        const t = this.stateTime;
        this.body.rotation.z = Math.min(1, t / 0.35) * (Math.PI / 2);
        this.body.position.y = this.bodyY * (1 - Math.min(1, t / 0.35) * 0.5);
        const shrink = t < 0.6 ? 1 : Math.max(0.001, 1 - (t - 0.6) * 4);
        this.root.scale.setScalar(this.cfg.scale * shrink);
        if (t > 0.85) this.root.visible = false;
        if (t >= this.cfg.respawnTime && this.pickRespawn(game)) {
          this.reset();
          game.effects.sparks(new THREE.Vector3(this.pos.x, this.pos.y + 0.5, this.pos.z), '#fff2c8', 14, 3);
        }
        this.pos.y = heightAt(this.pos.x, this.pos.z);
        this.root.position.copy(this.pos);
        return;
      }
      case 'idle':
        if (!p.dead && dist < this.cfg.aggroRange && !game.safeZone.isSafe(p.pos)) this.setState('chase');
        else if (this.homeDist() > this.wanderR + 4) this.setState('return');
        else this.wander(dt, game, pose);
        break;
      case 'return': {
        // 脫離追擊：走回出生點並回滿血
        const hx = this.spawn.x - this.pos.x;
        const hz = this.spawn.z - this.pos.z;
        const hd = Math.hypot(hx, hz);
        this.facing = angleLerp(this.facing, Math.atan2(hx, hz), 8 * dt);
        pose.gait = 10;
        this.pos.x += Math.sin(this.facing) * this.cfg.speed * 1.3 * dt;
        this.pos.z += Math.cos(this.facing) * this.cfg.speed * 1.3 * dt;
        if (hd < 0.8) {
          this.hp = this.cfg.maxHp;
          this.setState('idle');
        }
        break;
      }
      case 'chase': {
        const leashed = this.homeDist() > WORLD.enemyLeash;
        if (p.dead || dist > this.cfg.aggroRange * 1.6 || game.safeZone.isSafe(p.pos) || leashed) {
          this.setState('return');
          break;
        }
        this.facing = angleLerp(this.facing, toward, 8 * dt);
        if (dist <= this.cfg.attackRange && this.attackCd <= 0) {
          this.setState('windup');
          this.flashed = false;
          break;
        }
        if (dist > 1.6) {
          pose.gait = 12;
          this.pos.x += Math.sin(this.facing) * this.cfg.speed * dt;
          this.pos.z += Math.cos(this.facing) * this.cfg.speed * dt;
        }
        break;
      }
      case 'windup': {
        // 蓄力：壓低身體、前腳刨地，命中前 flashLead 秒眼睛閃紅光
        const t = this.stateTime;
        const k = Math.min(1, t / a.windup);
        if (t < a.windup - 0.25) this.facing = angleLerp(this.facing, toward, 10 * dt);
        pose.lean = -0.12 * k;
        pose.headDown = 0.35 * k;
        pose.bob = -0.08 * k;
        this.windK = k;
        if (!this.model.biped) {
          this.model.legs[0].rotation.x = Math.sin(t * 18) * 0.6 * k; // 四腳獸刨地
          if (Math.random() < dt * 6) game.effects.dust(this.footWorld(), 1, '#c9a77a');
        }
        const lead = a.windup + 0.08 - t; // 預估命中前的時間
        if (lead <= a.flashLead) {
          pose.eye = 1;
          if (!this.flashed) {
            this.flashed = true;
            const eyeWorld = new THREE.Vector3();
            this.model.head.getWorldPosition(eyeWorld);
            game.effects.sparks(eyeWorld, '#ff4040', 8, 1.6);
          }
        } else pose.eye = 0.25;
        if (t >= a.windup) {
          this.lungeDir.set(Math.sin(this.facing), 0, Math.cos(this.facing));
          this.hasHit = false;
          this.setState('lunge');
        }
        break;
      }
      case 'lunge': {
        const k = 1 - this.stateTime / a.active;
        this.pos.addScaledVector(this.lungeDir, a.lungeSpeed * Math.max(0, k) * dt);
        pose.gait = 22;
        pose.stride = 0.8;
        pose.lean = 0.12;
        pose.headDown = 0.3;
        pose.eye = 1;
        if (!this.hasHit && dist <= a.hitRadius + p.radius) {
          this.hasHit = true;
          game.combat.enemyAttackPlayer(this, { damage: a.damage, guardable: true, knock: 5 });
        }
        if (this.stateTime >= a.active && this.state === 'lunge') this.setState('recover');
        break;
      }
      case 'recover':
        pose.headDown = -0.1;
        if (this.stateTime >= a.recover) {
          this.attackCd = this.cfg.attackCooldown[0] + Math.random() * (this.cfg.attackCooldown[1] - this.cfg.attackCooldown[0]);
          this.setState('chase');
        }
        break;
      case 'flinch':
        pose.lean = -0.2;
        pose.headDown = -0.25;
        if (this.stateTime >= this.cfg.flinchTime) this.setState('chase');
        break;
      case 'stagger':
        pose.headDown = 0.4;
        pose.eye = -1;
        pose.bob = -0.1;
        if (this.stateTime >= this.cfg.staggerTime) this.setState('chase');
        break;
    }
    this.updateVisual(pose, game.time, dt);
  }

  /** 離出生點的水平距離（不算高度：丘陵上 y 不同） */
  homeDist() {
    return Math.hypot(this.pos.x - this.spawn.x, this.pos.z - this.spawn.z);
  }

  /**
   * 重生位置：盡量在玩家視野外（RESPAWN_FAR 公尺外）。出生點太近時，在原出生點附近另找一點；
   * 找不到就再等一下（回傳 false）。
   */
  pickRespawn(game) {
    const p = game.player.pos;
    const far = (x, z) => Math.hypot(x - p.x, z - p.z) > RESPAWN_FAR;
    if (far(this.spawn.x, this.spawn.z)) return true;
    // 礦坑和高塔裡空間窄，不另找位置，等玩家走遠
    const zone = zoneAt(this.home.x, this.home.z);
    if (zone === 'tunnel' || this.home.z > 4000) return false;
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 20 + Math.random() * RESPAWN_SPREAD;
      const x = this.home.x + Math.sin(a) * r;
      const z = this.home.z + Math.cos(a) * r;
      const v = new THREE.Vector3(x, 0, z);
      if (far(x, z) && zoneAt(x, z) === zone && !game.safeZone.isSafe(v) && !game.collision.blocked(x, z)) {
        this.spawn.copy(v);
        return true;
      }
    }
    return false;
  }

  /**
   * 遊蕩：在出生點半徑 wanderR 內隨便挑一點慢慢走過去，到了就停下來嗅聞幾秒再換下一點。
   * 被牆卡住走不到（走超過 6 秒）也換下一點。wanderT > 0 是停留倒數，< 0 是已經走了多久。
   */
  wander(dt, game, pose) {
    this.wanderT -= dt;
    const t = this.wanderTo;
    if (t) {
      const wx = t.x - this.pos.x;
      const wz = t.z - this.pos.z;
      if (Math.hypot(wx, wz) < 0.6 || this.wanderT < -6) {
        this.wanderTo = null;
        this.wanderT = 2 + Math.random() * 4;
      } else {
        this.facing = angleLerp(this.facing, Math.atan2(wx, wz), 4 * dt);
        const sp = this.cfg.speed * 0.32;
        this.pos.x += Math.sin(this.facing) * sp * dt;
        this.pos.z += Math.cos(this.facing) * sp * dt;
        pose.gait = 6;
        pose.stride = 0.35;
        pose.headDown = 0.1;
        return;
      }
    }
    // 停下來嗅聞、東張西望
    pose.headDown = 0.15 + Math.sin(game.time * 1.5 + this.spawn.x) * 0.12;
    if (this.wanderT <= 0) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * this.wanderR;
      this.wanderTo = new THREE.Vector3(this.spawn.x + Math.sin(a) * r, 0, this.spawn.z + Math.cos(a) * r);
      this.wanderT = 0;
    }
  }

  /** 前腳附近的世界座標（刨地揚塵用） */
  footWorld() {
    const v = new THREE.Vector3(0, 0.05, 0.6 * this.cfg.scale);
    v.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.facing);
    return v.add(this.pos);
  }

  updateVisual(pose, time, dt) {
    const m = this.model;
    this.walkPhase = (this.walkPhase || 0) + pose.gait * dt;
    const sw = pose.gait > 0 ? Math.sin(this.walkPhase) * pose.stride : 0;
    // 對角線兩兩一組擺動（左前＋右後、右前＋左後）
    const legTargets = [sw, -sw, -sw, sw];
    m.legs.forEach((leg, i) => {
      if (this.state === 'windup' && i === 0 && !m.biped) return;
      leg.rotation.x += (legTargets[i] - leg.rotation.x) * Math.min(1, 20 * dt);
    });
    // 膝蓋：腿往後收的那一下彎起來
    m.knees?.forEach((knee, i) => { knee.rotation.x = knee.userData.rest + Math.max(0, m.legs[i].rotation.x) * 0.8; });
    const step = pose.gait > 0 ? Math.abs(Math.cos(this.walkPhase)) * 0.05 : Math.sin(time * 2 + this.spawn.x) * 0.012;
    this.body.position.y = this.bodyY + step + pose.bob;
    this.body.rotation.x += (pose.lean - this.body.rotation.x) * Math.min(1, 12 * dt);
    m.head.rotation.x += (pose.headDown - m.head.rotation.x) * Math.min(1, 12 * dt);
    if (this.state === 'stagger') this.body.rotation.z = Math.sin(this.stateTime * 12) * 0.18;
    else this.body.rotation.z *= 0.8;
    if (m.tail) m.tail.rotation.z = Math.sin(time * 9 + this.spawn.z) * 0.4;
    if (m.arms) this.animateArms(sw, dt);

    // 眼睛：攻擊預告一律閃紅光（與 BOSS 相同）
    if (pose.eye === 1) {
      const pulse = 0.7 + Math.sin(time * 40) * 0.3;
      m.eyeMat.color.set('#ff2020');
      m.glowMat.opacity = 0.9 * pulse;
      m.glows.forEach((g) => g.scale.setScalar(1 + pulse * 0.4));
    } else if (pose.eye === -1) {
      m.eyeMat.color.set('#6a5a5a');
      m.glowMat.opacity = 0;
    } else {
      m.eyeMat.color.set(pose.eye > 0 ? '#a02020' : '#2a1612');
      m.glowMat.opacity = pose.eye * 0.4;
      m.glows.forEach((g) => g.scale.setScalar(1));
    }
    m.glows.forEach((gl) => { gl.visible = m.glowMat.opacity > 0.01; }); // 沒發光就不畫
    // 受擊白閃（不是攻擊預告）
    const flash = this.hitFlash > 0 ? 0.8 : 0;
    for (const mat of m.mats) mat.emissive.setRGB(flash, flash, flash);
    this.pos.y = heightAt(this.pos.x, this.pos.z); // 跟著地形起伏
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.facing;
  }

  /** 兩腳站立的怪物（狗頭人）：右手舉起武器蓄力 → 往前劈下；走路時手腳交錯擺動 */
  animateArms(sw, dt) {
    const [left, right] = this.model.arms;
    let r = -sw * 0.8;
    let l = sw * 0.8;
    if (this.state === 'windup') r = -2.6 * (this.windK || 0);
    else if (this.state === 'lunge') r = 0.6;
    else if (this.state === 'recover') r = 0.2;
    else if (this.state === 'stagger' || this.state === 'dead') r = l = 0.3;
    if (this.cfg.kind === 'warrior' && ['chase', 'windup', 'lunge'].includes(this.state)) l = -1.0; // 舉盾
    const rate = this.state === 'lunge' ? 30 : 12;
    right.rotation.x += (r - right.rotation.x) * Math.min(1, rate * dt);
    left.rotation.x += (l - left.rotation.x) * Math.min(1, 12 * dt);
    // 手肘：蓄力時彎起來，劈下時甩直
    const elbow = this.model.elbows?.[1];
    if (elbow) {
      const bend = this.state === 'windup' ? -0.7 * (this.windK || 0) : this.state === 'lunge' ? 0.5 : 0;
      elbow.rotation.x += (elbow.userData.rest + bend - elbow.rotation.x) * Math.min(1, rate * dt);
    }
  }

  updateUI(game) {
    // 平常隱藏；在戰鬥中（追擊、攻擊、硬直）或 5 秒內受過傷才顯示
    const fighting = this.state !== 'idle' && this.state !== 'return';
    const p = game.player.pos;
    const near = (p.x - this.pos.x) ** 2 + (p.z - this.pos.z) ** 2 < BAR_RANGE * BAR_RANGE; // 傳送走之後，遠方的血條不要浮在畫面上
    const show = this.alive && near && (fighting || game.time - this.lastHurt < 5) && game.state !== 'title';
    if (!show) {
      this.bar.style.display = 'none';
      return;
    }
    const sp = game.effects.project(this.pos.x, this.pos.y + 1.75 * this.cfg.scale, this.pos.z);
    if (!sp) {
      this.bar.style.display = 'none';
      return;
    }
    this.bar.style.display = 'block';
    this.bar.style.transform = `translate(${sp.x}px, ${sp.y}px) translate(-50%, -100%)`;
    const pct = `${(this.hp / this.cfg.maxHp) * 100}%`;
    if (this.barFill.style.width !== pct) {
      this.barFill.style.width = pct;
      this.barTrail.style.width = pct; // CSS transition 讓殘血延遲退下
    }
  }

  takeDamage(dmg, dir, knockback, game) {
    this.hp -= dmg;
    this.hitFlash = 0.1;
    this.lastHurt = game.time;
    this.vel.addScaledVector(dir, knockback * 1.5);
    if (this.hp <= 0) {
      this.hp = 0;
      this.setState('dead');
      game.effects.sparks(new THREE.Vector3(this.pos.x, this.pos.y + 0.6, this.pos.z), '#f3dcc0', 30, 5);
      game.events.emit('enemyKilled', this);
    } else if (this.state !== 'stagger') {
      this.setState('flinch');
    }
  }

  stagger() {
    this.setState('stagger');
  }

  /** 收起（SpawnSystem 遠離時呼叫）：移除模型與血條，釋放幾何體與材質（描邊材質是共用的，不釋放） */
  dispose(scene) {
    scene.remove(this.root);
    this.bar.remove();
    this.root.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (!o.userData.outline) [].concat(o.material).forEach((m) => m.dispose());
    });
  }
}
