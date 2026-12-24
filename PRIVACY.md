# 資料隱私

NeuroAtlas Lite 在瀏覽器記憶體內處理你選取的檔案。檢視器不會上傳訊號、檔名、通道、標註或分析結果，也不會把它們寫入網站的持久儲存。頁面不需要外部字型、模型、廣告或分析服務。分享網址不包含你載入的記錄。

開啟網站或下載離線檔時，主機可能收到 IP 位址等一般連線資訊。需要離線操作時，先下載單檔版，確認已斷網，再以瀏覽器開啟本機 HTML。僅使用你有權處理的去識別化記錄，並遵守所屬機構的資料規定。

重新整理會回到合成範例。你自行匯出的 PNG、CSV、截圖與備份仍留在儲存位置，可能含波形或通道標籤。分享前請自行檢查內容和檔名，也要留意裝置的雲端同步設定。

切換語言只會變更介面文字與網址中的語言參數。網站不會把個人資料、檔名、通道或標註加入網址。離線檔不需網路就能切換語言。

自行匯出的場景 JSON 含通道名稱、定位時間和設定。音符、MIDI 與雙聲道 CSV 也可能反映記錄內容。關閉頁面不會刪除已下載的檔案。

批次來源 JSON 與通道 CSV 含檔名與檔案雜湊，可能包含受試者或條件代號。事件 SVG 包含曲線與原始標籤。匯出後請妥善保存。

V66 僅在按下連接並選取序列埠後讀取樣本。切換分頁至背景、切換來源、離開排名面板或按下中斷時停止接收。模型訓練、縮圖配對和排名都在記憶體內完成。匯出的個人特徵檔與排名 CSV 可能包含敏感資訊，請妥善保管。

V67–V75 的串列埠及 BLE UART 僅在使用者選取來源後接收資料。背景分頁會停止接收。工作站切頁、切換語言或關閉時會清除這一輪的工作資料。訊號 CSV 最多保留最近 180,000 筆有效樣本。索引、實驗 JSON 與 CSV 可能含受試者代碼、刺激順序和訊號，匯出後請妥善保存。

CEBRA-Time、表徵比較與跨人對齊的計算和結果只留在此頁記憶體，重新整理即清除。匯出的嵌入與逐試次預測 CSV 含事件標籤與記錄時間，跨人對齊的 CSV 另含檔名與受試者名稱，分享前請檢查。

CEBRA-Time, the representation comparison and cross-subject alignment run and keep results in page memory only. Reloading clears them. The embedding and trial prediction CSVs include event labels and recording times, and the alignment CSVs also include file and person names, so review them before sharing.

多軌編輯室關閉後仍在此頁記憶體保留工作內容。使用「專案 → 清空工作階段」或重新整理可清除多軌內容。專案 JSON 含來源指紋、軌名、分組與標記，無原始波形或媒體。比較 JSON 含所選軌道資訊，混音 CSV 含實際訊號。分享前請檢查識別資訊。

## Privacy

NeuroAtlas Lite processes the selected recording in browser memory. The viewer does not upload the file, its name, channels, annotations or results. It does not save recordings in site storage. It uses no third-party fonts, analytics, ads or remote models. Language switching changes the interface and the website’s language parameter. A shared link contains no recording data.

When you open the website or download a copy, the host may receive connection details such as your IP address. For offline work, save the standalone file and open it locally after disconnecting. Use only authorized, de-identified data and follow your institution’s policies.

Reloading restores the demo. Exports, screenshots and backups remain wherever you saved them. Check names, waveforms, annotations and cloud sync settings before sharing.

Scene JSON contains channel labels, cue positions and settings. Notes, MIDI and stereo CSV files may reflect recording content. Closing the viewer leaves downloaded files in place.

Batch JSON and channel CSV can contain filenames, file hashes and participant or condition codes. Event SVGs include waveform data and source labels. Keep these exports private.

V66 reads samples only after you choose a serial port. Switching tabs, changing sources, leaving the ranking panel or disconnecting stops reception. Models, thumbnails and ranks are processed in memory. Keep exported subject features and ranking CSVs private.

V67–V75 reads serial or BLE UART only after device selection. A background tab stops receiving. Changing workspace panels or languages, or closing the workspace, resets its run. The CSV contains up to the latest 180,000 valid samples. Protect exported signals, stimulus sequences, case codes and filenames.

The multitrack session stays in page memory after closing its dialog. Choose Project → Clear session or refresh the page to clear it. Project JSON contains source fingerprints, names, groups and markers. It omits recordings. Comparison JSON includes track metadata. Mixed CSV contains signals. Check all exports for identifiers before sharing.
