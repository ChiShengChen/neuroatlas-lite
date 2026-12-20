
function createVisionDesk({T,el,box,bar,btn,note,sel,host,E,ctx,text,line,lim,fmt,pause,seek,openPhotos}){
  const V=VisualEEG,ref=VisionReference,pct=x=>Number.isFinite(x)?(100*x).toFixed(2)+'%':'—',noop=()=>{};
  let pane,body,record,plan,page='reference',local,cohort,redraw=noop,halt=noop,serial=0;
  const groups=()=>[T('動物','Animals'),T('食物','Food'),T('交通工具','Vehicles'),T('穿戴','Clothing')];
  const avg=(rows,key)=>rows.reduce((a,r)=>a+r[key],0)/rows.length;
  function cancel(){serial++;halt();halt=noop;redraw=noop}
  function reset(){cancel();local=null;cohort=null;page='reference';plan=null;record=null}
  function attach(parent,file,photos){
    const expanded=pane?.open;
    cancel();
    if(file!==record||photos!==plan){
      if(file!==record)cohort=null;
      local=null;record=file;plan=photos;
      page=photos||(expanded&&!file.sample)?'local':'reference'
    }
    pane=el(parent,'details','','v62');pane.open=!!expanded;
    el(pane,'summary',T('視覺解碼與動態頭皮圖','Visual decoding & scalp dynamics')+' · V66');
    body=box(pane,'v62body');
    const attached=pane;
    pane.ontoggle=()=>{
      if(pane!==attached||!pane.isConnected)return;
      if(!pane.open){cancel();body.replaceChildren()}
      else if(!body.firstChild)render()
    };
    if(pane.open)render()
  }
  function decode(){if(!pane)return;page='decode';pane.open=true;render();pane.scrollIntoView({block:'start'})}
  function reveal(){
    if(!pane)return;pane.open=true;if(!body.firstChild)render();pane.scrollIntoView({block:'start'})
  }
  function card(p,key,value,sub){
    const c=box(p,'mmScore');el(c,'span',key);el(c,'b',value);el(c,'small',sub)
  }
  function matrix(p,data){
    const g=groups(),wrap=box(p,'v62table'),t=el(wrap,'table');
    el(t,'caption',T('混淆矩陣 · 列為真實類別，欄為預測類別','Confusion matrix · true rows, predicted columns'));
    const hr=el(t,'tr');for(const k of ['',...g])el(hr,'th',k);
    data.forEach((a,i)=>{
      const r=el(t,'tr');el(r,'th',g[i]);
      const sum=a.reduce((x,y)=>x+y,0);
      a.forEach((v,j)=>{
        const cell=el(r,'td',String(v));cell.style.backgroundColor='rgba('+(i===j?'37,196,176':'87,128,178')+','+(.07+.62*v/(sum||1))+')'
      })
    })
  }
  function results(p,rows){
    const titles=[T('受試者','Subject'),T('同圖 Top 1','Image top 1'),T('同圖 Top 5','Image top 5'),T('刺激前','Pre-onset'),T('新圖四類','4 new-image classes'),T('四類刺激前','4-class pre')];
    const keys=['across','across5','acrossPre','category','categoryPre'];
    if(rows[0].single!==undefined){
      titles.push(T('同人單次','Single trial'),T('同人平均','Repeat mean'),T('同人平均刺激前','Repeat mean pre'),'CLIP ρ');
      keys.push('single','within','withinPre','fullPrecisionRho')
    }
    const g=box(p,'v62table'),t=el(g,'table'),hdr=el(t,'tr');
    titles.forEach(s=>el(hdr,'th',s));
    for(const r of rows){const tr=el(t,'tr');el(tr,'th',r.subject);keys.forEach(k=>el(tr,'td',k==='fullPrecisionRho'?fmt(r[k],4):pct(r[k])))}
    btn(bar(p),T('匯出跨人結果','Export subject results'),()=>host.saveCSV([['subject',...keys],...rows.map(r=>[r.subject,...keys.map(k=>r[k])])],'Vision-LOSO'),'vision-scores')
  }
  function describe(p){
    note(p,groups().join(' · '));
    note(p,T('每次保留一人，其他人建立範本。同圖測試保留相同 200 張圖，四類測試另保留未見的圖片。每類 12 張，分四折，每折預測每類 3 張。','Hold out one person at a time. Image matching uses the same 200 stimuli. The four-class task also holds out pictures, testing 3 of 12 per class in each of four folds.'))
  }
  function benchmark(){
    const r=ref.mean;
    el(body,'strong',T('公開實驗 · THINGS-EEG2，10 人，40,560 次呈現','Public experiment · THINGS-EEG2, 10 people, 40,560 presentations'),'v62label');
    note(body,T('下方是預先計算的公開資料。要分析自己的記錄，請選「目前 EEG」。','These are precomputed public results. Choose Current EEG for your recording.'));
    const grid=box(body,'mmScores');
    card(grid,T('同人單次','Single trial'),pct(r.single),T('200 選 1 · 機率 0.5%','1 of 200 · chance 0.5%'));
    card(grid,T('同人重複平均','Repeat average'),pct(r.within),T('跨前後半場','First to second half'));
    card(grid,T('新人同圖','New person'),pct(r.across),T('200 張已見圖片','200 familiar images'));
    card(grid,T('新人新圖','New person & image'),pct(r.category),T('4 類 · 機率 25%','4 classes · chance 25%'));
    note(body,T('刺激前對照依序為 ','Pre-onset controls in the same order ')+[r.singlePre,r.withinPre,r.acrossPre,r.categoryPre].map(pct).join(' · '));
    scalp(body,ref,true);
    const a=box(body,'mmCard');
    el(a,'strong',T('表徵相似度 · EEG 與 CLIP','Representational similarity · EEG and CLIP'));
    note(a,T('比較每兩張圖片的距離排名，共 19,900 對。數值為每人的 Spearman ρ 再取平均。','Average within-person Spearman ρ over 19,900 image pairs, comparing the rank order of distances.'));
    for(const [label,v] of [['CLIP ViT-B/32',r.fullPrecisionRho],[T('像素 · 8 × 8','Pixels · 8 × 8'),r.pixelRho],[T('刺激前 EEG × CLIP','Pre-onset EEG × CLIP'),r.rhoPre]]){
      const tr=box(a,'v62rule');el(tr,'span',label);const track=box(tr,'v62track');box(track,'v62fill').style.width=Math.min(100,1000*Math.abs(v))+'%';el(tr,'b',fmt(v,4))
    }
    note(a,T('條長上限為 0.10。CLIP 對應微弱，圖片編號置換 p = 0.001。相似度無法證明語意解碼。','Bar maximum 0.10. CLIP association is small, image permutation p = 0.001. Similarity cannot establish semantic decoding.'));
    const details=el(body,'details');el(details,'summary',T('逐人結果與分類錯誤','Individual results and classification errors'));
    describe(details);results(details,ref.bySubject);matrix(details,ref.confusion);
    note(details,T('各類答對次數 · 每類 120 次','Correct per class · 120 trials each')+'　'+groups().map((g,i)=>g+' '+ref.confusion[i][i]).join(' · '));
    note(details,T('四類置換 p = 0.062，尚無足夠證據支持跨人新圖分類。48 張圖片採人工分組。','Four-class permutation p = 0.062. Evidence for new-image classification is inconclusive. Groups were manually defined for 48 pictures.'));
    note(body,T('60–180 ms，17 個後側電極。四類結果仍不確定（p = 0.062）。','60–180 ms, 17 posterior electrodes. Four-class results remain uncertain (p = 0.062).'))
  }
  function scalp(p,data,group){
    const {names,frames}=data,xy=names.map(n=>Records.xy(n));
    let frame=22,idx=Math.max(0,names.findIndex(n=>Records.key(n)==='OZ')),timer=null;
    const shell=box(p,'v62plot'),map=box(shell,'v62map'),info=box(shell,'v62trace');
    const canvas=el(map,'canvas'),legend=box(map,'v62legend'),extent=Math.max(.01,...frames.flat().map(Math.abs));
    canvas.setAttribute('aria-label',T('頭皮電位分布','Scalp potentials'));
    el(legend,'span','−'+fmt(extent,2));box(legend,'v62gradient');el(legend,'span','+'+fmt(extent,2)+' µV');
    el(info,'strong',group?T('10 人平均 · 刺激鎖定','10-person mean · stimulus locked'):T('本機平均 · ','Local mean · ')+data.n+T(' 個時窗',' epochs'));
    const title=bar(info),time=el(title,'output','','v62time'),amplitude=el(title,'output');
    const chart=el(info,'canvas');chart.setAttribute('aria-label',T('電位隨時間變化','Voltage over time'));
    const slider=el(info,'input');slider.type='range';slider.min=0;slider.max=49;slider.step=1;
    slider.setAttribute('aria-label',T('時間窗，10 毫秒一步','Window in 10 ms steps'));
    const transport=bar(info),play=btn(transport,'',()=>timer?stop():start(),'vision-play');
    sel(transport,T('電極','Sensor'),names.map((n,i)=>[i,n]),idx,v=>{idx=+v;draw()},'vision-channel');
    btn(transport,T('匯出電位','Export voltages'),()=>host.saveCSV([['start_ms','end_ms',...names],...frames.map((r,j)=>[j*10-100,j*10-90,...r])],group?'Vision-group':'Vision-local'),'vision-map');
    note(info,T('點電極切換波形，拖曳時間軸或播放。以刺激前 80 ms 為基線。顏色為頭皮電位插值，無法定位腦內來源。相鄰圖片反應可能重疊。','Select a sensor or scrub time. Baseline is the preceding 80 ms. Interpolated scalp voltage cannot localize brain sources. Nearby responses may overlap.'));
    const dim=101,raster=document.createElement('canvas');raster.width=raster.height=dim;
    const rc=raster.getContext('2d'),pixels=rc.createImageData(dim,dim),weights=new Float32Array(dim*dim*xy.length);
    const mask=[];
    // Fixed geometry and color scale for the entire recording.
    for(let i=0;i<dim*dim;i++){
      const x=(i%dim-50)/50,y=(Math.floor(i/dim)-50)/50;
      if(x*x+y*y>1)continue;
      let total=0;const base=i*xy.length;
      for(let k=0;k<xy.length;k++){
        const w=1/((x-xy[k][0])**2+(y-xy[k][1])**2+.002)**1.55;
        total+=w;weights[base+k]=w
      }
      for(let k=0;k<xy.length;k++)weights[base+k]/=total;
      mask.push(i)
    }
    let center;
    function draw(){
      if(!pane.open||!canvas.isConnected)return;
      slider.value=frame;time.textContent=(frame*10-100)+' – '+(frame*10-90)+' ms';
      amplitude.textContent=names[idx]+'   '+fmt(frames[frame][idx],2)+' µV';
      const g=ctx(canvas),z=ctx(chart);if(!g||!z)return;
      const {c,w,h}=g,r=Math.min(w,h)*.408,cx=w/2,cy=h*.52;
      center=[cx,cy,r,w,h];
      for(const i of mask){
        let val=0;for(let k=0;k<xy.length;k++)val+=weights[i*xy.length+k]*frames[frame][k];
        const a=Math.sqrt(Math.min(1,Math.abs(val)/extent)),rgb=val<0?[64,159,255]:[255,123,75],b=i*4;
        pixels.data[b]=25+a*(rgb[0]-25);pixels.data[b+1]=39+a*(rgb[1]-39);pixels.data[b+2]=60+a*(rgb[2]-60);pixels.data[b+3]=255
      }
      rc.putImageData(pixels,0,0);c.drawImage(raster,cx-r,cy-r,2*r,2*r);
      c.strokeStyle='#c6d8e8';c.lineWidth=1.5;c.beginPath();c.arc(cx,cy,r,0,2*Math.PI);c.stroke();
      c.beginPath();c.moveTo(cx-r*.11,cy-r);c.lineTo(cx,cy-r*1.14);c.lineTo(cx+r*.11,cy-r);c.stroke();
      for(const side of [-1,1]){
        c.beginPath();c.ellipse(cx+side*r,cy,.074*r,.18*r,0,0,2*Math.PI);c.stroke()
      }
      xy.forEach(([x,y],i)=>{
        c.beginPath();c.arc(cx+r*x,cy+r*y,i===idx?5:2.2,0,2*Math.PI);
        c.fillStyle=i===idx?'#ffea92':'#efeff0';c.fill();c.strokeStyle='#172337';c.stroke();
        if(i===idx||['FZ','CZ','OZ','T7','T8'].includes(Records.key(names[i])))text(c,names[i],cx+r*x,cy+r*y-11,'#fff','center',12)
      });
      const X=j=>10+(z.w-20)*j/50,Y=v=>z.h/2-v/extent*(z.h/2-23);
      line(z.c,10,Y(0),z.w-10,Y(0),'#39516a');line(z.c,X(10),9,X(10),z.h-18,'#899aac');
      z.c.beginPath();frames.forEach((row,j)=>z.c.lineTo(X(j+.5),Y(row[idx])));z.c.strokeStyle='#65ead7';z.c.lineWidth=2;z.c.stroke();
      line(z.c,X(frame+.5),9,X(frame+.5),z.h-18,'#ffdf89',1.4);
      for(const j of [0,10,30,50])text(z.c,(10*j-100)+'',X(j),z.h-8,'#adbed2',j===0?'left':j===50?'right':'center');
      text(z.c,'±'+fmt(extent,2)+' µV',z.w-9,9,'#b5d8df','right')
    }
    function stop(){clearInterval(timer);timer=null;play.textContent=T('播放','Play')}
    function start(){stop();play.textContent=T('暫停','Pause');timer=setInterval(()=>{
      if(document.hidden||!pane.open||!canvas.isConnected){stop();return}
      frame=(frame+1)%50;draw()
    },110)}
    slider.oninput=()=>{stop();frame=+slider.value;draw()};
    chart.onclick=e=>{stop();frame=lim(Math.floor((e.clientX-chart.getBoundingClientRect().left-10)*50/(chart.clientWidth-20)),0,49);draw()};
    canvas.onclick=e=>{
      if(!center)return;
      const [x,y,r]=center,rect=canvas.getBoundingClientRect(),dx=(e.clientX-rect.left-x)/r,dy=(e.clientY-rect.top-y)/r;
      const d=xy.map(([a,b])=>(a-dx)**2+(b-dy)**2);
      if(Math.min(...d)>.09)return;
      idx=d.indexOf(Math.min(...d));transport.querySelector('select').value=idx;draw()
    };
    halt=stop;stop();redraw=draw;requestAnimationFrame(draw)
  }
  function analysis(){
    const row=bar(body);
    btn(row,T('配對圖片與時間','Match images & times'),openPhotos,'vision-pair');
    const input=el(row,'input');input.type='file';input.accept='.tsv';input.hidden=true;input.dataset.mm='vision-tsv';
    const pick=btn(row,T('只讀 THINGS 事件表','THINGS events only'),()=>input.click(),'vision-events');
    const run=btn(row,T('分析本機 EEG','Analyze local EEG'),()=>compute(plan),'vision-run');
    run.disabled=!plan;pick.disabled=!!record.sample;
    const state=el(body,'p','','v62state');state.setAttribute('role','status');
    if(record.sample)state.textContent=T('主檔為合成示範。先從頁首載入 EEG，再選同場的事件表。','Synthetic EEG. Load a recording from the header, then its events.');
    else state.textContent=plan?T('可分析已配對的圖片。','Matched images ready.'):T('先選 EEG 的事件表。THINGS-EEG2 測試集只需同場 BDF 和 events.tsv，無需圖片。','Choose the event table for this EEG. THINGS-EEG2 test runs need only the matching BDF and events.tsv.');
    input.onchange=async()=>{
      const f=input.files[0];input.value='';if(!f)return;
      const ticket=++serial;
      try{
        if(f.size>4194304||record.sample)throw Error();
        const src=await f.text();if(ticket!==serial)return;
        const base=s=>s?.match(/sub-\d+_ses-\d+_task-test/i)?.[0]?.toLowerCase();
        if(base(record.name)&&base(f.name)&&base(record.name)!==base(f.name))throw Error();
        const q=E.imagePlan(src,Array.from({length:200},(_,i)=>({name:'stim-test'+String(i+1).padStart(3,'0')+'_image.jpg'})),record);
        if(!q.things||!q.checked||q.used.length!==200)throw Error();
        compute(q)
      }catch{
        state.textContent=T('請核對 THINGS 測試場次、200 張圖片編號和 BDF 內的標記。','Check the THINGS test session, all 200 image IDs and the BDF markers.')+(local?T('下方仍是前次結果。',' Previous results shown below.'):'')
      }
    };
    function compute(source){
      if(!source)return;
      pause();halt();const token=++serial,iter=V.extract(record,source,Records,!!source.checked&&!record.sample);
      run.disabled=pick.disabled=true;
      function tick(){
        if(token!==serial)return;
        try{
          const next=iter.next();
          if(!next.done){state.textContent=T('分析中 ','Analyzing ')+pct(next.value);requestAnimationFrame(tick);return}
          const p=next.value;
          let matched,assoc;
          try{matched=V.within(p)}catch{}
          if(p.complete)try{assoc=V.rsa(p,V.unpack(ref.clip))}catch{}
          delete p.trials;
          local={p,matched,assoc,eligible:!!(p.complete&&source.checked&&p.epochs.length&&matched?.ids.length===200),things:source.things,checked:source.checked,tsv:source!==plan};
          render()
        }catch{
          run.disabled=!plan;pick.disabled=!!record.sample;
          state.textContent=T('無法分析。需要至少 100 Hz、3 個已知位置與完整時窗。','Need at least 100 Hz, three positioned electrodes and complete epochs.')
        }
      }
      tick()
    }
    if(!local)return;
    const {p,matched,assoc,checked,tsv}=local;
    state.textContent=(tsv?T('僅用事件表','Events only'):T('圖片配對','Matched images'))+' · '+p.n+T(' 個有效時窗，',' valid epochs, ')+p.posterior+T(' 個後側電極',' posterior sensors')+' · '+(checked?checked+T(' 個 EEG 標記一致',' EEG markers matched'):T('未核對觸發','Triggers unverified'));
    if(local.eligible)btn(bar(body),T('訓練模型與回放排名','Train models & replay'),decode,'vision-train').className='vhot';
    if(record.sample)note(body,T('合成 EEG 僅供測試。','Synthetic EEG for practice only.'));
    if(matched){
      const {post,pre,ids}=matched,grid=box(body,'mmScores');
      card(grid,'Top 1',pct(post.top1),ids.length+T(' 選 1',' candidates'));
      card(grid,'Top 5',ids.length>=5?pct(post.top5):'—',T('重複平均','Repeat averages'));
      card(grid,T('刺激前 Top 1','Pre-onset top 1'),pct(pre.top1),T('機率 ','Chance ')+pct(1/ids.length));
      card(grid,'CLIP ρ',assoc?fmt(assoc.post,4):'—',assoc?T('刺激前 ','Pre ')+fmt(assoc.pre,4):T('限完整測試集','Full test set only'));
      note(body,T('依時間切成兩半，前半建範本，後半按圖片平均後比對。只計兩半都出現的圖片。剔除跨界時窗數 ','Train on first-half averages and identify second-half image averages. Only repeated IDs count. Excluded boundary windows ')+p.gap);
      if(matched.single)note(body,T('同一測試時段逐次辨識 Top 1 ','Single-trial top 1 in the same test half ')+pct(matched.single.post)+' · '+T('刺激前 ','pre ')+pct(matched.single.pre)+' · n = '+matched.single.n);
      const actions=bar(body);
      btn(actions,T('匯出每張預測','Export predictions'),()=>host.saveCSV([['truth','top_match','ties','rank','top1_credit','pre_rank'],...post.rows.map((r,i)=>[ids[i],r.ties===1?ids[r.guess]:'',r.ties,r.rank,r.top1,pre.rows[i].rank])],'Vision-retrieval'),'vision-pred');
      if(assoc)btn(actions,T('匯出 19,900 組距離','Export 19,900 distances'),()=>{
        const refD=V.unpack(ref.clip),csv=[['image_id_1','image_id_2','EEG_cosine_distance','CLIP_cosine_distance']];
        let z=0;for(let i=1;i<=200;i++)for(let j=i+1;j<=200;j++)csv.push([i,j,assoc.d[z],refD[z++]/32767.5]);
        host.saveCSV(csv,'Vision-RSA')
      },'vision-rsa');
    }else note(body,T('無可用的重複圖片分類。需要兩半都有至少兩種圖片、至少 3 個後側電極，且波形有變化。','No valid repeat classification. Both halves need two common images, three posterior sensors and non-flat responses.'));
    if(!matched&&assoc)note(body,'CLIP ρ '+fmt(assoc.post,4)+' · '+T('刺激前 ','Pre ')+fmt(assoc.pre,4));
    if(!assoc)note(body,T('CLIP 需 THINGS 測試集 200 張圖和完整 17 個後側電極。','CLIP requires 200 THINGS test IDs and all 17 posterior sensors.'));
    if(p.complete&&!record.sample&&checked){
      const form=bar(body),label=el(form,'label',T('受試者代號','Subject code')),code=el(label,'input');
      code.type='text';code.maxLength=32;code.placeholder='S01';code.dataset.mm='vision-code';
      code.value=record.name?.match(/sub-\d+/i)?.[0]||'';
      btn(form,T('匯出個人特徵 JSON','Export subject JSON'),()=>{
        try{
          const data=V.profile(p,code.value.trim());
          host.download(new Blob([JSON.stringify(data)],{type:'application/json'}),'Vision-'+data.subject+'.json')
        }catch{state.textContent=T('請填 1–32 個英數字、底線或連字號。','Use 1–32 letters, digits, underscores or hyphens.')}
      },'vision-profile');
      note(body,T('每人匯出一份供跨人驗證。檔案含受試者代號與 EEG 平均特徵，請妥善保管。','Export one profile per person. Keep these coded EEG feature files private.'))
    }
    scalp(body,p,false)
  }
  function compare(){
    describe(body);
    note(body,T('選取 2–20 份由「目前 EEG」匯出的 JSON。每人只放一份。程式會檢查重複代號和相同特徵，無法確認真實身分。','Select 2–20 JSON profiles exported from Current EEG, one per person. Duplicate codes or identical features are rejected. Identity cannot be independently verified.'));
    const line=bar(body),input=el(line,'input');input.type='file';input.accept='.json';input.multiple=true;input.hidden=true;
    input.dataset.mm='vision-json';
    const pick=btn(line,T('選取特徵檔','Choose profiles'),()=>input.click(),'vision-profiles');
    const state=el(body,'p');state.setAttribute('role','status');
    input.onchange=async()=>{
      const files=Array.from(input.files);input.value='';const ticket=++serial;pick.disabled=true;
      try{
        if(files.length<2||files.length>20||files.some(f=>f.size>1800000))throw Error();
        state.textContent=T('逐人保留測試中…','Evaluating each held-out person…');
        const data=await Promise.all(files.map(async f=>JSON.parse(await f.text())));
        if(ticket!==serial)return;
        const folds=V.cohort(data);
        cohort=folds.map(x=>({subject:x.subject,across:x.post.image.top1,across5:x.post.image.top5,acrossPre:x.pre.image.top1,category:x.post.category.top1,categoryPre:x.pre.category.top1}));
        render()
      }catch{state.textContent=T('請檢查格式、重複受試者及檔案數。舊結果保留。','Check format, duplicate subjects and file count. Previous results retained.')}
      finally{pick.disabled=false}
    };
    if(cohort){
      btn(line,T('清除','Clear'),()=>{cohort=null;render()},'vision-forget');
      const cards=box(body,'mmScores');
      for(const [key,title] of [['across','Top 1'],['across5','Top 5'],['category',T('新圖四類','Four classes')],['categoryPre',T('四類刺激前','Four classes · pre')]])card(cards,title,pct(avg(cohort,key)),cohort.length+T(' 人平均',' people'));
      results(body,cohort)
    }
  }
  function render(){
    cancel();body.replaceChildren();
    const nav=bar(body);
    for(const [key,label] of [['decode',T('模型與排名','Models & ranking')],['reference',T('公開實驗','Public study')],['local',T('目前 EEG','Current EEG')],['cohort',T('跨人驗證','Across people')]]){
      const button=btn(nav,label,()=>{page=key;render()},'vision-'+key);
      button.setAttribute('aria-pressed',String(page===key));if(page===key)button.className='vhot'
    }
    if(page==='decode')halt=mountDecodeLab({body,local,plan,T,el,box,bar,btn,sel,note,pct,host,pause,names:E.testNames,seek,
      goLocal:()=>{page='local';render()}});
    else if(page==='reference')benchmark();else if(page==='local')analysis();else compare()
  }
  return {attach,reveal,decode,cancel,reset,resize:()=>redraw()}
}
