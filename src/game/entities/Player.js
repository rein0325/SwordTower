import * as THREE from 'three';
import { PLAYER } from '../../data/config.js';
import { buildPlayerModel, setWeaponLook, SwordTrail } from './playerModel.js';
import { loadVrm, buildVrmPlayerModel, syncVrmPose, setVrmOutlineColor } from './vrmModel.js';
import { setArmorLook } from './armorPieces.js';
import { ViewModel } from './ViewModel.js';
import { angleLerp } from '../utils/math.js';
import { animatePlayer } from './PlayerAnimator.js';
import { setOutlineColor } from '../world/materials.js';

/** 玩家的 VRM 模型（VRoid Studio 匯出）；沒有這個檔案就用程式人物 */
export const PLAYER_VRM_URL = '/models/player.vrm';

const FOCUS_OUTLINE = '#4fe3ff'; // BOSS 戰時的玩家描邊色，混戰中也找得到自己

const _a = new THREE.Vector3();

export class Player {
  constructor(scene) {
    this.scene = scene;
    this.model = buildPlayerModel();
    // 第一人稱時身體模型隱藏（動畫照跑），畫面上看到的是 view model 的手臂與武器；第三人稱反過來
    scene.add(this.model.root);
    this.view = new ViewModel();
    this.weaponLook = null;
    this.armorLook = null;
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
    this.dashDir = new THREE.Vector3();
    this.vy = 0; // 垂直速度（跳躍、落下）
    this.onGround = true;
    this.sprinting = false; // 衝刺後按住 Shift 持續奔跑
    this.trail.clear();
    this.model.root.position.copy(this.pos);
    this.model.body.rotation.set(0, 0, 0);
  }

  get forward() {
    return new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
  }

  isInvulnerable() {
    if (this.dead) return true;
    if (this.state === 'dash') return this.stateTime >= PLAYER.dash.iframeStart && this.stateTime <= PLAYER.dash.iframeEnd;
    return this.invuln > 0;
  }

  /** 坐到長椅的座位上（TownLifeSystem 呼叫） */
  sitAt(seat) {
    if (this.dead) return;
    this.seat = seat;
    this.pos.x = seat.x;
    this.pos.z = seat.z;
    this.vel.set(0, 0, 0);
    this.facing = seat.ry;
    this.setState('sit');
  }

  setState(s) {
    this.state = s;
    this.stateTime = 0;
  }

/** 非同步載入 VRM，成功就換掉程式人物；失敗維持原樣 */
  async loadVrmModel(url = PLAYER_VRM_URL) {
    const vrm = await loadVrm(url);
    if (!vrm) return false;
    const old = this.model;
    this.model = buildVrmPlayerModel(vrm);
    this.scene.remove(old.root);
    this.scene.add(this.model.root);
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.facing;
    this.focusWeapon = undefined; // 讓描邊色重新套用
    this.applyGearLooks();
    return true;
  }

  /** 裝備外觀：武器握在手上、防具零件穿在身上（ProgressionSystem 換裝時呼叫） */
  setGearLooks(weaponLook, armorLook) {
    this.weaponLook = weaponLook;
    this.armorLook = armorLook;
    this.applyGearLooks();
  }

  applyGearLooks() {
    if (this.weaponLook) {
      setWeaponLook(this.model, this.weaponLook);
      this.view.setWeapon(this.weaponLook);
    }
    setArmorLook(this.model, this.armorLook);
    this.view.setArmor(this.armorLook);
  }

  /** 釣竿尖端的世界座標（GatheringSystem 畫釣線用） */
  rodTipWorld(out, game) {
    if (game.camera.mode === 'first') return this.view.rodTipWorld(out, game.threeCamera);
    this.model.root.updateMatrixWorld(true);
    return this.model.rodTip.getWorldPosition(out);
  }

  /** BOSS 戰時描邊改成青色；換武器後重新套一次 */
  setBossFocus(on) {
    const weapon = this.model.weapon;
    if (on === this.bossFocus && weapon === this.focusWeapon) return;
    this.bossFocus = on;
    this.focusWeapon = weapon;
    setOutlineColor(this.model.root, on ? FOCUS_OUTLINE : undefined);
    if (this.model.vrm) setVrmOutlineColor(this.model, on ? FOCUS_OUTLINE : null);
  }

