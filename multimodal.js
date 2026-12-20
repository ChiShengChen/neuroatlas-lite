/* V56 | Common time in EEG seconds. Track samples stay on their own clocks. */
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
    pause();job++;busy=false;release(cues);tracks=[];cues=[];demo=false;cuePage=0;offset=0;filter='all';drag=null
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
    pause();job++;busy=false;open=false;panel.hidden=true;trigger.setAttribute('aria-expanded','false')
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
    engine++;active=false;cancelAnimationFrame(raf);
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
    active=true;play.textContent=T('Ⅱ 暫停','Ⅱ Pause');frame()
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
    inA.value=fmt(a,6);inB.value=fmt(b,6);pos=a;follow();cursor();analyze()
  }
  function captionText(c){return c.zh?T(c.zh,c.text):c.text}
  function cursor(){
    if(!open||!head)return;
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
      return toneName(s)+' '+(v==null?'—':fmt(v,s.pcm?4:2)+(s.pcm?' FS':' µV'))
    }).join('    ·    ');
    const now=cues.filter(z=>{const t=pos-(z.link?offset:0);return z.start<=t&&t<z.start+z.duration});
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
      const y=22+72*i,color=colors[i],{low,high,peak}=M.envelope(s,left,right,w),unit=s.pcm?'FS':'µV';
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
    for(const v of shown()){
      if(v.start>=right||v.start+v.duration<=left)continue;
      const x=Math.max(0,X(v.start)),end=Math.min(w,X(v.start+v.duration)),y=h-(v.kind==='image'?38:58);
      c.fillStyle=v.kind==='image'?'#674d91':v.kind==='event'?'#316e6a':'#2d5383';c.fillRect(x,y,Math.max(2,end-x-1),18);
      if(end-x>22)text(c,captionText(v).slice(0,56),x+4,y+9,'#f3f6ff','left',11,end-x-8)
    }
    if(!cues.length)text(c,T('尚無文字或影像標記','No text or image cues'),w/2,h-34,'#839bb6','center');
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
      const header=['start_s','end_s','channel','band','EEG_power_uV2',...tracks.flatMap(s=>[s.name+'_RMS_'+(s.pcm?'FS':'uV'),s.name+'_offset_s',s.name+'_drift_ppm']),'flat_tracks','cues'];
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
        if(col.length)el(v,'span','RMS '+fmt(col.reduce((a,b)=>a+b)/col.length,4)+(s.pcm?' FS':' µV'))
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
      if(files.length>100||size>({signal:128,sound:64,text:2,image:48})[type]*1048576)throw Error('size');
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
        if(/\.(csv|tsv)$/i.test(f.name)&&!/^onset[,\t]duration[,\t]/i.test(data.trim()))throw Error('header');
        stage.push(...M.subtitles(data,t-(demo?0:offset),step).map(c=>({...c,link:true})))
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
      prepare();cues.push(...stage);cuePage=0;render()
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
      btn(h,T('匯出標記 CSV','Export cues CSV'),()=>host.saveCSV([['onset','duration','text'],...shown().map(c=>[c.start,c.duration,captionText(c)])],'Cues'),'cue-csv');
      const rows=box(p,'mmRows');
      for(const c of [...cues].sort((a,b)=>a.start+(a.link?offset:0)-b.start-(b.link?offset:0)).slice(cuePage*10,cuePage*10+10)){
        const tr=bar(rows),start=c.start+(c.link?offset:0);
        const button=btn(tr,'▶ '+captionText(c).slice(0,45),()=>seek(start));button.disabled=start>=file.duration||start+c.duration<=0;
        num(tr,T('起點 s','Onset s'),start,v=>{c.start=v-(c.link?offset:0);render()},'cue-start',-1e8,1e8);
        num(tr,T('長度 s','Length s'),c.duration,v=>{c.duration=v;render()},'cue-length',.001,1e8);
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
    if(!tracks.length)note(p,T('可加入同檔通道，或從上方匯入其他訊號。','Add a channel from this recording or import signals above.'))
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
    input(imports,T('＋ 圖片','+ Images'),'image','image/png,image/jpeg,image/webp',true);
    if(demo){
      btn(imports,T('清除示範','Clear demo'),()=>{clear();render()},'clear');
      note(panel,T('合成示範含肌電、樂句與動作提示。加入自己的軌道會清除示範軌，保留目前 EEG。','Synthetic EMG, music and movement cues. Adding a track replaces the examples and keeps the current EEG.'))
    }else if(file.sample&&file.duration===120&&!tracks.length&&!cues.length){
      btn(imports,T('試用示範','Try demo'),()=>{reset(host.state(),true);render()},'example')
    }
    msg=el(panel,'div','','mmMsg');msg.setAttribute('role','status');
    const stage=box(panel,'mmStage'),stack=box(stage,'mmStack');
    wave=el(stack,'canvas');head=el(stack,'canvas');head.tabIndex=0;
    head.setAttribute('aria-label',T('時間軸。左右移動一個取樣點，空白鍵播放','Timeline. Arrow keys step one sample. Space toggles playback.'));
    bindWave();
    const monitor=box(stage,'mmMonitor');pic=box(monitor,'mmImage');caption=box(monitor,'mmCaption');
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
    control=el(panel,'details');control.open=!!alignOpen;
    el(control,'summary',T('軌道與同步','Tracks & sync')+' · '+tracks.length);align(control);
    details=el(panel,'details');details.open=!!expanded;
    el(details,'summary',T('加入同檔通道、匯入設定與編輯提示','Add a channel, import settings & edit cues')+' · '+cues.length);
    tools(details);metrics=box(panel,'mmMetrics');paint();cursor();analyze()
  }
  if(typeof ResizeObserver!=='undefined'){
    let width;
    new ResizeObserver(([entry])=>{
      const w=entry.contentRect.width;
      if(open&&w&&width!==w){width=w;paint();cursor();analyze()}
    }).observe(panel)
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  window.addEventListener('pagehide',pause);
  document.addEventListener('click',e=>{if(open&&!panel.contains(e.target)&&!trigger.contains(e.target))pause()},true);
  window.addEventListener('hashchange',()=>{if(location.hash==='#multi')launch();else close()});
  if(location.hash==='#multi')setTimeout(launch,0);
  return {translate,update,pause,close}
}
