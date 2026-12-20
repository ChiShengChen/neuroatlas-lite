/* V81 local multitrack studio. Source buffers never enter the project document. */
'use strict';
function createTrackStudio({root,host,T,halt,readDecks}){
  const M=createTracks(Signal);
  const colors=['#58e3c8','#87b5ff','#f6b578','#df9cff','#ff8199','#95db85','#7addee','#d4c184'];
  const text=(n,v)=>{if(n.textContent!==String(v))n.textContent=v;return n};
  const el=(p,tag,cls='',label='')=>{
    const n=document.createElement(tag);n.className=cls;text(n,label);p.append(n);return n
  };
  const box=(p,c='')=>el(p,'div',c),line=p=>box(p,'trLine');
  function hint(n,v){n.title=v;n.setAttribute('aria-label',v);return n}
  function action(f){
    return async e=>{try{await f(e)}catch(err){error(err)}}
  }
  function button(p,title,f,cls='',tip=title){
    const n=hint(el(p,'button',cls,title),tip);n.type='button';n.onclick=action(f);return n
  }
  function select(p,label,items,v,f){
    const n=hint(el(p,'select'),label);
    for(const [key,name] of items)el(n,'option','',name).value=key;
    n.value=v;n.onchange=action(()=>f(n.value));return n
  }
  function field(p,title){const b=el(p,'label','trField');el(b,'span','',title);return b}
  function input(p,label,value,f,type='text',props={}){
    const n=hint(el(p,'input'),label);Object.assign(n,{type,...props,value});
    n.onchange=action(()=>{if(!n.value.trim()||!n.checkValidity()){n.value=value;return}f(type==='text'?n.value.trim():+n.value)});
    return n
  }
  function picker(p,title,accept,multiple,f){
    const n=el(p,'input');Object.assign(n,{type:'file',hidden:true,multiple,accept});
    n.onchange=action(async()=>{const files=Array.from(n.files);n.value='';if(files.length)await f(files)});
    return button(p,title,()=>n.click())
  }
  const note=(p,s)=>el(p,'p','trNote',s),sep=p=>el(p,'hr');
  const press=(n,v)=>n.setAttribute('aria-pressed',String(!!v));
  const fmt=(x,n=2)=>Number.isFinite(x)?x.toFixed(n):'—';
  const clock=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')+'.'+String(Math.floor(t*1000+1e-6)%1000).padStart(3,'0');
  const trim=(v,n=90)=>String(v).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n)||'—';
  const modal=el(document.body,'dialog');modal.id='tr81';modal.dataset.verbatim='';modal.setAttribute('aria-label','NeuroAtlas Multitrack');
  const entrance=button(root.querySelector('.djbar'),'',open,'trackEntry'),tab=button(root.querySelector('.djtabs'),'',open,'trackEntry');
  entrance.dataset.entry='multitrack';tab.dataset.entry='multitrack';entrance.dataset.verbatim=tab.dataset.verbatim='';
  function rename(){for(const b of [entrance,tab])hint(text(b,T('多軌編輯室','Multitrack')),T('開啟多軌編輯室','Open multitrack studio'))}
  rename();
  const levels=new Map(),library=new Map(),filtered=new Map(),history=[],previews=new Map(),media=new Map(),voices=new Map();
  let p=M.create(),focus=0,windowKeys=[],signature,chosen='',page='track',initialized=false;
  let moving=false,stamp=0,raf=0,busy=false,generation=0;
  let speed,list,aside,axis,ticks,scroll,rows=[],play,position,status,count,undo,loop,slider,monitor,context,sonify=false,dragId;
  const active=()=>p.rows.find(t=>t.id===focus),source=t=>{const s=library.get(t.source);return M.matches(t,s)?s:null};
  function tell(msg,bad=false){if(status){text(status,msg);status.classList.toggle('err',bad)}}
  function error(e){
    const messages={
      limit:['最多 128 軌，請先移除一軌。','The limit is 128 tracks. Remove a track first.'],
      budget:['記憶體預算不足，請先縮短訊號或清除未用來源。','Shorten the recording or release unused sources.'],
      source:['請重新載入相符的來源，或選擇有取樣的軌道。','Relink the matching source or choose a sampled track.'],
      overlap:['可見範圍內須有至少兩秒共同訊號。','Show at least two seconds of common signal.'],
      zoom:['請縮小可見區間至 120 秒以內。','Zoom in to 120 seconds or less.'],
      cue:['請為兩軌各指定一個事件。','Set one cue on each track.'],
      offset:['軌道須有一部分位於時間零點之後。','Part of the track must follow time zero.'],
      project:['專案格式或參數錯誤，原專案保留。','Invalid project. Current session retained.'],
      media:['無法解碼媒體或播放遭阻擋。請確認格式並按播放。','Unsupported media or playback blocked. Check the format and press Play.'],
      secure:['請由 HTTPS 或本機離線檔開啟。','Open via HTTPS or the local offline viewer.']
    };
    tell(T(...(messages[e.message]||[ '操作未完成，請檢查檔案、取樣率與格式。','Check the file, sample rate and format.'])),true)
  }
  function edit(fn,redraw=true){
    const old=M.project(p);
    try{fn();M.repair(p);M.project(p)}catch(e){p=old;render();throw e}
    history.push(old);if(history.length>32)history.shift();
    undo.disabled=false;
    if(redraw)render()
  }
  function set(t,k,v){edit(()=>{t[k]=v})}
  function signal(t){
    const s=source(t);if(!s?.x)return null;
    if(t.filter==='raw')return s.x;
    const key=s.key+t.filter;
    if(!filtered.has(key)){
      const bytes=()=>Array.from(filtered.values()).reduce((a,x)=>a+x.byteLength,0);
      while(filtered.size&&bytes()+s.x.length*8>96*1048576)filtered.delete(filtered.keys().next().value);
      filtered.set(key,M.trace(t,s))
    }
    return filtered.get(key)
  }
  async function digest(data){
    M.check(globalThis.crypto?.subtle,'secure');
    const result=await crypto.subtle.digest('SHA-256',data);
    return Array.from(new Uint8Array(result),b=>b.toString(16).padStart(2,'0')).join('')
  }
  const keyOf=fields=>digest(new TextEncoder().encode(JSON.stringify(fields)));
  const kind=name=>/^(ECG|EKG)/i.test(name)?'ECG':/^EMG/i.test(name)?'EMG':/^[RHLV]?EOG/i.test(name)?'EOG':/^(PPG|Pulse)/i.test(name)?'PPG':Records.xy(name)||/^EEG/i.test(name)?'EEG':'AUX';
  function remember(s){
    if(library.has(s.key))return library.get(s.key);
    const bytes=s.x?.byteLength||0;
    M.check(library.size<512&&bytes<=96000000&&Array.from(library.values()).reduce((a,b)=>a+(b.x?.byteLength||0),bytes)<=256*1048576,'budget');
    M.check(s.duration>0&&s.duration<=86400,'file');
    library.set(s.key,s);return s
  }
  async function sampled(name,x,fs,origin,events=[],type=kind(name),salt=''){
    M.check(Number.isFinite(fs)&&fs>=16&&fs<=4096&&x.length>0&&x.length<=12000000,'budget');
    const data=Float32Array.from(x);
    M.check(data.every(Number.isFinite),'file');
    const key=await keyOf([name,fs,type,salt,await digest(data)]);
    return remember({name:trim(name),x:data,fs,kind:type,origin,key,duration:data.length/fs,events})
  }
  async function windowSources(){
    const s=host.state();
    if(signature===s.samples&&windowKeys.every(k=>library.has(k)))return;
    const events=(s.file.events||[]).filter(e=>e.time>=s.start&&e.time<s.start+s.span).map(e=>({time:e.time-s.start,label:e.label}));
    const keys=[];
    for(const [i,name] of s.file.names.entries()){
      const item=await sampled(name,s.samples[i],s.file.fs,(s.file.sample?'Demo':s.file.name)+' · '+fmt(s.start)+' s',events,kind(name),s.start);
      keys.push(item.key)
    }
    const batch=await keyOf(keys);
    for(const k of keys)library.get(k).batch=batch;
    windowKeys=keys;signature=s.samples;chosen=keys[s.idx]||keys[0]
  }
  function add(key){
    const s=library.get(key);M.check(s,'source');
    const t=M.add(p,s,s.kind);focus=t.id;return t
  }
  function nextKey(){
    return windowKeys.find(k=>!p.rows.some(t=>t.source===k))||chosen||windowKeys[0]||library.keys().next().value
  }
  function addOne(key=nextKey()){
    edit(()=>{add(key);page='track'});reveal()
  }
  async function importDecks(){
    const decks=readDecks();M.check(decks?.length===2,'source');
    const items=[];
    for(const d of decks){
      const events=d.events.map(e=>({time:e.time-d.start,label:e.label}));
      items.push(await sampled(d.name,d.x,d.fs,'Deck '+d.key,events,kind(d.name),d.start))
    }
    edit(()=>{for(const s of items)add(s.key);page='track'});reveal()
  }
  async function readFile(f,hz,unit){
    const name=f.name;
    if(/\.(mp4|webm|mov|mp3|wav|m4a|ogg|flac)$/i.test(name)){
      const video=/\.(mp4|webm|mov)$/i.test(name);
      M.check(f.size<=(video?256:64)*1048576,'budget');
      const raw=await f.arrayBuffer(),hash=await digest(raw);
      if(video){
        const key=await keyOf(['video',hash]);if(library.has(key))return [library.get(key)];
        const v=document.createElement('video'),url=URL.createObjectURL(f);
        try{
          v.preload='metadata';v.muted=true;v.playsInline=true;
          await new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('media')),12000);
            v.onloadedmetadata=()=>{clearTimeout(timer);ok()};v.onerror=()=>{clearTimeout(timer);fail(Error('media'))};v.src=url});
          return [remember({name:trim(name),key,fs:0,kind:'Video',duration:v.duration,origin:name,blob:f,events:[]})]
        }finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
      }
      const ctx=new OfflineAudioContext(1,1,16000);
      const decoded=await ctx.decodeAudioData(raw);
      M.check(decoded.duration<=3600,'budget');
      const pcm=decoded.getChannelData(0),n=Math.floor(pcm.length/80),env=new Float32Array(n);
      for(let i=0;i<n;i++){let sum=0;for(let j=0;j<80;j++)sum+=pcm[80*i+j]**2;env[i]=Math.sqrt(sum/80)}
      const a=await sampled('RMS',env,200,name,[],'Audio',hash);
      a.name=trim(name);a.blob=f;return [a]
    }
    const edf=/\.(edf|bdf)$/i.test(name);
    M.check(f.size<=(edf?352:48)*1048576,'budget');
    const raw=await f.arrayBuffer(),hash=await digest(raw);
    const src=edf?Records.edf(raw,'tracks'):Records.csv(Records.rows(new TextDecoder().decode(raw)),hz,unit,'tracks');
    const batch=await keyOf([hash,src[0]?.fs,edf?'':unit]);
    M.check(src.length&&src.reduce((sum,r)=>sum+r.count,0)<=32000000,'budget');
    const result=[];
    for(const [i,t] of src.entries()){
      if(t.fs<16||t.fs>4096)continue;
      const item=await sampled(t.name,t.slice(0,t.count),t.fs,name,[],kind(t.name),[batch,i]);
      item.batch=batch;result.push(item)
    }
    M.check(result.length,'source');
    return result
  }
  async function loadFiles(files,hz,unit){
    if(busy)return;
    busy=true;const ticket=generation;
    try{
      const found=[];
      for(const f of files){
        tell(T('正在讀取 ','Reading ')+f.name);
        const sources=await readFile(f,hz,unit);
        if(ticket!==generation)return;
        found.push(...sources)
      }
      if(found.length)chosen=found[0].key;
      const fresh=found.filter(s=>!p.rows.some(t=>M.matches(t,s)));
      if(found.length===1&&fresh.length===1&&p.rows.length<128)addOne(fresh[0].key);
      else{page='sources';render()}
      tell(T('已讀取來源 ','Sources read ')+found.length+' · '+T('待連結 ','Unlinked ')+p.rows.filter(t=>!source(t)).length)
    }finally{busy=false}
  }
  function releaseUnused(){
    history.length=0;undo.disabled=true;filtered.clear();
    for(const k of library.keys())if(!p.rows.some(t=>t.source===k)&&!windowKeys.includes(k))library.delete(k);
    if(!library.has(chosen)){chosen='';chosen=nextKey()}
    panel();tell(T('已清除未用來源與復原紀錄。','Unused sources and undo history cleared.'))
  }
  // One project transport, with optional independent preview heads when paused.
  const local=t=>previews.get(t.id)?.time??(p.time-t.offset);
  const running=t=>moving||previews.get(t.id)?.run;
  function stopVoice(id){
    const v=voices.get(id);
    if(v){v.osc.stop();v.osc.disconnect();v.vol.disconnect();voices.delete(id)}
  }
  function clearMedia(){
    for(const id of voices.keys())stopVoice(id);
    for(const m of media.values()){
      m.node.pause();m.node.removeAttribute('src');m.node.load();URL.revokeObjectURL(m.url)
    }
    media.clear();levels.clear()
  }
  function sync(t){
    const x=local(t),inRange=x>=0&&x<t.duration,active=running(t)&&inRange;
    const gain=levels.get(t.id)??t.gain,listen=M.audible(p,t)&&gain>0,m=media.get(t.id);
    if(m){
      const v=m.node;
      v.muted=!listen;v.volume=Math.min(1,gain);v.playbackRate=p.rate;
      const pos=M.clamp(x,0,t.duration);
      if(v.readyState>=1&&Math.abs(v.currentTime-pos)>(active?.12:.025))v.currentTime=pos;
      if(!active){v.pause();m.failed=false}
      else if(v.paused&&!m.failed&&!m.pending){
        m.pending=true;
        v.play().catch(e=>{if(e.name!=='AbortError'&&media.get(t.id)===m){m.failed=true;error(Error('media'))}}).finally(()=>m.pending=false)
      }
      return
    }
    if(!sonify||!context||!active||!listen||!source(t)){stopVoice(t.id);return}
    if(!voices.has(t.id)){
      const osc=context.createOscillator(),vol=context.createGain();
      vol.gain.value=0;osc.connect(vol);vol.connect(context.destination);osc.start();
      voices.set(t.id,{osc,vol})
    }
    const v=voices.get(t.id),a=signal(t),i=Math.min(a.length-1,Math.floor(x*t.fs));
    const amp=Math.min(1,Math.abs(a[i])/45)*gain*.048/Math.sqrt(Math.max(1,p.rows.length));
    v.osc.frequency.value=165*Math.pow(2,t.color/12);
    v.vol.gain.setTargetAtTime(amp,context.currentTime,.02)
  }
  function pause(reset=false){
    moving=false;cancelAnimationFrame(raf);raf=0;
    for(const v of previews.values())v.run=false;
    if(reset)previews.clear();
    for(const m of media.values())m.node.pause();
    for(const id of voices.keys())stopVoice(id);
    if(play)paintHeads()
  }
  function schedule(){
    if(raf)return;
    stamp=performance.now();
    function tick(time){
      raf=0;
      if(!modal.open||document.hidden){pause();return}
      const dt=Math.max(0,(time-stamp)*.001*p.rate);stamp=time;
      if(moving){
        const end=M.length(p);
        p.time=M.advance(p.time,dt,end,p.loop);
        if(p.time>=end)moving=false;
        if(p.time<p.view||p.time>p.view+p.span){
          p.view=M.clamp(p.time,0,Math.max(0,end-p.span));draw()
        }
      }else for(const t of p.rows){
        const v=previews.get(t.id);
        if(v?.run){v.time=M.advance(v.time,dt,t.duration,p.loop);if(v.time>=t.duration)v.run=false}
      }
      paintHeads();
      if(moving||Array.from(previews.values()).some(v=>v.run))raf=requestAnimationFrame(tick)
    }
    raf=requestAnimationFrame(tick)
  }
  function toggle(){
    if(moving){pause();return}
    if(!p.rows.some(t=>source(t)))return error(Error('source'));
    pause(true);
    if(p.time>=M.length(p))p.time=0;
    moving=true;paintHeads();schedule()
  }
  function preview(t){
    M.check(source(t),'source');
    if(moving)pause(true);
    const x=local(t);previews.set(t.id,{time:x<0||x>=t.duration?0:x,run:!previews.get(t.id)?.run});
    paintHeads();schedule()
  }
  function seek(t){
    previews.clear();p.time=M.clamp(t,0,M.length(p));
    if(p.time<p.view||p.time>p.view+p.span){p.view=M.clamp(p.time-p.span/2,0,Math.max(0,M.length(p)-p.span));draw()}
    paintHeads()
  }
  function zoom(n){
    p.span=M.clamp(n,1,Math.max(1,M.length(p)));
    p.view=M.clamp(p.time-p.span*.3,0,Math.max(0,M.length(p)-p.span));draw()
  }
  function reveal(){list.querySelector('.trRow.selected')?.scrollIntoView({block:'nearest'})}
  function paintHeads(){
    const total=M.length(p);
    text(position,clock(p.time)+'  /  '+clock(total));slider.max=total||1;slider.value=p.time;
    text(play,moving?T('Ⅱ 暫停','Ⅱ Pause'):T('▶ 播放','▶ Play'));
    hint(play,moving?T('暫停全部','Pause all'):T('同步播放','Play all'));
    press(loop,p.loop);
    for(const row of rows){
      const {t,head,previewBtn}=row;
      const sec=local(t)+t.offset,f=(sec-p.view)/p.span;
      head.hidden=f<0||f>1;head.style.left=100*f+'%';
      head.classList.toggle('independent',previews.has(t.id));
      text(previewBtn,previews.get(t.id)?.run?'Ⅱ':'▶');
      press(previewBtn,previews.get(t.id)?.run);
      sync(t)
    }
  }
  function canvas(c){
    const w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
    const d=Math.min(2,devicePixelRatio||1);c.width=Math.round(w*d);c.height=Math.round(h*d);
    const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);g.font='11px ui-monospace,monospace';return {g,w,h}
  }
  function grid(g,w,h,labels=false){
    const n=Math.max(2,Math.min(12,Math.floor(w/77)));
    g.fillStyle='#233543';
    for(let i=0;i<=n;i++){
      const x=Math.round(i*w/n);
      g.fillRect(x,labels?h-6:0,1,labels?6:h);
      if(labels&&i<n){g.fillStyle='#aac0d2';g.fillText(fmt(p.view+p.span*i/n,p.span<10?2:1)+' s',x+5,15);g.fillStyle='#233543'}
      for(let j=1;j<5;j++)if(labels)g.fillRect(Math.round(x+w/n*j/5),h-3,1,3)
    }
  }
  function lane({t,c}){
    const geo=canvas(c);if(!geo)return;
    const {g,w,h}=geo,s=source(t),col=colors[t.color],px=x=>(x-p.view)*w/p.span,left=px(t.offset),right=px(t.offset+t.duration);
    g.fillStyle=col+'0d';g.fillRect(left,3,right-left,h-6);grid(g,w,h);
    g.fillStyle='#415463';g.fillRect(0,h/2,w,1);
    if(!s){g.fillStyle='#ffbd87';g.fillText(T('待連結 · 請由來源重選原始檔案','Missing · reselect original in Sources'),10,h/2-7);return}
    if(t.kind!=='Video'){
      const a=signal(t),inc=t.fs*p.span/w,origin=(p.view-t.offset)*t.fs;
      const first=Math.max(0,Math.floor(origin)),last=Math.min(a.length,Math.ceil(origin+w*inc));
      let peak=1e-9;
      for(let j=first;j<last;j++)peak=Math.max(peak,Math.abs(a[j]));
      const amp=.40*h*(levels.get(t.id)??t.gain)/peak;
      g.save();g.beginPath();g.rect(0,3,w,h-6);g.clip();
      g.beginPath();g.strokeStyle=col;g.lineWidth=1.15;
      for(let i=Math.max(0,Math.floor(left));i<Math.min(w,right);i++){
        const j=Math.max(0,Math.floor(origin+i*inc)),end=Math.min(a.length,Math.max(j+1,Math.floor(origin+(i+1)*inc)));
        if(j>=a.length)break;
        let lo=a[j],hi=a[j];
        for(let k=j+1;k<end;k++){lo=Math.min(lo,a[k]);hi=Math.max(hi,a[k])}
        g.lineTo(i,h*.5-hi*amp);g.lineTo(i,h*.5-lo*amp)
      }
      g.stroke();g.restore()
    }else{
      g.fillStyle=col+'40';for(let i=Math.max(left,1);i<Math.min(w,right);i+=18){g.fillRect(i,10,9,5);g.fillRect(i,h-15,9,5)}
      g.fillStyle=col;g.fillText('VIDEO   '+clock(t.duration),Math.max(6,left+6),h*.5-6)
    }
    g.fillStyle=col;g.fillRect(left,3,2,h-6);
    for(const e of s.events){const x=px(t.offset+e.time);if(x>0&&x<w)g.fillRect(x,4,1,7)}
    if(t.cue!==null){const at=px(t.offset+t.cue);g.fillStyle='#ffbd72';g.fillRect(at,0,2,h);g.fillText('CUE',at+4,13)}
    for(const mk of p.markers){g.fillStyle='#fddd9380';g.fillRect(px(mk.time),0,1,h)}
  }
  function draw(){
    aside?.querySelector('.trResult')?.replaceChildren();
    const target=canvas(axis);
    if(target){
      const {w,h,g}=target;grid(g,w,h,true);
      g.fillStyle='#ffdf96';for(const m of p.markers){const x=(m.time-p.view)*w/p.span;g.fillRect(x,2,2,h);g.fillText(m.label,x+3,h-2)}
    }
    for(const r of rows)lane(r);
    text(ticks,fmt(p.view,2)+' – '+fmt(p.view+p.span,2)+' s');
    const end=M.length(p);scroll.max=Math.max(0,end-p.span);scroll.value=p.view;scroll.disabled=end<=p.span;
    paintHeads()
  }
  function jumpCanvas(c,t){
    c.onclick=e=>{
      const rect=c.getBoundingClientRect();
      if(t)selectTrack(t);
      seek(p.view+(e.clientX-rect.left)/rect.width*p.span)
    }
  }
  function selectTrack(t){
    focus=t.id;page='track';
    rows.forEach(r=>r.node.classList.toggle('selected',r.t.id===focus));panel()
  }
  function toggleGate(t,k){edit(()=>{t[k]=!t[k]},false);gates();if(page==='track')panel()}
  function gates(){
    for(const r of rows){
      r.node.classList.toggle('hushed',!M.audible(p,r.t));
      press(r.m,r.t.mute);press(r.s,r.t.solo);sync(r.t)
    }
  }
  function row(t,i){
    const node=box(list,'trRow'),left=box(node,'trStrip'),h=line(left),n=i+1;
    node.style.setProperty('--trInk',colors[t.color]);node.classList.toggle('selected',focus===t.id);
    const handle=hint(el(h,'span','trGrab','⠿ '+String(n).padStart(2,'0')),T('拖動排序','Drag to reorder'));
    handle.draggable=true;
    handle.ondragstart=e=>{dragId=t.id;e.dataTransfer.setData('text/plain',String(t.id));e.dataTransfer.effectAllowed='move'};
    handle.ondragend=()=>{dragId=null;list.querySelectorAll('.drop').forEach(b=>b.classList.remove('drop'))};
    node.ondragover=e=>{if(dragId){e.preventDefault();node.classList.add('drop')}};
    node.ondragleave=()=>node.classList.remove('drop');
    node.ondrop=e=>{e.preventDefault();if(dragId){const id=dragId;dragId=null;focus=id;edit(()=>M.move(p,id,i))}};
    button(h,t.name,()=>selectTrack(t),'trName',n+' · '+t.name);
    el(h,'span','trType',t.kind);
    const bar=line(left),previewBtn=button(bar,'▶',()=>preview(t),'tiny',T('單軌播放 ','Preview ')+n),
      m=button(bar,'M',()=>toggleGate(t,'mute'),'tiny mute',T('靜音 ','Mute ')+n),
      s=button(bar,'S',()=>toggleGate(t,'solo'),'tiny solo',T('獨聽 ','Solo ')+n);
    const gain=input(bar,T('增益 ','Gain ')+n,t.gain,v=>{levels.delete(t.id);edit(()=>{t.gain=v},false);sync(t);lane(r)},'range',{min:0,max:t.kind==='Video'||t.kind==='Audio'?1:3,step:.05});
    const val=el(bar,'output','',fmt(t.gain,2)+'×');
    gain.oninput=()=>{text(val,fmt(+gain.value,2)+'×');levels.set(t.id,+gain.value);lane(r);sync(t)};
    const sub=button(left,(t.group||'—')+'  ·  '+(t.filter==='raw'?(t.fs?t.fs+' Hz':'Video'):t.filter)+'  ·  '+(t.offset>=0?'+':'')+fmt(t.offset,3)+' s',()=>selectTrack(t),'trSub');
    sub.title=T('選取並編輯軌道','Select and edit');
    const track=box(node,'trClip'),c=hint(el(track,'canvas'),t.name),head=box(track,'trHead');
    jumpCanvas(c,t);
    const r={t,node,c,head,m,s,previewBtn};rows.push(r);
    const src=source(t);
    if(src?.blob){
      const v=el(track,t.kind==='Video'?'video':'audio'),url=URL.createObjectURL(src.blob);
      v.playsInline=true;v.preload='metadata';v.src=url;media.set(t.id,{node:v,url});
      v.onloadedmetadata=()=>{if(media.get(t.id)?.node===v)sync(t)}
    }
  }
  function download(name,data,type='application/json'){
    const a=el(modal,'a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download='NeuroAtlas-'+name;
    a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
  }
  function save(){
    download('V81.json',JSON.stringify(M.project(p),null,2));
    tell(T('已匯出設定，重開時需配對原始來源。','Settings exported. Reopen with matching sources.'))
  }
  function replace(next){
    if(p.rows.length&&!confirm(T('取代目前的軌道與設定？請先匯出要保留的專案。','Replace the current tracks and settings? Export first to keep this session.')))return;
    pause(true);p=next;initialized=true;focus=p.rows[0]?.id||0;history.length=0;page='sources';render();
    const n=p.rows.filter(t=>!source(t)).length;
    tell(T('專案已載入 · 待連結 ','Opened · missing sources ')+n,n>0)
  }
  function projectPanel(){
    el(aside,'h3','',T('專案與輸出','Project and export'));
    const a=line(aside);button(a,T('儲存 JSON','Save JSON'),save,'hot');
    picker(a,T('開啟專案','Open project'),'.json',false,async([file])=>{
      M.check(file.size<1024*1024);
      const ticket=generation;let next;
      try{next=M.project(JSON.parse(await file.text()))}catch{throw Error('project')}
      if(ticket===generation&&!busy)replace(next)
    });
    note(aside,T('保留軌序、分組、來源指紋、濾波、增益、事件與播放位置。訊號和媒體留在本機。重開時請重新選取原始檔或相同的儀表板選窗。','Includes order, groups, source fingerprints, filters, gains, cues and position. Reopen the original files or the same dashboard window to relink. No signal or media bytes.'));
    note(aside,T('名稱與標記可能含個人代碼，分享前請確認。','Names and markers may identify a participant. Check before sharing.'));
    sep(aside);
    button(aside,T('匯出可見區間混音 CSV','Export visible mix CSV'),()=>{
      const out=M.mix(p,signal,p.view,Math.min(M.length(p),p.view+p.span));
      download('mix.csv','time,mix_uV\n'+Array.from(out,(v,i)=>fmt(p.view+i/256,8)+','+v).join('\n')+'\n','text/csv')
    });
    note(aside,T('256 Hz，加總可聽的電位軌，含濾波及增益，最多 120 秒。音訊與影片不列入。','256 Hz sum of audible voltage tracks after filters and gain. Up to 120 s. Excludes audio and video.'));
    sep(aside);
    if(p.markers.length){
      el(aside,'h4','',T('時間標記','Timeline markers'));
      for(const [i,m] of p.markers.entries()){
        const bar=line(aside);
        button(bar,clock(m.time),()=>seek(m.time));
        input(bar,T('標記 ','Marker ')+(i+1),m.label,v=>set(m,'label',trim(v,72)),'text',{maxLength:72}).style.flex='1';
        button(bar,'×',()=>edit(()=>p.markers.splice(i,1)),'tiny',T('刪除標記','Delete marker'))
      }
      sep(aside)
    }
    button(aside,T('清除未用來源','Release unused sources'),releaseUnused);
    button(aside,T('清空工作階段','Clear session'),()=>{
      if(!confirm(T('清空多軌、來源和復原紀錄？','Clear the tracks, sources and undo history?')))return;
      generation++;pause(true);library.clear();filtered.clear();signature=null;chosen='';windowKeys=[];history.length=0;
      focus=0;p=M.create();page='sources';render();tell(T('請重新加入來源。','Add a source to start.'))
    },'warn')
  }
  const sourceOptions=()=>Array.from(library.values(),s=>[s.key,s.name+' · '+s.origin+' · '+s.key.slice(0,6)]);
  function sourcesPanel(){
    el(aside,'h3','',T('訊號與媒體來源','Signal and media sources'));
    const h=line(aside);
    button(h,T('讀取儀表板選窗','Read dashboard window'),async()=>{await windowSources();chosen=windowKeys[0];render()});
    if(readDecks())button(h,T('加入目前 A、B','Add current A & B'),importDecks);
    const controls=line(aside);
    const hz=input(field(controls,T('無時間欄時 Hz','Default Hz')),'Hz',256,()=>{},'number',{min:16,max:4096,step:'any'});
    const unit=select(field(controls,T('預設單位','Unit')),'Unit',[['uV','µV'],['mV','mV'],['V','V']],'uV',()=>{});
    picker(aside,T('匯入或重新連結檔案','Import or relink files'),'.edf,.bdf,.csv,.tsv,.txt,.mp3,.m4a,.wav,.ogg,.flac,.webm,.mov,.mp4',true,files=>loadFiles(files,+hz.value,unit.value)).className='hot';
    note(aside,T('EDF / BDF、CSV / TSV、音訊與影片。音訊顯示左聲道 RMS，影片依原速率對時。','EDF / BDF, CSV / TSV, audio or video. Audio shows left-channel RMS. Video uses its own media clock.'));
    sep(aside);
    if(library.size){
      const options=sourceOptions();
      if(!library.has(chosen))chosen=options[0][0];
      const selectSource=select(aside,T('來源','Source'),options,chosen,v=>{chosen=v});
      selectSource.size=Math.min(7,Math.max(2,options.length));selectSource.className='trSources';
      const a=line(aside);
      button(a,T('＋ 加入所選','＋ Add selected'),()=>addOne(chosen),'hot');
      button(a,T('加入同檔通道','Add matching file'),()=>{
        const s=library.get(chosen),keys=Array.from(library.values()).filter(x=>(s.batch?x.batch===s.batch:x.key===s.key)&&!p.rows.some(t=>t.source===x.key));
        if(!keys.length)return tell(T('這個來源的通道已全部加入。','All channels from this source are already in the project.'));
        M.check(keys.length+p.rows.length<=128,'limit');edit(()=>keys.forEach(x=>add(x.key)));reveal()
      });
      note(aside,T('自動比對來源指紋。若檔案同名但內容不同，原軌會保持待連結狀態。','Fingerprints relink identical sources only. Different contents with the same name stay unlinked.'))
    }
  }
  const filters={raw:['原訊號','Original'],delta:['δ  0.5–4 Hz'],theta:['θ  4–8 Hz'],alpha:['α  8–13 Hz'],beta:['β  13–30 Hz'],gamma:['γ  30–45 Hz'],clean:['1–40 Hz'],line50:['50 Hz 陷波','50 Hz notch'],line60:['60 Hz 陷波','60 Hz notch']};
  function trackPanel(){
    const t=active();if(!t){sourcesPanel();return}
    const s=source(t),i=p.rows.indexOf(t);
    const top=line(aside);el(top,'h3','',T('軌道 ','Track ')+(i+1)).style.color=colors[t.color];
    button(top,'↑',()=>{edit(()=>M.move(p,t.id,i-1));reveal()},'tiny',T('上移','Move up')).disabled=!i;
    button(top,'↓',()=>{edit(()=>M.move(p,t.id,i+1));reveal()},'tiny',T('下移','Move down')).disabled=i===p.rows.length-1;
    const ops=line(aside);
    button(ops,T('複製','Duplicate'),()=>{edit(()=>focus=M.duplicate(p,t.id).id);reveal()});
    button(ops,T('刪除','Remove'),()=>edit(()=>{M.remove(p,t.id);focus=p.rows[Math.min(i,p.rows.length-1)]?.id||0}),'warn');
    input(field(aside,T('名稱','Name')),T('軌道名稱','Track name'),t.name,v=>set(t,'name',trim(v)),'text',{maxLength:90});
    note(aside,s?s.origin+' · '+fmt(t.duration,2)+' s':T('待連結 · 從「來源」載入相符的記錄','Missing · reload the matching recording in Sources'));
    if(library.size){
      const choices=sourceOptions();
      if(!s)choices.unshift(['',T('待連結','Missing')]);
      select(field(aside,T('更換來源','Change source')),T('更換來源','Change source'),choices,s?.key||'',k=>{
        if(k)edit(()=>M.assign(t,library.get(k)))
      })
    }
    const audio=t.kind==='Video'||t.kind==='Audio';
    const config=line(aside);
    input(field(config,T('偏移秒數','Offset s')),T('偏移秒數','Offset seconds'),+t.offset.toFixed(6),v=>{
      if(v<=-t.duration){panel();throw Error('offset')}set(t,'offset',v)
    },'number',{min:-t.duration,max:86400,step:'any'});
    if(!audio)select(field(config,T('濾波','Filter')),T('濾波器','Filter'),Object.entries(filters).filter(([k])=>M.allowed(t,k)).map(([k,a])=>[k,a.length===2?T(...a):a[0]]),t.filter,v=>set(t,'filter',v));
    const chips=line(aside);
    colors.forEach((col,j)=>{const n=button(chips,'',()=>set(t,'color',j),'trDot',T('色彩 ','Color ')+(j+1));n.style.background=col;press(n,t.color===j)});
    sep(aside);
    const g=input(field(aside,T('分組 · 腦區、受試者或條件','Group · region, subject or condition')),T('分組','Group'),t.group||t.kind,v=>set(t,'group',trim(v,48)),'text',{maxLength:48});
    const groups=el(aside,'datalist');groups.id='trGroups';g.setAttribute('list',groups.id);
    for(const name of new Set(p.rows.map(v=>v.group)))el(groups,'option').value=name;
    const group=line(aside),peers=p.rows.filter(v=>v.group===t.group);
    for(const [k,z,e] of [['mute','整組靜音','Mute group'],['solo','整組獨聽','Solo group']]){
      const on=peers.every(v=>v[k]);
      const b=button(group,T(z,e)+' · '+peers.length,()=>{edit(()=>peers.forEach(v=>v[k]=!on),false);gates();panel()});press(b,on)
    }
    if(p.rows.some(r=>r.kind==='EEG'))button(aside,T('依電極區域分組 EEG','Group EEG by region'),()=>edit(()=>{
      for(const v of p.rows){
        const n=source(v)?.name;
        if(v.kind!=='EEG'||!n||!Records.xy(n))continue;
        const k=Records.key(n);
        v.group=/^(FT|T)/.test(k)?'Temporal':/^(O|I|PO)/.test(k)?'Occipital':/^P/.test(k)?'Parietal':/^(C|FC)/.test(k)?'Central':'Frontal'
      }
    }));
    sep(aside);
    el(aside,'h4','',T('事件錨點','Event anchor'));
    const cues=(s?.events||[]).map((e,i)=>[i,fmt(e.time)+' s · '+e.label]);
    if(cues.length)select(aside,T('記錄事件','Recording event'),[['',T('選取記錄事件','Pick a recording event')],...cues],'',v=>{if(v!=='')set(t,'cue',s.events[+v].time)});
    const anchor=input(field(aside,T('軌內秒數','Source seconds')),T('軌內事件','Source cue'),t.cue??'',v=>set(t,'cue',v),'number',{min:0,max:t.duration,step:'any'});
    anchor.placeholder='—';
    const cuesBar=line(aside);
    button(cuesBar,T('游標設錨點','Set at cursor'),()=>{
      const x=local(t);M.check(x>=0&&x<=t.duration,'cue');set(t,'cue',x)
    });
    if(t.cue!==null)button(cuesBar,T('清除','Clear cue'),()=>set(t,'cue',null));
    const refs=p.rows.filter(v=>v!==t&&v.cue!==null);
    if(refs.length&&t.cue!==null){
      const ref=select(aside,T('參照軌','Reference track'),refs.map(v=>[v.id,(p.rows.indexOf(v)+1)+' · '+v.name]),refs[0].id,()=>{});
      button(aside,T('對齊兩個事件','Align the cues'),()=>edit(()=>M.align(p,p.rows.find(v=>v.id===+ref.value),t)),'hot')
    }else note(aside,T('在兩條軌道各設一個錨點，即可將本軌對齊另一軌。','Set cues on two tracks to align this track to the other.'))
  }
  function comparePanel(){
    el(aside,'h3','',T('跨軌比較','Compare tracks'));
    const a=p.rows.filter(t=>t.kind!=='Video');
    if(a.length<2){note(aside,T('需兩條可取樣的訊號軌。','Add two sampled tracks.'));return}
    const options=a.map(t=>[t.id,(p.rows.indexOf(t)+1)+' · '+t.name]);
    for(const i of [0,1])select(field(aside,i?'Y':'X'),i?'Y':'X',options,p.pair[i],v=>{
      if(p.pair[1-i]===+v)p.pair.reverse();else p.pair[i]=+v;panel()
    });
    button(aside,T('計算可見區間','Analyze visible range'),()=>{
      output.replaceChildren();
      const [a,b]=p.pair.map(i=>p.rows.find(t=>t.id===i));
      const v=M.overlap(a,b,signal(a),signal(b),p.view,p.view+p.span);
      note(output,fmt(v.from,3)+' – '+fmt(v.to,3)+' s · '+v.fs+' Hz');
      const metric=(name,n)=>{const u=line(output);el(u,'span','',name);el(u,'b','',n)};
      metric('Pearson r',fmt(v.r,4));
      const summary={from:v.from,to:v.to,fs:v.fs,r:v.r,pair:p.pair.slice(),tracks:[a,b].map(t=>({name:t.name,source:t.source,kind:t.kind,fs:t.fs,filter:t.filter,offset:t.offset}))};
      button(output,T('匯出比較 JSON','Export comparison JSON'),()=>download('comparison.json',JSON.stringify(summary,null,2)))
    },'hot');
    const output=box(aside,'trResult');
    note(aside,T('只取畫面中兩軌重疊部分，最長 120 秒。依較低取樣率對齊，上限 256 Hz。保留濾波，忽略增益與靜音。音訊取 RMS 包絡。','Uses visible overlap up to 120 s at the lower sample rate, capped at 256 Hz. Includes filters, ignores gain and mute. Audio uses its RMS envelope.'))
  }
  function panel(){
    aside.replaceChildren();
    const tabs=box(aside,'trTabs');
    for(const [id,z,e] of [['track','軌道','Track'],['sources','來源','Sources'],['compare','分析','Analyze'],['project','專案','Project']]){
      const b=button(tabs,T(z,e),()=>{page=id;panel()});press(b,id===page)
    }
    if(page==='track')trackPanel();
    if(page==='sources')sourcesPanel();
    if(page==='compare')comparePanel();
    if(page==='project')projectPanel();
    aside.scrollTop=0
  }
  function render(){
    pause(true);clearMedia();
    const top=list.scrollTop;
    rows=[];list.replaceChildren();if(!active())focus=p.rows[0]?.id||0;
    p.rows.forEach(row);
    if(rows.length<128&&windowKeys.length){
      const next=library.get(nextKey());
      if(next)button(list,T('＋ 新增下一軌','＋ Add next track')+'  ·  '+next.name,()=>addOne(),'trAppend')
    }
    if(!rows.length)note(list,T('按「新增軌道」或從「來源」匯入本機檔案。','Add a track or import a local file in Sources.'));
    list.scrollTop=top;
    speed.value=p.rate;
    text(count,p.rows.length+T(' 軌',' tracks'));
    undo.disabled=!history.length;
    const missing=p.rows.filter(r=>!source(r)).length;
    tell(missing?T('待連結來源 ','Unlinked sources ')+missing:T('波形各自縮放 · 點波形定位 · 拖左側編號排序','Auto scale per track · click to seek · drag numbers to reorder'),!!missing);
    panel();gates();draw();
    requestAnimationFrame(()=>{if(modal.open)draw()})
  }
  function layout(){
    clearMedia();modal.replaceChildren();rows=[];
    const head=box(modal,'trTitle'),title=line(head);
    el(title,'b','',T('多軌編輯室','Multitrack studio'));el(title,'span','trVersion','V81');
    count=el(title,'span','trCount');
    const controls=line(head);
    button(controls,T('＋ 新增軌道','＋ Add track'),()=>{if(nextKey())addOne();else{page='sources';panel()}},'hot');
    button(controls,T('匯入','Import'),()=>{page='sources';panel()});
    undo=button(controls,T('復原','Undo'),()=>{if(history.length){p=history.pop();render()}});
    button(controls,T('儲存專案','Save project'),save);
    button(controls,T('EN','繁中'),()=>document.querySelector('header .language').click());
    button(controls,'×',()=>modal.close(),'trClose',T('關閉多軌編輯室','Close multitrack studio'));
    const main=box(modal,'trBody'),editor=box(main,'trEditor'),bar=box(editor,'trTransport');
    play=button(bar,T('▶ 播放','▶ Play'),toggle,'play');
    button(bar,'■',()=>{pause(true);seek(0)},'',T('停止並回到起點','Stop and rewind'));
    loop=button(bar,'↻',()=>{p.loop=!p.loop;press(loop,p.loop)},'',T('全段循環','Loop session'));
    position=el(bar,'output','trPosition');
    speed=select(bar,T('播放速度','Speed'),[.25,.5,1,1.5,2].map(x=>[x,x+'×']),p.rate,v=>{p.rate=+v;paintHeads()});
    monitor=button(bar,T('聲化','Tones'),async()=>{
      if(!context)context=new AudioContext();
      await context.resume();sonify=!sonify;press(monitor,sonify);paintHeads()
    },'',T('以音高區分電位軌，以振幅控制音量','Monitor voltages as tones with amplitude mapped to volume'));
    press(monitor,sonify);
    const scale=line(bar);scale.classList.add('trScale');
    button(scale,'−',()=>zoom(p.span*2),'',T('縮小','Zoom out'));
    button(scale,T('全段','Fit'),()=>zoom(M.length(p)));
    button(scale,'＋',()=>zoom(p.span/2),'',T('放大','Zoom in'));
    const timeline=box(editor,'trTimeline');
    slider=input(timeline,T('共同播放位置','Playhead'),p.time,seek,'range',{min:0,max:M.length(p)||1,step:.001});
    slider.oninput=()=>seek(+slider.value);
    const axisRow=box(timeline,'trAxis');ticks=el(axisRow,'output');
    axis=hint(el(axisRow,'canvas'),T('秒數','Time in seconds'));jumpCanvas(axis);
    list=box(editor,'trRows');
    const bottom=box(editor,'trBottom');
    scroll=input(bottom,T('檢視區間起點','Viewport start'),p.view,()=>{},'range',{min:0,max:M.length(p),step:.001});
    scroll.oninput=()=>{p.view=+scroll.value;draw()};
    const messages=line(bottom);status=el(messages,'span','trMessage');status.setAttribute('role','status');
    button(messages,T('＋ 標記','＋ Mark'),()=>{
      edit(()=>p.markers.push({label:'M'+(p.markers.length+1),time:p.time}),false);draw();if(page==='project')panel()
    });
    aside=el(main,'aside','trSide');render()
  }
  async function open(){
    if(modal.open||busy)return;
    halt();busy=true;const ticket=++generation;
    try{
      modal.replaceChildren();modal.showModal();
      el(modal,'p','trNote',T('正在讀取選窗…','Preparing selection…'));
      await windowSources();
      if(ticket!==generation||!modal.open)return;
      if(!initialized){
        const d=readDecks();
        if(d?.length===2){
          const items=[];
          for(const item of d){
            const s=await sampled(item.name,item.x,item.fs,'Deck '+item.key,item.events.map(e=>({time:e.time-item.start,label:e.label})),kind(item.name),item.start);
            items.push(s)
          }
          if(ticket!==generation||!modal.open)return;
          for(const item of items)add(item.key)
        }else{
          const start=host.state().idx;
          for(let i=0;i<Math.min(4,windowKeys.length);i++)add(windowKeys[(start+i)%windowKeys.length])
        }
        p.span=Math.min(30,Math.max(1,M.length(p)));focus=p.rows[0]?.id||0;initialized=true
      }
      if(ticket===generation&&modal.open)layout()
    }catch(e){if(modal.open){page='project';layout();error(e)}}finally{busy=false}
  }
  modal.addEventListener('close',()=>{
    generation++;pause(true);clearMedia();sonify=false;context?.close();context=null;
    filtered.clear();modal.replaceChildren();rows=[];play=null
  });
  modal.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.code==='Space'&&!e.target.matches('input,select,button')){e.preventDefault();toggle()}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&modal.open)pause()});
  window.addEventListener('resize',()=>{if(modal.open&&play)draw()});
  new MutationObserver(()=>{rename();if(modal.open&&play){pause(true);layout()}}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  if(location.hash==='#tracks')requestAnimationFrame(open)
}
