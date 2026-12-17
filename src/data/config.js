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

  // Shift 衝刺：往移動方向（沒有輸入就往前）衝一段，前段無敵；衝完按住 Shift 會持續奔跑
  dash: { duration: 0.3, iframeStart: 0.0, iframeEnd: 0.24, speed: 19, cost: 20 },
  // 空白鍵跳躍：最高約 v² / 2g ≈ 1.2 公尺
  jump: { velocity: 7.2, gravity: 22, airControl: 0.85 },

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

  wolf: {
    id: 'wolf',
    wander: 10, // 遊蕩半徑（公尺）
    name: '野狼',
    model: 'wolf',
    level: 3,
    exp: 18,
    maxHp: 70,
    radius: 0.7,
    scale: 1.15,
    color: '#8a8178',
    speed: 4.6, // 跑得比野豬快，追得上走路的玩家
    aggroRange: 14,
    attackRange: 3.3,
    attack: { windup: 0.6, flashLead: 0.4, active: 0.3, recover: 0.7, damage: 12, lungeSpeed: 13, hitRadius: 1.1 },
    attackCooldown: [0.4, 1.3],
    staggerTime: 1.6,
    flinchTime: 0.25,
    respawnTime: 12,
    drops: { itemChance: 0.18, materials: [{ id: 'fang', chance: 0.55 }, { id: 'pelt', chance: 0.4 }] },
  },
  greywolf: {
    id: 'greywolf',
    wander: 10, // 遊蕩半徑（公尺）
    name: '灰鬃狼',
    model: 'wolf',
    level: 7,
    exp: 46,
    maxHp: 210,
    radius: 0.8,
    scale: 1.35,
    color: '#7a7f88',
    mane: '#3f434c',
    speed: 5.0,
    aggroRange: 16,
    attackRange: 3.6,
    attack: { windup: 0.55, flashLead: 0.4, active: 0.32, recover: 0.65, damage: 26, lungeSpeed: 14, hitRadius: 1.25 },
    attackCooldown: [0.4, 1.2],
    staggerTime: 1.6,
    flinchTime: 0.2,
    respawnTime: 14,
    drops: { itemChance: 0.3, materials: [{ id: 'fang', chance: 0.6 }, { id: 'pelt', chance: 0.6 }] },
  },
  kobold_miner: {
    id: 'kobold_miner',
    wander: 4, // 遊蕩半徑（公尺）
    name: '狗頭人礦工',
    model: 'kobold',
    kind: 'miner',
    level: 6,
    exp: 38,
    maxHp: 180,
    radius: 0.55,
    scale: 1.1,
    color: '#a8704a',
    speed: 3.0,
    aggroRange: 11,
    attackRange: 2.4,
    attack: { windup: 0.85, flashLead: 0.42, active: 0.25, recover: 0.8, damage: 22, lungeSpeed: 5, hitRadius: 1.4 },
    attackCooldown: [0.6, 1.6],
    staggerTime: 2.0,
    flinchTime: 0.3,
    respawnTime: 16,
    drops: { itemChance: 0.3, materials: [{ id: 'copper', chance: 0.6 }, { id: 'iron', chance: 0.35 }, { id: 'badge', chance: 0.2 }] },
  },
  kobold_scout: {
    id: 'kobold_scout',
    wander: 6, // 遊蕩半徑（公尺）
    name: '狗頭人斥候',
    model: 'kobold',
    kind: 'scout',
    level: 9,
    exp: 62,
    maxHp: 260,
    radius: 0.55,
    scale: 1.1,
    color: '#b58a55',
    speed: 4.4,
    aggroRange: 15,
    attackRange: 2.6,
    attack: { windup: 0.5, flashLead: 0.36, active: 0.22, recover: 0.55, damage: 30, lungeSpeed: 9, hitRadius: 1.2 },
    attackCooldown: [0.3, 1.0],
    staggerTime: 1.8,
    flinchTime: 0.25,
    respawnTime: 16,
    drops: { itemChance: 0.35, materials: [{ id: 'badge', chance: 0.4 }, { id: 'fang', chance: 0.2 }] },
  },
  kobold_warrior: {
    id: 'kobold_warrior',
    wander: 5, // 遊蕩半徑（公尺）
    name: '狗頭人戰士',
    model: 'kobold',
    kind: 'warrior',
    level: 11,
    exp: 95,
    maxHp: 480,
    radius: 0.65,
    scale: 1.3,
    color: '#a8683a',
    speed: 2.8,
    aggroRange: 13,
    attackRange: 2.9,
    attack: { windup: 1.0, flashLead: 0.45, active: 0.28, recover: 0.95, damage: 46, lungeSpeed: 6, hitRadius: 1.7 },
    attackCooldown: [0.7, 1.7],
    staggerTime: 2.2,
    flinchTime: 0.15,
    respawnTime: 20,
    drops: { itemChance: 0.45, materials: [{ id: 'badge', chance: 0.5 }, { id: 'iron', chance: 0.4 }, { id: 'crystal', chance: 0.15 }] },
  },
};

