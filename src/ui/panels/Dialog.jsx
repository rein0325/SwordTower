// NPC 對話框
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
