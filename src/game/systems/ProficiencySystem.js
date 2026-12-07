import { PLAYER, WHIRLWIND_EXTRA_HIT } from '../../data/config.js';
import { PROFICIENCY, PROFICIENCY_ORDER, PROF_LEVEL, COMBAT_XP } from '../../data/lifeskills.js';

/**
 * 熟練度：戰鬥技能（單手劍、旋風斬）與生活技能（採集、挖礦、釣魚、鍛造、烹飪、製藥）。
 * - 戰鬥熟練度：監聽 'enemyHit' 事件自動累積
 * - 生活熟練度：GatheringSystem / CraftingSystem 呼叫 gain()
 * - 各技能的等級加成都集中在這個檔案（下方「加成」區塊），其他系統只讀結果
 * 資料存在 game.char.skills（model/Character.js）。
 */
export class ProficiencySystem {
  constructor(game) {
    this.game = game;
    game.events.on('enemyHit', ({ source }) => {
      if (COMBAT_XP[source]) this.gain(source, COMBAT_XP[source]);
    });
  }

  level(id) {
    return this.game.char.skillLevel(id);
  }

  /** 增加熟練度；升級時顯示提示、發出 skillLevelUp 並存檔 */
  gain(id, xp) {
    const g = this.game;
    const gained = g.char.addSkillXp(id, xp);
    if (!gained) return 0;
    const lv = this.level(id);
    g.effects.toast(`${PROFICIENCY[id].name} 熟練度提升！ Lv ${lv}`, '#ffd27a');
    g.effects.ring(g.player.pos, '#ffd27a', 2, 0.4);
    g.audio.heal();
    g.events.emit('skillLevelUp', { id, level: lv });
    g.events.emit('progress');
    return gained;
  }

  // ---------- 加成（要調整熟練度效果改這裡，並同步 data/lifeskills.js 的 perLevel 說明） ----------

  /** 戰鬥傷害倍率；source：'sword' 普通攻擊 / 'whirlwind' 旋風斬 */
  damageMult(source) {
    const lv = this.level(source);
    if (source === 'sword') return 1 + 0.03 * (lv - 1);
    if (source === 'whirlwind') return 1 + 0.05 * (lv - 1);
    return 1;
  }

  /** 旋風斬：冷卻時間與斬擊時間點 */
  whirlwind() {
    const lv = this.level('whirlwind');
    const sk = PLAYER.skill;
    return {
      cooldown: Math.max(2.5, sk.cooldown - 0.3 * (lv - 1)),
      hitTimes: lv >= 5 ? [...sk.hitTimes, WHIRLWIND_EXTRA_HIT] : sk.hitTimes,
    };
  }

  /** 採集／挖礦的時間倍率（越小越快） */
  gatherTimeMult(skill) {
    return 1 / (1 + 0.06 * (this.level(skill) - 1));
  }

  /** 採集／挖礦額外多拿一份的機率 */
  bonusYieldChance(skill) {
    return 0.06 * (this.level(skill) - 1);
  }

  /** 釣魚：等待上鉤時間倍率、收竿時間加成（秒） */
  fishing() {
    const lv = this.level('fishing');
    return { waitMult: 1 - 0.04 * (lv - 1), windowBonus: 0.06 * (lv - 1) };
  }

  /** 料理效果時間倍率 */
  foodDurationMult() {
    return 1 + 0.06 * (this.level('cooking') - 1);
  }

  /** 製藥多做一份的機率 */
  alchemyBonusChance() {
    return 0.06 * (this.level('alchemy') - 1);
  }

  /** 給介面的熟練度清單 */
  list() {
    const c = this.game.char;
    return PROFICIENCY_ORDER.map((id) => {
      const s = c.skills[id];
      const max = s.lv >= PROF_LEVEL.max;
      return { id, ...PROFICIENCY[id], lv: s.lv, xp: s.xp, xpNext: max ? 0 : PROF_LEVEL.xpToNext(s.lv), max, maxLv: PROF_LEVEL.max };
    });
  }
}
