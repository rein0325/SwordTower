import * as THREE from 'three';
import { GATHER_TYPES } from '../../data/lifeskills.js';
import { buildGatherModel } from './gatherModels.js';

/**
 * 採集點（藥草叢、礦脈、池塘）。採完後經過 cfg.respawn 秒重新長出來。
 * 採集的流程與獎勵在 systems/GatheringSystem.js。
 */
export class GatherNode {
  constructor(scene, typeId, pos, obstacles) {
    this.typeId = typeId;
    this.cfg = GATHER_TYPES[typeId];
    this.name = this.cfg.name;
    this.pos = new THREE.Vector3(...pos);
    this.model = buildGatherModel(typeId);
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = (pos[0] * 7 + pos[2] * 3) % Math.PI;
    scene.add(this.model.root);
    if (this.cfg.radius) obstacles.push({ x: this.pos.x, z: this.pos.z, r: this.cfg.radius });
    this.t = Math.random() * 10;
    this.reset();
  }

  /** 互動距離從採集點邊緣起算 */
  get interactRadius() {
    return this.cfg.interactRadius;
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
