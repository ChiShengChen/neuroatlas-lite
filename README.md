# NeuroAtlas Lite

**[繁體中文](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant) · [English](https://chishengchen.github.io/neuroatlas-lite/?lang=en)**　|　[中文說明](#繁體中文說明) · [English guide](#english-guide) · [Privacy / 資料隱私](PRIVACY.md)

## V63–V66　腦波與圖片排名

[開啟模型比較與回放](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#decode) · [使用方式、實驗、串流格式](V66.md)

支援 EEGNet、Riemannian MDM、EEG → CLIP 和原有餘弦範本。用公開資料看排名或在本機訓練，逐筆檢視前五張候選圖，也能連接相容的 100 Hz 序列資料流。10 人同人實驗中，單次以 EEGNet 最高（2.88%），同圖合併以餘弦範本最高（11.80%）。兩者都是 200 選 1。

## V63–V66　EEG image ranking

[Open models and playback](https://chishengchen.github.io/neuroatlas-lite/?lang=en#decode) · [Guide, experiments and serial protocol](V66.md#english)

Compare compact EEGNet, Riemannian MDM, EEG → CLIP and cosine templates. Inspect the public rankings, train locally, replay predictions or read a compatible 100 Hz serial stream. Across ten people in a within-person task, EEGNet led on single trials (2.88%) and cosine templates led on repeats (11.80%). Both tasks had 200 candidates.

## V59–V62 視覺解碼與動態頭皮圖

[開啟視覺解碼](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#vision) · [使用說明、方法與限制](V62.md)

可直接播放 10 人平均頭皮電位，或載入自己的 THINGS-EEG2 測試場次 BDF 與事件表。200 張已見圖片的同人辨識率從單次 2.53% 升到重複平均 11.80%。保留新人及新圖時，四類分類為 29.79%（機率 25%，置換 p = 0.062），證據仍有限。

## V59–V62 Visual decoding and scalp dynamics

[Open visual decoding](https://chishengchen.github.io/neuroatlas-lite/?lang=en#vision) · [Guide, methods and limitations](V62.md#english)

Play the ten-person average or load a matching THINGS-EEG2 test BDF and events table. Within-person retrieval of familiar images reached 2.53% on individual trials and 11.80% after averaging repeats. Holding out both people and images yielded inconclusive four-class evidence (29.79%, chance 25%, permutation p = 0.062).

## V58 圖片事件與誘發電位

[開啟多模態](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#multi) · [資料與結果](V58.md)

按「圖片事件表」依時間與檔名配對本機圖片，逐次跳轉，檢視與匯出基線校正後的平均波形。THINGS-EEG2 測試集可直接選事件表和圖片資料夾。神經編碼新增 19 次錯位對照，附 Bach 與 Alice 各 10 人的結果。

## V58 Image events and evoked potentials

[Open Multimodal](https://chishengchen.github.io/neuroatlas-lite/?lang=en#multi) · [Guide and results](V58.md#english)

Choose **Image events** to match timed images, step through repeats and export baseline-corrected waveforms. THINGS-EEG2 test runs can use the original event table and image folder. Neural encoding now compares 19 time shifts. See the Bach and Alice checks with ten participants each.

## V57 · 影片、校時與神經編碼 / Video, sync and encoding

[開啟多模態](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#multi) · [資料格式、校時與驗證](V57.md)

加入本機影片，使用共同事件或同步脈衝估計時間差與時鐘漂移。以音樂強度、文字起點或匯入的刺激特徵預測 EEG，檢查保留時段的預測與錯位對照。

[Open Multimodal](https://chishengchen.github.io/neuroatlas-lite/?lang=en#multi) · [Inputs, timing and validation](V57.md#english)

Play a local clip, estimate clock offset and drift from shared markers or pulses, and model EEG responses to music intensity, timed text or imported features. Compare held-out predictions against a time-shifted control.

## V56 · 多模態對照 / Multimodal comparison

[開啟多模態對照](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#multi) · [使用指南與公開資料驗證](V56.md)

把 EEG、肌電、眼動、字幕、圖片和音樂放在同一時間軸。可調整偏移與漂移、同步播放、拖曳選段，匯出頻帶功率、RMS、標記和刺激前後的變化。按「多模態」可直接試播合成範例。

[Open Multimodal](https://chishengchen.github.io/neuroatlas-lite/?lang=en#multi) · [Guide and public-data checks](V56.md#english)

Review EEG, EMG, EOG, subtitles, images and music on one timeline. Adjust offset and drift, play or select intervals, and export band power, RMS, cue times and pre/post changes. Open **Multimodal** to try the synthetic example.

## V55 · 實驗結果 / Results

[清理與保真度](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#evidence) · [Open study figures](https://chishengchen.github.io/neuroatlas-lite/?lang=en#evidence) · [中英文指南 / Guide](V55.md) · [重播與來源 / Public research replay](research/README.md)

圖表來自預先計算的公開 EEG。Lite 未包含清理模型。

Figures use precomputed public EEG studies. Lite contains no cleaning model.

## 繁體中文說明

[直接試用](https://chishengchen.github.io/neuroatlas-lite/) · [圖表導覽](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#guide) · [版本比較](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#versions) · [備用網站](https://neuroatlas-lite.deftshrew3.chatgpt.site/?lang=zh-Hant)

初次開啟時，中文瀏覽器會顯示繁體中文，其他語言預設英文。點選頁首或對話框的 **EN / 繁中** 可即時切換，保留已載入的記錄、時間窗、選取通道與濾波。分享網址可以指定語言，原始資料和標註不會放入網址。

用瀏覽器檢視腦波。開啟頁面就能旋轉 3D 頻譜瀑布圖、回放多通道波形，或在頭皮圖上點選電極。預設資料由程式合成，共 19 通道、256 Hz、120 秒。無需登入或安裝套件。

## V45 研究室

[直接開啟](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#lab) · [公開驗證資料來源與 SHA-256](Lite-Sources.csv)

- 選「電極」檢視當前原始時窗的平線、振幅與鄰近電極相關性。標記供人工覆核。
- 在「批次與 BIDS」選多檔或資料夾。Lite 分析每份記錄前 30 秒，提供各通道頻帶功率 CSV 與來源 JSON。來源含檔名、大小、可用時的 SHA-256，請先檢查再分享。
- 可讀取同目錄配對的連續 EDF/BDF、CSV、BrainVision 多工二進位或連續浮點 .fdt。後者須有同名 EEG JSON、通道 TSV，事件可由 events.tsv 提供。支援部分 EEG-BIDS，請先檢查通道順序與單位。
- 「事件分析」可選通道與兩組標籤，對每試次做刺激前基線校正，輸出 ERP、A − B、SVG、CSV 與方法。開啟合成記錄可載入事件示範。原始標籤保留原文。

273 份公開記錄測試涵蓋 [EEGMMIDB](https://doi.org/10.13026/C28G6P)、[EEGMAT](https://doi.org/10.13026/C2JQ1P) 和 [UCI Eye State](https://doi.org/10.24432/C57G7J)。其中 42 份另與 MNE、EEGLAB 的計算比對。[ERP CORE P3](https://doi.org/10.82901/nemar.nm000132) 另測 5 人、1,000 個刺激試次。原始資料不隨網站發佈。

## V29 電極定位與事件時長

在 2D 頭皮圖上可選取 T9、T10 和 Iz。這些位置使用標準名稱的示意座標。載入含標註的 EDF+ 或 BDF+ 後，從「匯出 → 全部標註與時長 · CSV」取得原始起點、時長、終點（秒）及文字。空白時長代表來源未填，0 代表明確的瞬間事件。若標註超過檔尾，分析和播放只使用可用資料。

用 273 份公開 EEG 記錄比對原始訊號、頻譜與匯出，包含 266 份 64 通道的 [PhysioNet EEGMMIDB](https://physionet.org/content/eegmmidb/1.0.0/)。這 266 份記錄都有完整的頭皮圖電極對應，6,604 筆標註與獨立 EDF 讀取結果一致。

## V28 公開版編輯室

[開啟編輯室](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#studio) · [演出模式](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#performance) · [English](https://chishengchen.github.io/neuroatlas-lite/?lang=en#studio)

從合成範例開始。將 A 設為 O1、B 設為 O2，按 **同起點** 和 A 軌的 **播放**。用 **監測圖 → 展開九圖** 觀察兩側的頻帶相位差。回到 **雙軌**，將峰格設為 10 Hz，啟用吸附，點彩色按鍵記住位置。

| 功能 | 操作 |
| --- | --- |
| V19 雙軌控制 | 拖動波形或轉盤。← → 各走一個取樣點。數字 1–8 設定或叫回定位點，Shift 搭配數字清除。選「循環」或「按住」後按 0.5–8 秒。滑行開啟時，放開會跳回原本應到達的位置。 |
| V20 比較 | 兩軌可分開播放，或依起點、當前位置、局部峰值對齊。連動後 A 帶動 B，直接調整 B 的時間會解除連動。交叉淡化只改變監聽。 |
| V21 混音台 | 逐通道或依頭皮分區靜音、獨聽和調整增益。左右聲像、250 ms 電平與峰值用於監聽。雙聲道 CSV 依啟用通道數正規化。 |
| V25 鋼琴卷軸 | 依頻帶與頭皮區域篩選，點一個音符回到爆發峰值。MIDI 將頻率升高六個八度，音量對應均方根振幅。CSV 保留原始頻率與記錄時間。 |
| V27 監測圖 | 切換向量示波器、相位示波器與相關係數、頻帶相位差、五頻帶振幅、環形頻譜、頻譜峰值與平均、瀑布圖、餘暉和頻譜重心。只在相同取樣率且有重疊資料時顯示成對統計。 |
| V28 介面 | 儀表板、編輯室、演出共用時間窗。Esc 返回上一層。場景會記錄通道、速率、循環、定位、混音和選圖。每次可保留 12 個，重新整理前請匯出 JSON。 |

聲化需手動開啟。峰格是振盪峰值的估計，無法取代事件標註。對齊峰值本身會改變觀察到的相位關係。場景含通道名稱和相對時間，分享前請檢查內容。

第二份記錄、逐通道等化、成分混音、效果鏈、時頻編輯與 XY 參數控制僅供完整版使用。

## V18 動態檢視

1. 在全段鳥瞰點選時間、拖曳選窗或用滾輪放大。五列依序標示頻段，明暗代表各通道平均相對功率。原始記錄每格取中央 2 秒，最多 200 格。圖上列出實際間隔，長檔可能略過短暫變化。
2. 按 **動態檢視**。白線是所選通道，青線是全域場強，即同一時間各通道電位的母體標準差。移動時間滑桿可同步檢視波形和五個頻帶的頭皮分布。以 2 秒窗計算相對功率，接近邊界時移至窗內。
3. 按 **展示模式** 隱藏其他圖表，按 Esc 返回。單檔離線版具備相同功能。

## 先試三段訊號

在「導覽」中選擇片段，儀表板會切到對應的通道、時間窗和圖表。這些主峰是合成訊號的示範值。

| 片段 | 時間窗 | 觀察方式 |
| --- | --- | --- |
| Alpha · O1 | 20–25 秒 | 旋轉 3D 瀑布圖，找出約 10 Hz 的峰。 |
| Theta · Fz | 7–12 秒 | 在時頻熱圖觀察 6 Hz 附近的能量。 |
| Delta · Fz | 15–20 秒 | 查看功率譜在 1.5 Hz 附近的峰。 |

## 開啟自己的檔案

- 只使用有權處理、已去識別化的資料。按「開啟檔案」或拖入連續型 EDF、EDF+、BDF、BDF+（上限 352 MiB）或 CSV、TSV（上限 48 MiB）。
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

[GitHub Pages](https://chishengchen.github.io/neuroatlas-lite/) 從 [`gh-pages` 分支根目錄](https://github.com/ChiShengChen/neuroatlas-lite/tree/gh-pages) 發布。更新時先在 `main` 產生離線版並通過測試，再將 `docs/` 內通過檢查的 8 個檔案同步到發布分支根目錄，保留 `.nojekyll`。可在 [Actions](https://github.com/ChiShengChen/neuroatlas-lite/actions) 確認部署結果。

## English guide

### V45 Lab

[Open Lab](https://chishengchen.github.io/neuroatlas-lite/?lang=en#lab) · [Validation sources and SHA-256](Lite-Sources.csv)

- **Channels** flags flat signals, unusual scale and low neighbor correlation in the current raw window. Review the traces before drawing conclusions.
- **Batch & BIDS** handles multiple files or a directory. Lite analyzes the first 30 seconds of each recording. Export channel power CSV and source JSON with names, byte counts and SHA-256 when available.
- Supported inputs include continuous EDF/BDF, CSV, multiplexed BrainVision and continuous float32 .fdt with matching EEG JSON and channels TSV. Events can come from a matching events.tsv. This is a subset of EEG-BIDS. Check units and channel order.
- **Events** compares two labels on a selected channel with a prestimulus baseline. View the ERP and A − B, then export SVG, CSV and methods. Use **Load event demo** with the synthetic recording. Original event labels stay unchanged.

Regression covers 273 recordings from [EEGMMIDB](https://doi.org/10.13026/C28G6P), [EEGMAT](https://doi.org/10.13026/C2JQ1P) and [UCI Eye State](https://doi.org/10.24432/C57G7J). A 42-file subset was compared with MNE and EEGLAB. [ERP CORE P3](https://doi.org/10.82901/nemar.nm000132) added five participants and 1,000 stimuli. The public site contains no raw EEG files.

### V29 electrodes and event durations

Select T9, T10 or Iz on the 2D scalp map. Positions are schematic. For annotated EDF+ or BDF+ files, use **Export → All annotations and durations · CSV** to save the original onset, duration, end in seconds and label. A blank duration means unspecified. An explicit zero marks an instant. Analysis and playback stop at the available samples even if a source annotation extends beyond the recording.

Regression checks covered signal import, spectra and exports for 273 public EEG recordings. All 64 channels were mapped on each of the 266 [PhysioNet EEGMMIDB](https://physionet.org/content/eegmmidb/1.0.0/) files. All 6,604 annotations matched an independent EDF reader.

### V28 public Studio

[Open Studio](https://chishengchen.github.io/neuroatlas-lite/?lang=en#studio) · [Performance](https://chishengchen.github.io/neuroatlas-lite/?lang=en#performance) · [繁體中文](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#studio)

Start with the synthetic example. Select O1 on A and O2 on B. Choose **Zero offset**, press **Play** on A and open **Scopes → Show all nine** to compare phase. Return to **Decks**, select 10 Hz, enable Peaks and Snap, then press a colored cue pad.

| Version | How to use it |
| --- | --- |
| V19 Transport | Drag a waveform or turn a jog wheel. Left and right step one sample. Keys 1–8 set or recall cues. Shift with a number clears one. Select Loop or Roll for 0.5–8 s. Slip returns to the advancing clock on release. |
| V20 Comparison | Play independently or align by start, current time or local peaks. A drives B when linked. Moving the B playhead directly unlinks it. Crossfading changes monitoring only. |
| V21 Mixer | Solo, mute or adjust gain by sensor or scalp group. Pan and 250 ms levels with peak markers help monitor the stereo mix. Stereo CSV is normalized by the number of active channels. |
| V25 Piano roll | Filter by band or region. Click a note to jump to its burst peak. MIDI raises frequency by six octaves and encodes RMS as velocity. Notes CSV preserves measured Hz and recording time. |
| V27 Scopes | Choose a vectorscope, goniometer with correlation, band phase difference, band levels, radial spectrum, peak hold and mean spectrum, waterfall, persistence or centroid trail. Paired statistics require overlapping samples at equal rates. |
| V28 Layouts | Dashboard, Studio and Performance share a window. Escape steps back. Save up to 12 scenes with channels, speed, loops, cues, mix and scope choices. Export JSON before reloading. |

Sound is opt-in. The peak grid estimates oscillatory maxima. Keep event annotations separate. Aligning to peaks changes the observed phase relationship. Scenes include channel labels and relative times. Review exports before sharing.

Second recordings, channel EQ, IC mixing, automation, spectral editing and XY parameter maps are exclusive to the full edition.

### V18 motion tools

1. Click the recording overview to seek, drag to select an interval or scroll over it to zoom. Each band shows mean relative power across channels. The overview samples the central two seconds of up to 200 bins of raw data. The displayed stride can exceed two seconds, so brief changes can be missed.
2. Choose **Motion**. The selected trace is white. The teal curve is global field power, the population standard deviation of simultaneous sensor values. Move the linked slider to review the waveforms and five scalp maps. Maps use two seconds of data, clamped to the selection.
3. Use **Present** to focus on these panels. Press Esc to return. The offline viewer supports the same controls.

[Open the viewer](https://chishengchen.github.io/neuroatlas-lite/?lang=en) · [Take the tour](https://chishengchen.github.io/neuroatlas-lite/?lang=en#guide) · [Compare editions](https://chishengchen.github.io/neuroatlas-lite/?lang=en#versions) · [Mirror](https://neuroatlas-lite.deftshrew3.chatgpt.site/?lang=en)

Explore EEG recordings in your browser without an account or an installation. The viewer starts with two minutes of synthetic data from 19 channels sampled at 256 Hz. Drag the 3D waterfall to rotate it, play the recording, or select an electrode to inspect its spectrum.

The viewer defaults to Traditional Chinese for Chinese browser locales and English otherwise. Use **繁中** or **EN** in the header or a dialog to switch in place. Your recording, time window, channel selection and filters stay intact. The website updates the language in the URL. Sharing that URL opens the demo. The recording stays on your device.

### Try three segments

| Example | Time window | What to look for |
| --- | --- | --- |
| Alpha · O1 | 20–25 s | Rotate the waterfall to find the ridge near 10 Hz. |
| Theta · Fz | 7–12 s | Look for power near 6 Hz in the heatmap. |
| Delta · Fz | 15–20 s | Inspect the 1.5 Hz peak in the power spectral density plot. |

### Open your own recording

Select **Open file** or drop a recording onto the viewer. Use only de-identified data that you have permission to process.

- Continuous EDF, EDF+, BDF and BDF+ files can be up to 352 MiB. CSV and TSV files can be up to 48 MiB.
- Start a text file with channel names. Include an optional `time` column in seconds or `time_ms` in milliseconds. Otherwise enter the sampling rate. All voltage columns should use the same unit.
- Use at least 2 seconds of evenly sampled data with 1–128 usable channels at 16–4096 Hz. On memory-constrained devices, try a shorter segment.
- Select a channel and time window, adjust the reference and filters, and inspect the waveforms, spectrum and maps. Scalp maps interpolate between approximate electrode positions. The sampling rate limits the available frequency range.
- Export charts as PNG, or save band powers and the selected channel’s spectrum as CSV. CSV headers remain stable across languages. Original channel names and annotations retain their spelling.

### Offline use and scope

Use **Offline copy** in the footer to save [NeuroAtlas-Lite.html](docs/NeuroAtlas-Lite.html). Open it in a browser to use both languages offline. The private full edition adds a 3D brain, channel connectivity, cross-frequency coupling, component classification and whole-recording cleanup. Lite includes no corresponding modules or model weights.

For research and teaching only. Do not use the viewer to diagnose conditions or make treatment decisions. Keep participant records, exported files and identifying screenshots out of public reports. See [SECURITY.md](SECURITY.md).

### Build and verify

From `main`, run `node tools/offline.mjs` and `node --test tests/*.test.js` with Node.js 22 or newer. No packages are required. The tests cover file formats, spectral calculations, filters, language selection, translated errors, offline reproducibility and the release file list. Publish only the verified contents of `docs/` to the root of the `gh-pages` branch, retaining `.nojekyll`.
