import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, mesh } from '../../../world/core/materials.js';
import { part } from '../enemyParts.js';

/**
 * 「低多邊形卡通風」模型的共用工具（lowpoly/*.js 用：怪物已接進遊戲，人物還是樣品）。
 * 每個模型一個頂點色材質：零件由下往上漸亮、每一面再抖一點深淺，做出手繪感。
 */

const rand = seeded(23);

/** 替幾何體上色：下暗上亮＋每個三角面深淺微差 */
function paint(geo, hex, lo = 0.68, hi = 1.18) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const p = g.attributes.position;
  const base = new THREE.Color(hex);
  const colors = new Float32Array(p.count * 3);
  let jitter = 1;
  for (let i = 0; i < p.count; i++) {
    if (i % 3 === 0) jitter = 0.93 + rand() * 0.14;
    const t = (p.getY(i) - min.y) / (max.y - min.y || 1);
    const k = (lo + (hi - lo) * t) * jitter;
    colors.set([base.r * k, base.g * k, base.b * k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** 前後左右各有一個平面的八角形（人臉、方正的東西用） */
export const FLAT8 = [[0.62, 1], [1, 0.5], [1, -0.5], [0.62, -1], [-0.62, -1], [-1, -0.5], [-1, 0.5], [-0.62, 1]];

/** 由下往上疊幾圈多邊形，做出收窄、鼓起的曲面。rings：[y, 寬半徑, 深半徑, z 偏移] */
export function loft(rings, sides = 8) {
  const unit = Array.isArray(sides)
    ? sides
    : Array.from({ length: sides }, (_, i) => {
      const a = ((i + 0.5) / sides) * Math.PI * 2;
      return [Math.sin(a), Math.cos(a)];
    });
  const n = unit.length;
  const pts = rings.map(([y, rx, rz, z = 0]) => unit.map(([ux, uz]) => new THREE.Vector3(ux * rx, y, uz * rz + z)));
  const verts = [];
  const tri = (a, b, c) => verts.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  for (let r = 0; r < pts.length - 1; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri(pts[r][i], pts[r][j], pts[r + 1][j]);
      tri(pts[r][i], pts[r + 1][j], pts[r + 1][i]);
    }
  }
  const top = pts[pts.length - 1];
  for (let i = 1; i < n - 1; i++) {
    tri(pts[0][0], pts[0][i + 1], pts[0][i]);
    tri(top[0], top[i], top[i + 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return g;
}

/** 沿 Z 軸（由後往前）的曲面，四足動物身體用。rings：[z, 寬半徑, 高半徑, y 偏移] */
export function tube(rings, sides = 8) {
  const g = loft(rings.map(([z, rx, ry, y = 0]) => [z, rx, ry, -y]), sides);
  g.rotateX(Math.PI / 2);
  return g;
}

/** 在 Z-Y 平面畫輪廓再擠出厚度（斧刃、腰布用）。points：[z, y] */
export function slab(points, thick) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  g.translate(0, 0, -thick / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}

/** 不規則岩塊：依頂點座標推擠，接縫不會裂開 */
export function rock(rx, ry, rz, rough = 0.16) {
  const g = new THREE.DodecahedronGeometry(1, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + rough * Math.sin(x * 37 + y * 17 + z * 53);
    p.setXYZ(i, x * k * rx, y * k * ry, z * k * rz);
  }
  return g;
}

export const cone = (r, h, sides = 5) => new THREE.ConeGeometry(r, h, sides);
export const ball = (r) => new THREE.IcosahedronGeometry(r, 0);
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, sides = 6) => new THREE.CylinderGeometry(rt, rb, h, sides);
export const ring = (r, t, seg = 8, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 4, seg, arc);

export function createKit() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  const add = (parent, geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
    part(parent, paint(geo, color), mat, x, y, z, rx, ry, rz);
  const group = (parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(rx, ry, rz);
    parent.add(g);
    return g;
  };
  /**
   * 建完模型呼叫一次，減少繪製次數。
   * - 不給 animated：每個關節底下的零件併成一個網格（人物樣品用）。
   * - 給 animated（會被程式轉動的節點，如 body / head / legs / arms）：每個節點底下、
   *   到下一個動畫節點之前的所有網格（含不動的中間群組）依材質併成一個，位置換算成節點座標。
   *   skip 是不能併的網格（會單獨縮放或變色的，如紅光球、胸口水晶）。
   */
  const bake = (root, animated, skip = []) => {
    if (!animated) return bakeFlat(root);
    root.updateMatrixWorld(true);
    const nodes = new Set([root, ...animated]);
    const skipSet = new Set(skip);
    for (const node of nodes) {
      const found = [];
      const walk = (o) => {
        for (const c of o.children) {
          if (nodes.has(c)) continue;
          if (c.isMesh && !skipSet.has(c)) found.push(c);
          else if (!c.isMesh) walk(c);
          else walk(c);
        }
      };
      walk(node);
      const inv = node.matrixWorld.clone().invert();
      const byMat = new Map();
      for (const m of found) {
        if (!byMat.has(m.material)) byMat.set(m.material, []);
        byMat.get(m.material).push(m);
      }
      for (const [material, list] of byMat) {
        if (list.length < 2) continue;
        const geos = list.map((m) => {
          let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
          geo.applyMatrix4(inv.clone().multiply(m.matrixWorld));
          geo.deleteAttribute('uv');
          m.parent.remove(m);
          m.geometry.dispose();
          return geo;
        });
        const merged = material === mat ? mesh(mergeGeometries(geos), mat) : new THREE.Mesh(mergeGeometries(geos), material);
        node.add(merged);
        geos.forEach((geo) => geo.dispose());
      }
    }
  };
  const bakeFlat = (root) => {
    const groups = [];
    root.traverse((o) => groups.push(o));
    for (const g of groups) {
      const parts = g.children.filter((c) => c.isMesh && c.material === mat && !c.children.length);
      if (parts.length < 2) continue;
      const geos = parts.map((p) => {
        p.updateMatrix();
        const geo = p.geometry.clone().applyMatrix4(p.matrix);
        geo.deleteAttribute('uv');
        p.geometry.dispose();
        g.remove(p);
        return geo;
      });
      g.add(mesh(mergeGeometries(geos), mat));
      geos.forEach((geo) => geo.dispose());
    }
  };
  return { mat, add, group, bake };
}
