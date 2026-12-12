/**
 * 小地圖的圖磚：把世界切成 TILE 公尺的方塊，每塊第一次用到時畫成一張小畫布（之後重複使用）。
 * 一塊圖磚 = 地面底色（st.groundColor 取樣後平滑放大）＋道路＋建築、城牆、迷宮牆的輪廓。
 */
const TILE = 128; // 每塊幾公尺
const RES = 2; // 每公尺幾像素
const SAMPLE = 2; // 底色每幾公尺取樣一次
const MAX_TILES = 160;

// 建築種類 → [填色, 邊線色, 額外邊寬（公尺）]
const STYLE = {
  house: ['#b4583f', '#3a2620', 0.6],
  church: ['#64748f', '#232838', 0.6],
  cabin: ['#8a5f38', '#33231a', 0.5],
  stall: ['#e0b85a', '#4a3a1a', 0.4],
  wall: ['#ddd3bd', '#3e382f', 0.7],
  palisade: ['#8a5f38', '#33231a', 0.5],
  ruin: ['#a8a291', '#45413a', 0.5],
  twall: ['#d6ccb6', '#2a2620', 0.5],
  tower: ['#d6ccb6', '#3e382f', 0.6],
  bigtower: ['#ece7f4', '#4a4658', 1],
  fountain: ['#5aa6dc', '#cfc6b2', 1.2],
  pillar: ['#d6ccb6', '#2a2620', 0.4],
  throne: ['#d9a83a', '#4a3a1a', 0.5],
};

export class MapTiles {
  constructor(st) {
    this.st = st;
    this.cache = new Map();
    // 建築依圖磚分桶，畫圖磚時只看自己那一桶
    this.bins = new Map();
    for (const s of st.shapes) {
      let x0, z0, x1, z1;
      if (s.seg) {
        const [ax, az, bx, bz] = s.seg;
        x0 = Math.min(ax, bx) - s.r;
        x1 = Math.max(ax, bx) + s.r;
        z0 = Math.min(az, bz) - s.r;
        z1 = Math.max(az, bz) + s.r;
      } else {
        x0 = s.c[0] - s.r;
        x1 = s.c[0] + s.r;
        z0 = s.c[1] - s.r;
        z1 = s.c[1] + s.r;
      }
      for (let i = Math.floor(x0 / TILE); i <= Math.floor(x1 / TILE); i++) {
        for (let j = Math.floor(z0 / TILE); j <= Math.floor(z1 / TILE); j++) {
          const k = `${i},${j}`;
          if (!this.bins.has(k)) this.bins.set(k, []);
          this.bins.get(k).push(s);
        }
      }
    }
  }

  tile(i, j) {
    const key = `${i},${j}`;
    let cv = this.cache.get(key);
    if (cv) {
      // 最近用過的放到最後（簡單的 LRU）
      this.cache.delete(key);
      this.cache.set(key, cv);
      return cv;
    }
    cv = this.bake(i, j);
    this.cache.set(key, cv);
    if (this.cache.size > MAX_TILES) this.cache.delete(this.cache.keys().next().value);
    return cv;
  }

