import { PLAYER } from '../../data/config.js';
import { BOSS_PLAZA, MINE_TOWN, MOUNTAIN, PLAYER_SPAWN, ZONES, toWorld } from '../../data/worldMap.js';
import { heightAt } from '../world/nature/height.js';
import { towerLayout } from '../world/tower/towerLayout.js';

/**
 * 除錯版（開 /debug.html，或 npm run debug）：和正式版同一份程式，只是多了這些：
 *   - 存檔分開（SaveSystem 用 '-debug' 鍵），不會動到正式存檔
 *   - 跳過標題與登入演出，直接進遊戲；預設無敵、體力無限
 *   - 數字鍵 1~0 傳送、= / - 調移動速度、N 飛行穿牆、K 無敵、O 霧、` 說明
 *   - 畫面上直接顯示錯誤（同樣的錯誤合併計數）、座標、區域、FPS
 *   - 塔內往上的樓梯冒金色光柱，穿牆看得到（TowerSystem.setDebugGlow）
 * 只在 dev server 掛上（App.jsx 檢查 import.meta.env.DEV 與 window.__TOWER_DEBUG）。
 */
export function installDebugMode(game) {
  const L = towerLayout();
  const spots = [
    ['1', '起始之鎮廣場', () => [PLAYER_SPAWN[0], PLAYER_SPAWN[2]]],
    ['2', '礦工小鎮', () => [MINE_TOWN.x, MINE_TOWN.z + 8]],
    ['3', '苔岩廣場', () => [BOSS_PLAZA.x, BOSS_PLAZA.z]],
    ['4', '礦坑南口（柵欄內）', () => toWorld(MOUNTAIN.u0 + 12)],
    ['5', '礦坑北口', () => toWorld(MOUNTAIN.u1 + 10)],
    ['6', '塔下小鎮（高塔門口）', () => L.outside],
    ['7', '高塔 1 樓', () => L.floors[0].entry, true],
    ['8', '高塔 2 樓', () => L.floors[1]?.entry, true],
    ['9', '高塔 3 樓', () => L.floors[2]?.entry, true],
    ['0', '塔頂王座', () => L.throne.entry, true],
  ];

  const st = { speed: 1, fly: false, god: true, fog: true, help: true, savedFog: null };
  game.debugState = st; // 測試工具要能關掉無敵（tools/playtest/playbot.js）
  const base = { walk: PLAYER.walkSpeed, run: PLAYER.runSpeed };
  const errors = new Map(); // 訊息 -> { n, where, kind }
  let dirty = true; // 錯誤清單有變，下一幀重畫

  // ---------- 錯誤收集 ----------
  const addError = (msg, where = '', kind = 'error') => {
    const key = String(msg).slice(0, 300);
    const e = errors.get(key);
    if (e) e.n++;
    else errors.set(key, { n: 1, where, kind, t: new Date().toLocaleTimeString() });
    dirty = true;
  };
  const firstFrame = (stack) => (stack || '').split('\n').find((l) => l.includes('/src/'))?.trim() || '';
  (window.__debugEarly || []).forEach((m) => addError(m, '載入時'));
  window.addEventListener('error', (e) => addError(e.message, firstFrame(e.error?.stack) || `${e.filename}:${e.lineno}`));
  window.addEventListener('unhandledrejection', (e) => addError(e.reason?.message || e.reason, firstFrame(e.reason?.stack)));
  const origErr = console.error.bind(console);
  const origWarn = console.warn.bind(console);
  console.error = (...a) => {
    origErr(...a);
    addError(a.map((x) => (x instanceof Error ? x.message : String(x))).join(' '), firstFrame(new Error().stack.split('\n').slice(2).join('\n')));
  };
  console.warn = (...a) => {
    origWarn(...a);
    addError(a.map(String).join(' '), '', 'warn');
  };

  // ---------- 畫面面板 ----------
  const css = 'position:fixed;z-index:9999;font:12px/1.45 Consolas,monospace;color:#e8f0ff;background:rgba(8,12,20,.78);border-radius:6px;padding:6px 9px;';
  const info = document.createElement('div');
  info.style.cssText = css + 'left:8px;bottom:8px;pointer-events:none;white-space:pre;';
  const errBox = document.createElement('div');
  errBox.style.cssText = css + 'left:50%;top:8px;transform:translateX(-50%);max-width:70vw;max-height:40vh;overflow:auto;border:1px solid #ff5a5a;display:none;cursor:pointer;';
  errBox.title = '點一下（或按 Delete）清除';
  errBox.onclick = () => clearErrors();
  document.body.append(info, errBox);

  const clearErrors = () => {
    errors.clear();
    dirty = true;
  };
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const drawErrors = () => {
    dirty = false;
    if (!errors.size) {
      errBox.style.display = 'none';
      return;
    }
    const nErr = [...errors.values()].filter((e) => e.kind === 'error').length;
    errBox.style.display = 'block';
    errBox.style.borderColor = nErr ? '#ff5a5a' : '#ffc94a';
    errBox.innerHTML =
      `<b style="color:${nErr ? '#ff7a7a' : '#ffd27a'}">錯誤 ${nErr}・警告 ${errors.size - nErr}</b>　<span style="opacity:.6">點一下或按 Delete 清除；完整內容在 F12 主控台</span>` +
      [...errors.entries()]
        .map(([m, e]) => `<div style="margin-top:4px;color:${e.kind === 'error' ? '#ffb0b0' : '#ffe2a0'}">${e.t} ${e.n > 1 ? `<b>×${e.n}</b> ` : ''}${esc(m)}${e.where ? `<div style="opacity:.6;padding-left:1em">${esc(e.where)}</div>` : ''}</div>`)
        .join('');
  };

  let fps = 60;
  let last = performance.now();
  let infoTimer = 0;
  const drawInfo = () => {
    const p = game.player;
    const zoneId = game.zones.zone;
    const flags = [st.god && '無敵', st.fly && '飛行穿牆', !st.fog && '無霧'].filter(Boolean).join('・') || '—';
    const lines = [
      `除錯版　FPS ${fps.toFixed(0)}　狀態 ${game.state}`,
      `座標 x ${p.pos.x.toFixed(1)}  y ${p.pos.y.toFixed(1)}  z ${p.pos.z.toFixed(1)}　地面 ${game.collision.groundAt(p.pos.x, p.pos.z, p.pos.y + 0.5).toFixed(1)}`,
      `區域 ${ZONES[zoneId]?.name || zoneId || '—'}　怪物 ${game.enemies.filter((e) => e.alive && e.active !== false).length} 隻`,
      `速度 ×${st.speed}　${flags}`,
    ];
    if (st.help) {
      lines.push(
        '',
        '` 說明開關　= / - 速度加減　N 飛行穿牆（空白上升、X 下降）',
        'K 無敵　O 霧　Delete 清除錯誤',
        ...spots.map(([k, name]) => `${k}  ${name}`),
      );
    }
    info.textContent = lines.join('\n');
  };

  // ---------- 功能 ----------
  const setSpeed = (s) => {
    st.speed = Math.max(1, Math.min(32, s));
    PLAYER.walkSpeed = base.walk * st.speed;
    PLAYER.runSpeed = base.run * st.speed;
    game.effects.toast(`移動速度 ×${st.speed}`, '#9fe0ff');
  };
  const teleport = ([k, name, at, inside]) => {
    const xz = at();
    if (!xz) return;
    const [x, z] = xz;
    game.movePlayerTo([x, inside ? 0 : heightAt(x, z), z]);
    game.effects.toast(`傳送：${name}`, '#9fe0ff');
  };
  const setFog = (on) => {
    st.fog = on;
    if (!on && game.scene.fog) {
      st.savedFog = game.scene.fog;
      game.scene.fog = null;
    } else if (on && st.savedFog) {
      game.scene.fog = st.savedFog;
      st.savedFog = null;
    }
  };

  // 無敵：不受傷、不破防；體力在 frame 裡補滿
  const p = game.player;
  const origHit = p.takeHit.bind(p);
  const origBreak = p.guardBreak.bind(p);
  p.takeHit = (...a) => (st.god ? undefined : origHit(...a));
  p.guardBreak = (...a) => (st.god ? undefined : origBreak(...a));

  // 飛行：不受重力、不被牆擋；空白上升、X 下降
  const origVert = p.updateVertical.bind(p);
  p.updateVertical = (dt, g) => {
    if (!st.fly) return origVert(dt, g);
    const up = (g.input.down('Space') ? 1 : 0) - (g.input.down('KeyX') ? 1 : 0);
    p.pos.y = Math.max(g.collision.groundAt(p.pos.x, p.pos.z, p.pos.y), p.pos.y + up * 8 * Math.sqrt(st.speed) * dt);
    p.vy = 0;
    p.onGround = false;
  };
  const origResolve = game.collision.resolve.bind(game.collision);
  game.collision.resolve = (b) => (st.fly && b === p ? undefined : origResolve(b));

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
    const spot = spots.find(([k]) => e.code === `Digit${k}`);
    const playing = game.state === 'playing';
    if (e.code === 'Backquote') st.help = !st.help;
    else if (e.code === 'Delete') clearErrors();
    else if (!playing) return;
    else if (spot) teleport(spot);
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') setSpeed(st.speed * 2);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') setSpeed(st.speed / 2);
    else if (e.code === 'KeyN') {
      st.fly = !st.fly;
      if (!st.fly) p.onGround = false; // 關掉後自然落地
      game.effects.toast(st.fly ? '飛行穿牆：開（空白上升、X 下降）' : '飛行穿牆：關', '#9fe0ff');
    } else if (e.code === 'KeyK') {
      st.god = !st.god;
      game.effects.toast(st.god ? '無敵：開' : '無敵：關', '#9fe0ff');
    } else if (e.code === 'KeyO') setFog(!st.fog);
    drawInfo();
  });

  // 每幀：無敵補滿、更新面板
  const origFrame = game.frame.bind(game);
  game.frame = (dt) => {
    origFrame(dt);
    const now = performance.now();
    fps += (1000 / Math.max(1, now - last) - fps) * 0.05;
    last = now;
    if (st.god) {
      p.hp = Math.max(p.hp, p.stats.hp);
      p.stamina = p.stats.stamina;
    }
    infoTimer -= dt;
    if (infoTimer <= 0) {
      infoTimer = 0.2;
      drawInfo();
    }
    if (dirty) drawErrors();
  };

  // 直接進遊戲：有除錯存檔就讀，沒有就開新遊戲；跳過登入演出
  if (game.state === 'title') {
    if (game.saves.hasSave) game.continueGame();
    else game.newGame();
    game.finishBoot(game.char.name || '除錯員');
  }
  game.tower.setDebugGlow(true); // 塔內往上的樓梯冒金色光柱（穿牆看得到）
  drawInfo();
  window.__debug = { st, teleport: (i) => teleport(spots[i]), setSpeed, errors, clearErrors };
}
