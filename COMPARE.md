# 表徵比較

用同一批試次、同樣的留出分組和同一個分類器，比較六種把試次變成特徵的方法。開啟含事件標註的 EDF+／BDF+ 後按 **表徵比較**，或在網址加上 `#compare` 開啟合成範例。

## 比較規則

| 項目 | 設定 |
| --- | --- |
| 分組 | 每類試次依時間切成 5 段，輪流留出 |
| 擬合 | 均值、縮放、軸和編碼器只用訓練試次，且不看標籤 |
| 分類器 | 固定強度的脊迴歸，所有表徵相同，不調參 |
| 只看 3D 圖 | 用圖上三個座標做 9 個近鄰投票 |
| 檢定 | 標籤在試次間重排 499 次，未做多重比較校正 |

| 表徵 | 做法 |
| --- | --- |
| 頻帶功率（基準） | 各通道變異數取對數 |
| 黎曼切空間 | 試次共變異矩陣在訓練集黎曼均值處取對數。最多 24 個方向 |
| PCA · 時間窗 | 10 點時間窗的主成分路徑，取平均與二階動差 |
| UMAP · 頻帶功率 | 訓練試次建圖，留出試次放在最近鄰的加權位置 |
| CEBRA-Time | 每折重新訓練編碼器，路徑取平均與二階動差 |
| CEBRA 未訓練 | 相同架構的隨機權重 |

## 驗證

`tests/compare_reference.py` 與 pyRiemann 0.7 比對。共變異、黎曼均值和切向量的最大差異都小於 1e-9。

以下由完整版的相同演算法計算。Lite 版在受試者 3 的同場次測試與完整版逐位相同（CEBRA 20 步）。

BCI Competition IV-2a 受試者 3、7、9，每場次 288 試次、22 通道、125 Hz、8–30 Hz。時間窗約為提示後 0.5–4 秒（資料檔未註明切點，由誘發電位位置推定）。四類，機率水準 25%，單一種子，數值為留出準確率 (%)。

**跨場次：第一場次訓練，另一天的場次測試**

| 表徵 | S3 | S7 | S9 | 平均 | 只看 3D 圖 |
| --- | --- | --- | --- | --- | --- |
| 黎曼切空間 | 83.7 | 79.2 | 78.8 | **80.6** | 64.9 |
| 頻帶功率 | 65.3 | 59.4 | 70.8 | 65.2 | 41.7 |
| CEBRA-Time · 8 維 1000 步 | 60.1 | 38.5 | 58.0 | 52.2 | 37.7 |
| PCA · 8 維 | 52.8 | 43.8 | 55.9 | 50.8 | 39.7 |
| CEBRA 未訓練 · 8 維 | 54.5 | 38.5 | 57.6 | 50.2 | 39.1 |
| CEBRA-Time · 3 維 300 步 | 41.0 | 35.1 | 55.6 | 43.9 | 39.3 |
| UMAP | 52.1 | 37.2 | 39.9 | 43.1 | 43.3 |
| CEBRA 未訓練 · 3 維 | 42.4 | 35.4 | 50.3 | 42.7 | 38.2 |
| PCA · 3 維 | 33.3 | 29.2 | 49.0 | 37.2 | 33.8 |

**同場次 5 折**

| 表徵 | S3 | S7 | S9 | 平均 | 只看 3D 圖 |
| --- | --- | --- | --- | --- | --- |
| 黎曼切空間 | 88.5 | 82.6 | 69.8 | **80.3** | 60.9 |
| 頻帶功率 | 71.9 | 61.1 | 51.7 | 61.6 | 40.2 |
| CEBRA-Time · 8 維 1000 步 | 58.3 | 43.8 | 50.3 | 50.8 | 38.5 |
| CEBRA 未訓練 · 8 維 | 53.1 | 41.3 | 47.2 | 47.2 | 35.0 |
| PCA · 8 維 | 54.9 | 42.4 | 43.1 | 46.8 | 38.5 |
| UMAP | 50.7 | 37.2 | 39.6 | 42.5 | 38.6 |
| CEBRA 未訓練 · 3 維 | 40.3 | 36.8 | 45.5 | 40.9 | 35.4 |
| CEBRA-Time · 3 維 300 步 | 44.4 | 35.4 | 42.4 | 40.7 | 39.1 |
| PCA · 3 維 | 35.1 | 33.3 | 41.3 | 36.6 | 33.1 |

以 pyRiemann 加 scikit-learn 邏輯迴歸獨立重算跨場次，三人為 85.1、74.3、74.0%。

- 黎曼切空間在三人、兩種測試中都最高。
- CEBRA-Time 的訓練只比隨機權重高約 0–4 個百分點，三位受試者不足以判斷這個差距是否可靠。
- 切空間壓到三個座標後，跨場次準確率從 80.6% 降到 64.9%。3D 圖會漏掉一部分類別資訊。

跨場次與 8 維 1000 步的完整流程由驗證腳本執行。面板只做同一份記錄內的 5 折。

## 限制

- 計算在目前分頁進行，切到背景會變慢。試次多時，單步可能停頓約 0.5 秒。
- 特徵數不同（3 到 253），比較的是整套做法，不是單一演算法的優劣。
- CEBRA-Time 的目標是時間結構，運動想像分類不是它的設計用途。
- 切空間只代表試次內的平均共變異，看不到隨時間變化的軌跡。
- 同一份記錄內的留出成績不能代表另一天或另一個人。

## 參考文獻

- Barachant, A. et al. Multiclass brain–computer interface classification by Riemannian geometry. *IEEE TBME* **59**, 920–928 (2012). <https://doi.org/10.1109/TBME.2011.2172210>。實作參考：<https://github.com/pyRiemann/pyRiemann>
- Schneider, S., Lee, J. H. & Mathis, M. W. *Nature* **617**, 360–368 (2023). <https://doi.org/10.1038/s41586-023-06031-6>。官方實作：<https://github.com/AdaptiveMotorControlLab/CEBRA>
- McInnes, L., Healy, J. & Melville, J. UMAP. <https://arxiv.org/abs/1802.03426>

## English summary

Open a file with event annotations and click **Compare representations**, or add `#compare` to the URL for synthetic data. Six representations are scored on the same trials, 5 blocked held-out folds and one fixed ridge classifier. Features are fitted on training trials without labels.

On BCI Competition IV-2a subjects 3, 7 and 9, training on one session and testing on another day (four classes, chance 25%), mean accuracy was 80.6% for Riemannian tangent space, 65.2% for band power, 52.2% for CEBRA-Time and 50.2% for an untrained CEBRA encoder (both 8 dimensions). These cross-session runs used a script. The panel only scores folds within one recording. Reducing tangent space to the three plotted axes lowered accuracy to 64.9%, so the 3D view does not show everything the features contain.
