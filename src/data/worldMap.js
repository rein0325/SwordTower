/**
 * 第一層「試煉之地」大地圖配置：純資料＋座標換算，不碰 Three.js。
 * 企畫說明與數值總表見 docs/企畫/第一層設計.md（改這裡要同步那份文件）。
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
 * 礦坑隧道：山脈裡的彎曲迷宮（版面由 game/world/nature/tunnelLayout.js 產生）。
 * maze：NU × NV 個節點（u 方向 × 側向 v），側向間距 dv；hw 通道半寬、mouthHw 洞口半寬；
 * loops 額外打通的環路數、bend 每條通道中間折出去的最大距離。
 */
export const TUNNEL = {
  gateU: 156, // 南口柵欄（打倒小 BOSS 前關著）
  ceiling: 7.5,
  maze: { NU: 11, NV: 5, dv: 22, hw: 3, mouthHw: 3.5, loops: 4, bend: 5 },
};

// ---------- 道路（世界座標折線） ----------
/** 可重現的亂數（0~1） */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** 向心 Catmull-Rom（不會在控制點間距不均時打結）：p1 → p2 之間 t ∈ [0, 1] */
function catmull(p0, p1, p2, p3, t) {
  const d = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  const t1 = d(p0, p1);
  const t2 = t1 + d(p1, p2);
  const t3 = t2 + d(p2, p3);
  const u = t1 + (t2 - t1) * t;
  const L = (a, b, ta, tb) => [0, 1].map((k) => ((tb - u) * a[k] + (u - ta) * b[k]) / (tb - ta));
  const a1 = L(p0, p1, 0, t1);
  const a2 = L(p1, p2, t1, t2);
  const a3 = L(p2, p3, t2, t3);
  const b1 = L(a1, a2, 0, t2);
  const b2 = L(a2, a3, t1, t3);
  return L(b1, b2, t1, t2);
}
/**
 * 彎曲的道路：曲線穿過每個控制點，再疊上兩種波長的左右擺動。
 * 兩端 calm 公尺內擺動漸弱（城門、隧道口、交會點不會歪掉）；step 取樣間距、amp 擺動幅度、seed 決定擺動的樣子。
 */
function winding(ctrl, { amp = 18, step = 14, seed = 1, calm = 60 } = {}) {
  const P = (i) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
  const ext = (i, j) => [2 * P(i)[0] - P(j)[0], 2 * P(i)[1] - P(j)[1]]; // 兩端外插的虛擬控制點
  const dense = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = i === 0 ? ext(0, 1) : P(i - 1);
    const p3 = i === ctrl.length - 2 ? ext(i + 1, i) : P(i + 2);
    const n = Math.max(2, Math.ceil(Math.hypot(P(i + 1)[0] - P(i)[0], P(i + 1)[1] - P(i)[1]) / 3));
    for (let k = 0; k < n; k++) dense.push(catmull(p0, P(i), P(i + 1), p3, k / n));
  }
  dense.push(P(ctrl.length - 1));
  const acc = [0];
  for (let i = 1; i < dense.length; i++) acc.push(acc[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const total = acc[acc.length - 1];
  const r = rng(seed);
  const w1 = 210 + r() * 110;
  const w2 = 80 + r() * 40;
  const f1 = r() * 6.28;
  const f2 = r() * 6.28;
  const sm = (x) => {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  };
  const out = [];
  const n = Math.max(1, Math.round(total / step));
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const s = (k / n) * total;
    while (j < dense.length - 2 && acc[j + 1] < s) j++;
    const t = (s - acc[j]) / (acc[j + 1] - acc[j] || 1);
    const [ax, az] = dense[j];
    const [bx, bz] = dense[j + 1];
    const tl = Math.hypot(bx - ax, bz - az) || 1;
    const off = amp * sm(s / calm) * sm((total - s) / calm) * (0.7 * Math.sin((6.2832 * s) / w1 + f1) + 0.3 * Math.sin((6.2832 * s) / w2 + f2));
    out.push([ax + (bx - ax) * t - ((bz - az) / tl) * off, az + (bz - az) * t + ((bx - ax) / tl) * off]);
  }
  return out;
}
/** 折線上離 p 最近的取樣點（支線接到幹道上用） */
const nearestOn = (poly, [x, z]) => poly.reduce((b, q) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(b[0] - x, b[1] - z) ? q : b));

