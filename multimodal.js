/* V57 | Common time in EEG seconds. Track samples stay on their own clocks. */
'use strict';
function createMultiCore(S){
  const finite=Number.isFinite;
  const at=(t,s)=>s.offset+(1+(s.ppm||0)/1e6)*t;
  const local=(t,s)=>(t-s.offset)/(1+(s.ppm||0)/1e6);
  const index=(t,s)=>Math.ceil(local(t,s)*s.fs-1e-7);
  function range(s,a,b,partial=false){
    if(!(a<b)||!finite(a+b+s.fs+s.offset)||!(s.fs>0))return null;
    if(!partial&&(a<s.offset-1e-8||b>at(s.duration,s)+1e-8))return null;
    const i=Math.max(0,index(a,s)),j=Math.min(s.count,index(b,s));
    return i<j?[i,j]:null
  }
  function row(file,i){
    return {name:file.names[i],fs:file.fs,count:file.count,duration:file.duration,offset:0,
      slice:(a,b)=>file.data?.[i]?.subarray?file.data[i].subarray(a,b):file.slice(a,b,i)[i]}
  }
  function rms(s,a,b,q){
    const r=range(s,a,b);if(!r)return null;
    let total=0,n=0,flat=true;
    for(const x of s.pcm||[s.slice(...r)]){
      const seg=s.pcm?x.subarray(...r):x;
      for(const v of seg){total+=v*v;n++;if(v!==seg[0])flat=false}
    }
    if(q&&flat&&n>=2)q.push(s.name);
    return finite(total)&&n?Math.sqrt(total/n):null
  }
  function power(e,a,b,band,q){
    const r=range(e,a,b);if(!r||S.bands[band][3]>e.fs/2)return null;
    const data=e.slice(...r);
    if(q&&data.every(x=>x===data[0]))q.push(e.name);
    const v=S.spectrum(data,e.fs).abs[band];
    return finite(v)?v:null
  }
  function features(e,tracks,a,b,band,cues=[]){
    const rows=[];
    if(b-a>600.000001)throw Error('limit');
    for(let k=0;k+2<=b-a+1e-8;k+=2){
      const t=a+k,flat=[];
      const p=power(e,t,t+2,band,flat),bad=flat.length>0;
      const invalid=[];
      const v=tracks.map(s=>{
        const before=flat.length,x=rms(s,t,t+2,flat);
        invalid.push(flat.length>before);return x
      });
      rows.push({t,p,v,flat,bad,invalid,
        cues:cues.filter(c=>c.start<t+2&&c.start+c.duration>t).map(c=>c.text).join(' | ')})
    }
    return rows
  }
  // Positive lag pairs EEG at t with the other stream at t + lag.
  function correlate(rows,j,lag=0){
    let n=0,x=0,y=0,xx=0,yy=0,xy=0;
    for(let i=0;i<rows.length;i++){
      const a=rows[i].p,b=rows[i+lag]?.v[j];
      if(!finite(a)||!finite(b)||rows[i].bad||rows[i+lag]?.invalid?.[j])continue;
      const dx=a-x,dy=b-y;
      n++;x+=dx/n;y+=dy/n;xx+=dx*(a-x);yy+=dy*(b-y);xy+=dx*(b-y)
    }
    return {n,r:n>=4&&xx>0&&yy>0?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):null}
  }
  function events(e,cues,a,b,band){
    const seen=new Set(),rows=[];
    for(const c of cues){
      const t=c.start;
      if(t<a||t>=b||seen.has(t))continue;
      seen.add(t);
      if(t-2<a||t+2>b)continue;
      const flat=[],before=power(e,t-2,t,band,flat),after=power(e,t,t+2,band,flat);
      if(!flat.length&&finite(before)&&finite(after))rows.push({t,before,after,delta:after-before,text:c.text})
    }
    return {rows,total:seen.size,delta:rows.length?rows.reduce((s,r)=>s+r.delta,0)/rows.length:null}
  }
  function subtitles(src,base=0,step=2){
    const out=[],s=src.replace(/^\uFEFF/,'').trim().replace(/\r\n?/g,'\n');
    function add(start,duration,text){
      if(!finite(start+duration)||duration<=0||!text.trim()||text.length>2000||out.length>=5000)throw Error('cue');
      out.push({start,duration,text:text.trim(),kind:'text'})
    }
    function seconds(v){
      const m=v.match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d)(?:[.,](\d{1,3}))?$/);
      if(!m)throw Error('time');
      return Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number('0.'+(m[4]||0))
    }
    const lines=s.split('\n');
    if(s.includes('-->')||s.startsWith('WEBVTT')){
      for(const block of s.split(/\n[ \t]*\n+/)){
        const list=block.split('\n'),i=list.findIndex(x=>x.includes('-->'));
        if(i<0){if(/^(?:WEBVTT|NOTE|STYLE|REGION)\b/.test(block))continue;throw Error('cue')}
        const times=list[i].trim().split(/\s*-->\s*/);
        const start=seconds(times[0]),end=seconds(times[1].split(/\s/)[0]);
        add(start,end-start,list.slice(i+1).join(' '))
      }
    }else if(/^onset[,\t]duration[,\t](?:text|label|trial_type)$/i.test(lines[0])){
      const sep=lines.shift().includes('\t')?'\t':',';
      for(const line of lines){
        if(!line.trim())continue;
        const [a,b,...c]=line.split(sep);
        if(!a.trim()||!b?.trim())throw Error('cue');
        add(+a,+b,c.join(sep).replace(/^"(.*)"$/,'$1').replaceAll('""','"'))
      }
    }else{
      if(/^(?:onset|start)[,\t]/i.test(lines[0]))throw Error('header');
      for(const line of lines)if(line.trim())add(base+out.length*step,step,line)
    }
    if(!out.length)throw Error('empty');
    return out
  }
  // Native min/max per screen column. Empty timeline regions remain empty.
  function envelope(s,a,b,width){
    const pair=range(s,a,b,true),low=new Float32Array(width).fill(Infinity),high=new Float32Array(width).fill(-Infinity);
    let peak=0;
    if(pair){
      const [first,last]=pair,scale=width/(b-a),dt=scale*(1+(s.ppm||0)/1e6)/s.fs;
      for(let start=first;start<last;start+=131072){
        const data=s.slice(start,Math.min(last,start+131072)),x=(at(start/s.fs,s)-a)*scale;
        for(let j=0;j<data.length;j++){
          const i=Math.max(0,Math.min(width-1,Math.floor(x+j*dt+1e-8))),v=data[j];
          if(v<low[i])low[i]=v;if(v>high[i])high[i]=v;
          peak=Math.max(peak,Math.abs(v))
        }
      }
    }
    return {low,high,peak}
  }
  return {at,local,range,row,rms,power,features,correlate,events,subtitles,envelope}
}
if(typeof module!=='undefined')module.exports=createMultiCore;


