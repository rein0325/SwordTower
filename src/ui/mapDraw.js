/**
 * 小地圖與大地圖共用的繪製：輸入地圖靜態資料（hud.map.static）與一個「世界座標 → 畫布座標」的函式。
 */
export const ZONE_COLORS = {
  start: '#8d8473',
  mine: '#86745c',
  tower: '#9a96a6',
  forest: '#2f5a2a',
  plains: '#4f8240',
  plaza: '#77735f',
  tunnel: '#5b544c',
  highland: '#76733f',
  maze: '#6e685a',
};

/** 把區域格子畫成一張圖（大地圖底圖，只畫一次） */
export function zoneImage(st, size) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const x = cv.getContext('2d');
  const c = size / st.grid;
  for (let j = 0; j < st.grid; j++) {
    for (let i = 0; i < st.grid; i++) {
      const z = st.zones[j * st.grid + i];
      if (!z) continue;
      x.fillStyle = ZONE_COLORS[z];
      x.fillRect(i * c, j * c, c + 0.6, c + 0.6);
    }
  }
  return cv;
}

/** 道路、山脈、隧道、迷宮、水池、城鎮；k = 每公尺幾像素（線寬用） */
export function drawFeatures(ctx, st, to, k, { detail = true } = {}) {
  const line = (pts, color, w) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    for (const [ax, az, bx, bz] of pts) {
      const [x1, y1] = to(ax, az);
      const [x2, y2] = to(bx, bz);
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  // 山脈：兩條山腳線之間
  {
    const [[a0, a1], [b0, b1]] = st.mountain;
    const pts = [to(...a0), to(...a1), to(...b1), to(...b0)];
    ctx.fillStyle = '#7d756c';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
  }
  line(st.tunnel, '#2a2520', Math.max(2, 9 * k));
  line(st.roads.map((r) => r.slice(0, 4)), '#b08a58', Math.max(1.5, 8 * k));
  if (detail) line(st.maze, '#3e3a33', Math.max(1, 1.6 * k));
  ctx.fillStyle = '#4f8fc0';
  for (const [x, z, r] of st.ponds) {
    const [sx, sy] = to(x, z);
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(2, r * k), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of st.towns) {
    const [sx, sy] = to(t.x, t.z);
    if (t.moat) {
      ctx.strokeStyle = '#4f8fc0';
      ctx.lineWidth = Math.max(1.5, 12 * k);
      ctx.beginPath();
      ctx.arc(sx, sy, (t.moat - 6) * k, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#e8dcc2';
    ctx.lineWidth = Math.max(1.5, 3 * k);
    ctx.beginPath();
    ctx.arc(sx, sy, t.r * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  {
    const [sx, sy] = to(st.tower.x, st.tower.z);
    ctx.fillStyle = '#e9e4f2';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(3, st.tower.r * k), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** 傳送石：開啟的是青色菱形，未開啟是灰色 */
export function drawWaypoints(ctx, list, to, s = 5) {
  for (const [x, z, open] of list) {
    const [sx, sy] = to(x, z);
    ctx.fillStyle = open ? '#7fd8ff' : '#6a707a';
    ctx.strokeStyle = '#1c1620';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy - s);
    ctx.lineTo(sx + s * 0.7, sy);
    ctx.lineTo(sx, sy + s);
    ctx.lineTo(sx - s * 0.7, sy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

/** 玩家箭頭：angle = 0 朝畫布上方 */
export function drawPlayer(ctx, x, y, angle, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#4fe3ff';
  ctx.strokeStyle = '#1c1620';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -8 * s);
  ctx.lineTo(6 * s, 6 * s);
  ctx.lineTo(0, 3 * s);
  ctx.lineTo(-6 * s, 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** 迷霧：把探索圖（未探索＝黑）拉伸畫到 (x, y, w, h)，邊緣用平滑放大柔化 */
export function drawFog(ctx, fogCanvas, x, y, w, h) {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha = 0.96;
  ctx.drawImage(fogCanvas, x, y, w, h);
  ctx.restore();
}
