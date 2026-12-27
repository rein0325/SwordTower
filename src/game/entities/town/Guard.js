import * as THREE from 'three';
import { buildPlayerModel, rbox, updateBlink } from '../player/playerModel.js';
import { setArmorLook } from '../player/armorPieces.js';
import { charToon as toon, mesh, addOutline } from '../../world/core/materials.js';
import { heightAt } from '../../world/nature/height.js';

/**
 * 三座城鎮的警衛風格：
 *   start 起始之鎮衛兵：銀色胸甲、藍盾、長槍；頭盔有全罩（紅／藍羽飾）與露臉兩種
 *   tower 塔下小鎮塔衛：深藍鋼甲＋白色罩袍、長戟；寬簷鐵帽或尖頂盔
 *   mine  礦工自衛隊：皮甲（鎖甲）、礦工安全帽（有的有頭燈）、長柄錘、木盾；常留鬍子
 * 同一座城鎮裡依 seed 換頭盔、髮型與髮色，不會每個長一樣。
 */
const STYLES = {
  start: {
    armor: { type: 'plate', color: '#a3afbd', trim: '#4c525e' },
    coat: '#6b7480', coatDark: '#4c525e', pants: '#3a3d48',
    helms: ['full', 'open', 'full'],
    plumes: ['#a8413a', '#a8413a', '#3b6fb8'],
    steel: '#a3afbd', trim: '#4c525e',
    weapon: 'spear', shield: '#3b5f9a',
  },
  tower: {
    armor: { type: 'plate', color: '#4f5b78', trim: '#c9a64a' },
    coat: '#e8e4da', coatDark: '#2f3a55', pants: '#262c3c',
    helms: ['kettle', 'cone'],
    plumes: ['#e8e4da', '#c9a64a'],
    steel: '#5a6682', trim: '#c9a64a',
    weapon: 'halberd', shield: null, tabard: '#e8e4da',
  },
  mine: {
    armor: { type: 'mail', color: '#7a5a3a', trim: '#4a3424' },
    coat: '#7a5a3a', coatDark: '#4a3424', pants: '#4a4036',
    helms: ['hardhat', 'hardhatLamp'],
    plumes: [null, null],
    steel: '#d8a838', trim: '#6b4a2c',
    weapon: 'hammer', shield: '#8a6a44', beard: true,
  },
};
const HAIR = ['#3a2a20', '#7a4a28', '#1e1e24', '#a8743a', '#5c5c66', '#8a3a24'];
const SKIN = ['#f6cfa8', '#e8b58c', '#c98f64', '#f2d6bc'];
const HAIR_STYLE = ['swordsman', 'guide', 'swordsman'];

export class Guard {
  constructor(scene, x, z, facing, seed = 0, town = 'start') {
    this.pos = new THREE.Vector3(x, heightAt(x, z), z);
    this.facing = facing;
    this.seed = seed;
    const S = STYLES[town] || STYLES.start;
    const helmType = S.helms[seed % S.helms.length];
    const plume = S.plumes[seed % S.plumes.length];
    const hairColor = HAIR[(seed * 5 + 1) % HAIR.length];
    // 礦工留鬍子用 smith 造型（大鬍子＋頭巾，頭巾會被安全帽蓋住）
    const style = S.beard && seed % 2 === 0 ? 'smith' : HAIR_STYLE[seed % HAIR_STYLE.length];
    const m = buildPlayerModel({ style, coat: S.coat, coatDark: S.coatDark, pants: S.pants, hair: hairColor, skin: SKIN[(seed * 3) % SKIN.length], sword: false });
    setArmorLook(m, S.armor);
    this.model = m;

    const steel = toon(S.steel);
    const trim = toon(S.trim);
    const helm = buildHelm(helmType, steel, trim, plume);
    m.face.add(helm);
    if (S.tabard) {
      // 罩袍：胸前與背後各一片布，壓在盔甲外面
      const cloth = toon(S.tabard);
      for (const zf of [0.15, -0.15]) {
        const t = mesh(rbox(0.3, 0.5, 0.03, 0.01), cloth);
        t.position.set(0, 1.12 - m.bodyPivot, zf);
        m.body.add(t);
        addOutline(t, 0.01);
      }
      const emblem = mesh(rbox(0.12, 0.12, 0.02, 0.01), trim);
      emblem.position.set(0, 1.22 - m.bodyPivot, 0.17);
      m.body.add(emblem);
    }
    const weapon = buildWeapon(S.weapon, steel, trim);
    weapon.position.set(-0.36, 0, 0.12);
    m.root.add(weapon);
    addOutline(weapon, 0.015);
    if (S.shield) {
      const shield = mesh(rbox(0.5, 0.66, 0.08, 0.04), toon(S.shield));
      shield.position.set(0.38, 1.05, 0.1);
      shield.rotation.y = 0.25;
      const boss = mesh(rbox(0.16, 0.16, 0.06, 0.03), toon('#d8a838'));
      boss.position.set(0, 0, 0.05);
      shield.add(boss);
      m.root.add(shield);
      addOutline(shield, 0.015);
    }
    addOutline(helm, 0.015);
    m.rightArm.rotation.set(-0.35, 0, 0.1); // 握著武器
    m.root.position.copy(this.pos);
    m.root.rotation.y = facing;
    scene.add(m.root);
  }

