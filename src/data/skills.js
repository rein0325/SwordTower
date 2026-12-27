// 主動技能（R／T／F／G）。調數值只改這裡；施放流程在 systems/combat/SkillSystem.js，
// 動作姿勢在 entities/player/PlayerAnimator.js（第三人稱）與 ViewModel.js（第一人稱）。
//
// level：幾級學會；kind：動作種類；hits：第幾秒造成傷害；motion：攻擊力倍率
// moveMult：施放中的移動速度倍率；armor：施放中被打不會中斷（仍會受傷）
// perLevel：熟練度每級加成 { dmg 傷害, cd 冷卻秒數 }；extraHit：熟練度到 lv 時多一段

export const SKILLS = {
  whirlwind: {
    key: 'KeyR', name: '旋風斬', kind: 'spin', level: 1,
    desc: '原地旋轉橫掃四周的敵人，施放中可以慢慢移動。被包圍時使用。',
    cooldown: 6, stamina: 25, duration: 0.72, hits: [0.2, 0.42], motion: 2.2, radius: 3.5, knockback: 5, moveMult: 0.5,
    perLevel: { dmg: 0.05, cd: 0.3 }, extraHit: { lv: 5, time: 0.6 },
  },
  thrust: {
    key: 'KeyT', name: '疾風突', kind: 'thrust', level: 3,
    desc: '向前疾衝並刺穿路徑上的所有敵人。用來拉近距離或穿過攻擊。',
    cooldown: 7, stamina: 20, duration: 0.55, hits: [], motion: 3.2, radius: 2.4, arc: 160, knockback: 4, moveMult: 0,
    lunge: { from: 0.12, to: 0.4, speed: 21 }, iframe: [0.1, 0.36],
    perLevel: { dmg: 0.05, cd: 0.3 },
  },
  crescent: {
    key: 'KeyF', name: '弧月斬', kind: 'wave', level: 5,
    desc: '揮出一道往前飛的弧形劍氣，貫穿沿路的敵人。遠距離也打得到。',
    cooldown: 9, stamina: 28, duration: 0.6, hits: [0.24], motion: 2.6, radius: 1.5, knockback: 3, moveMult: 0.2,
    wave: { speed: 19, range: 16 },
    perLevel: { dmg: 0.05, cd: 0.35 },
  },
  quake: {
    key: 'KeyG', name: '崩岩擊', kind: 'slam', level: 8,
    desc: '高舉後全力砸向地面，震倒周圍的敵人。蓄力時被打不會中斷。',
    cooldown: 16, stamina: 38, duration: 1.0, hits: [0.5], motion: 4.6, radius: 5.2, knockback: 8, moveMult: 0, armor: true, stagger: true,
    perLevel: { dmg: 0.05, cd: 0.6 },
  },
};
export const SKILL_ORDER = ['whirlwind', 'thrust', 'crescent', 'quake'];
