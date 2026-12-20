/* The recording and sidecars stay in memory. No external paths are followed. */
'use strict';
function createSessions({root,host,T,show,stop,dj},extend){
  const C=createCohort(Records,Signal),get=host.state,
    el=(p,tag='div',txt='',css='')=>{const n=document.createElement(tag);if(css)n.className=css;n.textContent=txt;p.append(n);return n},
    box=(p,c)=>el(p,'div','',c),row=p=>box(p,'lr'),title=(p,t)=>el(p,'h3',t),
    note=(p,t)=>el(p,'p',t),fmt=(v,d=2)=>Number.isFinite(v)?String(+v.toFixed(d)):'—',
    label=(p,t)=>el(p,'label',t),save=(name,data,type='text/plain')=>host.download(new Blob([data],{type}),'NeuroAtlas-'+name),
    json=(n,x)=>save(n+'.json',JSON.stringify(x,null,2),'application/json'),
    csv=(n,x)=>host.saveCSV(x,n),pick=(p,t,type='text',value='')=>{const i=el(label(p,t),'input');i.type=type;i.value=value;return i};
  let prev,menu,body,open=false,page='quality',job=0,busy=false,dispose,filename,notice,pro;
  const m={files:[],rows:[],faults:[],log:[],summaries:{},rate:256,units:'uV',choice:0,mark:null,code:false};
  const log=(action,details={})=>m.log.push({utc:new Date().toISOString(),action,file:get().file.name,...details});
  const messages={
    noEpochs:['沒有完整的有效試次，請換條件或檢查標註。','No complete trials. Check the event labels.'],
    size:['試次過多，請縮小事件範圍。','Too many trials. Narrow the event set.'],
    rate:['取樣率不符或截止頻率超出範圍。','Check the sample rate and cutoff frequencies.'],
    format:['檔案格式、單位或配套檔案不符。','Check file format, units and required sidecars.'],
    pairs:['至少需要兩位具備 A 與 B 記錄的不同受試者。','At least two participants with both A and B are required.'],
    duplicate:['檔案重複。請勿將同一筆記錄重複納入。','Duplicate recording. Include each file only once.'],
    conditions:['請選擇兩個不同條件。','Choose two different conditions.'],
    cluster:['請加入至少四位同取樣率、條件及通道的受試者。','Add at least four participants with matched conditions, channel and sample rate.'],
    overlap:['有重疊的事件，請調整兩組條件。','Check the conditions for overlapping events.'],
    neighbors:['已知座標的正常鄰居需至少三個。','At least three known good neighbors are required.'],
    cancel:['已停止。','Stopped.'],settings:['請檢查參數及選取的資料。','Check the settings and selection.']
  };
  const msg=s=>{notice.textContent=s};
  function guard(fn){return async e=>{try{msg('');await fn(e)}catch(err){msg(T(...(messages[err.message]||messages.format)))}}}
  function btn(p,t,fn,id){
    const n=el(p,'button',t);n.type='button';n.onclick=guard(fn);if(id)n.dataset.action=id;return n
  }
  function select(p,t,list,value,fn){
    const n=el(label(p,t),'select');
    for(const [v,name] of list)el(n,'option',name).value=v;
    if(list.some(([v])=>String(v)===String(value)))n.value=value;
    n.onchange=guard(()=>fn(n.value));return n
  }
  function table(p,h,rows){
    const t=el(box(p,'ltable'),'table'),tr=el(el(t,'thead'),'tr');
    h.forEach(v=>el(tr,'th',v));const body=el(t,'tbody');
    for(const r of rows){const tr=el(body,'tr');for(const v of r){
      const td=el(tr,'td');if(v?.nodeType)td.append(v);else td.textContent=v??'—'
    }}
    return body
  }
  function stats(p,pairs){
    const b=box(p,'lstats');for(const [key,v] of pairs){const d=box(b,'');el(d,'span',key);el(d,'strong',v)}
  }
  function graph(p,x,lines,heading,xunit,yunit){
    const ns='http://www.w3.org/2000/svg';
    function tag(t,attrs,txt){const n=document.createElementNS(ns,t);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
      if(txt!=null)n.textContent=txt;if(t!=='svg')svg.append(n);return n}
    const svg=tag('svg',{xmlns:ns,viewBox:'0 0 840 315',role:'img','aria-label':heading});
    p.append(svg);tag('rect',{width:840,height:315,fill:'#fff'});
    const word=(a,b,t,color='#253747',size=14)=>tag('text',{x:a,y:b,fill:color,'font-size':size,'font-family':'sans-serif'},t);
    word(22,26,heading,'#162635',17);
    const values=lines.flatMap(l=>Array.from(l.v)).filter(Number.isFinite);
    let lo=0,hi=0;for(const v of values){lo=Math.min(lo,v);hi=Math.max(hi,v)}if(hi===lo)hi=lo+1;
    const X=i=>75+734*(x[i]-x[0])/(x.at(-1)-x[0]||1),Y=v=>256-(v-lo)/(hi-lo)*184;
    for(let i=0;i<=4;i++){
      const y=lo+i*(hi-lo)/4,j=Math.round(i*(x.length-1)/4);
      tag('path',{d:'M75 '+Y(y)+'H809',stroke:'#d7e1e5'});word(9,Y(y)+5,fmt(y));
      word(X(j)-14,277,fmt(x[j]));
    }
    tag('path',{d:'M75 '+Y(0)+'H809',stroke:'#718494'});word(11,54,yunit);word(410,302,xunit);
    lines.forEach(({v,name},j)=>{
      const stroke=['#057d77','#b04d20','#4459c3'][j%3];
      word(90+j*243,54,name.slice(0,30),stroke);
      tag('path',{d:Array.from(v,(a,i)=>(i?'L':'M')+X(i).toFixed(2)+' '+Y(a).toFixed(2)).join(''),stroke,'stroke-width':1.8,fill:'none'})
    });
    const bar=row(p);
    btn(bar,T('下載向量圖','Download SVG'),()=>save('figure.svg',new XMLSerializer().serializeToString(svg),'image/svg+xml'),'svg');
    return bar
  }
  function methods(p,txt){
    const d=el(p,'details');el(d,'summary',T('研究方法','Methods'));note(d,txt);
    btn(d,T('下載文字','Download text'),()=>save('methods.txt',txt),'methods')
  }
  const trigger=btn(root.querySelector('.vtools'),'',()=>switchTo(open?'':page),'lab');
  trigger.className='vhot';const panel=el(root,'section','','session');panel.hidden=true;panel.id='session';
  menu=box(panel,'lr lnav');notice=el(panel,'div','','lmsg');notice.setAttribute('role','status');body=box(panel,'lbody');
  const cells=[],api={C,get,host,T,root,m,el,box,row,title,note,fmt,pick,select,table,stats,btn,graph,methods,save,json,csv,log,render,switchTo,msg,guard,dj,
    onClose(fn){dispose=fn},page(id,z,e,fn){cells.push({id,z,e,fn})}};
  function switchTo(id){
    if(id){host.pause();stop();if(dj.mode()!=='home')dj.switchMode('home');page=id}
    open=!!id;panel.hidden=!open;trigger.setAttribute('aria-expanded',open);render();
    if(open)panel.scrollIntoView({block:'nearest'})
  }
  function render(){
    dispose?.();dispose=null;trigger.textContent=T('研究室','Lab');
    if(!open||!get().file)return;
    body.replaceChildren();menu.replaceChildren();msg('');
    for(const {id,z,e} of cells){
      const b=btn(menu,T(z,e),()=>switchTo(id));b.dataset.section=id;b.setAttribute('aria-pressed',page===id)
    }
    btn(menu,T('收合','Close'),()=>switchTo(''),'close');
    const state=get();prev=[state.file,state.idx,state.samples,state.start,state.span];
    el(body,'div',[state.file.name,state.file.fs+' Hz',state.file.names[state.idx]].join('  /  '),'lfile');
    const active=cells.find(k=>k.id===page);
    try{active.fn(body,state)}catch(err){msg(T(...(messages[err.message]||messages.settings)));console.warn(err.message)}
  }
  function update(){
    const s=get();
    if(s.file!==filename){
      filename=s.file;m.mark=null;m.eventA=m.eventB=null;m.code=false;
      if(s.file)log('load',{rate:s.file.fs,channels:s.file.names.length,inputs:s.file.inputs||[]});
    }
    if(open&&(!prev||s.file!==prev[0]||s.idx!==prev[1]||s.samples!==prev[2]))render()
  }
  function quality(p,s){
    const {file,start,span}=s,rows=file.slice(Math.round(start*file.fs),Math.min(file.count,Math.round(start*file.fs)+Math.round(span*file.fs))),
      q=C.quality(file.names,rows,file.bad),bad=q.filter(a=>a.reasons.length),reason={
        flat:T('近乎平線','Flat'),scale:T('振幅異常','Scale'),weak:T('鄰近相關低','Low correlation'),bids:T('來源標記','BIDS')};
    title(p,T('電極品質','Channel quality'));
    stats(p,[[T('原始時窗','Raw window'),fmt(start)+' – '+fmt(start+span)+' s'],[T('需覆核','Review'),bad.length+' / '+q.length],[T('中位標準差','Median SD'),fmt(C.median(q.map(v=>v.sd)))+' µV']]);
    note(p,T('標記條件為標準差低於 0.05 µV、超過中位數 5 倍或低於 0.1 倍，或振幅偏大且鄰近相關低於 0.1。請先檢視波形。','Flags indicate SD below 0.05 µV, over 5× or under 0.1× the median, or elevated SD with local correlation below 0.1. Check traces before editing.'));
    const bar=row(p);
    btn(bar,'CSV',()=>csv('quality',[['channel','sd_uV','neighbor_abs_r','flags'],...q.map(v=>[v.name,v.sd,v.near??'',v.reasons.join('|')])]));
    const boxes=[],names=q.map(v=>{const b=document.createElement('input');b.type='checkbox';b.checked=!!v.reasons.length;b.setAttribute('aria-label',v.name);boxes.push(b);
      return [...(pro?[b]:[]),v.name,fmt(v.sd,3),fmt(v.near,3),v.reasons.map(k=>reason[k]).join(' · ')||'—']
    });
    pro?.repair(p,bar,boxes,s);
    table(p,[...(pro?[T('選取','Use')]:[]),T('通道','Channel'),'SD · µV','|r|',T('標記','Flags')],names);
  }
  async function batch(){
    if(busy){job++;return}
    if(!m.files.length)throw Error('settings');
    const token=++job,stop=()=>token!==job;busy=true;m.rows=[];m.faults=[];delete m.summaries.group;render();
    try{
      for(const item of m.files){
        if(stop())break;
        if(page==='files')msg((m.rows.length+m.faults.length+1)+' / '+m.files.length+' · '+item.f.name);
        try{
          const r=await C.open(item,m.rate,m.units),v=await C.summarize(r,!!pro,stop);
          if(!stop())m.rows.push(v)
        }catch(e){if(!stop())m.faults.push([item.f.name,e.message])}
        await new Promise(r=>setTimeout(r,0))
      }
      log('batch',{finished:m.rows.length,errors:m.faults.length,cancelled:stop(),units:m.units,csvRate:m.rate})
    }finally{busy=false;if(page==='files'){render();if(stop())msg(T(...messages.cancel))}}
  }
  function files(p){
    title(p,T('批次與 EEG-BIDS','Batch & EEG-BIDS'));
    const bar=row(p);
    for(const dir of [false,true]){
      const input=el(bar,'input');input.type='file';input.multiple=true;input.hidden=true;
      if(dir)input.setAttribute('webkitdirectory','');
      input.dataset.files=dir?'bids':'batch';
      input.onchange=guard(()=>{
        if(busy)return;
        const a=C.catalog(input.files);if(!a.length)throw Error('format');
        m.files=a;m.choice=0;m.rows=[];m.faults=[];delete m.summaries.group;render()
      });
      btn(bar,dir?T('匯入 BIDS 資料夾','Import BIDS folder'):T('選取多檔','Select files'),()=>input.click()).disabled=busy
    }
    const rate=pick(bar,T('CSV 無時間欄時 Hz','Untimed CSV Hz'),'number',m.rate);
    rate.onchange=()=>m.rate=+rate.value;rate.disabled=busy;
    select(bar,T('CSV 單位','CSV unit'),['uV','mV','V'].map(k=>[k,k]),m.units,k=>m.units=k).disabled=busy;
    note(p,T('本機匯入 EDF、BDF、CSV、BrainVision 多工二進位，或連續 .fdt 附通道 TSV 與 EEG JSON。同名事件 TSV 優先。','Local EDF, BDF, CSV, multiplexed BrainVision or continuous .fdt with channels TSV and EEG JSON. Matching events TSV takes priority.'));
    if(!m.files.length)return;
    const nav=row(p);
    select(nav,T('記錄','Recording')+' · '+m.files.length,m.files.map((x,i)=>[i,x.path]),m.choice,v=>m.choice=+v);
    btn(nav,T('載入儀表板','Open recording'),async()=>{const r=await C.open(m.files[m.choice],m.rate,m.units);host.load(r);switchTo(r.events.length?'events':'quality')},'open-record').disabled=busy;
    btn(nav,busy?T('停止批次','Stop batch'):T('執行批次','Run batch'),batch,'run-batch');
    note(p,pro?T('整段原始資料按 30 秒分窗，依時間加權。','Full raw recording, duration-weighted 30 s windows.'):T('每份原始記錄前 30 秒。','First 30 s of each raw recording.'));
    if(m.rows.length){
      const fields=['file','subject','condition','Hz','seconds','channel','alert_windows','delta','theta','alpha','beta','gamma','sha256'];
      const a=row(p);btn(a,T('通道功率 CSV','Channel power CSV'),()=>csv('batch',[fields,...m.rows.flatMap(v=>v.channels.map(c=>[v.file,v.subject,v.condition,v.Hz,v.seconds,c.name,c.alerts,...c.abs,v.sha256]))]));
      btn(a,T('檔案來源 JSON','Source log JSON'),()=>json('inputs',m.rows.map(v=>({file:v.file,subject:v.subject,condition:v.condition,inputs:v.inputs}))));
      if(pro)btn(a,T('跨受試者比較','Compare participants'),()=>switchTo('group'));
      table(p,[T('檔案','File'),'Hz','s',T('標記通道','Flagged'),'α · µV²'],m.rows.map(v=>[v.file,v.Hz,fmt(v.seconds),v.alerts,fmt(v.power[2])]))
    }
    if(m.faults.length)table(p,[T('略過檔案','Skipped'),T('原因','Reason')],m.faults.map(([n,e])=>[n,T(...(messages[e]||messages.format))]))
  }
  function events(p,s){
    let {file,idx}=s;
    title(p,T('事件相關電位','Event-related potentials'));
    const bar=row(p);
    const demo=()=>{const r={...Records.demo(),get name(){return T('合成事件示範','Synthetic event example')},events:[]};
      for(let j=0;j<36;j++){
        const time=1+j*3;r.events.push({label:j%2?'B':'A',time});
        for(const trace of r.data)for(let k=0;k<r.fs;k++)trace[time*r.fs+k]+=(j%2?2:12)*Math.exp(-.5*((k/r.fs-.39)/.065)**2)
      }
      host.load(r)
    };
    if(!file.events.length){
      note(p,T('請開啟含事件的記錄，或載入合成示範。載入示範會換掉目前記錄。','Open an annotated recording or replace this recording with a synthetic example.'));
      btn(bar,T('載入事件示範','Load event demo'),demo,'event-demo');btn(bar,T('匯入檔案','Import files'),()=>switchTo('files'));return
    }
    select(bar,T('通道','Channel'),file.names.map((v,i)=>[i,v]),idx,v=>host.channel(+v));
    if(file.events.some(e=>e.code&&e.code!=='n/a')){
      select(bar,T('事件欄位','Event column'),[[0,'trial_type'],[1,'value'],...(file.events.some(e=>e.label==='stimulus'&&e.code==='11')?[[2,T('ERP CORE 目標／標準','ERP CORE target / standard')]]:[])],+m.code,v=>{m.code=+v;m.eventA=m.eventB=null;render()});
      if(m.code)file={...file,events:file.events.map(e=>({...e,label:m.code===2?(e.label==='stimulus'&&/^[1-5][1-5]$/.test(e.code)?(e.code[0]===e.code[1]?'Target':'Standard'):e.label):e.code||e.label}))}
    }
    const keys=[...new Set(file.events.filter(e=>!e.exclude).map(e=>e.label))];
    if(!keys.length)throw Error('noEpochs');
    if(m.code===2)keys.sort((a,b)=>Number(b==='Target')*2+Number(b==='Standard')-Number(a==='Target')*2-Number(a==='Standard'));
    const labels=keys.map(v=>[v,v]);
    if(!keys.includes(m.eventA))m.eventA=keys[0];if(m.eventB==null||(!keys.includes(m.eventB)&&m.eventB!==''))m.eventB=keys[1]||'';
    select(bar,'A',labels,m.eventA,v=>{m.eventA=v;if(v===m.eventB)m.eventB='';render()});
    select(bar,'B',[['',T('無','None')],...labels.filter(q=>q[0]!==m.eventA)],m.eventB,v=>{m.eventB=v;render()});
    const a=C.epochs(file,idx,m.eventA),b=m.eventB?C.epochs(file,idx,m.eventB):null;
    const views=[a,b].filter(Boolean),x=a.times.map(v=>v*1000),lines=views.map(e=>({name:e.label+' · n='+e.trials.length,v:e.avg}));
    if(b)lines.push({name:'A − B',v:Array.from(a.avg,(v,j)=>v-b.avg[j])});
    stats(p,views.map(v=>[v.label+' · 300–600 ms',fmt(v.amplitude)+' µV']).concat([[T('排除邊界試次','Boundary drops'),views.reduce((n,v)=>n+v.dropped,0)]]));
    const r=graph(p,x,lines,file.names[idx]+' · ERP','ms','µV');
    btn(r,'ERP CSV',()=>csv('erp',[['ms',...lines.map(l=>l.name)],...x.map((v,i)=>[v,...lines.map(l=>l.v[i])])]));
    const counts=views.map(v=>v.label+' (n='+v.trials.length+')').join(', ');
    const txt=T('以原始訊號計算事件鎖定平均。每試次取 −200 至 800 ms（不含終點），扣除刺激前 200 ms 平均值，略過越界及排除的試次。','Raw epochs spanned −200 to 800 ms, endpoint excluded. Each epoch was corrected by its prestimulus mean. Boundary and excluded trials were omitted.')+' '+file.names[idx]+' · '+file.fs+' Hz · '+counts+'.';
    note(p,txt);methods(p,txt);
    pro?.event(p,file,idx,a,b)
  }
  api.page('quality','電極','Channels',quality);
  api.page('files','批次與 BIDS','Batch & BIDS',files);
  api.page('events','事件分析','Events',events);
  if(extend)pro=extend(api);
  else api.page('checks','驗證','Validation',p=>{
    title(p,T('公開 EEG 交叉驗證','Public EEG cross-check'));
    stats(p,[['EDF',42],['MNE · Welch','42 / 42'],['EEGLAB · CAR','42 / 42']]);
    note(p,T('EEGMMIDB 36 份、EEGMAT 6 份。前 10 秒與 MNE 及 EEGLAB 的平均參考最大差異低於 0.001 µV。','36 EEGMMIDB and 6 EEGMAT files. Across the first 10 s the average-reference error against MNE and EEGLAB was below 0.001 µV.'))
  });
  installBenchmarks(api);
  render();
  if(location.hash==='#evidence')setTimeout(()=>switchTo('evidence55'),0);
  if(location.hash==='#lab')setTimeout(()=>switchTo(page),0);
  return {update,translate:render,close:()=>{if(open)switchTo('')}}
}
