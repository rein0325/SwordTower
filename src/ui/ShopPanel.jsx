import { RARITY, rarityClass, slotLabel } from '../data/items.js';
import { CURRENCY } from '../data/economy.js';
import { inkOn } from './inkColor.js';

const TABS = [
  ['maps', '地圖情報'],
  ['materials', '出售材料'],
  ['items', '出售裝備'],
];

/** 情報商的交易介面（game.state === 'shop'，資料來自 systems/ShopSystem.js › snapshot） */
export default function ShopPanel({ shop, game }) {
  const s = game.shop;
  return (
    <div className="screen menu-screen">
      <div className="menu-panel shop-panel">
        <div className="menu-tabs">
          <div className="shop-npc">{shop.npcName}</div>
          {TABS.map(([id, name]) => (
            <button key={id} className={`menu-tab ${shop.tab === id ? 'active' : ''}`} onClick={() => s.setTab(id)}>
              {name}
            </button>
          ))}
          <div className="spacer" />
          <div className="cs-col">
            {shop.col} <small>{CURRENCY}</small>
          </div>
          <button className="btn-small" onClick={() => game.resume()}>
            離開（Esc）
          </button>
        </div>

        <div className="tab-body shop-list">
          {shop.tab === 'maps' &&
            shop.maps.map((m) => (
              <div key={m.id} className="shop-row">
                <div>
                  <b>{m.name}</b> 地圖情報
                  <div className="attr-desc">已探索 {m.explored}%　買下後整個區域會出現在地圖上</div>
                </div>
                {m.bought ? (
                  <span className="muted">已購買</span>
                ) : (
                  <button className="btn-small primary" disabled={shop.col < m.price} onClick={() => s.buyMapInfo(m.id)}>
                    購買 {m.price} {CURRENCY}
                  </button>
                )}
              </div>
            ))}

          {shop.tab === 'materials' && (
            <>
              {shop.materials.length === 0 && <div className="muted">沒有可以賣的材料</div>}
              {shop.materials.map((m) => (
                <div key={m.id} className="shop-row">
                  <div>
                    <b style={{ color: inkOn(m.color) }}>{m.name}</b> ×{m.n}
                    <div className="attr-desc">
                      每個 {m.price} {CURRENCY}
                    </div>
                  </div>
                  <div className="consumable-actions">
                    <button className="btn-small" onClick={() => s.sellMaterial(m.id, 1)}>
                      賣 1 個
                    </button>
                    <button className="btn-small primary" onClick={() => s.sellMaterial(m.id, m.n)}>
                      全部賣（{m.n * m.price}）
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}

          {shop.tab === 'items' && (
            <>
              {shop.items.length === 0 && <div className="muted">背包裡沒有裝備</div>}
              {shop.items.map(({ item, price, locked }) => (
                <div key={item.uid} className="shop-row">
                  <div>
                    <b className={rarityClass(item.rarity)} style={{ color: inkOn(RARITY[item.rarity].color) }}>
                      {item.name}
                    </b>
                    <div className="attr-desc">
                      {RARITY[item.rarity].name} · {slotLabel(item)}
                    </div>
                  </div>
                  {locked ? (
                    <span className="muted">神話武器無法出售</span>
                  ) : (
                    <button className="btn-small primary" onClick={() => s.sellItem(item.uid)}>
                      賣出 {price} {CURRENCY}
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
