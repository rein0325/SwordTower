import { useEffect, useMemo, useRef } from 'react';
import { zoneImage, drawFeatures, drawWaypoints, drawPlayer, drawFog } from './mapDraw.js';

const SIZE = 640;

/**
 * 大地圖畫布：整個第一層、城鎮名稱、傳送石、玩家位置（北方朝上）。
 * 沒探索過的地方蓋上黑色迷霧（systems/ExplorationSystem.js）；地名、傳送石只在已探索的地方顯示。
 * M 鍵的大地圖和選單的「地圖」頁共用。
 */
export function WorldMapCanvas({ map }) {
  const ref = useRef(null);
  const st = map.static;
  const base = useMemo(() => zoneImage(st, SIZE), [st]);

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const fog = map.fog;
    const seen = (x, z) => !fog || fog.isRevealed(x, z);
    const k = SIZE / (st.radius * 2);
    const to = (x, z) => [(x + st.radius) * k, (z + st.radius) * k];
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.beginPath();
    ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(base, 0, 0);
    drawFeatures(ctx, st, to, k, { detail: false });
    if (fog) drawFog(ctx, fog.canvas, 0, 0, SIZE, SIZE);
    ctx.restore();
    drawWaypoints(
      ctx,
      map.waypoints.filter(([x, z]) => seen(x, z)),
      to,
      7
    );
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
    label('迷宮高塔', st.tower.x, st.tower.z, st.mazeOuter * k + 16);
    // 玩家在地圖圈外（高塔內部）時不畫箭頭
    if (Math.hypot(map.x, map.z) <= st.radius) {
      const [px, py] = to(map.x, map.z);
      drawPlayer(ctx, px, py, -map.yaw, 1.3);
    }
  }, [map, base, st]);

  return <canvas ref={ref} width={SIZE} height={SIZE} className="worldmap-canvas" />;
}

/** M 鍵的大地圖 */
export default function WorldMap({ map, onClose }) {
  return (
    <div className="screen worldmap-screen" onClick={onClose}>
      <div className="worldmap-box" onClick={(e) => e.stopPropagation()}>
        <div className="worldmap-title">
          第一層 試煉之地 <span>{map.zone}</span>
        </div>
        <WorldMapCanvas map={map} />
        <div className="worldmap-hint">
          <span className="wm-wp" /> 傳送石（靠近按 E 傳送）　黑色是還沒探索的地方　<kbd>M</kbd> / <kbd>Esc</kbd> 關閉
        </div>
      </div>
    </div>
  );
}
