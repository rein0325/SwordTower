// 建立 Game、掛載介面；開發模式掛 window.__game 與 window.__dev
import { useEffect, useRef, useState } from 'react';
import { Game } from './game/Game.js';
import Hud from './ui/hud/Hud.jsx';
import { installDevTools } from './game/devTools.js';
import { installDebugMode } from './game/debug/DebugMode.js';

export default function App() {
  const mountRef = useRef(null);
  const overlayRef = useRef(null);
  const gameRef = useRef(null);
  const [hud, setHud] = useState(null);

  useEffect(() => {
    const loading = document.getElementById('loading'); // index.html 裡的載入畫面
    let game;
    try {
      game = new Game(mountRef.current, overlayRef.current);
    } catch (err) {
      console.error(err);
      if (loading) loading.innerHTML = '<b>無法啟動</b><span>這個瀏覽器或顯示卡不支援 WebGL 2。<br />請更新瀏覽器，或在瀏覽器設定裡開啟硬體加速。</span>';
      return undefined;
    }
    if (loading) {
      loading.classList.add('done');
      setTimeout(() => loading.remove(), 700);
    }
    gameRef.current = game;
    if (import.meta.env.DEV) {
      window.__game = game;
      installDevTools(game); // window.__dev 測試指令（docs/測試除錯/測試方法.md）
      if (window.__TOWER_DEBUG) installDebugMode(game); // 除錯版 /debug.html：傳送、加速、飛行、錯誤顯示
    }
    const unsub = game.subscribe(setHud);
    return () => {
      unsub();
      game.dispose();
    };
  }, []);

  return (
    <div className="app">
      <div className="viewport" ref={mountRef} />
      <div className="overlay" ref={overlayRef} />
      {hud && <Hud hud={hud} game={gameRef} />}
    </div>
  );
}
