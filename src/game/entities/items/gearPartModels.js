import * as THREE from 'three';
import { charToon as toon, mesh, addOutline } from '../../world/core/materials.js';

/**
 * 頭、褲子、鞋子、手套、副手（盾）的小模型，外觀資料在 data/gearLooks.js › PART_LOOKS。
 * 目前用來拍背包縮圖（fx/ItemIcons.js），正面朝 +Z。輪廓優先：縮到 36 像素也要認得出是哪個部位。
 */

const shade = (color, k) => new THREE.Color(color).multiplyScalar(k);
const both = (material) => Object.assign(material, { side: THREE.DoubleSide });

/** 把 2D 輪廓擠成有圓角的厚片，前後置中 */
function slab(points, depth, material, { bevel = 0.03, smooth = false } = {}) {
  const v = points.map(([x, y]) => new THREE.Vector2(x, y));
  const shape = new THREE.Shape(smooth ? new THREE.SplineCurve([...v, v[0]]).getPoints(48).slice(0, -1) : v);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, curveSegments: 10, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3,
  });
  geo.translate(0, 0, -depth / 2);
  return mesh(geo, material);
}

const at = (m, x, y, z = 0) => (m.position.set(x, y, z), m);

/** 一圈毛邊（狼皮） */
function furRing(radius, color, count = 12) {
  const g = new THREE.Group();
  const mats = [toon(color), toon(shade(color, 0.82))];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const tuft = mesh(new THREE.SphereGeometry(radius * 0.36, 8, 6), mats[i % 2]);
    tuft.scale.y = 1.35;
    g.add(at(tuft, Math.cos(a) * radius, i % 2 ? -0.02 : 0.02, Math.sin(a) * radius));
  }
  return g;
}

function buildHead(g, look, { main, dark, trim }) {
  if (look.type === 'cap') {
    // 皮帽：圓頂、縫線、帽沿、兩側護耳
    const dome = mesh(new THREE.SphereGeometry(0.36, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), main);
    dome.scale.set(1, 1.05, 1);
    const band = at(mesh(new THREE.CylinderGeometry(0.375, 0.385, 0.12, 22), dark), 0, -0.03);
    const seam = mesh(new THREE.TorusGeometry(0.37, 0.018, 5, 20, Math.PI), trim);
    seam.rotation.y = Math.PI / 2;
    seam.scale.y = 1.05;
    const brim = at(mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.045, 22), dark), 0, -0.07, 0.17);
    const button = at(mesh(new THREE.SphereGeometry(0.05, 10, 8), trim), 0, 0.39);
    g.add(dome, band, seam, brim, button);
    for (const sx of [-1, 1]) {
      const flap = mesh(new THREE.CapsuleGeometry(0.1, 0.16, 4, 10), main);
      flap.scale.z = 1.25;
      flap.scale.x = 0.5;
      g.add(at(flap, sx * 0.35, -0.2, -0.02));
    }
    return;
  }
  // 金屬盔：圓頂＋護頰＋T 字開口（深色）＋中央稜脊與鑲邊
  const dome = at(mesh(new THREE.SphereGeometry(0.36, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), main), 0, 0.08);
  dome.scale.y = 1.05;
  const shell = at(mesh(new THREE.CylinderGeometry(0.36, 0.33, 0.44, 22), main), 0, -0.14);
  const brow = at(mesh(new THREE.TorusGeometry(0.362, 0.032, 6, 26), trim), 0, 0.08);
  brow.rotation.x = Math.PI / 2;
  const hem = at(mesh(new THREE.TorusGeometry(0.335, 0.032, 6, 26), trim), 0, -0.36);
  hem.rotation.x = Math.PI / 2;
  const hole = toon('#1c2230');
  const eyes = at(mesh(new THREE.BoxGeometry(0.44, 0.09, 0.14), hole), 0, -0.05, 0.3);
  const slit = at(mesh(new THREE.BoxGeometry(0.09, 0.28, 0.14), hole), 0, -0.2, 0.3);
  const ridge = at(mesh(new THREE.TorusGeometry(0.375, 0.035, 6, 20, Math.PI), trim), 0, 0.08);
  ridge.rotation.y = Math.PI / 2;
  ridge.scale.y = 1.08;
  g.add(dome, shell, brow, hem, eyes, slit, ridge);
}

const LEG = [[-0.3, 0.42], [0.3, 0.42], [0.36, -0.5], [0.09, -0.5], [0, 0.08], [-0.09, -0.5], [-0.36, -0.5]];

