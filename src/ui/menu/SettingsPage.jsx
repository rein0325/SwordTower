/** 設定（Tab 選單、標題、暫停共用）。新增選項：SettingsSystem.DEFAULTS 加一個鍵，這裡加一列 */
function Slider({ name, k, min, max, step, show, s, set }) {
  return (
    <label className="set-row">
      <span>{name}</span>
      <input type="range" min={min} max={max} step={step} value={s[k]} onChange={(e) => set(k, +e.target.value)} />
      <b>{show(s[k])}</b>
    </label>
  );
}

function Choice({ name, k, options, s, set }) {
  return (
    <div className="set-row">
      <span>{name}</span>
      <div className="seg">
        {options.map(([v, n]) => (
          <button key={String(v)} className={s[k] === v ? 'on' : ''} onClick={() => set(k, v)}>
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

const pct = (v) => `${Math.round(v * 100)}%`;

export function SettingsPage({ settings, game }) {
  const p = { s: settings, set: (k, v) => game.settings.set(k, v) };
  return (
    <div className="tab-body settings-page">
      <Choice name="畫質" k="quality" options={[['auto', '自動'], ['high', '高'], ['medium', '中'], ['low', '低']]} {...p} />
      <p className="set-note">自動：依電腦速度調整解析度，盡量維持 60 FPS。覺得卡就選「低」。</p>
      <Choice name="視角" k="view" options={[['first', '第一人稱'], ['third', '第三人稱']]} {...p} />
      <Slider name="視野角度" k="fov" min={50} max={90} step={1} show={(v) => `${v}°`} {...p} />
      <Slider name="滑鼠靈敏度" k="sensitivity" min={0.3} max={3} step={0.1} show={(v) => `${v.toFixed(1)}×`} {...p} />
      <Slider name="音效" k="volume" min={0} max={1.5} step={0.05} show={pct} {...p} />
      <Slider name="音樂" k="music" min={0} max={1.5} step={0.05} show={pct} {...p} />
      <Slider name="環境音" k="ambience" min={0} max={1.5} step={0.05} show={pct} {...p} />
      <Choice name="顯示 FPS" k="showFps" options={[[false, '關'], [true, '開']]} {...p} />
    </div>
  );
}

export function ExitPage({ game }) {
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
