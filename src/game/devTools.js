import { START_TOWN } from '../data/worldMap.js';

/**
 * 開發模式測試工具：window.__dev（只在 dev server 掛上，正式版不會有）。
 * 把每次驗證都要重打的步驟做成一行指令，用法見 docs/改法速查.md 的「測試」。
 *
 *   __dev.start()                 備份玩家存檔 → 開新遊戲 → 跳過登入演出
 *   __dev.end()                   還原玩家存檔、解除自由鏡頭與關霧（測完一定要呼叫）
 *   __dev.go(x, z)                傳送到世界座標；__dev.town(dx, dz) 用起始之鎮中心為原點
 *   __dev.look(yaw, pitch)        設定第三人稱鏡頭角度
 *   __dev.cam([x,y,z], [x,y,z])   自由鏡頭（位置、看向哪裡）；__dev.cam() 解除
 *   __dev.top(cx, cz, h)          正上方俯瞰（自動關霧）
 *   __dev.fog(false)              關霧／開霧
 *   __dev.step(n)                 手動推進 n 幀（預覽分頁的 rAF 會被節流）
 *   __dev.blocked(list)           檢查點位離最近建築的距離 [[名稱, x, z], ...]，預設檢查 NPC
 */

export function installDevTools(game) {
  const T = START_TOWN;
  const SAVE_KEY = game.saves.key; // 除錯版用自己的存檔，備份也分開
  const BAK_KEY = window.__TOWER_DEBUG ? 'claude-bak-save-debug' : 'claude-bak-save';
  let freeCam = null;
  let savedFog = null;
  const origThird = game.camera.updateThird.bind(game.camera);

  const step = (n = 30) => {
    for (let i = 0; i < n; i++) game.frame(1 / 60);
    game.emitHud?.();
  };

  const dev = {
    start() {
      const cur = localStorage.getItem(SAVE_KEY);
      if (cur && !localStorage.getItem(BAK_KEY)) localStorage.setItem(BAK_KEY, cur);
      game.newGame();
      if (game.state === 'boot') game.finishBoot?.();
      step(5);
      return game.state;
    },
    end() {
      const bak = localStorage.getItem(BAK_KEY);
      if (bak) localStorage.setItem(SAVE_KEY, bak);
      else localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(BAK_KEY);
      dev.cam();
      dev.fog(true);
      return bak ? '已還原玩家存檔' : '原本沒有存檔，已清掉測試存檔';
    },
    go(x, z) {
      game.movePlayerTo([x, 0, z]);
      step(30);
      return [Math.round(x), Math.round(z)];
    },
    town(dx, dz) {
      return dev.go(T.x + dx, T.z + dz);
    },
    look(yaw, pitch = 0.25) {
      game.camera.yaw = yaw;
      game.camera.pitch = pitch;
      step(30);
    },
    cam(pos, target) {
      freeCam = pos ? { pos, target } : null;
      game.camera.updateThird = freeCam
        ? function () {
            this.camera.up.set(0, 1, 0);
            this.camera.position.set(...freeCam.pos);
            this.camera.lookAt(...freeCam.target);
          }
        : origThird;
      step(3);
    },
    top(cx = T.x, cz = T.z, h = 520) {
      dev.fog(false);
      dev.cam([cx, h, cz + 0.01], [cx, 0, cz]);
      game.threeCamera.far = Math.max(game.threeCamera.far, h * 2);
      game.threeCamera.updateProjectionMatrix();
      step(3);
    },
    fog(on) {
      if (!on && game.scene.fog) {
        savedFog = game.scene.fog;
        game.scene.fog = null;
      } else if (on && savedFog) {
        game.scene.fog = savedFog;
        savedFog = null;
      }
    },
    step,
    blocked(list) {
      const pts = list || (game.npcs || []).map((n) => [n.name || n.def?.name || 'npc', n.pos.x, n.pos.z]);
      return pts.map(([name, x, z]) => {
        let best = Infinity;
        let kind = '';
        for (const o of game.world.obstacles) {
          if (o.map === 'wall') continue;
          let d;
          if (o.ax === undefined) d = Math.hypot(x - o.x, z - o.z) - o.r;
          else {
            const ex = o.bx - o.ax;
            const ez = o.bz - o.az;
            const t = Math.max(0, Math.min(1, ((x - o.ax) * ex + (z - o.az) * ez) / (ex * ex + ez * ez || 1)));
            d = Math.hypot(x - o.ax - ex * t, z - o.az - ez * t) - o.r;
          }
          if (d < best) {
            best = d;
            kind = o.map || '?';
          }
        }
        return `${name}：離最近的 ${kind} ${best.toFixed(1)} m${best < 0.5 ? '（被擋住！）' : ''}`;
      });
    },
  };
  window.__dev = dev;
}
