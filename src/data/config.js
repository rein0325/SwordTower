// 所有可調整的遊戲數值集中在這裡，調手感只需要改數字。
// 時間單位皆為秒，距離單位為公尺。
// 角色的生命、攻擊等數值由 progression.js 計算（等級 + 屬性點 + 裝備）。

export const PLAYER = {
  staminaRegen: 34, // 每秒回復
  staminaRegenDelay: 0.6, // 消耗耐力後多久開始回復
  walkSpeed: 5.2,
  runSpeed: 8.2,
  radius: 0.45,
  turnSpeed: 14,
  hurtTime: 0.35,
  invulnAfterHit: 0.4,

  potion: { heal: 45, useTime: 0.9 },

  dodge: { duration: 0.42, iframeStart: 0.0, iframeEnd: 0.32, speed: 13, cost: 22 },

  block: {
    perfectWindow: 0.2, // 按下格檔後這段時間內被打中 = 完美格檔
    damageTaken: 0.15, // 普通格檔承受的傷害比例
    staminaCost: 20, // 普通格檔每次消耗耐力
    moveMult: 0.35,
    guardBreakTime: 0.9,
    parryStaminaGain: 15,
    facingDeg: 140, // 前方多少角度內可以擋
  },

  // 三段連擊；motion = 攻擊力倍率
  combo: [
    { duration: 0.46, hitStart: 0.12, hitEnd: 0.24, cancelAt: 0.27, motion: 1.4, range: 2.7, arc: 150, lunge: 3.2, swing: 'rightToLeft', knockback: 2 },
    { duration: 0.46, hitStart: 0.12, hitEnd: 0.24, cancelAt: 0.27, motion: 1.6, range: 2.7, arc: 150, lunge: 3.2, swing: 'leftToRight', knockback: 2 },
    { duration: 0.68, hitStart: 0.22, hitEnd: 0.33, cancelAt: 0.48, motion: 3.0, range: 3.0, arc: 100, lunge: 4.5, swing: 'overhead', knockback: 6 },
  ],

  skill: {
    name: '旋風斬',
    cooldown: 6,
    duration: 0.72,
    hitTimes: [0.2, 0.42],
    motion: 2.2,
    radius: 3.5,
    staminaCost: 25,
    knockback: 5,
  },

  staggerBonus: 1.5, // 敵人僵直中受到的傷害倍率
  defenseK: 60, // 減傷 = def / (def + defenseK)
  autoAimRange: 5,
  interactRange: 2.8,
};

// 旋風斬熟練度 Lv 5 起的三段斬擊時間點
export const WHIRLWIND_EXTRA_HIT = 0.6;

export const ENEMY_TYPES = {
  boar: {
    id: 'boar',
    name: '森林野豬',
    model: 'boar',
    level: 1,
    exp: 12,
    maxHp: 60,
    radius: 0.85,
    scale: 1.25, // 第一人稱下要有壓迫感，體型放大
    color: '#8a5a3c', // 毛色
    speed: 3.2,
    aggroRange: 12,
    attackRange: 3.1,
    attack: { windup: 0.8, flashLead: 0.45, active: 0.35, recover: 0.9, damage: 10, lungeSpeed: 10, hitRadius: 1.25 },
    attackCooldown: [0.6, 1.6],
    staggerTime: 1.8,
    flinchTime: 0.3,
    respawnTime: 10,
    drops: { itemChance: 0.15, materials: [{ id: 'tallow', chance: 0.7 }] },
  },
  rockboar: {
    id: 'rockboar',
    name: '岩甲野豬',
    model: 'boar',
    level: 3,
    exp: 30,
    maxHp: 160,
    radius: 1.15,
    scale: 1.6,
    color: '#6b5546',
    armor: true, // 背上長著岩甲
    speed: 2.6,
    aggroRange: 11,
    attackRange: 3.8,
    attack: { windup: 1.0, flashLead: 0.45, active: 0.4, recover: 1.1, damage: 18, lungeSpeed: 11, hitRadius: 1.6 },
    attackCooldown: [0.8, 1.8],
    staggerTime: 2.0,
    flinchTime: 0.2,
    respawnTime: 14,
    drops: { itemChance: 0.35, materials: [{ id: 'tallow', chance: 0.4 }, { id: 'shard', chance: 0.6 }] },
  },
};

export const BOSS = {
  id: 'boss',
  name: '苔岩守衛 · 巴爾薩',
  level: 5,
  exp: 300,
  maxHp: 1500,
  radius: 1.5,
  speed: 3.4,
  aggroRange: 19,
  turnSpeed: 3.2,
  idleTime: [0.5, 1.2],
  staggerTime: 2.4,
  poise: { max: 260, decay: 18, delay: 2.5 }, // 硬直條：累積傷害到 max 就倒地；停手 delay 秒後每秒退 decay
  flashLead: 0.42, // 眼睛紅光閃爍到攻擊命中的時間
  respawnTime: 120,
  attacks: {
    swipe: { windup: 0.9, active: 0.16, recover: 0.8, damage: 26, range: 4.4, arc: 160, guardable: true },
    slam: { windup: 1.25, active: 0.12, recover: 1.2, damage: 48, radius: 2.6, offset: 2.4, guardable: false },
    charge: { windup: 0.95, dash: 1.1, recover: 1.1, damage: 34, speed: 16, hitRadius: 1.9, guardable: true },
  },
  phase2: { hpRatio: 0.5, windupMult: 0.8, speedMult: 1.3 },
  firstKillDrop: 'moss_blade',
};

export const WORLD = {
  playerSpawn: [0, 0, 21],
  camp: [0, 0, 26],
  bossSpawn: [0, 0, -30],
  enemies: [
    ['boar', [-7, 0, 6]],
    ['boar', [6, 0, 3]],
    ['boar', [-3, 0, -6]],
    ['boar', [-13, 0, -1]],
    ['boar', [11, 0, -9]],
    ['rockboar', [23, 0, -5]],
    ['rockboar', [27, 0, 4]],
    ['rockboar', [-25, 0, -13]],
  ],
  // 採集點：[種類（data/lifeskills.js › GATHER_TYPES）, 位置]
  gatherNodes: [
    ['herb', [-10, 0, 14]],
    ['herb', [9, 0, 13]],
    ['herb', [-16, 0, 5]],
    ['herb', [15, 0, -1]],
    ['herb', [-7, 0, -14]],
    ['herb', [18, 0, 12]],
    ['ore', [30, 0, -2]],
    ['ore', [21, 0, -13]],
    ['ore', [-29, 0, -6]],
    ['ore', [-13, 0, 31]], // 營地旁，給新手的安全礦脈
    ['pond', [-21, 0, 21]],
  ],
  // 營地製作設施：[種類（data/recipes.js › STATIONS）, 位置]
  stations: [
    ['forge', [-3.6, 0, 31.6]],
    ['kitchen', [1.7, 0, 28.7]],
    ['alchemy', [3.6, 0, 31.7]],
  ],
  safeRadius: 10.5, // 營地安全區半徑：怪物進不來、會放棄追擊
  enemyLeash: 22, // 一般怪物離開出生點超過這個距離就回去
  bossLeash: 34, // BOSS 離開出生點超過這個距離就回去並回滿血
  center: [0, -6],
  boundsRadius: 54,
};
