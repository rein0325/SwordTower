import * as THREE from 'three';
import { PLAYER } from '../../data/config.js';
import { buildPlayerModel, SwordTrail } from './playerModel.js';
import { animatePlayer } from './PlayerAnimator.js';
import { angleLerp } from '../utils/math.js';

const _a = new THREE.Vector3();

export class Player {
  constructor(scene) {
    this.model = buildPlayerModel();
    scene.add(this.model.root);
    this.trail = new SwordTrail(scene);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.radius = PLAYER.radius;
    this.stats = { hp: 120, stamina: 100, atk: 10, def: 0, crit: 0.08, critDmg: 0.6, aspd: 0 };
    this.reset();
  }

  reset(spawn = [0, 0, 16], potions = 3) {
    this.pos.set(...spawn);
    this.vel.set(0, 0, 0);
    this.facing = Math.PI;
    this.hp = this.stats.hp;
    this.stamina = this.stats.stamina;
    this.staminaDelay = 0;
    this.potions = potions;
    this.state = 'idle';
    this.stateTime = 0;
    this.comboIndex = 0;
    this.queuedAttack = false;
    this.hitSet = new Set();
    this.skillCd = 0;
    this.skillHitIdx = 0;
    this.skillHits = PLAYER.skill.hitTimes;
    this.workKind = null; // 'work' 狀態時的生活技能（gathering / mining / fishing）
    this.workBite = false; // 釣魚上鉤中（動畫用）
    this.invuln = 0;
    this.blockStartTime = -99;
    this.walkPhase = 0;
    this.speedNow = 0;
    this.dead = false;
    this.dodgeDir = new THREE.Vector3();
    this.trail.clear();
    this.model.root.position.copy(this.pos);
    this.model.body.rotation.set(0, 0, 0);
  }

  get forward() {
    return new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
  }

  isInvulnerable() {
    if (this.dead) return true;
    if (this.state === 'dodge') return this.stateTime >= PLAYER.dodge.iframeStart && this.stateTime <= PLAYER.dodge.iframeEnd;
    return this.invuln > 0;
  }

  setState(s) {
    this.state = s;
    this.stateTime = 0;
  }

  useStamina(n) {
    this.stamina = Math.max(0, this.stamina - n);
    this.staminaDelay = PLAYER.staminaRegenDelay;
  }

