import * as THREE from 'three';
import { toon, addOutline } from '../../world/core/materials.js';

/**
 * 黑鐵宮中央的攻略進度石碑。正面（局部 −z，面向正門）刻著每一層的名稱與狀態，
 * 文字畫在 canvas 上；進度改變時呼叫 refresh(lines) 重畫。
 * 按 E 打開詳細面板由 TownSystem 處理。
 */
export class Stele {
  constructor(scene, x, z) {
    this.pos = new THREE.Vector3(x, 0, z);
    this.radius = 1.8;
    this.root = new THREE.Group();
    this.root.position.copy(this.pos);
    this.root.rotation.y = Math.PI; // 正面朝北（正門）

    const stone = toon('#55535e');
    const dark = toon('#33323a');
    const bronze = toon('#8a7446');
    const base1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 2.4), dark);
    base1.position.y = 0.55;
    const base2 = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.45, 1.7), stone);
    base2.position.y = 1.0;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.4, 0.8), stone);
    slab.position.y = 3.4;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.4, 1.1), bronze);
    cap.position.y = 5.8;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 4), bronze);
    tip.position.y = 6.45;
    tip.rotation.y = Math.PI / 4;
    for (const m of [base1, base2, slab, cap, tip]) {
      m.castShadow = true;
      m.receiveShadow = true;
      this.root.add(m);
    }

    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 704;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 4.0), new THREE.MeshLambertMaterial({ map: this.tex }));
    face.position.set(0, 3.4, 0.41);
    face.userData.noOutline = true;
    this.root.add(face);
    addOutline(this.root);
    scene.add(this.root);
    this.key = '';
  }

  /** lines：[{ text, state: 'clear' | 'open' | 'locked' }]，內容沒變就不重畫 */
  refresh(title, lines) {
    const key = title + JSON.stringify(lines);
    if (key === this.key) return;
    this.key = key;
    const g = this.canvas.getContext('2d');
    const W = this.canvas.width;
    const H = this.canvas.height;
    g.fillStyle = '#5c5a66';
    g.fillRect(0, 0, W, H);
    // 石紋
    for (let i = 0; i < 180; i++) {
      g.fillStyle = `rgba(${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},0.04)`;
      g.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 30, 1 + Math.random() * 3);
    }
    g.strokeStyle = '#3a3844';
    g.lineWidth = 10;
    g.strokeRect(18, 18, W - 36, H - 36);
    const carve = (text, x, y, size, color) => {
      g.font = `bold ${size}px "Noto Sans TC", "Microsoft JhengHei", serif`;
      g.textAlign = 'center';
      g.fillStyle = 'rgba(0,0,0,0.55)'; // 刻痕的陰影
      g.fillText(text, x + 2, y + 3);
      g.fillStyle = color;
      g.fillText(text, x, y);
    };
    carve(title, W / 2, 100, 60, '#e8dcc0');
    g.fillStyle = '#3a3844';
    g.fillRect(60, 132, W - 120, 5);
    lines.forEach((l, i) => {
      const y = 215 + i * 165;
      const color = l.state === 'clear' ? '#f2cf6a' : l.state === 'open' ? '#f4efe4' : '#a29eac';
      carve(l.text, W / 2, y, 50, color);
      if (l.sub) carve(l.sub, W / 2, y + 62, 40, color);
    });
    this.tex.needsUpdate = true;
  }
}
