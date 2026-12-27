# 任務、NPC、對話、商店

[數值](1_數值參數.md)・[場景](2_場景地圖.md)・[任務NPC](3_任務與NPC.md)・[戰鬥](4_戰鬥與敵人.md)・[成長裝備](5_角色成長與裝備.md)・[生活技能](6_生活技能與製作.md)・[介面](7_介面與選單.md)・[外觀特效](8_外觀特效鏡頭.md)

> **這份管：** 任務內容與進度、NPC（位置、造型、對話、特殊服務）、E 鍵互動、情報商與 col 金錢、攻略之碑、隱藏 NPC。
> **不在這裡：** NPC 站的城鎮建築 → [2_場景地圖](2_場景地圖.md)；城門警衛 → [2_場景地圖](2_場景地圖.md)；NPC 積木人物造型的程式 → [8_外觀特效鏡頭](8_外觀特效鏡頭.md)。
> 路徑沒寫前綴時：`game/` = `src/game/`、`data/` = `src/data/`、`ui/` = `src/ui/`。

## 快速對照：改什麼 → 開哪個檔

| 要改的東西 | 檔案（› 函式） |
|---|---|
| 金錢 col、收購價、地圖情報價格、探索半徑 | `data/economy.js` |
| 商店賣什麼、價格 | `data/shops.js`；流程 `game/systems/town/ShopSystem.js`；介面 `ui/panels/ShopPanel.jsx` |
| 公會委託（可重複任務）、公會階級 | `data/commissions.js`；流程 `game/systems/quest/CommissionSystem.js`；介面 `ui/panels/BoardPanel.jsx` |
| 攻略目標（HUD 右上「目標」、地圖星號） | `game/systems/quest/GuideSystem.js` › `current()` |
| 地圖迷霧、設定 | `game/systems/world/ExplorationSystem.js`、`game/systems/app/SettingsSystem.js` |
| 任務、NPC | `data/quests.js` |
| 任務進度、回報、獎勵 | `game/systems/quest/QuestSystem.js`；狀態在 `game/model/QuestLog.js` |
| NPC 對話選項（`service`：`heal` 休息、`inn` 住宿休息＋存檔、`shop` 交易、`board` 委託板） | `game/systems/quest/DialogSystem.js` |
| E 鍵互動（找目標、提示文字） | `game/systems/world/InteractionSystem.js` |
| 攻略之碑（黑鐵宮石碑、按 E 面板）、隱藏 NPC（找到才上地圖）、樓層資料 | `game/systems/town/TownSystem.js`；石碑模型 `entities/town/Stele.js`；面板 `ui/panels/StelePanel.jsx`；資料 `data/floors.js` |

## 常見改法與注意事項（踩過的坑）

| 要做的事 | 改哪裡 | 注意 |
|---|---|---|
| 新的 E 鍵互動物件 | 在某個系統寫 `interactables()` 回傳 `{ kind, obj, r, text }`，在 `InteractionSystem.candidates()` 加進去、`activate()` 處理 | 例：`TownSystem` 的攻略之碑 |
| 隱藏 NPC（找到才上地圖） | `data/quests.js` › `NPCS[].hidden: true` | 由 `TownSystem` 判斷，地圖過濾在 `HudSnapshot.js` |
| NPC 特殊服務 | `NPCS[].service`（`heal` / `inn` / `shop` / `board`）；商店另外填 `shop: '店 id'`；選項與效果在 `DialogSystem.build()`、`action()` | |

## 系統細節

