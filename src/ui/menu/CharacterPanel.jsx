// 選單左側：角色示意圖、裝備格、數值、配點
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { SLOT_NAMES, STATS, STAT_ORDER, ARMOR_SLOTS, ACC_SLOTS, ACC_KINDS, slotLabel, formatStat } from '../../data/items.js';
import { CURRENCY } from '../../data/economy.js';
import { EquipSlot } from './items.jsx';

/** 角色示意圖左右兩排的格子：左邊防具、右邊飾品 */
const LEFT_SLOTS = ARMOR_SLOTS;

/** 2D 人形剪影 */
function Silhouette() {
  return (
    <svg className="cs-figure" viewBox="0 0 120 260" aria-hidden="true">
      <defs>
        <linearGradient id="csg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6fd3ff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#6fd3ff" stopOpacity="0.08" />
        </linearGradient>
      </defs>
      <g fill="url(#csg)" stroke="#9fe2ff" strokeWidth="1.5" strokeLinejoin="round">
        <rect x="42" y="8" width="36" height="38" rx="10" />
        <rect x="52" y="46" width="16" height="8" />
        <path d="M30 56 H90 L94 130 H26 Z" />
        <path d="M30 58 L16 62 L8 132 L20 134 L28 80 Z" />
        <path d="M90 58 L104 62 L112 132 L100 134 L92 80 Z" />
        <rect x="4" y="132" width="18" height="16" rx="5" />
        <rect x="98" y="132" width="18" height="16" rx="5" />
        <path d="M30 130 H90 L88 226 H64 L60 150 L56 226 H32 Z" />
        <rect x="28" y="226" width="30" height="16" rx="5" />
        <rect x="62" y="226" width="30" height="16" rx="5" />
      </g>
    </svg>
  );
}

/** 左邊：角色示意圖＋10 個裝備格（武器另外一格）＋數值 */
export function CharacterPanel({ hud, game, sel, onPick, hoverProps }) {
  const m = hud.menu;
  const [attrHover, setAttrHover] = useState(null);
  const eq = m.equipment;
  const isSel = (slot) => sel?.from === 'equip' && sel.slot === slot;
  return (
    <aside className="cs-panel">
      <div className="cs-head">
        <div className="cs-who">
          {hud.playerName || '劍士'} <span>Lv {hud.level}</span>
        </div>
        <div className="cs-col">
          {hud.col} <small>{CURRENCY}</small>
        </div>
      </div>
      <div className="xp-track">
        <div style={{ width: `${(hud.exp / hud.expNext) * 100}%` }} />
      </div>
      <div className="cs-doll">
        <div className="cs-col-slots">
          {LEFT_SLOTS.map((slot) => (
            <EquipSlot key={slot} slot={slot} label={SLOT_NAMES[slot]} item={eq[slot]} game={game} sel={isSel(slot)} onPick={onPick} hoverProps={hoverProps} />
          ))}
        </div>
        <div className="cs-center">
          <Silhouette />
          <EquipSlot slot="weapon" label="武器" item={eq.weapon} game={game} sel={isSel('weapon')} onPick={onPick} hoverProps={hoverProps} />
          <EquipSlot slot="offhand" label="副手" item={eq.offhand} game={game} sel={isSel('offhand')} onPick={onPick} hoverProps={hoverProps} />
        </div>
        <div className="cs-col-slots">
          {ACC_SLOTS.map((slot) => (
            <EquipSlot
              key={slot}
              slot={slot}
              label={eq[slot] ? slotLabel(eq[slot]) : '飾品'}
              item={eq[slot]}
              game={game}
              sel={isSel(slot)}
              onPick={onPick}
              hoverProps={hoverProps}
            />
          ))}
        </div>
      </div>
      <div className="cs-acc-limits">
        {Object.entries(ACC_KINDS).map(([k, v]) => (
          <span key={k} className={m.accCounts[k] >= v.max ? 'full' : ''}>
            {v.name} {m.accCounts[k]}/{v.max}
          </span>
        ))}
      </div>
      <div className="cs-stats">
        <div className="stat-table">
          {STAT_ORDER.map((k) => (
            <div key={k} className={`stat-line ${attrHover && attrHover.attr.per[k] ? 'hl' : ''}`}>
              <span>{STATS[k].name}</span>
              <b>{k === 'critDmg' ? formatStat(k, 1 + m.stats[k]) : formatStat(k, m.stats[k])}</b>
            </div>
          ))}
          <div className="stat-line">
            <span>藥水上限</span>
            <b>{hud.potionsMax}</b>
          </div>
        </div>
        <div className="cs-attrs">
          <div className="cs-attr-head">
            屬性點 <span className={`points ${hud.points ? 'has' : ''}`}>剩餘 {hud.points}</span>
          </div>
          {m.attrs.map((a) => (
            <div
              key={a.id}
              className="cs-attr"
              onMouseEnter={(e) => setAttrHover({ attr: a, x: e.clientX, y: e.clientY })}
              onMouseMove={(e) => setAttrHover({ attr: a, x: e.clientX, y: e.clientY })}
              onMouseLeave={() => setAttrHover(null)}
            >
              <span>{a.name}</span>
              <b>{a.value}</b>
              <button className="btn-small" disabled={!hud.points} onClick={() => game.progression.allocate(a.id)}>
                ＋
              </button>
            </div>
          ))}
        </div>
      </div>
      <AttrTooltip hover={attrHover} stats={m.stats} points={hud.points} />
    </aside>
  );
}

/** 屬性點的懸浮視窗：加一點之後，對應的數值會從多少變多少 */
function AttrTooltip({ hover, stats, points }) {
  if (!hover) return null;
  const a = hover.attr;
  const show = (k, v) => (k === 'critDmg' ? formatStat(k, 1 + v) : formatStat(k, v));
  const w = 240;
  const left = hover.x + 18 + w > window.innerWidth ? hover.x - w - 12 : hover.x + 18;
  return createPortal(
    <div className="attr-tooltip" style={{ left, top: hover.y + 14, width: w }}>
      <div className="attr-tt-title">
        {a.name} <span>目前 {a.value} 點</span>
      </div>
      <div className="attr-tt-sub">加 1 點：</div>
      {Object.entries(a.per).map(([k, v]) => (
        <div key={k} className="attr-tt-row">
          <span>{STATS[k].name}</span>
          <b>
            {show(k, stats[k])} → <em>{show(k, stats[k] + v)}</em>
          </b>
        </div>
      ))}
      {!points && <div className="attr-tt-note">目前沒有可用的屬性點（升級時獲得）</div>}
    </div>,
    document.body
  );
}