  bake(i, j) {
    const st = this.st;
    const x0 = i * TILE;
    const z0 = j * TILE;
    const px = TILE * RES;
    const cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const ctx = cv.getContext('2d');

    // 1. 地面底色：取樣（多取一圈讓相鄰圖磚接得起來），再平滑放大
    const n = TILE / SAMPLE + 2;
    const small = document.createElement('canvas');
    small.width = small.height = n;
    const sctx = small.getContext('2d');
    const img = sctx.createImageData(n, n);
    for (let b = 0; b < n; b++) {
      for (let a = 0; a < n; a++) {
        const [r, g, bl] = st.groundColor(x0 + (a - 0.5) * SAMPLE, z0 + (b - 0.5) * SAMPLE);
        const o = (b * n + a) * 4;
        img.data[o] = r;
        img.data[o + 1] = g;
        img.data[o + 2] = bl;
        img.data[o + 3] = 255;
      }
    }
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    const sc = px / (n - 2);
    ctx.drawImage(small, -sc, -sc, n * sc, n * sc);

    // 之後都用世界座標畫
    ctx.setTransform(RES, 0, 0, RES, -x0 * RES, -z0 * RES);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 樹冠：固定亂數撒點（每塊圖磚自己的種子），深色陰影＋樹冠
    let seed = (i * 73856093) ^ (j * 19349663) ^ 0x5bd1e995;
    const rnd = () => ((seed = (seed * 16807 + 11) % 2147483647) & 0xffff) / 0x10000;
    const trees = [];
    for (let t = 0; t < 150; t++) {
      const x = x0 + rnd() * TILE;
      const z = z0 + rnd() * TILE;
      const r = 1.6 + rnd() * 1.6;
      const col = st.treeAt(x, z);
      if (col && rnd() < 0.8) trees.push([x, z, r, col]);
    }
    ctx.fillStyle = '#00000040';
    for (const [x, z, r] of trees) {
      ctx.beginPath();
      ctx.arc(x + 0.8, z + 0.8, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [x, z, r, col] of trees) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, z, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. 道路：深色路肩＋土色路面
    const roads = st.roads.filter(([ax, az, bx, bz, w]) => Math.max(ax, bx) + w > x0 && Math.min(ax, bx) - w < x0 + TILE && Math.max(az, bz) + w > z0 && Math.min(az, bz) - w < z0 + TILE);
    for (const [color, extra] of [['#6e5434', 1.4], ['#c9a56f', 0]]) {
      ctx.strokeStyle = color;
      for (const [ax, az, bx, bz, w] of roads) {
        ctx.lineWidth = w * 2 + extra;
        ctx.beginPath();
        ctx.moveTo(ax, az);
        ctx.lineTo(bx, bz);
        ctx.stroke();
      }
    }
    // 隧道的鐵軌
    ctx.strokeStyle = '#2a241f';
    ctx.lineWidth = 0.6;
    for (const [ax, az, bx, bz] of st.tunnel) {
      ctx.beginPath();
      ctx.moveTo(ax, az);
      ctx.lineTo(bx, bz);
      ctx.stroke();
    }

    // 3. 建築與牆：先畫一層較粗的深色邊，再畫填色
    const list = this.bins.get(`${i},${j}`) || [];
    for (const pass of [0, 1]) {
      for (const s of list) {
        const [fill, edge, extra] = STYLE[s.kind] || ['#8a8070', '#2a2620', 0.4];
        ctx.strokeStyle = ctx.fillStyle = pass ? fill : edge;
        const grow = pass ? 0 : extra;
        if (s.seg) {
          const [ax, az, bx, bz] = s.seg;
          ctx.lineCap = s.kind === 'house' || s.kind === 'church' || s.kind === 'cabin' || s.kind === 'stall' ? 'square' : 'round';
          ctx.lineWidth = s.r * 2 + grow;
          ctx.beginPath();
          ctx.moveTo(ax, az);
          ctx.lineTo(bx, bz);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(s.c[0], s.c[1], s.r + grow / 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // 屋脊：房子中間一條淺色線，看起來像屋頂
    ctx.lineCap = 'butt';
    for (const s of list) {
      if (!s.seg || (s.kind !== 'house' && s.kind !== 'church' && s.kind !== 'cabin')) continue;
      const [ax, az, bx, bz] = s.seg;
      ctx.strokeStyle = s.kind === 'church' ? '#8494b0' : s.kind === 'cabin' ? '#a87a4c' : '#d27556';
      ctx.lineWidth = Math.max(0.5, s.r * 0.35);
      ctx.beginPath();
      ctx.moveTo(ax, az);
      ctx.lineTo(bx, bz);
      ctx.stroke();
    }
    // 迷宮廢墟矮牆（外面的環形迷宮）
    ctx.strokeStyle = '#3e3a33';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [ax, az, bx, bz] of st.maze) {
      if (Math.max(ax, bx) < x0 - 2 || Math.min(ax, bx) > x0 + TILE + 2 || Math.max(az, bz) < z0 - 2 || Math.min(az, bz) > z0 + TILE + 2) continue;
      ctx.moveTo(ax, az);
      ctx.lineTo(bx, bz);
    }
    ctx.stroke();
    return cv;
  }

  /**
   * 把看得到的圖磚畫到 ctx 上。toCanvas = [a, b, c, d, e, f]：世界 (x, z) → 畫布的仿射矩陣；
   * (cx, cz, r)：要涵蓋的世界範圍（圓心與半徑）。
   */
  draw(ctx, m, cx, cz, r) {
    ctx.save();
    ctx.setTransform(...m);
    ctx.imageSmoothingEnabled = true;
    const i0 = Math.floor((cx - r) / TILE);
    const i1 = Math.floor((cx + r) / TILE);
    const j0 = Math.floor((cz - r) / TILE);
    const j1 = Math.floor((cz + r) / TILE);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) ctx.drawImage(this.tile(i, j), i * TILE, j * TILE, TILE + 0.3, TILE + 0.3);
    }
    ctx.restore();
  }
}
