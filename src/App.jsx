import { useEffect, useRef, useState } from 'react';
import { Game } from './game/Game.js';
import Hud from './ui/Hud.jsx';
import { installDevTools } from './game/devTools.js';
import { installDebugMode } from './game/debug/DebugMode.js';

export default function App() {
  const mountRef = useRef(null);
  const overlayRef = useRef(null);
  const gameRef = useRef(null);
  const [hud, setHud] = useState(null);

  useEffect(() => {
    const game = new Game(mountRef.current, overlayRef.current);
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
