import * as THREE from 'three';
import { SKILLS, SKILL_ORDER } from '../../../data/skills.js';

const KEY_NAME = { KeyR: 'R', KeyT: 'T', KeyF: 'F', KeyG: 'G' };
const _p = new THREE.Vector3();

/**
 * 主動技能：按鍵、冷卻、施放中的位移與命中、飛行劍氣。數值在 data/skills.js。
 * Player 在可以出招的時機呼叫 tryCast()，施放中（state 'skill'）每幀呼叫 updateCast()。
 */
export class SkillSystem {
  constructor(game) {
    this.game = game;
    this.cd = {};
    this.waves = [];
    this.waveGeo = crescentGeometry();
    game.events.on('levelUp', ({ level, gained }) => {
      for (const id of SKILL_ORDER) {
        const s = SKILLS[id];
        if (s.level > level - gained && s.level <= level) game.effects.toast(`學會技能【${s.name}】！按 ${KEY_NAME[s.key]} 施放`, '#7fe0ff');
      }
    });
  }

  reset() {
    this.cd = {};
    for (const w of this.waves) this.removeWave(w);
    this.waves = [];
  }

  unlocked(id) {
    return this.game.char.level >= SKILLS[id].level;
  }

  /** 依熟練度算出目前的冷卻與命中時間點 */
  tuned(id) {
    const s = SKILLS[id];
    const lv = this.game.proficiency.level(id);
    return {
      cooldown: Math.max(s.cooldown * 0.4, s.cooldown - s.perLevel.cd * (lv - 1)),
      hits: s.extraHit && lv >= s.extraHit.lv ? [...s.hits, s.extraHit.time] : s.hits,
    };
  }

  /** 檢查 R/T/F/G；成功施放回傳 true。沒學會、冷卻中、耐力不足會吃掉按鍵 */
  tryCast(move) {
    const g = this.game;
    const p = g.player;
    for (const id of SKILL_ORDER) {
      const s = SKILLS[id];
      if (!g.input.consume(s.key)) continue;
      if (!this.unlocked(id)) {
        this.hint(`【${s.name}】要 Lv ${s.level} 才能學會`);
        continue;
      }
      if (this.cd[id] > 0) continue;
      if (p.stamina < s.stamina) {
        this.hint('耐力不足');
        continue;
      }
      this.cast(id, move);
      return true;
    }
    return false;
  }

  hint(text) {
    const now = performance.now();
    if (now - (this.lastHint || 0) < 1200) return;
    this.lastHint = now;
    this.game.effects.toast(text, '#ffb27a');
  }

