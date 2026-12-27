import { PROFICIENCY_GROUPS } from '../../data/lifeskills.js';
import { SkillIcon } from '../common/SkillIcon.jsx';
import { WorldMapCanvas } from '../map/WorldMap.jsx';

// 選單的資訊頁：地圖、技能熟練度、任務

export function MapPage({ hud }) {
  return (
    <div className="tab-body map-page">
      <WorldMapCanvas map={hud.map} goal={hud.goal.pos} />
      <div className="worldmap-hint">
        ★ 攻略目標　<span className="wm-wp" /> 傳送石（靠近按 E 傳送）　＋／－ 或滾輪放大縮小、拖曳移動　黑色是還沒探索的地方（走過就會亮起，也可以向情報商購買地圖情報）
      </div>
    </div>
  );
}

export function SkillsTab({ hud }) {
  const groups = Object.entries(PROFICIENCY_GROUPS);
  return (
    <div className="tab-body">
      <section className="skill-group">
        <h3>主動技能</h3>
        <div className="skill-list">
          {hud.skills.map((s) => (
            <div key={s.id} className={`skill-row active-skill ${s.unlocked ? '' : 'off'}`}>
              <div className="as-icon">
                <SkillIcon id={s.unlocked ? s.id : 'lock'} />
              </div>
              <div>
                <div className="skill-head">
                  <b>
                    <kbd>{s.key}</kbd> {s.name}
                  </b>
                  <span className="skill-lv">{s.unlocked ? `冷卻 ${s.cdMax.toFixed(1)} 秒` : `Lv ${s.level} 學會`}</span>
                </div>
                <div className="attr-desc">
                  {s.desc}消耗耐力 {s.stamina}。
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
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

export function QuestTab({ hud }) {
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
