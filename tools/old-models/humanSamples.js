import * as THREE from 'three';
import { addOutline } from '../../src/game/world/core/materials.js';
import { buildWeapon } from '../../src/game/entities/items/weaponModel.js';
import { WEAPON_BASE_LOOKS } from '../../src/data/weaponLooks.js';
import { createKit, FLAT8, loft, slab, cone, ball, box, cyl, ring } from '../../src/game/entities/enemies/lowpoly/kit.js';

/**
 * 人物新造型樣品（玩家、NPC、警衛），面向 +Z，腳底 y = 0，身高約 2。右手在 -X，和現行人物相同。
 * opts：style（'swordsman' | 'guide' | 'alchemist' | 'smith'）、coat、coatDark、pants、hair、skin、eyes、
 *       extra（'cloak' 情報商 | 'beret' 公會接待）、guard（'start' | 'tower' | 'mine'）、sword。
 */
export function buildHumanSample(opts = {}) {
  const { mat, add, group, bake } = createKit();
  const style = opts.style || 'swordsman';
  const C = {
    coat: opts.coat || '#2f6b94', coatDark: opts.coatDark || '#24506f', pants: opts.pants || '#3b3a48',
    skin: opts.skin || '#f6cfa8', hair: opts.hair || '#6a4630', eyes: opts.eyes || '#2a2340',
    leather: '#6b4a2c', boot: '#3a2c24', steel: '#b9c2cf', brass: '#d9b24a', white: '#f1efe6', wood: '#6b4a2c',
  };
  const guard = opts.guard;
  const slim = style === 'guide';
  const w = slim ? 0.88 : style === 'smith' ? 1.16 : 1; // 身板寬度
  const P = 0.9; // 身體旋轉中心高度
  const root = new THREE.Group();
  const body = group(root, 0, P, 0);

  // ── 腿：大腿、小腿、長靴 ──
  const legs = [];
  const knees = [];
  for (const sx of [-1, 1]) {
    const leg = group(body, sx * 0.105, 0.86 - P, 0, -0.04, 0, sx * 0.035);
    add(leg, loft([[-0.42, 0.065, 0.075], [-0.14, 0.092, 0.1], [0.04, 0.09, 0.1]]), C.pants);
    const knee = group(leg, 0, -0.41, 0, 0.08);
    add(knee, loft([[-0.3, 0.055, 0.062], [-0.1, 0.078, 0.085], [0.02, 0.064, 0.074]]), C.pants);
    add(knee, loft([[-0.38, 0.078, 0.09, 0.005], [-0.18, 0.095, 0.1], [-0.15, 0.1, 0.105]]), C.boot);
    add(knee, loft([[-0.45, 0.088, 0.16, 0.05], [-0.4, 0.085, 0.13, 0.035], [-0.34, 0.068, 0.085]]), C.boot);
    legs.push(leg);
    knees.push(knee);
  }

  // ── 身體 ──
  const Y = (v) => v - P;
  add(body, loft([[Y(0.84), 0.16 * w, 0.115], [Y(0.96), 0.155 * w, 0.11], [Y(1.06), 0.145 * w, 0.105]]), C.pants);
  add(body, loft([[Y(0.98), 0.158 * w, 0.118], [Y(1.1), 0.165 * w, 0.122], [Y(1.3), 0.23 * w, 0.15], [Y(1.42), 0.225 * w, 0.13], [Y(1.5), 0.09, 0.075]], 10), C.coat);
  add(body, loft([[Y(0.95), 0.172 * w, 0.132], [Y(1.02), 0.172 * w, 0.132]], 10), C.leather);
  add(body, box(0.07, 0.065, 0.03), C.brass, 0, Y(0.985), 0.136);
  add(body, cyl(0.062, 0.072, 0.1, 8), C.skin, 0, Y(1.53), 0);

  // ── 頭與臉 ──
  const head = group(body, 0, Y(1.75), 0);
  add(head, loft([[-0.21, 0.085, 0.08, 0.055], [-0.14, 0.185, 0.165, 0.012], [0.05, 0.215, 0.19], [0.17, 0.195, 0.175], [0.22, 0.11, 0.1]], FLAT8), C.skin);
  const flat = (color) => new THREE.MeshBasicMaterial({ color });
  const face = group(head, 0, 0, 0.196);
  const iris = flat(C.eyes), white = flat('#ffffff'), brow = flat(new THREE.Color(C.hair).multiplyScalar(0.5));
  const mood = style === 'smith' ? 0.3 : style === 'swordsman' ? 0.15 : 0;
  const plane = (geo, m, x, y, z = 0, rz = 0) => {
    const p = new THREE.Mesh(geo, m);
    p.position.set(x, y, z);
    p.rotation.z = rz;
    face.add(p);
    return p;
  };
  for (const sx of [-1, 1]) {
    plane(new THREE.CircleGeometry(0.043, 8), iris, sx * 0.082, -0.015).scale.set(0.75, 1.15, 1);
    plane(new THREE.CircleGeometry(0.013, 6), white, sx * 0.082 + 0.012, 0.01, 0.001);
    plane(new THREE.PlaneGeometry(0.075, slim ? 0.012 : 0.018), iris, sx * 0.082, 0.036, 0.002, sx * mood * 0.6);
    plane(new THREE.PlaneGeometry(0.08, 0.017), brow, sx * 0.084, 0.078, 0.002, sx * mood);
  }
  plane(new THREE.PlaneGeometry(0.05, 0.012), brow, 0, -0.108);
  add(head, cone(0.02, 0.045, 4), C.skin, 0, -0.055, 0.2, Math.PI / 2);
  for (const sx of [-1, 1]) add(head, ball(0.04), C.skin, sx * 0.212, -0.02, 0);

  // ── 頭髮與頭上的東西 ──
  const lock = (x, y, z, r, h, rz = 0, rx = Math.PI) => add(head, cone(r, h, 4), C.hair, x, y, z, rx, 0, rz);
  const cap = () => {
    add(head, loft([[0.09, 0.232, 0.205, -0.012], [0.19, 0.222, 0.2, -0.008], [0.27, 0.12, 0.11, -0.02]], FLAT8), C.hair);
    add(head, loft([[-0.14, 0.17, 0.07, -0.15], [0.02, 0.232, 0.11, -0.13], [0.1, 0.232, 0.12, -0.11]], 8), C.hair);
  };
  const helmet = guard && { start: '#a3afbd', tower: '#5a6682', mine: '#d8a838' }[guard];
  if (guard) {
    add(head, loft([[-0.05, 0.225, 0.13, -0.09], [0.1, 0.232, 0.13, -0.09]], 8), C.hair);
  } else if (style === 'smith') {
    add(head, loft([[0.07, 0.232, 0.208], [0.15, 0.22, 0.198]], FLAT8), '#9a3a2a');
    add(head, loft([[0.15, 0.205, 0.185], [0.23, 0.11, 0.1]], FLAT8), C.hair);
    add(head, slab([[0, 0.02], [-0.16, -0.12], [-0.06, 0.04]], 0.05), '#9a3a2a', 0, 0.1, -0.2);
  } else if (style === 'alchemist') {
    cap();
    for (const sx of [-1, 1]) lock(sx * 0.12, 0.09, 0.19, 0.07, 0.14, sx * -0.4);
  } else {
    cap();
    for (const [x, rz, h] of [[-0.14, 0.45, 0.17], [-0.04, 0.12, 0.13], [0.06, -0.25, 0.16], [0.15, -0.55, 0.14]]) lock(x, 0.135, 0.19, 0.068, h, rz);
    for (const sx of [-1, 1]) lock(sx * 0.21, 0.0, 0.09, 0.06, slim ? 0.34 : 0.2, sx * 0.08);
    if (slim && !opts.extra) {
      // 高馬尾
      add(head, ring(0.055, 0.022), '#a8413a', 0, 0.2, -0.22, -0.7);
      add(head, loft([[-0.34, 0.012, 0.012, -0.36], [-0.12, 0.09, 0.08, -0.34], [0.08, 0.085, 0.08, -0.3], [0.2, 0.04, 0.04, -0.22]], 7), C.hair);
    } else if (slim) {
      add(head, loft([[-0.3, 0.19, 0.06, -0.14], [-0.05, 0.235, 0.1, -0.13]], 8), C.hair);
    } else {
      for (const [x, z, rx, rz] of [[-0.13, -0.02, -0.5, 0.9], [0, -0.06, -0.7, 0], [0.13, -0.02, -0.5, -0.9], [0.03, 0.06, -0.1, -0.35]]) lock(x, 0.27, z, 0.08, 0.17, rz, rx);
    }
  }
  if (style === 'smith' && (!guard || opts.beard)) {
    add(head, loft([[-0.35, 0.03, 0.03, 0.15], [-0.22, 0.13, 0.08, 0.13], [-0.13, 0.19, 0.075, 0.1]], 8), C.hair);
    for (const sx of [-1, 1]) add(head, cone(0.035, 0.13, 4), C.hair, sx * 0.055, -0.095, 0.2, 0, 0, sx * 2.1);
  }

  // ── 手臂 ──
  const sleeve = guard === 'tower' ? C.coatDark : C.coat;
  const arms = [1, -1].map((sx) => {
    const arm = group(body, sx * 0.27 * w, Y(1.42), 0, 0, 0, sx * 0.09);
    add(arm, ball(0.092), sleeve);
    add(arm, loft([[-0.28, 0.052, 0.056], [-0.1, 0.072, 0.075], [0.03, 0.07, 0.072]]), sleeve);
    const elbow = group(arm, 0, -0.27, 0, -0.18);
    add(elbow, loft([[-0.25, 0.04, 0.044], [-0.08, 0.064, 0.066], [0.02, 0.05, 0.052]]), sleeve);
    add(elbow, loft([[-0.25, 0.055, 0.06], [-0.13, 0.072, 0.074]]), guard ? C.steel : C.leather);
    add(elbow, loft([[-0.35, 0.03, 0.05], [-0.3, 0.048, 0.064], [-0.24, 0.036, 0.042]]), C.skin);
    return { arm, elbow };
  });
  const [{ arm: leftArm, elbow: elbowL }, { arm: rightArm, elbow: elbowR }] = arms;
  rightArm.rotation.order = 'YXZ';

  // ── 服裝配件 ──
  const skirt = (top, bottom, rTop, rBot, color) => add(body, loft([[Y(bottom), rBot * w, rBot * 0.72], [Y(top), rTop * w, rTop * 0.76]], 10), color);
  if (guard) {
    add(body, loft([[Y(1.08), 0.182, 0.14], [Y(1.3), 0.248, 0.168], [Y(1.43), 0.235, 0.145]], 10), guard === 'mine' ? '#7a5a3a' : helmet);
    skirt(0.97, 0.7, 0.18, 0.23, guard === 'tower' ? C.white : C.coatDark);
    if (guard !== 'mine') {
      for (const sx of [-1, 1]) add(body, loft([[-0.06, 0.13, 0.13], [0.03, 0.11, 0.11], [0.08, 0.05, 0.05]], 8), helmet, sx * 0.29, Y(1.44), 0, 0, 0, sx * -0.35);
    }
    if (guard === 'tower') {
      for (const zf of [0.178, -0.178]) add(body, slab([[-0.11, 0.34], [0.11, 0.34], [0.14, -0.22], [0, -0.32], [-0.14, -0.22]], 0.015), C.white, 0, Y(1.02), zf, 0, Math.PI / 2);
      add(body, new THREE.OctahedronGeometry(0.06), C.brass, 0, Y(1.24), 0.19);
    } else if (guard === 'start') {
      add(body, new THREE.OctahedronGeometry(0.06), '#3b5f9a', 0, Y(1.27), 0.17);
    }
    buildHelm();
    buildGuardArms();
  } else if (style === 'swordsman') {
    // 左肩甲、斜背帶、分岔的長衣擺
    add(body, loft([[-0.05, 0.13, 0.13], [0.04, 0.11, 0.11], [0.09, 0.05, 0.05]], 8), C.steel, 0.3, Y(1.44), 0, 0, 0, -0.35);
    add(body, box(0.055, 0.56, 0.03), C.leather, 0, Y(1.23), 0.15, -0.05, 0, 0.62);
    add(body, box(0.055, 0.56, 0.03), C.leather, 0, Y(1.23), -0.145, 0.05, 0, -0.62);
    for (const sx of [-1, 1]) add(body, slab([[-0.075, 0], [0.075, 0], [0.11, -0.34], [-0.04, -0.28]], 0.025), C.coatDark, sx * 0.085, Y(0.96), 0.125, -0.12, sx * Math.PI / 2);
    add(body, slab([[-0.16, 0], [0.16, 0], [0.22, -0.42], [0, -0.34], [-0.22, -0.42]], 0.025), C.coatDark, 0, Y(0.97), -0.135, 0.18, Math.PI / 2);
    add(body, loft([[Y(1.44), 0.15, 0.12], [Y(1.54), 0.11, 0.1]], 8), '#a8413a'); // 圍巾
  } else if (style === 'guide') {
    skirt(0.99, 0.62, 0.165, 0.3, C.coatDark);
    skirt(0.66, 0.6, 0.29, 0.31, C.white);
    add(body, box(0.14, 0.15, 0.08), C.leather, -0.2, Y(0.86), 0.11, 0, -0.4);
    add(body, box(0.03, 0.66, 0.02), C.leather, -0.01, Y(1.18), 0.158, -0.04, 0, -0.55);
    if (opts.extra === 'cloak') {
      // 情報商：兜帽短披風
      add(body, loft([[Y(1.14), 0.31, 0.2, -0.04], [Y(1.4), 0.3, 0.17, -0.02], [Y(1.53), 0.1, 0.1]], 10), '#3a3040');
      add(head, loft([[-0.2, 0.2, 0.08, -0.2], [0.05, 0.27, 0.16, -0.12], [0.2, 0.26, 0.21, -0.04], [0.3, 0.13, 0.13, -0.06]], 9), '#3a3040');
      add(body, new THREE.OctahedronGeometry(0.045), C.brass, 0, Y(1.37), 0.2);
    } else {
      add(body, loft([[Y(1.33), 0.27, 0.18], [Y(1.47), 0.2, 0.13], [Y(1.53), 0.09, 0.09]], 10), C.white);
      add(body, ball(0.04), '#a8413a', 0, Y(1.38), 0.17);
    }
    if (opts.extra === 'beret') {
      // 公會接待：扁帽＋領結
      add(head, loft([[0.2, 0.2, 0.19], [0.25, 0.28, 0.26], [0.31, 0.17, 0.16]], 10), '#2e3a5a', 0.02, 0.02, -0.02, -0.12, 0, -0.14);
      add(head, ball(0.035), C.brass, 0.17, 0.27, 0.13);
      for (const sx of [-1, 1]) add(body, cone(0.045, 0.11, 4), '#a8413a', sx * 0.055, Y(1.36), 0.19, 0, 0, sx * Math.PI / 2);
    }
  } else if (style === 'alchemist') {
    skirt(1.0, 0.3, 0.165, 0.3, C.coatDark);
    add(body, box(0.09, 0.66, 0.02), C.brass, 0, Y(0.66), 0.19, -0.16);
    // 兜帽垂在背後、腰間一排藥瓶
    add(body, loft([[Y(1.2), 0.06, 0.03, -0.19], [Y(1.42), 0.2, 0.11, -0.13], [Y(1.53), 0.15, 0.09, -0.07]], 8), C.coatDark);
    ['#e0506a', '#4ac0e0', '#8ad04a'].forEach((c, i) => {
      const x = -0.12 + i * 0.12;
      add(body, ball(0.045), c, x, Y(0.9), 0.17);
      add(body, cyl(0.016, 0.02, 0.05, 6), '#c9a67a', x, Y(0.95), 0.17);
    });
    for (const sx of [-1, 1]) add(head, ring(0.052, 0.008, 10), C.brass, sx * 0.082, -0.015, 0.205); // 圓眼鏡
    add(head, box(0.055, 0.008, 0.008), C.brass, 0, -0.005, 0.205);
  } else if (style === 'smith') {
    add(body, slab([[-0.14, 0.3], [0.14, 0.3], [0.19, -0.34], [-0.19, -0.34]], 0.02), '#4a4440', 0, Y(1.0), 0.158 * w, -0.04, Math.PI / 2);
    for (const sx of [-1, 1]) add(body, box(0.035, 0.22, 0.02), '#4a4440', sx * 0.11, Y(1.37), 0.155, -0.15, 0, sx * -0.2);
    add(elbowR, loft([[-0.02, 0.07, 0.072], [0.04, 0.07, 0.072]]), C.white);
    add(elbowL, loft([[-0.02, 0.07, 0.072], [0.04, 0.07, 0.072]]), C.white);
  }

  function buildHelm() {
    const trim = { start: '#4c525e', tower: '#c9a64a', mine: '#6b4a2c' }[guard];
    add(head, loft([[0.07, 0.245, 0.222], [0.2, 0.225, 0.205], [0.3, 0.12, 0.11]], FLAT8), helmet);
    add(head, loft([[0.065, 0.255, 0.232], [0.1, 0.255, 0.232]], FLAT8), trim);
    if (guard === 'start') {
      for (const sx of [-1, 1]) add(head, box(0.05, 0.2, 0.14), helmet, sx * 0.225, -0.04, 0.02);
      add(head, box(0.038, 0.14, 0.03), helmet, 0, 0.02, 0.222);
      add(head, slab([[-0.2, 0], [0.12, 0], [0.04, 0.14], [-0.14, 0.16], [-0.3, 0.04]], 0.06), '#a8413a', 0, 0.27, 0);
    } else if (guard === 'tower') {
      add(head, loft([[0.08, 0.34, 0.32], [0.12, 0.25, 0.23]], 10), helmet);
      add(head, cone(0.05, 0.18, 6), trim, 0, 0.36, 0);
    } else {
      add(head, box(0.11, 0.09, 0.06), trim, 0, 0.17, 0.215);
      add(head, ball(0.038), '#fff6c8', 0, 0.17, 0.255);
    }
  }

  function buildGuardArms() {
    // 長柄武器直立在右手邊，盾掛左臂
    const pole = group(root, -0.45, 0, 0.14);
    const len = guard === 'mine' ? 2.0 : 2.6;
    add(pole, loft([[0, 0.028, 0.028], [len, 0.028, 0.028]], 6), C.wood);
    if (guard === 'start') {
      add(pole, cone(0.075, 0.36, 4), C.steel, 0, len + 0.17, 0).scale.z = 0.4;
      add(pole, slab([[0, 0], [0.26, -0.05], [0.2, -0.13], [0.27, -0.21], [0, -0.2]], 0.012), '#3b5f9a', 0, len - 0.06, 0);
    } else if (guard === 'tower') {
      add(pole, cone(0.045, 0.45, 4), C.steel, 0, len + 0.2, 0);
      add(pole, slab([[0.02, 0.18], [0.2, 0.26], [0.27, 0.04], [0.2, -0.2], [0.02, -0.1]], 0.03), C.steel, 0, len - 0.18, 0);
      add(pole, slab([[-0.02, 0.06], [-0.2, 0], [-0.02, -0.04]], 0.028), C.steel, 0, len - 0.16, 0);
      add(pole, cyl(0.05, 0.05, 0.08, 6), C.brass, 0, len - 0.42, 0);
    } else {
      add(pole, box(0.19, 0.2, 0.3), '#5c5c66', 0, len, 0);
      for (const zf of [-0.18, 0.18]) add(pole, box(0.21, 0.22, 0.07), '#3f3f48', 0, len, zf);
    }
    if (guard !== 'tower') {
      const shield = group(elbowL, 0.11, -0.14, 0.04, 0.15, 1.0, 0);
      if (guard === 'start') {
        add(shield, slab([[-0.24, 0.3], [0.24, 0.3], [0.22, -0.06], [0, -0.38], [-0.22, -0.06]], 0.05), '#3b5f9a', 0, 0, 0, 0, Math.PI / 2);
        add(shield, new THREE.OctahedronGeometry(0.1), C.brass, 0, 0.04, 0.035).scale.z = 0.4;
      } else {
        add(shield, cyl(0.28, 0.28, 0.05, 9), '#8a6a44', 0, 0, 0, Math.PI / 2);
        add(shield, ring(0.28, 0.025, 9), '#5c5c66');
        add(shield, cone(0.08, 0.1, 6), '#b9c2cf', 0, 0, 0.07, Math.PI / 2);
      }
    }
    rightArm.rotation.set(-0.25, 0, -0.22);
    elbowR.rotation.x = -0.75;
  }

  let weapon = null;
  if (opts.sword) {
    weapon = buildWeapon(WEAPON_BASE_LOOKS.starter_sword.fixed).group;
    weapon.position.set(0, -0.3, 0.01);
    weapon.rotation.x = -1.2;
    elbowR.add(weapon);
  }

  bake(root);
  addOutline(root, 0.008);
  return { root, body, head, legs, knees, rightArm, leftArm, elbowR, elbowL, weapon, mats: [mat] };
}
