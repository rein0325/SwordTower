// 選單的背包頁、裝備武器頁
import { RARITY, SLOT_NAMES, ACC_SLOTS, accKind, slotLabel, rarityClass } from '../../data/items.js';
import { BAG_SIZE } from '../../data/progression.js';
import { inkOn } from '../common/inkColor.js';
import { EquipSlot, ItemCard, ItemIcon } from './items.jsx';

const isMythic = (item) => !!RARITY[item.rarity]?.rainbow;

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

export function BagPage({ hud, game, sel, setSel, hoverProps }) {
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

export function WeaponPage({ hud, game, sel, setSel, hoverProps }) {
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
