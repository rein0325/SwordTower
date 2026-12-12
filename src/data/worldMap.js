/**
 * 第一層「試煉之地」大地圖配置：純資料＋座標換算，不碰 Three.js。
 * 企畫說明與數值總表見 docs/第一層設計.md（改這裡要同步那份文件）。
 *
 * 座標：+x = 東、-z = 北，中心 (0, 0)，半徑 2000 公尺。
 * 主軸 u：西南 → 東北（起始之鎮 → 高塔）；側向 v：指向東南。
 */

const R2 = Math.SQRT1_2;
/** 主軸座標 (u, v) → 世界座標 [x, z] */
export const toWorld = (u, v = 0) => [(u + v) * R2, (v - u) * R2];
/** 世界座標 → 主軸座標 [u, v] */
export const toAxis = (x, z) => [(x - z) * R2, (x + z) * R2];

export const MAP_RADIUS = 2000;

// ---------- 城鎮 ----------
const [stx, stz] = toWorld(-1500);
export const START_TOWN = {
  id: 'start',
  name: '起始之鎮',
  x: stx,
  z: stz,
  radius: 250, // 城牆半徑
  moat: [253, 266], // 護城河內外半徑
  plaza: 34, // 中央市集廣場半徑
};
/** 起始之鎮四座城門：方向（世界座標單位向量） */
export const TOWN_GATES = [
  { id: 'N', dir: [0, -1] },
  { id: 'E', dir: [1, 0] },
  { id: 'S', dir: [0, 1] },
  { id: 'W', dir: [-1, 0] },
];
export const GATE_HALF = 7; // 城門與吊橋的半寬

const [mtx, mtz] = toWorld(470);
export const MINE_TOWN = { id: 'mine', name: '礦工小鎮', x: mtx, z: mtz, radius: 72 };
/** 礦工小鎮不規則的外形：角度 a（0 朝南、π/2 朝東）方向的木樁圍牆半徑 */
export const mineRadius = (a) => 62 * (1 + 0.17 * Math.sin(2 * a + 0.7) + 0.1 * Math.sin(3 * a + 2.1) + 0.05 * Math.sin(5 * a + 0.3));
/** 礦工小鎮的泥土小路（從鎮中心彎彎曲曲往外，主路是穿過小鎮的大路）：[角度, 長度比例, 彎曲] */
const MINE_LANES = [[0.25, 0.82, 9], [1.35, 0.85, -7], [1.95, 0.7, 6], [3.3, 0.8, -8], [4.15, 0.78, 7], [5.25, 0.86, -6]];

/** 第二層的底部（天空上方隱約看得到的灰色岩盤）高度；高塔一路接到這裡 */
export const SKY_CEILING = 650;
/** 日夜交替：一天 period 秒（1 小時），start = 開遊戲時的時刻（0 午夜、0.5 正午） */
export const DAY_NIGHT = { period: 3600, start: 0.36 };

const [twx, twz] = toWorld(1600);
/** 迷宮高塔：直徑和起始之鎮一樣（半徑 250），整張地圖都看得到 */
export const TOWER = { x: twx, z: twz, radius: 250, height: SKY_CEILING };
/** 塔下小鎮城門與高塔大門的方向（a = 0 朝南、π/2 朝東）：朝西南，面向來的道路 */
export const TOWER_GATE_ANGLE = -Math.PI / 4;
/** 塔下小鎮：背靠高塔西南面（中心離塔牆 back 公尺，半徑 radius；靠塔那一側直接用塔牆當城牆） */
const [ttx, ttz] = toWorld(1600 - TOWER.radius - 32);
export const TOWER_TOWN = { id: 'tower', name: '塔下小鎮', x: ttx, z: ttz, radius: 92, back: 32 };
/** 塔下小鎮的局部座標 → 世界座標：局部 +z 朝城門（背離高塔），+x 朝右；高塔牆在局部 z ≈ -back */
export function towerTownAt(lx, lz) {
  const c = Math.cos(TOWER_GATE_ANGLE);
  const s = Math.sin(TOWER_GATE_ANGLE);
  return [ttx + lx * c + lz * s, ttz - lx * s + lz * c];
}
/** 塔下小鎮的配置（局部座標）：中央廣場、兩座設施 */
export const TOWER_TOWN_PLAN = { plazaR: 15, forge: [-19, 5], alchemy: [19, 5] };
/** 高塔周邊（區域 id 'maze'）：高塔中心半徑 outer 內、塔下小鎮外的野地，迷宮在高塔裡面 */
export const MAZE = { outer: TOWER.radius + 240 };

