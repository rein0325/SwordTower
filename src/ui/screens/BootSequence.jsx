import { useEffect, useRef, useState } from 'react';

/**
 * 登入演出「登塔同步」：每次進遊戲都會播。
 * 時間軸（秒）：
 *   0    心跳光點
 *   1.0  光點長成線條，畫出塔的剖面
 *   2.6  塔一層層亮起＋系統檢查文字
 *   T_NAME  識別名稱（新遊戲在這裡停下等玩家輸入）
 *   T_RUSH  鏡頭沿塔往上衝，白閃
 *   T_SKY   白光散開成第一層天空，浮出標題
 *   T_END   「點擊或按任意鍵進入」
 * 任意鍵／點擊可跳過；結束時呼叫 game.finishBoot(name)。
 */
const FLOORS = 7;
const T_DRAW = 1.0;
const T_LIGHT = 2.6;
const T_NAME = 4.2;
const T_RUSH = 4.9;
const T_SKY = 6.1;
const T_END = 7.4;
const FADE = 0.7;
const NAME_MAX = 12;

const CHECKS = [
  { t: 3.4, label: '空間座標', value: '確認' },
  { t: 3.8, label: '記憶錨點', value: '確認' },
];

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const easeIn = (x) => x * x * x;

/** 塔第 i 層的梯形（底寬 → 頂寬），座標以畫面中心為原點、高度 h */
function floorShape(i, h) {
  const total = h * 0.62;
  const fh = total / FLOORS;
  const y0 = total / 2 - i * fh;
  const y1 = y0 - fh * 0.86;
  const w = (k) => h * (0.17 - k * 0.016);
  return { y0, y1, b: w(i), t: w(i + 0.86) };
}

