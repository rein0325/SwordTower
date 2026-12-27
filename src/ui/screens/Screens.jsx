import { useState } from 'react';
import { SettingsPage } from '../menu/SettingsPage.jsx';

// 全畫面的畫面：標題、暫停、死亡、通關。樣式在 styles/8_screens.css。

const fmtTime = (s) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} 小時 ${m} 分` : `${m} 分 ${String(Math.floor(s % 60)).padStart(2, '0')} 秒`;
};

const CONTROLS = [
  ['WASD', '移動'],
  ['滑鼠', '轉動視角'],
  ['左鍵', '攻擊，連按三段連擊'],
  ['右鍵按住', '格檔；紅光時按下＝完美格檔'],
  ['Shift', '衝刺閃避，按住持續奔跑'],
  ['空白鍵', '跳躍'],
  ['R T F G', '主動技能（隨等級學會）'],
  ['Q', '快捷欄：藥水或料理'],
  ['E', '互動：對話、採集、製作、傳送'],
  ['Tab', '選單：裝備、配點、技能'],
  ['M B V', '地圖、背包、裝備武器'],
  ['Esc', '暫停'],
];

function Controls() {
  return (
    <div className="sc-controls">
      {CONTROLS.map(([k, v]) => (
        <div key={k}>
          <span className="sc-keys">
            {k.split(' ').map((x) => (
              <kbd key={x}>{x}</kbd>
            ))}
          </span>
          <span>{v}</span>
        </div>
      ))}
    </div>
  );
}

/** 標題與暫停共用的右側說明卡 */
function SidePanel({ view, hud, g, onClose }) {
  if (!view) return null;
  return (
    <div className="menu-panel sc-side">
      <div className="sc-side-head">
        <h2>{view === 'settings' ? '設定' : '操作說明'}</h2>
        <button className="btn-small" onClick={onClose}>
          關閉
        </button>
      </div>
      {view === 'settings' ? <SettingsPage settings={hud.settings} game={g()} /> : <Controls />}
    </div>
  );
}

export function TitleScreen({ hud, g }) {
  const [side, setSide] = useState(null);
  const [ask, setAsk] = useState(false);
  const save = hud.saveInfo;
  const open = (v) => {
    setAsk(false);
    setSide(side === v ? null : v);
  };
  return (
    <div className="sc-title">
      <div className="sc-col">
        <h1>
          <small>PROJECT</small>
          TOWER
        </h1>
        <p className="sc-tag">一層一層往上爬，直到看見塔頂的天空。</p>
        <nav className="sc-nav">
          {save && (
            <button className="main" onClick={() => g()?.continueGame()}>
              繼續冒險
              <small>
                {save.name || '劍士'}　Lv {save.level}　{fmtTime(save.playTime)}
              </small>
            </button>
          )}
          <button className={save ? '' : 'main'} onClick={() => (save ? setAsk(true) : g()?.newGame())}>
            新的冒險
          </button>
          <button onClick={() => open('settings')}>設定</button>
          <button onClick={() => open('controls')}>操作說明</button>
        </nav>
        {ask && (
          <div className="menu-panel sc-ask">
            <p>
              開始新的冒險會覆蓋「{save?.name || '劍士'}」Lv {save?.level} 的存檔，而且無法復原。
            </p>
            <div>
              <button className="btn-small danger" onClick={() => g()?.newGame()}>
                覆蓋並開始
              </button>
              <button className="btn-small" onClick={() => setAsk(false)}>
                保留存檔
              </button>
            </div>
          </div>
        )}
      </div>
      <SidePanel view={side} hud={hud} g={g} onClose={() => setSide(null)} />
      <div className="sc-version">第一層 試煉之地</div>
    </div>
  );
}

export function PauseScreen({ hud, g }) {
  const [side, setSide] = useState(null);
  const open = (v) => setSide(side === v ? null : v);
  return (
    <div className="sc-pause">
      <div className="sc-col">
        <h2>暫停</h2>
        <p className="sc-tag">
          {hud.map.zone}　Lv {hud.level}　{fmtTime(hud.playTime)}
        </p>
        <nav className="sc-nav">
          <button className="main" onClick={() => g()?.resume()}>
            繼續遊戲
          </button>
          <button onClick={() => open('settings')}>設定</button>
          <button onClick={() => open('controls')}>操作說明</button>
          <button onClick={() => g()?.exitToTitle()}>存檔並回到標題</button>
        </nav>
      </div>
      <SidePanel view={side} hud={hud} g={g} onClose={() => setSide(null)} />
    </div>
  );
}

const TIPS = [
  '怪物眼睛閃紅光後立刻按右鍵，就能完美格檔，讓牠僵直並受到更多傷害。',
  '雙手高舉的重擊無法普通格檔。用 Shift 衝刺閃開，或抓準時機完美格檔。',
  '料理和藥劑可以放進快捷欄。出發前先吃一份，打起來輕鬆很多。',
  '打不過的時候先接公會委託，換一把好武器再回來。',
  '衝刺前段是無敵的，往攻擊的方向衝過去也可以。',
];

export function DeadScreen({ hud, g }) {
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  return (
    <div className="sc-end dead">
      <h2>你倒下了</h2>
      <p>{tip}</p>
      <nav className="sc-nav">
        <button className="main" onClick={() => g()?.respawn()}>
          在{hud.respawnTown}醒來
        </button>
      </nav>
      <p className="sc-note">等級、裝備、任務都會保留。</p>
    </div>
  );
}

export function VictoryScreen({ hud, g }) {
  return (
    <div className="sc-end win">
      <h2>第一層 攻略完成</h2>
      <p>鏽牙領主倒下了，王座前留下了牠的大刀。</p>
      <dl>
        <div>
          <dt>遊玩時間</dt>
          <dd>{fmtTime(hud.playTime)}</dd>
        </div>
        <div>
          <dt>等級</dt>
          <dd>{hud.level}</dd>
        </div>
        <div>
          <dt>擊倒怪物</dt>
          <dd>{hud.kills}</dd>
        </div>
        <div>
          <dt>完美格檔</dt>
          <dd>{hud.parries}</dd>
        </div>
      </dl>
      <nav className="sc-nav">
        <button className="main" onClick={() => g()?.resume()}>
          繼續探索
        </button>
      </nav>
      <p className="sc-note">王座前的光圈可以回到塔下小鎮；公會有給登頂者的高階委託。</p>
    </div>
  );
}
