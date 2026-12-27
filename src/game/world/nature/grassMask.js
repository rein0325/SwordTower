import * as THREE from 'three';

/**
 * 不長草的範圍（建築地板、菜園、地基、台基…）。
 * Kit 放貼地的方塊／圓柱時會自動登記（kit.js › Kit.add），也可以手動呼叫 bareQuad / bareCircle。
 * 草的 shader 讀 GrassMask 畫出來的貼圖：一張跟著玩家移動的小地圖（白 = 不長草）。
 */
const SHAPES = []; // { pts: [[x,z]...] } 或 { x, z, r }，各帶 bbox [x0, z0, x1, z1]

/** 四邊形（世界座標的四個角） */
export function bareQuad(pts) {
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  SHAPES.push({ pts, bb: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] });
}

export function bareCircle(x, z, r) {
  SHAPES.push({ x, z, r, bb: [x - r, z - r, x + r, z + r] });
}

const SPAN = 80; // 貼圖涵蓋的邊長（公尺）
const RES = 320; // 貼圖像素（0.25 公尺一格）
const REDRAW = 12; // 玩家離貼圖中心超過這個距離就重畫

export class GrassMask {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = RES;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.center = new THREE.Vector2(1e9, 1e9);
    this.span = SPAN;
  }

  update(x, z) {
    if (Math.hypot(x - this.center.x, z - this.center.y) < REDRAW) return;
    this.center.set(Math.round(x), Math.round(z));
    const g = this.ctx;
    const k = RES / SPAN;
    const ox = this.center.x - SPAN / 2;
    const oz = this.center.y - SPAN / 2;
    g.fillStyle = '#000';
    g.fillRect(0, 0, RES, RES);
    g.fillStyle = '#fff';
    g.strokeStyle = '#fff';
    g.lineWidth = 0.3 * k; // 邊緣多留一點，草不會從縫裡冒出來
    const x1 = ox + SPAN;
    const z1 = oz + SPAN;
    for (const s of SHAPES) {
      const [a, b, c, d] = s.bb;
      if (c < ox || a > x1 || d < oz || b > z1) continue;
      g.beginPath();
      if (s.pts) {
        s.pts.forEach(([px, pz], i) => (i ? g.lineTo : g.moveTo).call(g, (px - ox) * k, (pz - oz) * k));
        g.closePath();
      } else g.arc((s.x - ox) * k, (s.z - oz) * k, s.r * k, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    this.texture.needsUpdate = true;
  }
}
