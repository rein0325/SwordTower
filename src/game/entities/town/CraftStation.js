import * as THREE from 'three';
import { heightAt } from '../../world/nature/height.js';
import { STATIONS } from '../../../data/recipes.js';
import { buildStationModel } from './stationModels.js';

/** 營地的製作設施（鍛造台、營火鍋、調藥桌）。製作流程在 systems/life/CraftingSystem.js。 */
export class CraftStation {
  constructor(scene, typeId, pos, obstacles) {
    this.typeId = typeId;
    this.cfg = STATIONS[typeId];
    this.name = this.cfg.name;
    this.pos = new THREE.Vector3(...pos);
    this.pos.y += heightAt(this.pos.x, this.pos.z);
    this.model = buildStationModel(typeId);
    this.model.root.position.copy(this.pos);
    // 面向營地中央
    const ry = Math.atan2(-pos[0], 26 - pos[2]);
    this.model.root.rotation.y = ry;
    scene.add(this.model.root);
    obstacles.push({ x: this.pos.x, z: this.pos.z, r: 0.6 });
    for (const o of this.model.obstacles || []) {
      const c = Math.cos(ry);
      const s = Math.sin(ry);
      obstacles.push({ x: this.pos.x + o.x * c + o.z * s, z: this.pos.z - o.x * s + o.z * c, r: o.r });
    }
    this.interactRadius = 0.6;
    this.t = Math.random() * 10;
  }

  update(dt) {
    this.t += dt;
    this.model.animate(this.t);
  }
}
