// 小地圖／大地圖用的底色、道路、區域資料
import { MAP_RADIUS, START_TOWN, MINE_TOWN, TOWER_TOWN, TOWER, BOSS_PLAZA, MOUNTAIN, MAZE, PONDS, ZONES, zoneAt, toWorld } from '../../../data/worldMap.js';
import { ROAD_SEGS, TUNNEL_CAPS, inTunnel, inMountain, vnoise } from './layout.js';
import { placements } from '../nature/placements.js';
import { streetDist } from '../town/startStreets.js';
import { towerLayout, towerCapDist, inThrone } from '../tower/towerLayout.js';
import { SAFE_ZONES } from '../../../data/worldMap.js';

// 小地圖底色（RGB 0–255）
const C = {
  void: [14, 20, 32],
  forest: [52, 92, 46],
  plains: [92, 140, 72],
  highland: [128, 126, 74],
  maze: [124, 118, 100],
  start: [96, 140, 76],
  mine: [150, 124, 90],
  tower: [174, 168, 156],
  plaza: [150, 144, 124],
  tunnel: [70, 62, 54],
  rock: [120, 112, 102],
  snow: [226, 230, 236],
  water: [70, 136, 190],
  street: [204, 164, 104], // 起始之鎮的土黃色磚塊街
  floor: [140, 132, 116],
};

/** 小地圖的樹：森林大多有樹、平原與高地只在樹叢雜訊高的地方（和 scatter.js 的規則相近）。回傳顏色或 null */
function treeAt(x, z) {
  if (x * x + z * z > (MAP_RADIUS - 20) ** 2 || inMountain(x, z)) return null;
  const zone = zoneAt(x, z);
  const nz = vnoise(x * 0.012, z * 0.012);
  if (zone === 'forest') return nz < 0.32 ? null : '#2b4c26';
  if (zone === 'plains') return nz < 0.62 ? null : '#3f6b35';
  if (zone === 'highland') return nz < 0.55 ? null : '#3d5a34';
  if (zone === 'maze' && Math.hypot(x - TOWER.x, z - TOWER.z) > TOWER.radius + 10 && Math.hypot(x - TOWER_TOWN.x, z - TOWER_TOWN.z) > TOWER_TOWN.radius + 12) return nz < 0.42 ? null : '#35552f';
  return null;
}

/**
 * 小地圖底色：世界座標 (x, z) 的顏色，回傳 [r, g, b]。
 * 地圖圈外只有高塔內部有地板。
 */
function groundColor(x, z) {
  const L = towerLayout();
  if (x * x + z * z > (MAP_RADIUS + 40) ** 2) {
    for (const f of L.floors) {
      if (Math.hypot(x - f.x, z - f.z) > f.R + 1) continue;
      return towerCapDist(f, x, z).d < 0 ? C.floor : C.tunnel; // 岩洞通道是地板，其他是岩壁
    }
    if (inThrone(x, z)) return C.floor;
    return C.void;
  }
  if (x * x + z * z > MAP_RADIUS * MAP_RADIUS) return C.rock;
  for (const p of PONDS) if (Math.hypot(x - p.x, z - p.z) < p.r) return C.water;
  const dS = Math.hypot(x - START_TOWN.x, z - START_TOWN.z);
  if (dS > START_TOWN.moat[0] && dS < START_TOWN.moat[1]) {
    const q = [x - START_TOWN.x, z - START_TOWN.z];
    if (Math.min(Math.abs(q[0]), Math.abs(q[1])) > 7) return C.water; // 四座吊橋
  }
  if (inTunnel(x, z)) return C.tunnel;
  if (inMountain(x, z)) {
    const n = vnoise(x * 0.05, z * 0.05);
    if (n > 0.8) return C.snow;
    const k = 0.75 + n * 0.45;
    return C.rock.map((v) => v * k);
  }
  if (dS < 272) {
    if (streetDist(x - START_TOWN.x, z - START_TOWN.z) < 0) return C.street;
  }
  const zone = zoneAt(x, z);
  const base = C[zone] || C.plains;
  const n = vnoise(x * 0.04, z * 0.04) * 0.6 + vnoise(x * 0.2, z * 0.2) * 0.4;
  const k = 0.86 + n * 0.26;
  return base.map((v) => Math.min(255, v * k));
}

const GRID = 160; // 全圖區域格子（每格 25 公尺）

/**
 * 給小地圖與大地圖用的靜態資料（只算一次）：區域格子、道路、城鎮、山脈、隧道、迷宮牆、水池、傳送石位置。
 * 經由 HudSnapshot（hud.map.static）交給 UI。
 */
export function buildMapData(obstacles = []) {
  const zones = new Array(GRID * GRID);
  const cell = (MAP_RADIUS * 2) / GRID;
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = -MAP_RADIUS + (i + 0.5) * cell;
      const z = -MAP_RADIUS + (j + 0.5) * cell;
      zones[j * GRID + i] = Math.hypot(x, z) > MAP_RADIUS ? null : zoneAt(x, z);
    }
  }
  const P = placements();
  const T = towerLayout();
  const band = (u) => [toWorld(u, -MAP_RADIUS), toWorld(u, MAP_RADIUS)];
  const shapes = obstacles.filter((o) => o.map).map((o) => (o.ax !== undefined ? { seg: [o.ax, o.az, o.bx, o.bz], r: o.r, kind: o.map } : { c: [o.x, o.z], r: o.r, kind: o.map }));
  return {
    shapes,
    radius: MAP_RADIUS,
    grid: GRID,
    zones,
    roads: ROAD_SEGS.map((s) => [s.ax, s.az, s.bx, s.bz, s.w]),
    tunnel: TUNNEL_CAPS.map((c) => [c.ax, c.az, c.bx, c.bz, c.hw]),
    mountain: [band(MOUNTAIN.u0), band(MOUNTAIN.u1)],
    ponds: PONDS.map((p) => [p.x, p.z, p.r]),
    towns: [
      { name: START_TOWN.name, x: START_TOWN.x, z: START_TOWN.z, r: START_TOWN.radius, moat: START_TOWN.moat[1] },
      { name: MINE_TOWN.name, x: MINE_TOWN.x, z: MINE_TOWN.z, r: MINE_TOWN.radius },
      { name: TOWER_TOWN.name, x: TOWER_TOWN.x, z: TOWER_TOWN.z, r: TOWER_TOWN.radius },
    ],
    tower: { x: TOWER.x, z: TOWER.z, r: TOWER.radius },
    plaza: { x: BOSS_PLAZA.x, z: BOSS_PLAZA.z, r: BOSS_PLAZA.radius },
    mazeOuter: MAZE.outer,
    groundColor,
    treeAt,
    // 有標記 map 種類的建築、牆（由 world 建好後補上：shapes）
    stations: P.stations.map(([kind, pos]) => [pos[0], pos[2], kind]),
    // 城鎮、高塔各層：在裡面時小地圖只畫這一區（北方朝上）
    areas: [
      ...SAFE_ZONES.map((z) => ({ id: z.id, name: z.name, x: z.x, z: z.z, r: z.radius + 8, mask: z.radius })),
      ...T.floors.map((f) => ({ id: f.id, x: f.x, z: f.z, r: f.R * 1.06, mask: f.R + 1 })),
      { id: T.throne.id, x: T.throne.x, z: T.throne.z, r: T.throne.hl * 1.12, mask: Math.hypot(T.throne.hw, T.throne.hl) + 1 },
    ],
    labels: Object.entries(ZONES).map(([id, z]) => ({ id, name: z.name })),
  };
}
