/** 黑鐵宮「攻略之碑」的詳細面板（game.state === 'stele'，資料來自 systems/town/TownSystem.js › snapshot） */
const STATE = { clear: '已攻略', open: '攻略中', locked: '未開放' };

export default function StelePanel({ stele, onClose }) {
  return (
    <div className="screen menu-screen">
      <div className="menu-panel stele-panel">
        <div className="menu-tabs">
          <div className="shop-npc">攻略之碑</div>
          <div className="stele-now">目前攻略進度：{stele.progress}</div>
          <div className="spacer" />
          <button className="btn-small" onClick={onClose}>
            離開（Esc）
          </button>
        </div>
        <div className="tab-body stele-list">
          {stele.floors.map((f) => (
            <div key={f.floor} className={`stele-row ${f.state}`}>
              <div className="stele-head">
                <b>
                  第 {f.floor} 層　{f.name}
                </b>
                <span className="stele-state">{STATE[f.state]}</span>
              </div>
              {f.checkpoints.length > 0 && (
                <ul className="stele-checks">
                  {f.checkpoints.map((c) => (
                    <li key={c.label} className={c.done ? 'done' : ''}>
                      {c.done ? '✔' : '・'} {c.label}
                    </li>
                  ))}
                </ul>
              )}
              {f.date && <div className="attr-desc">首次攻略：{f.date}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
