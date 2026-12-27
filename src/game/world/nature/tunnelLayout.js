import { MOUNTAIN, TUNNEL, toWorld } from '../../../data/worldMap.js';

let cache = null;

/**
 * 礦坑隧道的迷宮版面（純計算，不碰 Three.js）。
 * 山脈裡排一個 NU × NV 的節點格子（位置隨機偏移），用深度優先走出一座迷宮，再多打通幾條形成環路；
 * 每條通道中間再折一次，所以坑道是彎彎曲曲的，不是一條直線。
 * 南口（u0 那側）和北口（u1 那側）各接一段直的洞口通道。
 *
 * 回傳（世界座標）：
 *   caps：[{ ax, az, bx, bz, hw }] 通道膠囊
 *   nodes：[{ x, z, deg }] 岔路與轉角（deg = 接了幾條通道，1 = 死路）
 *   deadEnds：死路的位置 [{ x, z }]（放礦脈、礦車、礦工）
 */
export function tunnelLayout() {
  if (cache) return cache;
  let s = 9173;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const { u0, u1 } = MOUNTAIN;
  const { NU, NV, hw, mouthHw } = TUNNEL.maze;
  const du = (u1 - u0 - 28) / (NU - 1);
  const dv = TUNNEL.maze.dv;
  const mid = (NV - 1) / 2;

  // 節點（主軸座標 u, v）：洞口兩個節點固定在 v = 0
  const node = [];
  for (let i = 0; i < NU; i++) {
    node.push([]);
    for (let j = 0; j < NV; j++) {
      const fixed = (i === 0 || i === NU - 1) && j === mid;
      node[i].push([u0 + 14 + i * du + (fixed ? 0 : (rand() - 0.5) * 9), (j - mid) * dv + (fixed ? 0 : (rand() - 0.5) * 9)]);
    }
  }

  // 深度優先產生迷宮
  const key = (i, j) => i * NV + j;
  const seen = new Set([key(0, mid)]);
  const edges = [];
  const stack = [[0, mid]];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const next = DIRS.map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < NU && b < NV && !seen.has(key(a, b)));
    if (!next.length) {
      stack.pop();
      continue;
    }
    const [a, b] = next[Math.floor(rand() * next.length)];
    seen.add(key(a, b));
    edges.push([i, j, a, b]);
    stack.push([a, b]);
  }
  // 多打通幾條，迷宮裡有環路（不會只有一條路）
  const has = (i, j, a, b) => edges.some((e) => (e[0] === i && e[1] === j && e[2] === a && e[3] === b) || (e[0] === a && e[1] === b && e[2] === i && e[3] === j));
  for (let k = 0, tries = 0; k < TUNNEL.maze.loops && tries < 200; tries++) {
    const i = Math.floor(rand() * NU);
    const j = Math.floor(rand() * NV);
    const [a, b] = rand() < 0.5 ? [i + 1, j] : [i, j + 1];
    if (a >= NU || b >= NV || has(i, j, a, b)) continue;
    edges.push([i, j, a, b]);
    k++;
  }

  const caps = [];
  const W = (u, v) => toWorld(u, v);
  const cap = (pu, pv, qu, qv, w) => {
    const [ax, az] = W(pu, pv);
    const [bx, bz] = W(qu, qv);
    caps.push({ ax, az, bx, bz, hw: w });
  };
  // 洞口通道（南口柵欄在這段上）
  cap(u0 - 12, 0, ...node[0][mid], mouthHw);
  cap(...node[NU - 1][mid], u1 + 12, 0, mouthHw);
  // 每條通道從中間折一次
  for (const [i, j, a, b] of edges) {
    const [pu, pv] = node[i][j];
    const [qu, qv] = node[a][b];
    const len = Math.hypot(qu - pu, qv - pv);
    const k = (rand() - 0.5) * 2 * TUNNEL.maze.bend;
    const mu = (pu + qu) / 2 + (-(qv - pv) / len) * k;
    const mv = (pv + qv) / 2 + ((qu - pu) / len) * k;
    cap(pu, pv, mu, mv, hw);
    cap(mu, mv, qu, qv, hw);
  }

  const deg = new Map();
  for (const [i, j, a, b] of edges) {
    deg.set(key(i, j), (deg.get(key(i, j)) || 0) + 1);
    deg.set(key(a, b), (deg.get(key(a, b)) || 0) + 1);
  }
  const nodes = [];
  for (let i = 0; i < NU; i++) {
    for (let j = 0; j < NV; j++) {
      const [x, z] = W(...node[i][j]);
      const mouth = (i === 0 || i === NU - 1) && j === mid;
      nodes.push({ x, z, deg: (deg.get(key(i, j)) || 0) + (mouth ? 1 : 0) });
    }
  }
  cache = { caps, nodes, deadEnds: nodes.filter((n) => n.deg === 1) };
  return cache;
}
