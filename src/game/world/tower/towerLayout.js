import { TOWER, TOWER_INSIDE as TI, TOWER_GATE_ANGLE } from '../../../data/worldMap.js';
import { seeded } from '../core/materials.js';

let cache = null;

const segDist = (x, z, c) => {
  const ex = c.bx - c.ax;
  const ez = c.bz - c.az;
  const t = Math.max(0, Math.min(1, ((x - c.ax) * ex + (z - c.az) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(x - c.ax - ex * t, z - c.az - ez * t);
};

/**
 * 高塔內部的版面（純資料，不碰 Three.js）。每層是圓形（半徑 R），裡面是像礦坑那樣彎曲的岩洞通道：
 *   節點排成一圈一圈（rings 圈 × sectors 個，加正中央一個），用深度優先走出迷宮，再多打通 loops 條環路，
 *   每條通道中間折一次。入口在外圈朝塔門（西南）那個節點，往上的樓梯在離入口最遠（走最多步）的節點。
 *
 *   floors[f]：{ id, floor, x, z（中心）, R, caps: [{ ax, az, bx, bz, hw }], nodes: [{ x, z, deg }], entry, exit }
 *   最上層另有 gate：魔王之門 { x, z, ry }（死路底端多挖一間前廳，門在前廳盡頭，exit 是門前的傳送點）
 *   throne：塔頂王座之間（長方形）{ id, x, z, hw 半寬, hl 半長, h 高, r（小地圖用）, entry, boss, exit,
 *     gate（南牆魔王之門內側的傳送點）, throneZ（王座台中心）, spiral（王座後方螺旋階梯的中心）, up（階梯口傳送點） }
 *   door：塔外大門的位置（按 E 進塔），outside：出塔後站的位置
 */
export function towerLayout() {
  if (cache) return cache;
  const rand = seeded(733);
  const floors = [];
  const gateA = TOWER_GATE_ANGLE;

  for (let f = 0; f < TI.floors; f++) {
    const ox = TI.x + f * TI.gap;
    const oz = TI.z;
    const nr = TI.rings;
    const ns = TI.sectors;
    const R = TI.R;
    // 節點：id 0 = 中央；其餘 1 + i * ns + j（第 i 圈第 j 個）
    const pts = [[ox, oz]];
    const ringR = (i) => (R - 14) * ((i + 1) / nr);
    const rot = rand() * Math.PI * 2;
    for (let i = 0; i < nr; i++) {
      for (let j = 0; j < ns; j++) {
        let a = rot + ((j + (i % 2) * 0.5 + (rand() - 0.5) * 0.5) / ns) * Math.PI * 2;
        let r = ringR(i) + (rand() - 0.5) * ((R - 14) / nr) * 0.45;
        if (i === nr - 1) r = Math.min(r, R - 16);
        pts.push([ox + Math.sin(a) * r, oz + Math.cos(a) * r]);
      }
    }
    const id = (i, j) => 1 + i * ns + (((j % ns) + ns) % ns);
    const nb = (k) => {
      if (k === 0) return Array.from({ length: ns }, (_, j) => id(0, j)).filter((_, j) => j % 3 === 0);
      const i = Math.floor((k - 1) / ns);
      const j = (k - 1) % ns;
      const out = [id(i, j - 1), id(i, j + 1)];
      if (i > 0) out.push(id(i - 1, j));
      else if (j % 3 === 0) out.push(0);
      if (i < nr - 1) out.push(id(i + 1, j));
      return out;
    };
    // 入口：外圈最靠近塔門方向的節點
    let entryN = id(nr - 1, 0);
    let best = Infinity;
    for (let j = 0; j < ns; j++) {
      const [x, z] = pts[id(nr - 1, j)];
      const a = Math.atan2(x - ox, z - oz);
      const d = Math.abs(Math.atan2(Math.sin(a - gateA), Math.cos(a - gateA)));
      if (d < best) {
        best = d;
        entryN = id(nr - 1, j);
      }
    }
    // 深度優先產生迷宮（記錄每個節點離入口幾步）
    const edges = [];
    const depth = new Map([[entryN, 0]]);
    const stack = [entryN];
    while (stack.length) {
      const k = stack[stack.length - 1];
      const next = nb(k).filter((n) => !depth.has(n));
      if (!next.length) {
        stack.pop();
        continue;
      }
      const n = next[Math.floor(rand() * next.length)];
      depth.set(n, depth.get(k) + 1);
      edges.push([k, n]);
      stack.push(n);
    }
    const has = (a, b) => edges.some((e) => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a));
    for (let k = 0, tries = 0; k < TI.loops && tries < 400; tries++) {
      const a = 1 + Math.floor(rand() * nr * ns);
      const list = nb(a);
      const b = list[Math.floor(rand() * list.length)];
      if (has(a, b)) continue;
      edges.push([a, b]);
      k++;
    }
    // 出口（往上的樓梯）：離入口最遠的節點
    let exitN = entryN;
    for (const [k, d] of depth) if (d > depth.get(exitN)) exitN = k;

    // 通道膠囊：每條從中間折一次
    const caps = [];
    for (const [a, b] of edges) {
      const [px, pz] = pts[a];
      const [qx, qz] = pts[b];
      const len = Math.hypot(qx - px, qz - pz) || 1;
      const k = (rand() - 0.5) * 2 * TI.bend;
      const mx = (px + qx) / 2 + (-(qz - pz) / len) * k;
      const mz = (pz + qz) / 2 + ((qx - px) / len) * k;
      const hw = TI.hw * (0.85 + rand() * 0.4);
      caps.push({ ax: px, az: pz, bx: mx, bz: mz, hw }, { ax: mx, az: mz, bx: qx, bz: qz, hw });
    }
    // 入口通道：從入口節點接到外牆（塔門那一側）
    const [ex, ez] = pts[entryN];
    const ea = Math.atan2(ex - ox, ez - oz);
    const door = [ox + Math.sin(ea) * (R - 4), oz + Math.cos(ea) * (R - 4)];
    caps.push({ ax: ex, az: ez, bx: door[0], bz: door[1], hw: TI.hw * 1.2 });

    const deg = new Map();
    for (const [a, b] of edges) {
      deg.set(a, (deg.get(a) || 0) + 1);
      deg.set(b, (deg.get(b) || 0) + 1);
    }
    const nodes = pts.map(([x, z], k) => ({ x, z, deg: deg.get(k) || 0, depth: depth.get(k) ?? 0 }));
    let exit = pts[exitN];
    let gate = null;
    if (f === TI.floors - 1) {
      // 最上層：死路底端往前挖一間前廳，盡頭是魔王之門
      const [qx, qz] = exit;
      const c = caps.find((c) => Math.hypot(c.bx - qx, c.bz - qz) < 0.5 || Math.hypot(c.ax - qx, c.az - qz) < 0.5);
      const [px, pz] = Math.hypot(c.bx - qx, c.bz - qz) < 0.5 ? [c.ax, c.az] : [c.bx, c.bz];
      const ry = Math.atan2(qx - px, qz - pz);
      const at = (d) => [qx + Math.sin(ry) * d, qz + Math.cos(ry) * d];
      const [hx, hz] = at(6);
      caps.push({ ax: qx, az: qz, bx: hx, bz: hz, hw: 6.5 });
      const [gx, gz] = at(11.6);
      gate = { x: gx, z: gz, ry, back: at(4) }; // back：從王座之間退出來時站的位置
      exit = at(9.4);
    }
    floors.push({ id: `tower${f + 1}`, floor: f + 1, x: ox, z: oz, R, caps, nodes, entry: door, exit, gate });
  }

  const tx = TI.x + TI.floors * TI.gap;
  const tz = TI.z;
  const hw = TI.throneW;
  const hl = TI.throneL;
  // 長方形大廳，南進北出：入口在南端（魔王之門內側），王座在北端
  const throne = {
    id: 'towerTop', x: tx, z: tz, hw, hl, h: TI.throneH, r: hl,
    entry: [tx, tz + hl - 8],
    gate: [tx, tz + hl - 3],
    boss: [tx, tz - 8],
    throneZ: tz - hl + 20,
    spiral: [tx, tz - hl + 7],
    up: [tx + 4.6, tz - hl + 12.4],
    exit: [tx - 12, tz - hl + 13],
  };

  // 塔外大門：和塔下小鎮的城門同一個方向
  const a = TOWER_GATE_ANGLE;
  const door = [TOWER.x + Math.sin(a) * (TOWER.radius + 0.6), TOWER.z + Math.cos(a) * (TOWER.radius + 0.6)];
  const outside = [TOWER.x + Math.sin(a) * (TOWER.radius + 5), TOWER.z + Math.cos(a) * (TOWER.radius + 5)];

  cache = { floors, throne, door, outside, doorAngle: a };
  return cache;
}

/** (x, z) 在高塔內部的哪一區（tower1..3 / towerTop），不在就回傳 null */
export function towerAreaAt(x, z) {
  const L = towerLayout();
  for (const f of L.floors) if (Math.hypot(x - f.x, z - f.z) < f.R + 6) return f.id;
  if (inThrone(x, z, 4)) return L.throne.id;
  return null;
}

/** (x, z) 在不在王座之間（長方形）裡，pad 往外放寬 */
export function inThrone(x, z, pad = 0) {
  const T = towerLayout().throne;
  return Math.abs(x - T.x) < T.hw + pad && Math.abs(z - T.z) < T.hl + pad;
}

/** 這一層裡 (x, z) 離最近通道邊緣多遠（負值 = 在通道裡），回傳 { d, cap } */
export function towerCapDist(floor, x, z) {
  let d = Infinity;
  let cap = null;
  for (const c of floor.caps) {
    const e = segDist(x, z, c) - c.hw;
    if (e < d) {
      d = e;
      cap = c;
    }
  }
  return { d, cap };
}
