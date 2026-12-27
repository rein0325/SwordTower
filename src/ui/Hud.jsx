import { MENU_KEYS } from '../data/config.js';
import { useEffect } from 'react';
import Menu, { Dialog } from './Menu.jsx';
import CraftPanel from './CraftPanel.jsx';
import Minimap from './Minimap.jsx';
import BootSequence from './BootSequence.jsx';
import ShopPanel from './ShopPanel.jsx';
import StelePanel from './StelePanel.jsx';

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** trail：受傷時多一段白色殘血，延遲後慢慢退到目前血量 */
function Bar({ value, max, className, label, trail = false }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={`bar ${className}`}>
      {trail && <div className="bar-trail" style={{ width: `${pct}%` }} />}
      <div className="bar-fill" style={{ width: `${pct}%` }} />
      {label && <span className="bar-label">{label}</span>}
    </div>
  );
}

const CONTROLS = [
  ['WASD', '移動'],
  ['Shift', '衝刺（按住持續奔跑）'],
  ['滑鼠', '轉動視角'],
  ['左鍵', '攻擊（連按三段連擊）'],
  ['右鍵（按住）', '格檔'],
  ['空白鍵', '跳躍'],
  ['R T F G', '主動技能（R：旋風斬）'],
  ['Q', '快捷欄（預設回復藥水）'],
  ['E', '互動：對話、採集、挖礦、釣魚、製作、傳送石'],
  ['M', '大地圖'],
  ['B', '背包'],
  ['V', '裝備武器'],
  ['Tab / C / I', '選單（切換第一／第三人稱在「設定」）'],
  ['Esc', '暫停'],
];

function Controls() {
  return (
    <div className="controls-grid">
      {CONTROLS.map(([k, v]) => (
        <div key={k} className="control-row">
          <kbd>{k}</kbd>
          <span>{v}</span>
        </div>
      ))}
    </div>
  );
}

function TitleScreen({ hud, g }) {
  return (
    <div className="screen title-screen">
      <div className="title-card">
        <div className="title-kicker">原型 v0.5 · 第一層 試煉之地</div>
        <h1>PROJECT: TOWER</h1>
        <p className="title-desc">
          從西南的起始之鎮出發，穿過森林與平原、打倒守在礦坑前的<b>苔岩守衛</b>，越過山脈登上東北的迷宮高塔，擊敗塔頂的<b>鏽牙領主</b>。
          <br />
          怪物的<span className="red">眼睛閃紅光</span>時按下右鍵，就能<b>完美格檔</b>。
          <br />
          在野外採集、挖礦、釣魚，回城鎮<b>鍛造裝備</b>、烹飪料理、調製藥劑。
        </p>
        <Controls />
        {hud.hasSave && (
          <button className="btn-primary" onClick={() => g()?.continueGame()}>
            繼續冒險
          </button>
        )}
        <button
          className={hud.hasSave ? 'btn-secondary' : 'btn-primary'}
          onClick={() => {
            if (!hud.hasSave || window.confirm('開始新的冒險會覆蓋目前的存檔，確定嗎？')) g()?.newGame();
          }}
        >
          新的冒險
        </button>
      </div>
    </div>
  );
}

/** 菱形技能格；沒有技能的格子顯示虛線空格 */
function SkillSlot({ keyName, icon, name, ready, cd = 0, cdPct = 0 }) {
  return (
    <div className="skill-cell" title={name || '尚未設定技能'}>
      <div className={`skill-diamond ${icon ? (ready ? 'ready' : '') : 'vacant'}`}>
        <div className="skill-face">{icon || ''}</div>
        {cdPct > 0 && <div className="skill-cd" style={{ opacity: 0.35 + cdPct * 0.5 }} />}
        {cd > 0 && <div className="skill-num">{Math.ceil(cd)}</div>}
      </div>
      <kbd className="cell-key">{keyName}</kbd>
    </div>
  );
}

/** 快捷欄 Q：預設回復藥水，背包裡可以換成料理／藥劑 */
function QuickSlot({ hud }) {
  const q = hud.quickItem;
  const n = q ? q.n : hud.potions;
  return (
    <div className="skill-cell" title={q ? q.name : '回復藥水'}>
      <div className={`quick-round ${n > 0 ? 'ready' : 'empty'}`}>
        <div className="skill-face" style={{ color: q ? q.color : '#ff9aa8' }}>
          {q ? q.name.slice(0, 1) : '藥'}
        </div>
        <div className="quick-count">{q ? n : `${n}/${hud.potionsMax}`}</div>
      </div>
      <kbd className="cell-key">Q</kbd>
    </div>
  );
}

function QuestTracker({ tracked }) {
  if (!tracked.length) return null;
  return (
    <div className="quest-tracker">
      {tracked.map((q) => (
        <div key={q.id} className={`qt-item ${q.ready ? 'ready' : ''}`}>
          <div className="qt-name">
            <span className={`quest-tag ${q.type}`}>{q.type === 'main' ? '主線' : '支線'}</span>
            {q.name}
          </div>
          <div className="qt-obj">{q.ready ? `✔ 回報給 ${q.giverName}` : `${q.label} ${q.progress} / ${q.count}`}</div>
        </div>
      ))}
    </div>
  );
}

