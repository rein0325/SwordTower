import * as THREE from 'three';
import { PLAYER } from '../../../data/config.js';

const _v = new THREE.Vector3();

/**
 * 戰鬥判定：玩家攻擊命中、傷害計算、敵人攻擊玩家（格檔／完美格檔／閃避／破防）。
 * 只負責「判定與結果」，動作本身在 Player / Enemy / Boss。
 */
export class CombatSystem {
  constructor(game) {
    this.game = game;
  }

  /** 找出範圍內最近的敵人；dirAngle 不為 null 時只找該方向扇形內 */
  findTarget(pos, dirAngle, range, coneDeg = 360) {
    let best = null;
    let bestD = Infinity;
    const cosHalf = Math.cos((coneDeg * Math.PI) / 360);
    for (const e of this.game.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - pos.x;
      const dz = e.pos.z - pos.z;
      const d = Math.hypot(dx, dz) - e.radius;
      if (d > range || d >= bestD) continue;
      if (dirAngle !== null && coneDeg < 360) {
        const dot = (dx * Math.sin(dirAngle) + dz * Math.cos(dirAngle)) / (Math.hypot(dx, dz) || 1);
        if (dot < cosHalf) continue;
      }
      best = e;
      bestD = d;
    }
    return best;
  }

  /**
   * 玩家的扇形攻擊。arcDeg 為 0 表示 360 度。
   * hitSet 用來避免同一招重複命中同一個敵人。
   * source：'sword' 普通攻擊或主動技能 id（熟練度加成與累積用）
   */
  playerAttack(origin, forward, range, arcDeg, motion, hitSet, knockback, source = 'sword') {
    const cosHalf = arcDeg ? Math.cos((arcDeg * Math.PI) / 360) : -2;
    let hitAny = false;
    for (const e of this.game.enemies) {
      if (!e.alive || hitSet.has(e)) continue;
      const dx = e.pos.x - origin.x;
      const dz = e.pos.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist - e.radius > range) continue;
      if (dist > e.radius + 0.3 && (dx * forward.x + dz * forward.z) / dist < cosHalf) continue;
      hitSet.add(e);
      hitAny = true;
      this.damageEnemy(e, motion * this.game.proficiency.damageMult(source), _v.set(dx, 0, dz).normalize().clone(), knockback);
      this.game.events.emit('enemyHit', { enemy: e, source });
    }
    return hitAny;
  }

  /** 傷害 = 攻擊力 × 招式倍率（含熟練度加成）× 浮動 ×（僵直加成）×（暴擊） */
  damageEnemy(e, motion, dir, knockback) {
    const g = this.game;
    const s = g.char.stats;
    let dmg = s.atk * motion * (0.9 + Math.random() * 0.2);
    const weak = e.isStaggered();
    if (weak) dmg *= PLAYER.staggerBonus;
    const crit = Math.random() < s.crit;
    if (crit) dmg *= 1 + s.critDmg;
    dmg = Math.max(1, Math.round(dmg));

    const hitPoint = new THREE.Vector3(e.pos.x, e.pos.y + e.hitHeight, e.pos.z).addScaledVector(dir, -e.radius * 0.8);
    g.effects.damageNumber(new THREE.Vector3(e.pos.x, e.pos.y + e.hitHeight + (e.isBoss ? 2 : 0.9), e.pos.z), String(dmg), crit ? 'crit' : weak ? 'weak' : 'normal');
    g.effects.sparks(hitPoint, crit ? '#ffe066' : '#bfe6ff', crit ? 16 : 9, crit ? 6 : 4);
    g.effects.impact(hitPoint, crit);
    if (!e.isBoss && knockback > 0) g.effects.dust(e.pos, crit ? 6 : 3);
    g.hitstop = Math.max(g.hitstop, crit ? 0.09 : 0.055);
    g.camera.shake(crit ? 0.3 : 0.18);
    g.audio.hit(crit);
    e.takeDamage(dmg, dir, e.isBoss ? 0 : knockback, g);
  }

  /** 防禦減傷：原始傷害 × K / (K + 防禦) */
  reduceDamage(raw) {
    const def = this.game.char.stats.def;
    return Math.max(1, Math.round(raw * (PLAYER.defenseK / (PLAYER.defenseK + def))));
  }

  /**
   * 敵人攻擊玩家。依序判斷：安全區 → 閃避無敵 → 格檔（完美／普通／破防）→ 受傷
   * @returns {'none'|'dodged'|'parried'|'blocked'|'guardbreak'|'hit'}
   */
  enemyAttackPlayer(attacker, { damage, guardable = true, knock = 6, from = null }) {
    const g = this.game;
    const p = g.player;
    if (p.dead || g.safeZone.isSafe(p.pos)) return 'none';

    const src = from || attacker.pos;
    const dir = new THREE.Vector3(p.pos.x - src.x, 0, p.pos.z - src.z);
    if (dir.lengthSq() < 1e-6) dir.copy(p.forward).negate();
    dir.normalize();
    const textPos = new THREE.Vector3(p.pos.x, p.pos.y + 2.1, p.pos.z);
    damage = this.reduceDamage(damage);

    if (p.isInvulnerable()) {
      if (p.state === 'dash') g.effects.damageNumber(textPos, '閃避', 'miss');
      return 'dodged';
    }

    const facingDot = -(dir.x * p.forward.x + dir.z * p.forward.z);
    const canFace = facingDot >= Math.cos((PLAYER.block.facingDeg * Math.PI) / 360);
    if (p.state === 'block' && canFace) {
      const since = g.time - p.blockStartTime;
      const sparkPos = new THREE.Vector3(p.pos.x, p.pos.y + 1.3, p.pos.z).addScaledVector(p.forward, 0.6);
      if (since <= PLAYER.block.perfectWindow) return this.perfectParry(attacker, sparkPos);
      if (guardable && p.stamina >= PLAYER.block.staminaCost * 0.5) return this.normalBlock(damage, dir, knock, sparkPos, textPos);
      return this.guardBreak(damage, guardable, dir, textPos);
    }

    p.takeHit(damage, dir, g, knock);
    g.effects.damageNumber(textPos, String(damage), 'player');
    g.effects.hurt(0.8);
    g.camera.shake(0.35);
    g.audio.hurt();
    return 'hit';
  }

  perfectParry(attacker, sparkPos) {
    const g = this.game;
    const p = g.player;
    g.stats.parries++;
    p.stamina = Math.min(g.char.stats.stamina, p.stamina + PLAYER.block.parryStaminaGain);
    attacker.stagger();
    g.effects.flash(0.7);
    g.effects.banner('完美格檔！', 'parry', 0.9);
    g.effects.sparks(sparkPos, '#ffe28a', 26, 7);
    g.effects.ring(p.pos, '#ffe28a', 2.5, 0.3);
    g.slowmo = 0.35;
    g.hitstop = 0.08;
    g.camera.shake(0.35);
    g.audio.parry();
    return 'parried';
  }

  normalBlock(damage, dir, knock, sparkPos, textPos) {
    const g = this.game;
    const p = g.player;
    const dmg = Math.max(1, Math.round(damage * PLAYER.block.damageTaken));
    p.hp = Math.max(0, p.hp - dmg);
    p.useStamina(PLAYER.block.staminaCost);
    p.vel.copy(dir).multiplyScalar(knock * 0.5);
    g.effects.sparks(sparkPos, '#d7ecff', 10, 4);
    g.effects.damageNumber(textPos, String(dmg), 'player');
    g.camera.shake(0.15);
    g.audio.block();
    if (p.hp <= 0) p.takeHit(0, dir, g);
    return 'blocked';
  }

  guardBreak(damage, guardable, dir, textPos) {
    const g = this.game;
    const p = g.player;
    const dmg = Math.round(damage * (guardable ? 0.5 : 0.8));
    p.hp = Math.max(0, p.hp - dmg);
    p.guardBreak(dir);
    g.effects.banner(guardable ? '破防！' : '重擊無法普通格檔！', 'warn', 1.1);
    g.effects.damageNumber(textPos, String(dmg), 'player');
    g.effects.hurt(0.6);
    g.camera.shake(0.4);
    g.audio.guardBreak();
    if (p.hp <= 0) p.takeHit(0, dir, g);
    return 'guardbreak';
  }
}