function buildLegs(g, look, { main, dark, trim }) {
  g.scale.y = 1.3; // 拉長，不然像短褲
  g.add(slab(LEG, 0.14, main, { bevel: 0.05 }));
  g.add(at(mesh(new THREE.BoxGeometry(0.74, 0.12, 0.3), dark), 0, 0.42)); // 腰帶
  g.add(at(mesh(new THREE.BoxGeometry(0.13, 0.15, 0.06), trim), 0, 0.42, 0.16)); // 帶扣
  for (const sx of [-1, 1]) {
    if (look.type === 'cloth') {
      const cuff = at(mesh(new THREE.BoxGeometry(0.38, 0.1, 0.28), trim), sx * 0.225, -0.5);
      const patch = at(mesh(new THREE.BoxGeometry(0.17, 0.17, 0.04), dark), sx * 0.2, -0.12, 0.125);
      patch.rotation.z = sx * 0.12;
      g.add(cuff, patch);
      continue;
    }
    // 護腿：護膝＋小腿甲片；鎖甲多幾道環紋
    const knee = at(mesh(new THREE.SphereGeometry(0.15, 14, 10), trim), sx * 0.2, -0.08, 0.1);
    knee.scale.z = 0.6;
    g.add(knee);
    if (look.type === 'mail') {
      for (const y of [0.24, 0.12, -0.27, -0.38, -0.49]) {
        const row = at(mesh(new THREE.BoxGeometry(0.27, 0.035, 0.03), dark), sx * (y > 0 ? 0.17 : 0.225), y, 0.125);
        row.userData.noOutline = true;
        g.add(row);
      }
    } else {
      const thigh = at(mesh(new THREE.BoxGeometry(0.25, 0.2, 0.08), dark), sx * 0.19, 0.2, 0.12);
      const shin = at(mesh(new THREE.BoxGeometry(0.25, 0.27, 0.09), dark), sx * 0.225, -0.37, 0.12);
      g.add(thigh, shin);
    }
  }
}

// 側面輪廓，鞋尖朝 +X
const BOOT = [[-0.2, 0.42], [0.12, 0.42], [0.1, 0.02], [0.22, -0.1], [0.42, -0.17], [0.48, -0.3], [-0.24, -0.3], [-0.2, -0.05]];
const SOLE = [[-0.27, -0.3], [0.52, -0.3], [0.5, -0.39], [0.02, -0.39], [-0.02, -0.36], [-0.06, -0.42], [-0.27, -0.42]];

function buildFeet(g, look, { main, dark, trim }) {
  // 兩隻一前一後錯開
  [[0.13, 0.1, -0.24], [-0.1, -0.08, 0.2]].forEach(([x, y, z]) => {
    const b = new THREE.Group();
    b.add(slab(BOOT, 0.18, main, { bevel: 0.045 }), slab(SOLE, 0.24, toon(look.sole || '#3a2a20'), { bevel: 0.02 }));
    if (look.type === 'fur') {
      const fur = at(furRing(0.17, look.trim), -0.04, 0.42);
      b.add(fur);
    } else {
      b.add(at(mesh(new THREE.BoxGeometry(0.44, 0.11, 0.32), trim), -0.04, 0.42)); // 靴口
    }
    if (look.type === 'plate') {
      // 鐵靴：鞋頭甲片、脛甲稜線、腳踝鉚釘
      const toe = at(mesh(new THREE.SphereGeometry(0.17, 14, 10), dark), 0.35, -0.22);
      toe.scale.set(1.15, 0.75, 0.95);
      const shin = at(mesh(new THREE.BoxGeometry(0.07, 0.34, 0.2), dark), 0.14, 0.2);
      const rivet = at(mesh(new THREE.SphereGeometry(0.05, 10, 8), trim), -0.04, -0.02, 0.14);
      b.add(toe, shin, rivet);
    } else {
      const strap = at(mesh(new THREE.BoxGeometry(0.38, 0.07, 0.31), dark), -0.03, 0.05);
      const buckle = at(mesh(new THREE.BoxGeometry(0.09, 0.11, 0.05), toon('#d8b45a')), -0.02, 0.05, 0.16);
      b.add(strap, buckle);
    }
    g.add(at(b, x, y, z));
  });
}

