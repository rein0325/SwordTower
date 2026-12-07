import * as THREE from 'three';
import { ENEMY_TYPES, WORLD } from '../../data/config.js';
import { toon, mesh } from '../world/materials.js';
import { angleLerp } from '../utils/math.js';

const WARN_COLOR = new THREE.Color('#ffb347');

export class Slime {
  constructor(scene, typeId, spawn, game) {
    const cfg = ENEMY_TYPES[typeId];
    this.cfg = cfg;
    this.typeId = typeId;
    this.name = cfg.name;
    this.level = cfg.level;
    this.isBoss = false;
    this.radius = cfg.radius;
    this.hitHeight = 0.6 * cfg.scale;
    this.baseColor = new THREE.Color(cfg.color);
    this.spawn = new THREE.Vector3(...spawn);
    this.pos = this.spawn.clone();
    this.vel = new THREE.Vector3();
    this.lungeDir = new THREE.Vector3();

    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.mat = toon(this.baseColor.clone(), { transparent: true, opacity: 0.92, emissive: '#000000' });
    const blob = mesh(new THREE.SphereGeometry(0.7, 20, 14), this.mat);
    blob.scale.set(1, 0.8, 1);
    blob.position.y = 0.56;
    this.body.add(blob);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#1d2b24' });
    const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), eyeMat);
      eye.position.set(sx * 0.22, 0.72, 0.56);
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), shine);
      s.position.set(0.025, 0.03, 0.06);
      eye.add(s);
      this.body.add(eye);
    }
    if (cfg.shell) {
      // 岩殼：背上的石塊
      const shellMat = toon('#8a7a62');
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const rock = mesh(new THREE.DodecahedronGeometry(0.22 + (i % 2) * 0.08, 0), shellMat);
        rock.position.set(Math.sin(a) * 0.38, 0.95 + (i % 2) * 0.08, Math.cos(a) * 0.38 - 0.1);
        rock.rotation.set(a, a * 2, 0);
        this.body.add(rock);
      }
      const top = mesh(new THREE.DodecahedronGeometry(0.3, 0), shellMat);
      top.position.set(0, 1.08, -0.15);
      this.body.add(top);
    }
    this.root.scale.setScalar(cfg.scale);
    scene.add(this.root);

    this.bar = document.createElement('div');
    this.bar.className = 'enemy-bar';
    this.bar.innerHTML = `<div class="enemy-label">Lv${cfg.level} ${cfg.name}</div><div class="enemy-track"><div class="fill"></div></div>`;
    this.barFill = this.bar.querySelector('.fill');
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
    this.hasHit = false;
    this.flashed = false;
    this.lastHurt = -99;
    this.root.visible = true;
    this.root.scale.setScalar(this.cfg.scale);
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

    let squash = 1 + Math.sin(game.time * 6 + this.spawn.x) * 0.04;
    let hop = 0;
    let warn = 0;

    switch (this.state) {
      case 'dead':
        this.root.scale.setScalar(this.cfg.scale * Math.max(0.001, 1 - this.stateTime * 4));
        if (this.stateTime > 0.3) this.root.visible = false;
        if (this.stateTime >= this.cfg.respawnTime) {
          this.reset();
          game.effects.sparks(new THREE.Vector3(this.pos.x, 0.5, this.pos.z), '#9effc0', 14, 3);
        }
        return this.updateVisual(squash, hop, warn);
      case 'idle':
        if (!p.dead && dist < this.cfg.aggroRange && !game.safeZone.isSafe(p.pos)) this.setState('chase');
        else if (this.pos.distanceTo(this.spawn) > 3) this.setState('return');
        break;
      case 'return': {
        // 脫離追擊：走回出生點並回滿血
        const hx = this.spawn.x - this.pos.x;
        const hz = this.spawn.z - this.pos.z;
        const hd = Math.hypot(hx, hz);
        this.facing = angleLerp(this.facing, Math.atan2(hx, hz), 8 * dt);
        hop = Math.sin(((game.time * 4) % 1) * Math.PI) * 0.25;
        this.pos.x += Math.sin(this.facing) * this.cfg.speed * 1.3 * dt;
        this.pos.z += Math.cos(this.facing) * this.cfg.speed * 1.3 * dt;
        if (hd < 0.8) {
          this.hp = this.cfg.maxHp;
          this.setState('idle');
        }
        break;
      }
      case 'chase': {
        const leashed = this.pos.distanceTo(this.spawn) > WORLD.slimeLeash;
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
        const ph = (game.time * 4 + this.spawn.z) % 1;
        hop = Math.sin(ph * Math.PI) * 0.25;
        if (dist > 1.6) {
          this.pos.x += Math.sin(this.facing) * this.cfg.speed * dt;
          this.pos.z += Math.cos(this.facing) * this.cfg.speed * dt;
        }
        break;
      }
      case 'windup': {
        const t = this.stateTime;
        if (t < a.windup - 0.25) this.facing = angleLerp(this.facing, toward, 10 * dt);
        squash = 1 - Math.min(1, t / a.windup) * 0.35;
        const lead = a.windup + 0.08 - t; // 預估命中前的時間
        if (lead <= a.flashLead) {
          warn = 1;
          if (!this.flashed) {
            this.flashed = true;
            game.effects.sparks(new THREE.Vector3(this.pos.x, 1.3, this.pos.z), '#ffd166', 6, 1.5);
          }
        } else warn = Math.min(1, t / a.windup) * 0.4;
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
        hop = Math.sin(Math.min(1, this.stateTime / a.active) * Math.PI) * 0.6;
        squash = 1.15;
        if (!this.hasHit && dist <= a.hitRadius + p.radius) {
          this.hasHit = true;
          game.combat.enemyAttackPlayer(this, { damage: a.damage, guardable: true, knock: 5 });
        }
        if (this.stateTime >= a.active && this.state === 'lunge') this.setState('recover');
        break;
      }
      case 'recover':
        if (this.stateTime >= a.recover) {
          this.attackCd = this.cfg.attackCooldown[0] + Math.random() * (this.cfg.attackCooldown[1] - this.cfg.attackCooldown[0]);
          this.setState('chase');
        }
        break;
      case 'flinch':
        squash = 0.85;
        if (this.stateTime >= this.cfg.flinchTime) this.setState('chase');
        break;
      case 'stagger':
        squash = 0.8 + Math.sin(this.stateTime * 20) * 0.05;
        if (this.stateTime >= this.cfg.staggerTime) this.setState('chase');
        break;
    }
    this.updateVisual(squash, hop, warn);
  }

  updateVisual(squash, hop, warn) {
    this.body.scale.set(1 + (1 - squash) * 0.6, squash, 1 + (1 - squash) * 0.6);
    this.body.position.y = hop;
    if (this.state === 'stagger') this.body.rotation.z = Math.sin(this.stateTime * 12) * 0.25;
    else this.body.rotation.z *= 0.8;
    this.mat.color.copy(this.baseColor).lerp(WARN_COLOR, warn);
    if (this.hitFlash > 0) this.mat.emissive.setRGB(0.9, 0.9, 0.9);
    else if (warn >= 1) this.mat.emissive.setRGB(0.55, 0.3, 0);
    else if (this.state === 'stagger') this.mat.emissive.setRGB(0.15, 0.15, 0.4);
    else this.mat.emissive.setRGB(0, 0, 0);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.facing;
  }

  updateUI(game) {
    const near = Math.hypot(game.player.pos.x - this.pos.x, game.player.pos.z - this.pos.z) < 10;
    const show = this.alive && (near || game.time - this.lastHurt < 5) && game.state !== 'title';
    if (!show) {
      this.bar.style.display = 'none';
      return;
    }
    const sp = game.effects.project(this.pos.x, 1.75 * this.cfg.scale, this.pos.z);
    if (!sp) {
      this.bar.style.display = 'none';
      return;
    }
    this.bar.style.display = 'block';
    this.bar.style.transform = `translate(${sp.x}px, ${sp.y}px) translate(-50%, -100%)`;
    this.barFill.style.width = `${(this.hp / this.cfg.maxHp) * 100}%`;
  }

  takeDamage(dmg, dir, knockback, game) {
    this.hp -= dmg;
    this.hitFlash = 0.1;
    this.lastHurt = game.time;
    this.vel.addScaledVector(dir, knockback * 1.5);
    if (this.hp <= 0) {
      this.hp = 0;
      this.setState('dead');
      game.effects.sparks(new THREE.Vector3(this.pos.x, 0.6, this.pos.z), '#7ff0a6', 30, 5);
      game.events.emit('enemyKilled', this);
    } else if (this.state !== 'stagger') {
      this.setState('flinch');
    }
  }

  stagger() {
    this.setState('stagger');
  }

  dispose(scene) {
    scene.remove(this.root);
    this.bar.remove();
  }
}
