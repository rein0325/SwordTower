import { RARITY, STATS, STAT_ORDER, formatStat, rarityClass, slotLabel } from '../../data/items.js';
import { CURRENCY } from '../../data/economy.js';
import { inkOn } from '../common/inkColor.js';

const TAB_NAMES = { maps: '地圖情報', goods: '補給', gear: '裝備', materials: '賣材料', items: '賣裝備' };

/** 商店介面（game.state === 'shop'，資料來自 systems/town/ShopSystem.js › snapshot） */
export default function ShopPanel({ shop, game }) {
  const s = game.shop;
  return (
    <div className="screen menu-screen">
      <div className="menu-panel shop-panel">
        <div className="menu-tabs">
          <div className="shop-npc">{shop.npcName}</div>
          {shop.tabs.map((id) => (
            <button key={id} className={`menu-tab ${shop.tab === id ? 'active' : ''}`} onClick={() => s.setTab(id)}>
              {TAB_NAMES[id]}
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

          {shop.tab === 'goods' &&
            shop.goods.map((m) => (
              <div key={m.id} className="shop-row">
                <div>
                  <b style={{ color: inkOn(m.color) }}>{m.name}</b>　持有 {m.have}
                  <div className="attr-desc">{m.desc}</div>
                </div>
                <div className="consumable-actions">
                  <button className="btn-small" disabled={shop.col < m.price * 5} onClick={() => s.buyGood(m.id, 5)}>
                    買 5 個（{m.price * 5}）
                  </button>
                  <button className="btn-small primary" disabled={shop.col < m.price} onClick={() => s.buyGood(m.id)}>
                    購買 {m.price} {CURRENCY}
                  </button>
                </div>
              </div>
            ))}

          {shop.tab === 'gear' && (
            <>
              {shop.gear.length === 0 && <div className="muted">這批貨賣完了，過一陣子再來看看。</div>}
              {shop.gear.map(({ item, price }) => (
                <div key={item.uid} className="shop-row">
                  <div className="shop-gear">
                    <img src={game.itemIcons.get(item)} alt="" />
                    <div>
                      <b className={rarityClass(item.rarity)} style={{ color: inkOn(RARITY[item.rarity].color) }}>
                        {item.name}
                      </b>
                      {'　'}{RARITY[item.rarity].name} · {slotLabel(item)}
                      <div className="attr-desc">
                        {STAT_ORDER.filter((k) => item.stats[k])
                          .map((k) => `${STATS[k].name} +${formatStat(k, item.stats[k])}`)
                          .join('　')}
                      </div>
                      {shop.equipment[item.slot] && (
                        <div className="attr-desc">
                          目前：{shop.equipment[item.slot].name}（
                          {STAT_ORDER.filter((k) => shop.equipment[item.slot].stats[k])
                            .map((k) => `${STATS[k].name} +${formatStat(k, shop.equipment[item.slot].stats[k])}`)
                            .join('　')}
                          ）
                        </div>
                      )}
                    </div>
                  </div>
                  <button className="btn-small primary" disabled={shop.col < price} onClick={() => s.buyItem(item.uid)}>
                    購買 {price} {CURRENCY}
                  </button>
                </div>
              ))}
            </>
          )}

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
