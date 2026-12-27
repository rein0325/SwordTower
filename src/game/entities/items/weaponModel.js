import * as THREE from 'three';
import { charToon as toon, mesh, addOutline } from '../../world/core/materials.js';
import { METALS, BLADES, GRIPS } from '../../../data/weaponLooks.js';

/**
 * 依外觀資料（data/weaponLooks.js 的 look）組裝單手劍。
 * 座標與手的關係：握柄在原點附近（y = -0.08 ～ 0.14），劍身往 -Y 延伸，劍面在 XY 平面。
 * 手上的武器不發光、不冒粒子：材質全部沒有 emissive。
 */
const GUARD_Y = -0.09;
const BLADE_TOP = -0.11;
const THICK = 0.016;

/** 劍身輪廓：回傳 THREE.Shape（x 為寬、y 往下為負） */
function bladeShape(type, L, w) {
  const s = new THREE.Shape();
  const pts = [];
  const tip = 0.16;
  switch (type) {
    case 'broad':
      pts.push([-w, 0], [-w * 0.85, -L + tip], [0, -L], [w * 0.85, -L + tip], [w, 0]);
      break;
    case 'rapier':
      pts.push([-w, 0], [-w * 0.8, -L + 0.12], [0, -L], [w * 0.8, -L + 0.12], [w, 0]);
      break;
    case 'saber': {
      // 刀身往一側彎：兩側邊緣都跟著同一條弧線偏移
      const n = 10;
      const bend = (t) => 0.11 * t * t;
      for (let i = 0; i <= n; i++) pts.push([-w + bend(i / n), -(L - tip) * (i / n)]);
      pts.push([bend(1) + w * 0.6, -L]);
      for (let i = n; i >= 0; i--) pts.push([w * (i === n ? 0.5 : 1) + bend(i / n), -(L - tip) * (i / n)]);
      break;
    }
    case 'leaf': {
      const n = 10;
      const half = (t) => w * (0.75 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.1)));
      for (let i = 0; i <= n; i++) pts.push([-half(i / n), -(L - tip) * (i / n)]);
      pts.push([0, -L]);
      for (let i = n; i >= 0; i--) pts.push([half(i / n), -(L - tip) * (i / n)]);
      break;
    }
    case 'serrated': {
      pts.push([-w, 0], [-w, -L + tip], [0, -L]);
      // 右側鋸齒
      const teeth = 8;
      const span = L - tip - 0.06;
      for (let i = teeth; i >= 0; i--) {
        const y = -0.06 - (span * i) / teeth;
        pts.push([w, y], [w + 0.022, y + span / teeth / 2]);
      }
      pts.push([w, 0]);
      break;
    }
    case 'forked':
      pts.push([-w, 0], [-w, -L + 0.1], [-w * 0.55, -L], [0, -L + 0.17], [w * 0.55, -L], [w, -L + 0.1], [w, 0]);
      break;
    case 'crystal': {
      // 稜角分明的結晶：寬窄交錯
      const widths = [1, 0.75, 1.15, 0.7, 1.05, 0.6];
      const n = widths.length;
      for (let i = 0; i < n; i++) pts.push([-w * widths[i], -((L - tip) * i) / (n - 1)]);
      pts.push([0, -L]);
      for (let i = n - 1; i >= 0; i--) pts.push([w * widths[i] * 0.9, -((L - tip) * i) / (n - 1) - 0.03]);
      break;
    }
    default: // straight
      pts.push([-w, 0], [-w, -L + tip], [0, -L], [w, -L + tip], [w, 0]);
  }
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

