// 遊戲中的 HUD：血條、技能欄、目標與任務追蹤、提示，並依 game.state 掛上各面板
import { MENU_KEYS } from '../../data/config.js';
import { useEffect } from 'react';
import Menu from '../menu/Menu.jsx';
import { Dialog } from '../panels/Dialog.jsx';
import CraftPanel from '../panels/CraftPanel.jsx';
import Minimap from '../map/Minimap.jsx';
import BootSequence from '../screens/BootSequence.jsx';
import ShopPanel from '../panels/ShopPanel.jsx';
import { SkillIcon } from '../common/SkillIcon.jsx';
import { TitleScreen, PauseScreen, DeadScreen, VictoryScreen } from '../screens/Screens.jsx';
import BoardPanel from '../panels/BoardPanel.jsx';
import StelePanel from '../panels/StelePanel.jsx';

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

/** 菱形技能格；還沒學會的顯示鎖頭與需要的等級 */
function SkillSlot({ s }) {
  const cdPct = s.cd > 0 ? s.cd / s.cdMax : 0;
  return (
    <div className="skill-cell" title={s.unlocked ? s.name : `${s.name}：Lv ${s.level} 學會`}>
      {!s.unlocked && <span className="skill-lock-lv">Lv {s.level}</span>}
      <div className={`skill-diamond ${s.unlocked ? (s.ready ? 'ready' : '') : 'locked'}`}>
        <div className="skill-face">
          <SkillIcon id={s.unlocked ? s.id : 'lock'} size={s.unlocked ? 28 : 20} />
        </div>
        {cdPct > 0 && <div className="skill-cd" style={{ opacity: 0.35 + cdPct * 0.5 }} />}
        {s.cd > 0 && <div className="skill-num">{Math.ceil(s.cd)}</div>}
      </div>
      <kbd className="cell-key">{s.key}</kbd>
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
          <SkillIcon id={q?.kind === 'food' ? 'food' : 'potion'} size={30} />
        </div>
        <div className="quick-count">{q ? n : `${n}/${hud.potionsMax}`}</div>
      </div>
      <kbd className="cell-key">Q</kbd>
    </div>
  );
}

const TAG = { main: '主線', side: '支線', guild: '委託' };

/** 右側追蹤：攻略目標（下一步去哪、還有多遠）＋進行中的任務與委託 */
function QuestTracker({ tracked, goal }) {
  return (
    <div className="quest-tracker">
      <div className="qt-item goal">
        <div className="qt-name">
          <span className="quest-tag goal">目標</span>
          {goal.text}
        </div>
        {(goal.dist !== null || goal.tip) && <div className="qt-obj">{[goal.dist !== null && `★ ${goal.dist} 公尺`, goal.tip].filter(Boolean).join('　')}</div>}
      </div>
      {tracked.map((q) => (
        <div key={q.id} className={`qt-item ${q.ready ? 'ready' : ''}`}>
          <div className="qt-name">
            <span className={`quest-tag ${q.type}`}>{TAG[q.type]}</span>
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
      } else if ((s === 'dialog' || s === 'craft' || s === 'shop' || s === 'board' || s === 'stele') && e.code === 'Escape') {
        game.current.resume();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game]);

  if (hud.state === 'title') return <TitleScreen hud={hud} g={g} />;
  if (hud.state === 'boot') return <BootSequence boot={hud.boot} g={g} />;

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
          {hud.skills.map((s) => (
            <SkillSlot key={s.id} s={s} />
          ))}
        </div>

        {hud.fps !== null && inGame && <div className="fps">{hud.fps} FPS</div>}
        {inGame && <Minimap map={hud.map} goal={hud.goal.pos} compact={!!hud.boss} />}
        {inGame && hud.view === 'first' && <div className="crosshair" />}

        {/* BOSS 血條在 BOSS 頭上（entities/enemies/Boss.js › updateUI） */}

        {inGame && !hud.boss && <QuestTracker tracked={hud.tracked} goal={hud.goal} />}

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
      {hud.state === 'board' && hud.board && <BoardPanel board={hud.board} game={g()} />}
      {hud.state === 'stele' && hud.stele && <StelePanel stele={hud.stele} onClose={() => g()?.resume()} />}

      {hud.state === 'paused' && <PauseScreen hud={hud} g={g} />}
      {hud.state === 'dead' && <DeadScreen hud={hud} g={g} />}
      {hud.state === 'victory' && <VictoryScreen hud={hud} g={g} />}
    </>
  );
}