  update(dt, game) {
    if (dt <= 0) return;
    const input = game.input;
    this.stateTime += dt;
    this.invuln -= dt;
    this.skillCd = Math.max(0, this.skillCd - dt);

    if (this.staminaDelay > 0) this.staminaDelay -= dt;
    else if (this.state !== 'block' && this.state !== 'dodge') {
      const regen = PLAYER.staminaRegen * (1 + game.buffs.staminaRegenBonus);
      this.stamina = Math.min(this.stats.stamina, this.stamina + regen * dt);
    }

    // 擊退速度
    this.pos.addScaledVector(this.vel, dt);
    this.vel.multiplyScalar(Math.exp(-9 * dt));

    const move = game.camera.moveVector();
    const moveLen = move.length();
    let speed = 0;

    const tryDodge = () => {
      if (this.stamina >= PLAYER.dodge.cost * 0.5 && input.consume('Space')) {
        this.useStamina(PLAYER.dodge.cost);
        if (moveLen > 0.1) this.dodgeDir.copy(move).normalize();
        else this.dodgeDir.copy(this.forward);
        this.facing = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
        this.setState('dodge');
        game.audio.dodge();
        return true;
      }
      return false;
    };
    const trySkill = () => {
      if (this.skillCd <= 0 && this.stamina >= PLAYER.skill.staminaCost && input.consume('KeyQ')) {
        const ww = game.proficiency.whirlwind(); // 熟練度：冷卻縮短、Lv 5 多斬一刀
        this.useStamina(PLAYER.skill.staminaCost);
        this.skillCd = ww.cooldown;
        this.skillHits = ww.hitTimes;
        this.skillHitIdx = 0;
        this.skillFacing = this.facing;
        this.setState('skill');
        this.trail.clear();
        game.audio.swing(true);
        return true;
      }
      return false;
    };
    const tryAttack = () => {
      if (input.consume('Mouse0')) {
        this.startAttack(0, game, move);
        return true;
      }
      return false;
    };

    switch (this.state) {
      case 'idle':
      case 'move': {
        if (tryAttack() || trySkill() || tryDodge()) break;
        if (input.consume('KeyR') && this.potions > 0 && this.hp < this.stats.hp) {
          this.setState('potion');
          break;
        }
        if (input.consume('KeyE')) game.consumables.useQuick();
        if (input.down('Mouse2')) {
          this.startBlock(game);
          break;
        }
        if (moveLen > 0.1) {
          speed = input.down('ShiftLeft') || input.down('ShiftRight') ? PLAYER.runSpeed : PLAYER.walkSpeed;
          this.pos.addScaledVector(move, speed * dt);
          this.facing = angleLerp(this.facing, Math.atan2(move.x, move.z), PLAYER.turnSpeed * dt);
          this.state = 'move';
        } else this.state = 'idle';
        break;
      }
      case 'attack': {
        const def = PLAYER.combo[this.comboIndex];
        this.stateTime += dt * this.stats.aspd; // 攻擊速度加成
        const t = this.stateTime;
        if (t < def.hitStart + 0.04) {
          const k = 1 - t / (def.hitStart + 0.04);
          this.pos.addScaledVector(this.forward, def.lunge * k * dt * 2);
        }
        if (t >= def.hitStart && t <= def.hitEnd) {
          game.combat.playerAttack(this.pos, this.forward, def.range, def.arc, def.motion, this.hitSet, def.knockback, 'sword');
        }
        if (t > 0.06 && input.consume('Mouse0')) this.queuedAttack = true;
        if (t >= def.cancelAt) {
          if (this.queuedAttack && this.comboIndex < PLAYER.combo.length - 1) {
            this.startAttack(this.comboIndex + 1, game, move);
            break;
          }
          if (trySkill() || tryDodge()) {
            this.comboIndex = 0;
            break;
          }
          if (input.down('Mouse2') && !this.queuedAttack) {
            this.comboIndex = 0;
            this.startBlock(game);
            break;
          }
        }
        if (t >= def.duration) {
          if (this.queuedAttack) {
            this.startAttack(0, game, move);
            break;
          }
          this.comboIndex = 0;
          this.setState('idle');
        }
        break;
      }
      case 'skill': {
        const sk = PLAYER.skill;
        if (moveLen > 0.1) this.pos.addScaledVector(move, PLAYER.walkSpeed * 0.5 * dt);
        if (this.skillHitIdx < this.skillHits.length && this.stateTime >= this.skillHits[this.skillHitIdx]) {
          game.combat.playerAttack(this.pos, this.forward, sk.radius, 0, sk.motion, new Set(), sk.knockback, 'whirlwind');
          game.effects.ring(this.pos, '#9fd4ff', sk.radius, 0.3);
          this.skillHitIdx++;
        }
        if (this.stateTime >= sk.duration) {
          this.facing = this.skillFacing;
          this.setState('idle');
        }
        break;
      }
      case 'dodge': {
        const d = PLAYER.dodge;
        const k = 1 - this.stateTime / d.duration;
        this.pos.addScaledVector(this.dodgeDir, d.speed * Math.max(0.15, k) * dt);
        if (this.stateTime >= d.duration) this.setState('idle');
        break;
      }
      case 'block': {
        if (!input.down('Mouse2')) {
          this.setState('idle');
          break;
        }
        if (tryDodge()) break;
        if (moveLen > 0.1) this.pos.addScaledVector(move, PLAYER.walkSpeed * PLAYER.block.moveMult * dt);
        const target = game.combat.findTarget(this.pos, null, 10);
        const want = target ? Math.atan2(target.pos.x - this.pos.x, target.pos.z - this.pos.z) : game.camera.facing();
        this.facing = angleLerp(this.facing, want, 10 * dt);
        break;
      }
      case 'potion': {
        if (moveLen > 0.1) this.pos.addScaledVector(move, PLAYER.walkSpeed * 0.3 * dt);
        if (this.stateTime >= PLAYER.potion.useTime) {
          this.potions--;
          const heal = Math.min(PLAYER.potion.heal, this.stats.hp - this.hp);
          this.hp += heal;
          game.effects.damageNumber(_a.copy(this.pos).setY(2.1), `+${Math.round(heal)}`, 'heal');
          game.effects.sparks(_a.copy(this.pos).setY(1), '#7dffa0', 18, 3);
          game.audio.heal();
          this.setState('idle');
        }
        break;
      }
      case 'work': {
        // 採集／挖礦／釣魚中：移動、攻擊、翻滾都會中斷（GatheringSystem 偵測到狀態改變就取消）
        if (moveLen > 0.1) {
          this.setState('idle');
          break;
        }
        if (tryAttack() || tryDodge()) break;
        break;
      }
      case 'hurt':
        if (this.stateTime >= PLAYER.hurtTime) this.setState('idle');
        break;
      case 'guardbreak':
        if (this.stateTime >= PLAYER.block.guardBreakTime) this.setState('idle');
        break;
      case 'dead':
        break;
    }

    this.speedNow = speed;
    this.updatePose(dt);
  }

  startAttack(index, game, move) {
    this.comboIndex = index;
    this.queuedAttack = false;
    this.hitSet = new Set();
    // 自動朝向：輸入方向或鏡頭方向附近的敵人
    const baseDir = move.lengthSq() > 0.01 ? Math.atan2(move.x, move.z) : game.camera.facing();
    const target = game.combat.findTarget(this.pos, baseDir, PLAYER.autoAimRange, 140);
    this.facing = target ? Math.atan2(target.pos.x - this.pos.x, target.pos.z - this.pos.z) : baseDir;
    this.setState('attack');
    this.trail.clear();
    game.audio.swing(index === 2);
  }

  startBlock(game) {
    this.blockStartTime = game.time;
    this.setState('block');
    game.audio.blockUp();
  }

  takeHit(dmg, dir, game, knock = 6) {
    this.hp = Math.max(0, this.hp - dmg);
    this.invuln = PLAYER.invulnAfterHit;
    this.vel.copy(dir).setY(0).normalize().multiplyScalar(knock);
    this.trail.clear();
    if (this.hp <= 0) {
      this.dead = true;
      this.setState('dead');
    } else {
      this.comboIndex = 0;
      this.setState('hurt');
    }
  }

  guardBreak(dir) {
    this.stamina = 0;
    this.staminaDelay = PLAYER.staminaRegenDelay * 1.5;
    this.vel.copy(dir).setY(0).normalize().multiplyScalar(7);
    this.setState('guardbreak');
  }

  updatePose(dt) {
    animatePlayer(this, dt);
  }
}
