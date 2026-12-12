# 用 ComfyUI 生成 3D 模型，放進 PROJECT: TOWER

這份是從零開始的操作手冊：**用 prompt 生成圖片 → 圖片轉成 3D 模型 → 整理 → 放進遊戲**。

> ComfyUI 和 3D 模型更新很快，選單或節點名稱可能跟這份寫的不完全一樣。遇到對不上的地方，截圖給 Claude 就好。

---

## 先知道：哪些東西適合用 AI 生成

| 類型 | 適不適合 | 原因 |
|---|---|---|
| 場景道具（鍛造台、木箱、帳篷、礦石、石柱、雕像） | **最適合** | 不會動，生成後直接放進場景 |
| BOSS 廣場、營地的裝飾 | **適合** | 同上 |
| 怪物 | 可以，但要多一步 | 要另外綁骨架才能動（見第 7 節） |
| 主角、NPC | **不建議** | 沒有表情、頭髮擺動，衣服和身體黏在一起；用 VRoid（見 `docs/美術素材/VRoid匯出步驟.md`） |
| 武器 | 不需要 | 遊戲已經有武器零件系統，會自己組裝 |

**建議第一次先拿「營地的鍛造台」或「一顆石頭」練習。**

---

## 1. 安裝 ComfyUI

1. 下載 **ComfyUI Desktop**（Windows 安裝版）。到 ComfyUI 官方網站下載，安裝時一路按下一步。
   - 也可以用 GitHub 上的 `ComfyUI_windows_portable`（免安裝版，解壓縮就能跑），兩種都可以。
2. 第一次開啟時選 **NVIDIA GPU**。
3. 確認有 **ComfyUI Manager**：Desktop 版內建，畫面上方會有 **Manager** 按鈕。之後安裝外掛節點、下載缺少的模型都靠它。

---

## 2. 整體流程（記住這張圖就好）

```
[步驟 A] 文字 prompt ──► 生成一張「乾淨的物件圖」（2D）
                                  │
[步驟 B]                     去背（只留物件）
                                  │
[步驟 C] 圖片轉 3D ──► GLB 模型檔（有形狀，可能有貼圖）
                                  │
[步驟 D] Blender 整理：減面、縮放、原點放在底部
                                  │
[步驟 E] 放進 public/models/props/，告訴 Claude 要放在哪裡
```

---

## 3. 步驟 A：生成物件圖片

### 需要的模型
- 一個 **SDXL 的動漫風格 checkpoint**。例如 Animagine XL、Illustrious 系列，可以到 Civitai 或 Hugging Face 下載。
- 把 `.safetensors` 檔放到 `ComfyUI/models/checkpoints/`。
- **下載前先看授權**：有些模型禁止商用，或要求標註作者。

### 工作流程
1. 開啟 ComfyUI，選「工作流程」→「瀏覽範本」（Workflow → Browse Templates），挑基本的 **文字生成圖片**（Text to Image）範本。
2. 在 **Load Checkpoint** 節點選你下載的動漫 checkpoint。
3. 尺寸設 **1024 × 1024**。
4. 填 prompt（範例在下面），按 **Queue / Run**。
5. 多生成幾張，挑一張最好的。

### 讓 3D 轉換成功的關鍵
圖片要像「商品照」，好的圖片才能轉出好的模型：
- **只有一個物件**、置中、完整入鏡（不要被切掉）。
- **白色或單色背景**，沒有地面、沒有陰影。
- 角度用**斜前方 3/4 視角**，或正面。
- 顏色平塗、輪廓清楚，不要太多細碎花紋。

### Prompt 範例（照抄後改物件就好）

**正向 prompt（Positive）**
```
game asset, single blacksmith forge with anvil, stylized, anime style, flat colors,
clean shapes, centered, full object in view, three-quarter view,
plain white background, no shadow, high quality
```

**反向 prompt（Negative）**
```
multiple objects, cropped, cut off, text, watermark, ground, floor, shadow,
background scenery, people, blurry, noisy texture
```

**其他物件可以換成：**
- 石柱：`ancient mossy stone pillar, cracked, moss on top`
- 帳篷：`small canvas camping tent, wooden poles`
- 礦石：`glowing blue ore crystal cluster on rock`（3D 轉換後的發光只是顏色，不會真的發光）
- 怪物：`stylized wild boar monster, standing on four legs, side three-quarter view`

> 遊戲內容要原創：prompt 裡不要寫現有遊戲、動畫的角色或作品名稱。

---

## 4. 步驟 B：去背

3D 轉換對背景很敏感，先把背景去掉會好很多。

1. 用 **Manager → Install Custom Nodes** 搜尋 `remove background` 或 `RMBG`，安裝一個去背節點（例如 ComfyUI-RMBG 或 BiRefNet 類的節點）。
2. 裝好後重新啟動 ComfyUI。
3. 在步驟 A 的流程最後接上：**生成的圖片 → 去背節點 → Save Image**。
4. 存下來的是背景透明的 PNG。

---

## 5. 步驟 C：圖片轉 3D（Hunyuan3D）

### 用內建範本（最簡單）
1. 「工作流程」→「瀏覽範本」，找 **3D** 分類，選 **Hunyuan3D**（Image to 3D / 圖片轉 3D）範本。
2. 第一次開啟時，ComfyUI 會跳出**缺少的模型**清單，並附下載按鈕。照著下載，它會自動放到正確的資料夾。
   - 如果沒跳出來，用 **Manager → Model Manager** 搜尋 `Hunyuan3D` 下載。
