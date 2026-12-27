import { useState } from 'react';
import { createPortal } from 'react-dom';
import { RARITY, STATS, STAT_ORDER, slotLabel, formatStat, rarityClass } from '../../data/items.js';
import { weaponLookOf, describeWeaponLook } from '../../data/weaponLooks.js';
import { inkOn } from '../common/inkColor.js';

// 選單各頁共用的裝備元件：名字、屬性卡、縮圖、滑鼠提示、裝備格

const SLOT_ICON = { weapon: '劍', offhand: '盾', head: '頭', armor: '甲', legs: '褲', feet: '鞋', hands: '手', accessory: '飾' };

export function ItemName({ item }) {
  return <span className={rarityClass(item.rarity)} style={{ color: inkOn(RARITY[item.rarity].color) }}>{item.name}</span>;
}

function ItemStats({ item, compare }) {
  const keys = STAT_ORDER.filter((k) => k in item.stats || (compare && k in compare.stats));
  return (
    <div className="item-stats">
      {keys.map((k) => {
        const v = item.stats[k] || 0;
        const diff = compare ? v - (compare.stats[k] || 0) : 0;
        return (
          <div key={k} className={`item-stat ${v ? '' : 'missing'}`}>
            <span>{STATS[k].name}</span>
            <span>
              {v ? `+${formatStat(k, v)}` : '—'}
              {compare && Math.abs(diff) > 1e-6 && (
                <em className={diff > 0 ? 'up' : 'down'}>
                  {diff > 0 ? ' ▲' : ' ▼'}
                  {formatStat(k, Math.abs(diff))}
                </em>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ItemCard({ item, compare, actions }) {
  const r = RARITY[item.rarity];
  return (
    <div className={`item-card ${rarityClass(item.rarity, 'border')}`} style={{ borderColor: r.color + '88' }}>
      <div className="item-title">
        <ItemName item={item} />
      </div>
      <div className="item-meta">
        {r.name} · {slotLabel(item)} · {item.fixed ? '固定詞條' : '隨機詞條'}
        {item.crafted && ' · 玩家製作'}
      </div>
      {item.slot === 'weapon' && <div className="item-look">外觀：{describeWeaponLook(weaponLookOf(item))}</div>}
      <ItemStats item={item} compare={compare} />
      {item.desc && <div className="item-desc">{item.desc}</div>}
      {compare && <div className="item-compare-note">▲▼ 為與目前裝備的「{compare.name}」相比</div>}
      {actions && <div className="item-actions">{actions}</div>}
    </div>
  );
}

/** 裝備縮圖（game.itemIcons 拍的 3D 外觀），不支援時退回文字圖示 */
export function ItemIcon({ item, game }) {
  const src = game.itemIcons.get(item);
  if (!src) return <span className="bag-icon">{SLOT_ICON[item.slot] || '裝'}</span>;
  return <img className="item-thumb" src={src} alt={item.name} draggable={false} />;
}

/** 滑鼠移到裝備上時跟著游標的屬性小卡（只顯示這件的數值） */
export function ItemTooltip({ hover }) {
  if (!hover) return null;
  const w = 290;
  const left = hover.x + 18 + w > window.innerWidth ? hover.x - w - 12 : hover.x + 18;
  const flipUp = hover.y > window.innerHeight * 0.55;
  return createPortal(
    <div className="item-tooltip" style={{ left, top: flipUp ? hover.y - 12 : hover.y + 18, width: w, transform: flipUp ? 'translateY(-100%)' : 'none' }}>
      <ItemCard item={hover.item} />
    </div>,
    document.body
  );
}

/** 滑鼠移上顯示屬性小卡 */
export function useHover() {
  const [hover, setHover] = useState(null);
  const props = (it) =>
    it
      ? {
          onMouseEnter: (e) => setHover({ item: it, x: e.clientX, y: e.clientY }),
          onMouseMove: (e) => setHover({ item: it, x: e.clientX, y: e.clientY }),
          onMouseLeave: () => setHover(null),
        }
      : {};
  return [hover, props, setHover];
}

/** 一個裝備格 */
export function EquipSlot({ slot, label, item, game, sel, onPick, hoverProps }) {
  const r = item ? RARITY[item.rarity] : null;
  return (
    <button
      className={`cs-slot ${sel ? 'sel' : ''} ${item ? rarityClass(item.rarity, 'border') : 'empty'}`}
      style={item ? { borderColor: r.color } : null}
      onClick={() => onPick(slot)}
      {...hoverProps(item)}
    >
      <div className="cs-thumb">{item ? <ItemIcon item={item} game={game} /> : <span className="cs-ghost">{label.slice(0, 1)}</span>}</div>
      <div className="cs-text">
        <div className="cs-label">{label}</div>
        <div className="cs-name">{item ? <ItemName item={item} /> : '（空）'}</div>
      </div>
    </button>
  );
}
