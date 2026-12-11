import { useEffect, useRef } from 'react';
import { WORLD } from '../data/config.js';

const SIZE = 150; // 畫布像素
const VIEW = 30; // 半徑涵蓋的世界距離
const BOSS_ARENA = 9;

/**
 * 右上角圓形小地圖：鏡頭朝向永遠朝上。
 * 動態資料來自 hud.map（HudSnapshot），營地與 BOSS 廣場直接讀 WORLD。
 */
export default function Minimap({ map, compact }) {
  const ref = useRef(null);

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx || !map) return;
    const c = SIZE / 2;
    const k = c / VIEW;
    const fx = -Math.sin(map.yaw);
    const fz = -Math.cos(map.yaw);
    // 世界座標 → 畫布座標（鏡頭前方在上）
    const to = (wx, wz) => {
      const dx = wx - map.x;
      const dz = wz - map.z;
      return [c + (dx * -fz + dz * fx) * k, c - (dx * fx + dz * fz) * k];
    };

    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, c - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#0a1426b8';
    ctx.fillRect(0, 0, SIZE, SIZE);

    const circle = (wx, wz, r, fill, stroke) => {
      const [x, y] = to(wx, wz);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    };
    // 可走範圍、營地安全區、BOSS 廣場
    circle(WORLD.center[0], WORLD.center[1], WORLD.boundsRadius * k, '#3f7a4a66', '#ffffff40');
    circle(WORLD.camp[0], WORLD.camp[2], WORLD.safeRadius * k, '#7dff9a26', '#7dff9a99');
    circle(WORLD.bossSpawn[0], WORLD.bossSpawn[2], BOSS_ARENA * k, '#ff5a4a1f', '#ff5a4a80');

    for (const [x, z] of map.enemies) circle(x, z, 3, '#ff5a4a', '#1c1620');
    if (map.boss) {
      const [x, y] = to(map.boss[0], map.boss[1]);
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
        circle(x, z, 2.5, '#ffffff', null);
        continue;
      }
      const [sx, sy] = to(x, z);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#1c1620';
      ctx.strokeText(mark, sx, sy);
      ctx.fillStyle = mark === '?' ? '#7dff9a' : '#ffd84d';
      ctx.fillText(mark, sx, sy);
    }

    // 北方標記（世界 -Z）：在外圈上
    const nx = c + (0 * -fz + -1 * fx) * (c - 11);
    const ny = c - (0 * fx + -1 * fz) * (c - 11);
    ctx.font = 'bold 11px sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1c1620';
    ctx.strokeText('北', nx, ny);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('北', nx, ny);

    // 玩家：中央的青色箭頭（朝鏡頭方向）
    ctx.fillStyle = '#4fe3ff';
    ctx.strokeStyle = '#1c1620';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(c, c - 8);
    ctx.lineTo(c + 6, c + 6);
    ctx.lineTo(c, c + 3);
    ctx.lineTo(c - 6, c + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [map]);

  if (!map) return null;
  return (
    <div className={`minimap ${compact ? 'compact' : ''}`}>
      <canvas ref={ref} width={SIZE} height={SIZE} />
    </div>
  );
}