const join = toWorld(-1130);
/** 塔下小鎮城門前（所有道路最後都匯到這裡） */
const towerGate = toWorld(1600 - TOWER.radius - TOWER_TOWN.back - TOWER_TOWN.radius - 2);
// 主幹道：匯合點 → 苔岩廣場 → 礦坑隧道南口（廣場前一段比較直）
const MAIN = winding([join, toWorld(-930, 55), toWorld(-700, 20), toWorld(-480, -50), toWorld(-300, -20), toWorld(-110, 35), toWorld(60, 0), toWorld(150, 0)], { amp: 22, seed: 3, calm: 110 });
// 高地大路：礦工小鎮東北門 → 高地 → 塔下小鎮
const HIGH = winding([toWorld(560), toWorld(680, -35), toWorld(820, -50), toWorld(950, 30), toWorld(1100, 20), towerGate], { amp: 20, seed: 7, calm: 50 });
/**
 * 每條路最後都通得到塔下小鎮：北門、東門 → 匯合點 → 主幹道 → 隧道 → 礦工小鎮 → 高地 → 塔下小鎮；
 * 森林、平原小徑接回主幹道，高地南北兩條支線再接回高地大路。
 */
export const ROADS = [
  { w: 4, pts: winding([[stx, stz - 266], [stx + 40, stz - 300], toWorld(-1260, -120), join], { amp: 10, seed: 1, calm: 40 }) },
  { w: 4, pts: winding([[stx + 266, stz], [stx + 300, stz - 40], toWorld(-1240, 110), join], { amp: 10, seed: 2, calm: 40 }) },
  { w: 4.5, pts: MAIN },
  // 隧道北口 → 礦工小鎮 → 東北門（鎮裡是直的，木樁圍牆的開口對著它）
  { w: 4, pts: [toWorld(400), toWorld(560)] },
  { w: 4, pts: HIGH },
  // 西門 → 森林小徑 → 接回主幹道
  { w: 3, pts: winding([[stx - 266, stz], [stx - 300, stz - 120], toWorld(-1200, -500), toWorld(-950, -640), toWorld(-700, -650), toWorld(-420, -560), toWorld(-200, -430), toWorld(-80, -170), nearestOn(MAIN, toWorld(-10, 0))], { amp: 26, seed: 11 }) },
  // 南門 → 平原小徑 → 接回主幹道
  { w: 3, pts: winding([[stx, stz + 266], [stx + 120, stz + 300], toWorld(-1250, 520), toWorld(-980, 640), toWorld(-700, 650), toWorld(-430, 560), toWorld(-200, 420), toWorld(-90, 180), nearestOn(MAIN, toWorld(10, 0))], { amp: 26, seed: 13 }) },
  // 高地北線、南線：從高地大路岔出去繞一圈，再接回去
  { w: 3, pts: winding([nearestOn(HIGH, toWorld(640)), toWorld(720, -170), toWorld(880, -270), toWorld(1040, -220), toWorld(1130, -90), nearestOn(HIGH, toWorld(1170))], { amp: 20, seed: 17 }) },
  { w: 3, pts: winding([nearestOn(HIGH, toWorld(700)), toWorld(760, 170), toWorld(880, 250), toWorld(1020, 210), toWorld(1110, 90), nearestOn(HIGH, toWorld(1150))], { amp: 20, seed: 19 }) },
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
 * 每層是圓形（半徑 R，和高塔一樣大），裡面是像礦坑那樣彎彎曲曲的岩洞通道（版面 world/tower/towerLayout.js）：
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
  { id: 'start', name: '起始之鎮', x: stx, z: stz, y: 0.9, open: true }, // 中央廣場的祭壇上（world/town/startStreets.js › TOWN.altar）
  { id: 'plaza', name: '苔岩廣場', x: pwx, z: pwz },
  { id: 'mine', name: '礦工小鎮', x: mtx + 10, z: mtz + 10 },
  { id: 'tower', name: '塔下小鎮', x: ttx, z: ttz },
];

/** 重生點：起始之鎮中央廣場的祭壇上 */
export const PLAYER_SPAWN = [stx, 0.9, stz + 3];
