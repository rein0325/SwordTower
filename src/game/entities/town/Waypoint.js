import * as THREE from 'three';
import { heightAt } from '../../world/nature/height.js';
import { toon, mesh, addOutline } from '../../world/core/materials.js';

/**
 * 傳送石：石砌底座＋浮在上方慢慢旋轉的水晶。
 * 未開啟時水晶是暗灰色；開啟後發出藍光。
 */
export class Waypoint {
  constructor(scene, def) {
    this.id = def.id;
    this.name = def.name;
    this.pos = new THREE.Vector3(def.x, def.y ?? heightAt(def.x, def.z), def.z); // y：放在台子上時的高度（起始之鎮的祭壇）
    this.radius = 1.3;
    this.root = new THREE.Group();
    const stone = toon('#a9a294');
    const base = mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.6, 8), stone, { receive: true });
    base.position.y = 0.3;
    const pillar = mesh(new THREE.CylinderGeometry(0.55, 0.8, 1.6, 6), stone);
    pillar.position.y = 1.4;
    this.root.add(base, pillar);
    addOutline(this.root, 0.03);
    this.onMat = new THREE.MeshBasicMaterial({ color: '#7fd8ff' });
    this.offMat = new THREE.MeshBasicMaterial({ color: '#5c6470' });
    this.crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), this.offMat);
    this.crystal.scale.y = 1.6;
    this.crystal.position.y = 3.1;
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 6, 32), this.onMat);
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = 3.1;
    this.root.add(this.crystal, this.ring);
    this.root.position.copy(this.pos);
    scene.add(this.root);
    this.setOpen(false);
  }

  setOpen(on) {
    this.open = on;
    this.crystal.material = on ? this.onMat : this.offMat;
    this.ring.visible = on;
  }

  update(t) {
    this.crystal.rotation.y = t * 0.9;
    this.crystal.position.y = 3.1 + Math.sin(t * 1.7) * 0.12;
    this.ring.rotation.z = t * 0.6;
  }
}
