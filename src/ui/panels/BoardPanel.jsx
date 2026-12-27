import { CURRENCY } from '../../data/economy.js';

function Entry({ c, children }) {
  return (
    <div className={`shop-row board-row ${c.ready ? 'ready' : ''}`}>
      <div>
        <b>{c.title}</b>
        <div className="attr-desc">地點：{c.where}</div>
        <div className="board-reward">
          {c.reward.col} {CURRENCY}　經驗 {c.reward.exp}　貢獻 +{c.reward.points}
        </div>
      </div>
      <div className="consumable-actions">{children}</div>
    </div>
  );
}

/** 公會委託板（game.state === 'board'，資料來自 systems/quest/CommissionSystem.js › snapshot） */
export default function BoardPanel({ board, game }) {
  const s = game.commissions;
  const pct = board.next ? ((board.points - board.base) / (board.next.points - board.base)) * 100 : 100;
  return (
    <div className="screen menu-screen">
      <div className="menu-panel shop-panel">
        <div className="menu-tabs">
          <div className="shop-npc">公會委託板</div>
          <div className="board-rank">
            <b>{board.rank}</b>
            <div className="xp-track small">
              <div style={{ width: `${pct}%` }} />
            </div>
            <span>{board.next ? `再 ${board.next.points - board.points} 點貢獻升${board.next.name}` : '已是最高階'}</span>
          </div>
          <div className="spacer" />
          <div className="cs-col">
            {board.col} <small>{CURRENCY}</small>
          </div>
          <button className="btn-small" onClick={() => game.resume()}>
            離開（Esc）
          </button>
        </div>
        <div className="tab-body shop-list">
          <h3>
            進行中 {board.active.length} / {board.maxActive}
          </h3>
          {board.active.length === 0 && <div className="muted">還沒接委託。從下面挑一張，達成後回來領報酬。</div>}
          {board.active.map((c) => (
            <Entry key={c.key} c={c}>
              <span className="board-progress">
                {c.progress} / {c.count}
              </span>
              {c.ready ? (
                <button className="btn-small primary" onClick={() => s.turnIn(c.key)}>
                  領取報酬
                </button>
              ) : (
                <button className="btn-small" onClick={() => s.abandon(c.key)}>
                  放棄
                </button>
              )}
            </Entry>
          ))}
          <div className="board-head">
            <h3>可以接的委託</h3>
            <button className="btn-small" onClick={() => s.reroll()} disabled={board.col < board.rerollCost}>
              換一批（{board.rerollCost} {CURRENCY}）
            </button>
          </div>
          {board.offers.map((c) => (
            <Entry key={c.key} c={{ ...c, ready: false }}>
              <button className="btn-small primary" disabled={board.active.length >= board.maxActive} onClick={() => s.accept(c.key)}>
                接下
              </button>
            </Entry>
          ))}
        </div>
      </div>
    </div>
  );
}
