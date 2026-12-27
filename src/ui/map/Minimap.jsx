import { useEffect, useRef } from 'react';
import { drawWaypoints, drawPlayer, drawFog } from './mapDraw.js';
import { sharedTiles } from './mapTiles.js';

const SIZE = 170; // 顯示大小（CSS 像素）
const VIEW = 75; // 野外：半徑涵蓋的世界距離（公尺）
const STATION_MARK = { forge: '鍛', kitchen: '廚', alchemy: '藥' };


/**
 * 右上角圓形小地圖。
 * - 野外：以玩家為中心、鏡頭朝向永遠朝上。
 * - 城鎮、高塔某一層裡（hud.map.area）：只畫那一區的完整地圖，北方朝上，區外變暗。
 * 地面、道路、建築輪廓是圖磚（mapTiles.js），怪物、NPC、傳送石等每次重畫。
 */
export default function Minimap({ map, goal = null, compact }) {
  const ref = useRef(null);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!ctx || !map) return;
    const st = map.static;
    const tiles = sharedTiles(st); // 圖磚快取（和大地圖共用）
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(SIZE * dpr);
    if (cv.width !== px) cv.width = cv.height = px;

    const area = map.area ? st.areas.find((a) => a.id === map.area) : null;
    const cx = area ? area.x : map.x;
    const cz = area ? area.z : map.z;
    const view = area ? area.r : VIEW;
    const yaw = area ? 0 : map.yaw; // 區域地圖北方朝上
    const c = SIZE / 2;
    const k = c / view;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    // 世界座標 → 畫布座標（前方在上）
    const to = (wx, wz) => {
      const dx = wx - cx;
      const dz = wz - cz;
      return [c + (dx * -fz + dz * fx) * k, c - (dx * fx + dz * fz) * k];
    };
    // 同一個換算寫成仿射矩陣，給圖磚用
    const a = -fz * k * dpr;
    const b = -fx * k * dpr;
    const cc = fx * k * dpr;
    const d = -fz * k * dpr;
    const m = [a, b, cc, d, c * dpr - (a * cx + cc * cz), c * dpr - (b * cx + d * cz)];

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, px, px);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, c - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#0e1420';
    ctx.fillRect(0, 0, SIZE, SIZE);
    tiles.draw(ctx, m, cx, cz, view * 1.45);
    // 迷霧：用同一個世界→畫布矩陣，把探索圖蓋在全圖範圍上（高塔內部在圈外，不受影響）
    if (map.fog) {
      ctx.setTransform(...m);
      drawFog(ctx, map.fog.canvas, -st.radius, -st.radius, st.radius * 2, st.radius * 2);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 區域地圖：區外蓋一層暗色
    if (area) {
      ctx.fillStyle = '#0a1020b0';
      ctx.beginPath();
      ctx.rect(0, 0, SIZE, SIZE);
      if (area.square) {
        const [x0, y0] = to(area.x - area.square - 1, area.z - area.square - 1);
        const [x1, y1] = to(area.x + area.square + 1, area.z + area.square + 1);
        ctx.rect(x0, y0, x1 - x0, y1 - y0);
      } else {
        const r = area.mask * k;
        ctx.moveTo(c + r, c);
        ctx.arc(c, c, r, 0, Math.PI * 2, true);
      }
      ctx.fill('evenodd');
    }

    // 製作設施（只在城鎮地圖顯示）
    if (area) {
      ctx.font = `bold ${Math.round(9 + (area.r < 100 ? 2 : 0))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [x, z, kind] of st.stations) {
        const [sx, sy] = to(x, z);
        if (Math.hypot(sx - c, sy - c) > c) continue;
        ctx.fillStyle = '#1c1620';
        ctx.beginPath();
        ctx.arc(sx, sy, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffd27a';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#ffd27a';
        ctx.fillText(STATION_MARK[kind] || '工', sx, sy + 0.5);
      }
    }
    drawWaypoints(ctx, map.waypoints, to, 6);

    const dot = (wx, wz, r, fill) => {
      const [x, y] = to(wx, wz);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#1c1620';
      ctx.stroke();
    };
    for (const [x, z] of map.enemies) dot(x, z, 2.8, '#ff5a4a');
    for (const [bx, bz] of map.boss) {
      const [x, y] = to(bx, bz);
      ctx.fillStyle = '#ff2a2a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y - 7);
      ctx.lineTo(x + 7, y);
      ctx.lineTo(x, y + 7);
      ctx.lineTo(x - 7, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [x, z, mark] of map.npcs) {
      if (!mark) {
        dot(x, z, 2.6, '#ffffff');
        continue;
      }
      const [sx, sy] = to(x, z);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#1c1620';
      ctx.strokeText(mark, sx, sy);
      ctx.fillStyle = mark === '?' ? '#7dff9a' : '#ffd84d';
      ctx.fillText(mark, sx, sy);
    }

    // 攻略目標：星號；在範圍外就貼在邊緣
    if (goal) {
      let [gx, gy] = to(goal[0], goal[1]);
      const gd = Math.hypot(gx - c, gy - c);
      const lim = c - 16;
      if (gd > lim) {
        gx = c + ((gx - c) / gd) * lim;
        gy = c + ((gy - c) / gd) * lim;
      }
      ctx.font = 'bold 18px sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#1c1620';
      ctx.strokeText('★', gx, gy);
      ctx.fillStyle = '#ffe14d';
      ctx.fillText('★', gx, gy);
    }

    // 內圈陰影，讓邊緣有立體感
    const g = ctx.createRadialGradient(c, c, c * 0.72, c, c, c);
    g.addColorStop(0, '#00000000');
    g.addColorStop(1, '#00000066');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);

    // 北方標記（世界 -Z）：在外圈上
    const nx = c + -1 * fx * (c - 11);
    const ny = c - -1 * fz * (c - 11);
    ctx.font = 'bold 11px sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1c1620';
    ctx.strokeText('北', nx, ny);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('北', nx, ny);

    // 玩家箭頭：野外固定朝上；區域地圖依鏡頭方向轉
    if (area) {
      const [sx, sy] = to(map.x, map.z);
      drawPlayer(ctx, sx, sy, -map.yaw, 0.85);
    } else drawPlayer(ctx, c, c, 0);
    ctx.restore();
  }, [map, goal]);

  if (!map) return null;
  return (
    <div className={`minimap ${compact ? 'compact' : ''}`}>
      <canvas ref={ref} />
      {map.zone && <div className="minimap-zone">{map.zone}</div>}
    </div>
  );
}
