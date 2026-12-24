/* Cross-subject alignment: one EDF/BDF file per recording, tested by leaving one person out.
   Files are read one at a time and only trial covariances and labels are kept.
   Computes on the page in short steps. Small helpers and the 3D plot come from the comparison panel. */
'use strict';
function createAlignUI({saveCSV,pause,button,cebra,kit}){
 const {T,el,pct,palette,plot}=kit;
 const names=()=>({none:T('不對齊（基準）','No alignment (baseline)'),ea:T('EA · 歐氏對齊','EA · Euclidean alignment'),ra:T('RA · 黎曼重新置中','RA · Riemannian recentring'),
  stretch:T('RA＋拉伸','RA + stretching'),raPlus:T('RA＋校正試次標籤','RA + calibration labels'),rpa:T('RPA · 完整（含旋轉）','RPA · full, with rotation'),own:T('只用本人校正試次','Own calibration trials only')});
 const refs=[['He & Wu (2020). Transfer learning for brain–computer interfaces: a Euclidean space data alignment approach. IEEE TBME 67, 399–410.','doi:10.1109/TBME.2019.2913914'],
  ['Zanini et al. (2018). Transfer learning: a Riemannian geometry framework with applications to brain–computer interfaces. IEEE TBME 65, 1107–1116.','doi:10.1109/TBME.2017.2742541'],
  ['Rodrigues, Jutten & Congedo (2019). Riemannian Procrustes analysis: transfer learning for brain–computer interfaces. IEEE TBME 66, 2390–2401.','doi:10.1109/TBME.2018.2889705'],
  ['pyRiemann','github.com/pyRiemann/pyRiemann'],['RPA','github.com/plcrodrigues/RPA']];
 const wait=()=>new Promise(r=>setTimeout(r,20));
 const pop=el(document.body,'dialog');pop.id='crossAlign';pop.dataset.verbatim='';pop.setAttribute('aria-label','Cross-subject alignment');
 const entry=button('',()=>open());entry.id='alignEntry';entry.dataset.verbatim='';
 const rename=()=>{entry.textContent=T('跨人對齊','Cross-subject alignment')};rename();
 (document.querySelector('.djbar')||document.querySelector('main')).append(entry);
 const picker=el(pop,'input');picker.type='file';picker.multiple=true;picker.accept='.edf,.bdf';
 let items=[],demo=null,cfg={from:.5,to:4,band:'mi',car:false,calibration:48,labels:new Set()},ticket=0,running=false,message='',results=[],meta=null,status=null;
 const view={yaw:.6,pitch:.35};let shown=0,color='subject',redraw=()=>{};
 const tell=text=>{message=text;if(status)status.textContent=text};
 function stop(text=''){ticket++;running=false;message=text}
 const clear=()=>{results=[];meta=null;shown=0};
 const person=name=>{const s=name.replace(/\.[^.]+$/,'');return (s.match(/sub-?[a-z0-9]+/i)||s.match(/^[a-z]+\d+(?=[a-z]|$)/i)||s.match(/^s\d+/i)||[s])[0]};
 // Labels and channels present in every file. The first file sets the order.
 const labels=()=>demo?[...new Set(demo[0].labels)]:items.length?items[0].groups.map(g=>g.label).filter(l=>items.every(v=>v.groups.some(g=>g.label===l))):[];
 const channels=()=>items.length?[...new Set(items[0].names)].filter(n=>items.every(v=>v.names.includes(n))):[];
 function reason(code){
  return {classes:T('至少選兩類每個檔案都有的事件。','Select at least two classes present in every file.'),subjects:T('至少需要兩位不同的受試者。','At least two different people are needed.'),
   calibration:T('扣掉校正試次後，某個檔案剩下的試次太少。請減少校正試次。','Too few trials remain in a file after calibration. Use fewer calibration trials.'),
   channels:T('這些檔案的共同通道少於 2 個。','The files share fewer than 2 channels.'),memory:T('檔案超過 352 MiB。','The file exceeds 352 MiB.')}[code]||code;
 }
 async function add(files){
  stop();clear();demo=null;const mine=ticket;running=true;const failed=[];
  for(const f of files){
   if(items.some(v=>v.file.name===f.name&&v.file.size===f.size))continue;
   tell(T('讀取 ','Reading ')+f.name);await wait();
   try{
    if(f.size>352*1048576)throw Error('memory');
    const buffer=await f.arrayBuffer();if(mine!==ticket)return;
    const rec=Records.edf(buffer),groups=cebra.groups(rec);
    if(!groups.length)throw Error(T('沒有事件標註','no event annotations'));
    items.push({file:f,name:f.name,subject:person(f.name),groups,names:rec.names.slice(0,64).map(Records.key),preset:cebra.defaults(rec).labels});
   }catch(e){if(mine!==ticket)return;failed.push(f.name+' · '+(e.explain?.()||reason(e.message)))}
  }
  const all=labels();cfg.labels=new Set(all.filter(l=>items[0].preset.has(l)));
  stop(failed.length?T('略過：','Skipped: ')+failed.join('；'):'');render();
 }
 async function gather(mine){
  if(demo)return demo.map(d=>({...d,covs:d.covs.slice(),labels:d.labels.slice()})).map(d=>{const keep=d.labels.map((l,i)=>cfg.labels.has(l)?i:-1).filter(i=>i>=0);return {...d,covs:keep.map(i=>d.covs[i]),labels:keep.map(i=>d.labels[i])}});
  const common=channels(),out=[];if(common.length<2)throw Error('channels');
  for(const v of items){
   tell(T('計算共變異 · ','Covariances · ')+v.name);await wait();
   const buffer=await v.file.arrayBuffer();if(mine!==ticket)return null;
   const rec=Records.edf(buffer);
   const input=cebra.prepare({scope:'events',labels:cfg.labels,from:cfg.from,to:cfg.to,band:cfg.band,notch:0},{file:rec,start:0,span:4,opts:{car:cfg.car},appliedIC:null});
   const at=common.map(n=>v.names.indexOf(n));
   out.push({name:v.name,group:v.subject.trim()||v.name,labels:input.segments.map(s=>s.label),starts:input.segments.map(s=>s.start),covs:input.segments.map(s=>Compare.covariance(at.map(i=>s.rows[i])))});
   if(out.at(-1).covs.some(c=>c.some((r,i)=>!(r[i]>0))))throw Error(v.name+T('：有通道是平的或含無效數值',': a channel is flat or invalid'));
  }
  return out;
 }
 async function start(){
  pause();stop();clear();const mine=ticket;running=true;tell(T('準備中…','Preparing…'));render();
  try{
   if(cfg.labels.size<2)throw Error('classes');
   const domains=await gather(mine);if(!domains||mine!==ticket)return;
   const options={calibration:cfg.calibration};
   meta={domains:domains.map(d=>({name:d.name,group:d.group,starts:d.starts})),classes:[],channels:domains[0].covs[0].length,sample:!!demo,calibration:cfg.calibration,
    band:demo?'synthetic':cfg.band==='mi'?'8-30 Hz':'1-40 Hz',from:cfg.from,to:cfg.to,car:cfg.car};
   const payload=domains.map(({name,group,covs,labels})=>({name,group,covs,labels}));
   const receive=v=>{
    if(!v)return;
    if(v.error){stop(reason(v.error));render();return}
    if(v.done){stop(T('完成','Done'));render();return}
    if(v.result){meta.classes=v.classes;results.push(v.result);render();return}
    tell(T('留出 ','Held out ')+v.target+' · '+v.at+' / '+v.total+' · '+(names()[v.method]||T('準備','preparing')));
   };
   const job=Align.evaluate(payload,options),loop=()=>{
    const until=performance.now()+25;
    try{
     while(mine===ticket){const n=job.next();if(n.done){receive({done:true});return}receive(n.value);if(performance.now()>until){setTimeout(loop,0);return}}
    }catch(e){receive({error:e.message})}
   };
   setTimeout(loop,30);
  }catch(e){if(mine===ticket){stop(reason(e.message));render()}}
 }
 const tint=i=>color==='subject'?`hsl(${Math.round(i*360/Math.max(1,meta.domains.length))} 72% 64%)`:palette[i%palette.length];
 function useDemo(){stop();clear();items=[];demo=Align.demo();cfg.labels=new Set(demo[0].labels);cfg.calibration=24;render()}
 function open(sample){pause();if(!pop.open)pop.showModal();if(sample===true)useDemo();else render()}
 function render(){
  const top=pop.scrollTop;pop.replaceChildren(picker);picker.hidden=true;const label=names(),shared=labels(),ready=demo||items.length>1;
  const act=(p,text,fn,cls='')=>{const b=el(p,'button',text,cls);b.type='button';b.onclick=fn;return b};
  const head=el(pop,'div','','cHead');el(head,'b',T('跨人對齊','Cross-subject alignment'));
  act(head,T('EN','繁中'),()=>document.querySelector('header .language').click());act(head,T('關閉','Close'),()=>pop.close());
  const page=el(pop,'div','','cPage');
  el(page,'p',T('用其他人的資料訓練，測試沒看過的人，比較對齊前後的準確率。每個檔案是一份記錄，同一位受試者的檔案不會互相訓練。',
   'Trains on other people and tests on an unseen person, before and after alignment. Each file is one recording. Files of the same person never train each other.'));
  const bar=el(page,'div','','cBar'),lock=b=>{b.disabled=running;return b};
  lock(act(bar,T('加入 EDF／BDF 檔案','Add EDF / BDF files'),()=>picker.click())).id='alignAdd';
  lock(act(bar,T('載入合成範例','Load synthetic demo'),useDemo)).id='alignDemo';
  if(items.length)lock(act(bar,T('清空','Clear'),()=>{stop();clear();items=[];render()}));
  if(demo)el(page,'p',T('合成範例：5 位虛擬受試者，各 80 試次、8 通道。類別差異和個人差異都是刻意加入的。','Synthetic demo: 5 virtual people, 80 trials each, 8 channels. Class and individual differences are planted.'),'cSmall');
  if(items.length){
   const wrap=el(page,'div','','cTable'),t=el(wrap,'table'),h=el(el(t,'thead'),'tr'),body=el(t,'tbody');
   [T('檔案','File'),T('受試者','Person'),T('事件','Events'),T('通道','Channels'),''].forEach(v=>el(h,'th',v));
   items.forEach((v,i)=>{
    const tr=el(body,'tr');el(tr,'td',v.name);const n=el(el(tr,'td'),'input');n.type='text';n.value=v.subject;n.disabled=running;n.setAttribute('aria-label',T('受試者','Person')+' '+v.name);n.onchange=()=>{v.subject=n.value;clear();render()};
    el(tr,'td',v.groups.reduce((s,g)=>s+g.times.length,0));el(tr,'td',v.names.length);lock(act(el(tr,'td'),T('移除','Remove'),()=>{items.splice(i,1);clear();render()}));
   });
   el(page,'p',T('共同通道 ','Shared channels ')+channels().length+T('。請確認同一人的檔案填了相同的受試者名稱。','. Give files of the same person the same name.'),'cSmall');
  }
  const form=el(page,'div','','cForm');
  const field=(name,list,key,number)=>{const l=el(form,'label',name),n=el(l,'select');list.forEach(([v,t])=>n.append(new Option(t,v)));n.value=String(cfg[key]);n.dataset.key=key;n.disabled=running;n.onchange=()=>{cfg[key]=number?+n.value:n.value}};
  if(!demo){
   const num=(name,key)=>{const l=el(form,'label',name),n=el(l,'input');n.type='number';n.step='.1';n.value=cfg[key];n.disabled=running;n.onchange=()=>{cfg[key]=Number(n.value)}};
   num(T('起點（秒）','From (s)'),'from');num(T('終點（秒）','To (s)'),'to');
   field(T('頻帶','Band'),[['mi','8–30 Hz · μ/β'],['broad','1–40 Hz']],'band');
   const l=el(form,'label',T('共同平均參考','Average reference')),n=el(l,'input');n.type='checkbox';n.checked=cfg.car;n.disabled=running;n.onchange=()=>{cfg.car=n.checked};
  }
  field(T('校正試次（最前面）','Calibration trials (first)'),[12,24,48,96].map(v=>[v,v]),'calibration',true);
  const box=el(page,'div','','cLabels');
  shared.forEach(v=>{const l=el(box,'label'),n=el(l,'input');n.type='checkbox';n.checked=cfg.labels.has(v);n.disabled=running;l.append(' '+v);
   n.onchange=()=>{if(n.checked&&cfg.labels.size>=8){n.checked=false;tell(T('最多選 8 類。','Select up to 8 classes.'));return}n.checked?cfg.labels.add(v):cfg.labels.delete(v)}});
  if(items.length&&shared.length<2)el(page,'p',T('這些檔案沒有兩類以上的共同事件名稱。','The files do not share at least two event names.'),'cSmall');
  const run=el(page,'div','','cBar'),go=act(run,running?T('停止','Stop'):T('開始驗證','Run'),()=>{if(running){stop(T('已停止','Stopped'));render()}else start()},'hot');go.id='alignRun';go.disabled=!running&&!ready;
  status=el(run,'span',message,'cStatus');status.id='alignStatus';status.setAttribute('role','status');
  if(results.length){
   const card=el(page,'div','','cCard'),wrap=el(card,'div','','cTable'),t=el(wrap,'table'),h=el(el(t,'thead'),'tr'),body=el(t,'tbody'),sum=Align.summarize(results);
   [T('方法','Method'),T('目標標籤','Target labels'),T('平均準確率','Mean accuracy'),T('相對不對齊','vs. none'),T('進步人數','Improved'),'p',...results.map(r=>r.target)].forEach(v=>el(h,'th',v));
   for(const s of sum){
    const tr=el(body,'tr');el(tr,'td',label[s.method]);el(tr,'td',Align.LABELLED.includes(s.method)?T('用校正試次','calibration'):T('不用','not used'));
    el(tr,'td',pct(s.accuracy),'cMeter').style.setProperty('--v',100*s.accuracy+'%');
    el(tr,'td',s.method==='none'?'–':(s.gain>=0?'+':'−')+(100*Math.abs(s.gain)).toFixed(1));el(tr,'td',s.method==='none'?'–':s.better+' / '+s.people);
    el(tr,'td',s.p==null||s.people<6?'–':s.p.toFixed(3));
    results.forEach(r=>{const v=r.rows.find(x=>x.method===s.method);el(tr,'td',v?pct(v.accuracy):'–')});
   }
   el(card,'p',T('機率水準 ','Chance ')+pct(1/meta.classes.length)+' · '+meta.channels+T(' 通道 · 前 ',' channels · first ')+meta.calibration+T(' 個試次只供校正，不計分。',' trials are for calibration only and are not scored.')+
    (meta.sample?T(' 合成資料。',' Synthetic data.'):''),'cSmall');
   if(!sum.some(s=>s.method==='rpa'))el(card,'p',T('校正試次沒有涵蓋每一類至少兩次，因此略過需要標籤的方法。','Methods that need labels were skipped because calibration has fewer than two trials of some class.'),'cSmall');
   const best=Math.max(...sum.filter(s=>['ea','ra','stretch'].includes(s.method)).map(s=>s.gain));
   if(!running&&best<=0)el(card,'p',T('不用標籤的對齊沒有提高平均準確率。','Label-free alignment did not raise the mean accuracy.'),'cSmall');
   const own=sum.find(v=>v.method==='own');
   if(!running&&own&&sum.every(v=>v.accuracy<=own.accuracy))el(card,'p',T('只用本人的校正試次平均最好，加入其他人的資料沒有幫助。','Training on the held-out person\'s own calibration trials scores best on average. Data from other people did not help.'),'cSmall').id='alignOwn';
   shown=Math.min(shown,results.length-1);const r=results[shown],pick=el(page,'div','','cForm');
   const one=(name,list,value,fn,id)=>{const l=el(pick,'label',name),n=el(l,'select');n.id=id;list.forEach(([v,t])=>n.append(new Option(t,v)));n.value=String(value);n.onchange=()=>{fn(n.value);render()}};
   one(T('留出的記錄','Held-out recording'),results.map((v,i)=>[i,v.target]),shown,v=>{shown=+v},'alignTarget');
   one(T('顏色','Color'),[['subject',T('依記錄','By recording')],['class',T('依類別','By class')]],color,v=>{color=v},'alignColor');
   const legend=el(page,'div','','cLabels');(color==='subject'?meta.domains.map(d=>d.name):meta.classes).forEach((c,i)=>{el(legend,'span','● '+c).style.color=tint(i)});
   el(legend,'span',T('空心：訓練的人　實心：留出的人','Hollow: training people. Solid: held-out person.'));
   const grid=el(page,'div','','cMaps'),plots=Object.keys(r.views).map(m=>plot(grid,label[m],r.views[m].map(p=>[p[0],p[1],p[2],tint(p[color==='subject'?3:4]),p[5]]),view,()=>redraw()));
   redraw=()=>plots.forEach(f=>f());redraw();
   const out=el(page,'div','','cBar'),common=[meta.channels,meta.band,meta.from,meta.to,meta.car,meta.calibration];
   act(out,T('匯出結果 CSV','Export results CSV'),()=>saveCSV([['target','person','method','heldout_balanced_accuracy','p','chance','tested_trials','channels','band','from_s','to_s','average_reference','calibration_trials'],
    ...results.flatMap(r=>r.rows.map(v=>[r.target,r.group,v.method,v.accuracy,v.p,1/meta.classes.length,r.tested,...common]))],'cross-subject')).disabled=running;
   act(out,T('匯出逐試次預測 CSV','Export trial predictions CSV'),()=>{
    const used=sum.map(s=>s.method);
    saveCSV([['target','person','trial','start_s','label',...used.map(m=>'pred_'+m)],...results.flatMap(r=>r.trials.map((q,i)=>[r.target,r.group,q+1,meta.domains[r.index].starts?.[q]??'',meta.classes[r.truth[i]],
     ...used.map(m=>{const v=r.rows.find(x=>x.method===m);return v?meta.classes[v.predictions[i]]:''})]))],'cross-subject-trials')}).disabled=running;
  }else redraw=()=>{};
  const about=el(page,'details');el(about,'summary',T('方法、限制與參考文獻','Method, limits and references'));
  el(about,'p',T('每個試次先算共變異矩陣。EA 用算術平均、RA 用黎曼均值，把每個人的中心移到單位矩陣。拉伸讓每個人的離散程度相同。RPA 再用有標籤的校正試次，把每位訓練者的類別均值旋轉到留出者的位置。所有方法使用同一個固定強度的脊迴歸分類，特徵是切空間向量。',
   'Each trial becomes a covariance matrix. EA uses the arithmetic mean and RA the Riemannian mean to move every person to the identity. Stretching equalizes dispersion. RPA then uses labelled calibration trials to rotate class means of each training person onto those of the held-out person. One ridge classifier with fixed strength scores tangent-space features for every method.'));
  el(about,'p',T('留出者的對齊只用最前面的校正試次估計，其餘試次才計分，所有方法的計分試次相同。「RA＋校正試次標籤」和 RPA 用了相同的標籤，兩者的差別才是旋轉與拉伸的效果。p 值是與不對齊比較的精確符號翻轉檢定，以人為單位，至少 6 人才顯示，未校正多重比較。每個檔案最多取 400 個試次、64 個通道，超過 24 個方向時只保留變異最大的 24 個。計算在此分頁進行，切到背景會變慢。',
   'Alignment of the held-out person uses only the first calibration trials. The rest are scored, and every method is scored on the same trials. "RA + calibration labels" and RPA see the same labels, so their difference isolates rotation and stretching. P values come from an exact sign-flip test against no alignment, one value per person, shown for 6 or more people and not corrected for multiple comparisons. Up to 400 trials and 64 channels are used per file, and at most the 24 directions with the most variance. Computation runs in this tab and slows in the background.'));
  refs.forEach(([name,url])=>{el(about,'p',name+' '+url)});
  pop.scrollTop=top;
 }
 picker.onchange=()=>{const f=[...picker.files];picker.value='';if(f.length)add(f)};
 pop.addEventListener('close',()=>{if(running)stop(T('已停止','Stopped'))});
 window.addEventListener('resize',()=>{if(pop.open)redraw()});
 new MutationObserver(()=>{rename();if(pop.open){if(!running)message='';render()}}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 return {open};
}
