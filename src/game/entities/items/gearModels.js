import * as THREE from 'three';
import { charToon as toon, mesh, addOutline } from '../../world/core/materials.js';

/**
 * 防具與飾品的小模型（data/gearLooks.js 的外觀資料），目前用來產生背包縮圖。
 * 沒有發光材質。
 */

/** 防具：一件掛著的上衣／鎧甲，正面朝 +Z */
export function buildArmor(look) {
  const g = new THREE.Group();
  const main = toon(look.color);
  const dark = toon(new THREE.Color(look.color).multiplyScalar(0.72));
  const trim = toon(look.trim);

  const torso = mesh(new THREE.CapsuleGeometry(0.3, 0.32, 4, 14), main);
  torso.scale.set(1.1, 1, 0.75);
  g.add(torso);

  if (look.type === 'coat') {
    const skirt = mesh(new THREE.CylinderGeometry(0.33, 0.46, 0.42, 14, 1, true), dark);
    skirt.material.side = THREE.DoubleSide;
    skirt.position.y = -0.42;
    skirt.scale.z = 0.8;
    const collar = mesh(new THREE.TorusGeometry(0.17, 0.06, 6, 14), trim);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.33;
    const placket = mesh(new THREE.BoxGeometry(0.06, 0.55, 0.04), trim);
    placket.position.set(0, -0.02, 0.23);
    const belt = mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.07, 14), toon('#4a3020'));
    belt.scale.z = 0.76;
    belt.position.y = -0.2;
    g.add(skirt, collar, placket, belt);
  } else if (look.type === 'mail') {
    // 鎖甲：橫向的環紋＋皮革肩帶
    for (let i = 0; i < 5; i++) {
      const ring = mesh(new THREE.TorusGeometry(0.32, 0.018, 4, 18), dark);
      ring.rotation.x = Math.PI / 2;
      ring.scale.y = 0.76;
      ring.position.y = -0.3 + i * 0.13;
      ring.userData.noOutline = true;
      g.add(ring);
    }
    for (const sx of [-1, 1]) {
      const pad = mesh(new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), trim);
      pad.position.set(sx * 0.33, 0.24, 0);
      pad.rotation.z = sx * -0.4;
      g.add(pad);
    }
    const hem = mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.14, 14), main);
    hem.scale.z = 0.76;
    hem.position.y = -0.45;
    g.add(hem);
  } else {
    // 胸甲：前胸板＋中央稜線＋大肩甲
    const chest = mesh(new THREE.SphereGeometry(0.33, 16, 12), main);
    chest.scale.set(1.05, 1.1, 0.7);
    chest.position.set(0, 0.06, 0.05);
    const ridge = mesh(new THREE.BoxGeometry(0.04, 0.5, 0.06), trim);
    ridge.position.set(0, 0.04, 0.27);
    g.add(chest, ridge);
    for (const sx of [-1, 1]) {
      const pauldron = mesh(new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), main);
      pauldron.position.set(sx * 0.36, 0.25, 0);
      pauldron.rotation.z = sx * -0.45;
      const rim = mesh(new THREE.TorusGeometry(0.19, 0.022, 4, 16), trim);
      rim.rotation.set(Math.PI / 2, 0, 0);
      rim.position.copy(pauldron.position);
      rim.position.y -= 0.01;
      g.add(pauldron, rim);
    }
    const fauld = mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.22, 14), dark);
    fauld.scale.z = 0.76;
    fauld.position.y = -0.42;
    g.add(fauld);
  }
  addOutline(g, 0.012);
  return g;
}

