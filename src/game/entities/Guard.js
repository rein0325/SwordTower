import * as THREE from 'three';
import { buildPlayerModel, rbox, updateBlink } from './playerModel.js';
import { setArmorLook } from './armorPieces.js';
import { toon, mesh, addOutline } from '../world/materials.js';
import { heightAt } from '../world/height.js';

const ARMOR = { type: 'plate', color: '#a3afbd', trim: '#4c525e' };

/**
 * 城門的警衛：穿全身盔甲、戴頭盔、拿長槍站崗（積木人物，playerModel.js）。
 * 不能對話，只會站著呼吸、偶爾轉身看看四周。
 */
export class Guard {
  constructor(scene, x, z, facing, seed = 0) {
    this.pos = new THREE.Vector3(x, heightAt(x, z), z);
    this.facing = facing;
    this.seed = seed;
    const m = buildPlayerModel({ style: 'swordsman', coat: '#6b7480', coatDark: '#4c525e', pants: '#3a3d48', hair: '#3a2a20', sword: false });
    setArmorLook(m, ARMOR);
    this.model = m;
    // 頭盔：包住整顆頭，前面留一條眼縫
    const steel = toon('#a3afbd');
    const trim = toon('#4c525e');
    const helm = new THREE.Group();
    const shell = mesh(rbox(0.5, 0.3, 0.5, 0.06), steel);
    shell.position.set(0, 0.17, -0.19);
    const visor = mesh(rbox(0.46, 0.18, 0.08, 0.02), steel);
    visor.position.set(0, -0.15, 0.04);
    const crest = mesh(rbox(0.06, 0.16, 0.42, 0.02), toon('#a8413a'));
    crest.position.set(0, 0.36, -0.19);
    const band = mesh(rbox(0.52, 0.05, 0.52, 0.02), trim);
    band.position.set(0, 0.03, -0.19);
    helm.add(shell, visor, crest, band);
    m.face.add(helm);
    // 長槍（右手旁邊直立）與盾（左手）
    const spear = new THREE.Group();
    const shaft = mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6), toon('#6b4a2c'));
    shaft.position.y = 1.3;
    const tip = mesh(new THREE.ConeGeometry(0.07, 0.32, 4), steel);
    tip.position.y = 2.76;
    spear.add(shaft, tip);
    spear.position.set(-0.36, 0, 0.12);
    const shield = mesh(rbox(0.5, 0.66, 0.08, 0.04), toon('#3b5f9a'));
    shield.position.set(0.38, 1.05, 0.1);
    shield.rotation.y = 0.25;
    const boss = mesh(rbox(0.16, 0.16, 0.06, 0.03), toon('#d8a838'));
    boss.position.set(0, 0, 0.05);
    shield.add(boss);
    m.root.add(spear, shield);
    addOutline(spear, 0.015);
    addOutline(shield, 0.015);
    addOutline(helm, 0.015);
    m.rightArm.rotation.set(-0.35, 0, 0.1); // 握著長槍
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
