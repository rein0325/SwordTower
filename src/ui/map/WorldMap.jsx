import { useEffect, useMemo, useRef, useState } from 'react';
import { zoneImage, drawFeatures, drawWaypoints, drawPlayer, drawFog } from './mapDraw.js';
import { sharedTiles } from './mapTiles.js';

const SIZE = 640;
const ZOOMS = [1, 1.5, 2, 3, 4.5, 6, 9];
const TILE_ZOOM = 4.5; // 放大到這個倍率以上改畫詳細圖磚（地面、樹、建築輪廓，和小地圖一樣）

/**
 * 大地圖畫布：整個第一層、城鎮名稱、傳送石、玩家位置（北方朝上）。
 * 可以放大縮小（＋／－按鈕、滑鼠滾輪）與拖曳移動；放大時以玩家為中心。
 * 沒探索過的地方蓋上黑色迷霧（systems/world/ExplorationSystem.js）；地名、傳送石只在已探索的地方顯示。
 * 選單的「地圖」頁（M 鍵直接打開）用這個。
 */
export function WorldMapCanvas({ map, goal = null }) {
  const ref = useRef(null);
  const st = map.static;
  const base = useMemo(() => zoneImage(st, SIZE), [st]);
  const [zi, setZi] = useState(0); // ZOOMS 的索引
  const [pan, setPan] = useState(null); // 拖曳後的中心（世界座標）；null = 跟著玩家（放大時）或地圖中心
  const drag = useRef(null);
  const zoom = ZOOMS[zi];

  const inMap = Math.hypot(map.x, map.z) <= st.radius;
  const center = pan || (zoom > 1 && inMap ? [map.x, map.z] : [0, 0]);

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const fog = map.fog;
    const seen = (x, z) => !fog || fog.isRevealed(x, z);
    const k = (SIZE / (st.radius * 2)) * zoom;
    const [cx, cz] = center;
    const to = (x, z) => [SIZE / 2 + (x - cx) * k, SIZE / 2 + (z - cz) * k];
    // 全圖（世界 -R..R）在畫布上的範圍
    const [ox, oy] = to(-st.radius, -st.radius);
    const full = st.radius * 2 * k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.beginPath();
    ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#0e1420';
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (zoom >= TILE_ZOOM) {
      const tiles = sharedTiles(st);
      tiles.draw(ctx, [k, 0, 0, k, SIZE / 2 - cx * k, SIZE / 2 - cz * k], cx, cz, SIZE / 2 / k);
    } else {
      ctx.drawImage(base, ox, oy, full, full);
      drawFeatures(ctx, st, to, k, { detail: false });
    }
    if (fog) drawFog(ctx, fog.canvas, ox, oy, full, full);
    ctx.restore();
    drawWaypoints(
      ctx,
      map.waypoints.filter(([x, z]) => seen(x, z)),
      to,
      7
    );
    if (goal) {
      const [gx, gy] = to(goal[0], goal[1]);
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#1c1620';
      ctx.strokeText('★', gx, gy + 8);
      ctx.fillStyle = '#ffe14d';
      ctx.fillText('★', gx, gy + 8);
    }
    // 地名（已探索才顯示）
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1c1620';
    ctx.fillStyle = '#ffffff';
    const label = (text, x, z, dy = 0) => {
      if (!seen(x, z)) return;
      const [sx, sy] = to(x, z);
      ctx.strokeText(text, sx, sy + dy);
      ctx.fillText(text, sx, sy + dy);
    };
    for (const t of st.towns) label(t.name, t.x, t.z, -t.r * k - 8);
    label('苔岩廣場', st.plaza.x, st.plaza.z, 22);
    label('迷宮高塔', st.tower.x, st.tower.z, Math.min(st.tower.r * k, SIZE / 3) + 16);
    // 玩家在地圖圈外（高塔內部）時不畫箭頭
    if (inMap) {
      const [px, py] = to(map.x, map.z);
      drawPlayer(ctx, px, py, -map.yaw, 1.3);
    }
  }, [map, base, st, zoom, center[0], center[1]]);

  const setZoom = (i) => {
    const n = Math.max(0, Math.min(ZOOMS.length - 1, i));
    setZi(n);
    if (n === 0) setPan(null);
  };
  const onWheel = (e) => setZoom(zi + (e.deltaY < 0 ? 1 : -1));
  const onDown = (e) => {
    if (zoom <= 1) return;
    drag.current = { x: e.clientX, y: e.clientY, c: center };
  };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const rect = ref.current.getBoundingClientRect();
    const k = (SIZE / (st.radius * 2)) * zoom * (rect.width / SIZE); // 每公尺幾個螢幕像素
    setPan([d.c[0] - (e.clientX - d.x) / k, d.c[1] - (e.clientY - d.y) / k]);
  };
  const onUp = () => (drag.current = null);

  return (
    <div className="worldmap-wrap">
      <canvas
        ref={ref}
        width={SIZE}
        height={SIZE}
        className={`worldmap-canvas ${zoom > 1 ? 'grab' : ''}`}
        onWheel={onWheel}
        onMouseDown={onDown}
        onMouseMove={onMove}
        onMouseUp={onUp}
        onMouseLeave={onUp}
      />
      <div className="worldmap-zoom">
        <button className="btn-small" onClick={() => setZoom(zi + 1)} disabled={zi >= ZOOMS.length - 1} title="放大（滾輪往上）">
          ＋
        </button>
        <span>{zoom}×</span>
        <button className="btn-small" onClick={() => setZoom(zi - 1)} disabled={zi <= 0} title="縮小（滾輪往下）">
          －
        </button>
        <button className="btn-small" onClick={() => setPan(null)} disabled={!pan} title="回到玩家位置">
          ◎
        </button>
      </div>
    </div>
  );
}
