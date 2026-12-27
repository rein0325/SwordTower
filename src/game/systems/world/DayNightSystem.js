import * as THREE from 'three';
import { DAY_NIGHT } from '../../../data/worldMap.js';
import { updatePbrEnvironment } from '../../world/core/pbrLook.js';

/**
 * 日夜交替：一整天 DAY_NIGHT.period 秒（預設 1 小時），中間有清晨與黃昏。
 * 每幀依時間在關鍵色之間內插：天空、雲、霧、太陽（夜晚是月光）、半球光、第二層岩盤的亮度。
 * 太陽的方向給 CameraController（陰影）用：dayNight.lightDir。
 * ZoneSystem 的隧道變暗會再乘在這裡的亮度上（base 值從這裡讀）。
 */
const KEYS = {
  night: { top: '#0a1430', horizon: '#1d2c4e', bottom: '#141e2c', fog: '#1a2440', cloud: '#38445f', sun: '#a9bcff', sunI: 0.45, hemiSky: '#5b6ea0', hemiGround: '#1f2b1c', hemiI: 0.6, stars: 1, ceil: '#3a3d4a', ceilA: 0.16 },
  dawn: { top: '#3d5c9c', horizon: '#f2a676', bottom: '#8a7f6a', fog: '#cfa892', cloud: '#ffc7a6', sun: '#ffb47a', sunI: 1.3, hemiSky: '#c7bedc', hemiGround: '#6f6a4a', hemiI: 1.0, stars: 0.15, ceil: '#b4aeb2', ceilA: 0.18 },
  day: { top: '#3a86d4', horizon: '#d9ecf2', bottom: '#d8e8c8', fog: '#d3e7ea', cloud: '#ffffff', sun: '#fff0d4', sunI: 2.2, hemiSky: '#d4ebff', hemiGround: '#6f8a4a', hemiI: 1.35, stars: 0, ceil: '#c3c6ce', ceilA: 0.2 },
  dusk: { top: '#2b3d78', horizon: '#ff8c55', bottom: '#7a5f4c', fog: '#d39c7e', cloud: '#ff9f82', sun: '#ff8a4a', sunI: 1.15, hemiSky: '#d6a6a4', hemiGround: '#5f5a3a', hemiI: 0.95, stars: 0.2, ceil: '#b0a2a4', ceilA: 0.18 },
};
// 一天的時間軸（0 = 午夜）：[時刻, 關鍵色]
const TIMELINE = [
  [0, 'night'],
  [0.2, 'night'],
  [0.26, 'dawn'],
  [0.33, 'day'],
  [0.68, 'day'],
  [0.75, 'dusk'],
  [0.81, 'night'],
  [1, 'night'],
];
const COLOR_KEYS = ['top', 'horizon', 'bottom', 'fog', 'cloud', 'sun', 'hemiSky', 'hemiGround', 'ceil'];
const parsed = Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [k, { ...v, ...Object.fromEntries(COLOR_KEYS.map((c) => [c, new THREE.Color(v[c])])) }]));

export class DayNightSystem {
  constructor(game) {
    this.game = game;
    this.t = DAY_NIGHT.start; // 一天中的時刻（0~1）
    this.cur = {};
    for (const c of COLOR_KEYS) this.cur[c] = new THREE.Color();
    this.lightDir = new THREE.Vector3(0.45, 0.75, 0.3);
    this.base = { sun: 2.2, hemi: 1.35 };
    this.apply();
  }

  /** 現在幾點（0~24，給介面顯示） */
  get hour() {
    return this.t * 24;
  }

  /** 白天、清晨、黃昏、夜晚（給介面或之後的玩法用） */
  get phase() {
    const t = this.t;
    if (t < 0.2 || t >= 0.81) return 'night';
    if (t < 0.33) return 'dawn';
    if (t < 0.68) return 'day';
    return 'dusk';
  }

  update(dt) {
    this.t = (this.t + dt / DAY_NIGHT.period) % 1;
    this.apply();
  }

  apply() {
    const t = this.t;
    let i = 0;
    while (i < TIMELINE.length - 2 && TIMELINE[i + 1][0] <= t) i++;
    const [t0, k0] = TIMELINE[i];
    const [t1, k1] = TIMELINE[i + 1];
    const f = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
    const s = f * f * (3 - 2 * f);
    const A = parsed[k0];
    const B = parsed[k1];
    for (const c of COLOR_KEYS) this.cur[c].copy(A[c]).lerp(B[c], s);
    const num = (key) => A[key] + (B[key] - A[key]) * s;

    // 太陽：0.25 從東邊升起、0.5 在頭頂、0.75 從西邊落下；夜晚換成月亮（在對面）
    const ang = (t - 0.25) * Math.PI * 2;
    const sun = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0.35).normalize();
    const night = sun.y < -0.05;
    const dir = night ? sun.clone().negate() : sun;
    this.lightDir.copy(dir);
    this.lightDir.y = Math.max(0.3, this.lightDir.y); // 陰影不要拉得太長
    this.lightDir.normalize();

    const w = this.game.world;
    const u = w.sky.uniforms;
    u.uTop.value.copy(this.cur.top);
    u.uHorizon.value.copy(this.cur.horizon);
    u.uBottom.value.copy(this.cur.bottom);
    u.uCloudTint.value.copy(this.cur.cloud);
    u.uStars.value = num('stars');
    u.uSunDir.value.copy(dir);
    u.uSunColor.value.copy(night ? new THREE.Color('#dfe8ff') : this.cur.sun);
    u.uMoon.value = night ? 1 : 0;
    w.sky.ceiling.uniforms.uTint.value.copy(this.cur.ceil);
    w.sky.ceiling.uniforms.uAlpha.value = num('ceilA');

    this.game.scene.fog?.color.copy(this.cur.fog);
    w.sun.color.copy(this.cur.sun);
    w.hemi.color.copy(this.cur.hemiSky);
    w.hemi.groundColor.copy(this.cur.hemiGround);
    this.base.sun = num('sunI');
    this.base.hemi = num('hemiI');
    updatePbrEnvironment(this.game.scene, this.base.hemi); // 半寫實外觀：夜晚環境反射變暗
  }
}