  cast(id, move) {
    const g = this.game;
    const p = g.player;
    const s = SKILLS[id];
    const t = this.tuned(id);
    p.useStamina(s.stamina);
    this.cd[id] = t.cooldown;
    p.skill = s;
    p.skillId = id;
    this.hits = t.hits;
    this.hitIdx = 0;
    this.hitSet = new Set();
    // 旋風斬以外的技能要對準目標
    if (s.kind !== 'spin') {
      const fp = g.camera.mode === 'first';
      const base = !fp && move.lengthSq() > 0.01 ? Math.atan2(move.x, move.z) : g.camera.facing();
      const target = g.combat.findTarget(p.pos, base, s.kind === 'slam' ? s.radius : 9, fp ? 30 : 90);
      p.facing = target && !fp ? Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z) : base;
    }
    p.setState('skill');
    p.trail.clear();
    g.audio.skill(s.kind);
    g.events.emit('skillCast', { id });
  }

  /** 施放中每幀呼叫（Player state 'skill'） */
  updateCast(dt, move, walkSpeed) {
    const g = this.game;
    const p = g.player;
    const s = p.skill;
    const t = p.stateTime;
    if (s.moveMult && move.lengthSq() > 0.01) p.pos.addScaledVector(move, walkSpeed * s.moveMult * dt);
    if (s.lunge && t >= s.lunge.from && t <= s.lunge.to) {
      p.pos.addScaledVector(p.forward, s.lunge.speed * dt);
      g.combat.playerAttack(p.pos, p.forward, s.radius, s.arc, s.motion, this.hitSet, s.knockback, p.skillId);
      if (Math.random() < 0.6) g.effects.dust(p.pos, 1);
    }
    while (this.hitIdx < this.hits.length && t >= this.hits[this.hitIdx]) {
      this.hitIdx++;
      this.strike(s, p.skillId);
    }
    if (t >= s.duration) p.setState('idle');
  }

  strike(s, id) {
    const g = this.game;
    const p = g.player;
    if (s.kind === 'wave') return this.spawnWave(s, id);
    const hit = new Set();
    g.combat.playerAttack(p.pos, p.forward, s.radius, 0, s.motion, hit, s.knockback, id);
    g.effects.ring(p.pos, s.kind === 'slam' ? '#ffd08a' : '#9fd4ff', s.radius, s.kind === 'slam' ? 0.5 : 0.3);
    if (s.kind === 'slam') {
      g.effects.ring(p.pos, '#fff1c8', s.radius * 0.6, 0.35);
      g.effects.dust(p.pos, 14);
      g.effects.sparks(_p.copy(p.pos).addScaledVector(p.forward, 1).setY(p.pos.y + 0.3), '#e8c48a', 26, 7);
      g.camera.shake(0.7);
      g.audio.slam();
    }
    if (s.stagger) for (const e of hit) if (e.alive && !e.isBoss) e.stagger();
  }

  // ---------- 飛行劍氣 ----------
  spawnWave(s, id) {
    const p = this.game.player;
    const mat = new THREE.MeshBasicMaterial({ color: '#8fdcff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(this.waveGeo, mat);
    mesh.scale.setScalar(s.radius);
    mesh.rotation.y = p.facing;
    const dir = p.forward;
    mesh.position.copy(p.pos).addScaledVector(dir, 1.2);
    mesh.position.y += 1;
    this.game.scene.add(mesh);
    this.waves.push({ mesh, dir, s, id, left: s.wave.range, hit: new Set() });
  }

  removeWave(w) {
    this.game.scene.remove(w.mesh);
    w.mesh.material.dispose();
  }

  update(dt) {
    const g = this.game;
    for (const id in this.cd) this.cd[id] = Math.max(0, this.cd[id] - dt);
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      const step = w.s.wave.speed * dt;
      const pos = w.mesh.position;
      pos.addScaledVector(w.dir, step);
      w.left -= step;
      pos.y = g.collision.groundAt(pos.x, pos.z, pos.y) + 1;
      w.mesh.material.opacity = Math.min(0.9, w.left / 4);
      g.combat.playerAttack(pos, w.dir, w.s.radius, 0, w.s.motion, w.hit, w.s.knockback, w.id);
      if (w.left <= 0 || g.collision.blocksView(pos.x, pos.y, pos.z)) {
        g.effects.sparks(pos, '#8fdcff', 8, 3);
        this.removeWave(w);
        this.waves.splice(i, 1);
      }
    }
  }

  /** 技能列（HUD、選單） */
  snapshot() {
    const p = this.game.player;
    return SKILL_ORDER.map((id) => {
      const s = SKILLS[id];
      const max = this.tuned(id).cooldown;
      const cd = this.cd[id] || 0;
      const unlocked = this.unlocked(id);
      return { id, key: KEY_NAME[s.key], name: s.name, desc: s.desc, level: s.level, stamina: s.stamina, unlocked, cd, cdMax: max, ready: unlocked && cd <= 0 && p.stamina >= s.stamina };
    });
  }
}

/** 躺平的新月（朝 +Z），兩端尖、中間厚，半徑 1 */
function crescentGeometry() {
  const N = 24;
  const pos = [];
  const idx = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N - 0.5) * Math.PI * 0.95;
    const w = Math.cos((i / N - 0.5) * Math.PI) * 0.38;
    pos.push(Math.sin(a), 0, Math.cos(a), Math.sin(a) * (1 - w), 0, Math.cos(a) * (1 - w) - w * 0.15);
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
