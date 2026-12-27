import * as THREE from 'three';
import { toon } from '../core/materials.js';

/**
 * 城鎮共用零件：材質、木架構房屋、攤販、菜園、柴堆、招牌。
 * startTown.js（城牆、民宅）與 townCenter.js（廣場、黑鐵宮、商店）都用這裡的東西。
 */
export const M = {
  stone: toon('#b9b0a0'),
  stoneDark: toon('#8f877a'),
  plaster: toon('#efe6d2'),
  plaster2: toon('#e8d6b4'),
  timber: toon('#5a3a24'),
  wood: toon('#8a5c38'),
  roofRed: toon('#a4553a'),
  roofSlate: toon('#5d6a86'),
  roofBrown: toon('#7a4a32'),
  window: toon('#2c3d5a'),
  door: toon('#6b4226'),
  water: new THREE.MeshLambertMaterial({ color: '#4f8fc0' }),
  waterLight: new THREE.MeshLambertMaterial({ color: '#7fc0e8' }),
  green: toon('#5f9a3c'),
  rock: toon('#7d7a72'),
  reed: toon('#6f9a3a'),
  lily: toon('#3f9a45'),
  soil: toon('#6b4a2e'),
  lantern: new THREE.MeshBasicMaterial({ color: '#ffd97a' }),
  awning: ['#d9483b', '#3b7bd9', '#e0b23a', '#4caa5a', '#9a4ad0'].map((c) => toon(c)),
  cloth: toon('#f4efe2'),
  goods: ['#e04a3a', '#f0a030', '#8ac040', '#c060a0', '#f0e070'].map((c) => toon(c)),
};

/** 城鎮中心為原點的角度：a = 0 朝南（+z），a = π/2 朝東 */

/** 在 (x, z, ry) 這個座標系裡偏移 (lx, lz) 之後的新座標系 */
export function subFrame(kit, x, z, ry, lx, lz) {
  return kit.frame(x + Math.cos(ry) * lx + Math.sin(ry) * lz, z - Math.sin(ry) * lx + Math.cos(ry) * lz, ry);
}

/**
 * 一棟木架構房屋（局部座標原點在房子中心地面，正面朝 +z）。
 * 屋頂下的山牆是實心三角柱，斜撐只放在二樓以上的牆面，都不會穿出屋頂。
 */
export function house(kit, F, w, d, floors, wall, roof, { beams = true, pitch = 0.62 } = {}) {
  const fh = 3.2;
  const h = floors * fh;
  kit.box(M.stoneDark, w + 0.3, 0.6, d + 0.3, F, 0, 0, 0); // 石砌地基
  kit.box(wall, w, h - 0.6, d, F, 0, 0.6, 0);
  // 二樓以上略為外推（中古房屋常見）
  if (floors > 1) kit.box(wall, w + 0.6, h - fh - 0.2, d + 0.6, F, 0, fh + 0.2, 0);
  if (beams) {
    for (let f = 1; f <= floors; f++) kit.box(M.timber, w + 0.8, 0.3, d + 0.8, F, 0, f * fh - 0.1, 0, 0, 0, 0, false);
    for (const sx of [-w / 2, w / 2]) kit.box(M.timber, 0.35, h - 0.6, 0.35, F, sx, 0.6, d / 2 + 0.2, 0, 0, 0, false);
    // 斜撐：只在樓上的牆面（每層高 fh，斜撐轉 0.5 弧度後仍在該層之內）
    for (let f = 1; f < floors; f++) {
      kit.box(M.timber, 0.3, fh - 0.5, 0.3, F, -w / 4 + 0.6, f * fh + 0.2, d / 2 + 0.35, 0, 0, 0.5, false);
      kit.box(M.timber, 0.3, fh - 0.5, 0.3, F, w / 4 - 0.6, f * fh + 0.2, d / 2 + 0.35, 0, 0, -0.5, false);
    }
  }
  // 門、窗
  kit.box(M.door, 1.4, 2.3, 0.2, F, 0, 0.6, d / 2 + 0.05, 0, 0, 0, false);
  for (let f = 0; f < floors; f++) {
    for (const sx of [-w * 0.3, w * 0.3]) kit.box(M.window, 1, 1.1, 0.2, F, sx, f * fh + 1.6, d / 2 + 0.05 + (f ? 0.3 : 0), 0, 0, 0, false);
  }
  // 雙斜屋頂＋三角山牆（山牆頂點略低於屋脊，藏在屋頂下）
  const dd = floors > 1 ? d + 0.6 : d;
  const half = dd / 2 + 0.7;
  const slab = half / Math.cos(pitch);
  const rise = Math.tan(pitch) * half;
  for (const s of [-1, 1]) kit.box(roof, w + 1.2, 0.35, slab, F, 0, h + rise / 2 - 0.2, (s * half) / 2, s * pitch);
  kit.prism(wall, (floors > 1 ? w + 0.6 : w) - 0.05, Math.tan(pitch) * (dd / 2), dd, F, 0, h, 0, 0, false);
  // 煙囪
  kit.box(M.stoneDark, 0.9, rise + 1.6, 0.9, F, w * 0.3, h, -d * 0.15);
}

