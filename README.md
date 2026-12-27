# PROJECT: TOWER

原創的網頁 3D 動作 RPG。從起始之鎮出發，穿過礦坑、越過高地，登上迷宮高塔打倒樓層頭目。

用 Three.js、React、Vite 製作；音效與音樂都是程式即時合成，沒有外部音檔。

## 開始玩

```powershell
npm install
```

```powershell
npm run dev
```

開 http://localhost:5173 。需要支援 WebGL 2 的瀏覽器、鍵盤與滑鼠。

## 操作

| 按鍵 | 動作 |
|---|---|
| WASD、滑鼠 | 移動、轉視角 |
| 左鍵／右鍵 | 攻擊／格檔（怪物眼睛閃紅光時按下是完美格檔） |
| Shift／空白鍵 | 衝刺閃避（按住奔跑）／跳躍 |
| R T F G | 主動技能（Lv 1、3、5、8 學會） |
| Q／E | 快捷欄／互動 |
| Tab、M、B、V | 選單、地圖、背包、裝備武器 |
| Esc | 暫停、設定 |

## 發布

```powershell
npm run build
```

把 `dist/` 整個資料夾放到任何靜態網站（itch.io、GitHub Pages…）。存檔在玩家自己的瀏覽器裡。

## 開發

文件從 [docs/README.md](docs/README.md) 開始；資料夾與架構見 [架構與檔案總覽](docs/程式架構/架構與檔案總覽.md)。
