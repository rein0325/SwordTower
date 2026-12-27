import { useState } from 'react';
import { createPortal } from 'react-dom';
import { RARITY, SLOT_NAMES, STATS, STAT_ORDER, ARMOR_SLOTS, ACC_SLOTS, ACC_KINDS, accKind, slotLabel, formatStat, rarityClass } from '../data/items.js';
import { CURRENCY } from '../data/economy.js';
import { inkOn } from './inkColor.js';
import { WorldMapCanvas } from './WorldMap.jsx';
import { weaponLookOf, describeWeaponLook } from '../data/weaponLooks.js';
import { BAG_SIZE } from '../data/progression.js';
import { PROFICIENCY_GROUPS } from '../data/lifeskills.js';

// 右邊的選單列表
/** 分頁旁邊顯示的快捷鍵（data/config.js › MENU_KEYS） */
const NAV_KEY = { map: 'M', bag: 'B', weapon: 'V' };

const TABS = [
  ['weapon', '裝備武器'],
  ['bag', '背包'],
  ['skills', '技能熟練度'],
  ['quests', '任務'],
  ['map', '地圖'],
  ['settings', '設定'],
  ['exit', '離開遊戲'],
];

function ItemName({ item }) {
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

function ItemCard({ item, compare, actions }) {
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
function ItemIcon({ item, game }) {
  const src = game.itemIcons.get(item);
  if (!src) return <span className="bag-icon">{SLOT_ICON[item.slot] || '裝'}</span>;
  return <img className="item-thumb" src={src} alt={item.name} draggable={false} />;
}

/** 滑鼠移到裝備上時跟著游標的屬性小卡（只顯示這件的數值） */
function ItemTooltip({ hover }) {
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

const isMythic = (item) => !!RARITY[item.rarity]?.rainbow;

const SLOT_ICON = { weapon: '劍', offhand: '盾', head: '頭', armor: '甲', legs: '褲', feet: '鞋', hands: '手', accessory: '飾' };

/** 角色示意圖左右兩排的格子：左邊防具、右邊飾品 */
const LEFT_SLOTS = ARMOR_SLOTS;

/** 滑鼠移上顯示屬性小卡 */
function useHover() {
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
function EquipSlot({ slot, label, item, game, sel, onPick, hoverProps }) {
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
function CharacterPanel({ hud, game, sel, onPick, hoverProps }) {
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

/** 選取裝備後的詳細資料與操作（背包頁、武器頁共用） */
function ItemDetail({ hud, game, sel, setSel }) {
  const m = hud.menu;
  const selected = sel?.from === 'bag' ? m.inventory.find((i) => i.uid === sel.uid) : sel?.from === 'equip' ? m.equipment[sel.slot] : null;
  if (sel?.from === 'equip' && !selected) {
    return <div className="muted center">「{sel.slot.startsWith('acc') ? '飾品' : SLOT_NAMES[sel.slot]}」目前沒有裝備。到背包點一件裝備就能換上。</div>;
  }
  if (!selected) return <div className="muted center">點角色示意圖上的格子，或背包裡的裝備，就能看屬性、比較、換裝</div>;

  if (sel.from === 'equip') {
    return (
      <ItemCard
        item={selected}
        actions={
          <button
            className="btn-small"
            disabled={m.inventory.length >= BAG_SIZE}
            onClick={() => {
              game.progression.unequip(sel.slot);
              setSel(null);
            }}
          >
            卸下
          </button>
        }
      />
    );
  }

  // 背包裡的裝備：和同部位比較；飾品和同種類比較（沒戴同種就和選取中的飾品格比）
  const accSel = sel.target && m.equipment[sel.target];
  const current =
    selected.slot === 'accessory'
      ? accSel || ACC_SLOTS.map((s) => m.equipment[s]).find((it) => it && accKind(it) === accKind(selected)) || null
      : m.equipment[selected.slot];
  return (
    <>
      <div className="compare-label">選取的裝備</div>
      <ItemCard
        item={selected}
        compare={current}
        actions={
          <>
            <button
              className="btn-small primary"
              onClick={() => {
                const res = game.progression.equip(selected.uid, sel.target || null);
                if (res === undefined || res === true) setSel(null);
              }}
            >
              {current ? '換上' : '裝備'}
            </button>
            {isMythic(selected) ? (
              <div className="salvage-note">神話武器無法分解或丟棄</div>
            ) : (
              <>
                <button
                  className="btn-small"
                  onClick={() => {
                    game.crafting.salvage(selected.uid);
                    setSel(null);
                  }}
                >
                  分解
                </button>
                <button
                  className="btn-small danger"
                  onClick={() => {
                    game.progression.discard(selected.uid);
                    setSel(null);
                  }}
                >
                  丟棄
                </button>
                <div className="salvage-note">分解可得：{game.crafting.salvagePreview(selected.rarity)}</div>
              </>
            )}
          </>
        }
      />
      {sel.target && <div className="muted mt">會放進飾品第 {+sel.target.slice(3) + 1} 格</div>}
      <div className="compare-label mt">目前使用中的{slotLabel(selected)}</div>
      {current ? <ItemCard item={current} /> : <div className="muted">這個部位目前沒有裝備，可以直接裝上。</div>}
    </>
  );
}

/** 背包格子；filter 可只顯示某些裝備 */
function BagGrid({ hud, game, sel, setSel, hoverProps, filter }) {
  const m = hud.menu;
  const list = filter ? m.inventory.filter(filter) : m.inventory;
  const count = filter ? Math.max(list.length, 8) : BAG_SIZE;
  const slots = Array.from({ length: count }, (_, i) => list[i] || null);
  return (
    <div className="bag-grid">
      {slots.map((it, i) => (
        <button
          key={it ? it.uid : `e${i}`}
          className={`bag-slot ${it ? rarityClass(it.rarity, 'border') : 'empty'} ${sel?.from === 'bag' && sel.uid === it?.uid ? 'sel' : ''}`}
          style={it ? { borderColor: RARITY[it.rarity].color, background: `radial-gradient(circle at 50% 40%, ${RARITY[it.rarity].color}33, #ffffff08 70%)` } : null}
          onClick={() => it && setSel({ from: 'bag', uid: it.uid, target: sel?.from === 'equip' && sel.slot.startsWith('acc') && it.slot === 'accessory' ? sel.slot : sel?.target })}
          {...hoverProps(it)}
        >
          {it && <ItemIcon item={it} game={game} />}
        </button>
      ))}
    </div>
  );
}

function BagPage({ hud, game, sel, setSel, hoverProps }) {
  const m = hud.menu;
  return (
    <div className="tab-body bag-layout">
      <section>
        <h3>
          持有裝備
          <span className="sub">
            {m.inventory.length} / {BAG_SIZE}　滑鼠移上看屬性，點一下與目前裝備比較
          </span>
        </h3>
        <BagGrid hud={hud} game={game} sel={sel} setSel={setSel} hoverProps={hoverProps} />
        <h3 className="mt">
          料理與藥劑<span className="sub">按 Q 使用快捷欄的物品</span>
        </h3>
        <div className="consumable-list">
          <div className="consumable">
            <div>
              <span style={{ color: inkOn('#ff6a7a'), fontWeight: 700 }}>回復藥水</span> {hud.potions}/{hud.potionsMax}
              {!m.consumables.some((c) => c.quick) && <span className="quick-tag">快捷欄 Q</span>}
              <div className="attr-desc">找城鎮的藥師休息可以補滿</div>
            </div>
            <div className="consumable-actions">
              {m.consumables.some((c) => c.quick) && (
                <button className="btn-small" onClick={() => game.consumables.setQuick(null)}>
                  設為快捷
                </button>
              )}
            </div>
          </div>
          {m.consumables.map((c) => (
            <div key={c.id} className="consumable">
              <div>
                <span style={{ color: inkOn(c.color), fontWeight: 700 }}>{c.name}</span> ×{c.n}
                {c.quick && <span className="quick-tag">快捷欄 Q</span>}
                <div className="attr-desc">{c.desc}</div>
              </div>
              <div className="consumable-actions">
                <button className="btn-small primary" onClick={() => game.consumables.use(c.id)}>
                  使用
                </button>
                {!c.quick && (
                  <button className="btn-small" onClick={() => game.consumables.setQuick(c.id)}>
                    設為快捷
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <h3 className="mt">材料</h3>
        <div className="materials">
          {m.materials.length === 0 && <span className="muted">還沒有材料</span>}
          {m.materials.map((mt) => (
            <div key={mt.id} className="material" title={mt.desc}>
              <span style={{ color: inkOn(mt.color) }}>{mt.name}</span> ×{mt.n}
            </div>
          ))}
        </div>
      </section>
      <section className="detail">
        <ItemDetail hud={hud} game={game} sel={sel} setSel={setSel} />
      </section>
    </div>
  );
}

function WeaponPage({ hud, game, sel, setSel, hoverProps }) {
  return (
    <div className="tab-body bag-layout">
      <section>
        <h3>裝備中的武器</h3>
        <div className="weapon-current">
          <EquipSlot slot="weapon" label="武器" item={hud.menu.equipment.weapon} game={game} sel={sel?.from === 'equip' && sel.slot === 'weapon'} onPick={() => setSel({ from: 'equip', slot: 'weapon' })} hoverProps={hoverProps} />
        </div>
        <h3 className="mt">
          背包裡的武器<span className="sub">點一下比較，按「換上」裝備</span>
        </h3>
        <BagGrid hud={hud} game={game} sel={sel} setSel={setSel} hoverProps={hoverProps} filter={(it) => it.slot === 'weapon'} />
      </section>
      <section className="detail">
        <ItemDetail hud={hud} game={game} sel={sel} setSel={setSel} />
      </section>
    </div>
  );
}

function MapPage({ hud }) {
  return (
    <div className="tab-body map-page">
      <WorldMapCanvas map={hud.map} />
      <div className="worldmap-hint">
        <span className="wm-wp" /> 傳送石（靠近按 E 傳送）　＋／－ 或滾輪放大縮小、拖曳移動　黑色是還沒探索的地方（走過就會亮起，也可以向情報商購買地圖情報）
      </div>
    </div>
  );
}

function SettingsPage({ hud, game }) {
  const s = hud.menu.settings;
  const set = (k, v) => game.settings.set(k, v);
  return (
    <div className="tab-body settings-page">
      <div className="set-row">
        <span>滑鼠靈敏度</span>
        <input type="range" min="0.3" max="3" step="0.1" value={s.sensitivity} onChange={(e) => set('sensitivity', +e.target.value)} />
        <b>{s.sensitivity.toFixed(1)}×</b>
      </div>
      <div className="set-row">
        <span>音量</span>
        <input type="range" min="0" max="1.5" step="0.05" value={s.volume} onChange={(e) => set('volume', +e.target.value)} />
        <b>{Math.round(s.volume * 100)}%</b>
      </div>
      <div className="set-row">
        <span>視角</span>
        <div className="seg">
          {[
            ['first', '第一人稱'],
            ['third', '第三人稱'],
          ].map(([v, n]) => (
            <button key={v} className={s.view === v ? 'on' : ''} onClick={() => set('view', v)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="set-row">
        <span>畫質</span>
        <div className="seg">
          {[
            ['high', '高（環境光遮蔽、高解析度）'],
            ['low', '低（較順暢）'],
          ].map(([v, n]) => (
            <button key={v} className={s.quality === v ? 'on' : ''} onClick={() => set('quality', v)}>
              {n}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ExitPage({ game }) {
  return (
    <div className="tab-body exit-page">
      <p>要離開遊戲回到標題畫面嗎？目前的進度會自動存檔。</p>
      <div className="exit-actions">
        <button className="btn-primary" onClick={() => game.exitToTitle()}>
          存檔並回到標題
        </button>
        <button className="btn-secondary" onClick={() => game.setMenuTab('bag')}>
          取消
        </button>
      </div>
    </div>
  );
}

function SkillsTab({ hud }) {
  const groups = Object.entries(PROFICIENCY_GROUPS);
  return (
    <div className="tab-body">
      {groups.map(([gid, gname]) => (
        <section key={gid} className="skill-group">
          <h3>{gname}</h3>
          <div className="skill-list">
            {hud.menu.skills
              .filter((s) => s.group === gid)
              .map((s) => (
                <div key={s.id} className="skill-row">
                  <div className="skill-head">
                    <b>{s.name}</b>
                    <span className="skill-lv">
                      Lv {s.lv}
                      <span className="sub"> / {s.maxLv}</span>
                    </span>
                  </div>
                  <div className="xp-track small">
                    <div style={{ width: s.max ? '100%' : `${(s.xp / s.xpNext) * 100}%` }} />
                  </div>
                  <div className="skill-meta">
                    <span>{s.max ? '已達最高等級' : `${s.xp} / ${s.xpNext}`}</span>
                    <span>提升方式：{s.how}</span>
                  </div>
                  <div className="attr-desc">每級：{s.perLevel}</div>
                </div>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const STATUS_TEXT = { locked: '尚未解鎖', available: '可接取', active: '進行中', ready: '可回報', completed: '已完成' };

function QuestTab({ hud }) {
  const qs = hud.menu.quests.filter((q) => q.status !== 'locked');
  return (
    <div className="tab-body">
      <div className="quest-list">
        {qs.map((q) => (
          <div key={q.id} className={`quest-entry ${q.status}`}>
            <div className="quest-head">
              <span className={`quest-tag ${q.type}`}>{q.type === 'main' ? '主線' : '支線'}</span>
              <b>{q.name}</b>
              <span className="quest-status">{STATUS_TEXT[q.status]}</span>
            </div>
            <div className="quest-desc">{q.desc}</div>
            <div className="quest-obj">
              {q.status === 'available'
                ? `到起始之鎮找 ${q.giverName} 接取`
                : q.status === 'ready'
                  ? `回報給 ${q.giverName}`
                  : q.status === 'completed'
                    ? '✔ 已完成'
                    : `${q.label} ${q.progress} / ${q.count}`}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Tab 選單：打開時只有左邊角色示意圖（裝備格＋數值）與右邊的分頁列表；
 * 點了分頁，內容才從分頁列表的右邊展開（再點一次同一頁就收起來）。關掉重開不記上次的分頁，
 * 快捷鍵（M 地圖、B 背包、V 裝備武器）直接打開那一頁。
 * 選取狀態放在這一層，角色示意圖和背包頁共用（點飾品格再點背包裡的飾品＝放進那一格）。
 */
export default function Menu({ hud, game }) {
  const tab = hud.menu.tab;
  const [sel, setSel] = useState(null);
  const [hover, hoverProps] = useHover();

  const pickSlot = (slot) => {
    setSel({ from: 'equip', slot });
    if (slot === 'weapon' || slot === 'offhand') game.setMenuTab(slot === 'weapon' ? 'weapon' : 'bag');
    else if (tab !== 'bag') game.setMenuTab('bag');
  };

  return (
    <div className="screen menu-screen">
      <div className={`menu-panel menu-v2 ${tab ? 'has-content' : ''}`}>
        <CharacterPanel hud={hud} game={game} sel={sel} onPick={pickSlot} hoverProps={hoverProps} />
        <nav className="menu-nav">
          {TABS.map(([id, name]) => (
            <button
              key={id}
              className={`menu-nav-item ${tab === id ? 'active' : ''} ${id === 'exit' ? 'exit' : ''}`}
              onClick={() => {
                setSel(null);
                game.setMenuTab(tab === id ? null : id);
              }}
            >
              {name}
              {NAV_KEY[id] && <kbd>{NAV_KEY[id]}</kbd>}
            </button>
          ))}
          <div className="spacer" />
          <button className="btn-small" onClick={() => game.resume()}>
            關閉（Tab / Esc）
          </button>
        </nav>
        {tab && (
          <main className="menu-content">
            <h2 className="menu-title">{TABS.find(([id]) => id === tab)?.[1]}</h2>
            {tab === 'weapon' && <WeaponPage hud={hud} game={game} sel={sel} setSel={setSel} hoverProps={hoverProps} />}
            {tab === 'bag' && <BagPage hud={hud} game={game} sel={sel} setSel={setSel} hoverProps={hoverProps} />}
            {tab === 'skills' && <SkillsTab hud={hud} />}
            {tab === 'quests' && <QuestTab hud={hud} />}
            {tab === 'map' && <MapPage hud={hud} />}
            {tab === 'settings' && <SettingsPage hud={hud} game={game} />}
            {tab === 'exit' && <ExitPage game={game} />}
          </main>
        )}
      </div>
      <ItemTooltip hover={hover} />
    </div>
  );
}

export function Dialog({ hud, game }) {
  const d = hud.dialog;
  if (!d) return null;
  return (
    <div className="screen dialog-screen">
      <div className="dialog-box">
        <div className="dialog-name">{d.name}</div>
        <div className="dialog-text">{d.text}</div>
        {d.quest && (
          <div className="dialog-quest">
            <div>
              <span className={`quest-tag ${d.quest.type}`}>{d.quest.type === 'main' ? '主線' : '支線'}</span>
              <b>{d.quest.name}</b>
            </div>
            <div className="dq-line">目標：{d.quest.objective}</div>
            <div className="dq-line">報酬：{d.quest.rewards.join('、')}</div>
          </div>
        )}
        <div className="dialog-options">
          {d.options.map((o, i) => (
            <button key={i} className={`dialog-opt ${o.highlight ? 'hl' : ''}`} onClick={() => game.dialogs.action(o)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