3. 在 **Load Image** 節點載入步驟 B 去背後的 PNG。
4. 參數先用預設值。品質不夠再調：

   | 參數（名稱可能略有不同） | 建議 | 說明 |
   |---|---|---|
   | steps | 30～50 | 越多越細，但越慢 |
   | guidance / cfg | 5～7 | 太高形狀會怪 |
   | octree resolution / resolution | 256～384 | 細節程度；越高檔案越大 |
   | seed | 隨意 | 結果不滿意就換一個 seed |

5. 按 **Run**。完成後會輸出 **GLB** 檔，通常在 `ComfyUI/output/` 底下（可能在 `3D` 子資料夾）。ComfyUI 裡也可以直接 360 度轉著看。

### 貼圖（顏色）怎麼辦
- 內建範本**可能只有形狀、沒有顏色**（看版本）。
- 要有顏色有三種做法：
  1. **用 Hunyuan3D 的「貼圖生成」流程**：有的範本或外掛節點包含 texture / paint 步驟，有的話就一起跑。
  2. **用官方網頁版或官方程式產生貼圖**：Hunyuan3D 官方有附網頁介面，可以生成有貼圖的版本。
  3. **不要貼圖，交給 Claude 上色**：遊戲是平塗動漫風，沒有貼圖的模型由 Claude 換成卡通材質、加描邊，反而更統一。這種做法最適合單色為主的東西，例如石頭、石柱。

### 其他可以試的
- **TRELLIS**（微軟）：也能圖片轉 3D，用 Manager 搜尋 `Trellis` 安裝節點。如果 Hunyuan3D 轉出來不理想，可以換它試試。

> **授權**：Hunyuan3D 有自己的社群授權條款，商用前要讀一遍。條款會排除部分地區，也有使用規模限制。

---

## 6. 步驟 D：用 Blender 整理（免費）

AI 生成的模型通常面數太多、大小也不對，直接放進網頁遊戲會很卡。

1. 下載安裝 **Blender**（免費）。
2. 「File → Import → glTF 2.0」匯入 GLB。
3. **減面**：選取模型 →「Modifier（扳手圖示）→ Add Modifier → Generate → Decimate」→ 調 **Ratio**，讓右下角的面數變成：
   - 小道具：**3,000～8,000 面**
   - 大型物件、怪物：**10,000～20,000 面**
4. **大小**：Blender 的 1 單位 = 遊戲裡的 1 公尺。主角約 1.8 公尺高，鍛造台約 1 公尺高，照這個比例按 `S` 縮放。
5. **原點放在底部中央**：物件要「站」在地面上。用「Object → Set Origin」把原點放到底部中央，再把物件移到原點。
6. **面向**：物件正面朝 **-Y**（Blender 的前方），匯出後就會朝遊戲的 +Z。
7. 「Object → Apply → All Transforms」套用縮放和旋轉。
8. 「File → Export → glTF 2.0」，格式選 **glTF Binary (.glb)**，勾選 **Apply Modifiers**。
9. 檔案大小最好在 **5 MB 以內**。

> 不想學 Blender：直接把 ComfyUI 輸出的 GLB 給 Claude，說明「這是鍛造台，大約 1 公尺高」。減面以外的事 Claude 可以在程式裡處理，例如縮放、轉向、對齊地面；但面數太多還是會讓遊戲變卡。

---

## 7. 怪物要多做的事：綁骨架

不會動的怪物沒有意義。生成怪物後還要：

| 怪物類型 | 綁骨架方式 |
|---|---|
| 人形（兩隻腳、兩隻手） | **Mixamo**（免費、自動綁骨）或 **AccuRIG**。模型要擺 T-pose 或 A-pose |
| 四足（野豬、狼）、其他 | 自動工具大多不支援，要在 Blender 手動綁，比較難 |

- **眼睛紅光**：遊戲規定所有怪物的攻擊預告都是眼睛閃紅光。生成時眼睛**不用畫成發光**，Claude 會在眼睛位置另外加會閃的紅光。只要告訴 Claude 眼睛大概在哪裡就好。
- 建議先從**不會動的道具**開始。等熟練了，再試人形怪物。

---

## 8. 步驟 E：交給 Claude 放進遊戲

1. 把 GLB 放到專案的 **`public/models/props/`** 資料夾，檔名用英文，例如 `forge.glb`、`stone_pillar.glb`。
2. 告訴 Claude：
   - 這是什麼東西、要放在哪裡（例如「取代營地的鍛造台」「BOSS 廣場的石柱換成這個」）。
   - 大概多大（例如「1 公尺高」）。
   - 要保留原本的貼圖，還是改成卡通平塗上色。
3. Claude 會處理：載入、調整大小和方向、套動漫描邊、加碰撞。載入失敗時也會留下原本的程式模型當備案。

---

## 常見問題

| 狀況 | 解法 |
|---|---|
| 轉出來的模型背面爛掉 | 正常，AI 只看得到正面。換成正面或 3/4 視角的圖，或多試幾個 seed |
| 形狀糊成一團 | 圖片背景沒去乾淨，或物件太複雜。簡化 prompt，重新去背 |
| 模型很大、遊戲變卡 | Blender 減面（第 6 節） |
| 跑到一半顯示卡記憶體不足（out of memory） | 降低 resolution／octree，或關掉其他吃顯卡的程式 |
| 找不到範本或節點 | 先用 Manager 的 **Update All** 更新 ComfyUI，再找一次 |
| 出現紅色節點 | 缺外掛：Manager →「Install Missing Custom Nodes」 |