export function buildBlade(look, metal) {
  const def = BLADES[look.blade] || BLADES.straight;
  const geo = new THREE.ExtrudeGeometry(bladeShape(look.blade, def.length, def.width), {
    depth: THICK,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -THICK / 2);
  const mat = toon(metal.blade, metal.translucent ? { transparent: true, opacity: 0.82 } : {});
  const blade = mesh(geo, mat);
  blade.position.y = BLADE_TOP;
  const parts = [blade];
  if (look.fuller && look.blade !== 'crystal') {
    // 血槽：劍身中央較深的細溝
    const fuller = mesh(
      new THREE.BoxGeometry(def.width * 0.38, def.length * 0.62, THICK + 0.016),
      toon(new THREE.Color(metal.blade).multiplyScalar(0.62))
    );
    fuller.userData.noOutline = true;
    fuller.position.set(look.blade === 'saber' ? 0.02 : 0, BLADE_TOP - def.length * 0.36, 0);
    parts.push(fuller);
  }
  return { parts, length: def.length };
}

export function buildGuard(type, mat) {
  switch (type) {
    case 'collar': {
      const c = mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.06, 10), mat);
      c.position.y = GUARD_Y;
      return [c];
    }
    case 'disc': {
      const d = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 16), mat);
      d.position.y = GUARD_Y;
      return [d];
    }
    case 'crescent': {
      // 彎月：拱形往劍身方向彎下
      const arc = mesh(new THREE.TorusGeometry(0.13, 0.022, 6, 16, Math.PI), mat);
      arc.position.y = GUARD_Y - 0.1;
      const hub = mesh(new THREE.BoxGeometry(0.08, 0.05, 0.06), mat);
      hub.position.y = GUARD_Y;
      return [arc, hub];
    }
    case 'wing': {
      const out = [];
      const hub = mesh(new THREE.BoxGeometry(0.09, 0.055, 0.07), mat);
      hub.position.y = GUARD_Y;
      out.push(hub);
      for (const sx of [-1, 1]) {
        const s = new THREE.Shape();
        s.moveTo(0, 0);
        s.lineTo(0.17, 0.09);
        s.lineTo(0.13, 0.02);
        s.lineTo(0.16, -0.01);
        s.lineTo(0.03, -0.035);
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false });
        geo.translate(0, 0, -0.0175);
        const wing = mesh(geo, mat);
        wing.scale.x = sx;
        wing.position.set(sx * 0.03, GUARD_Y, 0);
        out.push(wing);
      }
      return out;
    }
    default: {
      // cross
      const c = mesh(new THREE.BoxGeometry(0.28, 0.05, 0.07), mat);
      c.position.y = GUARD_Y;
      return [c];
    }
  }
}

export function buildGrip(type, fittingMat) {
  const def = GRIPS[type] || GRIPS.leather;
  const mat = def.color ? toon(def.color) : fittingMat;
  const grip = mesh(new THREE.CylinderGeometry(0.027, 0.03, 0.22, 10), mat);
  grip.position.y = 0.03;
  const out = [grip];
  if (type !== 'wood') {
    // 纏繞的環紋
    const ringMat = toon(new THREE.Color(def.color || '#888888').multiplyScalar(0.6));
    for (let i = 0; i < 3; i++) {
      const ring = mesh(new THREE.TorusGeometry(0.03, 0.006, 4, 12), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.04 + i * 0.07;
      ring.userData.noOutline = true;
      out.push(ring);
    }
  }
  return out;
}

export function buildPommel(look, mat) {
  const y = 0.155;
  switch (look.pommel) {
    case 'spike': {
      const c = mesh(new THREE.ConeGeometry(0.04, 0.11, 6), mat);
      c.position.y = y + 0.03;
      return [c];
    }
    case 'ring': {
      const r = mesh(new THREE.TorusGeometry(0.038, 0.012, 6, 14), mat);
      r.position.y = y + 0.025;
      return [r];
    }
    case 'gem': {
      const cup = mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.04, 8), mat);
      cup.position.y = y - 0.01;
      const gem = mesh(new THREE.OctahedronGeometry(0.045, 0), toon(look.gem || '#5fb0ff'));
      gem.scale.y = 1.3;
      gem.position.y = y + 0.04;
      return [cup, gem];
    }
    default: {
      const b = mesh(new THREE.SphereGeometry(0.042, 10, 8), mat);
      b.position.y = y;
      return [b];
    }
  }
}

/** 組裝武器，回傳 { group, tipY }；tipY 是劍尖的 y，給刀光標記用 */
export function buildWeapon(look) {
  const metal = METALS[look.metal] || METALS.iron;
  const fittingMat = toon(look.gilded ? '#d9b24a' : metal.fitting);
  const group = new THREE.Group();
  const blade = buildBlade(look, metal);
  group.add(...blade.parts, ...buildGuard(look.guard, fittingMat), ...buildGrip(look.grip, fittingMat), ...buildPommel(look, fittingMat));
  addOutline(group, 0.008);
  return { group, tipY: BLADE_TOP - blade.length };
}

/** 釋放武器模型的幾何體與材質（描邊材質是共用的，不釋放） */
export function disposeWeapon(group) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.userData.outline) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
}
