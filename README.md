# NeuroAtlas Lite

[開啟 NeuroAtlas Lite](https://chishengchen.github.io/neuroatlas-lite/) · [圖表導覽](https://chishengchen.github.io/neuroatlas-lite/#guide) · [版本比較](https://chishengchen.github.io/neuroatlas-lite/#versions) · [資料隱私](PRIVACY.md) · [備用網站](https://neuroatlas-lite.deftshrew3.chatgpt.site/)

用瀏覽器檢視腦波。開啟頁面就能旋轉 3D 頻譜瀑布圖、回放多通道波形，或在頭皮圖上點選電極。預設資料由程式合成，共 19 通道、256 Hz、120 秒。無需登入或安裝套件。

## 先試三段訊號

在「導覽」中選擇片段，儀表板會切到對應的通道、時間窗和圖表。這些主峰是合成訊號的示範值。

| 片段 | 時間窗 | 觀察方式 |
| --- | --- | --- |
| Alpha · O1 | 20–25 秒 | 旋轉 3D 瀑布圖，找出約 10 Hz 的峰。 |
| Theta · Fz | 7–12 秒 | 在時頻熱圖觀察 6 Hz 附近的能量。 |
| Delta · Fz | 15–20 秒 | 查看功率譜在 1.5 Hz 附近的峰。 |

## 開啟自己的檔案

- 只使用有權處理、已去識別化的資料。按「開啟檔案」或拖入連續型 EDF、EDF+、BDF、BDF+（上限 256 MiB）或 CSV、TSV（上限 48 MiB）。
- 文字表格第一列放通道名稱，例如 `time_ms,Fp1,Fp2,O1,O2`。時間以 `time` 表示秒、`time_ms` 表示毫秒。沒有時間欄時，手動填入取樣率。電壓欄應使用同一單位。
- 需要至少 2 秒連續、等間距訊號，1–128 個可用通道，取樣率 16–4096 Hz。檔案大小上限不保證每部裝置都能處理，手機記憶體不足時請先縮短片段。
- 切換通道、時間窗、平均參考與濾波，觀察波形及頻帶功率。頭皮圖依可辨識的標準電極名稱近似定位，顏色是插值結果。低取樣率會限制可用頻率。匯出可選圖表 PNG、頻帶統計 CSV 或選取通道的功率譜 CSV。

## 版本與離線使用

Lite 提供頻譜、波形、五頻段頭皮圖和基礎匯出。獨立的私人研究版另有 3D 腦模型、通道連結、跨頻耦合、獨立成分分類與整段清理。公開版未附相關模組或模型權重。

按頁尾的「離線版」下載 [NeuroAtlas-Lite.html](docs/NeuroAtlas-Lite.html)，存到電腦後用瀏覽器開啟。所有必要程式與合成示範都在這份檔案內。分享網站連結只會帶人到檢視器，不會帶上你開啟的記錄。

僅供研究與教學。請勿用來診斷疾病或作治療決定。請勿把真實受試者資料、匯出檔或含識別資訊的畫面貼到公開討論。

## 驗證與發布

`main` 分支的 `docs/` 存放網站檔案。用 Node.js 22 或更新版本執行下列命令，無需安裝相依套件。

```sh
node tools/offline.mjs
node --test tests/*.test.js
```

測試包含格式讀取、取樣間隔、頻譜、濾波、示範主峰、離線檔一致性與發布檔案清單。錯誤回報請參考 [SECURITY.md](SECURITY.md)。

[GitHub Pages](https://chishengchen.github.io/neuroatlas-lite/) 從 [`gh-pages` 分支根目錄](https://github.com/ChiShengChen/neuroatlas-lite/tree/gh-pages) 發布。更新時先在 `main` 產生離線版並通過測試，再將 `docs/` 內通過檢查的 7 個檔案同步到發布分支根目錄，保留 `.nojekyll`。可在 [Actions](https://github.com/ChiShengChen/neuroatlas-lite/actions) 確認部署結果。