export default function Hud({ hud, game }) {
  const g = () => game.current;

  // 選單與對話中的快捷鍵
  useEffect(() => {
    const onKey = (e) => {
      const s = game.current?.state;
      const shortcut = MENU_KEYS.find(([k]) => k === e.code);
      if (s === 'menu' && ['Escape', 'Tab', 'KeyC', 'KeyI'].includes(e.code)) {
        e.preventDefault();
        game.current.resume();
      } else if (s === 'menu' && shortcut) {
        // 選單裡再按 M／B／V：已經在那一頁就關閉，否則切過去
        if (game.current.menuTab === shortcut[1]) game.current.resume();
        else game.current.setMenuTab(shortcut[1]);
      } else if ((s === 'dialog' || s === 'craft' || s === 'shop' || s === 'stele') && e.code === 'Escape') {
        game.current.resume();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game]);

  if (hud.state === 'title') return <TitleScreen hud={hud} g={g} />;
  if (hud.state === 'boot') return <BootSequence boot={hud.boot} g={g} />;

  const skillPct = hud.skillCd > 0 ? hud.skillCd / hud.skillCdMax : 0;
  const inGame = hud.state === 'playing' || hud.state === 'ending';

  return (
    <>
      <div className="hud">
        <div className="hud-player">
          <div className="hud-name">
            <span className="lv">Lv {hud.level}</span> {hud.playerName || '劍士'}
            {hud.points > 0 && <span className="points-hint">屬性點 {hud.points}（Tab）</span>}
          </div>
          <Bar value={hud.hp} max={hud.maxHp} className="hp" trail label={`${Math.ceil(hud.hp)} / ${Math.round(hud.maxHp)}`} />
          <Bar value={hud.stamina} max={hud.maxStamina} className="stamina" />
          <Bar value={hud.exp} max={hud.expNext} className="exp" />
          {hud.buffs.length > 0 && (
            <div className="buff-row">
              {hud.buffs.map((b) => (
                <span key={b.id} className="buff-chip" style={{ borderColor: b.color, color: b.color }}>
                  {b.name} {Math.ceil(b.timeLeft)}s
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="hud-skills">
          <QuickSlot hud={hud} />
          <SkillSlot keyName="R" icon="旋" name="旋風斬" ready={hud.skillReady} cd={hud.skillCd} cdPct={skillPct} />
          <SkillSlot keyName="T" />
          <SkillSlot keyName="F" />
          <SkillSlot keyName="G" />
        </div>

        {inGame && <Minimap map={hud.map} compact={!!hud.boss} />}
        {inGame && hud.view === 'first' && <div className="crosshair" />}

        {/* BOSS 血條在 BOSS 頭上（entities/Boss.js › updateUI） */}

        {inGame && !hud.boss && <QuestTracker tracked={hud.tracked} />}

        {inGame && hud.interact && !hud.work && (
          <div className="interact-prompt">
            <kbd>E</kbd> {hud.interact}
          </div>
        )}

        {inGame && hud.work && (
          <div className={`work-box ${hud.work.phase === 'bite' ? 'bite' : ''}`}>
            <div className="work-label">
              {hud.work.phase === 'bite' && <kbd>E</kbd>} {hud.work.label}
            </div>
            {hud.work.progress !== null && (
              <div className="work-track">
                <div style={{ width: `${hud.work.progress * 100}%` }} />
              </div>
            )}
            {hud.work.phase === 'wait' && <div className="work-hint">「！」出現再按 E，太早會嚇跑魚。移動可取消</div>}
          </div>
        )}
      </div>

      {hud.state === 'menu' && hud.menu && <Menu hud={hud} game={g()} />}
      {hud.state === 'dialog' && <Dialog hud={hud} game={g()} />}
      {hud.state === 'craft' && hud.craft && <CraftPanel craft={hud.craft} game={g()} />}
      {hud.state === 'shop' && hud.shop && <ShopPanel shop={hud.shop} game={g()} />}
      {hud.state === 'stele' && hud.stele && <StelePanel stele={hud.stele} onClose={() => g()?.resume()} />}

      {hud.state === 'paused' && (
        <div className="screen">
          <div className="title-card small">
            <h2>暫停中</h2>
            <Controls />
            <button className="btn-primary" onClick={() => g()?.resume()}>
              繼續遊戲
            </button>
            <p className="muted small-note">進度會自動存檔</p>
          </div>
        </div>
      )}

      {hud.state === 'dead' && (
        <div className="screen dim-red">
          <div className="title-card small">
            <h2>你倒下了</h2>
            <p>等級、裝備與任務進度都會保留。提示：守衛眼睛閃紅光後立刻按右鍵就能完美格檔；雙手高舉的重擊無法普通格檔，請按 Shift 衝刺閃開或完美格檔。</p>
            <button className="btn-primary" onClick={() => g()?.respawn()}>
              在城鎮重生
            </button>
          </div>
        </div>
      )}

      {hud.state === 'victory' && (
        <div className="screen dim-gold">
          <div className="title-card small">
            <h2>第一層 攻略完成！</h2>
            <div className="stats">
              <div>
                遊玩時間 <b>{fmtTime(hud.playTime)}</b>
              </div>
              <div>
                完美格檔 <b>{hud.parries}</b> 次
              </div>
              <div>
                擊倒怪物 <b>{hud.kills}</b> 隻
              </div>
            </div>
            <p>鏽牙領主倒下了，王座前留下了牠的大刀「鏽牙」。通往第二層的階梯已經開啟，王座前的光圈可以回到塔下小鎮。</p>
            <button className="btn-primary" onClick={() => g()?.resume()}>
              繼續探索
            </button>
          </div>
        </div>
      )}
    </>
  );
}
