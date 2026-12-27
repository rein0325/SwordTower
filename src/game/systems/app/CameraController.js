import * as THREE from 'three';
import { heightAt } from '../../world/nature/height.js';
import { PLAYER } from '../../../data/config.js';
import { START_TOWN } from '../../../data/worldMap.js';

const _look = new THREE.Vector3();
const _t = new THREE.Vector3();
const EYE = 1.62; // 眼睛高度
const THIRD_DIST = 6.5; // 第三人稱鏡頭距離
const VIEW_KEY = 'tower.viewMode';

/**
 * 鏡頭：第一人稱（預設）與第三人稱，V 鍵隨時切換，選擇記在 localStorage。
 * 第一人稱：滑鼠視角、眼睛高度、走路晃動、翻身／蹲下／倒地的高度變化、震動，
 * 並把 WASD 換算成世界方向。
 * 第三人稱：鏡頭在玩家身後上方跟隨。
 * yaw：水平角，看的方向是 (-sin yaw, 0, -cos yaw)；pitch：正值往下看（兩種視角共用）。
 */
export class CameraController {
  constructor(game) {
    this.game = game;
    this.camera = game.threeCamera;
    this.yaw = 0;
    this.pitch = 0.08;
    this.sensitivityX = 0.0024;
    this.sensitivityY = 0.002;
    this.shakeAmount = 0;
    this.eyeY = EYE;
    this.roll = 0;
    this.mode = localStorage.getItem(VIEW_KEY) === 'third' ? 'third' : 'first';
    this.target = new THREE.Vector3();
    this.baseFov = 60; // 設定 › 視野角度
  }

  /** 切換第一／第三人稱 */
  toggleMode() {
    this.mode = this.mode === 'first' ? 'third' : 'first';
    localStorage.setItem(VIEW_KEY, this.mode);
    const p = this.game.player.pos;
    this.target.set(p.x, p.y + 1.5, p.z);
    this.pitch = this.clampPitch(this.mode === 'third' ? Math.max(0.25, this.pitch) : this.pitch * 0.3);
    this.game.effects.toast(this.mode === 'first' ? '第一人稱視角' : '第三人稱視角');
  }

  clampPitch(v) {
    return this.mode === 'first' ? THREE.MathUtils.clamp(v, -1.25, 1.3) : THREE.MathUtils.clamp(v, -0.15, 1.15);
  }