  update(dt, time) {
    const m = this.model;
    const t = time + this.seed * 7.3;
    m.body.position.y = m.bodyPivot + Math.sin(t * 1.6) * 0.01;
    // 偶爾轉身看看左右
    const look = Math.sin(t * 0.23) > 0.75 ? Math.sin(t * 0.6) * 0.35 : 0;
    m.body.rotation.y += (look - m.body.rotation.y) * Math.min(1, dt * 3);
    updateBlink(m, t, this.seed);
  }
}

/** 頭盔（掛在 model.face 上；頭的中心約在 z = -0.19） */
function buildHelm(type, steel, trim, plume) {
  const helm = new THREE.Group();
  const put = (geo, mat, x, y, z) => {
    const p = mesh(geo, mat);
    p.position.set(x, y, z);
    helm.add(p);
    return p;
  };
  const C = -0.19;
  if (type === 'full' || type === 'open') {
    put(rbox(0.5, 0.3, 0.5, 0.06), steel, 0, 0.17, C);
    put(rbox(0.52, 0.05, 0.52, 0.02), trim, 0, 0.03, C);
    if (type === 'full') put(rbox(0.46, 0.18, 0.08, 0.02), steel, 0, -0.15, 0.04); // 面罩，留眼縫
    else put(rbox(0.05, 0.16, 0.06, 0.02), steel, 0, -0.04, 0.07); // 護鼻
    if (plume) put(rbox(0.06, 0.16, 0.42, 0.02), toon(plume), 0, 0.36, C);
  } else if (type === 'kettle') {
    // 寬簷鐵帽
    put(rbox(0.46, 0.24, 0.46, 0.08), steel, 0, 0.2, C);
    put(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 16), steel, 0, 0.08, C);
    put(rbox(0.48, 0.05, 0.48, 0.02), trim, 0, 0.12, C);
  } else if (type === 'cone') {
    // 尖頂盔＋護頸
    put(rbox(0.5, 0.22, 0.5, 0.05), steel, 0, 0.14, C);
    const top = put(new THREE.ConeGeometry(0.3, 0.34, 4), steel, 0, 0.42, C);
    top.rotation.y = Math.PI / 4;
    put(rbox(0.52, 0.22, 0.08, 0.03), steel, 0, -0.06, C - 0.25);
    put(rbox(0.52, 0.05, 0.52, 0.02), trim, 0, 0.03, C);
    if (plume) put(rbox(0.05, 0.05, 0.05, 0.02), toon(plume), 0, 0.6, C);
  } else {
    // 礦工安全帽：圓頂＋前簷，有的加頭燈
    put(rbox(0.5, 0.24, 0.5, 0.1), steel, 0, 0.2, C);
    put(rbox(0.52, 0.04, 0.6, 0.02), steel, 0, 0.1, C + 0.05);
    put(rbox(0.06, 0.08, 0.5, 0.02), trim, 0, 0.34, C);
    if (type === 'hardhatLamp') {
      put(rbox(0.12, 0.1, 0.06, 0.02), trim, 0, 0.22, 0.08);
      put(rbox(0.08, 0.06, 0.02, 0.01), toon('#fff2b0'), 0, 0.22, 0.115);
    }
  }
  return helm;
}

/** 站崗用的長柄武器（直立在右手邊） */
function buildWeapon(kind, steel, trim) {
  const g = new THREE.Group();
  const wood = toon('#6b4a2c');
  const shaft = mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6), wood);
  shaft.position.y = 1.3;
  g.add(shaft);
  const iron = toon('#a3afbd');
  if (kind === 'spear') {
    const tip = mesh(new THREE.ConeGeometry(0.07, 0.32, 4), iron);
    tip.position.y = 2.76;
    g.add(tip);
  } else if (kind === 'halberd') {
    const tip = mesh(new THREE.ConeGeometry(0.05, 0.4, 4), iron);
    tip.position.y = 2.8;
    const blade = mesh(rbox(0.04, 0.34, 0.3, 0.02), iron);
    blade.position.set(0, 2.45, 0.17);
    const hook = mesh(rbox(0.04, 0.08, 0.16, 0.01), iron);
    hook.position.set(0, 2.45, -0.1);
    const band = mesh(rbox(0.09, 0.06, 0.09, 0.01), trim);
    band.position.y = 2.25;
    g.add(tip, blade, hook, band);
  } else {
    // 長柄錘：短一點
    shaft.scale.y = 0.75;
    shaft.position.y = 0.98;
    const head = mesh(rbox(0.18, 0.2, 0.36, 0.03), toon('#5c5c66'));
    head.position.y = 2.02;
    g.add(head);
  }
  return g;
}
