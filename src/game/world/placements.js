import { MAP_RADIUS, START_TOWN, MINE_TOWN, TOWER_TOWN, PONDS, WAYPOINTS, zoneAt, toAxis, toWorld } from '../../data/worldMap.js';
import { isBuiltUp, TUNNEL_CAPS, roadDist } from './layout.js';
import { mazeLayout } from './mazeLayout.js';
import { towerLayout } from './towerLayout.js';
import { seeded } from './materials.js';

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
  // 礦坑：每條支道的盡頭與中段、主坑道兩側
  for (const c of TUNNEL_CAPS.slice(1)) {
    gatherNodes.push(['ore', [c.bx, 0, c.bz]]);
    gatherNodes.push(['ore', [(c.ax + c.bx) / 2 + (c.bx - c.ax) * 0.1, 0, (c.az + c.bz) / 2 + (c.bz - c.az) * 0.1]]);
  }
  for (let u = 175; u < 395; u += 34) {
    const side = (u / 34) % 2 < 1 ? 3.2 : -3.2;
    const [x, z] = toWorld(u, side);
    gatherNodes.push(['ore', [x, 0, z]]);
  }
  // 水池（釣魚）
  for (const p of PONDS) gatherNodes.push(['pond', [p.x, 0, p.z], { r: p.r }]);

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
  // 礦坑：狗頭人礦工守在支道口與主坑道
  for (const c of TUNNEL_CAPS.slice(1)) {
    enemyGroups.push({ type: 'kobold_miner', x: c.ax * 0.3 + c.bx * 0.7, z: c.az * 0.3 + c.bz * 0.7, count: 1, spread: 1 });
  }
  for (const u of [205, 275, 345, 390]) {
    const [x, z] = toWorld(u, 0);
    enemyGroups.push({ type: 'kobold_miner', x, z, count: 2, spread: 2, line: true });
  }
  // 迷宮區：狗頭人斥候與戰士在格子裡巡邏
  const maze = mazeLayout();
  maze.cells.forEach((c, i) => {
    if (i % 6 !== 0) return;
    const type = rand() < 0.5 ? 'kobold_scout' : 'kobold_warrior';
    enemyGroups.push({ type, x: c.x, z: c.z, count: type === 'kobold_scout' ? 2 : 1, spread: 3, maze: true });
  });

  // 高塔內部：一樓斥候、二樓混合、三樓戰士（入口與樓梯格子不放）
  for (const f of towerLayout().floors) {
    f.cells.forEach((c, i) => {
      if ((i + f.floor) % 5 !== 0) return;
      if (Math.hypot(c[0] - f.entry[0], c[1] - f.entry[1]) < 10 || Math.hypot(c[0] - f.exit[0], c[1] - f.exit[1]) < 4) return;
      const warrior = f.floor === 3 ? rand() < 0.7 : f.floor === 2 ? rand() < 0.4 : rand() < 0.1;
      enemyGroups.push({ type: warrior ? 'kobold_warrior' : 'kobold_scout', x: c[0], z: c[1], count: 1, spread: 0, tower: f.id });
    });
  }

  // ---- 製作設施（三座城鎮） ----
  const st = START_TOWN;
  const smith = (a, r) => [st.x + Math.sin(a) * r, 0, st.z + Math.cos(a) * r];
  const gateA = maze.exit.angle;
  const towerTown = (da, r) => [TOWER_TOWN.x + Math.sin(gateA + da) * r, 0, TOWER_TOWN.z + Math.cos(gateA + da) * r];
  const stations = [
    // 起始之鎮：廣場東南的工匠街（角度從南方往東量）
    ['forge', smith(Math.PI * 0.3, 60)],
    ['kitchen', smith(Math.PI * 0.2, 48)],
    ['alchemy', smith(Math.PI * 0.38, 50)],
    // 礦工小鎮：熔爐
    ['forge', [MINE_TOWN.x + 16, 0, MINE_TOWN.z - 18]],
    // 塔下小鎮（城門兩側）
    ['forge', towerTown(1.25, 40)],
    ['alchemy', towerTown(-1.25, 40)],
  ];

  // 傳送石：塔下小鎮那座放在城門與高塔入口之間
  const waypoints = WAYPOINTS.map((w) => (w.id === 'tower' ? { ...w, x: towerTown(0.55, 33)[0], z: towerTown(0.55, 33)[2] } : { ...w }));

  cached = { gatherNodes, enemyGroups, stations, maze, waypoints };
  return cached;
}

