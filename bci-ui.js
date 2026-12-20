/* Independent workspace, closed by default. No external request or persistent storage. */
(()=>{
  'use strict';
  const B=NeuroBCI,ref=NeuroStudy,full=typeof NeuroPrivate!=='undefined';
  const now=()=>performance.now(),T=(zh,en)=>document.documentElement.lang==='en'?en:zh;
  const pct=n=>(100*n).toFixed(2)+'%',fmt=(x,n=2)=>Number.isFinite(x)?x.toFixed(n):'—';
  const tags=['●','▲','■','◆'],C=['#60ebd2','#8ab8ff','#fbb674','#e0a2fc'];
  function el(p,tag,name='',cls=''){
    const n=document.createElement(tag);if(cls)n.className=cls;n.textContent=name;p.append(n);return n
  }
  const box=(p,c)=>el(p,'div','',c),row=p=>box(p,'brow'),note=(p,s)=>el(p,'p',s);
  const card=(p,s)=>{const b=box(p,'bcard');el(b,'h3',s);return b};
  function button(p,s,fn,hot=false){
    const n=el(p,'button',s,hot?'hot':'');n.type='button';n.onclick=fn;return n
  }
  function select(p,name,items,fn){
    const n=el(p,'select');n.setAttribute('aria-label',name);
    items.forEach(([v,s])=>el(n,'option',s).value=v);n.onchange=()=>fn(n.value);return n
  }
  function pick(p,label,accept,fn,folder=false,multi=false){
    const n=el(p,'input');n.type='file';n.hidden=true;n.accept=accept;
    if(folder)n.setAttribute('webkitdirectory','');
    n.multiple=folder||multi;
    n.onchange=async()=>{const a=Array.from(n.files);n.value='';if(a.length)await fn(a)};
    return button(p,label,()=>n.click())
  }
  function save(name,content){
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));
    a.href=url;a.download='NeuroAtlas-'+name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
  }
  function table(p,heads,data){
    const t=el(p,'table'),tr=el(el(t,'thead'),'tr');heads.forEach(h=>el(tr,'th',h));
    const body=el(t,'tbody');
    for(const cols of data){
      const line=el(body,'tr');
      for(const v of cols){
        const obj=typeof v==='object'&&v!==null,c=el(line,'td',obj?v.value:v);
        if(obj){c.className='bbar';el(c,'i').style.width=Math.min(100,100*v.width)+'%'}
      }
    }
    return t
  }
  function metrics(p,keys){
    const bar=box(p,'bmetrics'),cells=keys.map(k=>el(el(bar,'div',k,'bmetric'),'b','—'));
    return values=>cells.forEach((n,i)=>{if(n.textContent!==String(values[i]))n.textContent=values[i]})
  }
  const chart=(p,h,name)=>{
    const c=el(p,'canvas');c.style.height=h+'px';c.setAttribute('aria-label',name);
    return fn=>{
      const w=c.clientWidth;if(!w)return;
      const ratio=Math.min(devicePixelRatio||1,2);
      if(c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)){c.width=Math.round(w*ratio);c.height=Math.round(h*ratio)}
      const g=c.getContext('2d');g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
      g.font='12px system-ui';g.textBaseline='middle';fn(g,w,h)
    }
  };
  const pop=el(document.body,'dialog');pop.id='na75';pop.dataset.verbatim='';pop.setAttribute('aria-label','NeuroAtlas BCI');
  const entry=button(document.querySelector('.djbar')||document.querySelector('main'),'',()=>open('live'));
  entry.id='na75entry';entry.dataset.verbatim='';
  function rename(){entry.textContent=T('BCI 工作站','BCI lab')}
  rename();
  let cleanup=()=>{},page='live',draw=()=>{},token=0;
  const tools={el,box,row,note,card,button,select,pick,save,table,metrics,chart,pct,fmt,T};
  new MutationObserver(()=>{rename();if(pop.open)open(page)}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  function open(key){
    cleanup();cleanup=()=>{};draw=()=>{};token++;page=key;
    pop.replaceChildren();
    if(!pop.open)pop.showModal();
    const h=box(pop,'bhead');el(h,'b',T('腦機介面工作站','BCI workspace')+'  ·  V75');
    button(h,T('EN','繁中'),()=>document.querySelector('header .language').click());
    button(h,T('關閉','Close'),()=>pop.close());
    const nav=box(h,'bnav');
    for(const [id,z,e] of [['live','即時監看','Monitor'],['data','資料與場次','Datasets'],['study','模型與泛化','Transfer'],['visual','圖片與重建','Retrieval'],['loop','閉環實驗','Feedback']]){
      const tab=button(nav,T(z,e),()=>{if(page!==id)open(id)});tab.setAttribute('aria-pressed',String(id===key))
    }
    const p=box(pop,'bpage');
    if(key==='live'||key==='loop')live(p,key==='loop');
    if(key==='data')datasets(p);
    if(key==='study')study(p);
    if(key==='visual')visual(p);
    pop.scrollTop=0;requestAnimationFrame(()=>draw())
  }
  pop.addEventListener('close',()=>{cleanup();cleanup=()=>{};draw=()=>{};pop.replaceChildren();token++});
  window.addEventListener('resize',()=>{if(pop.open)draw()});
  function live(p,loop){
    const controls=row(p),status=el(p,'div','','bstatus');status.setAttribute('role','status');
    const set=metrics(p,loop?[T('完整試次','Trials'),T('訓練試次','Calibration'),T('已作答','Answered'),T('答對 / 作答','Correct / answered'),T('拒答','Abstained')]:
      [T('有效樣本','Samples'),T('缺失樣本','Lost samples'),T('中斷 / 格式','Breaks / invalid'),T('完整刺激','Epochs'),T('處理 P95','Feed P95')]);
    const grid=box(p,'bgrid'),left=card(grid,loop?T('刺激與回饋','Cue and feedback'):T('後側腦波 · 最近 5 秒','Posterior EEG · last 5 s')),
      right=card(grid,loop?T('四類校正與預測','Four-class decoder'):T('電位與通道品質','Voltage and channel quality'));
    const cue=loop?box(left,'bcue'):null,caption=note(left,''),traces=chart(left,loop?140:365,'EEG · µV');
    let angle=0;
    const scalp=loop?null:chart(right,245,'µV'),report=box(right,'blinks');
    if(!loop){
      const a=el(right,'input');a.type='range';a.min=-65;a.max=65;a.value=0;a.setAttribute('aria-label',T('旋轉電極','Rotate sensors'));
      a.oninput=()=>{angle=+a.value/57.3;draw()};
      note(right,T('拖動滑桿旋轉後側電極。橘色外圈標示過平或高振幅，僅供檢查。','Rotate posterior sensors. Orange outlines flag flat or high-amplitude leads for review.'))
    }
    const sub=card(p,loop?T('實驗紀錄','Trial log'):T('Oz 頻譜與同步性 · 最近 1 秒','Oz spectrum and synchrony · last second'));
    const spectrum=loop?null:chart(sub,145,'Oz · 1–45 Hz'),bands=box(sub,'blinks');
    const io=row(p);
    const exp=button(io,T('匯出訊號 CSV','Export signal CSV'),()=>{if(state?.stored)save('signal.csv',mon.csv())});
    const mark=button(io,T('記下標記','Mark sample'),()=>{if(state?.last!=null){marks.push({sample:state.last,ms:now()-start});status.textContent=T('已標記樣本 ','Marked sample ')+state.last}});
    button(io,T('匯出紀錄 JSON','Export run JSON'),()=>save('run.json',JSON.stringify({version:75,source,rate:100,model:loop?'prototype-cosine-v1':null,limit,coverage:(responses+rejects)?responses/(responses+rejects):null,channels:B.names,state,marks,trials,margin,calibration:counts(),stopReason},null,2)));
    note(p,T('開始新來源會重設本輪。停止後可匯出最近 30 分鐘的訊號，切頁或關閉即清除。離開分頁會停止接收。','A new source resets this run. Save the last 30 minutes before switching panels or closing. Background tabs stop reception.'));
    note(p,T('串列埠和 BLE UART 只接收 V66 格式的 17 通道、100 Hz CSV。處理時間只涵蓋每批解析與解碼，未包含裝置與畫面延遲。','Serial and BLE UART require the V66 17-channel 100 Hz CSV protocol. Timing covers chunk parsing and decoding only, excluding device and display delays.'));
    const pics=[];let mon,state,source='',start,marks=[],trials=[],next=0,lastUpdate=0,timer,frame,paused=false,pauseAt=0,limit=16,onsetFloor=-1,reader,ble,runId=0,running=false,stopReason='',delay=[],gap=0,
      learn=B.learner(),margin=.05,current=0,armed=false,calibration=true,out='',responses=0,correct=0,rejects=0,preview=true,rendered=0;
    const counts=()=>learn.counts.slice();
    if(loop)select(right,T('校正預算','Calibration budget'),[16,8,32,64].map(n=>[n,n+T(' 次校正',' calibration trials')]),v=>{if(!running)limit=+v});
    if(loop)select(right,T('拒答門檻','Margin'),[.05,.1,.2,.3].map(m=>[m,T('分差門檻 ','Min margin ')+m]),v=>margin=+v);
    if(loop){
      note(right,T('各符號先校正兩次，再依錯誤率的不確定性分配剩餘校正次數。測試時凍結模型，預測只用波形。示範訊號刻意加入可辨識的波形，請勿用來估計真人表現。','Start with two trials per cue. Allocate remaining calibration by uncertainty in error rates, then freeze for testing. Only waveforms enter predictions. Synthetic cues carry artificial patterns and cannot measure real accuracy.'));
      note(right,T('使用實體來源時，按「出題」後須由裝置在刺激出現時同步送出觸發。未同步的結果無法解讀。','For devices, present a cue and supply a synchronized onset pulse from the rig. Unsynchronized results cannot be interpreted.'))
    }
    let armedAt=0;
    function present(){
      if(armed)return;
      armedAt=now();
      current=calibration?learn.next():Math.floor(Math.random()*4);
      armed=true;onsetFloor=state?.last??-1;
      cue.textContent=tags[current];cue.style.color=C[current];
      if(pics[current]){cue.textContent='';const img=el(cue,'img');img.alt=tags[current];img.src=pics[current]}

      out=T('等待觸發','Awaiting trigger');
      marks.push({type:'requested',cue:current,ms:now()-start,afterSample:state?.last??-1})
    }
    function epoch(x,sample){
      if(!loop||!armed||sample<=onsetFloor)return;
      if((reader||ble)&&(now()-armedAt>1300||now()-armedAt<120||sample-onsetFloor>100)){armed=false;out=T('請確認裝置同步','Check synchronization');return}
      if(x.some(v=>Math.abs(v)>150)){armed=false;out=T('振幅超限，略過本次','High amplitude, skipped');return}
      armed=false;
      const phase=calibration?'fit':'test';
      let answer=null,diff=null;
      if(calibration){learn.train(x,current);out=T('已校正 ','Calibrated ')+tags[current];calibration=counts().reduce((a,b)=>a+b,0)<limit}
      else{
        const prediction=learn.predict(x,margin);answer=prediction.answer;diff=prediction.gap;
        if(answer===null)rejects++;else {responses++;if(answer===current)correct++}
        out=(answer===null?T('拒答','Abstain'):T('預測 ','Prediction ')+tags[answer])+T(' · 分差 ',' · gap ')+fmt(diff,3)
      }
      trials.push({phase,sample,cue:current,answer,gap:diff,margin,receivedMs:now()-start});
      bands.textContent=trials.slice(-8).map(r=>tags[r.cue]+' '+(r.phase==='fit'?'＋':r.answer===null?'—':r.answer===r.cue?'✓':'×')).join('　')
    }
    function reset(name){
      source=name;start=now();marks=[];trials=[];learn=B.learner();state=null;delay=[];next=responses=correct=rejects=0;
      armed=false;calibration=true;out='';rendered=0;mon=B.monitor(epoch);stopReason='';preview=false;
      if(cue){cue.textContent='＋';bands.textContent=''}
    }
    function ingest(s){
      const t=now(),before=state?.flags||0;state=mon.feed(s,t);
      if(armed&&state.flags>before){armed=false;out=T('訊號中斷，略過本次','Signal break. Trial skipped.')}
      delay.push(now()-t);if(delay.length>500)delay.shift()
    }
    function halt(msg){
      runId++;running=false;paused=false;cancelAnimationFrame(frame);clearInterval(timer);if(loop)for(const sel of right.querySelectorAll('select'))sel.disabled=false;reader?.stop();reader=null;
      if(ble?.gatt?.connected)ble.gatt.disconnect();ble=null;stopReason=msg;status.textContent=msg;
      if(state)draw()
    }
    function refresh(){
      if(!running)return;
      if(armed&&(reader||ble)&&now()-armedAt>1300){armed=false;cue.textContent='＋';out=T('未收到同步觸發，請重新出題','Trigger timed out. Present again.')}
      if(now()-lastUpdate>96){lastUpdate=now();draw()}
      frame=requestAnimationFrame(refresh)
    }
    function begin(name){
      halt('');reset(name);running=true;if(loop)for(const sel of right.querySelectorAll('select'))sel.disabled=true;status.textContent=name;draw();refresh();return runId
    }
    function demo(){
      begin(T('合成實驗 · 100 Hz','Synthetic experiment · 100 Hz'));
      timer=setInterval(()=>{
        if(paused)return;const goal=Math.floor((now()-start)/10);
        if(goal-next>400){halt(T('瀏覽器暫停，請重新開始。','Browser stalled. Restart the run.'));return}
        let chunk='';
        while(next<goal){
          const age=next%130-35;
          if(loop&&age===-1)present();
          if(loop&&age===60)cue.textContent='＋';
          chunk+=B.synth(next,loop?current:0,age);next++
        }
        if(chunk)ingest(chunk)
      },25)
    }
    button(controls,T('開始合成示範','Start synthetic demo'),demo,true);
    button(controls,T('接串列埠','Serial'),async()=>{
      if(!navigator.serial)return halt(T('瀏覽器不支援串列埠，請使用 CSV。','Serial unavailable. Use CSV.'));
      const id=begin('Web Serial');
      try{
        const port=await navigator.serial.requestPort();if(id!==runId)return;
        reader=VisionStream.session(port,s=>{if(id===runId)ingest(s)});
        await reader.run();if(id===runId)halt(T('裝置已離線','Device disconnected'))
      }catch{if(id===runId)halt(T('未選取或無法開啟串列埠','Serial canceled or unavailable'))}
    });
    button(controls,'BLE UART',async()=>{
      if(!navigator.bluetooth)return halt(T('瀏覽器不支援 BLE，請使用 CSV。','BLE unavailable. Use CSV.'));
      const id=begin('BLE UART'),service='6e400001-b5a3-f393-e0a9-e50e24dcca9e';
      try{
        const d=await navigator.bluetooth.requestDevice({filters:[{services:[service]}]});if(id!==runId)return;
        ble=d;d.addEventListener('gattserverdisconnected',()=>{if(id===runId)halt(T('BLE 已離線','BLE disconnected'))},{once:true});
        const g=await d.gatt.connect();if(id!==runId){g.disconnect();return}
        const channel=await (await g.getPrimaryService(service)).getCharacteristic('6e400003-b5a3-f393-e0a9-e50e24dcca9e');
        const dec=new TextDecoder();channel.addEventListener('characteristicvaluechanged',e=>{if(id===runId)ingest(dec.decode(e.target.value,{stream:true}))});
        await channel.startNotifications()
      }catch{if(id===runId)halt(T('未連上 BLE UART','BLE UART unavailable'))}
    });
    if(loop){
      button(controls,T('出題','Present cue'),()=>{if(running&&!paused&&(reader||ble)&&mon.rows.length>=8)present();else if(running)status.textContent=T('等待來源與基線','Waiting for input and baseline')});
      pick(io,T('選取四張刺激圖','Choose 4 cue images'),'.jpg,.jpeg,.png,.webp',files=>{
        if(running||files.length!==4||files.some(f=>f.size>4*1024*1024||!/^image\/(jpeg|png|webp)$/.test(f.type))){
          status.textContent=T('停止後再選四張圖，每張上限 4 MiB。','Stop first. Select four images up to 4 MiB each.');return
        }
        while(pics.length)URL.revokeObjectURL(pics.pop());
        files.forEach(f=>pics.push(URL.createObjectURL(f)));
        status.textContent=files.map((f,i)=>tags[i]+' '+f.name).join('  ')
      },false,true)
    }
    else pick(controls,T('回放 CSV','Replay CSV'),'.csv,.txt',async([f])=>{
      if(f.size>64*1024*1024)return halt(T('檔案上限 64 MiB','Limit 64 MiB'));
      const id=begin(T('本機回放','Local replay'));
      try{
        const lines=(await f.text()).trim().split(/\r?\n/);if(runId!==id)return;
        start=now();timer=setInterval(()=>{
          if(paused)return;const goal=Math.min(lines.length,Math.floor((now()-start)/10));
          if(next<goal){ingest(lines.slice(next,goal).join('\n')+'\n');next=goal}
          if(next>=lines.length)halt(T('回放結束','Replay complete'))
        },32)
      }catch{if(id===runId)halt(T('無法讀取','Read failed'))}
    });
    button(controls,T('暫停 / 恢復','Pause / resume'),()=>{
      if(!running)return;
      if(source==='Web Serial'||source==='BLE UART'){status.textContent=T('硬體請停止後重連，避免拼接中斷訊號。','For hardware, stop and reconnect to avoid joining broken intervals.');return}
      if(!paused){paused=true;pauseAt=now();status.textContent=T('已暫停','Paused')}
      else{start+=now()-pauseAt;paused=false;status.textContent=source}
    });
    button(controls,T('停止','Stop'),()=>halt(T('已停止','Stopped')));
    function hidden(){if(document.hidden&&running)halt(T('背景暫停','Stopped in background'))}
    document.addEventListener('visibilitychange',hidden);
    cleanup=()=>{halt('');while(pics.length)URL.revokeObjectURL(pics.pop());document.removeEventListener('visibilitychange',hidden)};
    draw=()=>{
      if(!mon)return;
      exp.disabled=mark.disabled=preview||!state?.stored;
      const recent=mon.rows,s=B.stats(recent),d=delay.slice().sort((a,b)=>a-b);
      if(loop){
        set([trials.length,counts().reduce((a,b)=>a+b,0),responses,correct+' / '+responses,rejects]);
        report.textContent=counts().map((n,i)=>tags[i]+' '+n).join('　');
        caption.textContent=(calibration?T('校正','Calibrating'):T('固定模型測試','Frozen test'))+' · '+out
      }else{
        set([state?.seen||0,state?.lost||0,(state?.resets||0)+' / '+(state?.flags||0),state?.emitted||0,fmt(d[Math.max(0,Math.ceil(d.length*.95)-1)],2)+' ms']);
        caption.textContent=s?(s.bad.length?T('請覆核 ','Review ')+s.bad.join(' '):T('17 通道均有變化','All 17 leads vary'))+T(' · 各軌 ±50 µV',' · ±50 µV per trace'):T('等待一秒完整訊號','Waiting for a complete second');
        scalp((g,w,h)=>head(g,w,h,recent.at(-1),s,angle));
        report.textContent='O1 / Oz  r = '+fmt(s?.corr[14])+'　O2 / Oz  r = '+fmt(s?.corr[16]);
        spectrum((g,w,h)=>{if(!s)return;const peak=Math.max(...s.power,.01);
          for(let i=0;i<45;i++){
            const step=(w-24)/45;g.fillStyle=i>=7&&i<12?C[0]:'#5b90d1';const v=s.power[i]/peak*(h-34);
            g.fillRect(10+i*step,h-23-v,step*.8,v);
            if(i%5===4)g.fillText(i===44?'Hz':String(i+1),8+i*step,h-10)
          }
        });
        bands.textContent=s?['δ','θ','α','β','γ'].map((k,i)=>k+' '+fmt(s.sums[i],1)).join('　')+' µV²':''
      }
      traces((g,w,h)=>{
        const ch=loop?[14,15,16]:[0,4,8,9,11,13,14,15,16],step=h/ch.length;
        g.strokeStyle='#203647';
        for(let i=0;i<=10;i++){let x=38+(w-46)*i/10;g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke()}
        ch.forEach((j,k)=>{
          const y=(k+.5)*step;g.fillStyle='#c0d2e5';g.fillText(B.names[j],5,y);
          g.strokeStyle=k%2?C[1]:C[0];g.beginPath();
          recent.forEach((r,i)=>{g.lineTo(38+(500-recent.length+i)*(w-46)/500,y-Math.max(-50,Math.min(50,r[j+2]))*step/106)});
          g.stroke()
        })
      })
    };
    reset(T('靜態合成預覽','Static synthetic preview'));preview=true;
    ingest(B.vector(500,i=>B.synth(i,0,i%130-35)).join(''));
    if(cue)cue.textContent='＋';status.textContent=source+' · '+T('尚未連接裝置','No device connected');
    if(loop)out=T('按「開始合成示範」','Start a synthetic demo')
  }
  function head(g,w,h,row,s,a){
    if(!row)return;
    const r=Math.min(w*.42,h*.44),x=w/2,y=h*.48;
    g.strokeStyle='#456276';g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke();
    for(let i=-2;i<=2;i++){g.beginPath();g.ellipse(x,y,r*Math.cos(i*.58),r,.2,0,Math.PI*2);g.stroke()}
    const points=B.names.map((n,i)=>{
      const [u,v]=Records.xy(n),z=Math.sqrt(Math.max(.01,1-u*u-v*v));
      return [x+r*(u*Math.cos(a)+z*Math.sin(a)),y+r*(v*1.84-1.22),i]
    });
    g.textAlign='center';
    for(const [px,py,i] of points){
      const v=row[2+i];g.fillStyle=v>=0?'#f99464':'#51abff';
      g.globalAlpha=.24+.76*Math.min(1,Math.abs(v)/22);g.beginPath();g.arc(px,py,Math.max(7,r*.103),0,Math.PI*2);g.fill();g.globalAlpha=1;
      if(s?.bad.includes(B.names[i])){g.strokeStyle=C[2];g.stroke()}
      g.fillStyle='#fff';g.fillText(B.names[i],px,py)
    }
    g.fillStyle='#b6cfe8';g.fillText('−22 µV     ·     Oz '+fmt(row[17],1)+' µV     ·     +22 µV',x,h-14);g.textAlign='left'
  }
  function datasets(p){
    const b=card(p,T('本機 BIDS 索引','Local BIDS index')),r=row(b),info=note(b,T('選擇資料夾，自動配對受試者、場次、任務、run 和事件表。檔案保留在本機。','Choose a folder to pair subjects, sessions, tasks, runs and event tables on this device.'));
    const status=metrics(p,[T('受試者','People'),T('場次編號','Sessions'),T('已配對','Paired'),T('不完整或衝突','Incomplete or conflict')]);
    const list=card(p,T('資料清單','Run inventory'));
    let manifest,selected=0;const result=box(p,'');
    function scan(files){
      selected++;result.replaceChildren();manifest=B.index(files);const a=manifest.records;
      status([new Set(a.map(f=>f.who)).size,new Set(a.map(f=>f.when)).size,manifest.ready.length,a.length-manifest.ready.length]);
      list.querySelector('table')?.remove();table(list,[T('記錄','Run'),'MiB',T('事件','Events'),T('狀態','Status')],a.slice(0,200).map(v=>[v.id,fmt(v.signal?.size/1048576,1),v.events?'✓':'—',v.conflict?T('衝突','Duplicate'):v.signal&&v.events?T('已配對','Paired'):'—']));
      info.textContent=T('僅顯示前 200 筆。已配對代表檔名相符，尚未核對觸發時間。','First 200 runs shown. Pairing is based on filenames only. Triggers require validation.');
      exportBtn.disabled=!a.length;
      if(full)NeuroPrivate.dataset(result,manifest,tools,()=>selected)
    }
    pick(r,T('選擇資料夾','Select folder'),'',scan,true);
    pick(r,T('選取多檔','Select files'),'.bdf,.edf,.tsv,.vhdr,.set',scan,false,true);
    const exportBtn=button(r,T('匯出索引','Save index'),()=>save('index.json',JSON.stringify(manifest.records.map(v=>({id:v.id,bytes:v.signal?.size,events:v.events?.name,conflict:!!v.conflict})),null,2)));
    exportBtn.disabled=true;
    note(list,T('可索引 EDF、BDF、SET、VHDR 和 events.tsv。匯出前請確認檔名中的代號可以分享。','Indexes EDF, BDF, SET, VHDR and events.tsv. Review identifiers before sharing.'));
    cleanup=()=>{selected++}
  }
  function study(p){
    const a=card(p,T('跨場次與跨人檢索','Cross-session and cross-person retrieval'));
    note(a,T('THINGS-EEG2 公開實驗。每一場先依圖片平均重複試次，再從 200 張中排名。隨機 Top 1 為 0.5%。','THINGS-EEG2 public study. Repeats are averaged by image within each session. Chance Top 1 is 0.5% among 200 candidates.'));
    const controls=row(a),s=metrics(p,[T('受試者','People'),T('場次 / 人','Sessions per person'),T('測試集呈現','Test presentations'),T('最高 Top 1','Best Top 1')]);
    const q=card(p,T('方法比較 · 受試者平均','Model comparison · participant means'));
    const labels={pre_whiten:T('刺激前白化','Pre-stimulus whitened'),cosine:T('餘弦','Cosine'),whiten:T('白化餘弦','Whitened cosine'),pre:T('刺激前餘弦','Pre-stimulus cosine'),ridge:'Ridge',fusion:'Ridge + EEGPT',eegpt:'EEGPT · Ridge'};
    const render=v=>{
      const d=v==='cross'?ref.cross:ref.within[v];
      q.querySelector('table')?.remove();
      const best=Math.max(...Object.values(d).map(m=>m[0].mean));
      s([ref.people,ref.sessions,ref.epochs.toLocaleString('en'),pct(best)]);
      table(q,[T('方法','Method'),'Top 1','95% CI','Top 5','MRR'],Object.entries(d).sort((a,b)=>b[1][0].mean-a[1][0].mean).map(([k,[one,five,mrr]])=>[labels[k],{value:pct(one.mean),width:one.mean/best},one.ci.map(pct).join(' – '),pct(five.mean),fmt(mrr.mean,3)]))
    };
    const options=Object.keys(ref.within).map(k=>[k,T('同人 · 場次 ','Within · session ')+k]);
    options.push(['cross',T('留一人 · 其他 9 人場次 1 至新人場次 2','Leave one out · donors S1 to new person S2')]);
    select(controls,T('訓練與測試','Train and test'),options,render);render(options[0][0]);
    button(controls,T('匯出實驗摘要','Export summary'),()=>save('study.json',JSON.stringify(ref,null,2)));
    note(q,T('信賴區間按人重抽樣。EEGPT 使用 17 個電極、250 ms 的單一片段。各方法輸入不同，屬探索性比較。','Bootstrap intervals resample people. EEGPT uses a single 250 ms patch with 17 electrodes. Inputs differ across methods. Exploratory results.'));
    const grid=box(p,'bgrid'),u=card(grid,T('校正預算 · 新人同圖','Calibration · new person, familiar images')),v=card(grid,T('跨人遷移矩陣','Transfer matrix'));
    const plot=chart(u,248,'Calibration · Top 1'),matrix=chart(v,248,'Session 1 to 2');
    note(u,T('青色為多樣性選樣，藍色為隨機選樣。以新人第一場的少量單次訊號校正偏移，第二場依圖片平均後評分。','Teal selects diverse stimuli. Blue averages random orders. Single trials from session 1 estimate an offset, scored on averaged session 2 responses.'));
    note(v,T('列為測試者，欄為來源。餘弦法第一場至第二場，對角線是同一人。','Rows are test people, columns are sources. Cosine S1 to S2. Diagonal cells use the same person.'));
    draw=()=>{
      plot((g,w,h)=>{
        const top=Math.max(...Object.values(ref.calibration).flat().map(o=>o.mean)) *1.13;
        for(let i=0;i<=4;i++){
          const y=h-32-i*(h-52)/4;
          g.fillStyle='#9fb5ca';g.fillText((top*i*25).toFixed(1)+'%',4,y);
          g.fillStyle='#24394b';g.fillRect(43,y,w-63,1)
        }
        for(const [l,k] of ['diverse','random'].entries()){
          g.fillStyle=g.strokeStyle=C[l];g.lineWidth=2;g.beginPath();
          ref.calibration[k].forEach((o,i)=>{
            const x=45+(w-70)*i/6,y=h-32-(h-52)*o.mean/top;
            g.lineTo(x,y);g.fillRect(x-3,y-3,6,6);
            if(!l)g.fillText(String(ref.budgets[i]),x-5,h-15)
          });g.stroke()
        }
      });
      matrix((g,w,h)=>{
        const side=Math.min((w-28)/10,(h-25)/10),ox=(w-side*10)/2;
        g.textAlign='center';ref.transfer.forEach((a,i)=>{
          g.fillStyle='#c2d2e3';g.fillText(String(i+1),ox-12,18+side*(i+.5));g.fillText(String(i+1),ox+side*(i+.5),9);
          a.forEach((n,j)=>{g.fillStyle='rgba(96,235,210,'+(.08+.92*Math.min(1,n/.16))+')';g.fillRect(ox+side*j,18+side*i,side-2,side-2)})
        })
      })
    };
    let gridTable=el(u,'details');el(gridTable,'summary',T('各預算數值','Show numerical results'));
    table(gridTable,[T('試次','Trials'),T('多樣性','Diverse'),T('隨機','Random')],ref.budgets.map((n,i)=>[n,pct(ref.calibration.diverse[i].mean),pct(ref.calibration.random[i].mean)]));
    const raw=el(v,'details');el(raw,'summary',T('矩陣數值','Matrix values'));table(raw,['S2 / S1',...B.vector(10,i=>i+1)],ref.transfer.map((r,i)=>[i+1,...r.map(pct)]));
    if(full)NeuroPrivate.features(p,tools)
  }
  function external(p){
    const h=card(p,T('未見類別 · 200 選 1','Unseen concepts · 200 candidates'));
    const a=ref.bank;
    note(h,T('用 16,540 張訓練圖片的 EEG 預測 CLIP 向量。測試的 200 個類別均未用於訓練，隨機 Top 1 為 0.5%。除標為單次的結果，皆先合併四場的同圖試次。','Fit EEG to CLIP using 16,540 images. All 200 evaluation concepts are held out. Chance Top 1 is 0.5%. All rows except single trials use image averages across four sessions.'));
    const lines={
      same_image:T('同人 · 圖片','Same person · image'),same_text:T('同人 · 文字','Same person · text'),
      loso_image:T('新人 · 圖片','New person · image'),loso_text:T('新人 · 文字','New person · text'),
      same_single:T('同人 · 單次圖片','Same person · single trial'),
      loso_single:T('新人 · 單次圖片','New person · single trial'),
      same_single_pre:T('同人 · 刺激前單次','Same · pre · single trial'),
      loso_single_pre:T('新人 · 刺激前單次','New · pre · single trial'),
      loso_shuffle_image:T('新人 · 圖片亂序','New · shuffled images'),
      pre_image:T('同人 · 刺激前圖片','Same · pre · image'),pre_text:T('同人 · 刺激前文字','Same · pre · text'),
      loso_pre_image:T('新人 · 刺激前圖片','New · pre · image'),loso_pre_text:T('新人 · 刺激前文字','New · pre · text'),
      shuffle_image:T('同人 · 圖片亂序','Same · shuffled images')
    };
    table(h,[T('方法','Method'),'Top 1','Top 5','MRR'],Object.entries(lines).map(([k,label])=>{
      const [a1,a5,mrr]=a.methods[k];return [label,pct(a1),pct(a5),fmt(mrr,3)]
    }));
    note(h,T('圖片以視覺向量排名，文字以 200 條英文類別描述排名。新人模型只用另外九人的訓練資料。統計按人等權平均。','Image retrieval ranks visual embeddings. Text retrieval ranks 200 English class prompts. New-person models train on the other nine participants. Participants receive equal weight.'))
  }
  function visual(p){
    if(ref.bank)external(p);
    const names=createEncoding(createMultiCore(Signal)).testNames;
    const x=card(p,T('新人與新圖 · 40 選 1','Unseen people and images · 40 candidates'));
    note(x,T('每折排除一人與 40 張圖。利用其他 9 人的 160 張圖學習 EEG 與 CLIP 的關係，再評估保留者第二場的逐圖平均。隨機 Top 1 為 2.5%。','Each fold excludes one person and 40 images. Fit EEG to CLIP using 160 images from nine donors. Evaluate averaged responses in the held-out person’s second session. Chance Top 1 is 2.5%.'));
    const label={eeg:'EEG',pre:T('刺激前','Pre-stimulus'),shuffled:T('打亂配對','Shuffled'),prior:T('無 EEG','No EEG')};
    table(x,[T('輸入','Input'),'Top 1','Top 5','MRR'],Object.entries(ref.novel).map(([k,v])=>[label[k],pct(v[0].mean),pct(v[1].mean),fmt(v[2].mean,3)]));
    const scores=card(p,T('8 × 8 色彩重建 · 對照','8 × 8 color reconstruction · controls'));
    const mode=select(scores,T('方法','Method'),[['rgb','Ridge'],['ddpm','CLIP + DDPM']],render);
    function render(k){
      scores.querySelector('table')?.remove();
      table(scores,[T('條件','Input'),'Pixel r','Global SSIM',T('二選一','2-way'),'MSE'],Object.entries(ref[k]).map(([key,v])=>[label[key],fmt(v[0].mean,4),fmt(v[1].mean,4),pct(v[2].mean),fmt(v[3].mean,4)]))
    }
    render(mode.value);
    note(scores,T('二選一基準為 50%。MSE 越低越好。兩種方法都沒有穩定勝過無 EEG 對照，請勿將生成色塊當成看見的內容。','Chance is 50% in two-way comparisons. Lower MSE is better. Neither model consistently beats the no-EEG control. These color estimates cannot identify what a person saw.'));
    const a=card(p,T('檢查候選名次','Review candidate ranks'));
    const bar=row(a),choice=select(bar,T('案例','Case'),ref.examples.map((r,i)=>[String(i),T('案例 ','Case ')+(i+1)]),()=>show());
    const margin=select(bar,T('分差拒答','Margin'),[0,.01,.03,.05].map(m=>[m,T('最小分差 ','Min gap ')+m]),()=>show());
    let gallery='fold',count=5;
    const options=[['fold',T('40 選 1 · 圖片','40 · image')]];
    if(ref.bank)options.push(['image',T('200 選 1 · 圖片','200 · image')],['text',T('200 選 1 · 文字','200 · text')]);
    const source=select(bar,T('候選集','Gallery'),options,k=>{
      if(k==='local')return;
      gallery=k;examples=k==='fold'?ref.examples:ref.bank.examples[k];
      choice.replaceChildren();examples.forEach((s,i)=>el(choice,'option',T('案例 ','Case ')+(i+1)).value=i);
      limit.disabled=k==='fold';reveal=false;show()
    });
    const limit=select(bar,T('名次','Ranks'),[5,10,20].map(v=>[v,'Top '+v]),v=>{count=+v;show()});limit.disabled=true;
    const msg=note(a,''),cards=row(a),actual=note(a,'');
    const preview=row(a),images=new Map(),urls=[];let examples=ref.examples,reveal=false;
    const revealBtn=button(bar,T('揭曉答案','Reveal'),()=>{reveal=!reveal;show()});
    button(bar,T('下一筆','Next'),()=>{choice.selectedIndex=(choice.selectedIndex+1)%examples.length;reveal=false;show()});
    pick(bar,T('配對本機 JPG','Pair local JPGs'),'.jpg,.jpeg',files=>{
      images.clear();
      for(const f of files){
        const j=names.indexOf(f.name.replace(/\.jpe?g$/i,''));
        if(j>=0&&f.size<=8*1024*1024)images.set(j,f)
      }show()
    },false,true);
    function clear(){while(urls.length)URL.revokeObjectURL(urls.pop())}
    function show(){
      const r=examples[choice.selectedIndex];if(!r)return;
      clear();cards.replaceChildren();preview.replaceChildren();
      const gap=r.score[0]-r.score[1],abstain=gap<+margin.value;
      msg.textContent=(r.subject?T('本機個人結果','Local results'):T('公開範例 · 10 人分數平均','Example · scores averaged across ten people'))+' · '+T('分差 ','Gap ')+fmt(gap,4)+(abstain?T(' · 拒答',' · Abstain'):'');
      if(!abstain)r.top.slice(0,count).forEach((id,i)=>{
        const t=box(cards,'bthumb');el(t,'b','#'+(i+1)+'  '+fmt(r.score[i],3));
        if(gallery!=='text'&&images.has(id)){
          const img=el(t,'img');img.alt=names[id];img.src=URL.createObjectURL(images.get(id));urls.push(img.src)
        }
        el(t,'span',(gallery==='text'?'a photo of a ':'')+names[id].slice(0,-4).replaceAll('_',' '))
      });
      revealBtn.textContent=reveal?T('隱藏答案','Hide answer'):T('揭曉答案','Reveal');
      actual.textContent=reveal?T('目標 ','Target ')+names[r.target].slice(0,-4).replaceAll('_',' '):'';
      if(full&&(gallery==='fold'||gallery==='local'))NeuroPrivate.preview(preview,r,tools,label)
    }
    if(full)NeuroPrivate.load(bar,tools,a=>{examples=a;reveal=false;gallery='local';limit.disabled=true;
      if(!source.querySelector('[value=local]')){const opt=el(source,'option',T('本機','Local'));opt.value='local';opt.disabled=true}
      source.value='local';choice.replaceChildren();a.forEach((s,i)=>el(choice,'option','S'+s.subject+' · '+(i+1)).value=i);show()});
    cleanup=clear;show()
  }
  if(['#bci','#feedback','#transfer','#retrieval','#datasets'].includes(location.hash)){
    open(({'#feedback':'loop','#transfer':'study','#retrieval':'visual','#datasets':'data'})[location.hash]||'live')
  }
})();
