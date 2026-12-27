import { MAP_RADIUS, START_TOWN, MINE_TOWN, TOWER, TOWER_TOWN, MAZE, MOUNTAIN, TOWER_TOWN_PLAN, towerTownAt, PONDS, WAYPOINTS, zoneAt, toAxis, toWorld } from '../../../data/worldMap.js';
import { isBuiltUp, roadDist } from '../core/layout.js';
import { tunnelLayout } from './tunnelLayout.js';
import { towerLayout } from '../tower/towerLayout.js';
import { seeded } from '../core/materials.js';

/**
 * 依地圖版面「撒」出採集點、怪物群與製作設施（固定亂數種子，每次都一樣）。
 * 規則（數量、種類、比例）都在這個檔案最上面的表格。
 */

/** 怪物群：區域 → 群數、種類權重、每群隻數 */
const ENEMY_RULES = [
  { zone: 'forest', groups: 480, types: [['boar', 4, [1, 2]], ['wolf', 6, [2, 3]]] },
  { zone: 'plains', groups: 460, types: [['boar', 6, [1, 3]], ['wolf', 3, [2, 2]], ['rockboar', 2, [1, 1], -700]] },
  { zone: 'highland', groups: 380, types: [['greywolf', 5, [2, 3]], ['kobold_scout', 5, [1, 2]]] },
];
/** 採集點：區域 → 數量 */
const GATHER_RULES = [
  { zone: 'forest', type: 'herb', n: 220 },
  { zone: 'plains', type: 'herb', n: 170 },
  { zone: 'highland', type: 'herb', n: 130 },
  { zone: 'highland', type: 'ore', n: 40 },
  { zone: 'plains', type: 'ore', n: 20, uMin: -500 },
  { zone: 'forest', type: 'ore', n: 20, uMin: -500 },
];

/** 在指定區域內找一個空地 */
function sampler(rand) {
  return (zone, { uMin = -Infinity, margin = 3, tries = 60 } = {}) => {
    for (let k = 0; k < tries; k++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * (MAP_RADIUS - 60);
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      if (zoneAt(x, z) !== zone) continue;
      if (toAxis(x, z)[0] < uMin) continue;
      if (isBuiltUp(x, z, margin)) continue;
      return [x, z];
    }
    return null;
  };
}

/** 護城河釣魚棧橋的角度（a = 0 朝南、π/2 朝東；避開四座吊橋） */
export const MOAT_DOCKS = [0.45, 1.2, 2.0, 2.75, 3.55, 4.3, 5.05, 5.8];

