/* V63–66. Local training, reference study, rolling rankings and live input. */
'use strict';
function mountDecodeLab({body,local,plan,T,el,box,bar,btn,sel,note,pct,host,pause,names,goLocal,seek}){
  const D=VisionDecode,ref=DecodeStudy,algos=[['eegnet','EEGNet'],['cosine',T('餘弦範本','Cosine')],['mdm','Riemannian MDM'],['clip','EEG → CLIP']];
  const titles=Object.fromEntries(algos),num=i=>String(i+1).padStart(3,'0');
  const title=i=>names[i].slice(0,-4).replaceAll('_',' ');
  let disposed=false,training=false,session,player,streaming=false,serialID=0,job=0;
  const urls=new Map(),owned=new Set(),ok=local?.eligible;
  if(plan?.things&&plan.checked)for(const row of plan.rows)if(row.url)urls.set(+row.id.slice(0,5)-1,row.url);
  const wrap=box(body,'v66');
  const intro=bar(wrap);
  el(intro,'strong',T('候選圖片排序','Image ranking'),'v66heading');
  const badge=el(intro,'span','','v66badge');
  const head=bar(wrap);
  let results=local?.models,mode='eegnet',source=results?'single':'group',step=0,current=null;
  const dataSources=()=>[['group',T('公開實驗 · 10 人合併','Public · 10 people pooled')],...(results?[
    ['single',T('本機 · 單次回放','Local · single trials')],['mean',T('本機 · 重複平均','Local · repeat averages')],
    ['novel',T('本機 · 40 張新圖','Local · 40 unseen images')],['stream',T('本機 · 即時訊號','Local · live input')]]:[])];
  const dataset=sel(head,T('來源','Source'),dataSources(),source,v=>{stopAll();source=v;step=0;current=null;refresh()},'decode-source');
  const model=sel(head,T('模型','Model'),algos,mode,v=>{stopAll();mode=v;current=null;refresh()},'decode-model');
  function buildMenu(){
    dataset.replaceChildren();
    for(const [key,name] of dataSources())el(dataset,'option',name).value=key;
    dataset.value=source
  }
  const picture=el(head,'input');picture.type='file';picture.multiple=true;picture.accept='.jpg,.jpeg';picture.hidden=true;picture.dataset.mm='decode-images';
  const pick=btn(head,T('配對原圖','Add thumbnails'),()=>picture.click(),'decode-pick');
  const picState=el(wrap,'p');
  const display=box(wrap,'v66display');
  const top=bar(display),counter=el(top,'span','','v66counter'),reveal=el(top,'label'),check=el(reveal,'input');
  check.type='checkbox';check.checked=true;check.dataset.mm='decode-reveal';el(reveal,'span',T('顯示答案','Reveal answer'));
  const cards=box(display,'v66cards'),actual=bar(display);
  const actions=bar(display),back=btn(actions,'◀',()=>move(-1),'decode-back'),play=btn(actions,'',toggle,'decode-play'),next=btn(actions,'▶',()=>move(1),'decode-next');
  back.setAttribute('aria-label',T('上一筆','Previous'));next.setAttribute('aria-label',T('下一筆','Next'));
  const slider=el(actions,'input');slider.type='range';slider.min=0;slider.step=1;slider.dataset.mm='decode-slider';slider.setAttribute('aria-label',T('回放進度','Playback position'));
  const jump=btn(actions,T('定位 EEG','Locate EEG'),()=>{stop();seek(current.t)},'decode-seek');
  const save=btn(actions,T('匯出排名','Export ranks'),exportRanks,'decode-export');
  const help=note(wrap,'');
  const live=box(wrap,'v66live');
  const status=el(live,'p');status.setAttribute('role','status');
  const io=bar(live),connect=btn(io,T('連接序列埠','Connect serial'),readSerial,'decode-connect'),
    disconnect=btn(io,T('中斷','Disconnect'),disconnectStream,'decode-disconnect');
  const csv=el(io,'input');csv.type='file';csv.accept='.csv,.txt';csv.hidden=true;csv.dataset.mm='decode-csv';
  const loadCSV=btn(io,T('測試串流 CSV','Test stream CSV'),()=>csv.click(),'decode-file');
  const capable=!!globalThis.navigator?.serial?.requestPort;
  connect.disabled=!capable;disconnect.disabled=true;
  if(!capable)note(live,T('目前無法使用 Web Serial，可先選擇 CSV 測試同一個解析器。','Web Serial unavailable. Test the same parser with a CSV file.'));
  note(live,T('僅讀取 100 Hz、230400 baud 文字流。每行逗號分隔，無表頭。依序為連續樣本序號、刺激開始脈衝 0 或 1、17 個電極電位（µV）。使用和校正檔相同的電極順序與參考。','Read-only, 100 Hz at 230400 baud. CSV with no header. Each row contains a consecutive sample index, onset pulse (0 or 1), then 17 voltages (µV). Match the calibration reference and channel order.'));
  el(live,'code',VisualEEG.montage.join(', '));
  const form=box(wrap,'v66fit'),fitBar=bar(form);
  const train=btn(fitBar,T('訓練並比較四個模型','Fit and compare all four'),fit,'decode-fit');
  train.className='vhot';
  const abort=btn(fitBar,T('取消','Cancel'),()=>{job++;busy(false);message.textContent=T('已取消。','Cancelled.')},'decode-abort');
  const open=btn(fitBar,T('選擇目前 EEG','Use current EEG'),goLocal,'decode-local');
  const message=el(form,'p');message.setAttribute('role','status');
  const progress=el(form,'progress');progress.max=1;
  const stats=box(wrap,'v66stats');
  function busy(value){
    training=value;abort.hidden=progress.hidden=!value;
    train.disabled=value||!ok;train.hidden=!ok;open.hidden=!!ok;
    for(const c of [dataset,model,play,connect,loadCSV])c.disabled=value;
    model.disabled=value||source==='novel';connect.disabled=value||!capable
  }
  function pictures(){
    picState.textContent=urls.size?T('本機縮圖 ','Local thumbnails ')+urls.size+'/200':
      T('目前顯示圖片名稱。選取 THINGS test_images 內的 200 張 JPG，即可看到對應縮圖。','Showing stimulus names. Add the 200 JPGs from THINGS test_images to display thumbnails.')
  }
  picture.onchange=()=>{
    const files=Array.from(picture.files);picture.value='';
    if(!files.length)return;
    const matches=new Map();
    for(const f of files){
      const m=f.name.match(/^stim-test(\d{3})_image\.jpg$/i);
      const id=m?+m[1]-1:names.indexOf(f.name.replace(/\.jpe?g$/i,''));
      if(id<0||id>=200||!/^image\/jpeg$/i.test(f.type)||f.size>4194304)continue;
      if(matches.has(id)){picState.textContent=T('有重複圖片編號。','Duplicate image ID.');return}
      matches.set(id,f)
    }
    if(!matches.size){picState.textContent=T('找不到符合的 THINGS 測試圖片。','No matching THINGS test images.');return}
    for(const [id,f] of matches){
      const prior=urls.get(id);
      if(owned.delete(prior))URL.revokeObjectURL(prior);
      const url=URL.createObjectURL(f);owned.add(url);urls.set(id,url)
    }
    pictures();draw()
  };
  function list(){
    if(source==='group')return ref.group[mode].map((row,y)=>({y,top:row.slice(0,5),rank:row[5]}));
    if(source==='single')return results[mode].playback;
    if(source==='mean')return results[mode].pooled;
    if(source==='novel')return results.new40.rows;
    return []
  }
  let rows=[];
  function draw(){
    if(disposed)return;
    slider.value=step;cards.replaceChildren();actual.replaceChildren();
    const liveMode=source==='stream';
    if(!liveMode)current=rows[step];
    const r=current;
    counter.textContent=liveMode?(r?T('脈衝樣本 ','Trigger sample ')+r.sample:T('等待訊號','Waiting for input')):
      (step+1)+' / '+rows.length+(source==='single'?'   ·   '+r.t.toFixed(3)+' s':'');
    if(!r){el(cards,'span',T('收到完整的刺激時窗後會列出前五名。','Top five will appear after a complete epoch.'),'v66empty');return}
    const known=!liveMode&&check.checked;
    r.top.forEach((id,i)=>{
      const card=box(cards,'v66choice'+(known&&id===r.y?' v66hit':''));
      const rank=box(card,'v66rank');el(rank,'b','#'+(i+1));el(rank,'span',num(id));
      if(urls.has(id)){
        const image=el(card,'img');image.alt=title(id);image.src=urls.get(id)
      }
      el(card,'b',title(id),'v66name');
      if(known&&id===r.y)el(card,'small',T('正確圖片','Target'))
    });
    if(known){
      el(actual,'span',T('實際呈現','Presented'));el(actual,'strong',num(r.y)+' · '+title(r.y));
      el(actual,'span',T('排名 ','Rank ')+r.rank+' / '+(source==='novel'?40:200),'v66pos')
    }else el(actual,'span',liveMode?T('即時輸入不含答案。','Live input has no answer key.'):T('答案已隱藏。','Answer hidden.'))
  }
  function stop(){clearInterval(player);player=null;play.textContent=T('播放','Play')}
  function move(d){stop();step=(step+d+rows.length)%rows.length;draw()}
  function toggle(){
    if(player){stop();return}
    pause();play.textContent=T('暫停','Pause');
    player=setInterval(()=>{
      if(disposed||document.hidden||!wrap.isConnected){stop();return}
      step=(step+1)%rows.length;draw()
    },source==='single'?500:1200)
  }
  check.onchange=draw;
  slider.oninput=()=>{stop();step=+slider.value;draw()};
  function exportRanks(){
    const header=['source','model','onset_s','true_id','rank','top1','top2','top3','top4','top5'];
    const values=rows.map(r=>[source,mode,r.t??'',r.y+1,r.rank,...r.top.map(i=>i+1)]);
    host.saveCSV([header,...values],'Vision-'+mode+'-'+source)
  }
  function disconnectStream(){
    serialID++;session?.stop();session=null;streaming=false;
    disconnect.disabled=true;connect.disabled=!capable||training;loadCSV.disabled=training;
    status.textContent=T('已停止接收。','Input stopped.');if(source==='stream'){current=null;draw()}
  }
  function stopAll(){stop();disconnectStream()}
  async function readSerial(){
    if(!capable||training||streaming)return;
    disconnectStream();const ticket=serialID;
    streaming=true;disconnect.disabled=false;connect.disabled=loadCSV.disabled=true;
    try{
      const port=await navigator.serial.requestPort();
      if(ticket!==serialID||disposed)return;
      session=VisionStream.session(port,streamReceiver(ticket));
      status.textContent=T('連線中…','Connecting…');await session.run();
      if(ticket===serialID)disconnectStream()
    }catch{
      if(ticket===serialID){disconnectStream();status.textContent=T('無法讀取序列埠，請確認裝置和權限。','Could not read port. Check device and permissions.')}
    }
  }
  function streamReceiver(ticket){
    const parser=VisionStream.parser((x,sample)=>{
      if(disposed||ticket!==serialID)return;
      current={...D.rank(results[mode].model(x)),sample};draw()
    });
    return text=>{
      if(disposed||ticket!==serialID)return;
      const s=parser.feed(text);
      status.textContent=T('樣本 ','Samples ')+s.seen+T(' · 完整刺激 ',' · Epochs ')+s.emitted+T(' · 異常或缺漏 ',' · Invalid or skipped ')+s.skipped
    }
  }
  csv.onchange=async()=>{
    const f=csv.files[0];csv.value='';if(!f||streaming||training)return;
    disconnectStream();const ticket=serialID;
    try{
      if(f.size>2097152)throw Error();
      const input=await f.text();
      if(disposed||ticket!==serialID)return;
      streamReceiver(ticket)(input+'\n')
    }catch{if(ticket===serialID)status.textContent=T('請選擇 2 MiB 以內、格式正確的文字檔。','Use a properly formatted file of at most 2 MiB.')}
  };
  function scores(){
    stats.replaceChildren();
    const group=source==='group',all=group?ref.mean.post:results;
    el(stats,'strong',group?T('10 人各自測試後取平均 · 200 選 1','Mean of 10 individual evaluations · 200 candidates'):T('本機測試 · 200 選 1','Local test · 200 candidates'));
    const table=el(box(stats,'v62table'),'table'),hr=el(table,'tr');
    const labels=[T('方法','Method'),T('單次','Single')+' Top 1',T('單次','Single')+' Top 5',T('重複','Repeat')+' Top 1',T('重複','Repeat')+' Top 5'];
    if(group)labels.push(T('刺激前單次','Pre · single'),T('刺激前重複','Pre · repeat'));
    labels.forEach(s=>el(hr,'th',s));
    for(const [k,title] of algos){
      const r=all[k],tr=el(table,'tr');el(tr,'th',title);
      if(k===mode)tr.className='v66selected';
      const values=[r.single.top1,r.single.top5,r.repeat.top1,r.repeat.top5];
      if(group)values.push(ref.mean.pre[k].single.top1,ref.mean.pre[k].repeat.top1);
      values.forEach(v=>el(tr,'td',pct(v)))
    }
    note(stats,T('前半場校正，後半場評分。單次逐筆判斷，重複欄依相同圖片合併，無法當作即時準確率。200 選 1 的機率為 0.5%。','First half for calibration, second half for testing. Repeats pool presentations by known image ID and cannot measure live performance. Top 1 chance is 0.5%.'));
    const n=all.new40;
    el(stats,'strong',T('同人新圖 · EEG → CLIP · 40 選 1','Same person, unseen images · EEG → CLIP · 40 candidates'));
    note(stats,'Top 1 '+pct(n.top1)+'   ·   Top 5 '+pct(n.top5)+(group?T('   ·   刺激前 Top 1 ','   ·   Pre-onset top 1 ')+pct(ref.mean.pre.new40.top1):'')+T('   ·   機率 2.50%','   ·   Chance 2.50%'));
    note(stats,T('五折各用 160 張圖訓練，另外 40 張只作候選與測試。每張圖平均重複反應。這裡只在固定圖片集內排序。','Each fold fits on 160 images and ranks the remaining 40 from repeat averages. Predictions are restricted to a fixed candidate set.'));
    btn(bar(stats),T('匯出模型比較','Export comparison'),()=>{
      const csv=[['source','condition','model','task','candidates','top1','top5','mean_rank','n_per_subject']];
      for(const [name,a] of group?[['post',all],['pre',ref.mean.pre]]:[['post',all]]){
        for(const k of D.modes)for(const key of ['single','repeat']){
          const r=a[k][key];csv.push([group?'study':'local',name,k,key,200,r.top1,r.top5,r.meanRank,r.n])
        }
        const v=a.new40;csv.push([group?'study':'local',name,'clip','new40',40,v.top1,v.top5,v.meanRank,v.n])
      }
      host.saveCSV(csv,'Vision-models')
    },'decode-compare')
  }
  function refresh(){
    if(source==='novel')mode='clip';
    model.value=mode;model.disabled=source==='novel'||training;
    badge.textContent=source==='group'?T('公開資料 · 合併排名','Public · pooled ranks'):source==='stream'?T('本機 · 即時輸入','Local · live input'):T('本機 · 離線評估','Local · offline evaluation');
    actions.hidden=reveal.hidden=source==='stream';live.hidden=source!=='stream';jump.hidden=source!=='single';
    rows=list();slider.max=Math.max(0,rows.length-1);
    if(step>=rows.length)step=0;
    help.textContent={
      group:T('合併 10 人各自的排名，依平均名次列出前五名。下表顯示個別受試者的平均正確率，與合併展示分開計算。','Top five by mean rank across ten people. The table below averages individual accuracy separately.'),
      single:T('後半場的單次預測，每 0.5 秒回放一筆。刺激時間以原始 EEG 時鐘標示。','One held-out trial every 0.5 seconds. Timestamps follow the original EEG clock.'),
      mean:T('同圖重複呈現後的排名。順序依圖片編號。','Rankings after pooling repeats, ordered by image ID.'),
      novel:T('五折新圖結果。每一筆只比較該折的 40 張候選圖片。','Each held-out image competes only against its fold of 40 candidates.'),
      stream:T('先以同一人的記錄校正。刺激後 180 ms 收齊樣本後更新排名。裝置與瀏覽器可能帶來額外延遲。','Use the same person as calibration. Ranks update after collecting 180 ms of post-onset samples. Device and browser latency are additional.')
    }[source];
    draw();scores()
  }
  function fit(){
    if(training||!ok)return;
    stopAll();pause();busy(true);progress.value=0;
    const token=++job,all={},order=[...D.modes,'new40'];
    let it,k=0;
    try{
      const data=D.split(local.p.epochs),g=D.gram(VisualEEG.unpack(VisionReference.clip));
      function tick(){
        if(token!==job||disposed)return;
        try{
          const before=performance.now();
          do{
            const key=order[k];
            if(!it)it=key==='new40'?D.novel(data,g):D.evaluate(key,data,g);
            const s=it.next();
            if(!s.done){
              progress.value=(k+s.value.fraction)/order.length;
              message.textContent=(titles[key]||T('新圖五折','Unseen images'))+' · '+Math.floor(s.value.fraction*100)+'%';
            }else{
              all[key]=s.value;delete all[key].scores;
              it=null;k++;
              if(k===order.length){
                local.models=results=all;source='single';mode='eegnet';step=0;
                busy(false);buildMenu();refresh();
                message.textContent=T('本機校正完成。訓練 ','Calibration complete. Train ')+data.train.length+T(' 筆，測試 ',' · Test ')+data.test.length;
                return
              }
            }
          }while(performance.now()-before<16);
          requestAnimationFrame(tick)
        }catch{failed()}
      }
      tick()
    }catch{failed()}
    function failed(){
      busy(false);
      message.textContent=T('無法校正。請確認兩半都有完整 200 張圖、17 個後側電極且訊號有變化。','Cannot calibrate. Check both halves for 200 images, 17 posterior electrodes and non-flat signals.')
    }
  }
  function visibility(){if(document.hidden)stopAll()}
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',stopAll);
  stop();pictures();busy(false);refresh();
  message.textContent=ok?(results?T('已載入本機模型。','Local models ready.'):T('可在本機訓練，同時產生逐次與新圖結果。','Train locally for trial replay and held-out image results.')):
    T('要用自己的記錄，請先在頁首載入 THINGS 測試 BDF，再於「目前 EEG」選同場 events.tsv。','For your own data, load a THINGS test BDF in the header, then select its events.tsv under Current EEG.');
  return ()=>{
    if(disposed)return;
    disposed=true;job++;stopAll();document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('pagehide',stopAll);
    for(const url of owned)URL.revokeObjectURL(url);
    owned.clear()
  }
}
