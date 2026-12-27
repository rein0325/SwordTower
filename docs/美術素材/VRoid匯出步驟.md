# 用 VRoid Studio 做主角並放進遊戲

遊戲啟動時會找 `public/models/player.vrm`：
- **有這個檔案**：主角換成這個 VRM 人物。揮劍、閃避、格檔、跑步等動作照常運作，武器握在右手，防具會穿上胸甲、肩甲、護腕。
- **沒有或讀不到**：自動改用原本的程式人物，遊戲不會壞掉。

> 目前 `public/models/player.vrm` 是 three-vrm 官方的**測試範例**，只用來確認程式能動，已經列在 `.gitignore`，不會被 commit。換成你自己的模型後，如果要上傳到 GitHub，把 `.gitignore` 最後那一行刪掉。

---

## 1. 安裝 VRoid Studio
- 免費，可以從 VRoid 官方網站或 Steam 下載（Windows / Mac）。
- 介面語言可以在設定裡切換，下面的按鈕名稱附上英文，方便對照。

## 2. 建立角色（不用捏，點選就好）
1. 開啟後選「新建」（New），挑一個女性或男性基本模型。
2. 依序點上方的分頁，每一項都有**預設清單**可以直接點：
   - **臉**（Face）：眼睛形狀、眼睛顏色、眉毛。
   - **髮型**（Hairstyle）：左邊有現成髮型，點一下就換；髮色在材質（Material）裡改顏色。
   - **身體**（Body）：身高、頭身比例。建議頭稍微大一點，比較有動漫感。
   - **服裝**（Outfit）：上衣、下著、鞋子都有預設款式。
3. **建議**：
   - 衣服選貼身一點的。遊戲會在身上加胸甲、肩甲、護腕，蓬蓬的衣服會把零件蓋住。
   - 手上**不要**拿任何道具，武器由遊戲加上。
   - 裙子或長外套擺動幅度大，翻滾時可能穿模，第一次先選褲裝比較保險。

## 3. 匯出 VRM
1. 點右上角的「拍攝／匯出」（Camera/Exporter），再按「匯出」（Export）→「匯出成 VRM」（Export as VRM）。
2. 匯出設定建議（網頁遊戲要輕一點）：

   | 設定 | 建議值 | 說明 |
   |---|---|---|
   | VRM 版本 | 1.0 或 0.0 都可以 | 兩種程式都支援 |
   | 減少多邊形（Reduce polygons） | 開啟，頭髮和衣服往「少」的方向拉 | 目標整隻在 2～3 萬面以內 |
   | 減少材質數（Reduce materials） | 開啟，選 2～8 | 材質越少越快 |
   | 貼圖大小（Texture atlas resolution） | 2048 × 2048 | 4096 太大，網頁載入會慢 |
   | 骨骼（Delete bones / 刪除不需要的骨頭） | 保持預設 | 頭髮擺動要用到 |

3. 填寫角色名稱、作者。使用條件可以先全部設成只有自己。
4. 存檔時檔名取 `player.vrm`。

## 4. 放進遊戲
1. 把 `player.vrm` 放到專案的 `public/models/` 資料夾，覆蓋原本的測試範例。
2. 重新整理遊戲頁面。主角就會換成你的角色。

## 5. 看起來怪怪的時候
把截圖給 Claude，並說明是哪個動作有問題，例如「揮劍時手穿進身體」「胸甲太大」。可以調整的地方：

| 問題 | 調整位置 |
|---|---|
| 角色太高或太矮 | `src/game/entities/player/vrmModel.js` › `TARGET_HEIGHT`（目前 1.8 公尺） |
| 胸甲、肩甲大小或位置 | `vrmModel.js` 的 `sizeScale`、`chest.position`；零件形狀在 `armorPieces.js` |
| 劍拿的位置 | `vrmModel.js` 的 `hand.swordPivot.position.y` |
| 手肘彎度、膝蓋彎度 | `vrmModel.js` › `syncVrmPose()` |
| 動作姿勢本身 | `src/game/entities/player/PlayerAnimator.js`（程式人物和 VRM 共用） |

## NPC
NPC 不需要換裝，之後可以直接用 VRoid Hub 上的現成角色。挑的時候要確認作者允許「其他人使用」，也允許你需要的用途（例如商用、修改）。挑好把網址給 Claude，一起確認條款後再接進遊戲。
