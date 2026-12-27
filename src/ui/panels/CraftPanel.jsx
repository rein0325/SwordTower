import { STATS, formatStat } from '../../data/items.js';
import { inkOn } from '../common/inkColor.js';

/** 製作介面（鍛造台、營火鍋、調藥桌）。資料來自 CraftingSystem.snapshot()。 */
export default function CraftPanel({ craft, game }) {
  const sk = craft.skill;
  return (
    <div className="screen menu-screen">
      <div className="menu-panel craft-panel">
        <div className="menu-tabs">
          <b className="craft-title">{craft.name}</b>
          <div className="craft-skill">
            {sk.name} Lv {sk.lv}
            <div className="xp-track small">
              <div style={{ width: sk.max ? '100%' : `${(sk.xp / sk.xpNext) * 100}%` }} />
            </div>
            <span className="sub">{sk.max ? 'MAX' : `${sk.xp} / ${sk.xpNext}`}</span>
          </div>
          <div className="spacer" />
          <button className="btn-small" onClick={() => game.resume()}>
            離開（Esc）
          </button>
        </div>
        {craft.result && (
          <div className={`craft-result ${craft.result.rainbow ? 'rainbow-text rainbow-border' : ''}`} style={{ color: inkOn(craft.result.color), borderColor: craft.result.color }}>
            {craft.result.text}
          </div>
        )}
        <div className="tab-body">
          <div className="recipe-list">
            {craft.recipes.map((r) => (
              <div key={r.id} className={`recipe ${r.locked ? 'locked' : ''}`}>
                <div className="recipe-main">
                  <div className="recipe-name" style={{ color: inkOn(r.out.color) }}>
                    {r.out.name}
                    {r.locked && <span className="recipe-lock">需要 {sk.name} Lv {r.level}</span>}
                  </div>
                  <div className="recipe-desc">
                    {r.out.base
                      ? `基礎能力：${Object.entries(r.out.base.stats)
                          .map(([k, v]) => `${STATS[k].name} +${formatStat(k, v)}`)
                          .join('、')}。${r.out.desc}`
                      : r.out.desc}
                  </div>
                  <div className="recipe-inputs">
                    {r.inputs.map((i) => (
                      <span key={i.id} className={`recipe-input ${i.have >= i.need ? 'ok' : 'lack'}`}>
                        <span style={{ color: inkOn(i.color) }}>{i.name}</span> {i.have}/{i.need}
                      </span>
                    ))}
                  </div>
                </div>
                <button className="btn-small primary" disabled={!r.canCraft} onClick={() => game.crafting.craft(r.id)}>
                  {craft.verb}
                  <span className="recipe-xp">+{r.xp}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