/** 飾品：戒指、護符、墜飾，gemColor 由呼叫端依稀有度決定 */
export function buildAccessory(look, gemColor) {
  const g = new THREE.Group();
  const metal = toon(look.metal);
  const gem = toon(look.gem || gemColor);
  if (look.type === 'ring') {
    const band = mesh(new THREE.TorusGeometry(0.28, 0.06, 10, 28), metal);
    band.rotation.x = 0.35;
    const setting = mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.08, 8), metal);
    setting.position.y = 0.3;
    const stone = mesh(new THREE.OctahedronGeometry(0.12, 0), gem);
    stone.scale.y = 0.8;
    stone.position.y = 0.4;
    g.add(band, setting, stone);
  } else if (look.type === 'bracelet') {
    // 手環：斜放的環，一圈珠子（獸骨或晶石）
    const band = mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 32), metal);
    const ring = new THREE.Group();
    ring.add(band);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const bead = look.beads === 'gem' ? mesh(new THREE.OctahedronGeometry(i % 3 ? 0.05 : 0.09, 0), i % 3 ? metal : gem) : mesh(new THREE.CapsuleGeometry(0.045, 0.07, 3, 8), i % 3 ? metal : gem);
      bead.position.set(Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0);
      bead.rotation.z = a;
      ring.add(bead);
    }
    ring.rotation.x = -0.9;
    g.add(ring);
  } else if (look.type === 'earring') {
    // 一對耳環：掛勾＋垂飾（獸牙或月牙）
    for (const sx of [-1, 1]) {
      const one = new THREE.Group();
      const hook = mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 16, Math.PI * 1.5), metal);
      hook.position.y = 0.26;
      const cap = mesh(new THREE.SphereGeometry(0.05, 10, 8), metal);
      cap.position.y = 0.15;
      let drop;
      if (look.drop === 'moon') {
        drop = mesh(new THREE.TorusGeometry(0.12, 0.045, 8, 20, Math.PI * 1.25), gem);
        drop.rotation.z = -Math.PI * 1.1;
        drop.position.y = -0.04;
      } else {
        drop = mesh(new THREE.ConeGeometry(0.075, 0.34, 7), gem);
        drop.rotation.z = Math.PI;
        drop.position.y = -0.05;
      }
      one.add(hook, cap, drop);
      one.position.set(sx * 0.17, sx * 0.05, 0);
      one.rotation.z = sx * 0.08;
      g.add(one);
    }
  } else if (look.type === 'necklace') {
    // 牙鍊：皮繩圈掛三顆獸牙
    const cord = mesh(new THREE.TorusGeometry(0.32, 0.022, 6, 32), metal);
    cord.scale.y = 1.05;
    g.add(cord);
    for (const [a, h] of [[-0.45, 0.2], [0, 0.3], [0.45, 0.2]]) {
      const fang = mesh(new THREE.ConeGeometry(0.055, h, 7), gem);
      fang.position.set(Math.sin(a) * 0.33, -Math.cos(a) * 0.34 - h / 2 + 0.02, 0);
      fang.rotation.z = Math.PI + a * 0.4;
      g.add(fang);
    }
  } else if (look.type === 'pendant') {
    const chain = mesh(new THREE.TorusGeometry(0.34, 0.018, 4, 24, Math.PI), metal);
    chain.position.y = 0.05;
    const frame = mesh(new THREE.TorusGeometry(0.15, 0.035, 6, 6), metal);
    frame.position.y = -0.18;
    const stone = mesh(new THREE.OctahedronGeometry(0.14, 0), gem);
    stone.scale.set(0.9, 1.2, 0.6);
    stone.position.y = -0.18;
    g.add(chain, frame, stone);
  } else {
    // 護符：繩圈＋垂掛的牙／結晶
    const loop = mesh(new THREE.TorusGeometry(0.09, 0.025, 6, 12), metal);
    loop.position.y = 0.32;
    const cap = mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.08, 8), metal);
    cap.position.y = 0.2;
    const charm = mesh(new THREE.ConeGeometry(0.11, 0.42, 6), gem);
    charm.rotation.z = Math.PI;
    charm.position.y = -0.04;
    g.add(loop, cap, charm);
  }
  addOutline(g, 0.01);
  return g;
}

/** 釋放模型的幾何體與材質（描邊材質是共用的，不釋放） */
export function disposeModel(group) {
  group.traverse((o) => {
    if (o.isMesh && !o.userData.outline) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
}