function buildHands(g, look, { main, dark, trim }) {
  // 一隻張開的左手套，手背朝前
  const palm = slab([[-0.2, -0.16], [0.18, -0.16], [0.23, 0.14], [-0.23, 0.14]], 0.12, main, { bevel: 0.05 });
  g.add(palm);
  [[-0.2, 0.22, 0.1], [-0.07, 0.28, 0.02], [0.07, 0.26, -0.05], [0.2, 0.18, -0.13]].forEach(([x, len, rz]) => {
    const f = new THREE.Group();
    f.add(at(mesh(new THREE.CapsuleGeometry(0.066, len, 4, 10), main), 0, len / 2));
    if (look.type === 'plate') {
      for (const k of [0.25, 0.8]) f.add(at(mesh(new THREE.BoxGeometry(0.13, 0.09, 0.07), dark), 0, len * k, 0.055));
    }
    f.rotation.z = rz;
    g.add(at(f, x, 0.17));
  });
  const thumb = at(mesh(new THREE.CapsuleGeometry(0.075, 0.2, 4, 10), main), 0.32, 0.04, 0.02);
  thumb.rotation.z = -0.75;
  g.add(thumb);

  const cuff = at(mesh(new THREE.CylinderGeometry(0.2, 0.29, 0.3, 18, 1, true), both(look.type === 'plate' ? main : dark)), 0, -0.34);
  cuff.scale.z = 0.7;
  g.add(cuff);
  if (look.type === 'fur') {
    const fur = at(furRing(0.24, look.trim), 0, -0.47);
    fur.scale.z = 0.75;
    g.add(fur);
  } else {
    const rim = at(mesh(new THREE.TorusGeometry(0.29, 0.035, 6, 22), trim), 0, -0.49);
    rim.rotation.x = Math.PI / 2;
    rim.scale.y = 0.7;
    g.add(rim);
  }
  if (look.type === 'plate') {
    g.add(slab([[-0.17, -0.12], [0.15, -0.12], [0.2, 0.08], [0, 0.15], [-0.2, 0.08]], 0.05, trim, { bevel: 0.02 }).translateZ(0.12));
  } else {
    const strap = at(mesh(new THREE.BoxGeometry(0.46, 0.07, 0.26), trim), 0, -0.2);
    g.add(strap);
  }
}

const KITE = [[0, 0.5], [0.3, 0.44], [0.37, 0.2], [0.3, -0.12], [0, -0.58], [-0.3, -0.12], [-0.37, 0.2], [-0.3, 0.44]];
const scaled = (pts, k) => pts.map(([x, y]) => [x * k, y * k]);

function buildOffhand(g, look, { main, dark, trim }) {
  if (look.type === 'kite') {
    // 鳶盾：金屬框、盾面、十字帶、中央盾心
    g.add(slab(KITE, 0.08, trim, { bevel: 0.03 }));
    g.add(slab(scaled(KITE, 0.86), 0.09, main, { bevel: 0.025 }).translateZ(0.05));
    g.add(at(mesh(new THREE.BoxGeometry(0.09, 0.84, 0.05), dark), 0, -0.02, 0.14));
    g.add(at(mesh(new THREE.BoxGeometry(0.58, 0.09, 0.05), dark), 0, 0.16, 0.14));
  } else {
    // 圓盾：木板拼成的盾面、鐵框、鉚釘
    const rim = mesh(new THREE.TorusGeometry(0.46, 0.055, 8, 32), trim);
    g.add(rim);
    const face = mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 32), main);
    face.rotation.x = Math.PI / 2;
    g.add(face);
    for (const x of [-0.27, -0.09, 0.09, 0.27]) {
      const gap = at(mesh(new THREE.BoxGeometry(0.022, 2 * Math.sqrt(0.43 ** 2 - x * x), 0.02), dark), x, 0, 0.045);
      gap.userData.noOutline = true;
      g.add(gap);
    }
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      g.add(at(mesh(new THREE.SphereGeometry(0.03, 8, 6), dark), Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.055));
    }
  }
  const boss = at(mesh(new THREE.SphereGeometry(0.14, 16, 12), trim), 0, look.type === 'kite' ? 0.16 : 0, look.type === 'kite' ? 0.15 : 0.05);
  boss.scale.z = 0.65;
  g.add(boss);
}

const BUILDERS = { head: buildHead, legs: buildLegs, feet: buildFeet, hands: buildHands, offhand: buildOffhand };

/** slot：head / legs / feet / hands / offhand；look 來自 data/gearLooks.js › partLookOf() */
export function buildGearPart(slot, look) {
  const g = new THREE.Group();
  BUILDERS[slot](g, look, { main: toon(look.color), dark: toon(shade(look.color, 0.68)), trim: toon(look.trim) });
  addOutline(g, 0.012);
  return g;
}
