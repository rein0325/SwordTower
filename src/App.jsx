import { useEffect, useRef, useState } from 'react';
import { Game } from './game/Game.js';
import Hud from './ui/Hud.jsx';
import { installDevTools } from './game/devTools.js';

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
      installDevTools(game); // window.__dev 測試指令（docs/改法速查.md）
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
