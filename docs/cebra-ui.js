/* CEBRA-Time workspace. Training runs in short steps on this page, without a worker. */
'use strict';
function createCebraUI({state,saveCSV,pause,load,button}){
 const T=(zh,en)=>document.documentElement.lang==='en'?en:zh;
 const palette=['#56b4e9','#e69f00','#2fc79a','#e58bbd','#f0e442','#9d8cff','#d55e00','#b8c4d0'];
 const refs=[
  ['Schneider, Lee & Mathis (2023). Learnable latent embeddings for joint behavioural and neural analysis. Nature 617, 360–368.','doi:10.1038/s41586-023-06031-6'],
  ['Official code:','github.com/AdaptiveMotorControlLab/CEBRA']];
 const el=(p,tag,text='',cls='')=>{const n=document.createElement(tag);if(cls)n.className=cls;n.textContent=text;p?.append(n);return n};
 const pct=v=>(100*v).toFixed(1)+'%';
 const pop=el(document.body,'dialog');pop.id='cebra';pop.dataset.verbatim='';pop.setAttribute('aria-label','CEBRA-Time');
 const entry=button('CEBRA-Time',()=>open());entry.id='cebraEntry';entry.dataset.verbatim='';
 (document.querySelector('.djbar')||document.querySelector('main')).append(entry);
 let cfg,record=null,ticket=0,running=false,result=null,meta=null,losses=[],message='',color='label',hidden=new Set(),at=null;
 let playing=0,speed=1,plan='recorded',own={...Trial.IV2A},tick=()=>{};
 let view={yaw:.6,pitch:.35},paint=()=>{},chart=()=>{},sync=()=>{};

 function groups(rec){
  const m=new Map();
  for(const e of rec.events){if(!m.has(e.label))m.set(e.label,[]);m.get(e.label).push(e.time)}
  return Array.from(m,([label,times])=>({label,times})).sort((a,b)=>b.times.length-a.times.length).slice(0,40);
 }
 function defaults(rec){
  const g=groups(rec),cue=g.filter(v=>/^(?:.*\D)?(?:769|770|771|772)$|left|right|feet|foot|tongue|左|右|腳|舌/i.test(v.label));
  const chosen=(cue.length>1?cue:g).slice(0,8).map(v=>v.label);
  return {scope:g.length?'events':'window',labels:new Set(chosen),from:0,to:4,band:'broad',notch:0,offset:64,units:16,batch:256,steps:1000,temperature:1,exclude:false};
 }
 function stop(text=''){ticket++;running=false;message=text;sync()}
 function halt(){cancelAnimationFrame(playing);playing=0}
 function reset(){halt();stop();result=null;meta=null;losses=[];hidden=new Set();at=null}
 function filters(){
  if(cfg.band==='follow')return {};
  const [hp,lp]=cfg.band==='mi'?[8,30]:[1,40];
  return {hp,lp,notch:cfg.notch,car:false};
 }
 function thin(x,step){
  if(step===1)return x;
  const m=12*step,n=x.length,taps=[],y=new Float64Array(Math.ceil(n/step));let sum=0;
  for(let k=-m;k<=m;k++){
   const w=.42+.5*Math.cos(Math.PI*k/m)+.08*Math.cos(2*Math.PI*k/m),v=w*(k?Math.sin(.8*Math.PI*k/step)/(Math.PI*k):.8/step);
   taps.push(v);sum+=v;
  }
  const at=i=>{const p=2*(n-1);i=((i%p)+p)%p;return x[i<n?i:p-i]};
  for(let i=0;i<y.length;i++){let v=0;for(let k=-m;k<=m;k++)v+=taps[k+m]*at(i*step+k);y[i]=v/sum}
  return y;
 }
 function collect(s){
  const {file,opts}=s,step=Math.max(1,Math.floor(file.fs/125)),fs=file.fs/step,own=filters();
  let spans;
  if(cfg.scope==='events'){
   if(!(cfg.to-cfg.from>=.5&&cfg.to-cfg.from<=30))throw Error(T('試次長度需為 0.5 至 30 秒。','Trials must last 0.5 to 30 s.'));
   spans=groups(file).filter(g=>cfg.labels.has(g.label)).flatMap(g=>g.times.map(t=>({label:g.label,start:t+cfg.from,seconds:cfg.to-cfg.from})))
    .filter(v=>v.start>=0&&v.start+v.seconds<=file.duration+1e-9).sort((a,b)=>a.start-b.start);
   if(spans.length<2)throw Error(T('所選事件至少要有 2 個完整試次。','Select events with at least 2 complete trials.'));
  }else spans=[{label:T('目前時間窗','Current window'),start:s.start,seconds:Math.min(s.span,file.duration-s.start)}];
  const found=spans.length,cap=400;
  if(spans.length>cap)spans=Array.from({length:cap},(_,i)=>spans[Math.floor(i*found/cap)]);
  const names=file.names.slice(0,64),points=spans.reduce((n,v)=>n+v.seconds*fs,0);
  if(points*names.length>8e6)throw Error(T('資料量過大，請縮短試次或減少事件類別。','Too much data. Shorten the trials or select fewer events.'));
  const segments=spans.map(v=>{
   const a=Math.round(v.start*file.fs),n=Math.min(file.count-a,Math.round(v.seconds*file.fs)),pad=Math.round(3*file.fs);
   const left=Math.max(0,a-pad),right=Math.min(file.count,a+n+pad);
   let rows=Signal.filterRows(file.slice(left,right),file.fs,cfg.band==='follow'?opts:{car:opts.car});
   if(cfg.band!=='follow')rows=Signal.filterRows(rows,file.fs,own);
   return {label:v.label,start:a/file.fs,rows:rows.slice(0,names.length).map(x=>thin(x.slice(a-left,a-left+n),step))};
  });
  return {segments,fs,found,names};
 }
 function start(){
  pause();halt();stop();result=null;losses=[];at=null;hidden=new Set();
  const s=state(),mine=ticket;let input;
  try{
   input=collect(s);
   const offset=Math.max(1,Math.round(cfg.offset*input.fs/1000));
   const options={fs:input.fs,units:cfg.units,batch:cfg.batch,steps:cfg.steps,temperature:cfg.temperature,offset,exclude:cfg.exclude&&cfg.scope==='events',seed:1};
   const labels=cfg.scope==='events'?input.segments.map(v=>v.label):null;
   meta={...options,offsetMs:1000*offset/input.fs,labels,classes:labels?[...new Set(labels)]:[],starts:input.segments.map(v=>v.start),length:Math.max(...input.segments.map(v=>v.rows[0].length))/input.fs,
    from:cfg.scope==='events'?cfg.from:0,found:input.found,channels:input.names.length,available:s.file.names.length,name:s.file.name,sample:!!s.file.sample,
    band:cfg.band==='follow'?'signal settings':cfg.band==='mi'?'8-30 Hz':'1-40 Hz',notch:cfg.band==='follow'?s.opts.notch:cfg.notch};
   const payload=[input.segments.map(v=>({rows:v.rows})),options,labels];
   running=true;message=T('準備訓練…','Preparing…');sync();
   const done=(v,error)=>{
    if(mine!==ticket)return;
    running=false;
    if(error)message=reason(error);else{result=v;losses=v.history;message=T('完成','Done');color=meta.classes.length>1?'label':'time'}
    sync();
   };
   const progress=(n,part)=>{
    if(mine!==ticket)return;
    losses.push(...part);message=T('訓練中 ','Training ')+n+' / '+options.steps;sync(true);
   };
   setTimeout(()=>{
    if(mine!==ticket)return;
    try{
     const job=Cebra.trainer(...payload),before=job.embed();let sent=0;
     const loop=()=>{
      if(mine!==ticket)return;
      try{
       const more=job.step(),n=job.history.length;
       if(n-sent>=10||!more){progress(n,job.history.slice(sent));sent=n}
       if(more)setTimeout(loop,0);else done(Cebra.finish(job,labels,before));
      }catch(e){done(null,e.message)}
     };loop();
    }catch(e){done(null,e.message)}
   },30);
  }catch(e){running=false;message=reason(e.message);sync()}
 }
 function reason(code){
  return {short:T('試次太短，放不下時間間隔加上 10 點的編碼窗。','Trials are too short for the time offset plus the 10-sample encoder window.'),
   negatives:T('只用其他試次當負樣本時，至少要有 2 個試次。','Cross-trial negatives need at least 2 trials.'),
   diverged:T('訓練發散，請提高溫度。','Training diverged. Try a higher temperature.'),
   finite:T('訊號含有無效數值。','The signal contains invalid values.')}[code]||code;
 }

 function fit(c,h){
  const w=c.clientWidth;if(!w)return null;
  const r=Math.min(devicePixelRatio||1,2);c.width=Math.round(w*r);c.height=Math.round(h*r);
  const g=c.getContext('2d');g.setTransform(r,0,0,r,0,0);g.fillStyle='#0b1621';g.fillRect(0,0,w,h);
  g.font='13px system-ui';g.textBaseline='middle';return {g,w,h};
 }
 const ramp=v=>'hsl('+(265-215*v)+' 80% '+(56+12*v)+'%)';
 function tint(i){
  const g=result.group[i];
  if(color==='label'&&meta.labels)return palette[meta.classes.indexOf(meta.labels[g])%palette.length];
  if(color==='trial')return ramp(g/Math.max(1,meta.starts.length-1));
  return ramp(result.time[i]/result.maxTime);
 }
 function sphere(canvas){
  const f=fit(canvas,Math.min(560,Math.max(300,canvas.clientWidth*.8)));if(!f)return;
  const {g,w,h}=f,R=Math.min(w,h)*.44,cy=Math.cos(view.yaw),sy=Math.sin(view.yaw),cp=Math.cos(view.pitch),sp=Math.sin(view.pitch);
  const project=(x,y,z)=>{const a=cy*x+sy*z,b=-sy*x+cy*z;return [w/2+R*a,h/2-R*(cp*y-sp*b),sp*y+cp*b]};
  const grid=(fn)=>{for(const front of [false,true]){
   g.strokeStyle=front?'#587089':'#263747';g.lineWidth=.8;g.beginPath();let on=false;
   for(let k=0;k<=72;k++){const p=project(...fn(k*Math.PI/36));if(p[2]>=0===front){on?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]);on=true}else on=false}
   g.stroke();}};
  for(let k=0;k<6;k++){const a=k*Math.PI/6;grid(t=>[Math.cos(t)*Math.cos(a),Math.sin(t),Math.cos(t)*Math.sin(a)])}
  for(const lat of [-.9,-.45,0,.45,.9])grid(t=>[Math.cos(lat)*Math.cos(t),Math.sin(lat),Math.cos(lat)*Math.sin(t)]);
  if(!result){g.fillStyle='#b0c1d4';g.textAlign='center';g.fillText(running?message:T('按「開始訓練」產生嵌入','Press Train to compute the embedding'),w/2,h/2);g.textAlign='left';return}
  const {z,group,time}=result,n=group.length,shown=[];
  for(let i=0;i<n;i++)if(!meta.labels||!hidden.has(meta.labels[group[i]]))shown.push([i,...project(z[3*i],z[3*i+1],z[3*i+2])]);
  const near=i=>at===null||Math.abs(time[i]-at)<=.1;
  g.lineWidth=.7;
  for(let k=1;k<shown.length;k++){
   const a=shown[k-1],b=shown[k];if(group[a[0]]!==group[b[0]])continue;
   // At a chosen moment, the last half second stays visible as a trail.
   const recent=at!==null&&time[b[0]]<=at+.05&&time[b[0]]>at-.5;
   g.lineWidth=recent?1.3:.7;g.globalAlpha=(at===null?.28:recent?.2+.6*(1-(at-time[b[0]])/.5):.04)*((a[3]+b[3])/2>0?1:.35);g.strokeStyle=tint(b[0]);
   g.beginPath();g.moveTo(a[1],a[2]);g.lineTo(b[1],b[2]);g.stroke();
  }
  shown.sort((a,b)=>a[3]-b[3]);
  for(const [i,x,y,depth] of shown){
   const on=near(i);g.globalAlpha=on?(depth>0?.9:.3):.06;g.fillStyle=tint(i);
   g.beginPath();g.arc(x,y,on&&at!==null?3.4:1.9,0,7);g.fill();
  }
  g.globalAlpha=1;
 }
 // Phases of one trial, in seconds from the selected event.
 function schedule(){
  if((meta?!meta.labels:cfg.scope!=='events'))return {origin:0,beep:null,phases:[]};
  if(plan==='recorded')return Trial.recorded(record.events,meta?meta.classes:[...cfg.labels]);
  try{return Trial.protocol(plan==='iv2a'?Trial.IV2A:own)}catch{return {origin:0,beep:null,phases:[]}}
 }
 const interval=()=>meta?[meta.from,meta.from+(result?.maxTime||meta.length)]:cfg.scope==='events'?[cfg.from,cfg.to]:[0,Math.min(state().span,record.duration-state().start)];
 function course(canvas){
  const s=schedule(),f=fit(canvas,Trial.HEIGHT(s.phases.length));if(!f)return;const [from,to]=interval();
  Trial.draw(f.g,f.w,f.h,{plan:s,from,to,at:at===null||!result?null:meta.from+at,names:{fixation:T('注視十字','Fixation cross'),cue:T('提示','Cue'),imagery:T('運動想像','Motor imagery'),break:T('休息','Break'),event:T('事件','Event'),beep:T('提示音','Beep')}});
 }
 const arrow=name=>/^(?:.*\D)?769$|left|左/i.test(name)?'←':/^(?:.*\D)?770$|right|右/i.test(name)?'→':/^(?:.*\D)?771$|feet|foot|腳/i.test(name)?'↓':/^(?:.*\D)?772$|tongue|舌/i.test(name)?'↑':'●';
 function curve(canvas){
  const f=fit(canvas,190);if(!f)return;const {g,w,h}=f;
  if(!losses.length){g.fillStyle='#b0c1d4';g.fillText('InfoNCE',14,20);return}
  let lo=Infinity,hi=-Infinity;for(const [a,b] of losses){lo=Math.min(lo,a,b);hi=Math.max(hi,a,b)}
  const pad=Math.max(.02,(hi-lo)*.12);lo-=pad;hi+=pad;
  const total=meta?.steps||losses.length,x=i=>52+(w-66)*i/Math.max(1,total-1),y=v=>12+(h-44)*(hi-v)/(hi-lo);
  const line=(k,c,dash)=>{g.strokeStyle=c;g.lineWidth=1.4;g.setLineDash(dash);g.beginPath();losses.forEach((v,i)=>i?g.lineTo(x(i),y(v[k])):g.moveTo(x(i),y(v[k])));g.stroke();g.setLineDash([])};
  line(0,'#60ebd2',[]);line(1,'#ffc17b',[5,4]);
  g.fillStyle='#b0c1d4';g.fillText(hi.toFixed(2),8,14);g.fillText(lo.toFixed(2),8,h-34);g.fillText('0',52,h-14);
  g.textAlign='right';g.fillText(total+T(' 步',' steps'),w-12,h-14);g.textAlign='left';
 }
 function open(){
  const s=state();if(!s.file)return;pause();
  if(s.file!==record){reset();record=s.file;cfg=defaults(record);plan=record.trial?'own':'recorded';own={...(record.trial||Trial.IV2A)}}
  render();if(!pop.open)pop.showModal();paint();chart();
 }
 function render(){
  pop.replaceChildren();const g=groups(record);
  const head=el(pop,'div','','cHead');el(head,'b','CEBRA-Time');
  const act=(p,text,fn,cls='')=>{const b=el(p,'button',text,cls);b.type='button';b.onclick=fn;return b};
  act(head,T('EN','繁中'),()=>document.querySelector('header .language').click());
  act(head,T('關閉','Close'),()=>pop.close());
  const page=el(pop,'div','','cPage');
  el(page,'p',T('用時間對比學習把多通道腦波映到球面。時間相近的片段會靠攏，訓練不使用事件標籤。',
   'Time-contrastive learning maps multichannel EEG onto a sphere. Samples close in time attract. Training ignores event labels.'));
  const form=el(page,'div','','cForm');
  const field=(name,items,key,number=true)=>{
   const l=el(form,'label',name),n=el(l,'select');items.forEach(([v,t])=>n.append(new Option(t,v)));
   n.value=String(cfg[key]);n.dataset.key=key;n.onchange=()=>{cfg[key]=number?+n.value:n.value;if(key==='scope'||key==='band')render()};return n;
  };
  const num=(name,key)=>{const l=el(form,'label',name),n=el(l,'input');n.type='number';n.step='.1';n.value=cfg[key];n.dataset.key=key;n.onchange=()=>{cfg[key]=Number(n.value)}};
  field(T('資料','Data'),[...(g.length?[['events',T('事件試次','Event trials')]]:[]),['window',T('目前時間窗','Current window')]],'scope',false);
  if(cfg.scope==='events'){num(T('起點（秒）','From (s)'),'from');num(T('終點（秒）','To (s)'),'to')}
  field(T('頻帶','Band'),[['broad','1–40 Hz'],['mi','8–30 Hz · μ/β'],['follow',T('沿用訊號設定','Signal settings')]],'band',false);
  if(cfg.band!=='follow')field(T('陷波','Notch'),[[0,T('關閉','Off')],[50,'50 Hz'],[60,'60 Hz']],'notch');
  field(T('正樣本間隔','Positive offset'),[16,32,64,128,256].map(v=>[v,v+' ms']),'offset');
  field(T('隱藏單元','Hidden units'),[8,16].map(v=>[v,v]),'units');
  field(T('批次','Batch'),[128,256].map(v=>[v,v]),'batch');
  field(T('訓練步數','Steps'),[300,1000,3000].map(v=>[v,v]),'steps');
  field(T('溫度','Temperature'),[.1,.3,.5,1].map(v=>[v,v]),'temperature');
  if(cfg.scope==='events'){
   const box=el(page,'div','','cLabels');
   g.forEach(({label,times})=>{
    const l=el(box,'label'),n=el(l,'input');n.type='checkbox';n.checked=cfg.labels.has(label);l.append(' '+label+' · '+times.length);
    n.onchange=()=>{if(n.checked&&cfg.labels.size>=8){n.checked=false;message=T('最多選 8 類。','Select up to 8 classes.');sync();return}n.checked?cfg.labels.add(label):cfg.labels.delete(label)};
   });
   const l=el(box,'label'),n=el(l,'input');n.type='checkbox';n.checked=cfg.exclude;l.append(' '+T('負樣本只取自其他試次','Negatives from other trials only'));n.onchange=()=>{cfg.exclude=n.checked};
  }
  const bar=el(page,'div','','cBar'),go=act(bar,'',()=>running?(stop(T('已停止','Stopped'))):start(),'hot');go.id='cebraRun';
  if(!g.length||!record.miDemo)act(bar,T('載入運動想像合成範例','Load synthetic motor imagery demo'),()=>{load(Records.miDemo());open()}).id='cebraDemo';
  const status=el(bar,'span','','cStatus');status.setAttribute('role','status');status.id='cebraStatus';
  const grid=el(page,'div','','cGrid'),left=el(grid,'div','','cCard'),right=el(grid,'div','','cCard');
  const tools=el(left,'div','','cBar'),mode=el(tools,'select');mode.setAttribute('aria-label',T('著色','Color by'));
  const canvas=el(left,'canvas');canvas.id='cebraSphere';canvas.tabIndex=0;canvas.setAttribute('aria-label',T('球面嵌入，拖曳或用方向鍵旋轉','Spherical embedding. Drag or use arrow keys to rotate'));
  const legend=el(left,'div','','cLabels');
  el(right,'h3',T('單一試次時間軸','One trial'));
  const strip=el(right,'canvas');strip.id='cebraTrial';strip.setAttribute('aria-label',T('試次時間軸，點選或拖曳可跳到該時刻','Trial timeline. Click or drag to jump to a moment'));
  const timeline=el(right,'div','','cBar'),play=act(timeline,'',()=>{if(playing){halt();sync();return}run()},'hot');play.id='cebraPlay';
  const pace=el(timeline,'select');[.25,.5,1,2].forEach(v=>pace.append(new Option(v+'×',v)));pace.value=speed;pace.setAttribute('aria-label',T('播放速度','Playback speed'));pace.onchange=()=>{speed=+pace.value};
  const all=act(timeline,T('全部時間','All times'),()=>{halt();at=null;sync()}),slider=el(timeline,'input'),stamp=el(timeline,'output');stamp.id='cebraStamp';
  slider.type='range';slider.min=0;slider.step='.02';slider.setAttribute('aria-label',T('試次內時間','Time in trial'));slider.oninput=()=>{halt();at=+slider.value;sync()};
  // Real time at 1×. All trials play together and loop at the end of the embedded interval.
  const show=()=>{slider.value=at??0;stamp.textContent=at===null?'':(meta.from+at-schedule().origin).toFixed(2)+' s'};
  function run(){
   if(!result)return;if(at===null||at>=result.maxTime)at=0;let last=null;
   const step=now=>{
    if(!playing||!result||!pop.open||!canvas.isConnected){halt();return}
    if(last!==null){at+=Math.min(.25,(now-last)/1000)*speed;if(at>result.maxTime)at%=result.maxTime}
    last=now;show();paint();tick();playing=requestAnimationFrame(step);
   };
   playing=requestAnimationFrame(step);sync();
  }
  let held=false;const seek=e=>{
   if(!result)return;const [from,to]=interval(),{t}=Trial.scale(strip.clientWidth,Trial.extent(schedule(),from,to));
   halt();at=Math.max(0,Math.min(result.maxTime,t(e.clientX-strip.getBoundingClientRect().left)-meta.from));sync();
  };
  strip.onpointerdown=e=>{held=true;strip.setPointerCapture(e.pointerId);seek(e)};strip.onpointermove=e=>{if(held)seek(e)};
  strip.onpointerup=strip.onpointercancel=strip.onlostpointercapture=()=>{held=false};
  const caption=el(right,'p','','cSmall');
  if(cfg.scope==='events'){
   const setup=el(right,'div','','cForm'),l=el(setup,'label',T('試次流程','Trial phases')),n=el(l,'select');n.id='cebraPlan';
   [['recorded',T('依記錄中的事件','From recorded events')],['iv2a',T('BCI IV-2a 協定','BCI IV-2a protocol')],['own',T('自訂','Custom')]].forEach(([v,t])=>n.append(new Option(t,v)));
   n.value=plan;n.onchange=()=>{plan=n.value;halt();render()};
   if(plan==='own')[['start',T('試次開始','Trial start')],['cue',T('提示結束','Cue off')],['end',T('想像結束','Imagery end')],['rest',T('休息結束','Break end')]].forEach(([k,t])=>{
    const f=el(setup,'label',t),q=el(f,'input');q.type='number';q.step='.05';q.value=own[k];q.onchange=()=>{own[k]=q.value===''?NaN:+q.value;sync()}});
   const s=schedule();
   if(s.phases.length)act(setup,T('分析整個試次','Analyze whole trial'),()=>{const e=Trial.extent(schedule(),cfg.from,cfg.to);cfg.from=+e[0].toFixed(2);cfg.to=+e[1].toFixed(2);message=T('已改為整個試次，請重新訓練。','Interval set to the whole trial. Train again.');render()}).id='cebraWhole';
  }
  el(right,'h3',T('訓練損失','Training loss'));const plot=el(right,'canvas');plot.id='cebraLoss';plot.setAttribute('aria-label','InfoNCE');
  el(right,'p',T('青線為 InfoNCE。橘色虛線是沒學到時間結構時的水準。','Teal: InfoNCE. Orange dashes: level with no temporal structure learned.'),'cSmall');
  const report=el(right,'div','','cReport');
  const out=el(page,'div','','cBar');
  const csv=act(out,T('匯出嵌入 CSV','Export embedding CSV'),()=>{
   const r=result,m=meta;
   saveCSV([['trial','label','record_s','trial_s','x','y','z','fs_Hz','band','notch_Hz','offset_ms','units','batch','steps','temperature','cross_trial_negatives','seed'],
    ...r.group.map((k,i)=>[k+1,m.labels?m.labels[k]:'',m.starts[k]+r.time[i],m.from+r.time[i],r.z[3*i],r.z[3*i+1],r.z[3*i+2],m.fs,m.band,m.notch,m.offsetMs,m.units,m.batch,m.steps,m.temperature,m.exclude?1:0,m.seed])],'cebra-time');
  });
  const png=act(out,T('匯出球面 PNG','Export sphere PNG'),()=>canvas.toBlob(b=>{
   const a=document.createElement('a'),url=URL.createObjectURL(b);a.href=url;a.download='NeuroAtlas-Lite-cebra-sphere.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}));
  const about=el(page,'details');el(about,'summary',T('方法、限制與參考文獻','Method, limits and references'));
  el(about,'p',T('依論文 offset10-model 自行實作：10 點感受野、GELU、跳接、球面輸出、餘弦 InfoNCE、Adam 3e-4。訊號降採樣到約 125 Hz 並逐通道標準化，最多 400 個試次、64 個通道。',
   'Independent implementation of the published offset10-model: 10-sample field, GELU, skips, spherical output, cosine InfoNCE, Adam 3e-4. Signals are reduced to about 125 Hz and standardized per channel. Up to 400 trials and 64 channels.'));
  el(about,'p',T('近鄰準確率只排除同試次的近鄰，編碼器看過這些資料，不等於新資料的解碼成績。眼動、漂移等緩慢變化也會形成結構。球面方向任意，不能跨次或跨人比較。訓練在此分頁進行，切到背景會變慢。',
   'Neighbour accuracy only leaves out the same trial. The encoder saw these data, so it is not a decoding score. Eye movement, drift and other slow changes also create structure. Axes are arbitrary across runs and people. Training runs in this tab and slows in the background.'));
  refs.forEach(([name,url])=>{el(about,'p',name+' '+url)});
  el(about,'p',T('官方程式 0.4.0 版起採 Apache-2.0。EPFL 已申請專利（WO2023143843A1），商用前請確認授權。',
   'Official code: Apache-2.0 from 0.4.0. EPFL filed a patent (WO2023143843A1). Check licensing before commercial use.'));

  let start0=null;
  canvas.onpointerdown=e=>{start0={x:e.clientX,y:e.clientY,...view};canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(!start0)return;view={yaw:start0.yaw+(e.clientX-start0.x)*.008,pitch:Math.max(-1.5,Math.min(1.5,start0.pitch+(e.clientY-start0.y)*.008))};paint()};
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{start0=null};
  canvas.onkeydown=e=>{
   const d={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]}[e.key];if(!d)return;
   e.preventDefault();view={yaw:view.yaw+d[0],pitch:Math.max(-1.5,Math.min(1.5,view.pitch+d[1]))};paint();
  };
  paint=()=>sphere(canvas);tick=()=>course(strip);chart=()=>{curve(plot);tick()};
  sync=(light=false)=>{
   if(!pop.open&&!pop.isConnected)return;
   status.textContent=message;go.textContent=running?T('停止','Stop'):T('開始訓練','Train');
   if(light){if(!pop.open)return;chart();paint();return}
   form.querySelectorAll('select,input').forEach(n=>n.disabled=running);
   csv.disabled=png.disabled=slider.disabled=all.disabled=play.disabled=!result;play.textContent=playing?T('暫停','Pause'):T('播放','Play');
   const s=schedule();caption.textContent=(s.beep!=null?T('橫軸為試次開始後的秒數。','Seconds from trial start. '):cfg.scope==='events'?T('橫軸為事件後的秒數。','Seconds from the event. '):T('橫軸為時間窗開始後的秒數。','Seconds from the window start. '))+T('青色底為已嵌入的區間，所有試次對齊後同時播放。','Teal marks the embedded interval. All trials are aligned and play together.')+
    (cfg.scope!=='events'?'':plan==='own'&&!s.phases.length?T(' 流程時間無效，請依序填寫。',' Invalid phase times. Enter them in order.'):plan==='recorded'&&!s.phases.length?T(' 記錄中沒有可用的階段，請選協定或自訂。',' The recording has no usable phases. Choose a protocol or custom times.'):plan==='iv2a'?T(' 流程為資料集公布的設計，不是從這份記錄測得。',' Phases follow the published design and are not measured from this recording.'):plan==='own'&&record.trial?T(' 合成範例的設定流程。',' Phases set for the synthetic demo.'):'');
   if(result)result.maxTime=result.time.reduce((a,b)=>Math.max(a,b),.001);
   const modes=[...(meta?.classes.length>1?[['label',T('依事件類別','By event class')]]:[]),['time',T('依試次內時間','By time in trial')],...(meta?.starts.length>1?[['trial',T('依試次順序','By trial order')]]:[])];
   mode.replaceChildren(...modes.map(([v,t])=>new Option(t,v)));if(!modes.some(m=>m[0]===color))color=modes[0][0];mode.value=color;
   mode.disabled=!result;mode.onchange=()=>{color=mode.value;sync()};
   legend.replaceChildren();
   if(result&&color==='label')meta.classes.forEach((name,i)=>{
    const b=act(legend,arrow(name)+' '+name,()=>{hidden.has(name)?hidden.delete(name):hidden.add(name);sync()});b.style.color=palette[i%palette.length];b.setAttribute('aria-pressed',String(!hidden.has(name)));
   });else if(result)el(legend,'span',color==='time'?T('紫 → 黃：試次開始 → 結束','Purple → yellow: trial start → end'):T('紫 → 黃：最早 → 最晚的試次','Purple → yellow: first → last trial'));
   if(result){slider.max=result.maxTime;show()}else stamp.textContent='';
   report.replaceChildren();
   if(result){
    const r=result,m=meta,row=(a,b)=>{const p=el(report,'div');el(p,'span',a);el(p,'b',b)};
    row(T('最終損失 / 無結構水準','Final loss / no-structure level'),r.loss.toFixed(3)+' / '+r.chance.toFixed(3));
    row(T('時間資訊','Temporal information'),r.bits.toFixed(3)+' bits');
    const show=v=>pct(v.accuracy)+'  (p = '+v.p.toFixed(3)+')';
    if(r.trained){
     row(T('近鄰準確率 · 訓練後','Neighbour accuracy · trained'),show(r.trained));
     row(T('近鄰準確率 · 未訓練對照','Neighbour accuracy · untrained control'),show(r.untrained));
     row(T('機率水準 / 重排第 95 百分位','Chance / permuted 95th percentile'),pct(r.trained.chance)+' / '+pct(r.trained.upper));
     el(report,'p',r.trained.p>.05?T('類別在球面上沒有可靠地分開。','Classes are not reliably separated on the sphere.'):
      r.trained.accuracy<=r.untrained.accuracy?T('訓練沒有提高類別分離。','Training did not improve class separation.'):
      T('類別分離高於重排對照，仍需用新記錄驗證。','Class separation exceeds the permuted control. Confirm on a new recording.'),'cSmall');
    }
    row(T('資料','Data'),m.starts.length+(m.found>m.starts.length?' / '+m.found:'')+T(' 段 · ',' segments · ')+m.channels+(m.available>m.channels?' / '+m.available:'')+T(' 通道 · ',' channels · ')+(+m.fs.toFixed(2))+' Hz');
    row(T('設定','Settings'),(m.band==='signal settings'?T('沿用訊號設定','signal settings'):m.band.replace('-','–'))+' · Δt '+m.offsetMs.toFixed(0)+' ms'+(m.exclude?T(' · 跨試次負樣本',' · cross-trial negatives'):'')+(m.sample?T(' · 合成資料',' · synthetic data'):''));
   }
   if(pop.open){paint();chart()}
  };
  sync();
 }
 pop.addEventListener('close',()=>{halt();if(running)stop(T('已停止','Stopped'))});
 window.addEventListener('resize',()=>{if(pop.open){paint();chart()}});
 new MutationObserver(()=>{if(pop.open){if(!running)message='';render();}}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 function prepare(settings,s){const own=cfg;cfg=settings;try{return collect(s)}finally{cfg=own}}
 return {open,prepare,groups,defaults};
}