// ---------- 小 BOSS 廣場、山脈、隧道 ----------
const [bpx, bpz] = toWorld(118);
export const BOSS_PLAZA = { x: bpx, z: bpz, radius: 26 };

export const MOUNTAIN = { u0: 150, u1: 400 };
/**
 * 礦坑隧道：山脈裡的彎曲迷宮（版面由 game/world/tunnelLayout.js 產生）。
 * maze：NU × NV 個節點（u 方向 × 側向 v），側向間距 dv；hw 通道半寬、mouthHw 洞口半寬；
 * loops 額外打通的環路數、bend 每條通道中間折出去的最大距離。
 */
export const TUNNEL = {
  gateU: 156, // 南口柵欄（打倒小 BOSS 前關著）
  ceiling: 7.5,
  maze: { NU: 11, NV: 5, dv: 22, hw: 3, mouthHw: 3.5, loops: 4, bend: 5 },
};

// ---------- 道路（世界座標折線） ----------
const join = toWorld(-1130);
export const ROADS = [
  // 主幹道：北門、東門 → 匯合點 → 小 BOSS 廣場
  { w: 4, pts: [[stx, stz - 266], [stx + 40, stz - 300], join] },
  { w: 4, pts: [[stx + 266, stz], [stx + 300, stz - 40], join] },
  { w: 4.5, pts: [join, toWorld(-700, 30), toWorld(-300, -25), toWorld(60, 0), toWorld(150, 0)] },
  // 隧道北口 → 礦工小鎮 → 高地 → 迷宮區外圍
  { w: 4, pts: [toWorld(400), toWorld(530), toWorld(800, -40), toWorld(1060, 25), toWorld(1600 - TOWER.radius - TOWER_TOWN.back - TOWER_TOWN.radius - 2)] },
  // 西門 → 森林小徑
  { w: 3, pts: [[stx - 266, stz], [stx - 300, stz - 120], toWorld(-1200, -500), toWorld(-700, -650), toWorld(-200, -450), toWorld(60, -30)] },
  // 南門 → 平原小徑
  { w: 3, pts: [[stx, stz + 266], [stx + 120, stz + 300], toWorld(-1250, 520), toWorld(-700, 650), toWorld(-200, 420), toWorld(60, 30)] },
];

// 礦工小鎮的泥土小路（併進 ROADS，地面、小地圖、擺放都會自動跟著）
for (const [a, k, bend] of MINE_LANES) {
  const r = mineRadius(a) * k;
  const m = [mtx + Math.sin(a) * r * 0.5 + Math.cos(a) * bend, mtz + Math.cos(a) * r * 0.5 - Math.sin(a) * bend];
  ROADS.push({ w: 2.2, mine: true, pts: [[mtx, mtz], m, [mtx + Math.sin(a) * r, mtz + Math.cos(a) * r]] });
}

// ---------- 水池（可釣魚） ----------
export const PONDS = [
  { x: toWorld(-650, 480)[0], z: toWorld(-650, 480)[1], r: 18 },
  { x: toWorld(-250, 760)[0], z: toWorld(-250, 760)[1], r: 14 },
  { x: toWorld(-850, -420)[0], z: toWorld(-850, -420)[1], r: 12 },
  { x: toWorld(900, 380)[0], z: toWorld(900, 380)[1], r: 24 },
];

