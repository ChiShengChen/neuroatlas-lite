# CEBRA-Time 球面嵌入

在瀏覽器內訓練 CEBRA-Time，把多通道 EEG 映到單位球面。訓練只用時間先後，不用事件標籤。

## 使用

1. 開啟含事件標註的 EDF+／BDF+，按 **CEBRA-Time**。沒有事件時會分析目前時間窗。
2. 選事件類別、相對事件的起訖秒數、頻帶與陷波，按 **開始訓練**。
3. 拖曳旋轉球面，用滑桿查看試次內某一刻，或改用試次順序著色檢查漂移。
4. 匯出嵌入 CSV（含全部設定）或球面 PNG。

目前不能直接讀 GDF。BCI Competition IV-2a 的原始檔要先轉成帶標註的 EDF+。

## 方法

| 項目 | 設定 |
| --- | --- |
| 編碼器 | `offset10-model`：10 點感受野、五層卷積、GELU、跳接、輸出正規化到 S² |
| 正樣本 | 同一試次內，間隔固定時間（預設 64 ms） |
| 負樣本 | 全部試次均勻抽樣，可改為只取其他試次 |
| 損失 | 固定溫度的餘弦 InfoNCE，分母只含負樣本 |
| 最佳化 | Adam，學習率 3e-4，預設批次 256、16 個隱藏單元、1000 步 |
| 前處理 | 濾波、降採樣到約 125 Hz、各通道標準化 |

與官方預設不同之處：批次與隱藏單元較小（官方常用 512 與 32），以便在瀏覽器執行。各通道標準化、試次內取正樣本和跨試次負樣本選項是本工具加上的。

畫面另列未訓練編碼器的對照，以及以試次為單位重排標籤的檢定。

## 驗證

`tests/cebra_reference.py` 把相同權重和輸入送進官方 CEBRA 0.5.0。嵌入、損失和各層梯度的最大差異都小於 1e-6。

用完整版的相同演算法，在 BCI Competition IV-2a 訓練場次試跑（每人 288 試次、22 通道、125 Hz，預設設定，單一種子）。數值為四類近鄰準確率，機率水準 25%。

| 受試者 | 頻帶 | 時間資訊 (bits) | 訓練後 | p | 未訓練 |
| --- | --- | --- | --- | --- | --- |
| 3 | 資料原頻帶 | 0.304 | 30.6% | 0.005 | 25.1% |
| 3 | 8–30 Hz | 0.490 | 30.9% | 0.005 | 25.0% |
| 7 | 資料原頻帶 | 0.123 | 27.3% | 0.030 | 23.4% |
| 7 | 8–30 Hz | 0.334 | 22.4% | 0.880 | 26.1% |
| 9 | 資料原頻帶 | 0.490 | 25.6% | 0.220 | 26.2% |
| 9 | 8–30 Hz | 0.705 | 31.0% | 0.005 | 22.8% |

編碼器確實學到時間結構，但運動想像類別在球面上只有微弱分離，部分設定與機率水準無異。這些 p 值未做多重比較校正。

## 限制

- 編碼器看過用來評分的資料，近鄰準確率不能當作新資料的解碼成績。
- 眼動、漂移和阻抗等緩慢變化也會形成結構。
- 球面方向任意，不同次訓練或不同人的圖不能直接比較方向。
- 訓練在目前分頁進行，切到背景會變慢，計算時畫面可能短暫停頓。隱藏單元最多 16、批次最多 256。
- 一次分析一份記錄，尚未支援多受試者共用編碼器，也沒有 CEBRA-Behavior。

## 參考文獻

- Schneider, S., Lee, J. H. & Mathis, M. W. Learnable latent embeddings for joint behavioural and neural analysis. *Nature* **617**, 360–368 (2023). <https://doi.org/10.1038/s41586-023-06031-6>
- 官方實作：<https://github.com/AdaptiveMotorControlLab/CEBRA>

本工具依論文與公開規格自行實作，未複製官方程式或權重。官方程式自 0.4.0 版起採 Apache-2.0。EPFL 已就此方法申請專利 [WO2023143843A1](https://patents.google.com/patent/WO2023143843A1)，商業使用前請先確認授權。

## English summary

Open an EDF+/BDF+ file with event annotations and click **CEBRA-Time**, or add `#cebra` to the URL for synthetic data. The encoder is an independent implementation of the published `offset10-model`, trained with cosine InfoNCE on temporal offsets only. Embedding, loss and gradients match official CEBRA 0.5.0 within 1e-6.

On BCI Competition IV-2a subjects 3, 7 and 9, four-class neighbour accuracy was 22–31% (chance 25%). The sphere is not evidence of decoding. Eye movement, drift and other slow changes also create structure, and axes cannot be compared across runs or people.
