/* Representation comparison: identical trials, folds and classifier for every method.
   Computes on the page in short steps, without a worker. Trial preparation is shared with CEBRA-Time. */
'use strict';
function createCompareUI({state,saveCSV,pause,load,button,cebra}){
  const T=(zh,en)=>document.documentElement.lang==='en'?en:zh;
  const palette=['#56b4e9','#e69f00','#2fc79a','#e58bbd','#f0e442','#9d8cff','#d55e00','#b8c4d0'];
  const names=()=>({power:T('頻帶功率（基準）','Band power (baseline)'),tangent:T('黎曼切空間','Riemannian tangent space'),
    pca:T('PCA · 時間窗','PCA · time windows'),umap:T('UMAP · 頻帶功率','UMAP · band power'),cebra:'CEBRA-Time',untrained:T('CEBRA 未訓練（對照）','CEBRA untrained (control)')});
  const refs=[['Barachant et al. (2012). Multiclass brain–computer interface classification by Riemannian geometry. IEEE TBME 59, 920–928.','doi:10.1109/TBME.2011.2172210'],
    ['pyRiemann','github.com/pyRiemann/pyRiemann'],
    ['Schneider, Lee & Mathis (2023). CEBRA. Nature 617, 360–368.','doi:10.1038/s41586-023-06031-6'],
    ['McInnes, Healy & Melville (2018). UMAP. arXiv:1802.03426.','']];
  const el=(p,tag,text='',cls='')=>{const n=document.createElement(tag);if(cls)n.className=cls;n.textContent=text;p?.append(n);return n};
  const pct=v=>(100*v).toFixed(1)+'%';
  const pop=el(document.body,'dialog');pop.id='repCompare';pop.dataset.verbatim='';pop.setAttribute('aria-label','Representation comparison');
  const entry=button('',()=>open());entry.id='compareEntry';entry.dataset.verbatim='';
  const rename=()=>{entry.textContent=T('表徵比較','Compare representations')};rename();
  (document.querySelector('.djbar')||document.querySelector('main')).append(entry);
  let cfg,record=null,ticket=0,running=false,message='',rows=[],meta=null,status=null,go=null,view={yaw:.6,pitch:.35},redraw=()=>{};
  const tell=text=>{message=text;if(status)status.textContent=text};
  function stop(text=''){ticket++;running=false;message=text}
  function defaults(rec){return {...cebra.defaults(rec),scope:'events',from:.5,to:4,band:'mi',steps:300,dims:3,methods:new Set(Compare.METHODS)}}
  function reason(code){
    return {classes:T('至少選兩類事件。','Select at least two classes.'),trials:T('每類至少要有 5 個完整試次。','Each class needs at least 5 complete trials.'),
      short:T('試次太短，放不下 CEBRA 的編碼窗。','Trials are too short for the CEBRA window.'),methods:T('至少選一種表徵。','Select at least one representation.'),
      diverged:T('CEBRA 訓練發散。','CEBRA training diverged.'),finite:T('訊號含有無效數值。','The signal contains invalid values.')}[code]||code;
  }
  function start(){
    pause();stop();rows=[];const s=state(),mine=ticket;
    try{
      if(!cfg.methods.size)throw Error('methods');
      const input=cebra.prepare(cfg,s),labels=input.segments.map(v=>v.label),offset=Math.max(1,Math.round(.064*input.fs));
      const options={methods:Compare.METHODS.filter(m=>cfg.methods.has(m)),fs:input.fs,steps:cfg.steps,dims:cfg.dims,offset};
      meta={labels,starts:input.segments.map(v=>v.start),classes:[...new Set(labels)],trials:labels.length,found:input.found,channels:input.names.length,fs:input.fs,
        band:cfg.band==='mi'?'8-30 Hz':cfg.band==='broad'?'1-40 Hz':'signal settings',from:cfg.from,to:cfg.to,steps:cfg.steps,dims:cfg.dims,sample:!!s.file.sample,todo:options.methods.length};
      const segments=input.segments.map(v=>({rows:v.rows}));
      running=true;tell(T('準備中…','Preparing…'));render();
      const receive=v=>{
        if(mine!==ticket)return;
        if(v.error){stop(reason(v.error));render();return}
        if(v.done){stop(T('完成','Done'));render();return}
        if(v.result){rows.push(v.result);render();return}
        tell(names()[v.method]+' · '+T('第 ','fold ')+(v.fold+1)+' / '+v.folds+T(' 折','')+(v.part?' · '+Math.round(100*v.part)+'%':''));
      };
      setTimeout(()=>{
        const job=Compare.evaluate(segments,labels,options);
        const loop=()=>{
          if(mine!==ticket)return;
          try{const n=job.next();if(n.done){receive({done:true});return}receive(n.value);setTimeout(loop,0)}catch(e){receive({error:e.message})}
        };loop();
      },30);
    }catch(e){stop(reason(e.message));render()}
  }
  function scatter(canvas,r){
    const w=canvas.clientWidth,h=230;if(!w)return;
    const q=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*q);canvas.height=Math.round(h*q);
    const g=canvas.getContext('2d');g.setTransform(q,0,0,q,0,0);g.fillStyle='#0b1621';g.fillRect(0,0,w,h);
    const P=r.view.points,test=new Set(r.view.test),mid=[0,1,2].map(k=>P.reduce((s,p)=>s+p[k],0)/P.length);
    const radii=P.map(p=>Math.hypot(...p.map((v,k)=>v-mid[k]))).sort((a,b)=>a-b),R=radii[Math.floor(.98*(radii.length-1))]||1,z=Math.min(w,h)*.44/R;
    const cy=Math.cos(view.yaw),sy=Math.sin(view.yaw),cp=Math.cos(view.pitch),sp=Math.sin(view.pitch);
    P.map((p,i)=>{const [x,y,d]=p.map((v,k)=>v-mid[k]),b=-sy*x+cy*d;return [i,w/2+z*(cy*x+sy*d),h/2-z*(cp*y-sp*b),sp*y+cp*b]}).sort((a,b)=>a[3]-b[3]).forEach(([i,x,y])=>{
      g.strokeStyle=g.fillStyle=palette[meta.classes.indexOf(meta.labels[i])%palette.length];
      g.beginPath();g.arc(x,y,test.has(i)?4:2.6,0,7);
      if(test.has(i)){g.globalAlpha=.95;g.fill()}else{g.globalAlpha=.5;g.lineWidth=1;g.stroke()}
    });
    g.globalAlpha=1;
  }
  function open(){
    const s=state();if(!s.file)return;pause();
    if(s.file!==record){stop();rows=[];meta=null;record=s.file;cfg=defaults(record)}
    if(!pop.open)pop.showModal();render();
  }
  function render(){
    const top=pop.scrollTop;pop.replaceChildren();const g=cebra.groups(record),label=names();
    const act=(p,text,fn,cls='')=>{const b=el(p,'button',text,cls);b.type='button';b.onclick=fn;return b};
    const head=el(pop,'div','','cHead');el(head,'b',T('表徵比較','Compare representations'));
    act(head,T('EN','繁中'),()=>document.querySelector('header .language').click());act(head,T('關閉','Close'),()=>pop.close());
    const page=el(pop,'div','','cPage');
    el(page,'p',T('用同一批試次、同樣的留出分組和同一個分類器比較六種表徵。每一折只用訓練試次擬合，抽特徵時不看標籤。',
      'Compares six representations on the same trials, held-out folds and classifier. Each fold fits on training trials only, and features never see the labels.'));
    if(!g.length)el(page,'p',T('這份記錄沒有事件標註。請開啟含事件的檔案，或載入合成範例。','This recording has no event annotations. Open a file with events or load the synthetic demo.'),'cSmall');
    const form=el(page,'div','','cForm');
    const field=(name,items,key,number=true)=>{const l=el(form,'label',name),n=el(l,'select');items.forEach(([v,t])=>n.append(new Option(t,v)));n.value=String(cfg[key]);n.dataset.key=key;n.disabled=running;n.onchange=()=>{cfg[key]=number?+n.value:n.value}};
    const num=(name,key)=>{const l=el(form,'label',name),n=el(l,'input');n.type='number';n.step='.1';n.value=cfg[key];n.disabled=running;n.onchange=()=>{cfg[key]=Number(n.value)}};
    num(T('起點（秒）','From (s)'),'from');num(T('終點（秒）','To (s)'),'to');
    field(T('頻帶','Band'),[['mi','8–30 Hz · μ/β'],['broad','1–40 Hz'],['follow',T('沿用訊號設定','Signal settings')]],'band',false);
    field(T('CEBRA 步數','CEBRA steps'),[100,300,1000].map(v=>[v,v]),'steps');
    field(T('CEBRA／PCA 維度','CEBRA / PCA dims'),[3,8].map(v=>[v,v]),'dims');
    const box=el(page,'div','','cLabels'),check=(p,text,set,key,limit)=>{
      const l=el(p,'label'),n=el(l,'input');n.type='checkbox';n.checked=set.has(key);n.disabled=running;l.append(' '+text);
      n.onchange=()=>{if(n.checked&&limit&&set.size>=limit){n.checked=false;tell(T('最多選 8 類。','Select up to 8 classes.'));return}n.checked?set.add(key):set.delete(key)};
    };
    g.forEach(v=>check(box,v.label+' · '+v.times.length,cfg.labels,v.label,8));
    const which=el(page,'div','','cLabels');Compare.METHODS.forEach(m=>check(which,label[m],cfg.methods,m));
    const bar=el(page,'div','','cBar');go=act(bar,running?T('停止','Stop'):T('開始比較','Compare'),()=>{if(running){stop(T('已停止','Stopped'));render()}else start()},'hot');go.id='compareRun';go.disabled=!g.length;
    if(!g.length||!record.miDemo){const b=act(bar,T('載入運動想像合成範例','Load synthetic motor imagery demo'),()=>{load(Records.miDemo());open()});b.id='compareDemo'}
    status=el(bar,'span',message,'cStatus');status.id='compareStatus';status.setAttribute('role','status');
    if(rows.length){
      const card=el(page,'div','','cCard'),wrap=el(card,'div','','cTable'),t=el(wrap,'table'),h=el(el(t,'thead'),'tr'),body=el(t,'tbody');
      [T('表徵','Representation'),T('特徵數','Features'),T('留出準確率','Held-out accuracy'),T('重排第 95 百分位','Permuted 95th pct.'),'p',T('只看 3D 圖','3D view only')].forEach(v=>el(h,'th',v));
      const best=Math.max(...rows.map(r=>r.accuracy));
      for(const r of rows.slice().sort((a,b)=>b.accuracy-a.accuracy)){
        const tr=el(body,'tr');el(tr,'td',label[r.method]);el(tr,'td',r.size);
        const cell=el(tr,'td',pct(r.accuracy),'cMeter');cell.style.setProperty('--v',100*r.accuracy+'%');if(r.accuracy===best)cell.style.fontWeight='700';
        el(tr,'td',pct(r.upper));el(tr,'td',r.p.toFixed(3));el(tr,'td',pct(r.map));
      }
      el(card,'p',T('機率水準 ','Chance ')+pct(1/meta.classes.length)+' · '+meta.trials+(meta.found>meta.trials?' / '+meta.found:'')+T(' 試次 · ',' trials · ')+meta.channels+T(' 通道 · 5 折時間分段',' channels · 5 blocked folds')+(meta.sample?T(' · 合成資料，類別差異是刻意加入的',' · synthetic data with planted class effects'):''),'cSmall');
      const power=rows.find(r=>r.method==='power');
      if(power&&rows.length>1&&power.accuracy>=best-1e-9)el(card,'p',T('沒有任何表徵勝過頻帶功率基準。','No representation beats the band power baseline.'),'cSmall');
      const legend=el(page,'div','','cLabels');meta.classes.forEach((c,i)=>{el(legend,'span','● '+c).style.color=palette[i%palette.length]});
      el(legend,'span',T('空心：訓練試次　實心：留出試次（第 1 折）','Hollow: training trials. Solid: held-out trials (fold 1).'));
      const grid=el(page,'div','','cMaps'),plots=rows.map(r=>{
        const c=el(grid,'div','','cCard');el(c,'h3',label[r.method]);const n=el(c,'canvas');n.tabIndex=0;n.setAttribute('aria-label',label[r.method]+' 3D');
        let from=null;
        n.onpointerdown=e=>{from={x:e.clientX,y:e.clientY,...view};n.setPointerCapture(e.pointerId)};
        n.onpointermove=e=>{if(!from)return;view={yaw:from.yaw+(e.clientX-from.x)*.01,pitch:Math.max(-1.5,Math.min(1.5,from.pitch+(e.clientY-from.y)*.01))};redraw()};
        n.onpointerup=n.onpointercancel=n.onlostpointercapture=()=>{from=null};
        n.onkeydown=e=>{const d={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]}[e.key];if(!d)return;e.preventDefault();view={yaw:view.yaw+d[0],pitch:Math.max(-1.5,Math.min(1.5,view.pitch+d[1]))};redraw()};
        return [n,r];
      });
      redraw=()=>plots.forEach(([n,r])=>scatter(n,r));redraw();
      const out=el(page,'div','','cBar'),common=[meta.trials,meta.channels,meta.fs,meta.band,meta.from,meta.to,meta.steps,meta.dims];
      act(out,T('匯出結果 CSV','Export results CSV'),()=>saveCSV([['method','features','heldout_balanced_accuracy','permuted_95','p','accuracy_3d','chance','trials','channels','fs_Hz','band','from_s','to_s','cebra_steps','dims'],
        ...rows.map(r=>[r.method,r.size,r.accuracy,r.upper,r.p,r.map,1/meta.classes.length,...common])],'representations')).disabled=running;
      act(out,T('匯出逐試次預測 CSV','Export trial predictions CSV'),()=>saveCSV([['trial','start_s','label',...rows.map(r=>'pred_'+r.method)],
        ...meta.labels.map((l,i)=>[i+1,meta.starts[i],l,...rows.map(r=>meta.classes[r.predictions[i]])])],'representation-trials')).disabled=running;
    }else redraw=()=>{};
    const about=el(page,'details');el(about,'summary',T('方法、限制與參考文獻','Method, limits and references'));
    el(about,'p',T('每類試次依時間切成 5 段輪流留出。黎曼切空間取試次共變異矩陣，在訓練集的黎曼均值處展開。PCA 和 CEBRA 先得到隨時間變化的路徑，再取平均與二階動差。UMAP 用訓練試次建圖，留出試次放在最近鄰的加權位置。所有特徵都用同一個固定強度的脊迴歸分類。「只看 3D 圖」改用圖上三個座標做 9 個近鄰投票。',
      'Trials of each class are split into 5 consecutive blocks and held out in turn. Tangent space expands trial covariance matrices around the Riemannian mean of the training set. PCA and CEBRA give paths over time, summarized by mean and second moments. UMAP is built on training trials and places held-out trials among their nearest neighbours. One ridge classifier with fixed strength scores all features. "3D view only" uses a 9-neighbour vote on the three plotted coordinates.'));
    el(about,'p',T('p 值把標籤在試次間重排 499 次，未校正多種表徵的比較。留出試次仍來自同一份記錄，不能代表換一天或換一個人的表現。用結果挑出最佳方法後，請在新記錄上確認。濾波在切分前逐試次進行，會用到試次前後各 3 秒的訊號。計算在此分頁進行，切到背景會變慢。',
      'P values permute labels across trials 499 times and are not corrected for comparing several methods. Held-out trials come from the same recording, so scores do not cover another day or person. After picking a winner, confirm it on a new recording. Filtering runs per trial before splitting and uses 3 s of signal on either side. Computation runs in this tab and slows in the background.'));
    refs.forEach(([name,url])=>{el(about,'p',name+' '+url)});
    pop.scrollTop=top;
  }
  pop.addEventListener('close',()=>{if(running)stop(T('已停止','Stopped'))});
  window.addEventListener('resize',()=>{if(pop.open)redraw()});
  new MutationObserver(()=>{rename();if(pop.open){if(!running)message='';render()}}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  return {open};
}