export const BOSS = {
  id: 'boss',
  name: '苔岩守衛 · 巴爾薩',
  short: '守衛',
  flag: 'bossDefeated', // 首殺記在 char.flags 的哪個欄位
  firstKillEvent: 'bossFirstKill',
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

// 第一層樓層頭目：塔頂王座之間（原創角色）
export const LORD = {
  id: 'lord',
  name: '鏽牙領主 · 葛倫多',
  short: '領主',
  flag: 'lordDefeated',
  firstKillEvent: 'lordFirstKill',
  enrageText: '領主扯下斗篷！攻擊變快了',
  level: 13,
  exp: 1200,
  maxHp: 7800,
  bars: 3, // 三條血：每條 maxHp / 3，打掉一條會怒吼
  radius: 1.4,
  hitHeight: 3.2,
  barHeight: 5.6,
  speed: 3.8,
  aggroRange: 20,
  turnSpeed: 3.4,
  idleTime: [0.4, 1.0],
  staggerTime: 2.2,
  poise: { max: 620, decay: 30, delay: 2.2 },
  flashLead: 0.42,
  respawnTime: 300,
  attacks: {
    swipe: { windup: 0.8, active: 0.16, recover: 0.7, damage: 58, range: 5.4, arc: 170, guardable: true }, // 鏽牙橫斬
    slam: { windup: 1.15, active: 0.12, recover: 1.1, damage: 92, radius: 3.0, offset: 3.4, guardable: false }, // 斷鏈重劈
    charge: { windup: 0.85, dash: 1.0, recover: 1.0, damage: 70, speed: 18, hitRadius: 1.9, guardable: true }, // 拖刃突進
    spin: { windup: 1.0, active: 0.55, recover: 1.0, damage: 76, radius: 5.2 }, // 迴旋斬
    leap: { windup: 1.6, air: 0.75, active: 0.12, recover: 1.3, damage: 105, radius: 3.6, height: 6, maxDist: 18 }, // 躍斬
  },
  phase2: { hpRatio: 1 / 3, windupMult: 0.82, speedMult: 1.25 }, // 最後一條血才暴怒
  drops: { materials: [{ id: 'badge', chance: 1 }, { id: 'crystal', chance: 1 }] },
  firstKillDrop: 'rustfang',
};

// 地圖版面（城鎮、道路、區域、傳送石）在 data/worldMap.js；怪物群與採集點的撒放規則在 game/world/placements.js
export const WORLD = {
  enemyLeash: 30, // 一般怪物離開出生點超過這個距離就回去
  bossLeash: 34, // BOSS 離開出生點超過這個距離就回去並回滿血
};

/** 直接打開選單某一頁的快捷鍵（Tab／C／I 打開空白選單） */
export const MENU_KEYS = [
  ['KeyM', 'map'],
  ['KeyB', 'bag'],
  ['KeyV', 'weapon'],
];

// 畫面外觀（world/pbrLook.js）
// pbr: true = 半寫實 PBR（環境反射＋石材灰泥凹凸）；false = 改回原本的平滑積木外觀。
// 不改這裡也能臨時切換：網址加 ?look=classic（原本）或 ?look=pbr。人物、怪物、武器一律維持原本材質。
export const LOOK = {
  pbr: true,
  envIntensity: 0.3, // 白天的環境反射強度；夜晚依天光自動變暗。調高會讓畫面變白、陰影變淡
};