/** 一座攤販（正面朝局部 +z） */
export function stall(kit, S, awn, rand) {
  kit.box(M.wood, 3.6, 1, 1.6, S, 0, 0, 0.3);
  for (const sx of [-1.7, 1.7]) for (const sz of [-0.5, 1.1]) kit.box(M.timber, 0.18, 2.6, 0.18, S, sx, 0, sz);
  // 條紋遮陽棚（白色與攤販顏色交錯）
  for (let k = 0; k < 4; k++) kit.box(k % 2 ? M.cloth : awn, 0.95, 0.12, 2.4, S, -1.45 + k * 0.97, 2.6, 0.5, -0.28, 0, 0, k === 0);
  // 貨品：木箱、木桶、水果堆
  for (let k = 0; k < 3; k++) {
    const g = M.goods[Math.floor(rand() * M.goods.length)];
    kit.box(g, 0.7, 0.35, 0.6, S, -1.1 + k * 1.1, 1, 0.1, 0, 0, 0, false);
  }
  kit.box(M.wood, 0.9, 0.8, 0.9, S, 2.4, 0, 1.2);
  kit.cyl(M.timber, 0.4, 1, S, -2.4, 0, 1.3, 8);
}

/** 菜園：矮木籬＋幾行作物 */
export function garden(kit, F, w, d) {
  kit.box(M.soil, w, 0.2, d, F, 0, 0, 0, 0, 0, 0, false);
  const rows = Math.max(2, Math.floor((d - 1.6) / 1.2));
  for (let k = 0; k < rows; k++) kit.box(M.green, w - 1.5, 0.5, 0.6, F, 0, 0.2, -d / 2 + 1.1 + (k * (d - 2.2)) / Math.max(1, rows - 1), 0, 0, 0, false);
  for (const sz of [-d / 2, d / 2]) kit.box(M.wood, w, 0.8, 0.15, F, 0, 0, sz, 0, 0, 0, false);
  for (const sx of [-w / 2, w / 2]) kit.box(M.wood, 0.15, 0.8, d, F, sx, 0, 0, 0, 0, 0, false);
}

/** 柴堆：一層層疊起的木柴加一個小雨棚 */
export function woodpile(kit, F, rand) {
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 6 - row; k++) kit.box(M.wood, 2.8, 0.36, 0.36, F, (rand() - 0.5) * 0.2, row * 0.34, -0.9 + (row * 0.18) + k * 0.36, 0, 0, 0, false);
  }
  for (const sx of [-1.5, 1.5]) for (const sz of [-1, 1]) kit.box(M.timber, 0.15, 1.6, 0.15, F, sx, 0, sz);
  kit.box(M.roofBrown, 3.4, 0.15, 2.6, F, 0, 1.6, 0, -0.15);
}

/**
 * 招牌：木框裡寫著店名（畫在 canvas 上），字在局部 +z 那一面。
 * 每塊招牌一個網格（字不同，不能合併）。
 */
export function sign(scene, x, y, z, ry, text, { w = 4, h = 1.1, bg = '#4a2e1c', fg = '#f4d58a' } = {}) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#1c1210';
  g.lineWidth = 14;
  g.strokeRect(7, 7, c.width - 14, c.height - 14);
  g.fillStyle = fg;
  g.font = `bold ${Math.round(c.height * 0.58)}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const face = new THREE.MeshLambertMaterial({ map: tex });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), [M.timber, M.timber, M.timber, M.timber, face, M.timber]);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  mesh.castShadow = true;
  scene.add(mesh);
  return mesh;
}
