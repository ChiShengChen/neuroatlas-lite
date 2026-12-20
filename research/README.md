# 研究重播 / Public research replay

在此資料夾執行 `python3 replay.py`，只使用 Python 3.10 以上的標準函式庫即可離線重算。`evidence.json` 包含公開資料的派生指標、候選分數和能量矩陣、試次標籤與預測。`Sources.csv` 列出 265 筆資料、配套檔案與軟體來源，包含 40 位 ERP CORE 受試者及 81 份 EEGMMIDB 記錄。

可重播 216 次權重分配、54 組誤差與前緣、162 個干擾條件、35 人 P3 延伸分析、40 人解碼和 12 段三套工具對照。公開包只重算已匯出結果，未提供模型、原始 EEG 或由原始訊號重新擬合所需的完整程式。標籤為公開研究資料，請遵守原授權並引用原作者。

Run `python3 replay.py` in this directory with Python 3.10 or later. The offline replay uses only the standard library. `evidence.json` contains derived public study values, candidate scores and Gram matrices, trial labels and predictions. `Sources.csv` records 265 data, metadata and software entries with source locations and SHA-256 digests. Cache verification times and retrieval times have separate columns.

The replay recomputes 216 allocations from sufficient statistics, 54 paired outcomes and two frontiers, 162 perturbation cells, the 35-person P3 extension, 40-person decoding summaries and 12 three-solver comparisons. It starts at exported observations. Full raw-signal refits, model assets, EEG samples and re-estimation of bootstrap intervals are outside this public package.

## 引用 / Attribution

- Klados & Bamidis, Mendeley Data v4, [10.17632/wb6yvr725d.4](https://doi.org/10.17632/wb6yvr725d.4), CC BY 4.0. Derived metrics from paired signals and added perturbations.
- Kappenman et al., ERP CORE, [NEMAR nm000132](https://doi.org/10.82901/nemar.nm000132), version 1.1.1, CC BY 4.0. Derived P3 and blink summaries.
- Schalk, EEG Motor Movement/Imagery Dataset, [PhysioNet 1.0.0](https://doi.org/10.13026/C28G6P), Open Data Commons Attribution 1.0. Derived solver comparisons and trial predictions.

The transformations and statistics are ours. No endorsement by the dataset authors is implied.