function createMultimodal({root,host,T,stop,dj,sessions,ctx,text,line,lim,fmt,quiet}){
  const M=createMultiCore(Signal),colors=['#4ce8d2','#ffb275','#86b8ff','#e39cfc','#a7de81','#ff93ac','#a8a1ff'],
    el=(p,tag='div',label='',css='')=>{const n=document.createElement(tag);n.className=css;n.textContent=label;p.append(n);return n},
    box=(p,css)=>el(p,'div','',css),bar=p=>box(p,'mmBar'),note=(p,s)=>el(p,'p',s),
    btn=(p,s,fn,id)=>{const n=el(p,'button',s);n.type='button';n.onclick=fn;if(id)n.dataset.mm=id;return n},
    sel=(p,s,items,value,fn,id)=>{
      const n=el(el(p,'label',s),'select');
      for(const [key,title] of items)el(n,'option',title).value=key;
      n.value=value;n.onchange=()=>fn(n.value);if(id)n.dataset.mm=id;return n
    },
    num=(p,s,v,fn,id,min=-86400,max=86400)=>{
      const n=el(el(p,'label',s),'input');n.type='number';n.min=min;n.max=max;n.step='any';n.value=fmt(v,6);
      n.onchange=()=>{if(n.value===''||!n.validity.valid){n.value=fmt(v,6);return}v=+n.value;fn(v)};
      if(id)n.dataset.mm=id;return n
    },
    title=(p,t)=>el(p,'h3',t),sec=t=>fmt(t,3)+' s',bandName=()=>Signal.bands[band][0]+' '+Signal.bands[band][1],
    trigger=btn(root.querySelector('.vtools'),'',()=>open?close():launch(),'open'),
    panel=el(root,'section','','mmPanel');
  panel.hidden=true;panel.id='multi';panel.dataset.verbatim='';trigger.className='vhot';
  root.querySelector('.vstrip').after(panel);trigger.setAttribute('aria-controls','multi');
  let file,idx,open=false,tracks=[],cues=[],stamp=0,job=0,addStep=2,rate=256,units='uV',demo=false,offset=0,
    a=0,b=30,pos=0,left=0,right=30,band=2,lag=0,filter='all',cuePage=0,lastKey,drag,busy=false,level=.35,
    wave,head,pic,caption,readout,play,slider,inA,inB,msg,metrics,sampleLine,control,details,chart,
    audio,source,gain,raf=0,active=false,origin=0,clock,until,engine=0;
  const eeg=()=>M.row(file,idx),music=()=>tracks.find(x=>x.pcm),visible=()=>[eeg(),...tracks],
    shown=()=>cues.map(c=>({...c,start:c.start+(c.link?offset:0)})).sort((x,y)=>x.start-y.start),
    say=t=>{if(msg)msg.textContent=t},
    localTrack=(name,data,fs,extra={})=>({name,fs,count:data.length,duration:data.length/fs,offset:0,ppm:0,slice:(i,j)=>data.subarray(i,j),...extra}),
    toneName=s=>s.demo?T('合成樂句','Synth loop'):s.name;

  // V57 | Browser-local media and stimulus analysis.
  const E=createEncoding(M);
  const vision=createVisionDesk({T,el,box,bar,btn,note,sel,host,E,ctx,text,line,lim,fmt,pause,
    seek,openPhotos:()=>{photoPane.open=true;photoPane.scrollIntoView({block:'start'})}});
  let movie=null,videoStage,videoLine,screen,modelPane,clockPane,latestFit,clockTarget,clockText='',
    selectedPredictor='music',tolerance=25,lastReport=null,lagBins=16,ridge=.1,plotRedraw;
  const unitOf=s=>s.pcm?'FS':s.feature?'a.u.':'µV';
  function dropVideo(){
    if(!movie)return;
    const {video,url}=movie;
    movie=null;
    video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url)
  }
  function clearMedia(){
    dropVideo();latestFit=null;clockTarget=null;lastReport=null;clockText='';plotRedraw=null;
    selectedPredictor='music';tolerance=25
  }
  async function loadVideo(f,key){
    const video=document.createElement('video'),url=URL.createObjectURL(f);
    video.playsInline=true;video.preload='metadata';video.muted=true;video.volume=.35;
    try{
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('format')),15000);
        video.onerror=()=>{clearTimeout(timer);reject(Error('format'))};
        video.onloadedmetadata=()=>{clearTimeout(timer);resolve()};
        video.src=url
      });
      if(!Number.isFinite(video.duration)||video.duration<=0||video.videoWidth<=0||key!==job)throw Error('format');
      video.onerror=null;video.onloadedmetadata=null;
      prepare();dropVideo();movie={video,url,name:f.name,offset:0,ppm:0,duration:video.duration,starting:false,blocked:false};
      clockTarget=movie;latestFit=null;lastReport=null;render()
    }catch(error){video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);throw error}
  }
  function videoFollow(){
    if(!movie||!videoStage)return;
    const entry=movie,v=entry.video,state=E.videoState(entry,pos),{live,position,rate}=state;
    videoStage.hidden=!live;screen.classList.toggle('mmHasVideo',live);
    if(!live){if(!v.paused)v.pause();videoLine.textContent=T('影片不在這個時間範圍','Outside video interval');return}
    const d=v.currentTime-position;
    if(!active){
      if(!v.paused)v.pause();
      if(Math.abs(d)>.0005)v.currentTime=position
    }else{
      if(Math.abs(d)>.12&&!v.seeking&&v.readyState>=1)v.currentTime=position;
      if(Math.abs(v.playbackRate-rate)>.0000001)v.playbackRate=rate;
      if(v.paused&&!entry.starting&&!entry.blocked&&!v.ended){
        entry.starting=true;
        const token=engine;
        v.play().then(()=>{if(movie!==entry||!active)v.pause()}).catch(()=>{
          if(active&&entry===movie&&token===engine){
            entry.blocked=true;pause();say(T('影片無法播放。請靜音後重試或換用支援的編碼。','Video playback blocked. Mute it or use a supported codec.'))
          }
        }).finally(()=>entry.starting=false)
      }
    }
    videoLine.textContent=T('影片 ','Video ')+sec(position)+' / '+sec(entry.duration)+(v.seeking?T(' · 定位中',' · Seeking'):'')
  }
  function movieView(parent){
    if(!movie)return;
    videoStage=box(parent,'mmVideo');videoStage.append(movie.video);
    movie.video.setAttribute('aria-label',movie.name);movie.video.controls=false
  }
  function movieControls(p){
    if(!movie)return;
    const row=bar(p);row.classList.add('mmVideoRow');
    el(row,'strong',movie.name);videoLine=el(row,'span');
    const label=()=>movie.video.muted?T('開啟影片聲音','Enable video sound'):T('影片靜音','Mute video');
    const sound=btn(row,label(),()=>{movie.video.muted=!movie.video.muted;sound.textContent=label()},'video-sound');
    btn(row,T('定位起點','Go to start'),()=>seek(movie.offset),'video-home');
    btn(row,T('移除影片','Remove video'),()=>{pause();dropVideo();lastReport=null;clockTarget=null;render()},'video-remove')
  }
  function timingRow(p,s){
    if(!s)return;
    const row=bar(p);el(row,'strong',T('影片','Video')+' · '+s.name);
    num(row,T('偏移 s','Offset s'),s.offset,v=>{s.offset=v;render()},'movie-offset',-1e8,1e8);
    num(row,T('漂移 ppm','Drift ppm'),s.ppm,v=>{s.ppm=v;render()},'movie-drift',-100000,100000);
    btn(row,T('起點對齊游標','Start at cursor'),()=>{s.offset=pos;render()},'movie-sync')
  }
  function problem(e){
    const messages={
      anchors:['請提供至少兩組不重複的共同標記，時間用秒。','Supply two or more distinct pairs in seconds.'],
      pulseCount:['兩端脈衝數不同，請用成對時間表。','Pulse counts differ. Use a paired table.'],
      agreement:['標記跨度太短、配對不一致或漂移超過 10%，未套用。','Short anchor span, inconsistent pairs or drift over 10%. Nothing applied.'],
      length:['請選取 20 至 600 秒的重疊區間，EEG 至少 32 Hz。','Choose 20–600 s of overlap and EEG at 32 Hz or faster.'],
      rate:['刺激特徵至少需要 32 Hz。','Stimulus features must be sampled at 32 Hz or faster.'],
      variation:['訓練或測試區段缺少變化，請檢查刺激時間及平坦訊號。','No variation in a training or test segment. Check cue timing and flat signals.'],
      clock:['請使用等間隔的時間欄。','Use uniformly spaced feature timestamps.'],
      coverage:['所選區間資料不完整。','Incomplete data in the chosen interval.']
    };
    return T(...(messages[e.message]||['請檢查檔案格式與數值。','Check the file format and numeric values.']))
  }
  function clockTools(p){
    const targets=[...(movie?[movie]:[]),...tracks];
    if(!targets.length){note(p,T('請先加入影片、音樂、特徵或同步訊號。','Add a video, music, feature or signal first.'));return}
    if(!targets.includes(clockTarget)){clockTarget=targets[0];latestFit=null;lastReport=null}
    const r=bar(p),who=clockTarget;
    const choices=targets.map((s,i)=>[i,(i+1)+' · '+toneName(s)]);
    sel(r,T('校時目標','Target'),choices,targets.indexOf(who),v=>{clockTarget=targets[+v];lastReport=null;latestFit=null;render()},'target');
    num(r,T('容許誤差 ms','Tolerance ms'),tolerance,v=>{tolerance=v;latestFit=null;render()},'tolerance',.01,1000);
    note(p,T('兩端至少各有兩次共同事件，建議四次以上並涵蓋整段。可貼表格，或偵測同一串同步脈衝。只用實際觸發器或回錄訊號，請勿以腦波與音樂的相關峰校時。','Use at least two shared events, preferably four or more across the recording. Paste pairs or detect matching sync pulses. Use physical triggers or loopback signals. Neural responses can be delayed.'));
    const grid=box(p,'mmSyncGrid'),left=box(grid,'mmCard'),right=box(grid,'mmCard');
    const l=el(left,'label',T('成對時間，單位秒','Paired times in seconds')),area=el(l,'textarea');
    area.rows=4;area.spellcheck=false;area.dataset.mm='anchors';area.placeholder='eeg_s,track_s,id\n1.5,1,A\n101.51,101,B';
    area.value=clockText;
    const buttonRow=bar(left),f=el(buttonRow,'input');f.type='file';f.accept='.csv,.tsv,.txt';f.hidden=true;f.dataset.mm='file-clock';
    btn(buttonRow,T('讀取時間表','Load pairs'),()=>f.click(),'clock-file');
    title(right,T('共同脈衝','Shared pulses'));
    const native=[...(file.sync||[]),...available()],choices2=native.map((s,i)=>[i,s.name+(s.digital?' · counts':' · µV')]);
    let master=native[Math.max(0,native.findIndex(x=>/trig|sync|ttl|status/i.test(x.name)))],
      secondary=who===movie?tracks[0]:who,lvl=1,lvl2=1;
    const z=bar(right);
    sel(z,T('主檔','Master'),choices2,native.indexOf(master),x=>master=native[+x],'master-pulse');
    num(z,T('上升閾值','Rising threshold'),lvl,v=>lvl=v,'master-level',-1e9,1e9);
    if(tracks.length){
      const z=bar(right);
      sel(z,T('對照軌','Other'),tracks.map((s,i)=>[i,toneName(s)+' · '+unitOf(s)]),tracks.indexOf(secondary),x=>secondary=tracks[+x],'aux-pulse');
      num(z,T('上升閾值','Rising threshold'),lvl2,v=>lvl2=v,'aux-level',-1e9,1e9)
    }
    const out=box(p,'mmReport');out.setAttribute('role','status');
    function showFit(fit,applied=false){
      out.replaceChildren();const row=bar(out);
      el(row,'strong',applied?T('已校時','Applied'):T('預覽','Preview'));
      el(row,'span',toneName(who)+' · '+T('偏移 ','Offset ')+sec(fit.offset)+' · '+fmt(fit.ppm,3)+' ppm');
      el(row,'span',T('採用 ','Used ')+fit.n+' / '+fit.total+' · RMS '+fmt(1000*fit.rmse,3)+' ms · '+T('最大誤差 ','Max ')+fmt(fit.max*1000,3)+' ms');
      if(!applied)btn(row,T('套用校時','Apply clock'),()=>{
        if(latestFit!==fit||who!==clockTarget)return;
        Object.assign(who,{offset:fit.offset,ppm:fit.ppm});lastReport=fit;latestFit=null;render()
      },'apply-clock').className='vhot';
      btn(row,T('匯出殘差','Export residuals'),()=>host.saveCSV([['id','eeg_s','track_s','residual_ms','used','offset_s','ppm'],
        ...fit.points.map(q=>[q.id,q.y,q.x,q.residual*1000,Number(q.keep),fit.offset,fit.ppm])],'Clock'),'clock-csv');
      if(fit.n<3)note(out,T('兩點可決定直線，沒有多餘的點能檢查誤差。','Two points determine the line. No redundant point remains for verification.'));
      if(fit.total>fit.n)note(out,T('排除標記 ','Excluded anchors ')+fit.points.filter(x=>!x.keep).map(x=>x.id).join(', '));
      note(out,T('標記跨度 ','Anchor span ')+sec(fit.span)+T('。範圍外為外推。',' · Times outside the anchors are extrapolated.'))
    }
    function estimate(fn){
      latestFit=null;out.replaceChildren();
      try{const fit=E.fitClock(fn(),tolerance/1000);latestFit=fit;showFit(fit)}
      catch(e){out.textContent=problem(e)}
    }
    area.oninput=()=>{clockText=area.value;latestFit=null;out.replaceChildren()};
    btn(buttonRow,T('估計偏移與漂移','Fit clock'),()=>estimate(()=>E.pairs(area.value)),'clock-fit');
    f.onchange=async()=>{
      const file=f.files[0];if(!file)return;
      if(file.size>524288){out.textContent=problem(Error('format'));return}
      try{const v=await file.text();if(!p.isConnected||clockTarget!==who)return;
        area.value=clockText=v;estimate(()=>E.pairs(v))}catch{out.textContent=problem(Error('format'))}
    };
    if(tracks.length)btn(right,T('偵測並配對脈衝','Detect & match pulses'),()=>estimate(()=>E.edgePairs(master,secondary,lvl,lvl2)),'pulse-fit');
    else note(right,T('先匯入與影片共用時鐘的脈衝訊號。','Load a pulse track recorded on the video clock.'));
    const matched=E.matching((file.events||[]).map(c=>({id:c.label,t:c.time})),cues.filter(c=>c.link).map(c=>({id:c.text,t:c.start})));
    if(matched.length>=2)btn(buttonRow,T('匹配同名標註','Match unique labels'),()=>estimate(()=>matched),'match');
    if(latestFit)showFit(latestFit);
    else if(lastReport&&lastReport.offset===who.offset&&lastReport.ppm===who.ppm)showFit(lastReport,true)
  }


  function encodingPanel(p){
    plotRedraw=null;
    const predictors=[];
    if(music())predictors.push(['music',T('音樂強度 · RMS','Music envelope · RMS'),music()]);
    for(const [i,s] of tracks.entries())if(s.feature)predictors.push(['feature'+i,s.name,s]);
    if(shown().some(x=>x.kind==='text')){
      predictors.push(['onset',T('文字起點數','Text onset count'),null],['length',T('起點加權字元數','Characters at onset'),null])
    }
    const info=T('使用刺激及其過去的數值預測所選 EEG。以 32 Hz 分箱，前 70% 訓練，後 30% 留作測試。分界處略過一段延遲窗。','Predict the selected EEG from current and past stimulus bins at 32 Hz. Train on the first 70%, then test on the last 30% with a lag buffer at the boundary.');
    note(p,info);
    if(!predictors.length){
      note(p,T('請加入音樂、文字起點，或 time_s,value 的等間隔刺激特徵表。','Add music, timed text or a regular time_s,value feature file.'));return
    }
    const row=bar(p),output=box(p,'mmOutput');
    output.setAttribute('role','status');
    function invalidate(){output.replaceChildren();plotRedraw=null}
    if(!predictors.some(x=>x[0]===selectedPredictor))selectedPredictor=predictors[0][0];
    sel(row,T('刺激','Stimulus'),predictors,selectedPredictor,v=>{selectedPredictor=v;invalidate()},'predictor');
    sel(row,T('最大延遲','Lag span'),[[8,'250 ms'],[16,'500 ms'],[32,'1,000 ms']],lagBins,v=>{lagBins=+v;invalidate()},'lag-span');
    sel(row,'Ridge λ',[.01,.1,1,10].map(x=>[x,String(x)]),ridge,v=>{ridge=+v;invalidate()},'ridge');
    function run(){
      pause();invalidate();
      const [mode,name,source]=predictors.find(x=>x[0]===selectedPredictor);
      try{
        const signal=eeg(),data=E.series(signal,source,shown(),mode,a,b),m=E.encode(data,lagBins,ridge),ctrl=E.shifts(data,m);
        const {weights:coefficients}=m;
        const stats=box(output,'mmScores');
        for(const [title,val] of [[T('測試相關 r','Test r'),fmt(m.r,4)],['R²',fmt(m.r2,4)],[T('錯位對照 r','Shifted r'),fmt(m.shifted,4)],[T('訓練 / 測試點數','Train / test bins'),m.train+' / '+m.test]]){
          const card=box(stats,'mmScore');el(card,'span',title);el(card,'b',val)
        }
        const shifts=bar(output);
        el(shifts,'strong',T('錯位對照中位數 r ','Median shifted r ')+fmt(ctrl.median,4));
        el(shifts,'span',T('測試 r 嚴格勝過 ','Test r beats ')+(ctrl.wins??'—')+' / '+ctrl.n+T(' 次有效錯位。此為描述性比較。',' valid shifts. Descriptive only.'));
        btn(shifts,T('錯位對照 CSV','Shifts CSV'),()=>host.saveCSV([['shift_bins','shift_s','shift_r','test_r','channel','predictor','lambda','test_start_s'],
          ...ctrl.rows.map(q=>[q.shift,q.shift/m.hz,q.r??'',m.r??'',signal.name,name,m.lambda,m.a+m.start/m.hz])],'Encoding-shifts'),'shift-csv');
        const split=box(output,'mmCurves'),pred=box(split,'mmCard'),coeff=box(split,'mmCard');
        const h=bar(pred);el(h,'strong',T('測試 EEG','Held-out EEG')+' · '+signal.name).style.color=colors[0];
        el(h,'span',T('預測值','Prediction')).style.color=colors[1];
        const graph=el(pred,'canvas','','mmPrediction');
        el(coeff,'strong',T('刺激延遲權重 · µV / 標準差','Lag weights · µV per SD'));
        const kernel=el(coeff,'canvas','','mmPrediction');
        function draw(canvas,values,start,step,unit){
          const g=ctx(canvas);if(!g)return;
          const {c,w,h}=g,n=values[0].length,all=values.flatMap(v=>Array.from(v));
          const lo=Math.min(0,...all),hi=Math.max(0,...all),Y=v=>h-22-(h-46)*(v-lo)/(hi-lo||1);
          line(c,6,Y(0),w-6,Y(0),'#456076');
          for(const [j,v] of values.entries()){
            c.beginPath();
            for(let i=0;i<n;i++){
              const x=6+(w-12)*i/(n-1);
              if(i)c.lineTo(x,Y(v[i]));else c.moveTo(x,Y(v[i]))
            }
            c.strokeStyle=colors[j];c.lineWidth=j||values.length===1?1.8:1.1;c.stroke()
          }
          text(c,fmt(hi,3)+' µV',6,10);text(c,fmt(lo,3)+' µV',w-6,10,'#b9ccdb','right');
          text(c,fmt(start,3)+' '+unit,6,h-10);text(c,fmt(start+step*(n-1),3)+' '+unit,w-6,h-10,'#b9ccdb','right')
        }
        plotRedraw=()=>{
          draw(graph,[m.observed,m.pred],m.a+m.start/m.hz,1/m.hz,'s');
          draw(kernel,[coefficients],0,1000/m.hz,'ms')
        };
        plotRedraw();
        graph.onclick=v=>{const r=graph.getBoundingClientRect();seek(m.a+(m.start+Math.round(lim((v.clientX-r.left)/r.width)*(m.test-1)))/m.hz)};
        const action=bar(output);
        btn(action,T('下載測試預測','Export test predictions'),()=>{
          host.saveCSV([['eeg_s','channel','predictor','observed_uV','predicted_uV','shifted_uV','test_r','test_R2','shift_r','shift_s','lambda','train_bins','test_bins','feature_offset_s','feature_ppm'],
            ...Array.from(m.pred,(x,i)=>[m.a+(m.start+i)/m.hz,signal.name,name,m.observed[i],x,m.control[i],m.r??'',m.r2??'',m.shifted??'',m.shift/m.hz,m.lambda,m.train,m.test,source?.offset??offset,source?.ppm||0])],'Encoding-test')
        },'pred-csv');
        btn(action,T('下載延遲權重','Export lag weights'),()=>host.saveCSV([['lag_ms','weight_uV_per_SD','lag_mean_z','stim_mean','stim_sd','train_mean_uV','lambda','predictor','channel'],
          ...Array.from(coefficients,(w,i)=>[i*1000/m.hz,w,m.means[i],m.mu,m.sd,m.baseline,m.lambda,name,signal.name])],'Encoding-weights'),'weight-csv');
        note(output,T('R² 以訓練平均值為基準，負值表示預測更差。另將測試刺激循環平移 19 次，包含半段錯位。勝出次數不代表顯著性。改參數後重測屬探索性分析。','R² compares with the training mean. Negative values indicate worse predictions. The 19 circular test shifts include a half-length shift. Counts are not significance tests. Retuning after inspection is exploratory.'));
        note(output,T('這是時間反應函數（TRF）。文字起點與字元數描述節奏，不推測語意或因果。請先確認兩端時鐘，至少保留 20 秒重疊資料。','The temporal response function (TRF) models timing, including cue counts or lengths. It cannot establish meaning or causality. Verify clock alignment and retain at least 20 s of overlap.'))
      }catch(e){output.textContent=problem(e)}
    }
    btn(row,T('訓練並測試','Fit & test'),run,'fit').className='vhot';
    note(p,T('需 20–600 秒。時間戳代表每個分箱的起點。模型使用目前 EEG 通道的原始電位。','Requires 20–600 seconds. Timestamps mark bin starts. Uses raw potentials on the selected EEG channel.'))
  }
  function labPanels(){
    const cOpen=clockPane?.open,mOpen=modelPane?.open;
    clockPane=el(panel,'details','','mmClock');clockPane.open=!!cOpen;
    el(clockPane,'summary',T('自動校時 · 共同事件與脈衝','Auto sync · events & pulses'));clockTools(clockPane);
    modelPane=el(panel,'details','','mmEncoding');modelPane.open=!!mOpen;
    el(modelPane,'summary',T('神經編碼 · 音樂、文字與刺激特徵','Neural encoding · music, text & stimulus features'));
    modelPane.ontoggle=()=>{if(modelPane.open)plotRedraw?.()};
    const inside=box(modelPane,'mmModel');encodingPanel(inside)
  }
  function refreshEncoding(){
    const node=modelPane?.querySelector('.mmModel');if(node){node.replaceChildren();encodingPanel(node)}
  }

  let photos=null,photoPane,tableFile,photoFiles=[],paintERP,photoStatus;
  function freePhotos(){
    if(photos)for(const url of photos.urls.values())URL.revokeObjectURL(url);
    photos=null;tableFile=null;photoFiles=[];paintERP=null
  }
  function photoTools(){
    const expanded=photoPane?.open;
    photoPane=el(panel,'details','','mmVisual');photoPane.open=!!expanded;
    const header=T('圖片事件與誘發電位','Image events & evoked potentials');
    el(photoPane,'summary',header+(photos?' · '+photos.rows.length:''));
    note(photoPane,T('先開啟 EEG，再選事件表和圖片。用秒填寫 onset、duration、stim_file。THINGS-EEG2 測試集可直接選原始事件 TSV 和解壓後的 test_images。','Open EEG first. Supply onset and duration in seconds plus stim_file. For THINGS-EEG2 test runs, use the events TSV and extracted test_images folder.'));
    const inputs=bar(photoPane),out=el(photoPane,'div','','mmMsg');
    out.setAttribute('role','status');out.style.overflowWrap='anywhere';photoStatus=out;
    function pick(title,key,accept,multi,folder=false){
      const n=el(inputs,'input');n.type='file';n.hidden=true;n.accept=accept;n.multiple=multi;n.dataset.mm='file-'+key;
      if(folder)n.webkitdirectory=true;
      const b=btn(inputs,title,()=>{if(!busy)n.click()},key);
      n.onchange=()=>{
        if(!n.files.length||busy)return;
        if(multi)photoFiles=Array.from(n.files).filter(f=>/\.(png|jpe?g|webp)$/i.test(f.name));
        else tableFile=n.files[0];
        n.value='';update()
      };
      return b
    }
    pick(T('1  事件表','1  Events'),'manifest','.csv,.tsv',false);
    pick(T('2  選圖片','2  Images'),'photos','image/png,image/jpeg,image/webp',true);
    if('webkitdirectory' in document.createElement('input'))pick(T('或選資料夾','Or folder'),'folder','',true,true);
    const apply=btn(inputs,photos?T('驗證並替換','Check & replace'):T('驗證並對齊','Check & align'),join,'join');
    apply.className='vhot';
    function update(){
      out.textContent=(tableFile?.name||'CSV / TSV')+'  ·  '+photoFiles.length+T(' 張圖片',' images');
      apply.disabled=!tableFile||!photoFiles.length
    }
    update();
    async function join(){
      if(busy||!tableFile||!photoFiles.length)return;
      const key=++job,urls=new Map();busy=true;pause();apply.disabled=true;
      try{
        if(tableFile.size>4194304||photoFiles.length>500||photoFiles.reduce((n,f)=>n+f.size,0)>64*1048576)throw Error('size');
        const src=await tableFile.text();
        if(key!==job)throw Error('cancel');
        const plan=E.imagePlan(src,photoFiles,file);
        for(const i of plan.used){
          const f=photoFiles[i],probe=new Image();
          if(!/^image\/(jpeg|png|webp)$/.test(f.type))throw Error('image');
          const url=URL.createObjectURL(f);urls.set(i,url);
          probe.src=url;await probe.decode();
          if(key!==job)throw Error('cancel');
          if(probe.naturalWidth*probe.naturalHeight>24000000)throw Error('size');
          photoStatus.textContent=T('檢查圖片 ','Checking images ')+urls.size+' / '+plan.used.length
        }
        for(const r of plan.rows)r.url=urls.get(r.index);
        prepare();freePhotos();photos={...plan,urls};render();seek(photos.rows[0].start)
      }catch(e){
        for(const url of urls.values())URL.revokeObjectURL(url);
        if(key!==job)return;
        const messages={
          sample:['樣本編號和時間不符。','Sample and onset disagree.'],
          bounds:['事件超出 EEG 範圍，或長度不正確。','Event out of bounds or invalid duration.'],
          duplicate:['同一取樣點有多個圖片事件。','Multiple images at one sample.'],
          ambiguous:['檔名有歧義，請確認路徑或移除重複檔名。','Ambiguous name. Check paths or remove duplicates.'],
          things:['請核對 THINGS 測試集編號與類別。','Check THINGS test IDs and categories.'],
          triggers:['EEG 內建標記不符，請核對場次。','EEG markers disagree. Check the session.'],
          size:['上限為 500 張共 64 MiB，每張 24 MP，表格 4 MiB。','Limit 500 images, 64 MiB total, 24 MP each and a 4 MiB table.']
        };
        photoStatus.textContent=e.message==='missing'?T('缺圖 ','Missing images ')+e.count+' · '+e.first:
          T(...(messages[e.message]||['請檢查欄位、檔案與圖片格式。','Check columns, files and image format.']))
      }finally{if(key===job){busy=false;const current=panel.querySelector('[data-mm="join"]');if(current)current.disabled=!tableFile||!photoFiles.length}}
    }
    paintERP=null;
    if(!photos&&!demo)return;
    const {rows,used,checked,unused,skipped}=photos||{
      rows:cues.filter(r=>r.shape).map(r=>({...r,sample:Math.round(r.start*file.fs),id:r.text,name:''})),
      used:[...new Set(cues.map(r=>r.shape))],checked:0,unused:0,skipped:0
    };
    if(!rows.length)return;
    if(!tableFile&&!photoFiles.length)out.textContent=demo?T('合成示範 · 符號與 EEG，僅供操作練習。','Synthetic symbols and EEG for practice only.'):checked?T('已逐筆核對 EEG 標記 ','EEG markers verified ')+checked:T('檔名與時間範圍已核對，未比對 EEG 觸發。','Names and bounds checked. EEG triggers unverified.');
    const stats=box(photoPane,'mmScores');
    for(const [k,v] of [[T('呈現次數','Presentations'),rows.length],[T('圖片數','Unique images'),used.length],[T('略過事件','Skipped events'),skipped],[T('未使用圖片','Unused images'),unused]]){
      const card=box(stats,'mmScore');el(card,'span',k);el(card,'b',v)
    }
    const row=bar(photoPane),jump=d=>seek((d<0?rows.findLast(r=>r.start<pos-1e-7)||rows[0]:rows.find(r=>r.start>pos+1e-7)||rows.at(-1)).start);
    btn(row,T('上一張','Previous'),()=>jump(-1),'photo-prev');
    btn(row,T('下一張','Next'),()=>jump(1),'photo-next');
    if(photos)btn(row,T('配對表 CSV','Matches CSV'),()=>host.saveCSV([['onset','duration','sample','stim_file','image_id','fs_hz','eeg_markers_checked'],
      ...rows.map(r=>[r.start,r.duration,r.sample,photos.things?r.name:r.id,r.id,file.fs,checked])],'Image-events'),'photo-csv');
    if(photos)btn(row,T('移除配對','Remove set'),()=>{if(!busy){freePhotos();render()}},'photo-clear');
    const card=box(photoPane,'mmCard'),top=bar(card),e=eeg();
    if(photos&&file.sample)note(card,T('主檔仍為合成 EEG，請勿作研究解讀。','Main EEG is synthetic. Do not interpret this as a recorded response.'));
    el(top,'strong',T('全場圖片平均波形','All image trials')+' · '+e.name);
    const result=box(card,'mmBar'),canvas=el(card,'canvas','','mmPrediction');
    canvas.style.cursor='default';canvas.setAttribute('aria-label',T('圖片事件平均電位','Image event mean voltage'));
    let avg;
    function draw(){
      if(!photoPane.open||!open||!canvas.isConnected)return;
      const g=ctx(canvas);if(!g)return;
      if(!avg){
        try{avg=E.imageERP(e,rows)}catch{canvas.hidden=true;result.textContent=T('取樣率過低或沒有完整時窗。','Low sampling rate or no complete epochs.');return}
        const {mean,pre,n,overlap}=avg;
        el(result,'span',n+' / '+rows.length+T(' 個完整時窗，含下一張圖 ',' complete windows, including next image ')+overlap);
        btn(top,T('波形 CSV','ERP CSV'),()=>host.saveCSV([['ms','mean_uV','channel','n','next_image_in_window'],
          ...Array.from(mean,(x,i)=>[(i-pre)*1000/e.fs,x,e.name,n,overlap])],'Image-ERP'),'erp-csv')
      }
      const {c,w,h}=g,{mean:v,pre}=avg,m=Math.max(.01,...v.map(Math.abs)),X=i=>10+(w-20)*i/(v.length-1),Y=y=>h/2-y*(h-48)/(2*m);
      c.fillStyle='#20364b';c.fillRect(10,20,X(pre)-10,h-40);
      line(c,10,Y(0),w-10,Y(0),'#46627d');line(c,X(pre),19,X(pre),h-20,'#faba69');
      c.beginPath();v.forEach((y,i)=>c.lineTo(X(i),Y(y)));c.strokeStyle=colors[0];c.lineWidth=1.8;c.stroke();
      text(c,'±'+fmt(m,2)+' µV',w-10,10,'#a6c4db','right');
      text(c,T('圖片起點','Image onset'),X(pre),10,'#faba69','center');
      for(const i of [0,pre,v.length-1])text(c,Math.round((i-pre)*1000/e.fs)+' ms',X(i),h-9,'#a6c4db',i===0?'left':i===pre?'center':'right')
    }
    photoPane.ontoggle=draw;paintERP=draw;requestAnimationFrame(draw);
    note(card,T('各次以刺激前 100 ms 校正基線，取至刺激後 400 ms。快速連播時反應會重疊，不能歸因於單張圖片。','Each epoch uses a 100 ms pre-onset baseline and extends 400 ms after onset. Rapid presentations mix responses across images.'))
  }

  function addExample(){
    const n=Math.min(120,file.duration);
    let seed=89;
    const emg=Float32Array.from({length:n*512},(_,i)=>{
      seed=(1664525*seed+1013904223)>>>0;
      const t=i/512%6;
      return (seed/4294967296-.5)*(10+165*Math.exp(-3*(t-2.55)**2))
    });
    const pcm=Float32Array.from({length:n*12000},(_,i)=>{
      const t=i/12000,u=t%.5,f=[220,330,440,494,554,494,330,247,277,330,440,330][Math.floor(2*t)%12];
      return .24*Math.sin(2*Math.PI*f*u)*Math.exp(-6*u)*Math.min(1,50*u,50*(.5-u))
    });
    tracks=[localTrack('EMG',emg,512),localTrack('Synth',pcm,12000,{pcm:[pcm],demo:true})];
    for(let t=0;t<n;t+=6){
      for(const [dt,z,en,shape] of [[0,'注視中心','Fixate','+'],[2,'握拳','Clench','●'],[4,'放鬆','Relax','○']])
        cues.push({start:t+dt,duration:2,text:en,zh:z,shape,kind:'image'})
    }
    demo=true
  }
  function release(list){for(const c of list)if(c.url)URL.revokeObjectURL(c.url)}
  function clear(){
    vision.reset();pause();freePhotos();clearMedia();job++;busy=false;release(cues);tracks=[];cues=[];demo=false;cuePage=0;offset=0;filter='all';drag=null
  }
  function reset(s,example=false){
    clear();file=s.file;idx=s.idx;
    left=a=pos=example?0:Math.max(0,Math.min(file.duration-2,s.start));
    right=b=Math.min(file.duration,a+Math.max(2,Math.min(60,example?30:s.span)));
    band=Signal.bands.findLastIndex(x=>x[3]<=file.fs/2);band=Math.max(0,Math.min(2,band));lag=0;
    if(example)addExample();
    else{
      const aux=file.auxiliary||[];
      tracks=[...aux].sort((x,y)=>Number(/EMG/i.test(y.name))-Number(/EMG/i.test(x.name))).slice(0,3).map(x=>({...x,offset:0}));
      cues=(file.events||[]).slice(0,5000).map(c=>({start:c.time,duration:c.duration>0?c.duration:.2,text:String(c.label),kind:'event'}))
    }
  }
  function update(s){
    if(!s.file||(!open&&!file))return;
    if(file!==s.file){
      clear();file=null;
      if(!open)return;
      reset(s);render()
    }else if(open&&idx!==s.idx){pause();idx=s.idx;render()}
  }
  function launch(){
    const s=host.state();if(!s.file)return;
    if(dj.mode()!=='home')dj.switchMode('home');
    sessions.close();stop();quiet();host.pause();
    if(file!==s.file)reset(s,!!(s.file.sample&&s.file.duration===120));
    else idx=s.idx;
    open=true;panel.hidden=false;render();panel.scrollIntoView({block:'start'})
  }
  function close(){
    if(!open)return;
    vision.cancel();pause();job++;busy=false;open=false;panel.hidden=true;trigger.setAttribute('aria-expanded','false')
  }
  function translate(){
    trigger.textContent=T('多模態','Multimodal');trigger.setAttribute('aria-expanded',String(open));
    if(open){pause();render()}
  }
  function context(){
    if(!audio||audio.state==='closed')audio=new (window.AudioContext||window.webkitAudioContext)();
    return audio
  }
  function pause(){
    engine++;active=false;cancelAnimationFrame(raf);if(movie)movie.video.pause();
    if(source){try{source.stop()}catch{}source.disconnect();gain.disconnect();source=gain=null}
    if(play)play.textContent=T('▶ 播放','▶ Play')
  }
  async function start(end=file.duration){
    pause();host.pause();stop();quiet();const key=engine,s=music();
    if(pos>=end-.00001)pos=end===b?a:0;
    until=end;
    try{
      if(s&&level>0&&M.at(s.duration,s)>pos&&s.offset<end){
        const ac=context();await ac.resume();
        if(engine!==key)return;
        if(!s.buffer){
          s.buffer=ac.createBuffer(s.pcm.length,s.count,s.fs);
          s.pcm.forEach((x,i)=>s.buffer.copyToChannel(x,i))
        }
        source=ac.createBufferSource();source.buffer=s.buffer;
        source.playbackRate.value=1/(1+(s.ppm||0)/1e6);
        gain=ac.createGain();gain.gain.value=level;source.connect(gain);gain.connect(ac.destination);
        clock=()=>ac.currentTime;
        const now=clock();
        origin=now-pos;source.start(now+Math.max(0,s.offset-pos),Math.max(0,M.local(pos,s)));
        source.stop(origin+end)
      }else{clock=()=>performance.now()/1000;origin=clock()-pos}
    }catch{pause();say(T('音訊無法播放，音量設為 0 可靜音檢視。','Audio unavailable. Set volume to zero for silent playback.'));return}
    if(movie)movie.blocked=false;active=true;play.textContent=T('Ⅱ 暫停','Ⅱ Pause');frame()
  }
  function frame(){
    if(!active)return;
    pos=Math.min(until,clock()-origin);follow();cursor();
    if(pos>=until)pause();else raf=requestAnimationFrame(frame)
  }
  function follow(){
    if(pos<left||pos>right||(pos===right&&right<file.duration)){
      const d=right-left;left=lim(pos-d*.12,0,file.duration-d);right=left+d;paint()
    }
  }
  function seek(t,resume=false){
    const again=active&&resume;pause();pos=lim(t,0,file.duration);follow();cursor();
    if(again)start()
  }
  function view(t,d){
    pause();d=lim(d,.1,Math.min(60,file.duration));left=lim(t,0,file.duration-d);right=left+d;
    pos=lim(pos,left,right);paint();cursor()
  }
  function select(x,y){
    pause();a=lim(Math.min(x,y),0,file.duration);b=lim(Math.max(x,y),0,file.duration);
    inA.value=fmt(a,6);inB.value=fmt(b,6);pos=a;follow();cursor();analyze();refreshEncoding()
  }
  function captionText(c){return c.zh?T(c.zh,c.text):c.text}
  function cursor(){
    if(!open||!head)return;
    videoFollow();
    const m=ctx(head);if(!m)return;
    const {c,w,h}=m;c.clearRect(0,0,w,h);
    const X=t=>(t-left)/(right-left)*w;
    c.fillStyle='#50e3cb12';c.fillRect(X(a),0,X(b)-X(a),h);
    for(const [t,letter] of [[a,'A'],[b,'B']]){
      const x=lim(X(t),1,w-1);if(t<left||t>right)continue;
      line(c,x,0,x,h,'#71ccb4',1.4);text(c,letter,x+(t===a?7:-7),h-10,'#8ce9d5','center')
    }
    const x=lim(X(pos),1,w-1);
    if(pos>=left&&pos<=right){
      line(c,x,0,x,h,'#ffe392',1.6);
      c.beginPath();c.moveTo(x-6,0);c.lineTo(x+6,0);c.lineTo(x,9);c.closePath();c.fillStyle='#ffe392';c.fill()
    }
    slider.value=pos;readout.textContent=sec(pos)+' / '+sec(file.duration);
    if(stamp&&performance.now()-stamp<30&&active&&pos<until)return;
    stamp=performance.now();
    sampleLine.textContent=visible().map(s=>{
      const i=Math.floor(M.local(pos,s)*s.fs+1e-8),v=i>=0&&i<s.count?s.slice(i,i+1)[0]:null;
      return toneName(s)+' '+(v==null?'—':fmt(v,s.pcm?4:2)+' '+unitOf(s))
    }).join('    ·    ');
    const now=cues.filter(z=>{const t=pos-(z.link?offset:0);return z.start<=t&&t<z.start+z.duration});
    if(photos){const cue=photos.rows.findLast(r=>r.start<=pos&&pos<r.start+r.duration);if(cue)now.push(cue)}
    const image=now.filter(v=>v.url||v.shape).sort((x,y)=>x.start-y.start).at(-1);
    const desc=now.map(captionText).join(' · ')||T('此刻沒有提示','No cue at this time');
    if(desc!==caption.textContent)caption.textContent=desc;
    if(lastKey!==image){
      lastKey=image;pic.replaceChildren();
      if(image?.url){const i=el(pic,'img');i.alt=image.text;i.src=image.url}
      else el(pic,'span',image?.shape||'·')
    }
  }

  function paint(){
    if(!open||!wave)return;
    const data=visible(),height=data.length*72+80;
    wave.parentNode.style.height=height+'px';
    const g=ctx(wave);if(!g)return;
    const {c,w,h}=g,X=t=>(t-left)/(right-left)*w;
    const approx=(right-left)/Math.max(2,Math.floor(w/90)),order=10**Math.floor(Math.log10(approx));
    const step=[1,2,2.5,5,10].find(v=>v*order>=approx)*order,steps=Math.max(1,Math.round((right-left)/step));
    for(let i=0;i<=steps;i++){
      const x=w*i/steps;line(c,x,19,x,h-17,'#233448');
      text(c,sec(left+(right-left)*i/steps),lim(x,6,w-6),10,'#9aadc3',i===0?'left':i===steps?'right':'center',11,w/steps)
    }
    data.forEach((s,i)=>{
      const y=22+72*i,color=colors[i],{low,high,peak}=M.envelope(s,left,right,w),unit=unitOf(s);
      c.fillStyle=i%2?'#16293b65':'#0c1c2860';c.fillRect(0,y,w,71);
      const desc=(i?'':'EEG · ')+toneName(s),label=fmt(s.fs,2)+' Hz · ±'+fmt(peak,3)+' '+unit;
      text(c,desc,8,y+11,color,'left',12,w*.49-6);
      text(c,label,w-8,y+11,'#abc0d2','right',11,w*.51-8);
      const k=21/(peak||1),mid=y+44;
      line(c,0,mid,w,mid,'#283848');
      c.beginPath();let last=-1;
      for(let j=0;j<w;j++)if(Number.isFinite(high[j])){
        if(last<0||j-last>1.5+w/(right-left)/s.fs)c.moveTo(j,mid-high[j]*k);
        else c.lineTo(j,mid-high[j]*k);
        c.lineTo(j,mid-low[j]*k+.4);last=j
      }
      c.strokeStyle=color;c.lineWidth=1;c.stroke();
      if(last<0)text(c,T('未重疊','No overlap'),w/2,mid,'#a4b9ce','center')
    });
    if(movie){
      const start=X(movie.offset),end=X(M.at(movie.duration,movie));
      c.fillStyle='#c391ff';c.fillRect(start,h-19,end-start,3)
    }
    for(const v of shown().concat(photos?.rows||[])){
      if(v.start>=right||v.start+v.duration<=left)continue;
      const x=Math.max(0,X(v.start)),end=Math.min(w,X(v.start+v.duration)),y=h-(v.kind==='image'?38:58);
      c.fillStyle=v.kind==='image'?'#674d91':v.kind==='event'?'#316e6a':'#2d5383';c.fillRect(x,y,Math.max(2,end-x-1),18);
      if(end-x>22)text(c,captionText(v).slice(0,56),x+4,y+9,'#f3f6ff','left',11,end-x-8)
    }
    if(!photos&&!cues.length)text(c,T('尚無文字或影像標記','No text or image cues'),w/2,h-34,'#839bb6','center');
    text(c,sec(b-a),w/2,h-10,'#9cc3d5','center')
  }
  function bindWave(){
    const time=e=>{const r=head.getBoundingClientRect();return left+lim((e.clientX-r.left)/r.width)*(right-left)};
    head.onpointerdown=e=>{
      if(e.button!==0)return;
      const playing=active;pause();head.setPointerCapture(e.pointerId);drag={pointer:e.pointerId,x:e.clientX,t:time(e),a,b,playing};pos=drag.t;cursor()
    };
    head.onpointermove=e=>{
      if(drag?.pointer!==e.pointerId)return;
      pos=time(e);
      if(Math.abs(drag.x-e.clientX)>4){
        a=Math.min(pos,drag.t);b=Math.max(pos,drag.t);
        inA.value=fmt(a,6);inB.value=fmt(b,6)
      }
      cursor()
    };
    head.onpointerup=e=>{
      if(drag?.pointer!==e.pointerId)return;
      const h=drag;drag=null;
      if(Math.abs(h.x-e.clientX)>4)select(h.t,time(e));
      else{a=h.a;b=h.b;inA.value=fmt(a,6);inB.value=fmt(b,6);seek(time(e));if(h.playing)start()}
    };
    head.onpointercancel=()=>{if(drag){const h=drag;drag=null;select(h.a,h.b)}};
    head.onkeydown=e=>{
      if(e.key===' '){e.preventDefault();active?pause():start()}
      if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();seek(pos+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:1/file.fs))}
    }
  }
  function drawChart(rows,j){
    const g=ctx(chart);if(!g)return;
    const {w,h,c}=g;
    for(const y of [16,h/2,h-16])line(c,6,y,w-6,y,'#294156');
    for(const k of [-1,j]){
      if(k>=tracks.length)continue;
      const values=rows.map(r=>k<0?r.p:r.v[k]),ok=values.filter(Number.isFinite);
      if(!ok.length)continue;
      const min=Math.min(...ok),max=Math.max(...ok),color=colors[k+1];
      let link=false;
      for(let i=0,x0,y0;i<rows.length;i++){
        const v=values[i];if(!Number.isFinite(v)){link=false;continue}
        const x=10+(w-20)*(i+.5)/rows.length,y=h-16-(h-32)*(max===min?.5:(v-min)/(max-min));
        if(link)line(c,x0,y0,x,y,color,1.7);
        c.fillStyle=color;c.beginPath();c.arc(x,y,2.5,0,2*Math.PI);c.fill();x0=x;y0=y;link=true
      }
    }
    text(c,sec(a),6,h-6,'#a3b9cd');text(c,sec(rows.at(-1).t+2),w-6,h-6,'#a3b9cd','right')
  }
  let focus=0;
  function analyze(){
    metrics.replaceChildren();chart=null;
    const h=bar(metrics);title(h,T('選段分析','Selection analysis'));
    sel(h,T('頻帶','Band'),Signal.bands.map(([g,n,l,r],i)=>[i,g+' '+l+'–'+r+' Hz']).filter(([i])=>Signal.bands[i][3]<=file.fs/2),band,v=>{band=+v;analyze()},'band');
    if(b-a<2-1e-8||b-a>600.000001){
      note(metrics,T('請選取 2 到 600 秒進行分析。','Select between 2 and 600 seconds to analyze.'));return
    }
    const all=shown(),e=eeg(),rows=M.features(e,tracks,a,b,band,all);
    btn(h,T('匯出對齊 CSV','Export aligned CSV'),()=>{
      const header=['start_s','end_s','channel','band','EEG_power_uV2',...tracks.flatMap(s=>[s.name+'_RMS_'+(s.pcm?'FS':s.feature?'au':'uV'),s.name+'_offset_s',s.name+'_drift_ppm']),'flat_tracks','cues'];
      host.saveCSV([header,...rows.map(r=>[r.t,r.t+2,e.name,bandName(),r.p??'',...tracks.flatMap((s,i)=>[r.v[i]??'',s.offset,s.ppm||0]),r.flat.join(" | "),r.cues])],'Multimodal')
    },'csv');
    const flat=rows.filter(r=>r.flat.length);
    if(flat.length)el(metrics,'div',T(
      `${flat.length} 個時間窗有平坦訊號。請檢查電極或錄音起迄點。CSV 和平均值保留原數值，相關及事件計算排除受影響的配對。`,
      `${flat.length} windows with flat signals. Check electrodes and recording boundaries. Raw values remain in CSV and means. Affected pairs are excluded from correlation and event analysis.`),'mmMsg');
    const layout=box(metrics,'mmSplit'),p=box(layout,'mmCard'),q=box(layout,'mmCard');
    const header=bar(p);el(header,'strong','EEG · '+bandName()+' (µV²)').style.color=colors[0];
    const avg=rows.reduce((v,r)=>v+r.p,0)/rows.length;
    el(header,'span',T('平均 ','Mean ')+fmt(avg,3));
    focus=Math.min(focus,Math.max(0,tracks.length-1));
    if(tracks.length){
      const n=sel(header,T('強度','RMS'),tracks.map((s,i)=>[i,toneName(s)]),focus,v=>{focus=+v;analyze()},'focus');
      n.style.color=colors[1+focus]
    }
    chart=el(p,'canvas','','mmChart');
    chart.setAttribute('aria-label',T('各訊號按自身範圍縮放','Each series scaled to its own range'));
    drawChart(rows,focus);
    chart.onclick=v=>{const r=chart.getBoundingClientRect();seek(rows[lim(Math.floor((v.clientX-r.left)/r.width*rows.length),0,rows.length-1)].t)};
    note(p,T('每點 2 秒，兩條線各自縮放。點選可跳轉。','Independent scales, 2 s per point. Click to seek.'));
    if(tracks.length){
      const r=bar(p);
      sel(r,T('延遲','Lag'),[-3,-2,-1,0,1,2,3].map(x=>[x,(x>0?'+':'')+x*2+' s']),lag,v=>{lag=+v;analyze()},'lag');
      el(r,'span',T('正值代表對照訊號較晚','Positive means the other signal follows EEG'));
      for(const [k,s] of tracks.entries()){
        const {r,n}=M.correlate(rows,k,lag),v=bar(p);
        el(v,'strong',toneName(s)).style.color=colors[k+1];el(v,'span','Pearson r = '+fmt(r,3)+' · n = '+n);
        const col=rows.map(row=>row.v[k]).filter(Number.isFinite);
        if(col.length)el(v,'span','RMS '+fmt(col.reduce((a,b)=>a+b)/col.length,4)+' '+unitOf(s))
      }
      note(p,T('僅比較完整重疊窗，少於 4 對或無變異時不計相關。相關性不代表因果。','Complete overlaps only. Correlation requires 4 varying pairs. Association does not imply causation.'))
    }
    const hh=bar(q);title(hh,T('事件前後','Event response'));
    const choices=[['all',T('所有事件','All cues')],['text',T('文字','Text')],['image',T('圖片','Images')],['event',T('原始標註','Recording events')]];
    const labels=new Set(all.map(c=>c.text));
    if(labels.size<=100)for(const t of labels)choices.push(['='+t,captionText(all.find(c=>c.text===t)).slice(0,45)]);
    if(!choices.some(x=>x[0]===filter))filter='all';
    sel(hh,'',choices,filter,v=>{filter=v;analyze()},'condition').setAttribute('aria-label',T('事件條件','Event condition'));
    const resp=M.events(e,all.filter(c=>filter==='all'||c.kind===filter||'='+c.text===filter),a,b,band);
    el(q,'strong',T('平均變化 ','Mean change ')+fmt(resp.delta,3)+' µV² · '+resp.rows.length+'/'+resp.total);
    note(q,T('比較起點前後各 2 秒的頻帶功率，後減前。同時起點只算一次，排除選段邊界不完整的事件。','Band power 2 s after minus 2 s before onset. Identical onsets count once. Both windows must fit in the selection.'));
    if(resp.rows.length){
      const table=box(q,'mmRows');
      for(const r of resp.rows.slice(0,80)){
        const tr=bar(table);btn(tr,sec(r.t),()=>seek(r.t));el(tr,'span',captionText(all.find(v=>r.text===v.text)).slice(0,45));
        el(tr,'span',fmt(r.before)+' → '+fmt(r.after)+' µV²')
      }
      btn(q,T('匯出事件反應','Export responses'),()=>host.saveCSV([['onset_s','label','channel','band','pre_uV2','post_uV2','delta_uV2'],
        ...resp.rows.map(r=>[r.t,r.text,e.name,bandName(),r.before,r.after,r.delta])],'Event-response'),'events')
    }
  }

  const available=()=>[...(file.auxiliary||[]),...file.names.map((_,i)=>M.row(file,i))];
  function prepare(){
    latestFit=null;lastReport=null;
    if(demo){tracks=[];cues=[];offset=0;demo=false;filter='all';cuePage=0}
  }
  function append(s){
    if(!demo&&tracks.filter(v=>!v.pcm).length>=5){say(T('最多五條對照訊號。','Up to five comparison signals.'));return}
    prepare();tracks.push({...s,offset:0,ppm:0});render()
  }
  function input(p,label,type,accept,multiple=false){
    const n=el(p,'input');n.type='file';n.accept=accept;n.hidden=true;n.multiple=multiple;n.dataset.mm='file-'+type;
    btn(p,label,()=>{if(!busy)n.click()},type);
    n.onchange=()=>{const files=Array.from(n.files);n.value='';if(files.length)read(type,files)}
  }
  async function read(type,files){
    if(busy)return;
    const key=++job,stage=[],t=pos,step=addStep;pause();busy=true;
    say(T('在本機讀取中…','Reading locally…'));
    try{
      const f=files[0],size=files.reduce((v,f)=>v+f.size,0);
      if(files.length>100||size>({signal:128,sound:64,text:4,image:48,video:4096,feature:64})[type]*1048576)throw Error('size');
      if(type==='video'){await loadVideo(f,key);return}
      if(type==='feature'){
        const ext=E.feature(await f.text(),f.name);
        if(key!==job)return;
        if(!demo&&tracks.filter(v=>!v.pcm).length>=5)throw Error('room');
        prepare();tracks.push(ext);selectedPredictor='feature'+(tracks.length-1);render();return
      }
      if(type==='signal'){
        const list=/\.(?:edf|bdf)$/i.test(f.name)?Records.edf(await f.arrayBuffer(),'tracks'):
          Records.csv(Records.rows(await f.text()),rate,units,'tracks');
        if(key!==job)return;
        const room=5-(demo?0:tracks.filter(s=>!s.pcm).length);
        if(!list.length||!room)throw Error('room');
        const picked=[...list].sort((a,b)=>Number(/EMG/i.test(b.name))-Number(/EMG/i.test(a.name)));
        prepare();
        for(const s of picked.slice(0,room))tracks.push({...s,offset:0,ppm:0,from:f.name,options:list});
        render();
        if(list.length>room)say(T('僅先加入可用軌數，可從下拉選單切換其他通道。','Added up to the track limit. Use each channel menu to switch.'));
        return
      }
      if(type==='sound'){
        const ac=context(),data=await f.arrayBuffer();if(key!==job)return;
        const buffer=await ac.decodeAudioData(data);if(key!==job)return;
        if(buffer.length*buffer.numberOfChannels>75000000)throw Error('size');
        const pcm=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
        prepare();tracks=tracks.filter(x=>!x.pcm);
        tracks.push(localTrack(f.name,pcm[0],buffer.sampleRate,{buffer,pcm}));render();return
      }
      if(type==='text'){
        const data=await f.text();
        if(/\.(srt|vtt)$/i.test(f.name)&&!data.includes('-->'))throw Error('cue');
        const timed=/\.(csv|tsv)$/i.test(f.name);
        stage.push(...(timed?E.bids(data):M.subtitles(data,t-(demo?0:offset),step).map(c=>({...c,link:true}))))
      }
      if(type==='image'){
        for(const [i,img] of files.entries()){
          if(!/^image\/(?:png|jpeg|webp)$/i.test(img.type))throw Error('image');
          const url=URL.createObjectURL(img),probe=new Image();
          stage.push({url,text:img.name,kind:'image',start:t+i*step,duration:step});
          probe.src=url;await probe.decode();
          if(probe.naturalWidth*probe.naturalHeight>24000000)throw Error('size');
          if(key!==job)break
        }
      }
      if(key!==job){release(stage);return}
      if(stage.length+(demo?0:cues.length)>5000)throw Error('size');
      prepare();cues.push(...stage);cuePage=0;if(type==='text'&&!music())selectedPredictor='onset';render()
    }catch(e){
      release(stage);
      if(key===job)say(e.message==='size'?T('檔案、影像或事件數量過大，請分段載入。','File, image or cue limit reached. Use a smaller selection.'):
        e.message==='room'?T('請先移除一條訊號。','Remove a signal track first.'):
        T('無法載入，請檢查格式、單位及取樣時間。原有資料已保留。','Could not import. Check format, units and timestamps. Existing data retained.'))
    }finally{if(key===job)busy=false}
  }
  function tools(p){
    const r=bar(p),list=available();let choice=0;
    if(list.length){
      sel(r,T('同檔通道','In this recording'),list.map((v,i)=>[i,v.name+' · '+fmt(v.fs)+' Hz']),0,v=>choice=+v,'existing');
      btn(r,T('＋ 加入','+ Add'),()=>append(list[choice]),'add')
    }
    num(r,T('無時間欄時 Hz','Fallback Hz'),rate,v=>rate=v,'rate',16,4096);
    sel(r,T('單位','Units'),['uV','mV','V','nV'].map(x=>[x,x]),units,v=>units=v,'unit');
    note(p,T('訊號用 EDF、BDF 或等間隔 CSV / TSV，第一筆對齊 0 秒。音訊用 WAV、MP3 等瀏覽器支援的格式。正偏移表示該軌較晚開始，漂移修正以 ppm 表示。','Signals accept EDF, BDF or regular CSV / TSV. Sample one maps to 0 s. Use WAV, MP3 or other supported audio. A positive offset delays a track. Drift adjustment is in ppm.'));
    note(p,T('文字可用 SRT、VTT、onset,duration,text 表格或每行一句 TXT。圖片可多選 PNG、JPEG、WebP。純文字與圖片從游標依序排列。','Use SRT, VTT, onset,duration,text tables or one line per TXT cue. Select PNG, JPEG or WebP images. Plain lines and images run in order from the cursor.'));
    note(p,T('影片限本機可解碼檔案，預設靜音。BIDS 事件表可用 onset、duration、word。特徵表用 time_s,value 等間隔資料，時間以秒表示，首筆為預設偏移。','Local video starts muted. BIDS event tables can use onset, duration and word. Regular time_s,value features use seconds and start at the first timestamp.'));
    const y=bar(p);
    num(y,T('每則秒數','Seconds per cue'),addStep,v=>addStep=v,'step',.001,86400);
    num(y,T('字幕偏移 s','Subtitle offset s'),offset,v=>{offset=v;render()},'subtitle-offset');
    const n=el(y,'input');n.type='text';n.placeholder=T('輸入文字標記','Type a cue');n.maxLength=500;n.dataset.mm='note';
    btn(y,T('標記此刻','Mark now'),()=>{
      if(!n.value.trim()||cues.length>=5000)return;
      prepare();cues.push({start:pos,text:n.value.trim(),kind:'text',duration:addStep});render()
    },'mark');
    if(cues.length){
      const h=bar(p);el(h,'strong',T('提示與標註','Cues')+' · '+cues.length);
      cuePage=lim(cuePage,0,Math.floor((cues.length-1)/10));
      btn(h,'‹',()=>{cuePage--;render()}).disabled=!cuePage;
      el(h,'span',(cuePage+1)+' / '+Math.ceil(cues.length/10));
      btn(h,'›',()=>{cuePage++;render()}).disabled=(cuePage+1)*10>=cues.length;
      btn(h,T('匯出標記 CSV','Export cues CSV'),()=>host.saveCSV([['onset','duration','text'],...shown().map(c=>[c.start,c.point?0:c.duration,captionText(c)])],'Cues'),'cue-csv');
      const rows=box(p,'mmRows');
      for(const c of [...cues].sort((a,b)=>a.start+(a.link?offset:0)-b.start-(b.link?offset:0)).slice(cuePage*10,cuePage*10+10)){
        const tr=bar(rows),start=c.start+(c.link?offset:0);
        const button=btn(tr,'▶ '+captionText(c).slice(0,45),()=>seek(start));button.disabled=start>=file.duration||start+c.duration<=0;
        num(tr,T('起點 s','Onset s'),start,v=>{c.start=v-(c.link?offset:0);render()},'cue-start',-1e8,1e8);
        num(tr,T('長度 s','Length s'),c.duration,v=>{c.duration=v;c.point=false;render()},'cue-length',.001,1e8);
        btn(tr,T('移除','Remove'),()=>{release([c]);cues.splice(cues.indexOf(c),1);render()})
      }
    }
  }
  function align(p){
    for(const [i,s] of tracks.entries()){
      const tr=bar(p);
      el(tr,'strong',toneName(s)).style.color=colors[i+1];
      if(s.options?.length>1)sel(tr,s.from,s.options.map((v,j)=>[j,v.name]),s.options.findIndex(x=>x.slice===s.slice),v=>{
        Object.assign(s,s.options[+v]);render()
      },'track-channel');
      el(tr,'span',fmt(s.fs,3)+' Hz · '+sec(s.duration));
      num(tr,T('偏移 s','Offset s'),s.offset,v=>{s.offset=v;render()},'offset',-1e8,1e8);
      num(tr,T('漂移 ppm','Drift ppm'),s.ppm||0,v=>{s.ppm=v;render()},'drift',-100000,100000);
      btn(tr,T('起點對齊游標','Start at cursor'),()=>{s.offset=pos;render()},'sync');
      btn(tr,T('移除','Remove'),()=>{tracks.splice(i,1);render()},'remove')
    }
    timingRow(p,movie);
    if(!tracks.length&&!movie)note(p,T('可加入同檔通道，或從上方匯入其他訊號。','Add a channel from this recording or import signals above.'))
  }

  function render(){
    if(!open)return;
    pause();lastKey=null;const expanded=details?.open,alignOpen=control?.open;
    panel.replaceChildren();trigger.setAttribute('aria-expanded','true');
    const top=bar(panel);el(top,'b',T('多模態對照','Multimodal comparison'));
    el(top,'span',T('原始訊號 · 僅在本機','Raw signals · On device'),'mmTag');
    if(file.sample)el(top,'span',T('合成 EEG','Synthetic EEG'),'mmWarm');
    btn(top,T('關閉','Close'),close,'close').className='mmClose';
    const imports=bar(panel);
    sel(imports,'EEG',file.names.map((v,i)=>[i,v]),idx,v=>{pause();idx=+v;host.channel(idx);render()},'eeg');
    input(imports,T('＋ 肌電 / 訊號','+ EMG / signal'),'signal','.edf,.bdf,.tsv,.csv');
    input(imports,T('＋ 音樂','+ Music'),'sound','audio/*,.wav,.mp3,.ogg,.flac,.m4a');
    input(imports,T('＋ 文字','+ Text'),'text','.srt,.vtt,.csv,.tsv,.txt');
    input(imports,T('＋ 影片','+ Video'),'video','video/*,.mp4,.webm,.mov');
    input(imports,T('＋ 特徵','+ Feature'),'feature','.csv,.tsv');
    input(imports,T('＋ 圖片','+ Images'),'image','image/png,image/jpeg,image/webp',true);
    btn(imports,T('圖片事件表','Image events'),()=>{photoPane.open=true;photoPane.scrollIntoView({block:'nearest'})},'photo-open');
    btn(imports,T('視覺解碼','Visual decoding'),vision.reveal,'vision-open');
    btn(imports,T('模型與排名','Models & ranking'),vision.decode,'decode-open').className='vhot';
    if(demo){
      btn(imports,T('清除示範','Clear demo'),()=>{clear();render()},'clear');
      note(panel,T('合成示範含肌電、樂句與動作提示。加入自己的軌道會清除示範軌，保留目前 EEG。','Synthetic EMG, music and movement cues. Adding a track replaces the examples and keeps the current EEG.'))
    }else if(file.sample&&file.duration===120&&!tracks.length&&!cues.length&&!movie){
      btn(imports,T('試用示範','Try demo'),()=>{reset(host.state(),true);render()},'example')
    }
    msg=el(panel,'div','','mmMsg');msg.setAttribute('role','status');
    vision.attach(panel,file,photos);
    const stage=box(panel,'mmStage'),stack=box(stage,'mmStack');
    wave=el(stack,'canvas');head=el(stack,'canvas');head.tabIndex=0;
    head.setAttribute('aria-label',T('時間軸。左右移動一個取樣點，空白鍵播放','Timeline. Arrow keys step one sample. Space toggles playback.'));
    bindWave();
    screen=box(stage,'mmMonitor');movieView(screen);pic=box(screen,'mmImage');caption=box(screen,'mmCaption');
    movieControls(panel);
    sampleLine=el(panel,'div','','mmRead');
    const trans=bar(panel);play=btn(trans,T('▶ 播放','▶ Play'),()=>active?pause():start(),'play');play.className='vhot';
    btn(trans,T('▶ 選段','▶ Selection'),()=>{seek(a);if(b>a)start(b)},'play-ab');
    readout=el(trans,'output');slider=el(trans,'input','','vseek');slider.type='range';slider.min=0;slider.max=file.duration;slider.step='any';
    slider.setAttribute('aria-label',T('多模態時間','Multimodal time'));slider.oninput=()=>seek(+slider.value);
    if(music()){
      const v=el(el(trans,'label',T('音量','Volume')),'input');v.type='range';v.min=0;v.max=1;v.step=.01;v.value=level;
      v.oninput=()=>{const old=level;level=+v.value;if(gain)gain.gain.value=level;else if(!old&&level&&active)start(until)}
    }
    const toolsBar=bar(panel);
    inA=num(toolsBar,'A (s)',a,v=>select(v,b),'a',0,file.duration);inB=num(toolsBar,'B (s)',b,v=>select(a,v),'b',0,file.duration);
    btn(toolsBar,T('選目前視窗','Select view'),()=>select(left,right),'select-view');
    btn(toolsBar,T('放大選段','Zoom A–B'),()=>view(a,b-a),'zoom');
    btn(toolsBar,T('縮小','Zoom out'),()=>view(pos-right+left,2*(right-left)));
    btn(toolsBar,T('讀取主視窗','From EEG'),()=>{const s=host.state();view(s.start,s.span);select(left,right)},'pull');
    btn(toolsBar,T('套用至主視窗','To EEG'),()=>{pause();host.jump(a,Math.max(2,b-a),idx)},'apply');
    note(panel,T('點波形定位，拖曳選取 A–B。每軌獨立刻度。波形視窗上限 60 秒，主視窗依原有範圍調整。','Click to seek or drag to select A–B. Each lane has its own scale. The view spans up to 60 s. Main EEG window limits apply.'));
    photoTools();
    control=el(panel,'details');control.open=!!alignOpen;
    el(control,'summary',T('軌道與同步','Tracks & sync')+' · '+(tracks.length+Number(!!movie)));align(control);
    details=el(panel,'details');details.open=!!expanded;
    el(details,'summary',T('加入同檔通道、匯入設定與編輯提示','Add a channel, import settings & edit cues')+' · '+cues.length);
    tools(details);labPanels();metrics=box(panel,'mmMetrics');paint();cursor();analyze()
  }
  if(typeof ResizeObserver!=='undefined'){
    let width;
    new ResizeObserver(([entry])=>{
      const w=entry.contentRect.width;
      if(open&&w&&width!==w){width=w;paint();cursor();analyze();plotRedraw?.();paintERP?.();vision.resize()}
    }).observe(panel)
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  window.addEventListener('pagehide',pause);
  document.addEventListener('click',e=>{if(open&&!panel.contains(e.target)&&!trigger.contains(e.target))pause()},true);
  function goVision(){launch();if(open){if(location.hash==='#decode')vision.decode();else vision.reveal()}}
  window.addEventListener('hashchange',()=>{
    if(location.hash==='#decode'||location.hash==='#vision')goVision();else if(location.hash==='#multi')launch();else close()
  });
  if(location.hash==='#decode'||location.hash==='#vision')setTimeout(goVision,0);
  else if(location.hash==='#multi')setTimeout(launch,0);
  return {translate,update,pause,close}
}