| 系統 | 邏輯 | 資料 |
|---|---|---|
| 任務狀態 | `model/QuestLog.js`（`status / accept / onKill / refreshCollect / complete`） | `data/quests.js` › `QUESTS` |
| 擊殺／收集進度 | `systems/quest/QuestSystem.js` › `onEnemyKilled()`（監聽 `enemyKilled`） | `objective` |
| 接受任務 | `systems/quest/QuestSystem.js` › `accept()` | — |
| 回報與獎勵 | `systems/quest/QuestSystem.js` › `turnIn()`、`describeReward()` | `QUESTS[].reward` |
| NPC 頭上 ! ? | `systems/quest/QuestSystem.js` › `npcMark()` → `entities/town/Npc.js` › `updateUI()` | — |
| NPC 模型、轉頭、待機動作（呼吸、重心晃動） | `entities/town/Npc.js` › `update()`（模型沿用 `playerModel.js`） | `NPCS[].look` |
| 互動偵測（E） | `systems/world/InteractionSystem.js` › `update()`、`activate()` | `PLAYER.interactRange` |
| 對話內容與選項 | `systems/quest/DialogSystem.js` › `build()`、`action()` | `NPCS[].greeting`、`QUESTS[].desc / completeText` |
| 對話框介面 | `ui/panels/Dialog.jsx` › `Dialog` | — |
| 藥師休息 | `systems/quest/DialogSystem.js` › `action()` 的 `heal` | `NPCS[].service: 'heal'` |
| 旅館住宿（回滿＋存檔） | `systems/quest/DialogSystem.js` › `action()` 的 `inn` | `NPCS[].service: 'inn'`（旅館老闆 博恩） |
| 攻略之碑（黑鐵宮） | `systems/town/TownSystem.js`（`floors`、`progressText`、`openStele`、`recordClear`）；石碑 `entities/town/Stele.js`（`refresh` 重畫刻字）；面板 `ui/panels/StelePanel.jsx`；`game.state = 'stele'` | `data/floors.js` › `FLOORS`、`LOCKED_SHOWN`；首次攻略日期 `char.flags.floorClears` |
| 隱藏 NPC（情報商 薇拉） | `systems/town/TownSystem.js` › `update()`、`npcVisible()`；地圖過濾在 `HudSnapshot.js` | `NPCS[].hidden`；找到的記在 `char.flags.foundNpcs` |
| HUD 任務追蹤 | `systems/quest/QuestSystem.js` › `tracked()` → `ui/hud/Hud.jsx` › `QuestTracker` | — |
| 任務清單 | `systems/quest/QuestSystem.js` › `all()` → `ui/menu/InfoPages.jsx` › `QuestTab` | — |
| 金錢 col（擊殺、任務、賣東西） | `ProgressionSystem.addCol()`；`Character.col` | `data/economy.js` › `CURRENCY`、`START_COL`、`killCol`、`MATERIAL_PRICE`、`itemPrice` |
| 商店（情報商薇拉、鐵匠鋪老闆、礦鎮補給商、塔下裝備商） | `systems/town/ShopSystem.js`（`restock` 每 15 分鐘換一批裝備、`buyGood`、`buyItem`、`sellItem`、`buyMapInfo`）；介面 `ui/panels/ShopPanel.jsx`；`game.state = 'shop'` | `data/shops.js` › `SHOPS`；`data/economy.js` › `MAP_INFO` |
| 公會委託 | `systems/quest/CommissionSystem.js`：`fill` 依等級與旗標補滿板子、`accept`、`onKill`、`turnIn`、`checkRank` 升階送裝備；`game.state = 'board'`；進行中的委託也顯示在 HUD 任務追蹤 | `data/commissions.js`；存檔欄位 `guild` |
| 攻略目標 | `systems/quest/GuideSystem.js`：只看旗標、傳送石、任務狀態決定下一步，不含劇情 | 建議等級寫在 `current()` |

## 目前的任務

| id | 類型 | 委託人 | 目標 | 前置 | 獎勵 |
|---|---|---|---|---|---|
| `main1` | 主線 | 嚮導 艾琳 | 討伐野豬（兩種皆算，`boar_any`）×6 | — | 經驗 80、嚮導的旅行外套 |
| `main2` | 主線 | 嚮導 艾琳 | 擊敗苔岩守衛 | `main1` | 經驗 300 |
| `side1` | 支線 | 藥師 托瑪 | 交出野豬獸脂 ×5（會扣除） | — | 經驗 50、藥水上限 +1 |
| `side2` | 支線 | 嚮導 艾琳 | 討伐岩甲野豬 ×3 | — | 經驗 90、疾風護符 |
| `side3` | 支線 | 藥師 托瑪 | 交出藥草 ×4（會扣除） | — | 經驗 40、強效回復藥 ×2 |

- 狀態流程：`locked → available → active → ready → completed`
- 擊殺任務只計算接受之後的擊殺；收集任務以背包內材料數量計算。

## 新增任務

1. `data/quests.js` › `QUESTS` 加一筆，`giver` 填 NPC id。
2. 在該 NPC 的 `NPCS[].quests` 加入任務 id。
3. 目標：`{ kind: 'kill', target, count }` 或 `{ kind: 'collect', target: 材料id, count }`（加 `consume: true` 會扣材料）。
4. 新的獎勵類型：改 `systems/quest/QuestSystem.js` › `turnIn()` 與 `describeReward()`。

## 新增 NPC 或 NPC 功能

1. `data/quests.js` › `NPCS` 加一筆（`pos`、`look`、`greeting`、`quests`）。
2. 特殊功能（例如商店）：在 `systems/quest/DialogSystem.js` › `build()` 依 `npc.data.service` 加選項，在 `action()` 加處理。功能本身複雜的話，另外寫一個 system（例如 `ShopSystem.js`），對話只負責呼叫它。

## 新增商店或委託

- 新商店：`data/shops.js` › `SHOPS` 加一筆 → NPC 加 `service: 'shop', shop: '店 id'`。分頁由 `tabs` 決定，不用改介面。
- 新委託：`data/commissions.js` › `COMMISSIONS` 加一筆。`needs` 填 `char.flags` 的名字，可以讓它到後期才出現。
- 三位裝備商目前只用職稱當名字，等故事定案再取名。