// ---------- 區域 ----------
export const ZONES = {
  start: { name: '起始之鎮', sub: '安全區域', safe: true },
  forest: { name: '西北森林', sub: 'Lv 1 – 4' },
  plains: { name: '東南平原', sub: 'Lv 1 – 4' },
  plaza: { name: '苔岩廣場', sub: '守衛 Lv 5' },
  tunnel: { name: '礦坑隧道', sub: 'Lv 5 – 7' },
  mine: { name: '礦工小鎮', sub: '安全區域', safe: true },
  highland: { name: '東北高地', sub: 'Lv 7 – 9' },
  maze: { name: '高塔周邊', sub: 'Lv 9 – 12' },
  tower: { name: '塔下小鎮', sub: '安全區域', safe: true },
  tower1: { name: '迷宮高塔 一樓', sub: 'Lv 9 – 10' },
  tower2: { name: '迷宮高塔 二樓', sub: 'Lv 10 – 11' },
  tower3: { name: '迷宮高塔 三樓', sub: 'Lv 11 – 12' },
  towerTop: { name: '塔頂 王座之間', sub: '樓層頭目 Lv 13' },
};

/**
 * 高塔內部：和外面的地圖分開，放在地圖圈外很遠的地方（玩家看不到彼此）。
 * 每層是圓形（半徑 R，和高塔一樣大），裡面是像礦坑那樣彎彎曲曲的岩洞通道（版面 world/towerLayout.js）：
 * 節點排成 rings 圈 × 每圈 sectors 個，深度優先走出迷宮後再打通 loops 條環路；hw 通道半寬、bend 通道中間折出去的距離。
 * 三層＋塔頂王座之間，各層沿 x 軸排開，相隔 gap。
 */
export const TOWER_INSIDE = { x: 0, z: 6000, gap: 600, R: 230, floors: 3, throneW: 22, throneL: 42, throneH: 22, wallH: 9, rings: 5, sectors: 14, hw: 3.6, loops: 10, bend: 8 };

const dist = (x, z, o) => Math.hypot(x - o.x, z - o.z);

/** 世界座標屬於哪個區域（ZONES 的 key） */
export function zoneAt(x, z) {
  if (dist(x, z, START_TOWN) < START_TOWN.moat[1]) return 'start';
  const [u, v] = toAxis(x, z);
  if (dist(x, z, TOWER_TOWN) < TOWER_TOWN.radius) return 'tower';
  if (dist(x, z, TOWER) < MAZE.outer) return 'maze';
  if (dist(x, z, MINE_TOWN) < mineRadius(Math.atan2(x - MINE_TOWN.x, z - MINE_TOWN.z))) return 'mine';
  if (u >= MOUNTAIN.u0 && u <= MOUNTAIN.u1) return 'tunnel';
  if (u > MOUNTAIN.u1) return 'highland';
  if (dist(x, z, BOSS_PLAZA) < BOSS_PLAZA.radius + 6) return 'plaza';
  return v < 0 ? 'forest' : 'plains';
}

/** 安全區（城鎮）：怪物進不來、不追擊、不受傷 */
export const SAFE_ZONES = [
  { id: 'start', name: '起始之鎮', x: stx, z: stz, radius: START_TOWN.moat[1] + 4 },
  { id: 'mine', name: '礦工小鎮', x: mtx, z: mtz, radius: MINE_TOWN.radius + 2 }, // 安全區用外接圓（外形不規則）
  { id: 'tower', name: '塔下小鎮', x: ttx, z: ttz, radius: TOWER_TOWN.radius + 2 },
];

// ---------- 傳送石 ----------
const [pwx, pwz] = toWorld(84, 18);
export const WAYPOINTS = [
  { id: 'start', name: '起始之鎮', x: stx, z: stz, y: 0.9, open: true }, // 中央廣場的祭壇上（world/startStreets.js › TOWN.altar）
  { id: 'plaza', name: '苔岩廣場', x: pwx, z: pwz },
  { id: 'mine', name: '礦工小鎮', x: mtx + 10, z: mtz + 10 },
  { id: 'tower', name: '塔下小鎮', x: ttx, z: ttz },
];

/** 重生點：起始之鎮中央廣場的祭壇上 */
export const PLAYER_SPAWN = [stx, 0.9, stz + 3];
