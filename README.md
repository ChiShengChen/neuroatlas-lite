# NeuroAtlas Lite

**[繁體中文](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant) · [English](https://chishengchen.github.io/neuroatlas-lite/?lang=en)**　|　[中文說明](#繁體中文說明) · [English guide](#english-guide) · [Privacy / 資料隱私](PRIVACY.md)

用內建的 19 通道合成腦波，從頻譜、頭皮分布和事件波形看同一段訊號。免安裝，點圖可放大。

Explore a synthetic 19-channel EEG in your browser. Click any screenshot for the full image. Use **EN** in the app to switch languages.

## 跨人對齊 / Cross-subject alignment

[開啟合成範例](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#align) · [Open the synthetic demo](https://chishengchen.github.io/neuroatlas-lite/?lang=en#align) · [方法與 9 人 IV-2a 結果 / Methods and results](ALIGN.md)

一次載入多人的 EDF／BDF 檔，用其他人訓練、測試沒看過的人，比較不對齊、EA、RA 與 RPA，並以「只用本人校正試次」對照。

Load EDF/BDF files from several people, train on all but one and test on the person left out. Compares no alignment, EA, RA and RPA with a control that uses only that person's own calibration trials.

## 表徵比較 / Compare representations

[開啟合成範例](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#compare) · [Open the synthetic demo](https://chishengchen.github.io/neuroatlas-lite/?lang=en#compare) · [規則與 IV-2a 結果 / Rules and results](COMPARE.md)

以相同試次、留出分組和分類器，比較頻帶功率、黎曼切空間、PCA、UMAP 與 CEBRA-Time。

Score band power, Riemannian tangent space, PCA, UMAP and CEBRA-Time on the same trials, held-out folds and classifier.

## CEBRA-Time 球面嵌入 / Spherical embedding

[開啟合成範例](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#cebra) · [Open the synthetic demo](https://chishengchen.github.io/neuroatlas-lite/?lang=en#cebra) · [方法與限制 / Method and limits](CEBRA.md)

在瀏覽器內以時間對比學習訓練編碼器，把多通道腦波映到球面，可沿試次時間軸實時播放。載入自己的檔案後，按 **CEBRA-Time** 開啟。

Train a time-contrastive encoder in the browser and view multichannel EEG on a sphere, with real-time playback along a trial timeline. For your own recording, open the file and click **CEBRA-Time**.

## V81 多軌編輯室 / Multitrack studio

[開啟多軌編輯室](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#tracks) · [操作指南](V81.md) · [Open multitrack studio](https://chishengchen.github.io/neuroatlas-lite/?lang=en#tracks) · [Guide](V81.md#english)

從四軌開始，按兩次 **＋ 新增軌道**，就能把 O1、O2 和四條額區訊號放在同一條時間軸上。按三次 **＋** 放大到 3.75 秒，再點任一波形，沿著黃線就能讀到六軌的同一時刻。

Start with the four demo tracks. Click **＋ Add track** twice, then zoom in three times with **＋** to show 3.75 seconds. Click any waveform and follow the yellow line to compare all six signals at that instant.

[![六軌共用 0–3.75 秒時間軸，黃色游標同時穿過 O1、O2、Fp1、Fp2、F7 和 F3 / One playhead crosses O1, O2, Fp1, Fp2, F7 and F3 on a 3.75-second timeline](screenshots/v81/six-tracks.jpg)](screenshots/v81/six-tracks.jpg)

以下各圖為獨立的合成腦波示範，點圖可放大。每軌各自縮放，波形高度無法直接比較電壓大小。<br>
Each example uses synthetic EEG. Click any image to enlarge it. Traces scale independently. Compare timing across tracks at the yellow line.

每個專案最多 **128 軌**。從雙軌編輯室首次進入時會帶入 A、B 的訊號片段，舊場景仍可在雙軌編輯室開啟。

A project holds up to **128 tracks**. If you start from Studio, the first session opens with the A and B signal clips. Existing scenes still open in Studio.

| **一次加入 19 個通道 · Load all 19 channels** | **對照原訊號和 Alpha 波 · Compare raw and filtered O1** |
| --- | --- |
| [![加入同檔通道後共 19 軌，右側為來源面板，左側顯示第 14 至 19 軌 / Sources panel and tracks 14–19 after adding all channels from the demo](screenshots/v81/all-channels.jpg)](screenshots/v81/all-channels.jpg) | [![原始 O1 與 8–13 Hz 副本上下對照，三條枕區軌的 S 亮起，其他軌變暗 / Raw O1 above its alpha-filtered copy, with three occipital tracks soloed](screenshots/v81/filter-solo.jpg)](screenshots/v81/filter-solo.jpg) |
| 在 **來源** 按 **加入同檔通道**，一次補齊示範檔。左上角會顯示「19 軌」。拖曳左側編號可排序，手機可用 ↑、↓。<br><br>Choose **Sources → Add matching file** to add the remaining demo channels. The count changes to 19. Drag track numbers or use ↑ and ↓ to reorder. | 按 **依電極區域分組 EEG**，複製 O1，只在副本套用 **α 8–13 Hz**。按 **整組獨聽** 後，O1、它的副本和 O2 的 **S** 會亮起。<br><br>Choose **Group EEG by region**, duplicate O1 and apply **α 8–13 Hz** to the copy. **Solo group** lights up **S** on O1, its copy and O2. |

| **對齊前，兩個事件相差 1.2 秒 · Cues 1.2 seconds apart** | **對齊後，兩條橘線重合 · Both cues at 2 seconds** |
| --- | --- |
| [![對齊前，O1 的橘色 CUE 在 2 秒，O2 在 3.2 秒 / Before alignment, the O1 cue is at 2 seconds and O2 at 3.2 seconds](screenshots/v81/before.jpg)](screenshots/v81/before.jpg) | [![對齊後，O2 偏移 −1.2 秒，兩條橘色 CUE 在 2 秒處重合 / After shifting O2 by −1.2 seconds, both orange cues line up at 2 seconds](screenshots/v81/aligned.jpg)](screenshots/v81/aligned.jpg) |
| 點軌名，在 **事件錨點 → 軌內秒數** 把 O1 設為 **2.0**、O2 設為 **3.2**。橘色 CUE 標出各軌的事件位置。<br><br>Click each track name. Under **Event anchor**, set **Source seconds** to **2.0** for O1 and **3.2** for O2. The orange CUE lines show the two events. | 在 O2 選 O1 當參照軌，按 **對齊兩個事件**。O2 偏移 **−1.2 秒**，兩個事件落在同一刻。原始檔保持不變。<br><br>On O2, select O1 as the reference and click **Align the cues**. O2 shifts by **−1.2 s**. The original recordings stay unchanged. |

| **比較兩軌的共同時段 · Compare overlapping signals** | **加上標記並儲存專案 · Mark and save a session** |
| --- | --- |
| [![Lite 的 O1 與 O2 全段比較，Pearson r 為 0.5155，右側可匯出比較 JSON / Lite compares the full O1 and O2 clips and reports Pearson r of 0.5155](screenshots/v81/pearson.jpg)](screenshots/v81/pearson.jpg) | [![共同時間軸上的 M1、M2 標記，以及專案 JSON 和混音 CSV 的匯出選項 / M1 and M2 timeline markers with project JSON and mixed CSV export controls](screenshots/v81/project.jpg)](screenshots/v81/project.jpg) |
| 用未偏移、未濾波的 O1 和 O2，按 **全段 → 分析 → 計算可見區間**。30 秒示範的 Pearson r 為 **0.5155**。可按 **匯出比較 JSON** 留存結果。<br><br>Use the original O1 and O2 with zero offsets and no filters. Choose **Fit → Analyze → Analyze visible range**. The 30-second demo gives Pearson r of **0.5155**. Choose **Export comparison JSON** to save the result. | 按 **＋ 標記** 加入 M1、M2，在 **專案** 點時間就能跳回該處。**儲存 JSON** 保留設定與標記，重開時需重新連結原始資料。要保留混音訊號，請另匯出 CSV。<br><br>Use **＋ Mark** to create M1 and M2. Click a timestamp in **Project** to jump back. **Save JSON** stores settings and markers. Relink the sources when reopening. Export the mixed signal separately as CSV. |

## V67–V75　腦機介面工作站

[即時監看](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#bci)　·　[資料與場次](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#datasets)　·　[模型與泛化](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#transfer)　·　[圖片與重建](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#retrieval)　·　[閉環實驗](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#feedback)

先開「閉環實驗」，將校正預算改為 **8 次**，按「開始合成示範」。每個符號各校正兩次後，模型會固定下來，開始顯示預測、分差和拒答次數。合成波形刻意帶有類別線索，只適合測試操作。

在「模型與泛化」將場次切到 **1+2+3→4**，比較白化餘弦、EEGPT 和刺激前對照。再看「圖片與重建」的未見類別，確認新圖和單次試驗的表現。[實驗拆分、結果與裝置格式](V75.md)

**[V67–V75 BCI workspace](https://chishengchen.github.io/neuroatlas-lite/?lang=en#bci)** · [Transfer](https://chishengchen.github.io/neuroatlas-lite/?lang=en#transfer) · [Retrieval](https://chishengchen.github.io/neuroatlas-lite/?lang=en#retrieval) · [Feedback](https://chishengchen.github.io/neuroatlas-lite/?lang=en#feedback) · [Protocol and limitations](V75.md#english)

Choose eight calibration trials and start a synthetic feedback run. After two examples per cue, the decoder freezes. Compare this demonstration with the THINGS-EEG2 study in Transfer. Its 38.55% Top 1 result requires repeated presentations of familiar images across sessions.

## 功能圖解 / Visual tour

[多軌編輯 / Multitrack studio](#v81-多軌編輯室--multitrack-studio)　·　[視覺解碼 / Visual decoding](#視覺解碼--visual-decoding)　·　[圖片排名 / Image ranking](#圖片排名--image-ranking)　·　[多模態對照 / Multimodal timeline](#多模態對照--multimodal-timeline)　·　[雙軌編輯 / Dual decks](#雙軌編輯--dual-decks)　·　[事件分析 / Event analysis](#事件分析--event-analysis)

選 **O1**，把時間窗移到 **24–54 秒**。拖曳左圖找 10 Hz 附近的峰，再按右圖的 **α**，看 8–13 Hz 功率集中在哪些電極。

Select **O1** and the **24–54 s** interval. Rotate the waterfall to find the peak near 10 Hz. Choose **α** on the right to see where 8–13 Hz power is strongest.

[![O1 頻譜瀑布和 19 個電極的 Alpha 功率分布 / O1 spectral waterfall and alpha power across 19 electrodes](screenshots/v66/overview.jpg)](screenshots/v66/overview.jpg)

### 視覺解碼 / Visual decoding

打開[視覺解碼](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#vision)，點後腦的 **Oz**，把滑桿拖到 **120–130 ms**。左圖顯示同一時刻的頭皮電位，右圖顯示 Oz 隨時間的變化。這是 THINGS-EEG2 的 10 人平均，可匯出電位 CSV。

Open [visual decoding](https://chishengchen.github.io/neuroatlas-lite/?lang=en#vision), select **Oz** at the back of the head and scrub to **120–130 ms**. The map shows the scalp at that instant. The trace follows Oz over time. Export the ten-person THINGS-EEG2 average as CSV.

[![刺激後 120–130 毫秒的平均頭皮電位與 Oz 波形 / Average scalp potential and Oz waveform 120–130 ms after image onset](screenshots/v66/scalp.jpg)](screenshots/v66/scalp.jpg)

<details>
<summary>比較 EEG、CLIP 和像素的相似度 · Compare EEG, CLIP and pixel similarities</summary>

**哪些圖片引起相似的反應？** 往下看「表徵相似度」，比較 19,900 對圖片的距離排名。EEG 與 CLIP 的平均 Spearman ρ 為 0.0625，相關很弱，無法據此判定已解碼語意。

**Which images evoke similar responses?** Compare distance ranks for 19,900 image pairs. Mean Spearman ρ for EEG and CLIP is 0.0625. This weak correlation alone cannot establish semantic decoding.

[![EEG 與 CLIP、像素及刺激前對照的距離排名相關 / Rank correlations for CLIP, pixels and a pre-stimulus control](screenshots/v66/rsa.jpg)](screenshots/v66/rsa.jpg)

</details>

### 圖片排名 / Image ranking

在[候選圖片排序](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#decode)選 **EEGNet**，取消勾選「顯示答案」，按播放後再揭曉。圖中第 001 張排第一，依據是 **10 人的平均名次**。有 THINGS 原圖時，按「配對原圖」即可顯示縮圖。

In [image ranking](https://chishengchen.github.io/neuroatlas-lite/?lang=en#decode), select **EEGNet**, hide the answer, play a trial and reveal the target. Image 001 ranks first by **mean rank across ten people**. Pair local THINGS images to see thumbnails.

[![EEGNet 的前五名候選，航空母艦排第一、潛艇排第二 / EEGNet ranks aircraft carrier ahead of submarine in the five displayed candidates](screenshots/v66/ranking.jpg)](screenshots/v66/ranking.jpg)

<details>
<summary>查看四個模型的準確率與刺激前對照 · Compare four models and pre-stimulus controls</summary>

**這一張猜對了，整體表現如何？** 表格先為每人評分，再取 10 人平均。200 選 1 的隨機基準是 0.5%。單次以 EEGNet 最高（2.88%），同圖重複平均以餘弦範本最高（11.80%）。下方新圖測試只有 40 個候選，需分開解讀。

**How often is the first choice correct?** Scores are calculated per person, then averaged. With 200 choices, chance is 0.5%. EEGNet led on single trials (2.88%) and cosine templates on averaged repeats (11.80%). The separate unseen-image test has 40 choices.

[![四個模型的單次、重複平均與刺激前對照及同人新圖測試 / Single trials, averaged repeats, pre-stimulus controls and a separate unseen-image test](screenshots/v66/scores.jpg)](screenshots/v66/scores.jpg)

</details>

### 多模態對照 / Multimodal timeline

開啟[多模態](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#multi)的合成範例，從「握拳」拖曳到「放鬆」選取 A–B 片段。播放時沿著同一條游標，比較腦波、肌電與音樂的時間位置。

Open the synthetic [multimodal demo](https://chishengchen.github.io/neuroatlas-lite/?lang=en#multi). Drag from a fist-clench cue to the following relaxation cue to select A–B. Play the interval and follow the cursor across EEG, EMG and music.

[![共用時間軸上的腦波、肌電、合成音樂與握拳提示 / EEG, EMG, synthesized music and fist-clench cues on one timeline](screenshots/v66/timeline.jpg)](screenshots/v66/timeline.jpg)

<details>
<summary>看選段分析和圖片誘發電位 · Inspect selected intervals and image responses</summary>

**比較事件前後。** 在「選段分析」選 **α** 和 **EMG**。兩條線各自縮放，請用右側數值比較事件前後各兩秒的功率。圖中 15 次事件有 14 次具備完整時窗。

**Compare the two seconds before and after each cue.** Choose **α** and **EMG**. The lines scale independently, so use the table for power changes. Fourteen of the 15 events have complete windows.

[![Alpha 功率、肌電強度及事件前後各兩秒的變化 / Alpha power, EMG intensity and two-second windows before and after each cue](screenshots/v66/segments.jpg)](screenshots/v66/segments.jpg)

**依圖片對齊波形。** 展開「圖片事件與誘發電位」，按「下一張」定位刺激。橘線標出圖片出現時間，陰影是刺激前 100 ms 的基線。60 次呈現有 59 個完整時窗，可下載「波形 CSV」。

**Align the waveform to image onset.** Step through the images. The orange line marks onset and the shaded 100 ms sets the baseline. The waveform CSV covers 59 complete windows from 60 presentations.

[![三種合成符號呈現 60 次，O1 有 59 個完整時窗 / O1 average across 59 complete windows from 60 synthetic image presentations](screenshots/v66/erp.jpg)](screenshots/v66/erp.jpg)

</details>

<details>
<summary>用音樂強度預測 EEG · Predict EEG from music intensity</summary>

**音樂強度能預測這段腦波嗎？** 在「神經編碼」選「音樂強度 · RMS」，按「訓練並測試」。綠線是保留時段的 O1，橘線是預測值。這次合成示範的相關接近 0，可下載 19 次錯位對照再比較。

**Does music intensity predict this signal?** Select music RMS in Neural encoding and train the model. Compare held-out O1 (green) with predictions (orange). Correlation is near zero in this synthetic example. Download the 19 time shifts for comparison.

[![測試時段內 O1 實測與預測波形、延遲權重及 19 次錯位對照 / Observed and predicted O1, lag weights and 19 time-shift controls](screenshots/v66/encoding.jpg)](screenshots/v66/encoding.jpg)

</details>

### 雙軌編輯 / Dual decks

在[編輯室](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#studio)把 A、B 軌分別設成 **O1** 和 **O2**，按「同起點」再播放。點彩色按鍵記住位置，就能反覆回到同一段比較左右兩側。

Open the [studio](https://chishengchen.github.io/neuroatlas-lite/?lang=en#studio), set decks A and B to **O1** and **O2**, choose **Zero offset** and play. Save a position on a colored cue pad to revisit the same interval on both sides.

[![雙軌編輯室的 O1、O2 波形、循環區間和定位鍵 / Dual decks with O1 and O2 waveforms, loop controls and cue pads](screenshots/v66/studio.jpg)](screenshots/v66/studio.jpg)

<details>
<summary>打開監測圖和鋼琴卷軸 · Explore scopes and the piano roll</summary>

**對照左右通道。** 按「監測圖 → 展開九圖」，觀察頻帶相位差和峰值頻譜，再回到雙軌重播同一段。

**Compare channels.** Choose **Scopes → Show all nine** to inspect phase differences and peak spectra. Return to Decks to replay the same interval.

[![監測圖中的左右通道相位差、頻帶強度與峰值頻譜 / Scopes comparing channel phase, band levels and spectral peaks](screenshots/v66/scopes.jpg)](screenshots/v66/scopes.jpg)

**從音符跳回腦波。** 在「鋼琴卷軸」依頻帶或頭皮區域篩選，點音符回到振盪峰值。要保留原始 Hz 和時間，匯出 CSV。要聆聽升高六個八度的版本，匯出 MIDI。

**Jump from a note to its EEG peak.** Filter the piano roll by band or region, then click a note. CSV preserves frequency and recording time. MIDI shifts the sound up six octaves.

[![鋼琴卷軸依頻率與時間排列腦波振盪片段 / Piano roll placing EEG bursts by frequency and recording time](screenshots/v66/roll.jpg)](screenshots/v66/roll.jpg)

</details>

### 事件分析 / Event analysis

進入[研究室](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#lab)的「事件分析」，載入合成事件示範，選 **O1**。A、B 各有 18 次試驗，藍線是 **A − B**。先看 300–600 ms 的平均值，再匯出 SVG 或 ERP CSV。

Open event analysis in the [lab](https://chishengchen.github.io/neuroatlas-lite/?lang=en#lab), load the synthetic event demo and select **O1**. Each condition has 18 trials. Compare the 300–600 ms means against the blue **A − B** trace, then export SVG or ERP CSV.

[![O1 的 A、B 各 18 次事件平均及兩條件的差波 / Mean O1 responses for 18 events per condition and the A minus B waveform](screenshots/v66/events.jpg)](screenshots/v66/events.jpg)

<details>
<summary>比較清理策略的訊噪比與頻譜誤差 · Compare noise reduction and spectral error</summary>

開啟[實驗結果](https://chishengchen.github.io/neuroatlas-lite/?lang=zh-Hant#evidence)的「保留與抑制」，點選散點比較清理策略。越上方代表訊噪比改善越多，越左方代表頻譜誤差越小。圖表來自預先計算的公開實驗，與目前開啟的檔案分開。

Open [study results](https://chishengchen.github.io/neuroatlas-lite/?lang=en#evidence) and select a point. Higher means a larger signal-to-noise gain. Further left means less spectral error. This panel uses precomputed public experiments, independent of the open recording.

[![公開實驗的訊噪比增益與頻譜誤差散點圖及策略比較表 / Public study showing signal-to-noise gain versus spectral error by strategy](screenshots/v66/evidence.jpg)](screenshots/v66/evidence.jpg)

</details>

## 版本與實驗 / Releases and experiments

[模型比較](V66.md) · [視覺解碼](V62.md) · [圖片事件](V58.md) · [神經編碼](V57.md) · [多模態](V56.md) · [清理實驗](V55.md)

[Models](V66.md#english) · [Vision](V62.md#english) · [Image events](V58.md#english) · [Encoding](V57.md#english) · [Multimodal](V56.md#english) · [Cleaning study](V55.md#english)

<details>
<summary>展開 V55–V66 版本說明與重現資料 · Show V55–V66 release notes and research links</summary>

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

</details>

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

[GitHub Pages](https://chishengchen.github.io/neuroatlas-lite/) 從 [`gh-pages` 分支根目錄](https://github.com/ChiShengChen/neuroatlas-lite/tree/gh-pages) 發布。更新時先在 `main` 產生離線版並通過測試，再將 `docs/` 內符合發布清單的檔案同步到發布分支根目錄，保留 `.nojekyll`。可在 [Actions](https://github.com/ChiShengChen/neuroatlas-lite/actions) 確認部署結果。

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

## 授權 / License

NeuroAtlas Lite 的程式碼以 [BSD 3-Clause](LICENSE) 授權釋出，著作權人為 Chi-Sheng Chen。可以使用、修改、再散布，包括商業用途，但須保留著作權聲明與授權全文，也不能用作者的名字替衍生產品背書。

下列內容來自第三方資料，不在此授權範圍內，請依原始來源的條款使用：

- `docs/vision-reference.js`（也內含於 `docs/NeuroAtlas-Lite.html`）：由 [THINGS-EEG2](https://osf.io/3jk45/)（[Gifford 等人，2022](https://doi.org/10.1016/j.neuroimage.2022.119754)）算出的 10 人平均波形與統計，原資料採 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，再散布時請保留出處。另含 200 張 THINGS 測試圖兩兩之間的距離，由 [CLIP ViT-B/32](https://huggingface.co/Xenova/clip-vit-base-patch32) 的輸出算出。檔案不含 THINGS 圖片、CLIP 嵌入或模型權重。[THINGS 圖片](https://osf.io/jum2f/)只供研究與教育用途，未經著作權人同意不得再散布，請向原始來源取得。做法見 [V62.md](V62.md)。
- `research/` 內由公開資料算出的結果檔，來源列在各資料夾的 `Sources.csv` 或 `sources.csv`。

The NeuroAtlas Lite code is released under the [BSD 3-Clause License](LICENSE), copyright Chi-Sheng Chen. The following come from third-party data, are not covered by it, and keep the terms of their sources:

- `docs/vision-reference.js`, also embedded in `docs/NeuroAtlas-Lite.html`: ten-person averages and statistics computed from [THINGS-EEG2](https://osf.io/3jk45/) ([Gifford et al., 2022](https://doi.org/10.1016/j.neuroimage.2022.119754)), which is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep this credit when you share the file. It also holds pairwise distances between the 200 THINGS test images, computed from [CLIP ViT-B/32](https://huggingface.co/Xenova/clip-vit-base-patch32) outputs. It contains no THINGS images, CLIP embeddings or model weights. The [THINGS images](https://osf.io/jum2f/) are for research and education only and may not be redistributed without their owners' consent, so get them from the source. Methods are in [V62.md](V62.md).
- Result files under `research/` computed from public datasets, with sources listed in the `Sources.csv` or `sources.csv` files.
