import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bareQuad, bareCircle } from '../nature/grassMask.js';
import { heightAt } from '../nature/height.js';

/**
 * 建築積木組：把很多方塊、圓柱合併成「每種材質一個網格」，城鎮幾百棟房子也只要幾次繪製。
 * 每個零件可以加動漫描邊（反轉外殼，同樣合併成一個網格）。
 *
 *   const kit = new Kit();
 *   const M = kit.frame(x, z, rotY);        // 一棟房子的座標系
 *   kit.box(mat, w, h, d, M, px, py, pz);   // 在這個座標系裡放方塊（py 是方塊底部高度）
 *   kit.build(scene);
 */
const OUTLINE = new THREE.MeshBasicMaterial({ color: '#1c1620', side: THREE.BackSide });
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

const unit = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  cyl: (seg) => new THREE.CylinderGeometry(1, 1, 1, seg).translate(0, 0.5, 0),
  cone: (seg) => new THREE.ConeGeometry(1, 1, seg).translate(0, 0.5, 0),
};
/** 三角柱：沿 x 長 1，底寬 1（z 從 -0.5 到 0.5），頂點在 y = 1、z = 0。給山牆用 */
function prismGeometry() {
  const A = [-0.5, 0, -0.5], B = [-0.5, 0, 0.5], C = [-0.5, 1, 0];
  const D = [0.5, 0, -0.5], E = [0.5, 0, 0.5], F = [0.5, 1, 0];
  const tris = [
    [A, B, C], [D, F, E], // 兩端
    [B, E, F], [B, F, C], // 南斜面
    [A, C, F], [A, F, D], // 北斜面
    [A, D, E], [A, E, B], // 底
  ];
  const pos = [];
  const uv = [];
  for (const t of tris) for (const v of t) {
    pos.push(...v);
    uv.push(v[0] + 0.5, v[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
unit.prism = prismGeometry();

/** 貼地的方塊、圓柱底下不長草（world/nature/grassMask.js） */
function registerBare(geo, frame, x, y, z, sx, sz, ry) {
  const isBox = geo === unit.box;
  const isCyl = geo.parameters?.radialSegments !== undefined && geo.type === 'CylinderGeometry';
  if (!isBox && !isCyl) return;
  const base = new THREE.Vector3(x, y, z).applyMatrix4(frame);
  if (base.y - heightAt(base.x, base.z) > 0.35) return;
  if (isCyl) return bareCircle(base.x, base.z, Math.max(sx, sz));
  const c = Math.cos(ry), s = Math.sin(ry);
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
    const lx = (a * sx) / 2, lz = (b * sz) / 2;
    const v = new THREE.Vector3(x + lx * c + lz * s, 0, z - lx * s + lz * c).applyMatrix4(frame);
    return [v.x, v.z];
  });
  bareQuad(pts);
}

const cylCache = {};
const coneCache = {};

export class Kit {
  constructor({ outline = 0.06 } = {}) {
    this.parts = new Map(); // material → [geometry]
    this.hulls = [];
    this.outline = outline;
  }

  /** 一個局部座標系：位置 (x, y, z)、繞 Y 轉 ry */
  frame(x, z, ry = 0, y = 0) {
    return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(1, 1, 1));
  }

  /** 加入任意幾何體（已經是單位大小，用 sx sy sz 縮放；底部在 y = 0） */
  add(mat, geo, frame, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, outline = true) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    const world = new THREE.Matrix4().multiplyMatrices(frame || new THREE.Matrix4(), _m);
    const g = geo.clone().applyMatrix4(world);
    if (!rx && !rz && sx * sz >= 0.8) registerBare(geo, world, x, y, z, sx, sz, ry);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    if (outline && this.outline) {
      // 外殼：每個軸各放大 2 × 描邊粗細，以零件中心為準
      const t = this.outline;
      const k = (v) => (v + t * 2) / v;
      _m.compose(_p.set(x, y - t, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx * k(sx), sy * k(sy), sz * k(sz)));
      const hw = new THREE.Matrix4().multiplyMatrices(frame || new THREE.Matrix4(), _m);
      const h = geo.clone().applyMatrix4(hw);
      h.deleteAttribute('uv');
      this.hulls.push(h);
    }
    return this;
  }

  box(mat, w, h, d, frame, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, outline = true) {
    return this.add(mat, unit.box, frame, x, y, z, w, h, d, rx, ry, rz, outline);
  }

  /** 三角柱：x 方向長 w、底寬 d、高 h（頂點在中線） */
  prism(mat, w, h, d, frame, x = 0, y = 0, z = 0, ry = 0, outline = true) {
    return this.add(mat, unit.prism, frame, x, y, z, w, h, d, 0, ry, 0, outline);
  }

  /** 圓柱：r 半徑、h 高、seg 邊數 */
  cyl(mat, r, h, frame, x = 0, y = 0, z = 0, seg = 8, outline = true, rTop = null) {
    const key = `${seg}:${rTop === null ? 1 : (rTop / r).toFixed(2)}`;
    if (!cylCache[key]) cylCache[key] = rTop === null ? unit.cyl(seg) : new THREE.CylinderGeometry(rTop / r, 1, 1, seg).translate(0, 0.5, 0);
    return this.add(mat, cylCache[key], frame, x, y, z, r, h, r, 0, 0, 0, outline);
  }

  cone(mat, r, h, frame, x = 0, y = 0, z = 0, seg = 8, outline = true) {
    if (!coneCache[seg]) coneCache[seg] = unit.cone(seg);
    return this.add(mat, coneCache[seg], frame, x, y, z, r, h, r, 0, 0, 0, outline);
  }

  /** 合併成網格加進場景，回傳 Group */
  build(scene, { cast = true, receive = true } = {}) {
    const group = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const geo = mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = cast;
      m.receiveShadow = receive;
      group.add(m);
    }
    if (this.hulls.length) {
      const hull = new THREE.Mesh(mergeGeometries(this.hulls.map((g) => (g.index ? g.toNonIndexed() : g))), OUTLINE);
      hull.userData.outline = true;
      group.add(hull);
    }
    scene.add(group);
    this.parts.clear();
    this.hulls = [];
    return group;
  }
}

/** 把局部座標系裡的點換成世界座標 [x, z] */
export function local(frame, x, z) {
  const v = new THREE.Vector3(x, 0, z).applyMatrix4(frame);
  return [v.x, v.z];
}

/** 一個矩形（局部座標中心 (x, z)、寬 w、深 d）變成一條碰撞線段（沿長邊，半徑 = 短邊一半；box: true 讓碰撞用直角方框，轉角不會被切掉） */
export function rectCollider(frame, x, z, w, d, h) {
  if (w >= d) {
    const [ax, az] = local(frame, x - w / 2 + d / 2, z);
    const [bx, bz] = local(frame, x + w / 2 - d / 2, z);
    return { ax, az, bx, bz, r: d / 2, h, box: true };
  }
  const [ax, az] = local(frame, x, z - d / 2 + w / 2);
  const [bx, bz] = local(frame, x, z + d / 2 - w / 2);
  return { ax, az, bx, bz, r: w / 2, h, box: true };
}
