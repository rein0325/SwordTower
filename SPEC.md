# PROJECT: TOWER — 程式規格書

> 版本：原型 v0.4（企畫書第一～三階段＋第四階段的生活技能、裝備製作、技能熟練度；積木風美術、第一／第三人稱切換），程式已模組化。
> 企畫內容請看 [writing-block.md](writing-block.md)；本文件說明**程式怎麼組成、每個系統在哪個檔案、要改什麼去哪裡改**。

---

## 目錄

1. [快速開始](#1-快速開始)
2. [技術架構與模組原則](#2-技術架構與模組原則)
3. [檔案總覽](#3-檔案總覽)
4. [系統 → 程式對照表](#4-系統--程式對照表)（**最常用，要改東西先看這裡**）
5. [主迴圈、事件與狀態機](#5-主迴圈事件與狀態機)
6. [各系統詳細規格](#6-各系統詳細規格)
7. [數值調整速查](#7-數值調整速查)
8. [常見修改教學](#8-常見修改教學)
9. [存檔格式](#9-存檔格式)
10. [測試與除錯](#10-測試與除錯)
11. [已知限制與待辦](#11-已知限制與待辦)

> 以下路徑若沒有特別寫出前綴，`game/` 代表 `src/game/`，`data/` 代表 `src/data/`，`ui/` 代表 `src/ui/`。

---

## 1. 快速開始

```powershell
cd C:\Users\user\Documents\code\SAO
npm install      # 第一次或套件有變動時
npm run dev      # 開發伺服器 http://localhost:5173（改檔案會自動重新載入）
npm run build    # 輸出正式版到 dist/
```

## 2. 技術架構與模組原則

| 項目 | 技術 |
|---|---|
| 3D 渲染 | Three.js（`MeshToonMaterial` 三階卡通光影） |
| 介面 | React 19（只負責 HUD、選單、對話） |
| 建置 | Vite |
| 存檔 | 瀏覽器 `localStorage` |
| 音效 | Web Audio 即時合成（無音檔） |
| 美術 | 積木風：人物、怪物、BOSS 用圓角方塊拼成＋動漫描邊；環境用 shader 地面、葉片樹冠、後製（無外部素材） |

### 分層

```
data/            純資料：數值、物品、任務、NPC。改平衡只動這裡。
game/core/       基礎設施：事件匯流排、輸入
game/model/      純資料模型（不含 Three.js）：角色成長、任務狀態，可存檔
game/entities/   場景中的物件：玩家、敵人、BOSS、NPC、掉落物、採集點、製作設施，以及它們的模型與動畫
game/systems/    遊戲規則：戰鬥、碰撞、安全區、成長、任務、對話、互動、熟練度、採集、製作、消耗品、持續效果、存檔、鏡頭、HUD 快照
game/world/      場景搭建：地形、城鎮、山脈、高塔、植被、材質
game/fx/         演出：特效、音效
game/utils/      共用工具（數學）
game/Game.js     組裝所有模組、主迴圈、遊戲流程狀態
ui/              React 介面：只讀 Game 的快照、呼叫系統的公開方法
```

### 模組原則（之後寫新功能請遵守）

1. **一個檔案只負責一件事。** 新功能優先新增一個 system 或 entity，不要把邏輯堆回 `Game.js`。
2. **`Game.js` 只做組裝與流程。** 規則寫在 `systems/`，物件行為寫在 `entities/`。
3. **系統之間用事件溝通。** 例如擊殺敵人時發出 `enemyKilled`，成長系統和任務系統各自處理，互不直接呼叫（見 [5.2](#52-事件)）。
4. **資料和邏輯分開。** 數值放 `data/`，可存檔的狀態放 `model/`，兩者都不碰 Three.js。
5. **遊戲邏輯不碰 React，React 不碰 Three.js。** 介面透過 `snapshot()` 讀資料，透過系統的公開方法改資料。
6. **模型、動畫和行為分開。** 例如玩家：`playerModel.js`（模型）、`PlayerAnimator.js`（動畫）、`Player.js`（行為）。

---

## 3. 檔案總覽

```
SAO/
├─ index.html / vite.config.js / package.json
├─ writing-block.md        企畫書
├─ SPEC.md                 本文件
└─ src/
   ├─ main.jsx             React 進入點
   ├─ App.jsx              建立 Game、掛載 HUD；開發模式掛 window.__game 與 window.__dev
   ├─ index.css            所有介面樣式
   │
   ├─ data/                ── 資料（調數值改這裡）──
   │  ├─ config.js         玩家動作、敵人種類、BOSS、世界配置（含安全區）
   │  ├─ progression.js    基礎能力、升級曲線、屬性點、背包大小
   │  ├─ items.js          稀有度（七級）、裝備底材（掉落／鍛造）、詞條、固定裝備、材料、rollItem / makeUnique / craftItem
   │  ├─ gearLooks.js      防具、飾品外觀（目前用於背包縮圖）
   │  ├─ weaponLooks.js    武器外觀零件（劍身、護手、握柄、柄頭、金屬）、rollWeaponLook / weaponLookOf
   │  ├─ quests.js         任務內容、NPC 資料
   │  ├─ lifeskills.js     熟練度種類與升級曲線、戰鬥熟練度、採集點種類
   │  ├─ recipes.js        製作設施、配方、裝備分解
   │  └─ consumables.js    料理與藥劑（回復、持續效果）
   │
   ├─ game/
   │  ├─ Game.js           組裝、主迴圈、流程狀態（新遊戲／繼續／暫停／選單／結束）
   │  ├─ devTools.js       開發模式測試指令 window.__dev（備份存檔、傳送、自由鏡頭、俯瞰、檢查被擋住）
   │  ├─ debug/DebugMode.js 除錯版（/debug.html）：存檔分開、直接進遊戲、傳送、加速、飛行穿牆、無敵、畫面上顯示錯誤
   │  │
   │  ├─ core/
   │  │  ├─ EventBus.js    事件匯流排（on / emit）
   │  │  └─ Input.js       鍵盤滑鼠、輸入緩衝
   │  │
   │  ├─ model/            ── 可存檔的資料模型 ──
   │  │  ├─ Character.js   名字、等級、屬性、裝備、背包、材料、消耗品、熟練度、能力值計算
   │  │  └─ QuestLog.js    任務狀態與進度
   │  │
   │  ├─ entities/         ── 場景物件 ──
   │  │  ├─ Player.js          玩家狀態機與操作（第一人稱：身體隱藏、永遠面向視線；第三人稱：身體轉向移動方向）
   │  │  ├─ ViewModel.js       第一人稱的手臂、武器、釣竿、藥水瓶與刀光（自己的小場景，畫在最上層）
   │  │  ├─ PlayerAnimator.js  玩家程序化動畫（揮劍軌跡、衝刺、跳躍、格檔姿勢、刀光）
   │  │  ├─ playerModel.js     積木風玩家／NPC（style 決定髮型與服裝）、rbox / taperBox 積木零件、buildHandItems 劍與釣竿、setWeaponLook、SwordTrail
   │  │  ├─ vrmModel.js        VRM 人物：loadVrm、buildVrmPlayerModel、syncVrmPose（虛擬關節 → VRM 骨架）
   │  │  ├─ armorPieces.js     穿在身上的防具零件（胸甲、肩甲、護腕），setArmorLook
   │  │  ├─ weaponModel.js     依外觀資料組裝單手劍（buildWeapon）
   │  │  ├─ gearModels.js      防具、飾品小模型（buildArmor / buildAccessory）
   │  │  ├─ Enemy.js           一般敵人 AI（野豬、野狼、狗頭人共用；狗頭人用 animateArms 揮武器）
   │  │  ├─ enemyParts.js      怪物模型共用零件：part、angryEyes（怒眼＋紅光球）
   │  │  ├─ wolfModel.js       積木風野狼／灰鬃狼
   │  │  ├─ koboldModel.js     積木風狗頭人（kind：miner / scout / warrior）
   │  │  ├─ boarModel.js       積木風野豬（厚肩、壓低的方頭、琥珀色怒眼加斜眉、方塊獠牙與鬃毛）；`armor: true` 加長苔岩板
   │  │  ├─ Boss.js            BOSS AI 與招式（cfg + 模型建構函式，苔岩守衛與鏽牙領主共用）
   │  │  ├─ bossModel.js       積木風 BOSS 苔岩守衛
   │  │  ├─ koboldLordModel.js 樓層頭目 鏽牙領主·葛倫多
   │  │  ├─ Waypoint.js        傳送石（石座＋浮空水晶）
   │  │  ├─ Npc.js             城鎮 NPC
   │  │  ├─ LootManager.js     地上掉落物（光柱、自動撿取）
   │  │  ├─ GatherNode.js      採集點（藥草叢、礦脈、池塘）：可採狀態與重生
   │  │  ├─ gatherModels.js    採集點模型
   │  │  ├─ CraftStation.js    製作設施（鍛造台、營火鍋、調藥桌）
   │  │  └─ stationModels.js   製作設施模型
   │  │
   │  ├─ systems/          ── 遊戲規則 ──
   │  │  ├─ CombatSystem.js     命中判定、傷害、格檔／完美格檔／閃避／破防
   │  │  ├─ CollisionSystem.js  障礙物、NPC、安全區邊界、地圖邊界、角色互推
   │  │  ├─ SafeZoneSystem.js   三座城鎮的安全區判定與進出提示
   │  │  ├─ ZoneSystem.js       區域名稱橫幅、zoneChanged 事件、隧道／塔內變暗與提燈
   │  │  ├─ SpawnSystem.js      野外怪物群：玩家附近才建立，遠了就收起
   │  │  ├─ WaypointSystem.js   傳送石開啟、傳送選單、重生城鎮
   │  │  ├─ TowerSystem.js      高塔的門、樓梯、出口傳送點與 player.area
   │  │  ├─ ExplorationSystem.js 地圖迷霧：走過才亮、城鎮整座亮、購買地圖情報整區亮；存檔
   │  │  ├─ ShopSystem.js       情報商：賣地圖情報、收購材料與裝備（col）
   │  │  ├─ SettingsSystem.js   設定：滑鼠靈敏度、音量、畫質、視角（localStorage，和存檔分開）
   │  │  ├─ ProgressionSystem.js 經驗升級、掉落、撿取、套用能力值、配點與換裝
   │  │  ├─ QuestSystem.js      任務進度、接受、回報與獎勵、NPC 標記
   │  │  ├─ DialogSystem.js     NPC 對話內容與選項處理
   │  │  ├─ InteractionSystem.js E 鍵互動：找最近的 NPC／設施／採集點，交給對應系統
   │  │  ├─ ProficiencySystem.js 熟練度累積、升級，以及所有熟練度加成的計算
   │  │  ├─ GatheringSystem.js  採集、挖礦、釣魚（讀條、上鉤判定、收穫、釣線）
   │  │  ├─ CraftingSystem.js   鍛造、烹飪、製藥、裝備分解
   │  │  ├─ ConsumableSystem.js 使用料理／藥劑、快捷欄（Q）
   │  │  ├─ BuffSystem.js       持續效果（計時、回血、能力值加成）
   │  │  ├─ SaveSystem.js       存檔／讀檔（localStorage）
   │  │  ├─ CameraController.js 第一／第三人稱鏡頭（V 切換，存 localStorage）：視角、眼睛高度、跟隨、震動、WASD 方向換算
   │  │  └─ HudSnapshot.js      產生給 React 的 HUD 快照
   │  │
   │  ├─ world/
   │  │  ├─ world.js       組裝整個樓層：光源、地面、城鎮、山脈、高塔、植被
   │  │  ├─ layout.js      道路、隧道、山脈的幾何判定（roadDist、inTunnel、inMountain、isBuiltUp）
   │  │  ├─ kit.js         建築積木組（合併網格＋描邊外殼）、rectCollider
   │  │  ├─ startTown.js   起始之鎮（護城河、城牆、四座城門與橋、沿街民宅）
   │  │  ├─ townCenter.js  起始之鎮中心（祭壇、廣場柱廊、黑鐵宮、花園、市集、酒館、教堂、西街商店、路燈）
   │  │  ├─ townParts.js   城鎮共用零件（材質、房屋、攤販、菜園、柴堆、招牌）
   │  │  ├─ startStreets.js 起始之鎮配置 TOWN 與街道網；terrain.js 的磚塊街、小地圖、蓋房子共用
   │  │  ├─ mountains.js   山脈、礦坑隧道建模（迷宮坑道、柵欄 tunnelGate）、苔岩廣場、外圈斷崖
   │  │  ├─ tunnelLayout.js 礦坑迷宮版面（節點格子＋深度優先迷宮＋環路，通道中間折彎）
   │  │  ├─ height.js      地形起伏：高度表 heightAt、地面網格 terrainGeometry、shader 用的 HEIGHT_GLSL
   │  │  ├─ smallTowns.js  礦工小鎮、塔下小鎮、高塔外觀
   │  │  ├─ towerLayout.js 高塔內部版面（三層圓形洞窟迷宮＋王座之間、塔門位置）、towerAreaAt、towerCapDist
   │  │  ├─ towerInterior.js 高塔內部建模與碰撞
   │  │  ├─ placements.js  怪物群、採集點、設施、傳送石的撒放規則
   │  │  ├─ scatter.js     分區塊的樹、岩石、草叢（玩家附近才生成）
   │  │  ├─ mapData.js     小地圖／大地圖用的區域格與線條
   │  │  ├─ sky.js         天空圓頂（shader 漸層＋雲、星星、太陽）、第二層底部岩盤 buildCeiling、霧
   │  │  ├─ grassMask.js   建築底下不長草的遮罩（Kit 自動登記 bareQuad / bareCircle）
   │  │  ├─ benches.js     長椅模型與座位 SEATS
   │  │  ├─ terrain.js     地面配色 shader（區域色、土路、城鎮石板、迷宮、池塘）、跟著玩家的草地
   │  │  ├─ foliage.js     樹冠：很多片葉子貼圖堆成的蓬鬆樹冠
   │  │  └─ materials.js   卡通材質、mesh 工具、固定亂數
   │  │
   │  ├─ fx/
   │  │  ├─ Effects.js     粒子、衝擊波、傷害數字、閃光、橫幅、提示訊息
   │  │  ├─ PostFX.js      後製：環境光遮蔽、第一人稱手臂、光暈、色調映射、調色與暗角
   │  │  └─ audio.js       合成音效（含登入演出 bootPulse / bootStep / bootCheck / bootRush / bootChord）
   │  │
   │  └─ utils/
   │     └─ math.js        lerp、ease、angleLerp、wrapAngle、distXZ
   │
   └─ ui/
      ├─ BootSequence.jsx  登入演出「登塔同步」（canvas 畫塔＋系統檢查文字＋輸入名字；開發模式 window.__boot.seek(秒)）
      ├─ Hud.jsx           標題、HUD、任務追蹤、暫停／死亡／通關畫面、選單快捷鍵
      ├─ Menu.jsx          Tab 選單：左角色示意圖（11 格裝備＋數值＋配點）、右選單（裝備武器／背包／技能熟練度／任務／地圖／設定／離開遊戲）、NPC 對話框
      ├─ ShopPanel.jsx     情報商交易介面（地圖情報、出售材料、出售裝備）
      └─ CraftPanel.jsx    製作介面（配方清單）
```

### 誰可以呼叫誰

```
ui/ ──呼叫──▶ Game（流程）、game.progression、game.dialogs、game.crafting、game.consumables
Game ──建立──▶ 所有 entities、systems、model
entities ──呼叫──▶ game.combat、game.camera、game.safeZone、game.proficiency、game.consumables、game.buffs、game.effects、game.audio、game.events
systems ──讀寫──▶ game.player、game.enemies、game.char、game.questLog …
systems ◀──事件──▶ systems（透過 game.events）
model、data ──不依賴──▶ 任何其他模組
```

---

## 4. 系統 → 程式對照表

> 格式：`檔案` › `函式`。數值類的修改大多只需要動 `data/`。

### 4.1 戰鬥

| 系統 | 邏輯 | 數值 |
|---|---|---|
| 移動、跑步 | `entities/Player.js` › `update()` 的 `idle/move`；方向由 `systems/CameraController.js` › `moveVector()` 換算 | `data/config.js` › `PLAYER.walkSpeed / runSpeed` |
| 三段連擊 | `entities/Player.js` › `startAttack()`、`update()` 的 `attack` | `PLAYER.combo[]` |
| 攻擊自動朝向 | `entities/Player.js` › `startAttack()` → `systems/CombatSystem.js` › `findTarget()` | `PLAYER.autoAimRange` |
| 攻擊命中判定 | `systems/CombatSystem.js` › `playerAttack()`（扇形） | `combo[].range / arc` |
| 傷害計算 | `systems/CombatSystem.js` › `damageEnemy()`；熟練度倍率在 `playerAttack()` 乘上 | 能力值（`data/progression.js`）、`PLAYER.staggerBonus` |
| 主動技能 R／T／F／G（目前只有 R 旋風斬，T F G 是空格） | `entities/Player.js` › `trySkill()`、`update()` 的 `skill`；冷卻與段數由 `systems/ProficiencySystem.js` › `whirlwind()` 決定 | `PLAYER.skill`、`WHIRLWIND_EXTRA_HIT` |
| 衝刺（Shift，前段無敵；按住持續奔跑） | `entities/Player.js` › `tryDash()`、`update()` 的 `dash`、`isInvulnerable()` | `PLAYER.dash` |
| 跳躍（空白鍵） | `entities/Player.js` › `tryJump()`、`updateVertical()`（地面高度 `collision.groundAt` = 地形 `world/height.js` › `heightAt` ＋站得上去的岩石、台階；走上坡、台階每秒最多 6 m 平順移動） | `PLAYER.jump` |
| 格檔判定總入口 | `systems/CombatSystem.js` › `enemyAttackPlayer()` | `PLAYER.block` |
| 完美格檔／普通格檔／破防 | `systems/CombatSystem.js` › `perfectParry()`、`normalBlock()`、`guardBreak()` | `PLAYER.block` |
| 開始格檔 | `entities/Player.js` › `startBlock()` | — |
| 玩家受傷 | `entities/Player.js` › `takeHit()` | `PLAYER.hurtTime / invulnAfterHit` |
| 防禦減傷 | `systems/CombatSystem.js` › `reduceDamage()` | `PLAYER.defenseK` |
| 耐力 | `entities/Player.js` › `update()` 開頭（含料理加成）、`useStamina()` | `PLAYER.staminaRegen / staminaRegenDelay` |
| 回復藥水（快捷欄 Q 的預設內容：`char.quickItem` 為 null） | `entities/Player.js` › `update()` 的 `KeyQ` → `potion` 狀態 | `PLAYER.potion` |
| 打擊停頓、慢動作 | 由 `CombatSystem` 設定 `game.hitstop / slowmo`；`Game.js` › `update()` 套用 | — |
| 碰撞與推擠 | `systems/CollisionSystem.js`（空間格子；圓形與線段障礙，線段帶 `box: true`（`kit.js` › `rectCollider` 產生）時用直角方框、否則是兩端圓頭的膠囊，距離都由 `segDistance()` 算；塔內岩壁不是障礙物，鏡頭用 `towerCapDist` 判斷；`constraints` 護城河與山脈；`blocksView` 鏡頭視線：有 `h` 用 `h`，沒有就依 `map` 種類查 `VIEW_H` 的高度，房子、城牆、教堂、塔、木屋、攤販都會擋鏡頭；沒種類也沒高度的不擋） | 地圖半徑 `data/worldMap.js` › `MAP_RADIUS` |

### 4.2 敵人

| 系統 | 邏輯 | 數值 |
|---|---|---|
| 一般敵人 AI | `entities/Enemy.js` › `update()`（狀態機）、`updateVisual()`（姿勢、眼睛紅光） | `data/config.js` › `ENEMY_TYPES` |
| 一般敵人模型 | `entities/boarModel.js` › `buildBoar()`；`Enemy.js` 的 `MODELS` 依 `cfg.model` 選模型 | `ENEMY_TYPES[].model / color / armor / scale` |
| 動漫描邊、皮膚材質 | `world/materials.js` › `addOutline(root, 粗細)`、`skinToon()` | — |
| 積木人物的臉（大眼睛、眉毛、嘴）、眨眼 | `entities/playerModel.js` › `buildBrickFace()`、`updateBlink()` | `buildPlayerModel(opts)` 的 `eyes` 眼睛顏色、`style` 決定眉毛角度 |
| 積木人物的髮型與服裝 | `entities/playerModel.js` › `buildHair()`、`buildOutfit()` | `opts.style`：`swordsman` / `guide` / `alchemist` / `smith` |
| 積木零件 | `entities/playerModel.js` › `rbox()`（圓角方塊）、`taperBox()`（梯形） | — |
| HUD 動畫風外觀 | `index.css` 最後的「日系動畫風 HUD 外觀」區塊（`--anime-*` 變數） | — |
| 敵人頭上血條（戰鬥中或 5 秒內受傷才顯示，白色殘血延遲退下） | `entities/Enemy.js` › `updateUI()`；樣式 `index.css` › `.enemy-bar`、`.enemy-track .trail` | — |
| BOSS 頭頂血條（名字、白色殘血、暴怒／倒地標籤、硬直條；交戰中才顯示） | `entities/Boss.js` › `updateUI()`；樣式 `.boss-head`、`.poise-row` | — |
| BOSS 硬直條（累積傷害集滿就倒地，停手後慢慢退） | `entities/Boss.js` › `takeDamage()`、`update()` 的 `poise` | `BOSS.poise` |
| BOSS 戰玩家青色描邊 | `entities/Player.js` › `setBossFocus()` → `world/materials.js` › `setOutlineColor()` | — |
| BOSS AI（兩隻共用；招式依 `cfg.attacks` 有哪些而定） | `entities/Boss.js` › `update()`、`chooseAction()`、`pickClose()`、`updateAttack()` | `data/config.js` › `BOSS`（苔岩守衛）、`LORD`（鏽牙領主） |
| 領主專屬招式：迴旋斬 `spin`、躍斬 `leap`、暴怒後橫斬接迴旋斬 | `entities/Boss.js` › `updateAttack()`、`endAttack()` | `LORD.attacks.spin / leap` |
| BOSS 模型 | `entities/bossModel.js` › `buildGolem()` | — |
| BOSS 姿勢動畫 | `entities/Boss.js` › `applyPose()`（各招式姿勢寫在 `updateAttack()`） | — |
| BOSS 攻擊提示（眼睛紅光） | `entities/Boss.js` › `updateAttack()` 開頭 + `applyPose()` 眼睛區塊 | `BOSS.flashLead` |
| BOSS 重擊紅圈（外圈＋由中心長滿的實心圓） | `entities/Boss.js` › `indicator`、`indicatorFill`、`updateAttack()` 的 `slam` | `BOSS.attacks.slam` |
| BOSS 暴怒 | `entities/Boss.js` › `takeDamage()` | `BOSS.phase2` |
| BOSS 重生 | `Game.js` › `updateBossRespawn()`（`game.bosses` 逐一檢查） | `cfg.respawnTime` |
| 脫離追擊 | 一般怪物：`entities/Enemy.js` 的 `return` 狀態；BOSS：`entities/Boss.js` › `update()` 開頭與 `return` 狀態 | `WORLD.enemyLeash / bossLeash` |
| 敵人配置與出現 | `world/placements.js` › `ENEMY_RULES`（依區域撒放）；`systems/SpawnSystem.js`（150 m 內出現、220 m 外收起） | `ENEMY_TYPES` |

### 4.3 角色成長

| 系統 | 邏輯 | 數值 |
|---|---|---|
| 能力值計算 | `model/Character.js` › `recalc()` | `data/progression.js` › `BASE_STATS / LEVEL_GROWTH` |
| 經驗與升級 | `model/Character.js` › `addExp()`；演出在 `systems/ProgressionSystem.js` › `gainExp()` | `LEVEL` |
| 屬性點分配 | `systems/ProgressionSystem.js` › `allocate()` → `model/Character.js` › `allocate()` | `ATTRIBUTES` |
| 能力值套用到玩家 | `systems/ProgressionSystem.js` › `applyStats()`（含換手上武器外觀） | — |
| 武器外觀（零件組合） | `data/weaponLooks.js` › `rollWeaponLook()`、`weaponLookOf()`；組裝在 `entities/weaponModel.js` › `buildWeapon()`；換裝在 `playerModel.js` › `setWeaponLook()` | `WEAPON_BASE_LOOKS`（每種底材的金屬與劍身）、`ORNATE`（稀有度→華麗程度） |
| 背包裝備縮圖 | `fx/ItemIcons.js`（`game.itemIcons.get(item)`，離屏渲染並依外觀快取）；模型來自 `weaponModel.js`、`gearModels.js` | `data/gearLooks.js` › `ARMOR_LOOKS / ACCESSORY_LOOKS` |
| 背包操作：滑鼠移上看屬性、點一下與目前裝備比較 | `ui/Menu.jsx` › `BagPage`、`ItemDetail`、`ItemTooltip`、`ItemIcon` | — |
| 擊殺獎勵 | `systems/ProgressionSystem.js` › `onEnemyKilled()`（監聽 `enemyKilled`） | `ENEMY_TYPES[].exp`、`BOSS.exp` |

### 4.4 裝備與背包

| 系統 | 邏輯 | 數值 |
|---|---|---|
| 玩家 VRM 人物（有 `public/models/player.vrm` 就用，否則用程式人物） | `entities/Player.js` › `loadVrmModel()`（Game 建立玩家後呼叫）→ `entities/vrmModel.js`；每幀 `updatePose()` 先跑 PlayerAnimator，再 `syncVrmPose()` 把虛擬關節換成骨頭轉動 | `vrmModel.js` › `TARGET_HEIGHT` |
| 身上裝備外觀（武器握手上、防具零件） | `ProgressionSystem.applyStats()` → `Player.setGearLooks(weaponLook, armorLook)` → `setWeaponLook()`、`armorPieces.js` › `setArmorLook()`；掛點 `model.armorSockets` | `data/gearLooks.js` › `ARMOR_LOOKS` |
| 隨機詞條裝備 | `data/items.js` › `rollItem(level, minRarity)` | `BASES / AFFIXES / RARITY` |
| 固定詞條裝備 | `data/items.js` › `makeUnique(id)` | `UNIQUE_ITEMS` |
| 掉落判定 | `systems/ProgressionSystem.js` › `onEnemyKilled()` | `ENEMY_TYPES[].drops`、`BOSS.firstKillDrop` |
| 地上掉落物 | `entities/LootManager.js` › `spawn()`、`update()` | — |
| 撿取／給予物品 | `systems/ProgressionSystem.js` › `pickUpItem()`、`giveItem()` | `BAG_SIZE` |
| 裝備／卸下／丟棄 | `systems/ProgressionSystem.js` › `equip(uid, target?) / unequip / discard` → `model/Character.js` 同名方法；飾品格選擇與上限 `Character.accTarget()`、`accCount()` | `data/items.js` › `ACC_KINDS`、`ARMOR_SLOTS`、`ACC_SLOTS` |
| 金錢 col（擊殺、任務、賣東西） | `ProgressionSystem.addCol()`；`Character.col` | `data/economy.js` › `CURRENCY`、`START_COL`、`killCol`、`MATERIAL_PRICE`、`itemPrice` |
| 商店（情報商 薇拉，起始之鎮） | `systems/ShopSystem.js`；對話選項 `DialogSystem`（`service: 'shop'`）；介面 `ui/ShopPanel.jsx`；`game.state = 'shop'` | `data/economy.js` › `MAP_INFO` |
| 材料 | `model/Character.js` › `addMaterial / useMaterial` | `data/items.js` › `MATERIALS` |
| 背包介面 | `ui/Menu.jsx` › `BagPage`、`ItemCard` | — |
| 角色示意圖（2D 剪影＋裝備格＋數值＋配點） | `ui/Menu.jsx` › `CharacterPanel`、`Silhouette`、`EquipSlot` | — |
| 裝備武器頁 | `ui/Menu.jsx` › `WeaponPage` | — |

### 4.5 任務、NPC、城鎮

| 系統 | 邏輯 | 資料 |
|---|---|---|
| 任務狀態 | `model/QuestLog.js`（`status / accept / onKill / refreshCollect / complete`） | `data/quests.js` › `QUESTS` |
| 擊殺／收集進度 | `systems/QuestSystem.js` › `onEnemyKilled()`（監聽 `enemyKilled`） | `objective` |
| 接受任務 | `systems/QuestSystem.js` › `accept()` | — |
| 回報與獎勵 | `systems/QuestSystem.js` › `turnIn()`、`describeReward()` | `QUESTS[].reward` |
| NPC 頭上 ! ? | `systems/QuestSystem.js` › `npcMark()` → `entities/Npc.js` › `updateUI()` | — |
| NPC 模型與轉頭 | `entities/Npc.js`（模型沿用 `playerModel.js`） | `NPCS[].look` |
| 互動偵測（F） | `systems/InteractionSystem.js` › `update()`、`activate()` | `PLAYER.interactRange` |
| 對話內容與選項 | `systems/DialogSystem.js` › `build()`、`action()` | `NPCS[].greeting`、`QUESTS[].desc / completeText` |
| 對話框介面 | `ui/Menu.jsx` › `Dialog` | — |
| 藥師休息 | `systems/DialogSystem.js` › `action()` 的 `heal` | `NPCS[].service: 'heal'` |
| 旅館住宿（回滿＋存檔） | `systems/DialogSystem.js` › `action()` 的 `inn` | `NPCS[].service: 'inn'`（旅館老闆 博恩） |
| 攻略之碑（黑鐵宮） | `systems/TownSystem.js`（`floors`、`progressText`、`openStele`、`recordClear`）；石碑 `entities/Stele.js`（`refresh` 重畫刻字）；面板 `ui/StelePanel.jsx`；`game.state = 'stele'` | `data/floors.js` › `FLOORS`、`LOCKED_SHOWN`；首次攻略日期 `char.flags.floorClears` |
| 隱藏 NPC（情報商 薇拉） | `systems/TownSystem.js` › `update()`、`npcVisible()`；地圖過濾在 `HudSnapshot.js` | `NPCS[].hidden`；找到的記在 `char.flags.foundNpcs` |
| 城鎮場景 | `world/startTown.js`、`world/townCenter.js`、`world/townParts.js`（配置 `world/startStreets.js` › `TOWN`；房子山牆用 `Kit.prism` 三角柱）、`world/smallTowns.js` | `data/worldMap.js` › `START_TOWN`、`MINE_TOWN`、`TOWER_TOWN` |
| 安全區判定與提示 | `systems/SafeZoneSystem.js` › `zoneAt()`、`isSafe()`、`update()` | `data/worldMap.js` › `SAFE_ZONES` |
| 敵人進不了城鎮 | `systems/SafeZoneSystem.js` › `pushOut()`（由 CollisionSystem 呼叫） | — |
| 城鎮內不受傷 | `systems/CombatSystem.js` › `enemyAttackPlayer()` 開頭 | — |
| HUD 任務追蹤 | `systems/QuestSystem.js` › `tracked()` → `ui/Hud.jsx` › `QuestTracker` | — |
| 任務清單 | `systems/QuestSystem.js` › `all()` → `ui/Menu.jsx` › `QuestTab` | — |

### 4.6 世界、鏡頭、演出

| 系統 | 位置 |
|---|---|
| 組裝整個樓層、光源 | `world/world.js` › `buildWorld()` |
| 樹、岩石、草叢、花（分區塊，玩家附近才生成） | `world/scatter.js` › `Scatter`（`DENSITY` 依區域）；每幀 `Game.frame()` 呼叫 `scatter.update()` |
| 山脈、礦坑隧道、苔岩廣場、隧道柵欄 | `world/mountains.js` › `buildMountains()`（回傳 `tunnelGate.setOpen()`） |
| 高塔內部 | `world/towerLayout.js`（版面）、`world/towerInterior.js`（建模）、`systems/TowerSystem.js`（進出、樓梯） |
| 遠景不被霧吃掉（山、高塔） | `world/materials.js` › `farFog(mat, k)` |
| 天空、霧、第二層底部 | `world/sky.js` › `buildSky()`、`buildCeiling()`；日夜 `systems/DayNightSystem.js`（週期 `DAY_NIGHT.period` 秒，清晨／白天／黃昏／夜晚四組顏色依 `TIMELINE` 內插，同時改天空、霧、太陽光） |
| 長椅、城門警衛 | `systems/TownLifeSystem.js`（`seats`、`guards`、`sit()`）、`world/benches.js`、`entities/Guard.js`（`STYLES`：start 銀甲長槍藍盾、tower 深藍鋼甲白罩袍長戟、mine 皮甲安全帽長柄錘木盾；同鎮依 seed 換頭盔、髮型、髮色） |
| 塔內樓梯 | 往上：每層 `exit`（離入口最遠的死路）有 6 階石階＋石拱門＋兩個火盆（`towerInterior.js` › `stairs`）；除錯版 `TowerSystem.setDebugGlow(true)` 加穿牆金色光柱 |
| 塔的色調 | 外觀（`smallTowns.js` › `buildBigTower`）是單一灰藍黑色、沒有窗也沒有條紋格子；內部（`towerInterior.js` › `M`）是藍黑色調；塔內火把是冷藍火，魔王之門與王座用紅光；塔內變暗程度在 `ZoneSystem`（0.35） |
| 魔王之門 | 三樓的出口：`towerLayout.js` 在死路底端多挖一間前廳（`floors[2].gate`），`towerInterior.js` › `bossGate` 建門（黑鐵門柱、紅符文、有角紋章），靠近按 E 跳確認對話框「確定要進入 Boss 房間嗎？」才進王座之間；王座之間南牆也有同一座門的內側（`throneBack`），按 E 確認後退回三樓門前（`gate.back`）。有 `confirm` 的傳送點都由 `TowerSystem.use` 先開對話框 |
| 王座之間 | 長方形大廳（`TOWER_INSIDE.throneW / throneL / throneH` 半寬、半長、高；`inThrone(x, z)` 判斷在不在裡面），兩排高柱、彩繪玻璃天花板（`GLASS` 顏色、`pick` 花紋）、大理石地板（`marbleTexture`）＋中間紅毯、北牆玫瑰窗、王座（`towerInterior.js` › `buildThroneHall`）。王座後方是往第二層的螺旋階梯（`spiralStairs`，傳送點 `throneUp` → `TowerSystem.climbToSecond`：打倒領主前被封印，之後顯示第二層尚未開放） |
| BOSS 多條血 | `cfg.bars`（鏽牙領主 3 條，每條 `maxHp / bars`）；`Boss.barsLeft()`，打掉一條有橫幅與震動；頭頂血條只畫目前那條、底色是下一條、旁邊 ×N（CSS `.boss-head[data-layer]`）。領主最後一條血才暴怒（`phase2.hpRatio: 1/3`） |
| 地面顏色（區域色、土路、城鎮石板、迷宮、池塘） | `world/terrain.js` › `TERRAIN_GLSL`（`groundCol`、`roadMask`、`arenaMask`、`mountMask`） |
| 草地（固定數量、跟著玩家環繞；塔內隱藏） | `world/terrain.js` › `buildGrass()`；每幀 `Game.frame()` 呼叫 `world.grass.update()` |
| 區域名稱、隧道／塔內變暗 | `systems/ZoneSystem.js` |
| 小地圖、大地圖（M）、選單的地圖頁 | `ui/Minimap.jsx`、`ui/WorldMap.jsx`（`WorldMapCanvas` 共用）、`ui/mapDraw.js`；資料 `world/mapData.js` |
| 地圖迷霧（沒探索過＝黑） | `systems/ExplorationSystem.js`（320×320 格、`revealCircle`、`revealZones`、`buyInfo`）；畫在 `mapDraw.js` › `drawFog` | `data/economy.js` › `EXPLORE_RADIUS` |
| 小地圖圖磚（128 公尺一塊、每公尺 2 像素，第一次用到才畫，最多快取 160 塊） | `ui/mapTiles.js` › `MapTiles.bake()`：底色 `st.groundColor` → 樹 `st.treeAt` → 道路 → 建築（碰撞物的 `map` 種類，顏色表 `STYLE`）→ 迷宮矮牆 |
| 區域小地圖：在城鎮或高塔某層時只畫那一區、北方朝上、區外變暗，並標出製作設施 | `ui/Minimap.jsx`（`hud.map.area`）；範圍 `world/mapData.js` › `areas` |
| 傳送石 | `systems/WaypointSystem.js`、`entities/Waypoint.js` |
| 樹冠 | `world/foliage.js` › `buildCanopies()` |
| 後製（環境光遮蔽、光暈、調色、暗角） | `fx/PostFX.js`（`hideSeeThroughFromAO`：算環境光遮蔽時藏起透明物件與 Sprite，避免煙塵變成黑方塊）；雙面的草、葉、花用 `foliage.js` › `NO_FLIP_NORMAL` 讓背面不變黑；自訂 shader 位置的物件（草、樹冠）用 `terrain.js` › `skipInOverridePasses()` 避開環境光遮蔽的替代材質 |
| 第一／第三人稱鏡頭、滑鼠視角、靈敏度、眼睛高度 | `systems/CameraController.js` › `update()` → `updateFirst()`（`EYE`）／`updateThird()`（`THIRD_DIST`）；切換 `toggleMode()`（設定頁，`game.camera.mode`；V 鍵已改為選單快捷） |
| 切換人稱時的顯示 | `Player.updatePose()`（身體與刀光只在第三人稱顯示）、`Game.frame()`（`post.overlayPass` 只在第一人稱畫手臂）、`Hud.jsx` 準心只在第一人稱 |
| 第一人稱手臂與武器動作 | `entities/ViewModel.js` › `targetPose()`（`REST`、`SWING_POSES`）；武器 `setWeapon()`、護腕 `setArmor()` |
| 準心 | `ui/Hud.jsx`；樣式 `.crosshair` |
| 鏡頭震動 | `systems/CameraController.js` › `shake()` |
| 陰影跟隨玩家 | `systems/CameraController.js` › `update()` 末段 |
| 滑鼠鎖定、暫停 | `Game.js` › `lockPointer()`、`bindDomEvents()` |
| 玩家／NPC 積木模型（第一人稱下玩家身體隱藏） | `entities/playerModel.js` › `buildPlayerModel(opts)`（`opts.style`、`coat`、`pants`、`hair`、`eyes`） |
| 玩家動畫 | `entities/PlayerAnimator.js` › `animatePlayer()`、`POSE`、`SWINGS` |
| 刀光拖尾 | `entities/playerModel.js` › `SwordTrail`；第一人稱由 `ViewModel` 畫在手臂場景 |
| 火花、衝擊波、命中十字閃光、地面煙塵 | `fx/Effects.js` › `sparks()`、`ring()`、`impact()`、`dust()` |
| 傷害數字（爆擊多「爆擊!」字樣） | `fx/Effects.js` › `damageNumber()`；樣式 `.dmg-*`、`.dmg-tag` |
| 閃光、受傷暗角 | `fx/Effects.js` › `flash()`、`hurt()` |
| 中央橫幅 | `fx/Effects.js` › `banner()`；樣式 `.banner-*` |
| 右側提示訊息 | `fx/Effects.js` › `toast()`；樣式 `.toast` |
| 音效 | `fx/audio.js` › `Sfx` |
| 卡通材質 | `world/materials.js` › `toon()` |

### 4.7 介面與流程

| 系統 | 位置 |
|---|---|
| 新遊戲／繼續／重生／回到遊戲 | `Game.js` › `newGame()`、`continueGame()`、`respawn()`、`resume()` |
| 首殺 BOSS、死亡的結束演出 | `Game.js` › `beginEnding()`（首殺由 `bossFirstKill` 事件觸發） |
| 標題畫面 | `ui/Hud.jsx` › `TitleScreen` |
| 血條、耐力、經驗、技能欄（`SkillSlot`、`QuickSlot`）、互動提示 | `ui/Hud.jsx` › `Hud`；版面：左上自己、右上小地圖＋任務、右下技能 |
| 小地圖（鏡頭方向朝上；BOSS 戰時縮小、任務追蹤隱藏） | `ui/Minimap.jsx`；資料 `HudSnapshot` 的 `map` |
| 暫停、死亡、通關畫面 | `ui/Hud.jsx` 底部 |
| 開啟選單（Tab / C / I） | `Game.js` › `update()` → `openMenu()` |
| 關閉選單／對話（Tab / Esc） | `ui/Hud.jsx` › `useEffect` 的 `onKey` |
| 操作說明 | `ui/Hud.jsx` › `CONTROLS` |
| HUD 快照內容 | `systems/HudSnapshot.js` › `buildHudSnapshot()` |
| 存檔／讀檔 | `systems/SaveSystem.js` › `save()`、`load()` |
| 製作介面 | `ui/CraftPanel.jsx`（資料：`systems/CraftingSystem.js` › `snapshot()`） |
| 熟練度分頁 | `ui/Menu.jsx` › `SkillsTab`（資料：`systems/ProficiencySystem.js` › `list()`） |
| 選單的設定、離開遊戲 | `ui/Menu.jsx` › `SettingsPage`（`systems/SettingsSystem.js`）、`ExitPage`（`Game.exitToTitle()`） |
| 採集進度條、上鉤提示 | `ui/Hud.jsx` 的 `work-box`（資料：`systems/GatheringSystem.js` › `snapshot()`） |
| 持續效果標籤、快捷欄 Q | `ui/Hud.jsx` 的 `buff-row`、`hud-skills` |

### 4.8 生活技能、熟練度、消耗品

| 系統 | 邏輯 | 數值／資料 |
|---|---|---|
| 熟練度等級與經驗 | `model/Character.js` › `skills`、`addSkillXp()`、`skillLevel()` | `data/lifeskills.js` › `PROF_LEVEL` |
| 熟練度升級演出 | `systems/ProficiencySystem.js` › `gain()` | — |
| 戰鬥熟練度累積 | `systems/ProficiencySystem.js` 監聽 `enemyHit`（由 `CombatSystem.playerAttack()` 發出） | `COMBAT_XP` |
| 所有熟練度加成 | `systems/ProficiencySystem.js` 的「加成」區塊（`damageMult / whirlwind / gatherTimeMult / bonusYieldChance / fishing / foodDurationMult / alchemyBonusChance`） | 說明文字：`PROFICIENCY[].perLevel` |
| 採集點模型與重生 | `entities/GatherNode.js`、`entities/gatherModels.js` | `GATHER_TYPES[].respawn` |
| 採集點配置 | `systems/GatheringSystem.js` › `constructor()` 依 `placements().gatherNodes` 建立 | `world/placements.js` › `GATHER_RULES` |
| 採集、挖礦（讀條） | `systems/GatheringSystem.js` › `start()`、`updateGather()`、`complete()` | `GATHER_TYPES.herb / ore` |
| 釣魚（等待上鉤、按 E 收竿） | `systems/GatheringSystem.js` › `updateFishing()`、`fail()`、`complete()` | `GATHER_TYPES.pond` |
| 釣線與浮標 | `systems/GatheringSystem.js` › `buildFishingLine()`、`updateFishingLine()`；釣竿在 `entities/ViewModel.js`，竿尖位置 `Player.rodTipWorld()` | — |
| 採集中斷 | `entities/Player.js` 的 `work` 狀態（移動／攻擊／衝刺／被打）→ `GatheringSystem.update()` 偵測後取消 | — |
| 採集動畫 | `entities/PlayerAnimator.js` › `case 'work'`（依 `p.workKind`） | — |
| 製作設施模型與配置 | `entities/CraftStation.js`、`entities/stationModels.js` | `world/placements.js` › `stations`、`data/recipes.js` › `STATIONS` |
| 鍛造、烹飪、製藥 | `systems/CraftingSystem.js` › `open()`、`craft()` | `data/recipes.js` › `RECIPES` |
| 鍛造品稀有度與品質 | `data/items.js` › `craftItem()`、`craftRarityWeights()` | `CRAFT_BASES`、`RARITY.legendary` |
| 裝備分解 | `systems/CraftingSystem.js` › `salvage()`；按鈕在 `ui/Menu.jsx` › `ItemDetail` | `data/recipes.js` › `SALVAGE` |
| 使用料理／藥劑 | `systems/ConsumableSystem.js` › `use()` | `data/consumables.js` |
| 快捷欄（Q；預設回復藥水，可換成料理／藥劑） | `entities/Player.js`（`KeyQ`）→ 回復藥水或 `ConsumableSystem.useQuick()`；設定在 `setQuick(id 或 null)` | `CONSUMABLE_USE_COOLDOWN` |
| 持續效果 | `systems/BuffSystem.js` › `add()`、`update()`、`applyMods()` → `model/Character.js` › `recalc()` 的 `mods` | `CONSUMABLES[].buff` |

---

## 5. 主迴圈、事件與狀態機

### 5.1 每一幀的流程

```
Game.loop()                          requestAnimationFrame
└─ Game.frame(realDt)
   ├─ Game.update(realDt)            只在 playing / ending 執行
   │  ├─ 時間倍率：hitstop → 0、slowmo → 0.25
   │  ├─ player.update(dt)
   │  ├─ gathering.update(dt)          採集點重生、讀條／釣魚判定、釣線
   │  ├─ crafting.update(dt)           設施動畫
   │  ├─ buffs.update(dt)              持續效果計時、回血
   │  ├─ consumables.update(dt)        快捷欄冷卻
   │  ├─ 每個敵人 .update(dt)
   │  ├─ collision.update()
   │  ├─ loot.update()
   │  ├─ effects.update()
   │  ├─ updateBossRespawn()
   │  └─ (playing) safeZone.update → interaction.update（E 鍵）→ 選單鍵 → 死亡檢查
   ├─ camera.update(realDt)
   ├─ NPC 動作、敵人／NPC 頭上的介面（questSystem.npcMark）
   ├─ updateFire()
   ├─ world.grass.update()          草地跟著玩家、隨風擺動
   ├─ post.render()                 場景 → 環境光遮蔽 → 第一人稱手臂 → 光暈 → 調色
   └─ 每 1/15 秒 emitHud() → buildHudSnapshot() → React
```

- `dt`：遊戲時間，受打擊停頓與慢動作影響。`realDt`：真實時間，用於鏡頭與介面。
- `game.time`：累計遊戲時間，用來計算完美格檔的時間窗。

### 5.2 事件

由 `core/EventBus.js` 傳遞，`game.events.on(名稱, fn)` 訂閱、`game.events.emit(名稱, 資料)` 發出。

| 事件 | 發出者 | 接收者 | 用途 |
|---|---|---|---|
| `enemyKilled` (enemy) | `Enemy.takeDamage()`、`Boss.takeDamage()` | `ProgressionSystem`（經驗、掉落）→ `QuestSystem`（任務進度） | 擊殺 |
| `levelUp` ({level, gained}) | `ProgressionSystem.gainExp()` | （目前無，預留） | 升級 |
| `bossFirstKill` (boss) | `ProgressionSystem.onEnemyKilled()` | `Game`（打開礦坑隧道柵欄） | 首殺苔岩守衛 |
| `lordFirstKill` (boss) | `ProgressionSystem.onEnemyKilled()` | `Game`（進入通關演出） | 首殺鏽牙領主 |
| `zoneChanged` (zoneId) | `ZoneSystem.update()` | （目前無，預留） | 進入新區域 |
| `progress` () | 成長、任務、熟練度、採集、製作、消耗品系統 | `SaveSystem`（自動存檔） | 需要存檔 |
| `enemyHit` ({enemy, source}) | `CombatSystem.playerAttack()` | `ProficiencySystem`（戰鬥熟練度） | 玩家攻擊命中；source = `sword` / `whirlwind` |
| `skillLevelUp` ({id, level}) | `ProficiencySystem.gain()` | （目前無，預留） | 熟練度升級 |
| `materialsChanged` () | `GatheringSystem`、`CraftingSystem` | `QuestSystem`（收集任務進度） | 材料數量改變 |

> **順序很重要**：`ProgressionSystem` 必須在 `QuestSystem` 之前建立，材料先入袋，收集任務才算得到。建立順序在 `Game.js` › `constructor()` 的「系統」區塊。

### 5.3 Game 狀態（`game.state`）

| 狀態 | 說明 | 進入方式 |
|---|---|---|
| `title` | 標題畫面 | 開啟網頁 |
| `boot` | 登入演出「登塔同步」（`ui/BootSequence.jsx`），每次進遊戲都播；新遊戲（或舊存檔沒有名字）會停在「識別名稱」等玩家輸入，任意鍵跳過 | `newGame()` / `continueGame()` › `startBoot(isNew)`；結束時演出呼叫 `finishBoot(name)` → 存檔 → `enterPlay()` |
| `playing` | 遊戲中 | `enterPlay()`（`finishBoot()`、`resume()`、`respawn()`） |
| `paused` | 暫停 | 遊戲中滑鼠鎖定被解除（Esc） |
| `menu` | Tab 選單（遊戲暫停）：先只顯示角色＋分頁列表，點分頁才展開內容（`game.menuTab`，關掉重開會清空）；M／B／V 直接開地圖／背包／裝備武器分頁（`config.js` › `MENU_KEYS`），同一個鍵再按一次關閉 | `openMenu(tab)` |
| `dialog` | NPC 對話（遊戲暫停） | `dialogs.open()` |
| `craft` | 製作介面（遊戲暫停） | `crafting.open()` |
| `stele` | 攻略之碑面板（遊戲暫停） | 黑鐵宮石碑前按 E › `town.openStele()` |
| `ending` | 死亡或首殺鏽牙領主後的緩衝演出 | `beginEnding()` |
| `dead` | 死亡畫面 | `ending` 結束 |
| `victory` | 第一層攻略完成畫面（首次擊敗鏽牙領主） | `ending` 結束 |

### 5.4 玩家狀態（`Player.state`）

`idle` / `move` / `attack` / `skill` / `dash` / `block` / `potion` / `work` / `sit` / `hurt` / `guardbreak` / `dead`

- `sit`：坐在長椅上（`Player.sitAt(seat)`，由 `TownLifeSystem` 的 E 互動進入）。移動、空白鍵、E、攻擊都會站起來；坐著時 `CollisionSystem` 不推擠玩家。

- `work`：採集、挖礦、釣魚中，`Player.workKind` 記錄是哪一種。移動會回到 `idle`，攻擊或衝刺會直接切換狀態，`GatheringSystem` 發現玩家不在 `work` 就取消採集。

- 第一人稱：除了 `attack` / `skill` / `dash` / `dead`，身體每幀都轉向視線（`camera.facing()`）。`dash` 往輸入方向閃，沒有輸入就往後退閃。攻擊的瞄準輔助只找視線前方 50° 內的敵人。
- 第三人稱：移動時轉向移動方向，衝刺轉向衝刺方向（沒有輸入就往前），格檔轉向附近敵人，瞄準輔助以輸入方向為準、範圍 140°。
- 畫面上的動作：`entities/ViewModel.js` › `targetPose()` 依狀態決定手臂姿勢；`PlayerAnimator` 仍驅動隱藏的身體模型。
- 行為：`entities/Player.js` › `update()` 的 `switch`。
- 動畫：`entities/PlayerAnimator.js` › `animatePlayer()` 的 `switch`。
- 連擊銜接：在 `cancelAt` 之後，若已預先按下攻擊就接下一段；也可以用閃避或技能取消。

### 5.5 一般敵人狀態（`Enemy.state`）

```
idle（在出生點半徑 cfg.wander 內遊蕩：走到隨機點、停 2–6 秒再換下一點）
  ──玩家進入仇恨範圍且不在安全區──▶ chase ──進入攻擊距離──▶ windup（蓄力刨地）
  ▲                                     │                         │
  │                                     │                         ▼
return ◀──玩家進安全區／太遠／超出範圍──┘                    lunge（衝撞）──▶ recover ──▶ chase
                                                                   │
被打：flinch   被完美格檔：stagger   死亡：dead ──重生時間到且玩家離出生點夠遠──▶ idle
```

- 遊蕩、回家距離只算水平距離（`Enemy.homeDist()`），丘陵上不會因為高低差一直來回打轉。
- 重生 `Enemy.pickRespawn()`：玩家離原出生點超過 `RESPAWN_FAR`（70m）才在原點重生；否則在原點周圍 20–50m 找同一區、不在安全區、沒被擋住的點，找不到就繼續等。礦坑與塔內只等玩家走遠。

攻擊預告規則：**所有怪物（含 BOSS）一律用眼睛閃紅光**提示格檔時機，身體不變色。命中前 `attack.flashLead` 秒眼睛轉紅並發光，蓄力前段只有微弱紅光。受擊時的全身白閃不是攻擊預告。

### 5.6 BOSS 狀態（`Boss.state`）

鏽牙領主多了迴旋斬（近身）與躍斬（遠距離、approach 太久），暴怒後橫斬有一半機率直接接迴旋斬。

```
dormant ──玩家靠近或攻擊它──▶ idle ──▶ chooseAction()
                               │        ├─ 距離 > 8：衝撞，或 approach（走近）
                               │        ├─ 距離 ≤ 4.6：揮擊 60% / 重擊 40%
                               │        └─ 中距離：重擊 35%，或 approach
                               │
                               ├─ attack（swipe / slam / charge）──▶ endAttack() ──▶ idle
                               ├─ stagger（被完美格檔）
                               ├─ return（玩家逃進安全區或拉太遠）──回到原位──▶ reset() 回滿血
                               └─ dead ──重生時間到且玩家不在附近──▶ reset()
```

招式時間軸：

```
0 ─── 蓄力 windup ───┬── 命中 ──── 收招 recover ──▶ idle
                     │
         命中前 flashLead 秒：眼睛閃紅光並發出提示音（格檔時機）
```

---

## 6. 各系統詳細規格

### 6.1 戰鬥公式

**玩家造成的傷害**（`CombatSystem.damageEnemy`）

```
傷害 = 攻擊力 × 招式倍率(motion) × 隨機 0.9~1.1
     × 1.5（敵人僵直中，PLAYER.staggerBonus）
     × (1 + 暴擊傷害)（暴擊時，機率 = 暴擊率）
```

| 招式 | motion | 範圍 | 角度 |
|---|---|---|---|
| 連擊第 1 段 | 1.4 | 2.7m | 150° |
| 連擊第 2 段 | 1.6 | 2.7m | 150° |
| 連擊第 3 段（下劈） | 3.0 | 3.0m | 100° |
| 旋風斬（命中 2 次） | 2.2 | 半徑 3.5m | 360° |

**玩家受到的傷害**（`CombatSystem.reduceDamage`）

```
實際傷害 = 原始傷害 × 60 / (60 + 防禦力)
```

**格檔判定順序**（`CombatSystem.enemyAttackPlayer`）

1. 玩家在安全區內 → `none`
2. 衝刺無敵中 → `dodged`
3. 正在格檔且面向攻擊來源（前方 140° 內）：
   - 按下格檔後 **0.2 秒內**被打中 → **完美格檔** `parried`：不受傷、敵人僵直、耐力 +15、慢動作
   - 可普通格檔的招式且耐力足夠 → 普通格檔 `blocked`：承受 15% 傷害、耐力 -20
   - 其他 → 破防 `guardbreak`：承受 50%（重擊 80%）傷害、耐力歸零、硬直 0.9 秒
4. 其餘 → 受傷 `hit`

> BOSS 重擊 `guardable: false`：普通格檔必定破防，只能閃避或完美格檔。

### 6.2 能力值

| 能力 | 基礎 | 每升一級 | 屬性點（每點） |
|---|---|---|---|
| 生命上限 hp | 120 | +8 | 體力 +12 |
| 攻擊力 atk | 10 | +1 | 力量 +2 |
| 防禦力 def | 0 | — | 堅韌 +2 |
| 暴擊率 crit | 8% | — | 技巧 +1.5% |
| 暴擊傷害 critDmg | +60%（總計 160%） | — | 技巧 +4% |
| 攻擊速度 aspd | +0% | — | 敏捷 +3% |
| 耐力上限 stamina | 100 | — | 敏捷 +4 |

- 升級所需經驗：`round(40 × 等級^1.5)`，上限 20 級，每級 3 點屬性點。
- 攻擊速度：攻擊狀態中 `stateTime` 額外加快 `dt × aspd`，整段連擊等比例變快。

### 6.3 裝備

- 裝備欄（11 格）：`weapon`；防具 `head` / `armor`（身體）/ `legs` / `feet` / `hands`；飾品 `acc0`～`acc4`
- 飾品種類（`kind`）與上限：耳環 `earring` 2、戒指 `ring` 2、手環 `bracelet` 2、項鍊 `necklace` 1，總數最多 5。
  - 沒指定格子時：該種已達上限就換掉同種的第一個；否則放第一個空格；全滿就提示先卸下。
  - 在角色示意圖點飾品格、再點背包裡的飾品，就會放進那一格。
- 物品格式：`{ uid, key, name, slot, kind?, rarity, stats: { atk: 6, crit: 0.03, ... }, fixed, desc? }`（`slot` 是部位；飾品的 `slot` 都是 `accessory`，種類看 `kind`）
- 頭、褲子、鞋子、手套目前沒有 3D 外觀（背包用文字圖示），之後補。

| 稀有度 | 顏色 | 底材倍率 | 額外詞條數 | 掉落權重 |
|---|---|---|---|---|
| 普通 common | 白 | 1.0 | 0 | 52 |
| 優秀 uncommon | 綠 | 1.12 | 1 | 30 |
| 精良 rare | 藍 | 1.25 | 2 | 12 |
| 極品 superior | 黃 | 1.4 | 3 | 4.5 |
| 史詩 epic | 紫 | 1.55 | 3 | 1.5 |
| 傳說 legendary | 紅 | 1.75 | 4 | 0（只能鍛造） |
| 神話 mythic | 彩虹循環變色 | 2.0 | 5 | 0（不掉落、不能鍛造） |

- 武器外觀：武器物品誕生時就抽好 `look`（劍身 × 護手 × 握柄 × 柄頭 × 金屬）並跟著存檔；舊存檔沒有 `look` 的武器用 uid 當種子補上，外觀固定不變。**手上的武器不做任何特效**（不發光、不冒粒子），稀有度只影響造型華麗程度與寶石顏色。
- **神話**：全遊戲只有 14 把固定的神話武器（之後在 `UNIQUE_ITEMS` 逐一設計），不會隨機掉落、鍛造不出來，也不能分解或丟棄（`CraftingSystem.salvage()`、`ProgressionSystem.discard()` 會擋）。玩家鍛造的上限是傳說。
- 神話（`rainbow: true`）的介面文字與邊框用 `index.css` › `.rainbow-text / .rainbow-border` 循環變色；`data/items.js` › `rarityClass()` 給 class。地上掉落光柱也會變色（`LootManager.update()`）。

- 底材依怪物等級篩選（底材等級 ≤ 怪物等級 + 1）。
- 詞條規則（企畫書 9.2）：野外怪物＝隨機詞條（`rollItem`）；任務、BOSS＝固定詞條（`makeUnique`）；玩家鍛造＝隨機詞條（`craftItem`，標記 `crafted: true`）。BOSS 首殺掉落「苔岩之刃」，之後掉落精良以上的隨機裝備。

### 6.4 敵人一覽

| 種類 | 等級 | HP | 經驗 | 攻擊 | 掉落 |
|---|---|---|---|---|---|
| 森林野豬 `boar` | 1 | 60 | 12 | 衝撞 10 | 裝備 15%、獸脂 70% |
| 岩甲野豬 `rockboar` | 3 | 160 | 30 | 衝撞 18 | 裝備 35%、獸脂 40%、岩甲碎片 60% |
| 野狼 `wolf` | 3 | 70 | 18 | 撲咬 12 | 狼牙、狼皮 |
| 苔岩守衛 `boss` | 5 | 1500 | 300 | 揮擊 26／重擊 48（半徑 2.6）／衝撞 34 | 首殺苔岩之刃，之後精良以上隨機 |
| 狗頭人礦工 `kobold_miner` | 6 | 180 | 38 | 鎬擊 22 | 銅、鐵、徽章 |
| 灰鬃狼 `greywolf` | 7 | 210 | 46 | 撲咬 26 | 狼牙、狼皮 |
| 狗頭人斥候 `kobold_scout` | 9 | 260 | 62 | 短刀 30 | 徽章 |
| 狗頭人戰士 `kobold_warrior` | 11 | 480 | 95 | 戰斧 46（舉盾） | 徽章、鐵、魔晶石 |
| 鏽牙領主 `lord` | 13 | 5200 | 1200 | 橫斬 58／重劈 92／突進 70／迴旋斬 76（半徑 5.2）／躍斬 105 | 首殺傳說武器「鏽牙」 |

### 6.5 任務

| id | 類型 | 委託人 | 目標 | 前置 | 獎勵 |
|---|---|---|---|---|---|
| `main1` | 主線 | 嚮導 艾琳 | 討伐野豬（兩種皆算，`boar_any`）×6 | — | 經驗 80、嚮導的旅行外套 |
| `main2` | 主線 | 嚮導 艾琳 | 擊敗苔岩守衛 | `main1` | 經驗 300 |
| `side1` | 支線 | 藥師 托瑪 | 交出野豬獸脂 ×5（會扣除） | — | 經驗 50、藥水上限 +1 |
| `side2` | 支線 | 嚮導 艾琳 | 討伐岩甲野豬 ×3 | — | 經驗 90、疾風護符 |
| `side3` | 支線 | 藥師 托瑪 | 交出藥草 ×4（會扣除） | — | 經驗 40、強效回復藥 ×2 |

- 狀態流程：`locked → available → active → ready → completed`
- 擊殺任務只計算接受之後的擊殺；收集任務以背包內材料數量計算。

### 6.6 世界座標

- 完整設計見 `docs/第一層設計.md`；數值在 `data/worldMap.js`。
- 圓形地圖半徑 2000（`MAP_RADIUS`），+x 東、-z 北。斜軸 u 從西南指向東北：`toWorld(u, v)`、`toAxis(x, z)`。
- 起始之鎮 `(-1061, 1061)` 半徑 250；苔岩廣場 u = 118；山脈 u 150–400，隧道是唯一通道；礦工小鎮 u = 470；高塔 u = 1600 `(1131, -1131)`。
- 高塔內部在圈外 `TOWER_INSIDE`（x 0 起、z 6000），三層迷宮（每層 16×16 格、每格 7 m）沿 x 相隔 200，第四格是王座之間。玩家在塔內時 `player.area` = `tower1..3 / towerTop`。
- 面向角度 `facing`：0 = 面向 +Z（南），π = 面向 -Z（北）。

### 6.7 熟練度

- 8 種熟練度，最高 Lv 10。升到下一級所需經驗：`round(20 × 等級^1.5)`（Lv1→2：20、Lv5→6：224、Lv9→10：540）。

| 熟練度 | 提升方式（每次） | 每級效果 |
|---|---|---|
| 單手劍 | 普通攻擊命中 +2 | 普通攻擊傷害 +3% |
| 旋風斬 | 旋風斬命中 +4 | 傷害 +5%、冷卻 -0.3 秒（最短 2.5 秒）；Lv 5 起多斬一刀（第 0.6 秒） |
| 採集 | 採完一次 +12 | 速度 +6%、多拿一份藥草的機率 +6%；Lv 3 起可採到月光草 |
| 挖礦 | 挖完一次 +14 | 速度 +6%、多拿一份銅礦的機率 +6%；Lv 2 起有鐵礦、Lv 4 起有魔晶石 |
| 釣魚 | 釣到 +15、失敗 +3 | 等待時間 -4%、收竿時限 +0.06 秒；Lv 3 起可釣到銀鱗魚 |
| 鍛造 | 依配方 +22～70 | 解鎖配方；稀有度權重提高、數值品質 +2% |
| 烹飪 | 依配方 +14～26 | 解鎖配方；料理效果時間 +6% |
| 製藥 | 依配方 +14～28 | 解鎖配方；多做一份的機率 +6% |

### 6.8 採集

| 採集點 | 熟練度 | 時間 | 收穫 | 重生 |
|---|---|---|---|---|
| 藥草叢 | 採集 | 1.6 秒 | 藥草 1～2、野莓 1～2（60%）、月光草 1（30%，Lv 3） | 45 秒 |
| 礦脈 | 挖礦 | 2.2 秒 | 銅礦石 1～2、鐵礦石 1（55%，Lv 2）、魔晶石 1（22%，Lv 4） | 60 秒 |
| 池塘 | 釣魚 | 等 2～5 秒上鉤，0.9 秒內收竿 | 銀鱗魚（30%，Lv 3）或河魚 | 不會釣完 |

- 採集中移動、攻擊、衝刺或被打都會中斷，不會得到東西。
- 釣魚在「！」出現前按 E 會把魚嚇跑。

### 6.9 製作

**鍛造（鍛造台）**：產出隨機詞條裝備，`品質 = 0.95 + 鍛造等級 × 0.02`，稀有度權重如下：

| 稀有度 | 權重 |
|---|---|
| 普通 | max(5, 50 − 5×Lv) |
| 優秀 | 32 |
| 精良 | 10 + 3×Lv |
| 極品 | 3 + 2×Lv |
| 史詩 | 1 + 1.2×Lv |
| 傳說 | Lv 6 起 (Lv − 5) × 1.5（鍛造上限） |

| 配方 | 需要 | 材料 | 成品基礎能力 |
|---|---|---|---|
| 銅刃單手劍 | Lv 1 | 銅礦石 ×3 | 攻擊 8 |
| 銅片護甲 | Lv 1 | 銅礦石 ×3、野豬獸脂 ×2 | 防禦 7、生命 15 |
| 精鐵單手劍 | Lv 2 | 鐵礦石 ×3、銅礦石 ×2 | 攻擊 14 |
| 精鐵胸甲 | Lv 3 | 鐵礦石 ×4、岩甲碎片 ×2 | 防禦 13、生命 30 |
| 魔晶護符 | Lv 4 | 魔晶石 ×2、鐵礦石 ×2 | 暴擊率 5%、暴擊傷害 20% |
| 魔晶之刃 | Lv 5 | 魔晶石 ×3、鐵礦石 ×4、岩甲碎片 ×3 | 攻擊 22、暴擊率 3% |

**烹飪（營火鍋）與製藥（調藥桌）**

| 成品 | 設施 | 需要 | 材料 | 效果 |
|---|---|---|---|---|
| 烤河魚 | 營火鍋 | Lv 1 | 河魚 ×1 | 回復 40，60 秒內每秒回復 2 |
| 野莓派 | 營火鍋 | Lv 2 | 野莓 ×3、藥草 ×1 | 90 秒內耐力回復 +40% |
| 銀鱗魚湯 | 營火鍋 | Lv 3 | 銀鱗魚 ×1、藥草 ×2 | 回復 30，120 秒內攻擊力 +15% |
| 強效回復藥 | 調藥桌 | Lv 1 | 藥草 ×2、野豬獸脂 ×1 | 立即回復 50% 生命 |
| 鐵壁藥劑 | 調藥桌 | Lv 2 | 藥草 ×2、岩甲碎片 ×1 | 120 秒內防禦 +12 |
| 月光藥劑 | 調藥桌 | Lv 3 | 月光草 ×1、野豬獸脂 ×2 | 120 秒內暴擊率 +10%、暴擊傷害 +20% |

- 料理共用一個效果欄（`buff.id = 'food'`），藥劑共用另一個（`'tonic'`），同類再吃會取代舊的。
- 持續效果在死亡重生時清除，也不存檔。

**裝備分解**（背包 → 選裝備 → 分解）

| 稀有度 | 回收 |
|---|---|
| 普通 | 銅礦石 ×1 |
| 優秀 | 銅礦石 ×2 |
| 精良 | 銅礦石 ×2、鐵礦石 ×1 |
| 極品 | 鐵礦石 ×2、魔晶石 ×1 |
| 史詩 | 鐵礦石 ×3、魔晶石 ×1 |
| 傳說 | 鐵礦石 ×3、魔晶石 ×2 |
| 神話 | 不能分解 |

---

## 7. 數值調整速查

| 想調整的東西 | 檔案 | 參數 |
|---|---|---|
| 完美格檔判定時間 | `data/config.js` | `PLAYER.block.perfectWindow` |
| 衝刺距離／無敵時間 | `data/config.js` | `PLAYER.dodge.speed / iframeEnd` |
| 連擊速度、傷害倍率 | `data/config.js` | `PLAYER.combo[]` |
| 技能冷卻 | `data/config.js` | `PLAYER.skill.cooldown` |
| 藥水回復量 | `data/config.js` | `PLAYER.potion.heal` |
| 防禦力效果 | `data/config.js` | `PLAYER.defenseK`（越小防禦越強） |
| 敵人血量、傷害、速度、掉寶率 | `data/config.js` | `ENEMY_TYPES.*` |
| BOSS 血量、招式、蓄力時間 | `data/config.js` | `BOSS.maxHp`、`BOSS.attacks.*` |
| BOSS 眼睛提示提早多久 | `data/config.js` | `BOSS.flashLead` |
| BOSS 重擊範圍 | `data/config.js` | `BOSS.attacks.slam.radius / offset` |
| BOSS 暴怒 | `data/config.js` | `BOSS.phase2` |
| 安全區大小 | `data/worldMap.js` | `SAFE_ZONES` |
| 怪物放棄追擊距離 | `data/config.js` | `WORLD.enemyLeash / bossLeash` |
| 怪物配置 | `game/world/placements.js` | `ENEMY_RULES` |
| 升級經驗、每級點數 | `data/progression.js` | `LEVEL` |
| 屬性點效果、初始能力 | `data/progression.js` | `ATTRIBUTES`、`BASE_STATS` |
| 背包格數 | `data/progression.js` | `BAG_SIZE` |
| 稀有度機率、詞條範圍 | `data/items.js` | `RARITY.*.weight`、`AFFIXES` |
| 任務目標與獎勵 | `data/quests.js` | `QUESTS` |
| 滑鼠靈敏度 | `game/systems/CameraController.js` | `sensitivityX / sensitivityY` |
| 眼睛高度、第三人稱鏡頭距離 | `game/systems/CameraController.js` | `EYE`、`THIRD_DIST` |
| 第一人稱揮劍姿勢 | `game/entities/ViewModel.js` | `REST`、`SWING_POSES` |
| 草地密度與範圍 | `game/world/terrain.js` › `buildGrass()` | `count`、`radius` |
| 揮劍軌跡、待機與格檔姿勢 | `game/entities/PlayerAnimator.js` | `SWINGS`、`POSE` |
| 輸入緩衝時間 | `game/core/Input.js` | `BUFFER_MS` |
| 熟練度升級速度 | `data/lifeskills.js` | `PROF_LEVEL.xpToNext`、`COMBAT_XP`、`GATHER_TYPES[].xp`、`RECIPES[].xp` |
| 熟練度效果 | `game/systems/ProficiencySystem.js` | 「加成」區塊的各函式 |
| 採集時間、收穫、重生 | `data/lifeskills.js` | `GATHER_TYPES` |
| 釣魚等待與收竿時限 | `data/lifeskills.js` | `GATHER_TYPES.pond.wait / window` |
| 採集點與設施位置 | `game/world/placements.js` | `GATHER_RULES`、`stations` |
| 配方材料與解鎖等級 | `data/recipes.js` | `RECIPES` |
| 鍛造稀有度機率 | `data/items.js` | `craftRarityWeights()` |
| 鍛造裝備基礎能力 | `data/items.js` | `CRAFT_BASES` |
| 分解回收量 | `data/recipes.js` | `SALVAGE` |
| 料理、藥劑效果 | `data/consumables.js` | `CONSUMABLES` |

---

## 8. 常見修改教學

### 8.1 新增一種敵人

1. `data/config.js` › `ENEMY_TYPES`：複製 `boar`，改 `id`、`name`、數值、`color`、`scale`。
2. `game/world/placements.js` › `ENEMY_RULES` 的某個區域加入新 id（或直接 `enemyGroups.push`）。
3. 外觀不同時：新增 `entities/xxxModel.js`（回傳 `root、body、head、legs、eyeMat、glowMat、glows、mats`，最後呼叫 `addOutline`），在 `Enemy.js` 的 `MODELS` 註冊，`ENEMY_TYPES[].model` 指向它。眼睛一定要能閃紅光。
4. 任務要計算它：調整 `model/QuestLog.js` › `matches()`，或在任務中直接用新 id 當 `target`。

> 行為完全不同的敵人（例如遠程），請在 `entities/` 新增類別，並實作以下介面：
> `pos`、`radius`、`hitHeight`、`cfg`、`typeId`、`isBoss`、`alive`、`isStaggered()`、`update(dt, game)`、`updateUI(game)`、`takeDamage(dmg, dir, knockback, game)`（死亡時 `game.events.emit('enemyKilled', this)`）、`stagger()`、`reset()`、`dispose(scene)`。
> 接著在 `Game.js` 的 constructor 把它加進 `this.enemies`。

### 8.2 新增 BOSS 招式

1. `data/config.js` › `BOSS.attacks` 加入數值。
2. `entities/Boss.js` › `updateAttack()` 加一個 `else if (a.type === '新招')` 分支，處理蓄力、命中、收招。
3. 命中時呼叫 `game.combat.enemyAttackPlayer(this, { damage, guardable, knock })`。
4. 在 `chooseAction()` 加出招條件。

### 8.3 新增裝備

- 隨機底材：`data/items.js` › `BASES`。
- 固定詞條：`data/items.js` › `UNIQUE_ITEMS`，用 `makeUnique('id')` 產生，或寫進任務 `reward.item`。
- 新能力類型：在 `items.js` › `STATS`、`STAT_ORDER`，以及 `progression.js` › `BASE_STATS` 都要加上，再到使用的系統讀取 `game.char.stats.新能力`。

### 8.4 新增任務

1. `data/quests.js` › `QUESTS` 加一筆，`giver` 填 NPC id。
2. 在該 NPC 的 `NPCS[].quests` 加入任務 id。
3. 目標：`{ kind: 'kill', target, count }` 或 `{ kind: 'collect', target: 材料id, count }`（加 `consume: true` 會扣材料）。
4. 新的獎勵類型：改 `systems/QuestSystem.js` › `turnIn()` 與 `describeReward()`。

### 8.5 新增 NPC 或 NPC 功能

1. `data/quests.js` › `NPCS` 加一筆（`pos`、`look`、`greeting`、`quests`）。
2. 特殊功能（例如商店）：在 `systems/DialogSystem.js` › `build()` 依 `npc.data.service` 加選項，在 `action()` 加處理。功能本身複雜的話，另外寫一個 system（例如 `ShopSystem.js`），對話只負責呼叫它。

### 8.6 新增一個系統（建議做法）

1. 在 `game/systems/` 建立 `XxxSystem.js`，constructor 收 `game`，需要的話在裡面 `game.events.on(...)` 訂閱事件。
2. 每幀要更新的話，提供 `update()`，再到 `Game.js` › `update()` 呼叫。
3. 在 `Game.js` › `constructor()` 的「系統」區塊建立：`this.xxx = new XxxSystem(this)`。
4. 介面需要資料：在 `systems/HudSnapshot.js` 加欄位；介面要操作：讓 UI 呼叫 `game.xxx.方法()`。
5. 需要存檔：把資料放在 `model/` 的類別中，並在 `systems/SaveSystem.js` 的 `save()` / `load()` 加上。

### 8.7 新增按鍵操作

1. `entities/Player.js` › `update()`：`input.consume('KeyX')`（單次按下、有緩衝）或 `input.down('KeyX')`（按住）。
2. 說明加到 `ui/Hud.jsx` › `CONTROLS`。
3. 目前已使用：WASD、Shift、Space、R T F G（主動技能）、Q（快捷欄）、E（互動）、Tab、C、I、Esc、滑鼠左右鍵。

### 8.8 新增採集點或採集種類

- 只是多放一個點：`game/world/placements.js` › `GATHER_RULES` 調數量，或在 `placements()` 裡 `gatherNodes.push(['herb', [x, 0, z]])`。
- 新的採集種類（例如「伐木」）：
  1. `data/lifeskills.js` › `GATHER_TYPES` 加一筆（`skill` 可以沿用現有熟練度，或新增一種，見 8.9）。
  2. `entities/gatherModels.js` › `buildGatherModel()` 加模型。
  3. 新材料加到 `data/items.js` › `MATERIALS`。
  4. 想要不同動畫：`entities/PlayerAnimator.js` › `case 'work'` 依 `p.workKind` 加分支。

### 8.9 新增熟練度

1. `data/lifeskills.js` › `PROFICIENCY`、`PROFICIENCY_ORDER` 加一筆（`group` 決定在熟練度分頁的哪一區）。
2. 舊存檔會自動補上新熟練度（`Character.load()` 以預設值為底）。
3. 效果寫在 `systems/ProficiencySystem.js` 的「加成」區塊，讓使用它的系統呼叫。

### 8.10 新增配方、製作設施或消耗品

- 配方：`data/recipes.js` › `RECIPES` 加一筆；鍛造成品要先在 `data/items.js` › `CRAFT_BASES` 加底材，料理／藥劑要先在 `data/consumables.js` 加消耗品。
- 新設施：`data/recipes.js` › `STATIONS` 加一筆、`entities/stationModels.js` 加模型、`game/world/placements.js` › `stations` 放位置。
- 新的消耗品效果類型（例如「移動速度」）：在 `CONSUMABLES[].buff` 加欄位，並在讀取的地方使用（例如 `Player.js` 讀 `game.buffs`）；能力值類的直接放在 `buff.stats` 就會生效。

---

## 9. 存檔格式

- 位置：`localStorage`，key `project-tower-save-v1`（`systems/SaveSystem.js`）。
- 自動存檔：收到 `progress` 事件時，也就是擊殺、撿物品、接受或回報任務、配點、換裝、丟棄、開新遊戲時。

```json
{
  "version": 1,
  "char": {
    "level": 3, "exp": 40, "points": 2,
    "attrs": { "vit": 1, "str": 2, "tgh": 0, "dex": 0, "agi": 0 },
    "name": "玩家名字", "col": 120,
    "equipment": { "weapon": {物品}, "head": null, "armor": {物品}, "legs": null, "feet": null, "hands": null, "acc0": {物品}, "acc1": null, "acc2": null, "acc3": null, "acc4": null },
    "inventory": [ {物品}, ... ],
    "materials": { "tallow": 3, "shard": 1, "herb": 2, "copper": 5 },
    "potionsMax": 4,
    "consumables": { "grilled_fish": 2, "hi_potion": 1 },
    "quickItem": "grilled_fish",
    "skills": { "sword": { "lv": 3, "xp": 12 }, "mining": { "lv": 2, "xp": 30 }, "...": {} },
    "flags": { "bossDefeated": true }
  },
  "quests": { "states": { "main1": { "status": "completed", "progress": 6 } } },
  "stats": { "playTime": 512.3, "kills": 20, "parries": 7 },
  "explore": { "cells": "（base64 位元圖，320×320）", "bought": ["forest"], "towns": ["start"] },
  "savedAt": 1796650000000
}
```

- **存在 `char.flags`**：`waypoints`（已開啟的傳送石）、`lastTown`、`bossDefeated`、`lordDefeated`。
- **不存檔**：玩家位置（每次從最後到過的城鎮 `flags.lastTown` 開始）、當下血量與藥水數、持續效果、採集點狀態（重新載入時全部長回來）、地上掉落物、怪物狀態。
- v0.2 的舊存檔可以直接讀取，缺少的消耗品、熟練度欄位會用預設值補上。
- 舊存檔的單格飾品 `equipment.accessory` 會自動搬到 `acc0`；沒有 `col` 就給 `START_COL`。
- 設定（靈敏度、音量、畫質）另存在 `project-tower-settings`，視角存在 CameraController 自己的 key。
- 修改結構時，請把 key 改為 `-v2`，或在 `Character.load()` / `QuestLog.load()` 做舊資料相容。

---

## 10. 測試與除錯

常見改法、踩過的坑、驗證步驟整理在 [docs/改法速查.md](docs/改法速查.md)，改東西前先查那份。

開發模式另有測試指令 `window.__dev`（`game/devTools.js`）：

```js
__dev.start();                       // 備份玩家存檔 → 開新遊戲 → 跳過登入演出
__dev.town(0, 100);                  // 起始之鎮中心為原點傳送；__dev.go(x, z) 用世界座標
__dev.look(yaw, pitch);              // 第三人稱鏡頭角度
__dev.cam([x, y, z], [tx, ty, tz]);  // 自由鏡頭；__dev.cam() 解除
__dev.top();                         // 起始之鎮俯瞰（自動關霧）
__dev.blocked();                     // NPC 離最近建築多遠（被擋住會標出來）
__dev.end();                         // 還原玩家存檔、恢復鏡頭與霧
```

**除錯版**：開 `http://localhost:5173/debug.html`（或 `npm run debug`）。和正式版同一份程式，`debug.html` 設 `window.__TOWER_DEBUG`，`App.jsx` 看到就呼叫 `installDebugMode`（`game/debug/DebugMode.js`）：
- 存檔用 `project-tower-save-v1-debug`（`SaveSystem.key`），不動正式存檔；跳過標題與登入演出。
- 數字鍵 1~0 傳送（起始之鎮、礦工小鎮、苔岩廣場、礦坑南／北口、塔下小鎮、高塔 1~3 樓、塔頂）；`=` / `-` 移動速度 ×1~×32（改 `PLAYER.walkSpeed/runSpeed`）。
- N 飛行穿牆（包 `player.updateVertical`、`collision.resolve`；空白上升、X 下降）；K 無敵（預設開，包 `takeHit`、`guardBreak`）；O 霧；`` ` `` 說明；Delete 清除錯誤。
- 錯誤、未處理的 Promise、`console.error/warn` 都顯示在畫面上方，同樣訊息合併計數；左下角顯示座標、地面高度、區域、怪物數、FPS。`window.__debug` 可從主控台操作。

開發模式下遊戲實例掛在 `window.__game`，可以在瀏覽器開發者工具的 Console 操作：

```js
const g = window.__game;
g.progression.gainExp(500);                    // 直接升級
g.char.points += 10;                           // 加屬性點
g.char.addMaterial('tallow', 5);                  // 給材料
g.player.pos.set(0, 0, -22);                   // 傳送到 BOSS 前
g.boss.hp = 50;                                // BOSS 剩一點血
g.player.hp = g.char.stats.hp;                 // 回滿血
g.questSystem.accept('main2');                 // 直接接任務
g.saves.clear();                               // 清除存檔（會刪掉玩家自己的存檔；測試請用 __dev.start / end）
g.char.addMaterial('iron', 10);                // 給鍛造材料
g.char.skills.forging.lv = 8;                  // 直接設定熟練度等級
g.char.addConsumable('fish_soup', 3);          // 給料理
g.consumables.use('moon_elixir');              // 使用消耗品
g.player.pos.set(-21, 0, 25.8);                // 傳送到池塘邊
g.crafting.open(g.crafting.stations[0]);       // 直接打開鍛造台
```

產生物品：

```js
const { rollItem, makeUnique, craftItem } = await import('/src/data/items.js');
g.progression.pickUpItem(rollItem(5, 'epic'));
g.progression.pickUpItem(makeUnique('moss_blade'));
g.progression.pickUpItem(craftItem('crystal_edge', 10));
```

逐幀推進（分頁在背景、畫面不更新時很有用）：

```js
for (let i = 0; i < 60; i++) g.frame(1 / 60);   // 推進 1 秒
g.input.pressed.set('KeyE', performance.now()); // 模擬按下 E（測試互動、採集、釣魚）
```

---

## 11. 已知限制與待辦

**目前的限制**

- 滑鼠視角需要 Pointer Lock；不支援的環境無法轉視角。
- 地上掉落物不存檔（`LootManager.serialize()` 已寫好，尚未接上 `SaveSystem`）。
- 商店只有起始之鎮的情報商（地圖情報、收購）；還不能買裝備、材料。
- 新防具部位（頭、褲子、鞋子、手套）與耳環、手環、項鍊還沒有穿在 3D 人物身上（待辦）。
- 採集點不存檔，重新載入時全部長回來。
- 消耗品只能從背包或快捷欄 Q 使用，快捷欄只有一格（預設放回復藥水）。
- 主動技能只有旋風斬；熟練度系統已可直接套用到之後新增的技能。
- 模型都是程式拼的積木風；玩家仍可用 `public/models/player.vrm` 換成 VRM 人物（第三人稱才看得到）。
- 第三人稱鏡頭不會避開障礙物，貼近帳篷、告示牌時會穿進去。
- 武器外觀仍是細緻造型，和積木風人物有落差。
- 舊存檔裡的 `gel`（史萊姆凝膠）載入時會自動換成 `tallow`（`model/Character.js` › `load()`）。
- 正式版 JS 約 800KB，主要是 Three.js 本身。

**依企畫書的下一步（第四階段）**

| 項目 | 狀態 | 預計會動到的地方 |
|---|---|---|
| 生活技能（採集、挖礦、釣魚、鍛造、烹飪、製藥） | ✔ v0.3 完成 | — |
| 裝備製作（傳說只能由玩家製作） | ✔ v0.3 完成 | — |
| 技能熟練度 | ✔ v0.3 完成（單手劍、旋風斬＋6 種生活技能） | — |
| 更多主動技能 | 未做 | 新增 `data/skills.js`，`Player.js` 的 `skill` 分支改為讀取技能列表；熟練度沿用 `ProficiencySystem` |
| NPC 日常作息 | 未做 | 新增 `systems/TimeSystem.js`（日夜時間），`entities/Npc.js` 加入移動路線 |
| 城鎮、商店、金幣 | 部分完成（col、情報商：地圖情報與收購） | 買裝備／材料：擴充 `systems/ShopSystem.js` 與 `data/economy.js` |
| 新裝備部位的 3D 外觀 | 未做 | `entities/armorPieces.js`、`data/gearLooks.js`、`fx/ItemIcons.js` |
| 基礎迷宮 | ✔ v0.5 完成（高塔內三層迷宮＋王座，最終 BOSS 鏽牙領主） | 版面 `world/towerLayout.js`、建模 `world/towerInterior.js`、進出 `systems/TowerSystem.js` |
| 更多任務與探索內容 | 未做 | `data/quests.js`、`WORLD` 配置 |