  reset() {
    this.yaw = 0;
    this.pitch = this.mode === 'first' ? 0.08 : 0.32;
    this.shakeAmount = 0;
    this.eyeY = EYE;
    const p = this.game.player?.pos;
    if (p) this.target.set(p.x, p.y + 1.5, p.z);
    this.roll = 0;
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
    const p = g.player;
    const m = g.input.takeMouse();
    if (g.state === 'playing') {
      this.yaw -= m.x * this.sensitivityX;
      this.pitch = this.clampPitch(this.pitch + m.y * this.sensitivityY);
    }
    // 視野：奔跑、衝刺時稍微拉開，比較有速度感
    const fov = this.baseFov + (g.state === 'playing' && (p.sprinting || p.state === 'dash') ? 5 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-8 * realDt));
      this.camera.updateProjectionMatrix();
    }

    if (g.state === 'title') this.updateTitle(realDt);
    else if (this.mode === 'third') this.updateThird(realDt);
    else this.updateFirst(realDt);

    // 陰影只算玩家附近，太陽跟著玩家移動
    const sun = g.world.sun;
    const L = g.dayNight?.lightDir; // 日夜交替：太陽（夜晚是月亮）的方向
    if (L) sun.position.set(p.pos.x + L.x * 36, p.pos.y + L.y * 36, p.pos.z + L.z * 36);
    else sun.position.set(p.pos.x + 18, p.pos.y + 30, p.pos.z + 12);
    sun.target.position.set(p.pos.x, p.pos.y, p.pos.z);
  }

  /** 標題畫面：繞著起始之鎮慢慢飛 */
  updateTitle(realDt) {
    this.titleAngle = (this.titleAngle ?? 0.6) + realDt * 0.025;
    const a = this.titleAngle;
    const cam = this.camera;
    cam.up.set(0, 1, 0);
    cam.position.set(START_TOWN.x + Math.sin(a) * 150, 52, START_TOWN.z + Math.cos(a) * 150);
    cam.lookAt(START_TOWN.x - Math.cos(a) * 45, 8, START_TOWN.z + Math.sin(a) * 45); // 往旁邊看一點，城鎮落在畫面右半
  }

  updateFirst(realDt) {
    const p = this.game.player;
    // 眼睛高度：走路上下晃、衝刺微微壓低、採集蹲下、倒地
    let eye = EYE;
    let roll = 0;
    if (p.state === 'move') eye += Math.abs(Math.sin(p.walkPhase)) * 0.04 - 0.02;
    if (p.state === 'dash') eye -= Math.sin(Math.min(1, p.stateTime / PLAYER.dash.duration) * Math.PI) * 0.12;
    if (p.state === 'work' && p.workKind === 'gathering') eye -= 0.55;
    if (p.state === 'dead') {
      eye = 0.35;
      roll = 0.5;
    }
    const k = 1 - Math.exp(-(p.state === 'dead' ? 3 : 14) * realDt);
    this.eyeY += (eye - this.eyeY) * k;
    this.roll += (roll - this.roll) * k;

    const cam = this.camera;
    cam.position.set(p.pos.x, p.pos.y + this.eyeY, p.pos.z);
    const cp = Math.cos(this.pitch);
    _look.set(-Math.sin(this.yaw) * cp, -Math.sin(this.pitch), -Math.cos(this.yaw) * cp).add(cam.position);
    cam.up.set(Math.sin(this.roll) * Math.cos(this.yaw), Math.cos(this.roll), -Math.sin(this.roll) * Math.sin(this.yaw));
    cam.lookAt(_look);
    if (this.shakeAmount > 0) {
      const s = this.shakeAmount * this.shakeAmount * 0.12;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
      cam.rotation.z += (Math.random() - 0.5) * s * 0.3;
      this.shakeAmount = Math.max(0, this.shakeAmount - realDt * 2.5);
    }
  }

  updateThird(realDt) {
    const p = this.game.player.pos;
    _t.set(p.x, p.y + 1.5, p.z);
    this.target.lerp(_t, 1 - Math.exp(-12 * realDt));
    const cp = Math.cos(this.pitch);
    const cam = this.camera;
    cam.up.set(0, 1, 0);
    // 鏡頭被牆擋住就拉近（拉近很快、退回慢慢來）
    const dx = Math.sin(this.yaw) * cp;
    const dy = Math.sin(this.pitch);
    const dz = Math.cos(this.yaw) * cp;
    let want = THIRD_DIST;
    const col = this.game.collision;
    // 除了正後方那條線，也檢查鏡頭左右（畫面邊緣）各 0.35m，免得畫面一角切進牆裡
    const sx = Math.cos(this.yaw) * 0.35;
    const sz = -Math.sin(this.yaw) * 0.35;
    const hit = (x, y, z) => col.blocksView(x, y, z) || col.blocksView(x + sx, y, z + sz) || col.blocksView(x - sx, y, z - sz);
    for (let k = 0.6; k <= THIRD_DIST; k += 0.3) {
      if (hit(this.target.x + dx * k, this.target.y + dy * k, this.target.z + dz * k)) {
        want = Math.max(0.7, k - 0.5);
        break;
      }
    }
    if (this.thirdDist === undefined) this.thirdDist = want;
    this.thirdDist += (want - this.thirdDist) * (want < this.thirdDist ? 1 : 1 - Math.exp(-4 * realDt));
    const d = this.thirdDist;
    cam.position.set(this.target.x + dx * d, this.target.y + dy * d, this.target.z + dz * d);
    const gy = heightAt(cam.position.x, cam.position.z) + 0.4; // 不要鑽到山坡裡
    if (cam.position.y < gy) cam.position.y = gy;
    if (this.shakeAmount > 0) {
      const s = this.shakeAmount * this.shakeAmount * 0.5;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
      this.shakeAmount = Math.max(0, this.shakeAmount - realDt * 2.5);
    }
    cam.lookAt(this.target);
  }
}