let cached = null;
export function placements() {
  if (cached) return cached;
  const rand = seeded(2024);
  const find = sampler(rand);
  const gatherNodes = [];
  const enemyGroups = [];

  // ---- 採集點 ----
  for (const rule of GATHER_RULES) {
    for (let i = 0; i < rule.n; i++) {
      const p = find(rule.zone, { uMin: rule.uMin, margin: 4 });
      if (p) gatherNodes.push([rule.type, [p[0], 0, p[1]]]);
    }
  }
  // 起始之鎮外圍的安全礦脈（給新手）
  for (const a of [0.6, 2.2]) gatherNodes.push(['ore', [START_TOWN.x + Math.sin(a) * 285, 0, START_TOWN.z + Math.cos(a) * 285]]);
  // 礦坑：迷宮的死路盡頭都有礦脈，另外沿路每隔幾段通道放一個（靠牆）
  const tun = tunnelLayout();
  for (const d of tun.deadEnds) gatherNodes.push(['ore', [d.x, 0, d.z]]);
  tun.caps.forEach((c, i) => {
    if (i < 2 || i % 5 !== 0) return;
    const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
    const nx = -(c.bz - c.az) / len;
    const nz = (c.bx - c.ax) / len;
    const side = i % 2 ? 1 : -1;
    gatherNodes.push(['ore', [(c.ax + c.bx) / 2 + nx * side * (c.hw - 0.8), 0, (c.az + c.bz) / 2 + nz * side * (c.hw - 0.8)]]);
  });
  // 水池（釣魚）
  for (const p of PONDS) gatherNodes.push(['pond', [p.x, 0, p.z], { r: p.r }]);
  // 護城河的釣魚棧橋（外岸，棧橋模型在 startTown.js）
  for (const a of MOAT_DOCKS) gatherNodes.push(['moat', [START_TOWN.x + Math.sin(a) * (START_TOWN.moat[1] + 0.8), 0, START_TOWN.z + Math.cos(a) * (START_TOWN.moat[1] + 0.8)]]);

  // ---- 怪物 ----
  for (const rule of ENEMY_RULES) {
    const total = rule.types.reduce((s, t) => s + t[1], 0);
    for (let i = 0; i < rule.groups; i++) {
      let pick = rand() * total;
      let t = rule.types[0];
      for (const tt of rule.types) {
        pick -= tt[1];
        if (pick <= 0) {
          t = tt;
          break;
        }
      }
      const [type, , [n0, n1], uMin] = t;
      const p = find(rule.zone, { uMin, margin: 8 });
      if (!p) continue;
      // 離城門太近的不要（新手出城不會馬上被圍）
      if (Math.hypot(p[0] - START_TOWN.x, p[1] - START_TOWN.z) < START_TOWN.moat[1] + 45) continue;
      if (roadDist(p[0], p[1]) < 6) continue;
      enemyGroups.push({ type, x: p[0], z: p[1], count: n0 + Math.floor(rand() * (n1 - n0 + 1)), spread: 5 });
    }
  }
  // 礦坑：狗頭人礦工守在岔路口與死路（洞口附近不放）
  const [sx, sz] = toWorld(MOUNTAIN.u0);
  tun.nodes.forEach((n, i) => {
    if (n.deg === 0 || Math.hypot(n.x - sx, n.z - sz) < 30) return;
    if (n.deg >= 3 || (n.deg === 1 && i % 2 === 0)) enemyGroups.push({ type: 'kobold_miner', x: n.x, z: n.z, count: n.deg >= 3 ? 2 : 1, spread: 1.5 });
  });
  // 高塔周邊：狗頭人斥候與戰士散在高塔四周的野地（塔下小鎮附近不放）
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2 + rand() * 0.12;
    const r = TOWER.radius + 30 + rand() * (MAZE.outer - TOWER.radius - 50);
    const x = TOWER.x + Math.sin(a) * r;
    const z = TOWER.z + Math.cos(a) * r;
    if (Math.hypot(x, z) > MAP_RADIUS - 40 || Math.hypot(x - TOWER_TOWN.x, z - TOWER_TOWN.z) < TOWER_TOWN.radius + 35) continue;
    const type = rand() < 0.5 ? 'kobold_scout' : 'kobold_warrior';
    enemyGroups.push({ type, x, z, count: type === 'kobold_scout' ? 2 : 1, spread: 4 });
  }

  // 高塔內部：岩洞的岔路口與死路（入口與樓梯附近不放）；一樓斥候、二樓混合、三樓戰士，越往上越密
  for (const f of towerLayout().floors) {
    f.nodes.forEach((n, i) => {
      if (!n.deg) return;
      if (n.deg === 2 && (i + f.floor) % (f.floor === 3 ? 2 : 3) !== 0) return;
      if (Math.hypot(n.x - f.entry[0], n.z - f.entry[1]) < 25 || Math.hypot(n.x - f.exit[0], n.z - f.exit[1]) < 6) return;
      const warrior = f.floor === 3 ? rand() < 0.7 : f.floor === 2 ? rand() < 0.4 : rand() < 0.1;
      enemyGroups.push({ type: warrior ? 'kobold_warrior' : 'kobold_scout', x: n.x, z: n.z, count: n.deg >= 3 ? 2 : 1, spread: 1.5, tower: f.id });
    });
  }

  // ---- 製作設施（三座城鎮） ----
  const st = START_TOWN;
  const towerTown = ([lx, lz]) => {
    const [x, z] = towerTownAt(lx, lz);
    return [x, 0, z];
  };
  const stations = [
    // 起始之鎮：西街商店的騎樓下（鐵匠鋪、餐廳、藥水鋪；配置見 world/town/startStreets.js › TOWN.shops）
    ['forge', [st.x - 61, 0, st.z + 8]],
    ['kitchen', [st.x - 89, 0, st.z + 8]],
    ['alchemy', [st.x - 115.5, 0, st.z + 8]],
    // 礦工小鎮：熔爐
    ['forge', [MINE_TOWN.x + 16, 0, MINE_TOWN.z - 18]],
    // 塔下小鎮（中央廣場兩側，world/town/smallTowns.js）
    ['forge', towerTown(TOWER_TOWN_PLAN.forge)],
    ['alchemy', towerTown(TOWER_TOWN_PLAN.alchemy)],
  ];

  // 傳送石：塔下小鎮那座在中央廣場正中間（WAYPOINTS 的座標就是小鎮中心）
  const waypoints = WAYPOINTS.map((w) => ({ ...w }));

  cached = { gatherNodes, enemyGroups, stations, waypoints };
  return cached;
}

