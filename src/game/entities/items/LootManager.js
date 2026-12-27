import * as THREE from 'three';
import { heightAt } from '../../world/nature/height.js';
import { RARITY } from '../../../data/items.js';

/** 地上的裝備掉落物：依稀有度顯示不同顏色的光柱，靠近自動撿取 */
export class LootManager {
  constructor(scene) {
    this.scene = scene;
    this.drops = [];
    this.beamGeo = new THREE.CylinderGeometry(0.22, 0.32, 3.2, 12, 1, true);
    this.coreGeo = new THREE.OctahedronGeometry(0.22, 0);
    this.fullWarn = 0;
  }

  /** 掉在 pos 附近（隨機偏一點，才不會疊在一起） */
  spawn(pos, item) {
    const a = Math.random() * Math.PI * 2;
    this.place(pos.x + Math.sin(a) * 0.8, pos.z + Math.cos(a) * 0.8, item);
  }

  /** 放在指定位置（讀檔用） */
  place(lx, lz, item) {
    const color = RARITY[item.rarity].color;
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      this.beamGeo,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.position.y = 1.6;
    const core = new THREE.Mesh(this.coreGeo, new THREE.MeshBasicMaterial({ color }));
    core.position.y = 0.6;
    g.add(beam, core);
    g.position.set(lx, heightAt(lx, lz), lz);
    this.scene.add(g);
    this.drops.push({ g, core, beam, item, t: Math.random() * 10, age: 0 });
  }

  update(dt, realDt, game) {
    this.fullWarn -= realDt;
    const p = game.player;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += realDt;
      d.age += dt;
      d.core.rotation.y += realDt * 2.5;
      d.core.position.y = 0.6 + Math.sin(d.t * 3) * 0.12;
      d.beam.material.opacity = 0.25 + Math.sin(d.t * 4) * 0.08;
      if (RARITY[d.item.rarity]?.rainbow) {
        // 神話：光柱與核心循環變色
        const hue = (d.t * 0.25) % 1;
        d.beam.material.color.setHSL(hue, 0.9, 0.6);
        d.core.material.color.setHSL(hue, 0.9, 0.65);
      }
      if (d.age < 0.5 || p.dead) continue;
      const dist = Math.hypot(p.pos.x - d.g.position.x, p.pos.z - d.g.position.z);
      if (dist > 1.3) continue;
      if (game.progression.pickUpItem(d.item)) {
        this.remove(i);
      } else if (this.fullWarn <= 0) {
        this.fullWarn = 3;
        game.effects.toast('背包已滿，請先整理背包（Tab）', '#ff8a6b');
      }
    }
  }

  remove(i) {
    const d = this.drops[i];
    this.scene.remove(d.g);
    d.beam.material.dispose();
    d.core.material.dispose();
    this.drops.splice(i, 1);
  }

  clear() {
    while (this.drops.length) this.remove(this.drops.length - 1);
  }

  serialize() {
    return this.drops.map((d) => ({ x: d.g.position.x, z: d.g.position.z, item: d.item }));
  }
}
