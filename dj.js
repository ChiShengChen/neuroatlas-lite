/* DJ transports and channel monitoring. Scientific data stays on its native sample clock. */
function createDeckUI(api){
  const {root,el,ctx,text,line,dot,ramp,teal,pal,txt,bg,T,fmt,lim,at,host,point,now,stop,render,quiet,state}=api;
  const V=createDJModel(Signal,Roll), clock=NeuroDecks.createDecks(),bands=Signal.bands,
    ids=['A','B'],D={},scopeCards=[],pages={},trackColors={A:'#58e7cd',B:'#ffb476'},two=Math.PI*2;
  let mode='home',page='decks',eventKey,input,main,clips,eqRows,coefs,mixCache,mixControls=[],busControls=[],
    currentRows,bus,bypass=false,bSrc='follow',audio,soundMode='deck',rollData,rollKey,
    chord,active='A',scopeData,scopeOrigin=0,scopeKey,lastTime=0,raf,lastPaint=0,selectedNote,scenes=[],changed=false,
    fade=.5,shownStatus,historyKey,hold,hotBank={A:new Map(),B:new Map()},quant=false;
  const elx=(parent,cls,tag='div')=>el(tag,parent,cls);
  const assign=(n,s)=>{if(n.textContent!==String(s))n.textContent=s;return n};
  const L=(n,z,e)=>{n.langPair=[z,e||z];n.dataset.dual='';return assign(n,T(...n.langPair))};
  const hint=(n,z,e)=>{n.tipPair=[z,e||z];n.dataset.help28='';n.title=T(...n.tipPair);n.setAttribute('aria-label',n.title);return n};
  function button(parent,z,e,fn,cls=''){
    const n=L(elx(parent,cls,'button'),z,e);n.type='button';n.onclick=fn;return n
  }
  const press=(n,on)=>{if(n.getAttribute('aria-pressed')!==String(!!on))n.setAttribute('aria-pressed',!!on)};
  const title=(p,z,e)=>L(elx(p,'djtitle','strong'),z,e);
  const note=(p,z,e)=>L(elx(p,'djfoot'),z,e);
  const row=(p,cls='')=>elx(p,'djrow '+cls);
  const numeric=(p,v,min,max,step,fn,type='range')=>{
    const n=elx(p,'','input');Object.assign(n,{type,min,max,step,value:v});
    n[type==='range'?'oninput':'onchange']=()=>{if(n.value!==''&&n.checkValidity())fn(+n.value);else n.value=v};
    return n
  };
  function options(n,items,value){
    n.replaceChildren();
    for(const [v,z,e] of items){const o=el('option',n);if(e)L(o,z,e);else o.textContent=z;o.value=v}
    if(items.some(a=>String(a[0])===String(value)))n.value=value
  }
  function select(p,items,value,fn,z,e){
    const n=hint(el('select',p),z,e);options(n,items,value);n.onchange=()=>fn(n.value);return n
  }
  function field(p,z,e){const n=elx(p,'djfield','label');L(el('span',n),z,e);return n}
  const canvas=(p,h,z,e)=>{const n=elx(p,'djcanvas','canvas');n.style.height=h+'px';return hint(n,z,e)};
  const flag=(z,e)=>{shownStatus=[z,e];assign(status,T(z,e))};
  const save=(blob,name)=>host.download(blob,'NeuroAtlas-'+name);
  function json(obj,name){save(new Blob([JSON.stringify(obj)],{type:'application/json'}),name+'.json')}
  function pick(p,z,e,accept,max,fn){
    const n=el('input',p);n.type='file';n.hidden=true;n.accept=accept;
    n.onchange=async()=>{const f=n.files[0];n.value='';if(!f)return;
      try{if(f.size>max*1048576)throw Error();await fn(f)}
      catch{flag('請檢查格式、檔案大小或通道是否相符','Check the file size, format and channels.')}};
    return button(p,z,e,()=>n.click())
  }
  function graph(g,x,y,w,h,v,m,color){
    if(!v.length)return;
    const {c}=g,steps=Math.floor(w);c.beginPath();c.strokeStyle=color;c.lineWidth=1.25;
    for(let i=0;i<steps;i++){
      const a=Math.floor(i*v.length/steps),b=Math.max(a+1,Math.floor((i+1)*v.length/steps));
      let lo=v[a],hi=lo;for(let k=a+1;k<b;k++){lo=Math.min(lo,v[k]);hi=Math.max(hi,v[k])}
      const s=.46*h/(m||1);
      if(Number.isFinite(lo)){c.lineTo(x+i,y+h*.5-lo*s);c.lineTo(x+i,y+h*.5-hi*s)}
    }c.stroke()
  }
  const maxAbs=rows=>{let m=0;for(const x of rows)for(const v of x)if(Number.isFinite(v))m=Math.max(m,Math.abs(v));return m||1};
  const stamp=t=>{const ms=Math.max(0,Math.round(t*1000));return String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')};
  const labelOf={frontal:['額區','Frontal'],central:['中央','Central'],temporal:['顳區','Temporal'],parietal:['頂區','Parietal'],occipital:['枕區','Occipital'],other:['其他','Other']};
  const groupName=r=>T(...(labelOf[r]||labelOf.other));
  const bar=elx(null,'djbar djrow');root.prepend(bar);
  const modes=elx(bar,'djgroup'),buttons={},brand=assign(elx(bar,'djbrand','span'),'V81'),transport=row(bar,'djtransport');
  for(const [key,z,e] of [['home','儀表板','Dashboard'],['studio','編輯室','Studio'],['perform','演出','Performance']]){
    buttons[key]=button(modes,z,e,()=>switchMode(key));buttons[key].dataset.entry=key
  }
  const info=elx(transport,'djposition','output');
  button(transport,'上一窗','Previous',()=>jump(-1));button(transport,'下一窗','Next',()=>jump(1));
  const lang=button(transport,'EN','繁中',()=>document.querySelector('.language').click());
  const body=elx(root,'djbody'),tabs=row(body,'djtabs'),status=elx(body,'djstatus'),timeline=elx(body,'djtimelines'),
    centre=elx(body,'djcenter djrow'),short=row(body,'djshort'),deckBox=elx(body,'djdecks'),panels=elx(body,'djpanels');
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  function area(key,z,e){
    const tab=button(tabs,z,e,()=>go(key));tab.dataset.page=key;
    const panel=elx(panels,'djpanel');panel.dataset.area=key;
    pages[key]={panel,tab};return panel
  }
  const decks=area('decks','雙軌','Decks'),mixPanel=area('mix','混音台','Mixer');
  function setActive(k){active=k;for(const key of ids)D[key].box.classList.toggle('djfocus',key===k)}
  function halt(){
    if(!main)return;
    if(hold)release();
    clock.play('A',false);if(!clock.synced)clock.play('B',false);
    cancelAnimationFrame(raf);raf=0;lastTime=0;silence()
  }
  function runClock(){
    if(raf||mode==='home')return;
    lastTime=performance.now();
    const loop=time=>{
      raf=0;if(mode==='home'||!main)return;
      clock.tick(Math.max(0,(time-lastTime)/1000));lastTime=time;
      if(time-lastPaint>42||!clock.A.playing&&!clock.B.playing){paint();lastPaint=time}
      if(clock.A.playing||clock.B.playing)raf=requestAnimationFrame(loop)
    };
    raf=requestAnimationFrame(loop)
  }
  function jump(step){
    const s=state();halt();host.jump(lim(s.start+step*s.span,0,Math.max(0,s.file.duration-s.span)),s.span,s.idx)
  }
  function switchMode(next){
    if(!state().file)return;
    const prev=mode,t=clock.A?.time||0;halt();stop();quiet();host.pause();mode=next;
    for(const k in buttons)press(buttons[k],mode===k);
    body.hidden=transport.hidden=mode==='home';brand.hidden=mode==='home';
    root.classList.toggle('djmode',!body.hidden);root.classList.toggle('djperform',mode==='perform');
    document.body.classList.toggle('djactive',!body.hidden);document.body.classList.toggle('djlive',mode==='perform');
    if(mode==='home'){
      if(prev==='home')return;
      if(input&&input.file===state().file&&input.start===state().start)point(t/state().span,true);
      requestAnimationFrame(()=>{host.redraw();render()});return
    }
    update(state());if(prev==='home')clock.seek('A',lim(now()-state().start,0,clock.A.duration));go(mode==='perform'?'decks':page);
    if(mode==='perform')root.scrollTop=0;else bar.scrollIntoView({block:'nearest'})
  }
  function go(k){
    if(!pages[k])return;
    if(audio&&k!==page)silence();
    if(mode==='perform'&&!['decks','scope','roll','scene'].includes(k)){switchMode('studio')}
    page=k;
    for(const [key,{tab,panel}] of Object.entries(pages)){
      press(tab,k===key);panel.hidden=k!==key;tab.hidden=mode==='perform'&&!['decks','scope','roll','scene'].includes(key)
    }
    deckBox.hidden=centre.hidden=k!=='decks';short.hidden=k==='decks';
    timeline.classList.toggle('compact',k!=='decks');
    if(k==='mix')mixer();
    if(k==='roll')prepareRoll();
    if(k==='scene')sceneList();
    if(k==='decks'||k==='scope')prepareScopes();
    paint();requestAnimationFrame(paint)
  }
  function invalidate(){
    scopeKey=null;scopeData=null;eqRows=mixCache=null;rollData=null;rollKey=null;selectedNote=null;
    if(mode!=='home'&&(page==='decks'||page==='scope')&&D.B?.x)prepareScopes()
  }
  function loadTrack(k,clip,index,keep=false){
    const d=D[k],old=clock[k]?.time||0;
    d.clip=clip;d.index=lim(index,0,clip.names.length-1);d.x=clip.samples[d.index];d.fs=clip.fs;
    d.duration=d.x.length/d.fs;d.start=clip.start;d.name=clip.names[d.index];
    d.v=V.overview(d.x,d.fs);d.peak=maxAbs([d.x]);d.cached=null;d.isDirty=true;
    const id=clip.source+'|'+clip.start+'|'+d.duration;
    if(!hotBank[k].has(id)){
      if(hotBank[k].size>=256)hotBank[k].delete(hotBank[k].keys().next().value);
      hotBank[k].set(id,Array(8).fill(null))
    }
    d.cues=hotBank[k].get(id);d.slot=id;
    const linked=clock.synced,offset=clock.offset;
    if(!keep||!clock[k]||clock[k].duration!==d.duration||clock[k].fs!==clip.fs){
      clock.load(k,{duration:d.duration,fs:d.fs});clock.speed(k,+d.speed.value);if(keep)clock.seek(k,old)
    }
    if(keep&&linked)clock.sync(Math.max(0,-offset),Math.max(0,offset));
    options(d.sensor,clip.names.map((n,i)=>[i,n]),d.index);
    refreshEvents(d);
    d.peaks=NeuroDecks.grid(d.x,d.fs,+d.hz.value);resetBuffer(d);showCues(k)
  }
  function refreshEvents(d,keep=false){
    const prev=keep?d.event.value:'',clip=d.clip;
    // Keep onsets as jump targets. Also draw spans beginning before this deck.
    d.spans=clip.events?.filter(v=>v.duration>0&&v.time<d.start+d.duration&&v.time+v.duration>d.start)||[];
    d.events=clip.events?.filter(e=>e.time>=d.start&&e.time<d.start+d.duration)||[];
    options(d.event,[['',T('事件定位','Event')],...d.events.map((v,i)=>[String(i),stamp(v.time)+' '+(clip.sample?T(v.label,typeof AtlasLocale!=='undefined'?AtlasLocale.english(v.label):v.label):v.label)+Records.eventSpan(v)])],prev);
    d.event.disabled=!d.events.length;resetBuffer(d)
  }
  function resetBuffer(d){d.cached=null;d.isDirty=true}
  function loadB(keep=false){
    const s=state(),idx=lim(D.B.index??Math.max(0,s.idx?0:1),0,main.names.length-1);
    loadTrack('B',main,bSrc==='input'?s.idx:idx,keep);
    bChoice.value=bSrc;invalidate();paint()
  }
  function update(s){
    if(!s.file)return;
    const fresh=!input||input.file!==s.file,signal=fresh||input.start!==s.start||input.samples!==s.samples,channel=!input||input.idx!==s.idx;
    if(mode==='home'&&!fresh){if(signal||channel)changed=true;return}
    if(fresh){
      halt();hotBank={A:new Map(),B:new Map()};scenes=[];bSrc='follow';bChoice.value='follow';
      currentRows=V.channels(s.file.names);bus=V.buses(currentRows);bypass=false;D.B.index=s.file.names.length>1?(s.idx+1)%s.file.names.length:0;
      input=null;main=null;clips=null;changed=true;
      if(mode==='home')return
    }
    if(signal||channel||changed){
      halt();changed=false;input=s;
      main={file:s.file,recordId:s.recordId,names:s.file.names,samples:s.samples,fs:s.file.fs,start:s.start,events:s.file.events,source:'record',idx:s.idx,sample:s.file.sample};
      clips=main;
      loadTrack('A',clips,s.idx,!signal);
      loadB(!signal);
      if(!fresh)flag('','');
      if(signal)clock.seek('A',lim(now()-s.start,0,s.span));
      invalidate();info.textContent=stamp(s.start)+' – '+stamp(s.start+s.span);
      if(page==='mix')mixer();if(page==='roll')prepareRoll();
    }
    if(mode!=='home'){
      if(eventKey!==s.file.events||eventKey?.length){
        eventKey=s.file.events;
        for(const d of Object.values(D))if(d.clip?.file===s.file){
          d.clip.events=eventKey;refreshEvents(d,true)
        }
      }
      paint()
    }
  }
  function selectA(i){
    const t=clock.A.time;host.channel(i);if(main){clock.seek('A',t);paint()}
  }
  function transportDeck(k){
    const d=D[k]={k},color=trackColors[k],wrap=elx(timeline,'djstrip'),toolbar=row(wrap);
    wrap.style.setProperty('--side',color);
    const tag=assign(elx(toolbar,'djid','b'),k);
    d.sensor=select(toolbar,[],0,x=>{
      if(k==='A')selectA(+x);
      else{loadTrack(k,d.clip,+x,true);invalidate();paint()}
    },'電極 '+k,'Channel '+k);
    d.play=button(toolbar,'播放','Play',()=>play(k),'djprime');
    d.stamp=elx(toolbar,'djstamp','output');d.meter=elx(toolbar,'djmeter','span');
    d.source=elx(toolbar,'djsource','span');
    d.event=select(toolbar,[],'',v=>{if(v!=='')seek(k,d.events[+v].time-d.start,false)},'事件 '+k,'Event '+k);
    d.wave=canvas(wrap,97,'彩色波形 '+k+'，點擊或拖曳定位','Spectral waveform '+k+', click or drag to seek');
    d.wave.tabIndex=0;d.wave.classList.add('djwave');
    d.wave.onpointerdown=e=>{setActive(k);d.wave.setPointerCapture(e.pointerId);seek(k,at(e,d.wave)*d.duration)};
    d.wave.onpointermove=e=>{if(d.wave.hasPointerCapture(e.pointerId))seek(k,at(e,d.wave)*d.duration)};
    d.wave.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();jog(k,e.key==='ArrowLeft'?-1:1)}};
    d.box=elx(deckBox,'djdeck');d.box.style.setProperty('--side',color);
    d.box.onpointerdown=()=>setActive(k);
    const deckRow=elx(d.box,'djpadrow');
    const jogBox=elx(deckRow,'djdial');
    d.jog=canvas(jogBox,116,'轉盤 '+k+'，拖曳微調，雙擊歸零','Jog wheel '+k+', drag to scrub or double-click to reset');
    let startAngle,jogFrac=0;
    const angle=e=>{const b=d.jog.getBoundingClientRect();return Math.atan2(e.clientY-b.top-b.height/2,e.clientX-b.left-b.width/2)};
    d.jog.onpointerdown=e=>{d.jog.setPointerCapture(e.pointerId);startAngle=angle(e);jogFrac=0;clock.play(k,false);paint()};
    d.jog.onpointermove=e=>{
      if(!d.jog.hasPointerCapture(e.pointerId))return;
      const a=angle(e),dx=a-startAngle;startAngle=a;jogFrac+=Math.atan2(Math.sin(dx),Math.cos(dx))/two*(e.shiftKey?24:d.fs);
      const n=Math.trunc(jogFrac);if(n){jog(k,n);jogFrac-=n}
    };
    d.jog.ondblclick=()=>seek(k,0,false);
    const padBox=elx(deckRow,'djpadbox'),controls=row(padBox,'djflat');
    button(controls,'−1','−1',()=>jog(k,-1));button(controls,'+1','+1',()=>jog(k,1));
    d.speed=select(controls,[.25,.5,.75,1,1.25,1.5,2].map(v=>[v,v+'×']),1,v=>{clock.speed(k,+v);paint()},'速度 '+k,'Rate '+k);
    d.hz=select(controls,[2,4,6,8,10,12,15,20,30,40].map(v=>[v,v+' Hz']),10,v=>{
      d.peaks=NeuroDecks.grid(d.x,d.fs,+v);resetBuffer(d);paint()
    },'振盪峰值 '+k,'Peak grid '+k);
    d.grid=el('input',field(controls,'峰格','Peaks'));d.grid.type='checkbox';d.grid.onchange=()=>{resetBuffer(d);paint()};
    d.snap=el('input',field(controls,'吸附','Snap'));d.snap.type='checkbox';
    d.clear=button(controls,'清除','Clear',()=>{d.erase=!d.erase;press(d.clear,d.erase)});
    const pads=elx(padBox,'djpads');
    d.pads=Array.from({length:8},(_,i)=>{
      const b=button(pads,String(i+1),String(i+1),e=>cue(k,i,e.shiftKey));b.style.setProperty('--pad',pal[i]);return b
    });
    const loopBar=row(padBox,'djflat');
    d.loopMode=select(loopBar,[['loop','循環','Loop'],['roll','按住','Roll']],'loop',()=>release(),'循環模式 '+k,'Loop mode '+k);
    d.loops=[.5,1,2,4,8].map(sec=>{
      const b=button(loopBar,sec+'s',sec+'s',()=>{
        if(d.loopMode.value!=='loop')return;
        clock.loop(k,clock[k].loop?.length===sec?0:sec,snap(k,clock[k].time));paint()
      });
      const pressRoll=()=>{if(d.loopMode.value!=='roll'||hold)return;
        hold={k,on:clock[k].playing};clock.roll(k,sec,d.slip.checked,snap(k,clock[k].time));clock.play(k,true);runClock();paint()};
      b.onpointerdown=e=>{if(d.loopMode.value==='roll'){b.setPointerCapture(e.pointerId);pressRoll()}};
      b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>{if(hold?.k===k)release()};
      b.onkeydown=e=>{if(e.code==='Space'||e.key==='Enter')pressRoll()};b.onkeyup=()=>{if(hold?.k===k)release()};
      return [b,sec]
    });
    d.slip=el('input',field(loopBar,'滑行','Slip'));d.slip.type='checkbox';d.slip.checked=true;
    button(loopBar,'停止','Stop',()=>{release();clock.loop(k,0);clock.play(k,false);seek(k,0,false)});
    return d
  }
  function release(){
    if(!hold)return;const {k,on}=hold;hold=null;clock.roll(k,0);clock.play(k,on);paint()
  }
  function snap(k,t){const d=D[k];return d.snap.checked?NeuroDecks.snap(d.peaks,t,.65/+d.hz.value):t}
  function jog(k,n){clock.jog(k,n);setActive(k);paint()}
  function seek(k,t,grid=true){clock.seek(k,grid?snap(k,t):t);setActive(k);paint()}
  function play(k){setActive(k);clock.play(k,!clock[k].playing);runClock();paint()}
  function showCues(k){
    const d=D[k];if(!d.cues)return;
    d.pads.forEach((n,i)=>{
      const t=d.cues[i];press(n,t!=null);
      assign(n,t==null?i+1:(i+1)+' · '+fmt(t,2));
      n.title=t==null?T('新增定位點','Set cue'):stamp(t+d.start)+' · '+T('Shift 點擊刪除','Shift-click to clear')
    })
  }
  function cue(k,i,clear=false){
    const d=D[k];setActive(k);
    if(clear||d.erase){d.cues[i]=null;d.erase=false;press(d.clear,false)}
    else if(d.cues[i]==null)d.cues[i]=snap(k,clock[k].time);
    else seek(k,d.cues[i],false);
    resetBuffer(d);showCues(k);paint()
  }
  transportDeck('A');transportDeck('B');setActive('A');
  function syncTime(method){
    if(method==='off')clock.sync(false);
    else if(method==='zero')clock.sync(0,0);
    else if(method==='peak'){
      if(!D.A.peaks.length||!D.B.peaks.length)return flag('目前找不到兩側峰值','No matched peaks available');
      const q=NeuroDecks.align(D.A.peaks,clock.A.time,D.B.peaks,clock.B.time);clock.sync(q.a,q.b)
    }else clock.sync(clock.A.time,clock.B.time);
    invalidate();runClock();paint()
  }
  const sync=button(centre,'連動','Sync',()=>syncTime(clock.synced?'off':'time'),'djprime');
  button(centre,'同起點','Zero offset',()=>syncTime('zero'));
  button(centre,'對齊峰值','Align peaks',()=>syncTime('peak'));
  const delta=elx(centre,'djfine','output');
  const fadeBox=row(centre,'djfade');
  button(fadeBox,'A','A',()=>setFade(0));
  const cross=hint(numeric(fadeBox,.5,0,1,.01,setFade),'交叉淡化，只影響監聽','Crossfader · monitor only');
  button(fadeBox,'B','B',()=>setFade(1));
  const balance=elx(fadeBox,'djfine','output');
  function setFade(f){fade=f;cross.value=f;paint()}
  const audioBtn=button(centre,'聲化監聽','Sonify',()=>listen('deck'));
  button(short,'播放 A','Play A',()=>play('A'));
  button(short,'暫停雙軌','Pause both',()=>{halt();paint()});
  const pos=elx(short,'djfine','output');
  const scrub=hint(numeric(short,0,0,1,.00001,t=>seek('A',t*D.A.duration)),'A 軌時間','Deck A time');scrub.classList.add('djscrub');
  button(short,'雙軌控制','Deck controls',()=>go('decks'));
  const extra=row(decks,'djextra');
  const bChoice=select(field(extra,'B 軌來源','Deck B'),[['follow','同窗電極','Same window'],['input','原始輸入','Input']],'follow',v=>{
      halt();bSrc=v;loadB()
    },'B 軌來源','Deck B source');
  const blendCanvas=canvas(decks,73,'交叉淡化波形','Crossfade monitor');
  note(decks,'彩色波形依頻帶功率混色。按空白播放，數字 1–8 設定或跳至定位點。按住 Roll 暫時循環，Slip 放開後回到持續推進的時間。監聽不修改 EEG。','Waveform color follows band power. Space plays the active deck. 1–8 set or recall cues. Hold Roll for a temporary loop. Slip resumes the advancing clock. Monitoring leaves EEG unchanged.');
  function waveform(d){
    const g=ctx(d.wave);if(!g)return;
    const {c,w,h}=g,deck=clock[d.k],xx=t=>t*w/d.duration,y=h*.44,margin=h>=64?17:8;
    if(!d.cached||d.cached.width!==d.wave.width||d.cached.height!==d.wave.height||d.isDirty){
      const layer=el('canvas'),C=ctx(layer,w,h).c;d.cached=layer;d.isDirty=false;
      const grad=C.createLinearGradient(0,0,w,0);d.v.forEach((v,i)=>grad.addColorStop((i+.5)/d.v.length,v.color));
      const step=[.1,.25,.5,1,2,5,10,30].find(t=>t*w/d.duration>=66)||30;
      for(let t=0;t<d.duration;t+=step){line(C,xx(t),0,xx(t),h-margin,'#213647');
        if(h>=64)text(C,fmt(d.start+t,1)+'s',xx(t)+4,h-8,'#8098ae','left',10)}
      if(d.grid.checked){
        let prev=-100;
        for(const t of d.peaks)if(xx(t)-prev>2){line(C,xx(t),3,xx(t),h-margin,'#7896ba66');prev=xx(t)}
      }
      line(C,0,y,w,y,'#516677');graph({c:C},0,1,w,h-margin,d.x,d.peak,grad);
      for(const v of d.spans){
        const left=xx(Math.max(0,v.time-d.start)),right=xx(Math.min(d.duration,v.time+v.duration-d.start));
        C.fillStyle=trackColors[d.k]+'b0';
        C.fillRect(left,7,Math.max(1,right-left-1),3);
      }
      for(const v of d.events){const x=xx(v.time-d.start);line(C,x,0,x,h-margin,'#fff8');dot(C,x,4,3,'white')}
      d.cues.forEach((t,i)=>{if(t!=null){const x=xx(t);line(C,x,0,x,h-margin,pal[i],1.6);
        C.fillStyle=pal[i];C.fillRect(x,0,15,14);text(C,i+1,x+7,7,bg,'center',11)}})
    }
    c.drawImage(d.cached,0,0,w,h);
    const cycle=deck.roll||deck.loop;
    if(cycle){c.fillStyle=trackColors[d.k]+'40';c.fillRect(xx(cycle.start),0,xx(cycle.length),h);line(c,xx(cycle.start),1,xx(cycle.end),1,trackColors[d.k],2)}
    if(deck.roll?.slip)line(c,xx(deck.roll.virtual),0,xx(deck.roll.virtual),h,pal[2],1);
    const x=lim(xx(deck.time),1,w-1);line(c,x,0,x,h,'white',1.5);dot(c,x,5,3,trackColors[d.k]);
    const m=V.rms(d.x,d.fs,deck.time);
    assign(d.stamp,stamp(d.start+deck.time));assign(d.meter,fmt(m.rms,1)+' µV RMS');
    assign(d.source,T('選窗','Selection'));
    assign(d.play,deck.playing?T('暫停','Pause'):T('播放','Play'));press(d.play,deck.playing);
    d.speed.value=deck.rate;d.loops.forEach(([n,t])=>press(n,cycle&&Math.abs(cycle.length-t)<=1/d.fs));
    if(page!=='decks')return;
    const dial=ctx(d.jog);if(!dial)return;
    const {c:q,w:W,h:H}=dial,R=Math.min(W,H)/2-3,X=W/2,Y=H/2,angle=two*deck.time-Math.PI*.5;
    const rad=q.createRadialGradient(X,Y,0,X,Y,R);rad.addColorStop(0,'#203547');rad.addColorStop(.67,'#101b27');rad.addColorStop(.8,'#253442');rad.addColorStop(1,'#09101c');
    dot(q,X,Y,R,rad);
    for(let i=0;i<60;i++){
      const a=i*two/60,u=Math.cos(a),v=Math.sin(a),r=R-(i%5?4:8);
      line(q,X+r*u,Y+r*v,X+R*u,Y+R*v,i%5?'#486174':trackColors[d.k],i%5?1:1.8)
    }
    dot(q,X+(R-12)*Math.cos(angle),Y+(R-12)*Math.sin(angle),3.7,trackColors[d.k]);
    text(q,d.name,X,Y-8,trackColors[d.k],'center',14,R*1.12);text(q,'#'+Math.min(deck.count-1,deck.sample),X,Y+11,txt,'center',10,R*1.15)
  }
  function monitor(){
    const g=ctx(blendCanvas);if(!g)return;const {c,w,h}=g;
    line(c,0,h/2,w,h/2);c.strokeStyle=fade<.5?teal:pal[2];c.lineWidth=1.2;c.beginPath();
    const m=Math.max(D.A.peak,D.B.peak);
    const a=clock.A.time,b=clock.B.time;
    let on=false;
    for(let i=0;i<w;i++){
      const dt=i/w*2-1,xa=D.A.x[Math.round((a+dt)*D.A.fs)],xb=D.B.x[Math.round((b+dt)*D.B.fs)];
      if(fade<1&&xa==null||fade>0&&xb==null){on=false;continue}
      const y=h*(.5-.43*((1-fade)*(xa||0)+fade*(xb||0))/m);
      if(!on)c.moveTo(i,y);else c.lineTo(i,y);on=true
    }c.stroke();line(c,w/2,0,w/2,h,'#fffa');
    text(c,T('監聽 · ±1 秒','Monitor · ±1 s'),9,11,txt);
    assign(balance,Math.round((1-fade)*100)+' / '+Math.round(fade*100));
    press(sync,clock.synced);assign(delta,(clock.synced?'Δ ':'')+fmt(clock.synced?clock.offset:b-a,3)+' s')
  }
  const mixTop=row(mixPanel);
  const bypassBtn=button(mixTop,'旁通','Bypass',()=>{bypass=!bypass;updateMix(true)});
  button(mixTop,'全部重設','Reset mix',()=>{currentRows=V.channels(main.names);bus=V.buses(currentRows);bypass=false;mixer()});
  const listenMix=button(mixTop,'立體聲監聽','Stereo monitor',()=>listen('mix'));
  const exportMix=button(mixTop,'匯出雙聲道 CSV','Stereo CSV',()=>{
    const [l,r]=mixSignal();host.saveCSV([['seconds','L_uV','R_uV'],...Array.from(l,(v,i)=>[main.start+i/main.fs,v,r[i]])],'stereo')
  });
  const mixWave=canvas(mixPanel,104,'雙聲道輸出','Stereo monitor output');
  const busBox=elx(mixPanel,'djbus'),mixGrid=elx(mixPanel,'djmixgrid');
  note(mixPanel,'S 獨聽 · M 靜音 · 依頭皮區域分組。電平為最近 250 ms 的 RMS 與峰值。聲像和增益只作用於監聽和雙聲道匯出。','S solo · M mute · grouped by scalp region. Meters show 250 ms RMS and peak. Pan and gain affect monitoring and stereo export only.');
  function mixer(){
    if(!clips)return;
    mixGrid.replaceChildren();busBox.replaceChildren();mixControls=[];busControls=[];
    function switches(p,v,tag){
      const g=row(p,'djflat');
      const s=button(g,'S','S',()=>{v.solo=!v.solo;updateMix()});
      const m=button(g,'M','M',()=>{v.mute=!v.mute;updateMix()});
      hint(s,tag+' 獨聽',tag+' solo');hint(m,tag+' 靜音',tag+' mute');
      const vol=hint(numeric(g,v.gain,0,2,.01,x=>{v.gain=x;updateMix()}),tag+' 增益',tag+' gain');
      const out=elx(g,'djfine','output');
      return ()=>{press(s,v.solo);press(m,v.mute);assign(out,fmt(v.gain,2)+'×');vol.disabled=bypass}
    }
    for(const [r,v] of Object.entries(bus)){
      const b=elx(busBox,'djbusline');
      const z=assign(el('b',b),groupName(r));z.style.color=Roll.colors[r];
      busControls.push(switches(b,v,groupName(r)))
    }
    currentRows.forEach((v,i)=>{
      const b=elx(mixGrid,'djchannel'),n=main.names[i];
      b.style.setProperty('--rail',Roll.colors[v.region]);const tag=button(b,n,n,()=>selectA(i),'djsensor');press(tag,i===state().idx);
      const levels=elx(b,'djvu'),g=elx(levels,'djfill'),mark=elx(levels,'djpeak');
      const val=elx(b,'djbval','output'),control=switches(b,v,n);
      const pan=hint(numeric(b,v.pan,-1,1,.02,q=>{v.pan=q;updateMix()}),n+' 左右聲像',n+' stereo pan');
      const panVal=elx(b,'djfine','output');
      mixControls.push({g,mark,val,control,panVal,v,b,pan})
    });updateMix(true)
  }
  function updateMix(filter=false){
    mixCache=null;
    if(filter||!eqRows)eqRows=clips.samples;
    coefs=V.mix(currentRows,bus,bypass);press(bypassBtn,bypass);
    busControls.forEach(f=>f());mixControls.forEach(({control,v,panVal,b,pan},i)=>{
      control();b.classList.toggle('djdim',!coefs[i].amp);pan.disabled=bypass;
      assign(panVal,v.pan===0?T('中央','Center'):(v.pan<0?'L ':'R ')+Math.round(Math.abs(v.pan)*100))
    });
    if(page==='mix')paintMix()
  }
  function mixSignal(){
    if(!mixCache){
      coefs=V.mix(currentRows,bus,bypass);
      if(!eqRows)eqRows=clips.samples;
      mixCache=V.stereo(eqRows,coefs)
    }
    return mixCache
  }
  function paintMix(){
    const g=ctx(mixWave);if(!g)return;
    const stereo=mixSignal(),m=maxAbs(stereo);
    stereo.forEach((x,k)=>{graph(g,32,k*g.h/2,g.w-40,g.h/2,x,m,pal[k]);text(g.c,k?'R':'L',8,g.h*(k+.5)/2,pal[k])});
    const x=32+(g.w-40)*clock.A.time/D.A.duration;line(g.c,x,0,x,g.h,'white');
    mixControls.forEach(({g,mark,val},i)=>{
      if(!eqRows[i])return;const q=V.rms(eqRows[i],main.fs,clock.A.time),amp=coefs[i].amp;
      g.style.width=lim(q.rms*amp,0,100)+'%';mark.style.left=lim(q.peak*amp,0,99)+'%';
      assign(val,fmt(q.rms*amp,1)+' µV');val.title=fmt(q.peak*amp,2)+' µV peak'
    })
  }
  function silence(){
    if(audio){audio.close().catch(()=>{});audio=null}chord=null;
    for(const b of [listenMix,audioBtn,noteAudio])if(b)press(b,false)
  }
  async function listen(kind){
    const on=audio&&soundMode===kind;silence();if(on)return;
    try{
      const a=audio=new (window.AudioContext||window.webkitAudioContext)();soundMode=kind;
      const out=a.createGain();out.gain.value=.035;out.connect(a.destination);
      chord=Array.from({length:2},(_,i)=>{
        const pan=a.createStereoPanner();pan.pan.value=kind==='mix'?(i?1:-1):0;pan.connect(out);
        return [130.81,196,261.63,329.63,392].map(hz=>{
          const tone=a.createOscillator(),gain=a.createGain();tone.frequency.value=hz;gain.gain.value=0;
          tone.connect(gain);gain.connect(pan);tone.start();return {tone,gain}
        })
      });
      await a.resume();if(a!==audio)return;
      press(kind==='mix'?listenMix:kind==='deck'?audioBtn:noteAudio,true);
      sound()
    }catch{silence();flag('目前環境無法播放聲音','Audio is unavailable here.')}
  }
  function sound(){
    if(!audio||!chord)return;
    let levels,notes=[];
    if(soundMode==='mix'){
      levels=mixSignal().map(x=>{
        const m=Math.round(main.fs),a=lim(Math.round((clock.A.time-.5)*main.fs),0,x.length-m);
        return Signal.spectrum(x.subarray(a,a+m),main.fs).abs
      })
    }else if(soundMode==='roll')notes=visibleNotes().filter(n=>n.start<=clock.A.time&&n.end>clock.A.time).sort((a,b)=>b.power-a.power).slice(0,10);
    else levels=ids.map(k=>{const d=D[k];return d.v[Math.min(d.v.length-1,Math.floor(clock[k].time*d.v.length/d.duration))].abs});
    chord.forEach((q,i)=>q.forEach(({gain,tone},k)=>{
      let v;
      if(soundMode==='roll'){
        const n=notes[5*i+k];if(n)tone.frequency.setTargetAtTime(440*2**((n.pitch-69)/12),audio.currentTime,.01);v=n?n.velocity/128:0
      }else v=Math.min(1,Math.sqrt(levels[i][k])/16)*(soundMode==='mix'?1:i?fade:1-fade);
      gain.gain.setTargetAtTime(v,audio.currentTime,.025)
    }))
  }
  const rollPanel=area('roll','鋼琴卷軸','Piano roll'),rollTop=row(rollPanel),
    sensitivity=numeric(field(rollTop,'靈敏度','Sensitivity'),1,.5,2,.1,()=>{rollKey=null;prepareRoll()},'number'),
    region=select(rollTop,[['*','全部分區','All regions'],...Object.entries(labelOf).map(([k,v])=>[k,...v])],'*',()=>{selectedNote=null;paintRoll()},'頭皮區域','Scalp region'),
    noteBand=select(rollTop,[['*','所有頻帶','All bands'],...bands.map(([symbol,name],i)=>[i,symbol+' '+name])],'*',()=>{selectedNote=null;paintRoll()},'頻帶','Band'),
    noteAudio=button(rollTop,'音符聲化','Sonify notes',()=>listen('roll'));
  const visibleNotes=()=>rollData?.notes.filter(v=>(region.value==='*'||v.region===region.value)&&(noteBand.value==='*'||v.band===+noteBand.value))||[];
  button(rollTop,'匯出 MIDI','Export MIDI',()=>{
    const notes=visibleNotes();if(!notes.length)return flag('目前沒有可匯出的音符','No notes to export.');
    save(new Blob([Roll.midi(notes,{speed:clock.A.rate,duration:rollData.duration})],{type:'audio/midi'}),'roll.mid')
  });
  button(rollTop,'音符 CSV','Notes CSV',()=>host.saveCSV([['sensor','region','band','onset_s','end_s','peak_s','Hz','rms_uV','energy_uV2s','pitch','velocity'],
    ...visibleNotes().map(n=>[n.sensor,n.region,bands[n.band][1],clips.start+n.start,clips.start+n.end,clips.start+n.time,n.hz,n.amp,n.energy,n.pitch,n.velocity])],'notes'));
  const rollLegend=row(rollPanel),rollView=canvas(rollPanel,326,'振盪爆發鋼琴卷軸','Oscillation piano roll'),
    rollDesc=elx(rollPanel,'djreadout'),rollStatus=elx(rollTop,'djfine');
  for(const [r,name] of Object.entries(labelOf))L(el('span',rollLegend),...name).style.color=Roll.colors[r];
  note(rollPanel,'時間與頻率依實際取樣，亮度代表 RMS，顏色表示頭皮分區。點音符定位到峰值。MIDI 音高為峰值頻率升六個八度，力度由 RMS 決定。','Time and frequency follow the data. Brightness shows RMS and color shows scalp group. Select a note to seek its peak. MIDI shifts peaks up six octaves and maps RMS to velocity.');
  let rollToken,boxes=[];
  function prepareRoll(){
    if(rollKey===clips||!clips)return;
    const token=rollToken={},s=rollKey=clips;rollData=null;selectedNote=null;
    let i=0,notes=[];
    function part(){
      if(token!==rollToken||rollKey!==s)return;
      const r=Roll.run(s.samples.slice(i,i+4),s.fs,s.names.slice(i,i+4),{sensitivity:+sensitivity.value});
      notes.push(...r.notes.map(n=>({...n,channel:i+n.channel,midiChannel:undefined})));i+=4;
      assign(rollStatus,Math.min(i,s.names.length)+' / '+s.names.length);
      if(i<s.names.length)setTimeout(part,5);
      else{
        notes.sort((a,b)=>a.start-b.start);
        rollData={duration:r.duration,notes};assign(rollStatus,fmt(r.hop,3)+' s');paintRoll()
      }
    }
    setTimeout(part,0)
  }
  function paintRoll(){
    const g=ctx(rollView);if(!g)return;
    const {c,w,h}=g,W=w-51,H=h-38;boxes=[];
    if(!rollData){text(c,T('偵測振盪中…','Detecting bursts…'),w/2,h/2,teal,'center',14);return}
    const x=t=>40+t*W/rollData.duration,high=Math.min(45,clips.fs/2),y=f=>10+H*(1-Math.sqrt(f/high));
    const notes=visibleNotes();
    for(const v of [0,1,2,4,8,13,20,30,45])if(v<=high){line(c,40,y(v),w-10,y(v));text(c,v+' Hz',34,y(v),txt,'right',10)}
    const ticks=w>620?10:5;
    for(let i=0;i<=ticks;i++){
      const t=rollData.duration*i/ticks;line(c,x(t),10,x(t),H+10,'#213245');
      text(c,fmt(clips.start+t,1)+'s',x(t),h-13,txt,i===ticks?'right':'center',10)
    }
    for(const v of notes){
      const l=x(v.start),r=x(v.end),b=y(v.hz)+((v.channel%5)-2)*1.25;
      c.fillStyle=v.color;c.globalAlpha=lim(.32+.15*Math.log2(1+v.amp),.32,1);c.fillRect(l,b-3,Math.max(2,r-l),6);
      c.globalAlpha=1;boxes.push({l,r,b,v});
      if(v===selectedNote){c.strokeStyle='white';c.strokeRect(l,b-5,r-l,10)}
    }
    line(c,x(clock.A.time),0,x(clock.A.time),H+10,'white',1.4);
    const n=selectedNote;assign(rollDesc,n?[n.sensor,groupName(n.region),fmt(n.hz,2)+' Hz',fmt(n.amp,2)+' µV RMS',fmt(n.energy,2)+' µV²·s',stamp(clips.start+n.start)+' – '+stamp(clips.start+n.end),'MIDI '+n.pitch].join('  ·  '):
      notes.length?notes.length+T(' 個振盪片段',' bursts'):T('無符合條件的片段，可調整靈敏度與選窗','No matching bursts. Adjust the sensitivity or window.'))
  }
  rollView.onclick=e=>{
    const b=rollView.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
    const hit=boxes.filter(n=>n.l-3<=x&&x<n.r+3&&Math.abs(n.b-y)<9).sort((a,b)=>Math.abs(y-a.b)-Math.abs(y-b.b))[0];
    selectedNote=hit?.v||null;seek('A',selectedNote?.time??at(e,rollView,40,11)*D.A.duration,false)
  };
  const scopes=area('scope','監測圖','Scopes'),scopeBar=row(scopes),scopeBand=select(field(scopeBar,'相位頻帶','Phase band'),bands.map(([sym,n],i)=>[i,sym+' '+n]),2,()=>{prepareScopes();paintScopes()},'相位頻帶','Phase band'),
    scopeNote=elx(scopeBar,'djfine'),allScopes=elx(scopes,'djscopes'),deckScopes=elx(decks,'djscopes djpair');
  let scopeDetail=false;
  const more=button(scopeBar,'展開九圖','Show all nine',()=>{scopeDetail=!scopeDetail;press(more,scopeDetail);L(more,...(scopeDetail?['收合至兩圖','Show two']:['展開九圖','Show all nine']));paintScopes()});
  const scopeNames=ScopeMeters.modes.map(m=>[m,ScopeMeters.title(m,z=>z),ScopeMeters.title(m,(_,e)=>e)]);
  for(const [parent,list] of [[deckScopes,['radial','xy']],[allScopes,ScopeMeters.modes]]){
    for(const [i,key] of list.entries()){
      const box=elx(parent,'djscope'),top=row(box);
      const choice=select(top,scopeNames,key,()=>paintScopes(),'圖表類型','Scope type');
      const read=elx(top,'djfine'),cv=canvas(box,216,'雙軌分析','Dual-channel scope');
      scopeCards.push({box,choice,read,cv,deck:parent===deckScopes,index:i});
      cv.onclick=e=>{if(['waterfall','centroid'].includes(choice.value)&&scopeData)seek('A',scopeOrigin+at(e,cv)*scopeData.duration,false)}
    }
  }
  note(scopes,'使用兩軌重疊時間與連動偏移。同頻率資料才顯示兩軌統計。指標以 A 軌時間定位，頻譜、瀑布圖以 A 軌為主。','Comparison uses overlapping samples and the linked offset. Paired metrics require equal sample rates. The A cursor sets analysis time. Spectra and waterfall show A.');
  function prepareScopes(){
    const {A,B}=D;
    if(!A.x||!B.x)return;
    const offset=clock.synced?clock.offset:0,band=+scopeBand.value;
    if(scopeKey&&scopeKey[0]===A.x&&scopeKey[1]===B.x&&scopeKey[2]===offset&&scopeKey[3]===band)return;
    scopeData=null;scopeKey=[A.x,B.x,offset,band];
    assign(scopeNote,'');if(A.fs!==B.fs||A.fs<16||A.fs>4096)return;
    const n=Math.round(offset*A.fs);scopeOrigin=Math.max(0,-n)/A.fs;
    const x=A.x.subarray(Math.max(0,-n)),y=B.x.subarray(Math.max(0,n));
    if(Math.min(x.length,y.length)<Math.max(4,A.fs*.5))return;
    try{scopeData=ScopeMeters.analyze([x,y],A.fs,{names:[A.name,B.name],band})}
    catch{assign(scopeNote,T('數值超出範圍','Values out of range'))}
  }
  function paintScopes(){
    if(!['scope','decks'].includes(page))return;
    prepareScopes();
    for(const o of scopeCards){
      if(o.deck!==(page==='decks'))continue;
      o.box.hidden=!o.deck&&!scopeDetail&&o.index>1;
      const g=ctx(o.cv);if(!g||o.box.hidden)continue;
      if(!scopeData){
        text(g.c,T('兩軌取樣率需相同，且有重疊資料','Match rates and overlap first'),g.w/2,g.h/2,txt,'center',13,g.w-10);assign(o.read,'—');continue
      }
      const v=ScopeMeters.paint(g,o.choice.value,clock.A.time-scopeOrigin,scopeData,T);
      assign(o.read,fmt(v.time+scopeOrigin+D.A.start,2)+' s');
      assign(scopeNote,'r '+fmt(v.correlation,3)+' · Δφ '+fmt(v.phase,1)+'° · '+bands[+scopeBand.value][1]+' · A '+D.A.name+' / B '+D.B.name)
    }
  }
  const scene=area('scene','場景','Scenes'),sceneTop=row(scene);
  const sceneName=el('input',field(sceneTop,'場景名稱','Scene name'));sceneName.type='text';sceneName.maxLength=48;
  function sceneData(){
    const deck=k=>({sensor:D[k].name,time:clock[k].time,cues:D[k].cues.slice(),grid:D[k].grid.checked,roll:D[k].loopMode.value==='roll',hz:+D[k].hz.value,
      rate:clock[k].rate,snap:D[k].snap.checked,slip:D[k].slip.checked,loop:clock[k].loop});
    return JSON.parse(JSON.stringify({format:'NeuroAtlas-28',names:main.names,rows:currentRows,bus,bypass,
      decks:ids.map(deck),cross:fade,band:+scopeBand.value,scopes:scopeCards.slice(0,2).map(s=>s.choice.value),
      synced:clock.synced,offset:clock.offset,bSource:bSrc,}))
  }
  function restoreScene(v){
    const s=V.validateScene(v,main.names);
    if(!s.scopes.every(k=>ScopeMeters.modes.includes(k)))throw Error();
    if(s.decks.some((x,i)=>!Array.from(D[ids[i]].hz.options).some(o=>+o.value===x.hz)||!Array.from(D[ids[i]].speed.options).some(o=>+o.value===x.rate)))throw Error();
    if(!s.decks.every(q=>main.names.includes(q.sensor)))throw Error('Scene source unavailable');
    halt();clock.sync(false);
    const idx=main.names.indexOf(s.decks[0].sensor);
    if(idx>=0&&idx!==state().idx)selectA(idx);
    bSrc=s.bSource;loadB(true);
    currentRows=s.rows;bus=s.bus;bypass=s.bypass;eqRows=mixCache=null;
    ids.forEach((k,i)=>{
      const t=s.decks[i],d=D[k];
      const j=d.clip.names.indexOf(t.sensor);if(j>=0&&j!==d.index)loadTrack(k,d.clip,j,true);
      clock.loop(k,0);clock.speed(k,t.rate);
      if(t.loop)clock.loop(k,t.loop.length,t.loop.start);clock.seek(k,t.time);
      d.cues.splice(0,8,...t.cues.map(v=>v<=d.duration?v:null));d.hz.value=t.hz;d.slip.checked=t.slip;d.grid.checked=t.grid;d.loopMode.value=t.roll?'roll':'loop';d.snap.checked=t.snap;
      d.peaks=NeuroDecks.grid(d.x,d.fs,t.hz);showCues(k);resetBuffer(d);
      scopeCards[i].choice.value=s.scopes[i]
    });
    if(s.synced)clock.sync(Math.max(0,-s.offset),Math.max(0,s.offset));
    scopeBand.value=s.band;setFade(s.cross);invalidate();paint();
    flag('場景已套用至目前兩軌','Scene applied to the current decks.')
  }
  button(sceneTop,'儲存場景','Save scene',()=>{
    if(scenes.length>=12)return flag('最多保留十二個場景，可先匯出 JSON','Up to 12 scenes. Export JSON first.');
    scenes.push({name:sceneName.value.trim()||'Scene '+(scenes.length+1),data:sceneData()});sceneName.value='';sceneList()
  });
  button(sceneTop,'匯出場景','Export scene',()=>json(sceneData(),'scene'));
  pick(sceneTop,'載入場景','Import scene','.json',2,async f=>restoreScene(JSON.parse(await f.text())));
  const presets=row(scene,'djpresets');
  function preset(m,n,p,r){
    halt();scopeCards[0].choice.value=m;scopeCards[1].choice.value=n;
    for(const k of ids){clock.loop(k,0);clock.speed(k,r);D[k].grid.checked=p;resetBuffer(D[k])}
    clock.sync(0,0);setFade(.5);go('decks')
  }
  button(presets,'節律對齊','Rhythm',()=>preset('phase','gonio',true,.5));
  button(presets,'頻帶變化','Band motion',()=>preset('waterfall','fft',false,1));
  button(presets,'環形演出','Radial live',()=>preset('radial','levels',false,1));
  const bank=elx(scene,'djbank');
  function sceneList(){
    bank.replaceChildren();
    scenes.forEach((o,i)=>{
      const b=row(bank,'djbankline');assign(el('b',b),o.name);
      button(b,'套用','Recall',()=>{try{restoreScene(o.data)}catch{flag('場景與目前通道不相符','Scene does not match the current channels.')}});
      button(b,'下載','Save JSON',()=>json(o.data,'scene-'+(i+1)));
      button(b,'移除','Remove',()=>{scenes.splice(i,1);sceneList()})
    })
  }
  note(scene,'本次工作階段可保留十二個場景。換檔前請另存 JSON。時間點相對於選窗，場景不含 EEG 取樣。','Keep up to 12 scenes per session. Save JSON before changing recordings. Times are relative to the selection. Scenes omit EEG samples.');
  function paint(){
    if(mode==='home'||!main||!D.A.x||!D.B.x||!D.A.clip||!D.B.clip)return;
    for(const d of Object.values(D))waveform(d);
    assign(pos,stamp(clock.A.time+D.A.start));scrub.value=lim(clock.A.time/D.A.duration);
    if(page==='decks')monitor();
    if(page==='mix')paintMix();
    if(page==='roll')paintRoll();
    paintScopes();sound()
  }
  function translate(){
    for(const n of root.querySelectorAll('[data-dual]'))assign(n,T(...n.langPair));
    for(const n of root.querySelectorAll('[data-help28]'))hint(n,...n.tipPair);
    assign(lang,T('EN','繁中'));
    if(shownStatus)flag(...shownStatus);
    if(!main||mode==='home')return;
    if(page==='mix')mixer();
    for(const k of ids){showCues(k);refreshEvents(D[k],true)}
    paint()
  }
  document.addEventListener('keydown',e=>{
    if(mode==='home'||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('select,input,textarea')||document.querySelector('dialog[open]'))return;
    if(e.key.startsWith('Arrow')&&e.target.classList.contains('djdraw'))return;
    if(e.key==='Escape')switchMode(mode==='perform'?'studio':'home');
    else if(e.code==='Space'&&!e.target.matches('button'))play(active);
    else if(!e.repeat&&/^[1-8]$/.test(e.key))cue(active,+e.key-1,e.shiftKey);
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')jog(active,e.key==='ArrowLeft'?-1:1);
    else return;
    e.preventDefault();e.stopImmediatePropagation()
  },true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){halt();paint()}});
  window.addEventListener('resize',()=>{if(mode!=='home'){paint()}});
  window.addEventListener('blur',release);
  document.addEventListener('click',e=>{
    if(mode!=='home'&&e.target.closest('[data-tab],#allToggle,#open,#filter,#export'))switchMode('home')
  },true);
  body.hidden=transport.hidden=brand.hidden=true;press(buttons.home,true);
  function readDecks(){
    if(mode==='home'||!D.A?.x||!D.B?.x)return null;
    return ids.map(key=>{
      const {x,fs,start,name,events}=D[key];
      return {key,x,fs,start,name,events:events||[]}
    })
  }
  return {update,translate,switchMode,halt,readDecks,mode:()=>mode}
}
