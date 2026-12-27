import * as THREE from 'three';
import { heightAt } from '../../world/nature/height.js';
import { GATHER_TYPES } from '../../../data/lifeskills.js';
import { buildGatherModel } from './gatherModels.js';

/**
 * 採集點（藥草叢、礦脈、池塘）。採完後經過 cfg.respawn 秒重新長出來。
 * 採集的流程與獎勵在 systems/life/GatheringSystem.js。
 */
export class GatherNode {
  /** opts.r：池塘的半徑（模型等比放大，碰撞與互動範圍跟著變） */
  constructor(scene, typeId, pos, obstacles, opts = {}) {
    this.typeId = typeId;
    this.cfg = GATHER_TYPES[typeId];
    this.name = this.cfg.name;
    this.pos = new THREE.Vector3(...pos);
    this.pos.y += heightAt(this.pos.x, this.pos.z);
    this.model = buildGatherModel(typeId);
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = (pos[0] * 7 + pos[2] * 3) % Math.PI;
    const k = opts.r ? opts.r / this.cfg.radius : 1;
    this.model.root.scale.set(k, 1, k);
    this.radius = this.cfg.radius * k;
    this.interactR = this.cfg.interactRadius + this.radius - this.cfg.radius;
    scene.add(this.model.root);
    if (this.radius) obstacles.push({ x: this.pos.x, z: this.pos.z, r: this.radius });
    this.t = Math.random() * 10;
    this.reset();
  }

  /** 互動距離從採集點邊緣起算 */
  get interactRadius() {
    return this.interactR;
  }

  reset() {
    this.available = true;
    this.respawnTimer = 0;
    this.model.setAvailable(true);
  }

  /** 採完 */
  deplete() {
    if (!this.cfg.respawn) return;
    this.available = false;
    this.respawnTimer = this.cfg.respawn;
    this.model.setAvailable(false);
  }

  update(dt) {
    this.t += dt;
    this.model.animate(this.t);
    if (!this.available) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this.reset();
    }
  }
}
