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
export const MINE_TOWN = { id: 'mine', name: '礦工小鎮', x: mtx, z: mtz, radius: 60 };

const [twx, twz] = toWorld(1600);
export const TOWER = { x: twx, z: twz, radius: 24, height: 420 };
export const TOWER_TOWN = { id: 'tower', name: '塔下小鎮', x: twx, z: twz, radius: 70 };
/** 迷宮區：以高塔為中心的環形廢墟 */
export const MAZE = { inner: 78, outer: 300, cell: 20 };

// ---------- 小 BOSS 廣場、山脈、隧道 ----------
const [bpx, bpz] = toWorld(118);
export const BOSS_PLAZA = { x: bpx, z: bpz, radius: 26 };

export const MOUNTAIN = { u0: 150, u1: 400 };
/**
 * 礦坑隧道：用「膠囊」（線段＋半寬）組成，主軸座標 [u1, v1, u2, v2, 半寬]。
 * 隧道內只能在這些膠囊裡走；第一筆是主坑道。
 */
export const TUNNEL = {
  gateU: 156, // 南口柵欄（打倒小 BOSS 前關著）
  ceiling: 7.5,
  caps: [
    [140, 0, 410, 0, 4.5],
    [190, 0, 196, -34, 3],
    [214, 0, 222, 40, 3],
    [258, 0, 250, -46, 3],
    [296, 0, 304, 36, 3],
    [332, 0, 326, -30, 3],
    [362, 0, 370, 44, 3],
  ],
};

// ---------- 道路（世界座標折線） ----------
const join = toWorld(-1130);
export const ROADS = [
  // 主幹道：北門、東門 → 匯合點 → 小 BOSS 廣場
  { w: 4, pts: [[stx, stz - 266], [stx + 40, stz - 300], join] },
  { w: 4, pts: [[stx + 266, stz], [stx + 300, stz - 40], join] },
  { w: 4.5, pts: [join, toWorld(-700, 30), toWorld(-300, -25), toWorld(60, 0), toWorld(150, 0)] },
  // 隧道北口 → 礦工小鎮 → 高地 → 迷宮區外圍
  { w: 4, pts: [toWorld(400), toWorld(530), toWorld(800, -40), toWorld(1100, 30), toWorld(1300)] },
  // 西門 → 森林小徑
  { w: 3, pts: [[stx - 266, stz], [stx - 300, stz - 120], toWorld(-1200, -500), toWorld(-700, -650), toWorld(-200, -450), toWorld(60, -30)] },
  // 南門 → 平原小徑
  { w: 3, pts: [[stx, stz + 266], [stx + 120, stz + 300], toWorld(-1250, 520), toWorld(-700, 650), toWorld(-200, 420), toWorld(60, 30)] },
];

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
  maze: { name: '迷宮區', sub: 'Lv 9 – 12' },
  tower: { name: '塔下小鎮', sub: '安全區域', safe: true },
  tower1: { name: '迷宮高塔 一樓', sub: 'Lv 9 – 10' },
  tower2: { name: '迷宮高塔 二樓', sub: 'Lv 10 – 11' },
  tower3: { name: '迷宮高塔 三樓', sub: 'Lv 11 – 12' },
  towerTop: { name: '塔頂 王座之間', sub: '樓層頭目 Lv 13' },
};

/**
 * 高塔內部：和外面的地圖分開，放在地圖圈外很遠的地方（玩家看不到彼此）。
 * 三層迷宮（每層 n×n 格、每格 cell 公尺）＋塔頂王座之間；各層沿 x 軸排開，相隔 gap。
 */
export const TOWER_INSIDE = { x: 0, z: 6000, gap: 160, n: 8, cell: 6, wallH: 6, floors: 3, throneR: 26 };

const dist = (x, z, o) => Math.hypot(x - o.x, z - o.z);

/** 世界座標屬於哪個區域（ZONES 的 key） */
export function zoneAt(x, z) {
  if (dist(x, z, START_TOWN) < START_TOWN.moat[1]) return 'start';
  const [u, v] = toAxis(x, z);
  const dt = dist(x, z, TOWER_TOWN);
  if (dt < TOWER_TOWN.radius) return 'tower';
  if (dt < MAZE.outer) return 'maze';
  if (dist(x, z, MINE_TOWN) < MINE_TOWN.radius) return 'mine';
  if (u >= MOUNTAIN.u0 && u <= MOUNTAIN.u1) return 'tunnel';
  if (u > MOUNTAIN.u1) return 'highland';
  if (dist(x, z, BOSS_PLAZA) < BOSS_PLAZA.radius + 6) return 'plaza';
  return v < 0 ? 'forest' : 'plains';
}

/** 安全區（城鎮）：怪物進不來、不追擊、不受傷 */
export const SAFE_ZONES = [
  { id: 'start', name: '起始之鎮', x: stx, z: stz, radius: START_TOWN.moat[1] + 4 },
  { id: 'mine', name: '礦工小鎮', x: mtx, z: mtz, radius: MINE_TOWN.radius + 2 },
  { id: 'tower', name: '塔下小鎮', x: twx, z: twz, radius: TOWER_TOWN.radius + 2 },
];

// ---------- 傳送石 ----------
const [pwx, pwz] = toWorld(84, 18);
export const WAYPOINTS = [
  { id: 'start', name: '起始之鎮', x: stx + 12, z: stz - 12, open: true },
  { id: 'plaza', name: '苔岩廣場', x: pwx, z: pwz },
  { id: 'mine', name: '礦工小鎮', x: mtx + 10, z: mtz + 10 },
  { id: 'tower', name: '塔下小鎮', x: twx - 34, z: twz + 34 },
];

/** 重生點：起始之鎮市集廣場（噴水池南側） */
export const PLAYER_SPAWN = [stx, 0, stz + 14];