function drawScene(ctx, W, H, t) {
  ctx.fillStyle = '#060a15';
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  const cy = H / 2;
  const h = H;

  // ---- 天空（白閃之後） ----
  if (t >= T_SKY) {
    const k = clamp((t - T_SKY) / 1.0);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#5fa8e8');
    sky.addColorStop(0.6, '#a9d6f7');
    sky.addColorStop(1, '#eaf6ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = `rgba(255,255,255,${1 - k})`;
    ctx.fillRect(0, 0, W, H);
    return;
  }

  // ---- 心跳光點 ----
  if (t < T_DRAW + 0.4) {
    const fade = 1 - clamp((t - T_DRAW) / 0.4);
    const beat = Math.max(Math.exp(-((t % 0.5) * 9)), 0.25);
    const r = 3 + beat * 6;
    const g = ctx.createRadialGradient(cx, cy + h * 0.31, 0, cx, cy + h * 0.31, r * 6);
    g.addColorStop(0, `rgba(170,235,255,${0.9 * fade})`);
    g.addColorStop(1, 'rgba(111,211,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy + h * 0.31, r * 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- 衝刺：塔往下掉、放大，速度線 ----
  const rush = clamp((t - T_RUSH) / (T_SKY - T_RUSH));
  const e = easeIn(rush);
  ctx.save();
  ctx.translate(cx, cy + e * h * 1.6);
  ctx.scale(1 + e * 2.2, 1 + e * 2.2);

  // ---- 塔的線稿 ----
  const drawP = clamp((t - T_DRAW) / (T_LIGHT - T_DRAW));
  ctx.lineJoin = 'round';
  for (let i = 0; i < FLOORS; i++) {
    const lp = clamp(drawP * FLOORS - i);
    if (lp <= 0) break;
    const f = floorShape(i, h);
    const lit = clamp((t - (T_LIGHT + i * 0.22)) / 0.25);
    if (lit > 0) {
      const g = ctx.createLinearGradient(0, f.y0, 0, f.y1);
      g.addColorStop(0, `rgba(255,215,106,${0.32 * lit})`);
      g.addColorStop(1, `rgba(111,211,255,${0.12 * lit})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-f.b, f.y0);
      ctx.lineTo(-f.t, f.y1);
      ctx.lineTo(f.t, f.y1);
      ctx.lineTo(f.b, f.y0);
      ctx.closePath();
      ctx.fill();
    }
    // 左右兩邊往上長，再補頂邊
    const side = Math.hypot(f.b - f.t, f.y0 - f.y1);
    const top = f.t * 2;
    const len = side * 2 + top;
    ctx.strokeStyle = lit > 0.5 ? '#ffe9a8' : '#6fd3ff';
    ctx.lineWidth = 2;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 10;
    ctx.setLineDash([len * lp, len]);
    ctx.beginPath();
    ctx.moveTo(-f.b, f.y0);
    ctx.lineTo(-f.t, f.y1);
    ctx.lineTo(f.t, f.y1);
    ctx.lineTo(f.b, f.y0);
    ctx.stroke();
    ctx.setLineDash([]);
    // 窗戶
    if (lit > 0) {
      ctx.fillStyle = `rgba(255,240,190,${lit})`;
      const wy = (f.y0 + f.y1) / 2;
      for (const wx of [-0.45, 0, 0.45]) ctx.fillRect(wx * f.t - 3, wy - 5, 6, 10);
    }
  }
  // 塔頂尖
  const tip = clamp(drawP * FLOORS - FLOORS);
  const topF = floorShape(FLOORS - 1, h);
  if (drawP >= 1 || tip > 0) {
    const peak = topF.y1 - h * 0.08;
    ctx.beginPath();
    ctx.moveTo(-topF.t, topF.y1);
    ctx.lineTo(0, peak);
    ctx.lineTo(topF.t, topF.y1);
    ctx.stroke();
    const glow = clamp((t - (T_LIGHT + FLOORS * 0.22)) / 0.3);
    if (glow > 0) {
      const g = ctx.createRadialGradient(0, peak, 0, 0, peak, 40);
      g.addColorStop(0, `rgba(255,255,255,${glow})`);
      g.addColorStop(1, 'rgba(255,230,150,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, peak, 40, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.shadowBlur = 0;
  ctx.restore();

  // ---- 速度線 ----
  if (rush > 0) {
    const n = Math.floor(10 + rush * 70);
    for (let k = 0; k < n; k++) {
      const seed = (k * 9301 + 49297) % 233280;
      const x = (seed / 233280) * W;
      const speed = 0.6 + ((k * 37) % 10) / 10;
      const y = ((t * 900 * speed + k * 137) % (H + 300)) - 150;
      const len = 40 + rush * 220 * speed;
      ctx.strokeStyle = `rgba(190,235,255,${0.15 + rush * 0.5})`;
      ctx.lineWidth = 1 + speed;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + len);
      ctx.stroke();
    }
  }

  // ---- 白閃 ----
  const flash = clamp((rush - 0.7) / 0.3);
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${flash})`;
    ctx.fillRect(0, 0, W, H);
  }
}

export default function BootSequence({ boot, g }) {
  const canvasRef = useRef(null);
  const timeRef = useRef(0);
  const firedRef = useRef(new Set());
  const nameRef = useRef(boot?.name || '');
  const [t, setT] = useState(0);
  const [name, setName] = useState(boot?.needName ? '' : boot?.name || '');
  const [named, setNamed] = useState(!boot?.needName);
  const [leaving, setLeaving] = useState(-1); // 淡出開始的時間；-1 = 尚未離開
  const inputRef = useRef(null);
  // 讓時間軸讀得到最新的「是否已命名」與名字
  const namedRef = useRef(named);
  namedRef.current = named;
  nameRef.current = name;

  const needName = !named;

  // 主時間軸
  useEffect(() => {
    let raf;
    let last = performance.now();
    const sfx = g()?.audio;
    const fire = (key, fn) => {
      if (firedRef.current.has(key)) return;
      firedRef.current.add(key);
      try {
        fn();
      } catch {
        /* 音效失敗不影響演出 */
      }
    };
    const step = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      let time = timeRef.current + dt;
      // 新遊戲：停在輸入名字
      if (!namedRef.current && time > T_NAME + 0.3) time = T_NAME + 0.3;
      timeRef.current = time;

      if (sfx) {
        if (time > 0.1) fire('p1', () => sfx.bootPulse());
        if (time > 0.6) fire('p2', () => sfx.bootPulse());
        for (let i = 0; i < FLOORS; i++) if (time > T_LIGHT + i * 0.22) fire(`s${i}`, () => sfx.bootStep(i));
        CHECKS.forEach((c, i) => time > c.t && fire(`c${i}`, () => sfx.bootCheck()));
        if (time > T_RUSH) fire('rush', () => sfx.bootRush());
        if (time > T_SKY - 0.15) fire('chord', () => sfx.bootChord());
      }

      const cv = canvasRef.current;
      if (cv) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = window.innerWidth;
        const H = window.innerHeight;
        if (cv.width !== W * dpr || cv.height !== H * dpr) {
          cv.width = W * dpr;
          cv.height = H * dpr;
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); // drawScene 用 CSS 像素
        drawScene(ctx, W, H, time);
      }
      setT(time);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // 開發模式測試用：window.__boot.seek(秒) 跳到時間軸某處
    if (import.meta.env.DEV) window.__boot = { seek: (s) => (timeRef.current = s), get t() { return timeRef.current; } };
    return () => {
      cancelAnimationFrame(raf);
      if (import.meta.env.DEV) delete window.__boot;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 輸入框出現時自動聚焦
  useEffect(() => {
    if (needName && t >= T_NAME) inputRef.current?.focus();
  }, [needName, t >= T_NAME]); // eslint-disable-line react-hooks/exhaustive-deps

  // 淡出結束 → 交給遊戲
  useEffect(() => {
    if (leaving >= 0 && t - leaving >= FADE) g()?.finishBoot(nameRef.current.trim() || '旅人');
  }, [t, leaving]); // eslint-disable-line react-hooks/exhaustive-deps

  // 跳過／進入
  useEffect(() => {
    const advance = () => {
      const time = timeRef.current;
      if (leaving >= 0) return;
      if (!namedRef.current) {
        if (time < T_NAME) timeRef.current = T_NAME;
        return;
      }
      if (time < T_END) timeRef.current = T_END;
      else setLeaving(time);
    };
    const onKey = (e) => {
      if (e.target instanceof HTMLElement && e.target.matches('input')) return;
      if (e.repeat) return;
      advance();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', advance);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', advance);
    };
  }, [leaving]);

  const submitName = () => {
    const n = name.trim().slice(0, NAME_MAX) || '旅人';
    setName(n);
    setNamed(true);
    timeRef.current = Math.max(timeRef.current, T_NAME + 0.3);
  };

  const sync = Math.round(clamp((t - 2.8) / 0.6) * 100);
  const typed = boot?.needName ? name : (boot?.name || '').slice(0, Math.floor(clamp((t - T_NAME) / 0.4) * 20));
  const inSky = t >= T_SKY;
  const opacity = leaving >= 0 ? 1 - clamp((t - leaving) / FADE) : 1;

  return (
    <div className="boot-screen" style={{ opacity }}>
      <canvas ref={canvasRef} className="boot-canvas" />

      {!inSky && t >= T_DRAW && t < T_RUSH + 0.4 && (
        <div className="boot-log" style={{ opacity: 1 - clamp((t - T_RUSH) / 0.4) }}>
          <div className="boot-line">意識接入中{'.'.repeat(1 + (Math.floor(t * 3) % 3))}</div>
          {t >= 2.8 && (
            <div className="boot-line">
              神經同步<span className={sync >= 100 ? 'ok' : ''}>{sync}%</span>
            </div>
          )}
          {CHECKS.map(
            (c) =>
              t >= c.t && (
                <div key={c.label} className="boot-line">
                  {c.label}
                  <span className="ok">{c.value}</span>
                </div>
              ),
          )}
          {t >= T_NAME && (
            <div className="boot-line boot-name">
              識別名稱
              {needName ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitName();
                  }}
                >
                  <input
                    ref={inputRef}
                    value={name}
                    maxLength={NAME_MAX}
                    placeholder="輸入你的名字"
                    onChange={(e) => setName(e.target.value)}
                    onMouseDown={(e) => e.stopPropagation()}
                  />
                  <button type="submit" onMouseDown={(e) => e.stopPropagation()}>
                    確定
                  </button>
                </form>
              ) : (
                <span className="ok">{typed}</span>
              )}
            </div>
          )}
        </div>
      )}

      {inSky && (
        <div className="boot-welcome" style={{ opacity: clamp((t - T_SKY - 0.3) / 0.6) }}>
          <div className="boot-sub">同步完成 · {name || boot?.name}</div>
          <h1>歡迎來到 TOWER</h1>
          <div className="boot-floor">第一層　試煉之地</div>
          {t >= T_END && leaving < 0 && <div className="boot-enter">— 點擊或按任意鍵進入 —</div>}
        </div>
      )}

      {t < T_END && leaving < 0 && <div className="boot-skip">{needName && t >= T_NAME ? 'Enter 確定' : '任意鍵跳過'}</div>}
    </div>
  );
}
