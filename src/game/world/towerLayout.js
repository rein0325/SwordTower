import { TOWER, TOWER_INSIDE as TI } from '../../data/worldMap.js';
import { seeded } from './materials.js';
import { mazeLayout } from './mazeLayout.js';

let cache = null;

/**
 * 高塔內部的版面（純資料，不碰 Three.js）：
 *   floors[f]：{ id, x, z（中心）, half（半邊長）, walls: [[ax, az, bx, bz]], cells: [[x, z]], entry, exit }
 *   throne：塔頂王座之間 { id, x, z, r, entry, boss, exit }
 *   door：塔外大門的位置（按 E 進塔），outside：出塔後站的位置
 * 格子 (i, j)：i 往東、j 往南。每層從西南角（entry）走到東北角（exit，往上的樓梯）。
 */
export function towerLayout() {
  if (cache) return cache;
  const rand = seeded(733);
  const n = TI.n;
  const c = TI.cell;
  const half = (n * c) / 2;
  const floors = [];

  for (let f = 0; f < TI.floors; f++) {
    const ox = TI.x + f * TI.gap;
    const oz = TI.z;
    // 內牆：E[i][j] = 格子 (i, j) 東邊的牆；S[i][j] = 南邊的牆
    const E = Array.from({ length: n }, () => Array(n).fill(true));
    const S = Array.from({ length: n }, () => Array(n).fill(true));
    const seen = Array.from({ length: n }, () => Array(n).fill(false));
    const stack = [[0, n - 1]];
    seen[0][n - 1] = true;
    while (stack.length) {
      const [i, j] = stack[stack.length - 1];
      const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([di, dj]) => {
        const a = i + di;
        const b = j + dj;
        return a >= 0 && b >= 0 && a < n && b < n && !seen[a][b];
      });
      if (!next.length) {
        stack.pop();
        continue;
      }
      const [di, dj] = next[Math.floor(rand() * next.length)];
      const a = i + di;
      const b = j + dj;
      if (di === 1) E[i][j] = false;
      if (di === -1) E[a][b] = false;
      if (dj === 1) S[i][j] = false;
      if (dj === -1) S[a][b] = false;
      seen[a][b] = true;
      stack.push([a, b]);
    }
    // 多拆幾面牆做出環路，不會只有一條死路
    for (let k = 0; k < 7; k++) {
      const i = Math.floor(rand() * (n - 1));
      const j = Math.floor(rand() * (n - 1));
      if (rand() < 0.5) E[i][j] = false;
      else S[i][j] = false;
    }

    const x0 = ox - half;
    const z0 = oz - half;
    const walls = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i < n - 1 && E[i][j]) walls.push([x0 + (i + 1) * c, z0 + j * c, x0 + (i + 1) * c, z0 + (j + 1) * c]);
        if (j < n - 1 && S[i][j]) walls.push([x0 + i * c, z0 + (j + 1) * c, x0 + (i + 1) * c, z0 + (j + 1) * c]);
      }
    }
    // 外牆
    walls.push([x0, z0, x0 + n * c, z0], [x0, z0 + n * c, x0 + n * c, z0 + n * c], [x0, z0, x0, z0 + n * c], [x0 + n * c, z0, x0 + n * c, z0 + n * c]);

    const cell = (i, j) => [x0 + (i + 0.5) * c, z0 + (j + 0.5) * c];
    const cells = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cells.push(cell(i, j));
    floors.push({ id: `tower${f + 1}`, floor: f + 1, x: ox, z: oz, half, walls, cells, entry: cell(0, n - 1), exit: cell(n - 1, 0) });
  }

  const tx = TI.x + TI.floors * TI.gap;
  const tz = TI.z;
  const r = TI.throneR;
  const throne = { id: 'towerTop', x: tx, z: tz, r, entry: [tx, tz + r - 4], boss: [tx, tz - 6], exit: [tx, tz - r + 5] };

  // 塔外大門：朝向塔下小鎮的方向（迷宮出口那一側）
  const a = mazeLayout().exit.angle;
  const door = [TOWER.x + Math.sin(a) * (TOWER.radius + 0.6), TOWER.z + Math.cos(a) * (TOWER.radius + 0.6)];
  const outside = [TOWER.x + Math.sin(a) * (TOWER.radius + 4), TOWER.z + Math.cos(a) * (TOWER.radius + 4)];

  cache = { floors, throne, door, outside, doorAngle: a };
  return cache;
}

/** (x, z) 在高塔內部的哪一區（tower1..3 / towerTop），不在就回傳 null */
export function towerAreaAt(x, z) {
  const L = towerLayout();
  for (const f of L.floors) if (Math.abs(x - f.x) < f.half + 4 && Math.abs(z - f.z) < f.half + 4) return f.id;
  if (Math.hypot(x - L.throne.x, z - L.throne.z) < L.throne.r + 4) return L.throne.id;
  return null;
}
