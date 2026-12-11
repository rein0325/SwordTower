import { useState } from 'react';
import { createPortal } from 'react-dom';
import { RARITY, SLOT_NAMES, STATS, STAT_ORDER, formatStat, rarityClass } from '../data/items.js';
import { weaponLookOf, describeWeaponLook } from '../data/weaponLooks.js';
import { BAG_SIZE } from '../data/progression.js';
import { PROFICIENCY_GROUPS } from '../data/lifeskills.js';

const TABS = [
  ['character', '角色'],
  ['bag', '背包'],
  ['skills', '熟練度'],
  ['quests', '任務'],
];

function ItemName({ item }) {
  return <span className={rarityClass(item.rarity)} style={{ color: RARITY[item.rarity].color }}>{item.name}</span>;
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
        {r.name} · {SLOT_NAMES[item.slot]} · {item.fixed ? '固定詞條' : '隨機詞條'}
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

function CharacterTab({ hud, game }) {
  const m = hud.menu;
  return (
    <div className="tab-body two-col">
      <section>
        <h3>
          等級 {hud.level}
          <span className="sub">
            經驗 {hud.exp} / {hud.expNext}
          </span>
        </h3>
        <div className="xp-track">
          <div style={{ width: `${(hud.exp / hud.expNext) * 100}%` }} />
        </div>
        <h3 className="mt">
          屬性點
          <span className={`points ${hud.points ? 'has' : ''}`}>剩餘 {hud.points}</span>
        </h3>
        <div className="attr-list">
          {m.attrs.map((a) => (
            <div key={a.id} className="attr-row">
              <div>
                <div className="attr-name">
                  {a.name} <b>{a.value}</b>
                </div>
                <div className="attr-desc">每點：{a.desc}</div>
              </div>
              <button className="btn-small" disabled={!hud.points} onClick={() => game.progression.allocate(a.id)}>
                ＋
              </button>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h3>能力值</h3>
        <div className="stat-table">
          {STAT_ORDER.map((k) => (
            <div key={k} className="stat-line">
              <span>{STATS[k].name}</span>
              <b>{k === 'critDmg' ? formatStat(k, 1 + m.stats[k]) : formatStat(k, m.stats[k])}</b>
            </div>
          ))}
          <div className="stat-line">
            <span>藥水上限</span>
            <b>{hud.potionsMax}</b>
          </div>
        </div>
        <h3 className="mt">裝備中</h3>
        {Object.keys(SLOT_NAMES).map((slot) => (
          <div key={slot} className="stat-line">
            <span>{SLOT_NAMES[slot]}</span>
            <b>{m.equipment[slot] ? <ItemName item={m.equipment[slot]} /> : '—'}</b>
          </div>
        ))}
      </section>
    </div>
  );
}

/** 裝備縮圖（game.itemIcons 拍的 3D 外觀），不支援時退回文字圖示 */
function ItemIcon({ item, game }) {
  const src = game.itemIcons.get(item);
  if (!src) return <span className="bag-icon">{{ weapon: '劍', armor: '甲', accessory: '飾' }[item.slot]}</span>;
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

function BagTab({ hud, game }) {
  const m = hud.menu;
  const [sel, setSel] = useState(null); // 點一下固定選取：{ from: 'bag'|'equip', uid|slot }
  const [hover, setHover] = useState(null); // 滑鼠移上：{ item, x, y }
  const selected = sel?.from === 'bag' ? m.inventory.find((i) => i.uid === sel.uid) : sel?.from === 'equip' ? m.equipment[sel.slot] : null;
  const current = sel?.from === 'bag' && selected ? m.equipment[selected.slot] : null;
  const slots = Array.from({ length: BAG_SIZE }, (_, i) => m.inventory[i] || null);
  const hoverProps = (it) =>
    it
      ? {
          onMouseEnter: (e) => setHover({ item: it, x: e.clientX, y: e.clientY }),
          onMouseMove: (e) => setHover({ item: it, x: e.clientX, y: e.clientY }),
          onMouseLeave: () => setHover(null),
        }
      : {};

  return (
    <div className="tab-body bag-layout">
      <section>
        <h3>裝備欄</h3>
        <div className="equip-row">
          {Object.entries(SLOT_NAMES).map(([slot, name]) => {
            const it = m.equipment[slot];
            return (
              <button
                key={slot}
                className={`equip-slot ${sel?.from === 'equip' && sel.slot === slot ? 'sel' : ''} ${it ? rarityClass(it.rarity, 'border') : ''}`}
                style={it ? { borderColor: RARITY[it.rarity].color } : null}
                onClick={() => it && setSel({ from: 'equip', slot })}
                {...hoverProps(it)}
              >
                <div className="equip-thumb">{it && <ItemIcon item={it} game={game} />}</div>
                <div>
                  <div className="equip-label">{name}</div>
                  <div className="equip-name">{it ? <ItemName item={it} /> : '（空）'}</div>
                </div>
              </button>
            );
          })}
        </div>
        <h3 className="mt">
          背包
          <span className="sub">
            {m.inventory.length} / {BAG_SIZE}　滑鼠移上看屬性，點一下與目前裝備比較
          </span>
        </h3>
        <div className="bag-grid">
          {slots.map((it, i) => (
            <button
              key={it ? it.uid : `e${i}`}
              className={`bag-slot ${it ? rarityClass(it.rarity, 'border') : 'empty'} ${sel?.from === 'bag' && sel.uid === it?.uid ? 'sel' : ''}`}
              style={it ? { borderColor: RARITY[it.rarity].color, background: `radial-gradient(circle at 50% 40%, ${RARITY[it.rarity].color}33, #ffffff08 70%)` } : null}
              onClick={() => it && setSel({ from: 'bag', uid: it.uid })}
              {...hoverProps(it)}
            >
              {it && <ItemIcon item={it} game={game} />}
            </button>
          ))}
        </div>
        <h3 className="mt">
          料理與藥劑<span className="sub">按 Q 使用快捷欄的物品</span>
        </h3>
        <div className="consumable-list">
          <div className="consumable">
            <div>
              <span style={{ color: '#ff6a7a', fontWeight: 700 }}>回復藥水</span> {hud.potions}/{hud.potionsMax}
              {!m.consumables.some((c) => c.quick) && <span className="quick-tag">快捷欄 Q</span>}
              <div className="attr-desc">在營地找嚮導休息可以補滿</div>
            </div>
            <div className="consumable-actions">
              {m.consumables.some((c) => c.quick) && (
                <button className="btn-small" onClick={() => game.consumables.setQuick(null)}>
                  設為快捷
                </button>
              )}
            </div>
          </div>
          {m.consumables.length === 0 && <span className="muted">還沒有料理或藥劑，到營地的營火鍋、調藥桌製作</span>}
          {m.consumables.map((c) => (
            <div key={c.id} className="consumable">
              <div>
                <span style={{ color: c.color, fontWeight: 700 }}>{c.name}</span> ×{c.n}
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
              <span style={{ color: mt.color }}>{mt.name}</span> ×{mt.n}
            </div>
          ))}
        </div>
      </section>
      <section className="detail">
        {!selected && <div className="muted center">滑鼠移到裝備上可以看屬性，點一下就能和目前使用的裝備比較</div>}
        {selected && sel.from === 'bag' && (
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
                      game.progression.equip(selected.uid);
                      setSel({ from: 'equip', slot: selected.slot });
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
                        title={`分解可得：${game.crafting.salvagePreview(selected.rarity)}`}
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
            <div className="compare-label mt">目前使用中的{SLOT_NAMES[selected.slot]}</div>
            {current ? <ItemCard item={current} /> : <div className="muted">這個部位目前沒有裝備，可以直接裝上。</div>}
          </>
        )}
        {selected && sel.from === 'equip' && (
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
        )}
      </section>
      <ItemTooltip hover={hover} />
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
                ? `到營地找 ${q.giverName} 接取`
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

export default function Menu({ hud, game }) {
  const tab = hud.menu.tab;
  return (
    <div className="screen menu-screen">
      <div className="menu-panel">
        <div className="menu-tabs">
          {TABS.map(([id, name]) => (
            <button key={id} className={`menu-tab ${tab === id ? 'active' : ''}`} onClick={() => game.setMenuTab(id)}>
              {name}
              {id === 'character' && hud.points > 0 && <span className="dot" />}
            </button>
          ))}
          <div className="spacer" />
          <button className="btn-small" onClick={() => game.resume()}>
            關閉（Tab / Esc）
          </button>
        </div>
        {tab === 'character' && <CharacterTab hud={hud} game={game} />}
        {tab === 'bag' && <BagTab hud={hud} game={game} />}
        {tab === 'skills' && <SkillsTab hud={hud} />}
        {tab === 'quests' && <QuestTab hud={hud} />}
      </div>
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