  useStamina(n) {
    this.stamina = Math.max(0, this.stamina - n);
    this.staminaDelay = PLAYER.staminaRegenDelay;
  }

  update(dt, game) {
    if (dt <= 0) return;
    const input = game.input;
    this.setBossFocus(game.boss.engaged && game.boss.alive);
    this.stateTime += dt;
    this.invuln -= dt;
    this.skillCd = Math.max(0, this.skillCd - dt);

    if (this.staminaDelay > 0) this.staminaDelay -= dt;
    else if (this.state !== 'block' && this.state !== 'dash') {
      const regen = PLAYER.staminaRegen * (1 + game.buffs.staminaRegenBonus);
      this.stamina = Math.min(this.stats.stamina, this.stamina + regen * dt);
    }

    // 擊退速度
    this.pos.addScaledVector(this.vel, dt);
    this.vel.multiplyScalar(Math.exp(-9 * dt));

    const fp = game.camera.mode === 'first';
    const move = game.camera.moveVector();
    const moveLen = move.length();
    let speed = 0;

    const shiftDown = input.down('ShiftLeft') || input.down('ShiftRight');
    if (!shiftDown) this.sprinting = false;
    const tryDash = () => {
      const pressed = input.consume('ShiftLeft') | input.consume('ShiftRight'); // 兩個都要消耗掉
      if (pressed && this.stamina >= PLAYER.dash.cost * 0.5) {
        this.useStamina(PLAYER.dash.cost);
        // 往輸入方向衝刺；沒有輸入就往前
        if (moveLen > 0.1) this.dashDir.copy(move).normalize();
        else this.dashDir.copy(this.forward); // 第一人稱時 facing 就是視線方向
        if (!fp) this.facing = Math.atan2(this.dashDir.x, this.dashDir.z);
        this.setState('dash');
        this.sprinting = true;
        game.audio.dodge();
        if (this.onGround) game.effects.dust(_a.copy(this.pos), 6);
        return true;
      }
      return false;
    };
    const tryJump = () => {
      if (this.onGround && input.consume('Space')) {
        this.vy = PLAYER.jump.velocity;
        this.onGround = false;
        game.effects.dust(_a.copy(this.pos), 4);
        return true;
      }
      return false;
    };
    const trySkill = () => {
      if (this.skillCd <= 0 && this.stamina >= PLAYER.skill.staminaCost && input.consume('KeyR')) {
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

    // 第一人稱：身體永遠面向視線（攻擊、旋風斬、翻身中途不轉）
    if (fp && !['attack', 'skill', 'dash', 'dead'].includes(this.state)) this.facing = game.camera.facing();
    // 第三人稱格檔：轉向附近的敵人，沒有就面向鏡頭方向
    if (!fp && this.state === 'block') {
      const target = game.combat.findTarget(this.pos, null, 10);
      const want = target ? Math.atan2(target.pos.x - this.pos.x, target.pos.z - this.pos.z) : game.camera.facing();
      this.facing = angleLerp(this.facing, want, 10 * dt);
    }

    switch (this.state) {
      case 'idle':
      case 'move': {
        if (tryAttack() || trySkill() || tryDash()) break;
        tryJump();
        // T、F、G 是之後的技能欄位，目前沒有技能：吃掉按鍵避免殘留
        for (const k of ['KeyT', 'KeyF', 'KeyG']) input.consume(k);
        // 快捷欄 Q：預設是回復藥水，也可以在背包換成料理／藥劑
        if (input.consume('KeyQ')) {
          if (!game.char.quickItem) {
            if (this.potions > 0 && this.hp < this.stats.hp) {
              this.setState('potion');
              break;
            }
          } else game.consumables.useQuick();
        }
        if (input.down('Mouse2')) {
          this.startBlock(game);
          break;
        }
        if (moveLen > 0.1) {
          speed = this.sprinting ? PLAYER.runSpeed : PLAYER.walkSpeed;
          if (!this.onGround) speed *= PLAYER.jump.airControl;
          this.pos.addScaledVector(move, speed * dt);
          if (!fp) this.facing = angleLerp(this.facing, Math.atan2(move.x, move.z), PLAYER.turnSpeed * dt);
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
          if (trySkill() || tryDash()) {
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
      case 'dash': {
        // 前段全速、後段減速到跑步速度，接奔跑不會頓一下
        const d = PLAYER.dash;
        const k = this.stateTime / d.duration;
        const sp = k < 0.6 ? d.speed : d.speed + (PLAYER.runSpeed - d.speed) * ((k - 0.6) / 0.4);
        this.pos.addScaledVector(this.dashDir, sp * dt);
        if (this.stateTime >= d.duration) this.setState(shiftDown && moveLen > 0.1 ? 'move' : 'idle');
        break;
      }
      case 'block': {
        if (!input.down('Mouse2')) {
          this.setState('idle');
          break;
        }
        if (tryDash()) break;
        if (moveLen > 0.1) this.pos.addScaledVector(move, PLAYER.walkSpeed * PLAYER.block.moveMult * dt);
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
        // 採集／挖礦／釣魚中：移動、攻擊、衝刺都會中斷（GatheringSystem 偵測到狀態改變就取消）
        if (moveLen > 0.1) {
          this.setState('idle');
          break;
        }
        if (tryAttack() || tryDash()) break;
        break;
      }
      case 'sit': {
        // 坐在長椅上：移動、跳、E 都會站起來（往前站出長椅）
        const up = moveLen > 0.1 || input.consume('Space') || input.consume('KeyE') || input.consume('Mouse0');
        this.pos.x = this.seat.x;
        this.pos.z = this.seat.z;
        this.facing = this.seat.ry;
        if (up) {
          this.pos.x += Math.sin(this.seat.ry) * 0.8;
          this.pos.z += Math.cos(this.seat.ry) * 0.8;
          this.seat = null;
          this.setState('idle');
        }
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

    this.updateVertical(dt, game);
    this.speedNow = speed;
    this.updatePose(dt, game);
  }

  /** 重力與落地；地面高度由 CollisionSystem.groundAt 決定（平地 0，可站上矮石頭） */
  updateVertical(dt, game) {
    const ground = game.collision.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.onGround && this.pos.y - ground > 0.35) this.onGround = false; // 走下高處
    if (!this.onGround) {
      // 衝刺中維持高度（空中衝刺會水平飛一小段）
      if (this.state !== 'dash') {
        this.vy -= PLAYER.jump.gravity * dt;
        this.pos.y += this.vy * dt;
      }
      if (this.pos.y <= ground) {
        this.pos.y = ground;
        if (this.vy < -4) game.effects.dust(_a.copy(this.pos), 5);
        this.vy = 0;
        this.onGround = true;
      }
    } else {
      // 走上（下）台階或坡：每秒最多 6 公尺地平順移動，不會一格一格跳
      const step = 6 * dt;
      this.pos.y = Math.abs(ground - this.pos.y) <= step ? ground : this.pos.y + Math.sign(ground - this.pos.y) * step;
      this.vy = 0;
    }
  }

  startAttack(index, game, move) {
    this.comboIndex = index;
    this.queuedAttack = false;
    this.hitSet = new Set();
    // 瞄準輔助：第一人稱只找視線前方小角度內的敵人（看不到的側面敵人不會自動轉過去）；
    // 第三人稱以輸入方向（沒有輸入就用鏡頭方向）為準，範圍較大
    const fp = game.camera.mode === 'first';
    const baseDir = !fp && move && move.lengthSq() > 0.01 ? Math.atan2(move.x, move.z) : game.camera.facing();
    const target = game.combat.findTarget(this.pos, baseDir, PLAYER.autoAimRange, fp ? 50 : 140);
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

  updatePose(dt, game) {
    animatePlayer(this, dt);
    if (this.model.vrm) syncVrmPose(this.model, dt);
    if (!game) return;
    const fp = game.camera.mode === 'first';
    this.model.root.visible = !fp;
    this.trail.mesh.visible = !fp;
    this.view.update(dt, this, game.camera, game.time);
  }
}
