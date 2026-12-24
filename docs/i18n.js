/* Public interface strings. Only application-authored text is translated.
 * Placeholders use {0}, {1}, ... so user-provided names stay literal. */
const I18n=(()=>{
  const messages={
    pageTitle: ["NeuroAtlas Lite · 腦波圖譜", "NeuroAtlas Lite · EEG Viewer"],
    description: ["在裝置上開啟 EDF、BDF 或 CSV 腦波資料，旋轉 3D 頻譜、瀏覽多通道波形與五頻段頭皮圖。內建 19 通道合成示範。", "Explore EEG recordings on your device. Open EDF, BDF or CSV files, rotate the 3D spectrum and compare waveforms and scalp maps. Includes a 19-channel synthetic demo."],
    home: ["NeuroAtlas Lite 首頁", "NeuroAtlas Lite home"],
    compare: ["比較 Lite 和完整版", "Compare Lite and Full"],
    edition: ["Lite 版本說明", "About the Lite edition"],
    views: ["分析視圖", "Analysis views"],
    overview: ["頻譜總覽", "Overview"],
    raw: ["波形檢視", "Waveforms"],
    topo: ["頭皮圖譜", "Scalp maps"],
    tourTitle: ["圖表導覽與名詞", "Chart guide and glossary"],
    guide: ["導覽", "Guide"],
    export: ["匯出", "Export"],
    exportTitle: ["匯出數據或圖片", "Export data or images"],
    open: ["開啟檔案", "Open file"],
    recordInfo: ["檢視記錄資訊", "View recording details"],
    demoName: ["靜息態腦波", "Resting EEG"],
    miDemo: ["運動想像合成範例", "Synthetic motor imagery"],
    demo: ["合成範例", "Synthetic"],
    channel: ["通道", "Channel"],
    channelSelect: ["分析通道", "Analysis channel"],
    window: ["時間窗", "Window"],
    settings: ["訊號設定", "Signal settings"],
    spectrum: ["頻譜分析", "Spectrum"],
    water: ["3D 瀑布圖", "3D waterfall"],
    heat: ["時頻熱圖", "Heatmap"],
    psd: ["功率譜", "PSD"],
    signedTitle: ["以 0 Hz 為中心的雙側頻譜", "Two-sided spectrum centered at 0 Hz"],
    signed: ["雙側頻譜", "Two-sided spectrum"],
    reset: ["重設視角", "Reset view"],
    expandSpectrum: ["放大頻譜", "Expand spectrum"],
    spectrumLabel: ["頻譜，拖曳或使用方向鍵調整視角", "Spectrum. Drag or use the arrow keys to rotate."],
    scalp: ["頭皮功率分布", "Scalp power"],
    mapUnit: ["頭皮分布單位", "Scalp map units"],
    absolute: ["絕對功率", "Absolute"],
    relative: ["相對功率", "Relative"],
    expandScalp: ["放大頭皮圖", "Expand scalp map"],
    scalpLabel: ["頭皮功率分布，點選電極切換通道", "Scalp power. Select an electrode to switch channels."],
    timeline: ["時間軸", "Timeline"],
    previous: ["前一時間窗", "Previous window"],
    playHint: ["播放或暫停（空白鍵）", "Play or pause (Space)"],
    play: ["播放", "Play"],
    next: ["下一時間窗", "Next window"],
    seek: ["移動分析時間窗", "Move analysis window"],
    speed: ["播放速度", "Playback speed"],
    loop: ["循環播放", "Loop playback"],
    waveforms: ["多通道波形", "Waveforms"],
    gain: ["波形刻度", "Waveform scale"],
    autoGain: ["自動增益", "Auto gain"],
    all: ["全部通道", "All channels"],
    waveLabel: ["依通道排列的腦波，點選切換分析通道", "EEG waveforms by channel. Select a trace to analyze it."],
    power: ["頻段功率", "Band power"],
    powerSource: ["頻段功率來源", "Band power source"],
    selected: ["選取通道", "Selected channel"],
    average: ["全通道平均", "Channel mean"],
    trend: ["頻段功率趨勢", "Band power over time"],
    share: ["各頻段占比 · %", "Relative power · %"],
    trendLabel: ["選取通道的五頻段功率趨勢", "Power over time in five bands for the selected channel"],
    maps: ["五頻段頭皮分布", "Five-band scalp maps"],
    topUnit: ["五頻段單位", "Units for all five maps"],
    absoluteUnit: ["絕對功率 µV²", "Absolute µV²"],
    relativeUnit: ["相對功率 %", "Relative %"],
    table: ["逐通道數據", "Channel data"],
    sort: ["點欄名排序", "Select a heading to sort"],
    footer: ["檔案留在裝置上 · 僅供研究與教學", "Files stay on your device · For research and teaching only"],
    privacy: ["資料隱私", "Privacy"],
    methods: ["分析方法", "Methods"],
    editions: ["版本比較", "Editions"],
    offline: ["離線版", "Offline copy"],
    offlineInfo: ["本機離線版", "Offline viewer"],
    close: ["關閉", "Close"],
    drop: ["放開以載入本機腦波檔案", "Drop an EEG file to open it locally"],
    switchLanguage: ["切換至英文", "Switch to Traditional Chinese"],
    openError: ["無法開啟記錄", "Could not open recording"],
    readError: ["檔案讀取失敗。", "Could not read the file. Check the file and try again."],
    retry: ["重新選檔", "Choose another file"],
    backOverview: ["返回總覽", "Overview"],
    local: ["本機記錄", "Local recording"],
    demoInfo: ["檢視合成範例資訊", "View demo details"],
    localInfo: ["查看記錄資訊與本機檔名", "View recording details and local file name"],
    channelCount: ["{0} 通道", "{0} channels"],
    channelOne: ["1 通道", "1 channel"],
    seconds: ["{0} 秒", "{0} s"],
    skipped: ["已略過 {0} 個輔助、非電壓或不同取樣率的通道。點檔名查看。", "Channels skipped due to signal type, units or sampling rate: {0}. Select the recording name for details."],
    nyquist: ["頻帶上限受取樣率限制，最高 {0} Hz。", "The sampling rate limits the spectrum to {0} Hz."],
    noPower: ["所選通道沒有可用頻段功率。", "No measurable band power in the selected channel."],
    car: ["平均參考", "Average reference"],
    original: ["原始參考", "Original reference"],
    high: ["高通", "High-pass"],
    low: ["低通", "Low-pass"],
    notch: ["陷波", "Notch"],
    pause: ["暫停", "Pause"],
    range: ["{0} 至 {1}", "{0} to {1}"],
    scaleHint: ["Power Spectral Density · 功率譜密度，0 dB = 1 µV²/Hz。顏色範圍隨時間窗調整。", "Power spectral density. 0 dB = 1 µV²/Hz. The color scale adjusts to the time window."],
    welchHint: ["Welch Power Spectral Density · 功率譜密度", "Welch power spectral density"],
    stftHint: ["Short-Time Fourier Transform · 短時傅立葉轉換", "Short-time Fourier transform"],
    rotate: ["拖曳旋轉 · 滾輪縮放", "Drag to rotate · Scroll to zoom"],
    axes: ["橫軸為時間 · 縱軸為頻率", "Time on x · Frequency on y"],
    hann: ["2 秒 Hann 窗 · 50% 重疊", "2 s Hann window · 50% overlap"],
    electrodes: ["{0} 個電極", "{0} electrodes"],
    electrodeOne: ["1 個電極", "1 electrode"],
    waveNote: ["單位 µV · 各列以自身均值置中，游標顯示取樣值。選取通道後可返回總覽。", "Each trace is centered on its own mean. Hover to read samples in µV. Select a channel, then return to Overview."],
    powerHint: ["點選查看頭皮分布", "Show on the scalp map"],
    peak: ["主峰", "Peak"],
    beyond: ["超出可用頻率", "Outside the available range"],
    topologyNote: ["依標準電極名稱定位 {0} / {1} 個通道。每圖獨立色階，範圍單位為 {2}。頭皮顏色來自近似座標插值。", "Mapped {0} of {1} channels using standard electrode names. Each map has its own color scale in {2}. Colors are interpolated from approximate electrode positions."],
    peakHz: ["主峰 Hz", "Peak Hz"],
    pickTitle: ["開啟本機腦波檔案", "Open a local EEG file"],
    pick: ["選擇檔案或拖曳到此處", "Choose a file or drop it here"],
    pickNotice: ["僅供研究與教學，無法提供診斷。請使用有權處理的去識別化資料。檔案只在此裝置分析。", "For research and teaching only. Use de-identified recordings you have permission to process. Analysis stays on this device. This viewer cannot diagnose medical conditions."],
    pickLimits: ["支援連續型 EDF / BDF（最多 352 MiB），文字檔最多 48 MiB。CSV 第一列為通道名稱，可加 time 或 time_ms 欄。", "Continuous EDF and BDF files can be up to 352 MiB. Text files can be up to 48 MiB. Start a CSV with channel names and an optional time or time_ms column."],
    loadDemo: ["載入合成範例", "Load synthetic demo"],
    privacyTitle: ["資料隱私與使用限制", "Privacy and limitations"],
    unsupported: ["請選取 EDF、BDF、CSV 或 TSV。其他格式可先轉換為 EDF。", "Choose an EDF, BDF, CSV or TSV file. Convert other formats to EDF first."],
    tooLarge: ["檔案超出大小限制。請先切成較短的連續片段。", "The file exceeds the size limit. Split it into shorter continuous segments first."],
    confirm: ["確認文字檔格式", "Confirm text file settings"],
    uv: ["µV · 微伏", "µV · Microvolts"],
    mv: ["mV · 毫伏", "mV · Millivolts"],
    v: ["V · 伏特", "V · Volts"],
    nv: ["nV · 奈伏", "nV · Nanovolts"],
    sampling: ["取樣率（Hz）", "Sampling rate (Hz)"],
    units: ["所有通道單位", "Unit for all channels"],
    rows: ["{0} 列", "{0} rows"],
    inferred: ["已由時間欄推算取樣率。請確認電壓單位。", "The time column determines the sampling rate. Check the voltage unit."],
    manual: ["沒有時間欄。請依照錄製設定填入取樣率及電壓單位。", "No time column was found. Enter the sampling rate and voltage unit used for the recording."],
    analyze: ["開始分析", "Analyze"],
    filterHint: ["設定會套用到波形與所有分析圖。預設保留檔案中的參考與濾波狀態。", "Settings apply to waveforms and all charts. The defaults preserve the recording’s original reference and filtering."],
    reference: ["參考方式", "Reference"],
    lineNoise: ["市電陷波", "Mains notch"],
    off: ["停用", "Off"],
    apply: ["套用設定", "Apply settings"],
    filterError: ["低通頻率必須高於高通頻率。", "The low-pass cutoff must exceed the high-pass cutoff."],
    defaults: ["還原預設", "Reset to defaults"],
    details: ["記錄資訊", "Recording details"],
    demoData: ["合成範例，不含真實個案資料", "Synthetic demo with no participant data"],
    samples: ["{0} Hz · {1} 點 / 通道 · {2} 秒", "{0} Hz · {1} samples per channel · {2} s"],
    included: ["分析通道（{0}） {1}", "Channels analyzed ({0}) · {1}"],
    excluded: ["略過的通道  {0}", "Skipped channels · {0}"],
    listSeparator: ["、", ", "],
    none: ["無", "None"],
    annotations: ["檔案標註（最多讀取 5,000 筆）", "Annotations (up to 5,000 entries)"],
    jump: ["跳至標註", "Go to annotation"],
    restartDemo: ["重新載入合成範例", "Restart demo"],
    closeFile: ["關閉記錄並回到合成範例", "Close recording and return to demo"],
    methodsTitle: ["分析方法與限制", "Methods and limitations"],
    timelineText: ["時間為相對於記錄起點的秒數，亮色區域是分析窗。底圖為選取通道的原始振幅抽樣。空白鍵播放，左右鍵切換時間窗。", "Time is measured from the start of the recording. The highlighted region is the analysis window. The background samples the raw amplitude of the selected channel. Press Space to play or pause. Use the left and right arrow keys to move between windows."],
    spectra: ["頻譜", "Spectral analysis"],
    spectraText: ["Welch 使用 2 秒週期 Hann 窗，50% 重疊，每段去均值。3D 與熱圖使用較密的 STFT 時間格點。色階依視窗分位數自動調整。瀑布圖預設為單邊。按 ±Hz 可展開雙側頻譜，同一實數訊號的正負頻率對稱，除直流及奈奎斯特頻率外兩側各分得一半功率。時間標籤是相對於視窗起點的窗中心。", "Welch’s method uses 2-second periodic Hann windows with 50% overlap. The mean is removed from each segment. The waterfall and heatmap use more closely spaced STFT frames. Color limits follow the window’s quantiles. Use ±Hz to switch from a one-sided to a two-sided spectrum. For a real signal, positive and negative frequencies mirror each other and split the power equally, except at DC and Nyquist. Time labels show frame centers relative to the window start."],
    bands: ["頻帶", "Frequency bands"],
    bandsText: ["δ 0.5–4、θ 4–8、α 8–13、β 13–30、γ 30–45 Hz。含下界、未含上界。相對值除以可用頻帶總功率。主峰取此範圍功率譜密度的最大值。", "δ 0.5–4, θ 4–8, α 8–13, β 13–30 and γ 30–45 Hz. Bands include the lower edge and exclude the upper edge. Relative power divides each band’s power by the total across available bands. The peak is the frequency with the highest power spectral density in that range."],
    spatial: ["空間分布", "Scalp maps"],
    spatialText: ["頭皮圖採近似 10–20 電極座標和反距離插值。每張圖獨立調整色階，請用下方表格核對數值。不可用來定位腦內訊號來源。", "Maps use approximate 10–20 electrode positions and inverse-distance interpolation. Each map has its own color scale. Compare values in the table below the maps. The maps cannot locate sources inside the brain."],
    limits: ["使用範圍", "Intended use"],
    limitsText: ["研究與展示用途。Lite 保留眼動與肌電等偽跡，不提供臨床診斷。匯出前請檢查通道名稱和檔案內容。", "For research and demonstration only. Eye movement and muscle artifacts remain in Lite. Do not use this viewer for clinical diagnosis. Check channel names and file contents before sharing an export."],
    imageError: ["圖片太大，請縮小視窗再試。", "The image is too large. Reduce the window size and try again."],
    exportWindow: ["匯出目前時間窗", "Export current window"],
    twoSided: ["雙側", "Two-sided"],
    mapExport: ["頭皮分布", "Scalp map"],
    waveExport: ["通道波形 · µV", "Channel waveforms · µV"],
    wavesExport: ["多通道波形 · µV", "Waveforms · µV"],
    trendExport: ["頻段功率趨勢 · %", "Band power over time · %"],
    exportInfo: ["{0} · {1} 至 {2} 秒。匯出內容可能包含通道名稱與波形。分享前請檢查是否含個人資訊。", "{0} · {1} to {2} s. Exports may contain channel names and waveforms. Check for personal information before sharing."],
    annotationCsv: ["全部標註與時長 · CSV", "All annotations and durations · CSV"],
    bandsCsv: ["所有通道頻段功率  ·  CSV", "Band power for all channels · CSV"],
    psdCsv: ["選取通道功率譜  ·  CSV", "Selected channel PSD · CSV"],
    restore: ["還原大小", "Restore size"],
    enlarge: ["放大圖表", "Expand chart"],
    mapLabel: ["{0} 頻帶頭皮功率分布", "{0} band scalp power"],
    aboutText: ["Lite 是公開的腦波檢視器。你可以用自己的資料檢查訊號，也可以用合成範例練習判讀圖表。", "NeuroAtlas Lite is a public EEG viewer. Explore your own recordings or practice reading the charts with synthetic examples."],
    features: ["分析功能", "Feature"],
    full: ["完整版", "Full"],
    localFiltering: ["本機讀檔與訊號濾波", "Local files and filtering"],
    basicCharts: ["波形與 3D 頻譜", "Waveforms and 3D spectra"],
    fiveMaps: ["五頻段頭皮圖", "Five-band scalp maps"],
    basicExport: ["圖片與頻譜統計匯出", "Image and spectrum exports"],
    brain: ["3D 腦模型與通道連結", "3D brain model and connectivity"],
    coupling: ["跨頻耦合與進階頻譜", "Cross-frequency coupling and advanced spectra"],
    cleaning: ["獨立成分分類與整段清理", "Independent component classification and whole-recording cleanup"],
    yes: ["支援", "Yes"],
    motion: ["全段鳥瞰、同步游標、蝴蝶圖、五頻段回放與展示模式", "Recording overview, linked cursor, butterfly plot, five-band playback and presentation"],
    decks28: ["雙軌、循環、定位鍵、演出與場景","Dual decks, loops, cues, performance and scenes"],
    monitor28: ["混音監聽、九種監測圖、鋼琴卷軸與 MIDI","Monitor mixer, nine scopes, piano roll and MIDI"],
    advanced28: ["第二檔案、分軌等化、成分混音、效果鏈、時頻編輯與 XY 控制","Second file, channel EQ, IC mix, rack, spectral editor and XY controls"],
    studio: ["事件編輯、A/B 比較、研究圖表、串流與專案報告", "Event editing, A/B comparisons, research plots, streaming and project reports"],

    privateText: ["完整版為獨立的私人研究版本。Lite 的分析都在瀏覽器內執行，無需帳號。", "The full edition is a separate, private research tool. Lite runs entirely in your browser and requires no account."],
    openGuide: ["開啟圖表導覽", "Open chart guide"],
    localOnly: ["檔案留在裝置上", "Files stay on your device"],
    localText: ["Lite 在瀏覽器記憶體中讀取和計算訊號，不會把檔案送到伺服器，也不會將記錄存進網站資料庫。重新整理即可回到範例。", "Lite reads and processes recordings in browser memory. The viewer does not upload your files or save recordings to a website database. Reload the page to return to the demo."],
    site: ["開啟網站", "Using the website"],
    siteText: ["載入網頁時，主機服務可能記錄一般連線資訊，例如 IP 位址。若希望全程離線，可先下載頁尾的離線版，在本機開啟。", "The host may log ordinary connection details such as your IP address when loading the site. To work offline, download the offline copy from the footer and open it on your device."],
    sharing: ["匯出與分享", "Exports and sharing"],
    sharingText: ["匯出檔會留在下載位置。波形、通道名稱、標註與自訂檔名可能包含個人資訊。請在分享截圖或檔案前檢查內容。", "Exports stay in your downloads folder. Waveforms, channel names, annotations and custom file names may contain personal information. Check files and screenshots before sharing."],
    research: ["研究與教學用途", "Research and teaching"],
    researchText: ["合成訊號用來示範圖表。頭皮圖為電極間的插值。請勿據此診斷疾病或決定治療方式。", "The demo uses synthetic signals. Scalp maps estimate values between electrodes. Do not use these results to diagnose conditions or make treatment decisions."],
    usingOffline: ["離線使用", "Working offline"],
    offlineText: ["這份單檔包含所有執行所需的程式與合成範例，可在離線狀態下使用。", "This single file includes the viewer and synthetic examples. You can use it without an internet connection."],
    return: ["返回檢視器", "Return to viewer"],
    tourIntro: ["點選合成範例中的一個片段，同時查看通道頻譜和頭皮分布。套用示範時會重設濾波設定。", "Choose a segment to compare its spectrum with the scalp distribution. Each example resets the filters."],
    tourLocal: ["點選一條波形或頭皮圖上的電極，即可切換分析通道。回到合成範例後可選擇三段圖表導覽。", "Select a trace or an electrode on the scalp map to change the analysis channel. Return to the synthetic demo to try three guided examples."],
    tourPlots: ["3D 瀑布圖與時頻熱圖", "3D waterfall and heatmap"],
    tourPlotsText: ["用短時傅立葉轉換查看頻率分布如何隨時間變化。3D 圖可拖曳旋轉，熱圖用顏色顯示功率。", "The short-time Fourier transform shows how frequencies change over time. Drag the waterfall to rotate it. The heatmap uses color to show power."],
    tourPsdText: ["功率譜密度以頻率為橫軸。切換時間窗，觀察主峰的位置及高度。", "The horizontal axis shows frequency. Change the time window to see how the peak frequency and power vary."],
    tourScalp: ["頭皮圖", "Scalp map"],
    tourScalpText: ["選擇頻段後，顏色顯示不同電極的頻帶功率。切換相對功率可比較各電極中該頻帶所占的百分比。", "Select a band to see its power at each electrode. Choose relative power to compare that band’s percentage of total power across electrodes."],
    waterTitle: ["3D Waterfall · STFT · Short-Time Fourier Transform · 短時傅立葉轉換", "3D waterfall · STFT · Short-time Fourier transform"],
    heatTitle: ["STFT · Short-Time Fourier Transform · 短時傅立葉轉換", "STFT · Short-time Fourier transform"],
    psdTitle: ["PSD · Power Spectral Density · 功率譜密度", "PSD · Power spectral density"],
    samplingTitle: ["Sampling Frequency · 取樣率，每秒的取樣點數", "Sampling frequency · Samples per second"],
    countTitle: ["EEG · Electroencephalography · 腦電訊號通道數", "EEG · Electroencephalography · Number of channels"],
    mapUnitTitle: ["Band Power · 頻帶功率，單位為 µV² 或百分比", "Band power in µV² or percent"],
    statsTitle: ["主峰為最大功率譜密度對應的頻率。θ / β 為 Theta 與 Beta 的功率比。", "Peak frequency has the highest power spectral density. θ / β is the ratio of theta to beta power."],
    notEnough: ["可定位的電極不足 4 個\n請使用標準 10–20 通道名稱", "Fewer than four electrodes mapped\nUse standard 10–20 channel names"],
    center: ["顯示中心", "Display center"],
    signalLimit: ["所選時間窗過大，請縮短至 10 秒。", "The selected window is too large. Shorten it to 10 seconds."],
    badChannels: ["需有 1 至 128 個可用通道。", "Use 1 to 128 valid channels."],
    badRate: ["請提供 16 至 4096 Hz 的取樣率。", "Enter a sampling rate from 16 to 4096 Hz."],
    tooShort: ["請使用至少 2 秒的連續訊號。", "Provide at least 2 seconds of continuous signal."],
    badName: ["通道名稱需要 1 至 96 個可顯示字元。", "Channel names must contain 1 to 96 printable characters."],
    duplicates: ["通道名稱重複，請先改成不同的名稱。", "Duplicate channel names found. Give each channel a unique name."],
    headerShort: ["EDF 標頭不完整。", "Incomplete EDF header."],
    headerUnknown: ["無法辨識 EDF 或 BDF 標頭。", "Unrecognized EDF or BDF header."],
    discontinuous: ["偵測到不連續的 EDF+D 或 BDF+D。請分段匯出連續檔，避免把時間缺口接在一起。", "Discontinuous EDF+D or BDF+D detected. Export each continuous segment separately to preserve time gaps."],
    headerBad: ["標頭的通道數、長度或記錄時間無效。", "Invalid channel count, header length or record duration."],
    samplesBad: ["記錄中的樣本數無效。", "Invalid sample count in a record."],
    truncated: ["記錄數與檔案長度不符，檔案可能已截斷。", "The record count does not match the file size. The file may be truncated."],
    noVoltage: ["找不到電壓通道，請先轉成含單位的 EDF 或 CSV。", "No voltage channels found. Convert the data to EDF or CSV with voltage units."],
    calibration: ["無法校正 {0} 的物理量。", "Cannot calibrate the physical values for {0}."],
    utf8: ["請使用 UTF-8 純文字資料。", "Use a plain UTF-8 text file."],
    emptyCsv: ["CSV 需要標題列與數值資料。", "The CSV needs a header and numeric samples."],
    csvHeader: ["第一列須為通道名稱，例如 time,Fp1,Fp2,O1,O2。", "Start with channel names, for example time,Fp1,Fp2,O1,O2."],
    badTime: ["時間欄需以遞增的秒或毫秒（time_ms）記錄。", "Use increasing timestamps in seconds (time) or milliseconds (time_ms)."],
    badUnits: ["請選擇電壓單位。", "Select a voltage unit."],
    rowSize: ["第 {0} 列欄位數不同。", "Row {0} has the wrong number of columns."],
    rowGap: ["第 {0} 列時間有缺口或非等距，請先重新取樣。", "Row {0} has a time gap or uneven sampling. Resample the signal first."],
    rowMissing: ["第 {0} 列的 {1} 缺值或非有效數字。", "Row {0} has a missing or invalid value in {1}."],
  };
  const zh='zh-Hant';
  function resolve(requested,preferred){
    const canonical=x=>/^zh(?:-|$)/i.test(x||'')?zh:/^en(?:-|$)/i.test(x||'')?'en':null;
    return canonical(requested)||canonical(preferred)||(preferred?'en':zh);
  }
  let language=zh;
  if(typeof document!=='undefined'){
    const requested=new URLSearchParams(location.search).get('lang');
    language=resolve(requested,navigator.language);
    document.documentElement.lang=language;
  }
  function setLanguage(code){
    language=resolve(code);
    if(typeof document==='undefined')return;
    document.documentElement.lang=language;
    // The query is shareable and contains only the language choice, never a recording.
    if(/^https?:$/.test(location.protocol)){
      const url=new URL(location.href);
      url.searchParams.set('lang',language);
      try{history.replaceState(history.state,'',url)}catch{/* Embedded viewers may forbid history edits. */}
    }
  }
  function t(key,...values){
    if(!Object.hasOwn(messages,key))throw new Error('Unknown label '+key);
    const pattern=messages[key][language==='en'?1:0];
    return pattern.replace(/\{(\d+)\}/g,(_,i)=>String(values[i]));
  }
  function problem(key,...args){
    const explain=()=>t(key,...args);
    return Object.assign(new Error(explain()),{explain});
  }
  function render(){
    // Keep the existing nodes so focus, SVG icons and selection state survive a switch.
    for(const el of document.querySelectorAll('[data-msg]')){
      const node=Array.from(el.childNodes).find(n=>n.nodeType===3&&n.textContent.trim());
      if(node)node.nodeValue=t(el.dataset.msg);
    }
    for(const [attr,target] of [['hint','title'],['label','aria-label'],['description','content']]){
      for(const el of document.querySelectorAll('[data-'+attr+']'))el.setAttribute(target,t(el.dataset[attr]));
    }
    for(const button of document.querySelectorAll('.language')){
      const target=language==='en'?zh:'en';
      button.title=t('switchLanguage');
      button.setAttribute('aria-label',t('switchLanguage'));
      const span=button.querySelector('span');
      span.lang=target;
      span.textContent=target==='en'?'EN':'繁中';
    }
  }
  return {get lang(){return language},resolve,setLanguage,t,problem,render};
})();
if(typeof module!=='undefined')module.exports=I18n;
