import { TOWER_TOWN, MAZE, toWorld } from '../../data/worldMap.js';
import { seeded } from './materials.js';

/**
 * 迷宮區的格子迷宮（純計算，不建模型）：以高塔為中心、邊長 MAZE.cell 的方格，
 * 落在環形範圍內的格子用深度優先挖出一條條通道，再隨機打掉一些牆做出迴路。
 * 入口在西南外緣（接高地的路），出口在東北內緣（接塔下小鎮的城門），要繞半圈才到得了。
 *
 * 回傳 { cells: [{ x, z }], walls: [{ ax, az, bx, bz }], entrance: { x, z }, exit: { x, z, angle } }
 */
let cached = null;
export function mazeLayout() {
  if (cached) return cached;
  const rand = seeded(1601);
  const C = MAZE.cell;
  const N = Math.ceil(MAZE.outer / C);
  const cx = TOWER_TOWN.x;
  const cz = TOWER_TOWN.z;
  const key = (i, j) => `${i},${j}`;
  const center = (i, j) => [cx + (i + 0.5) * C, cz + (j + 0.5) * C];
  const inRing = (i, j) => {
    const [x, z] = center(i, j);
    const r = Math.hypot(x - cx, z - cz);
    return r > MAZE.inner + C * 0.5 && r < MAZE.outer - C * 0.5;
  };

  const cells = new Map();
  for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) if (inRing(i, j)) cells.set(key(i, j), { i, j, open: new Set() });

  // 深度優先挖通道
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const start = cells.values().next().value;
  const stack = [start];
  const seen = new Set([key(start.i, start.j)]);
  while (stack.length) {
    const c = stack[stack.length - 1];
    const nb = DIRS.map(([di, dj]) => cells.get(key(c.i + di, c.j + dj))).filter((n) => n && !seen.has(key(n.i, n.j)));
    if (!nb.length) {
      stack.pop();
      continue;
    }
    const n = nb[Math.floor(rand() * nb.length)];
    c.open.add(key(n.i, n.j));
    n.open.add(key(c.i, c.j));
    seen.add(key(n.i, n.j));
    stack.push(n);
  }
  // 打掉一些牆，做出迴路
  for (const c of cells.values()) {
    for (const [di, dj] of DIRS) {
      const n = cells.get(key(c.i + di, c.j + dj));
      if (n && !c.open.has(key(n.i, n.j)) && rand() < 0.1) {
        c.open.add(key(n.i, n.j));
        n.open.add(key(c.i, c.j));
      }
    }
  }

  // 入口（西南外緣）與出口（東北內緣）
  const nearest = (x, z, filter) => {
    let best = null;
    let bd = Infinity;
    for (const c of cells.values()) {
      const [px, pz] = center(c.i, c.j);
      const d = Math.hypot(px - x, pz - z);
      if (d < bd && filter(c)) {
        bd = d;
        best = c;
      }
    }
    return best;
  };
  const [ex, ez] = toWorld(1600 - MAZE.outer);
  const [ox, oz] = toWorld(1600 + MAZE.inner);
  const entC = nearest(ex, ez, (c) => DIRS.some(([di, dj]) => !cells.has(key(c.i + di, c.j + dj))));
  const exitC = nearest(ox, oz, () => true);
  const outward = (c, sign) => {
    // 往外（sign = 1）或往內（-1）且不在迷宮裡的那一邊
    let best = null;
    let bd = -Infinity;
    const [px, pz] = center(c.i, c.j);
    for (const [di, dj] of DIRS) {
      if (cells.has(key(c.i + di, c.j + dj))) continue;
      const [nx, nz] = center(c.i + di, c.j + dj);
      const d = sign * (Math.hypot(nx - cx, nz - cz) - Math.hypot(px - cx, pz - cz));
      if (d > bd) {
        bd = d;
        best = [di, dj];
      }
    }
    return best;
  };
  const entDir = outward(entC, 1);
  const exitDir = outward(exitC, -1);

  // 牆：每個格子檢查右邊與下邊（另外補上邊界）
  const walls = [];
  const edge = (c, di, dj) => {
    const [x, z] = center(c.i, c.j);
    const h = C / 2;
    if (di === 1) return { ax: x + h, az: z - h, bx: x + h, bz: z + h };
    if (di === -1) return { ax: x - h, az: z - h, bx: x - h, bz: z + h };
    if (dj === 1) return { ax: x - h, az: z + h, bx: x + h, bz: z + h };
    return { ax: x - h, az: z - h, bx: x + h, bz: z - h };
  };
  for (const c of cells.values()) {
    for (const [di, dj] of DIRS) {
      const nk = key(c.i + di, c.j + dj);
      const n = cells.get(nk);
      if (n) {
        if ((di === 1 || dj === 1) && !c.open.has(nk)) walls.push(edge(c, di, dj));
      } else {
        const isEnt = c === entC && entDir && di === entDir[0] && dj === entDir[1];
        const isExit = c === exitC && exitDir && di === exitDir[0] && dj === exitDir[1];
        if (!isEnt && !isExit) walls.push(edge(c, di, dj));
      }
    }
  }

  const [entX, entZ] = center(entC.i + entDir[0], entC.j + entDir[1]);
  const [exX, exZ] = center(exitC.i, exitC.j);
  cached = {
    cells: [...cells.values()].map((c) => {
      const [x, z] = center(c.i, c.j);
      return { x, z };
    }),
    walls,
    entrance: { x: entX, z: entZ },
    exit: { x: exX, z: exZ, angle: Math.atan2(exX - cx, exZ - cz) },
  };
  return cached;
}
