import * as THREE from 'three';

const _t = new THREE.Vector3();
const _v = new THREE.Vector3();

/** 第三人稱鏡頭：滑鼠視角、跟隨、震動，並把 WASD 換算成世界方向 */
export class CameraController {
  constructor(game) {
    this.game = game;
    this.camera = game.threeCamera;
    this.yaw = 0;
    this.pitch = 0.32;
    this.dist = 6.5;
    this.sensitivityX = 0.0024;
    this.sensitivityY = 0.002;
    this.target = new THREE.Vector3();
    this.shakeAmount = 0;
  }

  reset(focus) {
    this.yaw = 0;
    this.pitch = 0.32;
    this.target.copy(focus).add(_v.set(0, 1.5, 0));
    this.shakeAmount = 0;
  }

  /** 鏡頭朝向（水平角度），0 = 面向 +Z */
  facing() {
    return Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw));
  }

  /** 依 WASD 與鏡頭方向算出世界座標的移動向量（長度 ≤ 1） */
  moveVector() {
    const k = this.game.input;
    let f = 0;
    let r = 0;
    if (k.down('KeyW')) f += 1;
    if (k.down('KeyS')) f -= 1;
    if (k.down('KeyD')) r += 1;
    if (k.down('KeyA')) r -= 1;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const v = new THREE.Vector3(fx * f - fz * r, 0, fz * f + fx * r);
    if (v.lengthSq() > 1) v.normalize();
    return v;
  }

  shake(amount) {
    this.shakeAmount = Math.min(1.2, Math.max(this.shakeAmount, amount));
  }

  update(realDt) {
    const g = this.game;
    const m = g.input.takeMouse();
    if (g.state === 'playing') {
      this.yaw -= m.x * this.sensitivityX;
      this.pitch = THREE.MathUtils.clamp(this.pitch + m.y * this.sensitivityY, -0.15, 1.15);
    }
    if (g.state === 'title') this.yaw += realDt * 0.08; // 標題畫面緩慢環繞

    const p = g.player.pos;
    _t.set(p.x, p.y + 1.5, p.z);
    this.target.lerp(_t, 1 - Math.exp(-12 * realDt));
    const cp = Math.cos(this.pitch);
    const cam = this.camera;
    cam.position.set(
      this.target.x + Math.sin(this.yaw) * cp * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.cos(this.yaw) * cp * this.dist
    );
    if (cam.position.y < 0.4) cam.position.y = 0.4;
    if (this.shakeAmount > 0) {
      const s = this.shakeAmount * this.shakeAmount * 0.5;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
      this.shakeAmount = Math.max(0, this.shakeAmount - realDt * 2.5);
    }
    cam.lookAt(this.target);

    // 陰影只算玩家附近，太陽跟著玩家移動
    const sun = g.world.sun;
    sun.position.set(p.x + 18, 30, p.z + 12);
    sun.target.position.set(p.x, 0, p.z);
  }
}
