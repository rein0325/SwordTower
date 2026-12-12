import { useEffect, useMemo, useRef } from 'react';
import { zoneImage, drawFeatures, drawWaypoints, drawPlayer } from './mapDraw.js';

const SIZE = 640;

/** M 鍵的大地圖：整個第一層、城鎮名稱、傳送石、玩家位置（北方朝上） */
export default function WorldMap({ map, onClose }) {
  const ref = useRef(null);
  const st = map.static;
  const base = useMemo(() => zoneImage(st, SIZE), [st]);

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const k = SIZE / (st.radius * 2);
    const to = (x, z) => [(x + st.radius) * k, (z + st.radius) * k];
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.beginPath();
    ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(base, 0, 0);
    drawFeatures(ctx, st, to, k, { detail: false });
    ctx.restore();
    drawWaypoints(ctx, map.waypoints, to, 7);
    // 地名
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1c1620';
    ctx.fillStyle = '#ffffff';
    const label = (text, x, z, dy = 0) => {
      const [sx, sy] = to(x, z);
      ctx.strokeText(text, sx, sy + dy);
      ctx.fillText(text, sx, sy + dy);
    };
    for (const t of st.towns) label(t.name, t.x, t.z, -t.r * k - 8);
    label('苔岩廣場', st.plaza.x, st.plaza.z, 22);
    label('迷宮高塔', st.tower.x, st.tower.z, st.mazeOuter * k + 16);
    const [px, py] = to(map.x, map.z);
    drawPlayer(ctx, px, py, -map.yaw, 1.3);
  }, [map, base, st]);

  return (
    <div className="screen worldmap-screen" onClick={onClose}>
      <div className="worldmap-box" onClick={(e) => e.stopPropagation()}>
        <div className="worldmap-title">第一層 試煉之地 <span>{map.zone}</span></div>
        <canvas ref={ref} width={SIZE} height={SIZE} />
        <div className="worldmap-hint">
          <span className="wm-wp" /> 傳送石（靠近按 E 傳送）　<kbd>M</kbd> / <kbd>Esc</kbd> 關閉
        </div>
      </div>
    </div>
  );
}
