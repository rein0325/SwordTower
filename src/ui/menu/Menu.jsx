// Tab 選單外框與分頁切換
import { useState } from 'react';
import { CharacterPanel } from './CharacterPanel.jsx';
import { BagPage, WeaponPage } from './BagPage.jsx';
import { MapPage, SkillsTab, QuestTab } from './InfoPages.jsx';
import { SettingsPage, ExitPage } from './SettingsPage.jsx';
import { ItemTooltip, useHover } from './items.jsx';

// 右邊的選單列表
/** 分頁旁邊顯示的快捷鍵（data/config.js › MENU_KEYS） */
const NAV_KEY = { map: 'M', bag: 'B', weapon: 'V' };

const TABS = [
  ['weapon', '裝備武器'],
  ['bag', '背包'],
  ['skills', '技能熟練度'],
  ['quests', '任務'],
  ['map', '地圖'],
  ['settings', '設定'],
  ['exit', '離開遊戲'],
];

/**
 * Tab 選單：打開時只有左邊角色示意圖（裝備格＋數值）與右邊的分頁列表；
 * 點了分頁，內容才從分頁列表的右邊展開（再點一次同一頁就收起來）。關掉重開不記上次的分頁，
 * 快捷鍵（M 地圖、B 背包、V 裝備武器）直接打開那一頁。
 * 選取狀態放在這一層，角色示意圖和背包頁共用（點飾品格再點背包裡的飾品＝放進那一格）。
 */
export default function Menu({ hud, game }) {
  const tab = hud.menu.tab;
  const [sel, setSel] = useState(null);
  const [hover, hoverProps] = useHover();

  const pickSlot = (slot) => {
    setSel({ from: 'equip', slot });
    if (slot === 'weapon' || slot === 'offhand') game.setMenuTab(slot === 'weapon' ? 'weapon' : 'bag');
    else if (tab !== 'bag') game.setMenuTab('bag');
  };

  return (
    <div className="screen menu-screen">
      <div className={`menu-panel menu-v2 ${tab ? 'has-content' : ''}`}>
        <CharacterPanel hud={hud} game={game} sel={sel} onPick={pickSlot} hoverProps={hoverProps} />
        <nav className="menu-nav">
          {TABS.map(([id, name]) => (
            <button
              key={id}
              className={`menu-nav-item ${tab === id ? 'active' : ''} ${id === 'exit' ? 'exit' : ''}`}
              onClick={() => {
                setSel(null);
                game.setMenuTab(tab === id ? null : id);
              }}
            >
              {name}
              {NAV_KEY[id] && <kbd>{NAV_KEY[id]}</kbd>}
            </button>
          ))}
          <div className="spacer" />
          <button className="btn-small" onClick={() => game.resume()}>
            關閉（Tab / Esc）
          </button>
        </nav>
        {tab && (
          <main className="menu-content">
            <h2 className="menu-title">{TABS.find(([id]) => id === tab)?.[1]}</h2>
            {tab === 'weapon' && <WeaponPage hud={hud} game={game} sel={sel} setSel={setSel} hoverProps={hoverProps} />}
            {tab === 'bag' && <BagPage hud={hud} game={game} sel={sel} setSel={setSel} hoverProps={hoverProps} />}
            {tab === 'skills' && <SkillsTab hud={hud} />}
            {tab === 'quests' && <QuestTab hud={hud} />}
            {tab === 'map' && <MapPage hud={hud} />}
            {tab === 'settings' && <SettingsPage settings={hud.settings} game={game} />}
            {tab === 'exit' && <ExitPage game={game} />}
          </main>
        )}
      </div>
      <ItemTooltip hover={hover} />
    </div>
  );
}
