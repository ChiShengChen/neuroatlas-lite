/* A sample-locked viewer, shared by both editions. No persistent state. */
function createDesk(host,extension,editExtension){
  const $=id=>document.getElementById(id), bands=Signal.bands,
    lim=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), T=(z,e)=>document.documentElement.lang==='en'?e:z,
    fmt=(v,d=2)=>Number.isFinite(v)?(+v.toFixed(d)).toString():'—',
    pal=['#57e5c9','#93b2ff','#fab975','#fa829e','#bca5ff','#ace079','#7adbf8','#fe9cd5'],
    txt='#b9ccdb',teal=pal[0],bg='#0c151f';
  let dj,sessions,multi;let st={},sec=0,scan,studio,from=0,to=1,group='',present=false,prevGroup='',tick=0,frame=0,rendered,chunk;
  const cards=[],labels=[],groups=[],overlays=[];
  function el(tag,parent,cls=''){
    const n=document.createElement(tag);if(cls)n.className=cls;if(parent)parent.append(n);return n;
  }
  function label(n,z,e){labels.push([n,z,e]);n.textContent=T(z,e);return n}
  function button(parent,z,e,run){
    const b=label(el('button',parent),z,e);b.type='button';b.onclick=run;return b
  }
  function select(parent,list,value,action){
    const n=el('select',parent);
    for(const [v,z,e] of list){label(el('option',n),z,e||z).value=v}n.value=value;
    n.onchange=()=>action(n.value);return n
  }
  function set(n,z,e){n.textContent=T(z,e)}
  function ctx(canvas,w=canvas.clientWidth,h=canvas.clientHeight,mult=Math.min(2,window.devicePixelRatio||1)){
    if(!w||!h)return;
    const a=Math.round(w*mult),b=Math.round(h*mult);
    if(canvas.width!==a||canvas.height!==b){canvas.width=a;canvas.height=b}
    const c=canvas.getContext('2d');c.setTransform(mult,0,0,mult,0,0);
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    return {c,w,h,canvas}
  }
  function text(c,v,x,y,color=txt,align='left',size=11,max=1000){
    c.fillStyle=color;c.font=size+'px system-ui, sans-serif';c.textAlign=align;c.textBaseline='middle';
    c.fillText(String(v),x,y,Math.max(1,max))
  }
  function line(c,x,y,u,v,color='#294050',width=1){
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  function dot(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,6.284);c.fill()}
  function ramp(f,signed=false){
    if(!Number.isFinite(f))return '#26313d';
    const [a,b,t]=signed?[ [29,42,60], f<0?[83,155,255]:[255,143,109],lim(Math.abs(f)) ]:
    f>.65?[[39,184,176],[255,220,123],lim((f-.65)/.35)]:[[28,35,68],[39,184,176],lim(f/.65)];
    return 'rgb('+a.map((x,i)=>Math.round(x+(b[i]-x)*t)).join(',')+')'
  }
  function empty({c,w,h},z,e){text(c,T(z,e),w/2,h/2,txt,'center',13,w-28)}
  function topo(c,names,values,x,y,r,max,signed=false,showNames=false){
    const p=names.map((n,i)=>[Records.xy(n),values[i],n]).filter(a=>a[0]&&Number.isFinite(a[1]));
    if(!p.length){text(c,T('無已知座標','No coordinates'),x,y,txt,'center',11,r*1.9);return}
    c.save();c.beginPath();c.arc(x,y,r,0,6.284);c.strokeStyle='#8da4ba';c.stroke();c.clip();
    const step=Math.max(2,r/27);
    if(p.length>=3)for(let i=-r;i<r;i+=step)for(let j=-r;j<r;j+=step){
      if(i*i+j*j>r*r+2*r*step)continue;let v=0,s=0;
      for(const [[u,b],a] of p){const k=1/(.001+(i/r-u)**2+(j/r-b)**2)**1.3;v+=a*k;s+=k}
      c.fillStyle=ramp(v/s/(max||1),signed);c.fillRect(x+i,y+j,step+.7,step+.7)
    }
    for(const [[u,v],a,n] of p){
      const X=x+r*u,Y=y+r*v;dot(c,X,Y,p.length<3?6:2.6,'#0a1723');dot(c,X,Y,p.length<3?5:1.5,ramp(a/(max||1),signed));
      if(showNames&&r>75&&p.length<40){c.fillStyle='#09121ecf';c.fillRect(X-10,Y-13,20,10);text(c,n,X,Y-8,'#f0f7ff','center',9,20)}
    }
    c.restore();line(c,x-7,y-r,x,y-r-6,txt);line(c,x,y-r-6,x+7,y-r,txt)
  }
  const root=el('section',null,'v18');root.id='desk';root.dataset.verbatim='';
  $('overview').before(root);
  const strip=el('div',root,'vstrip'),head=el('div',strip,'vbar'),badge=el('strong',head,'vbadge');
  badge.textContent='V81';label(el('b',head),'全段鳥瞰','Recording overview');
  const extent=el('span',head,'vmeta'),tools=el('div',head,'vtools');
  const sky=el('canvas',strip,'vsky'),foot=el('div',strip,'vbar'),
    play=button(foot,'▶','▶',toggle),readout=el('output',foot),seek=el('input',foot,'vseek');
  seek.type='range';seek.min='0';seek.max='10000';seek.oninput=()=>{stop();point(+seek.value/10000)};
  button(foot,'放大','Zoom in',()=>zoomAt(.45));
  button(foot,'全段','Fit',()=>{from=0;to=st.file.duration;overview()});
  const hint=label(el('span',foot,'vmeta'),'點選跳轉 · 拖曳選窗 · 滾輪縮放','Click to seek · drag to select · scroll to zoom');
  const sub=el('div',root,'vsub'),nav=el('div',sub,'vbar vnav'),extras=el('div',sub),grid=el('div',sub,'vgrid');
  function add(key,cat,z,e,paint,h=224){
    const box=el('article',grid,'vbox'),bar=el('div',box,'vbar'),title=label(el('b',bar),z,e),
      tools=el('div',bar,'vtools'),controls=el('div',box,'vbar vctrl'),canvas=el('canvas',box),note=el('div',box,'vnote');
    canvas.style.height=h+'px';box.dataset.panel=key;canvas.setAttribute('role','img');
    const card={key,cat,box,title,tools,controls,canvas,note,paint,bar,h};cards.push(card);return card
  }
  function draw(p){
    if(!p||sub.hidden||p.box.hidden||!p.canvas.clientWidth)return;
    if(p.canvas.getAttribute('aria-label')!==p.title.textContent)p.canvas.setAttribute('aria-label',p.title.textContent);
    const g=ctx(p.canvas);if(g)p.paint(g,p)
  }
  function show(cat){
    if(cat===group&&!present)cat='';
    group=cat;sub.hidden=!cat;
    for(const [k,b] of groups)b.setAttribute('aria-pressed',k===group);
    for(const p of cards)p.box.hidden=cat!=='*'&&p.cat!==cat&&!p.pinned;
    studio?.change(group);if(!cat)stop();
    render()
  }
  function category(k,z,e,parent=nav){
    const b=button(parent,z,e,()=>show(k));groups.push([k,b]);return b
  }
  function presentMode(){
    present=!present;root.classList.toggle('vpresent',present);
    document.body.classList.toggle('vlock',present);
    if(present){prevGroup=group;show(group||'scene');root.scrollTop=0}
    else{show(prevGroup===group?'':prevGroup);if(prevGroup&&!group)show(prevGroup)}
    translate();requestAnimationFrame(render)
  }
  category('scene','動態檢視','Motion',tools);
  if(extension)category('review','工作台','Workspace',tools);
  const stage=button(tools,'','',presentMode);
  const sw=button(tools,'EN','繁中',()=>document.querySelector('.language').click());
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&present&&!document.fullscreenElement)presentMode()});
  function zoomAt(f,mid=sec){
    const d=st.file.duration,w=lim((to-from)*f,Math.min(5,d),d);
    from=lim(mid-w/2,0,d-w);to=from+w;overview()
  }
  function at(e,canvas,l=0,r=0){
    const b=canvas.getBoundingClientRect();return lim((e.clientX-b.left-l)/Math.max(1,b.width-l-r))
  }
  function selectTime(t,d,i){
    stop();host.jump(t,d,i);point((t+(d||0)/2-st.start)/st.span,true)
  }
  let drag;
  const skyTime=e=>from+at(e,sky,28,7)*(to-from);
  sky.onpointerdown=e=>{stop();drag=[skyTime(e),skyTime(e)];sky.setPointerCapture(e.pointerId)};
  sky.onpointermove=e=>{if(drag){drag[1]=skyTime(e);overview()}};
  sky.onpointercancel=()=>{drag=null;overview()};
  sky.onpointerup=e=>{if(!drag)return;const a=drag[0],b=skyTime(e);drag=null;
    if(Math.abs(a-b)>=2&&Math.abs(a-b)/(to-from)*sky.clientWidth>5)selectTime(Math.min(a,b),Math.abs(a-b));
    else selectTime(b)};
  sky.addEventListener('wheel',e=>{e.preventDefault();zoomAt(e.deltaY<0?.65:1.55,skyTime(e))},{passive:false});
  function scanAll(f){
    clearTimeout(chunk);from=0;to=f.duration;
    const count=Math.min(200,Math.max(1,Math.floor(to/2)));
    const a=scan={f,count,rows:[],scores:[],max:1};
    studio?.newFile(f,a);
    function step(){
      const time=performance.now();
      while(a.rows.length<count){
        const k=a.rows.length,b=Math.floor((k+1)*f.count/count),l=Math.floor(k*f.count/count),
          n=Math.min(b-l,Math.round(f.fs*2)),first=l+Math.floor((b-l-n)/2);
        const raw=f.slice(first,first+n),sp=raw.map(x=>Signal.spectrum(x,f.fs)),v=bands.map((_,i)=>sp.reduce((s,u)=>s+u.rel[i],0)/sp.length);
        a.rows.push(v);studio?.inspect(raw,sp,first/f.fs,n/f.fs);
        if(performance.now()-time>13)break
      }
      overview();
      if(a.rows.length<count)chunk=setTimeout(step,12);else studio?.scanned()
    }
    chunk=setTimeout(step,20)
  }
  function overview(){
    const g=ctx(sky);if(!g||!scan)return;
    const {c,w,h}=g,{file:f,start,span}=st,W=w-35,H=(h-17)/5,
      map=t=>28+W*(t-from)/(to-from),dt=f.duration/scan.count;
    for(let j=0;j<5;j++)text(c,bands[j][0],12,H*(4.5-j),bands[j][4],'center');
    c.save();c.beginPath();c.rect(28,0,W,h);c.clip();
    scan.rows.forEach((row,i)=>{
      const x=map(dt*i),s=map(dt*(i+1))-x;if(x+s<28||x>w)return;
      row.forEach((v,j)=>{c.fillStyle=ramp(Math.sqrt(lim(v/100)));c.fillRect(x,H*(4-j),s+.5,H-1)})
    });
    const a=map(start),b=map(start+span);c.fillStyle='#070c155e';if(a>28)c.fillRect(28,0,a-28,h-17);
    if(b<w)c.fillRect(b,0,w-b,h-17);c.strokeStyle=teal;c.lineWidth=1.5;c.strokeRect(a,1,Math.max(1,b-a),h-19);
    if(drag){c.fillStyle='#bbfff678';c.fillRect(map(drag[0]),0,map(drag[1])-map(drag[0]),h-17)}
    line(c,map(sec),0,map(sec),h-17,'#fff',1.8);
    c.restore();
    for(let j=0;j<=4;j++)text(c,Charts.clock(from+j*(to-from)/4),28+W*j/4,h-7,txt,j===0?'left':j===4?'right':'center',10,W/5);
    extent.textContent=T('原始 · 平均相對功率','Raw · mean relative power')+' % · 2 s / '+fmt(dt,1)+' s'+(scan.rows.length<scan.count?' · '+Math.round(100*scan.rows.length/scan.count)+'%':'');
    seek.value=Math.round(10000*(sec-st.start)/st.span);readout.textContent=fmt(sec,3)+' s'
  }
  function marker(g,l=0,r=0,d=st.span,s=st.start){
    const x=l+(g.w-l-r)*(sec-s)/d;if(x>=l&&x<=g.w-r)line(g.c,x,0,x,g.h,'#f6f8ffb0')
  }
  function timeBind(canvas,l=0,r=0,d=()=>st.span,s=()=>st.start){
    canvas.style.cursor='crosshair';
    canvas.addEventListener('pointermove',e=>{
      if(tick||e.buttons&&e.pointerType==='touch')return;
      point((s()+at(e,canvas,typeof l==='function'?l():l,r)*d()-st.start)/st.span)
    });
    canvas.addEventListener('click',e=>{stop();point((s()+at(e,canvas,typeof l==='function'?l():l,r)*d()-st.start)/st.span)})
  }
  let cache;
  function butterfly(g,p){
    const {c,w,h}=g,{samples,idx,file:f}=st,n=samples[0].length,W=w-49;
    if(cache?.samples!==samples){
      const gfp=new Float32Array(n);let peak=1;
      for(let j=0;j<n;j++){
        let sum=0,sq=0;for(const row of samples){const v=row[j];peak=Math.max(peak,Math.abs(v));sum+=v;sq+=v*v}
        gfp[j]=Math.sqrt(Math.max(0,sq/samples.length-(sum/samples.length)**2))
      }
      cache={samples,peak,gfp}
    }
    const {peak,gfp}=cache;
    for(const dy of [.35,.70,.94])line(c,42,h*dy,w-7,h*dy);
    text(c,'µV',6,12);text(c,'±'+fmt(peak,0),3,h*.35,txt,'left',10,38);text(c,'GFP',4,.84*h,teal);
    function plot(row,col,y,s){
      c.strokeStyle=col;c.lineWidth=1.1;c.beginPath();
      for(let i=0;i<W;i++){
        const a=Math.floor(i*n/W),b=Math.max(a+1,Math.floor((i+1)*n/W));
        let lo=row[a],hi=lo;for(let j=a+1;j<b;j++){lo=Math.min(lo,row[j]);hi=Math.max(hi,row[j])}
        c.lineTo(42+i,y-s*lo);c.lineTo(42+i,y-s*hi)
      }c.stroke()
    }
    samples.forEach((x,i)=>{if(i!==idx)plot(x,pal[i%8]+'79',h*.35,h*.31/peak)});
    plot(samples[idx],'#f4fcff',h*.35,h*.31/peak);plot(gfp,teal,h*.94,h*.21/peak);marker(g,42,7);
    const j=lim(Math.round((sec-st.start)*f.fs),0,n-1);
    p.note.textContent=f.names[idx]+'  '+fmt(samples[idx][j])+' µV   ·   '+T('全域場強','Global Field Power')+'  '+fmt(gfp[j])+' µV   ·   '+fmt(st.start)+' – '+fmt(st.start+st.span)+' s'
  }
  const fly=add('butterfly','scene','蝴蝶圖與全域場強','Butterfly & GFP',butterfly);
  timeBind(fly.canvas,42,7);
  let moment;
  function latest(t=sec){
    const {file:f,samples,start}=st,n=samples[0].length,m=Math.min(n,Math.round(2*f.fs)),
      a=lim(Math.round((t-start)*f.fs)-Math.floor(m/2),0,n-m);
    if(moment?.samples!==samples||moment.a!==a)moment={a,samples,start:start+a/f.fs,end:start+(a+m)/f.fs,
      values:samples.map(x=>Signal.spectrum(x.subarray(a,a+m),f.fs).rel)};
    return moment
  }
  function maps(g,p,t=sec){
    const m=latest(t),{c,w,h}=g,k=w<430?3:5,b=w/k,r=Math.min(b*.425,h/(k===3?4:2)-23);
    bands.forEach(([s,name,lo,hi,col],i)=>{
      const x=(i%k+.5)*b,y=(Math.floor(i/k)+.5)*(k===3?h/2:h);
      topo(c,st.file.names,m.values.map(v=>hi<=st.file.fs/2?v[i]:null),x,y-6,Math.max(8,r),100);
      text(c,hi<=st.file.fs/2?s+' '+name:s+' —',x,y+r+10,col,'center',11,b-3)
    });
    p.note.textContent=fmt(m.start)+' – '+fmt(m.end)+' s   ·   '+T('相對功率 0–100% · 頭皮插值','Relative power 0–100% · scalp interpolation')
  }
  const mapCard=add('maps','scene','五頻段動態頭皮圖','Five-band playback',maps);
  function bindOld(id,left,right,active=()=>true){
    const n=$(id);if(!n)return;
    const v=el('span',n.parentElement,'vneedle');
    n.addEventListener('pointermove',e=>{if(active()&&!tick&&!e.buttons)point(at(e,n,left(n),right))});
    overlays.push(()=>{v.hidden=!active()||!n.clientWidth;if(v.hidden)return;
      const l=left(n);v.style.left=(n.offsetLeft+l+(n.clientWidth-l-right)*(sec-st.start)/st.span)+'px';
      v.style.top=n.offsetTop+'px';v.style.height=n.clientHeight+'px'})
  }
  bindOld('waves',n=>n.clientWidth<450?48:68,12);
  document.addEventListener('atlasframe',e=>{
    if(!tick&&st.file&&Number.isFinite(e.detail))point((e.detail-st.start)/st.span)
  });
  document.addEventListener('pointermove',e=>{
    const n=e.target;if(!n.atlasAxis||e.buttons||tick||!st.file)return;
    const [l,r,a,b]=n.atlasAxis;point((a+(b-a)*at(e,n,l,r)-st.start)/st.span)
  });
  function guides(){
    for(const n of document.querySelectorAll('canvas')){
      if(!n.atlasAxis||!n.clientWidth)continue;
      const [l,r,a,b]=n.atlasAxis;
      if(!n.timeGuide)n.timeGuide=el('span',n.parentElement,'vneedle');
      const v=n.timeGuide;
      v.hidden=sec<a||sec>b||a===b;
      if(!v.hidden){
        v.style.left=(n.offsetLeft+l+(n.clientWidth-l-r)*(sec-a)/(b-a))+'px';
        v.style.top=n.offsetTop+'px';v.style.height=n.clientHeight+'px'
      }
    }
  }
  function render(){
    if(!st.file)return;overview();overlays.forEach(f=>f());guides();
    if(!sub.hidden)cards.forEach(draw);
    studio?.cursor(sec)
  }
  function point(u,sync=false){
    if(!Number.isFinite(u)||!st.file)return;
    const fs=st.file.fs,k=lim(Math.round(u*fs*st.span),0,st.samples[0].length-1);
    sec=st.start+k/fs;
    if(sync){host.point(k);render();return}
    if(frame)return;
    frame=requestAnimationFrame(()=>{frame=0;host.point(Math.round((sec-st.start)*st.file.fs));render()})
  }
  function stop(){clearInterval(tick);tick=0;play.textContent='▶'}
  function toggle(){
    if(tick){stop();return}
    host.pause();play.textContent='Ⅱ';let t=performance.now(),begin=sec;
    tick=setInterval(()=>point(((begin-st.start+(performance.now()-t)/1000)%st.span)/st.span),125)
  }
  function translate(){
    for(const [n,z,e] of labels)set(n,z,e);
    sw.hidden=!present;set(stage,present?'退出展示':'展示模式',present?'Exit presentation':'Present');
    play.textContent=tick?'Ⅱ':'▶';
    fly.title.title=T('全域場強 · 各通道瞬時電位的標準差','GFP · Global Field Power, instantaneous standard deviation across channels');
    play.setAttribute('aria-label',T('播放或暫停','Play or pause'));seek.setAttribute('aria-label',T('同步時間','Linked time'));
    sky.setAttribute('aria-label',T('全段鳥瞰','Recording overview'));sky.title=hint.textContent;
    studio?.translate();render();dj?.translate();sessions?.translate();multi?.translate()
  }
  function update(){
    const next=host.state(),diff=st.file!==next.file,moved=diff||st.start!==next.start||st.span!==next.span;
    st=next;
    if(moved){stop();sec=st.start;if(st.start>=to||st.start+st.span<=from){from=0;to=st.file.duration}}
    if(diff)scanAll(st.file);
    if(st.tab==='all'&&rendered!=='all'&&studio)show('*');
    if(st.tab!=='all'&&rendered==='all'&&group==='*')show('*');
    rendered=st.tab;studio?.update(st);render();dj?.update(st);sessions?.update();multi?.update(st)
  }
  if(extension)studio=extension({root,sub,nav,grid,extras,tools,foot,add,cards,groups,category,show,el,label,button,select,
    ctx,draw,render,empty,latest,topo,text,line,dot,ramp,marker,timeBind,at,point,stop,selectTime,T,fmt,lim,pal,txt,teal,bg,bands,host,
    state:()=>st,now:()=>sec,getGroup:()=>group,toggle});
  else nav.hidden=true;
  dj=createDeckUI({root,el,ctx,text,line,dot,ramp,teal,pal,txt,bg,T,fmt,lim,at,host,point,now:()=>sec,stop,render,quiet:()=>studio?.quiet(),state:()=>st},editExtension);
  sessions=createSessions({root,host,T,show,stop,dj});
  multi=createMultimodal({root,host,T,stop,dj,sessions,ctx,text,line,lim,fmt,quiet:()=>studio?.quiet()});
  createTrackStudio({root,host,T,readDecks:dj.readDecks,
    halt(){stop();dj.halt();studio?.quiet();host.pause();sessions.close();multi.close()}});
  root.addEventListener('click',e=>{
    if(e.target.closest('[data-entry]'))sessions.close();
    if(e.target.closest('[data-entry],[data-action="lab"],.djgroup button'))multi.close();
    if(!e.target.closest('#multi'))multi.pause()
  },true);
  sub.hidden=true;translate();
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();studio?.quiet()}});
  document.addEventListener('atlaslanguagechange',translate);
  return {dj,update,translate,stop,point,show}
}
