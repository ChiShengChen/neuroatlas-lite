'use strict';
(()=>{
const tx=I18n.t;
const $=id=>document.getElementById(id), $$=s=>Array.from(document.querySelectorAll(s));
const {bands}=Signal,{clock,clamp,fmt}=Charts;
const glyphs={
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2C6.5 7 6.5 17 12 22 17.5 17 17.5 7 12 2Z',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  wave:'M2 12h4l3-9 5 18 3-12 2 3h3',
  head:'M9 3 12 1l3 2M12 3a9 9 0 1 1-.01 0M1 11v3m22-3v3M8 9h.1m7.9 0h.1M12 13h.1M8 16h.1m7.9 0h.1',
  save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  folder:'M3 18V5a1 1 0 0 1 1-1h6l2 3h8v3M3 20l3-9h16l-3 9z',
  file:'M6 2h8l5 5v14H5V2h1m7 1v5h5M7 14h2l1.5-3 2.5 6 1.5-3h2.5',
  sliders:'M3 6h4m4 0h10M3 18h10m4 0h4M9 4a2 2 0 1 0 .01 4A2 2 0 0 0 9 4Zm6 12a2 2 0 1 0 .01 4A2 2 0 0 0 15 16Z',
  layers:'m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  restore:'M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6',
  loop:'M3 10V8a3 3 0 0 1 3-3h13l-3-3m3 3-3 3m5 6v2a3 3 0 0 1-3 3H5l3 3m-3-3 3-3',
  play:'M7 4.5v15L20 12z',pause:'M6 5h3v14H6zM15 5h3v14h-3z',prev:'M5 5v14M19 5 8 12l11 7z',next:'M19 5v14M5 5l11 7-11 7z',
  bars:'M4 19v-5m5 5V5m6 14V9m5 10V3',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  info:'M12 2a10 10 0 1 0 .01 0M12 11v6m0-10v.4',
  close:'M5 5l14 14M19 5 5 19',
  drag:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3'
};
function icon(id){return '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[id]+'" '+(['play','pause','prev','next'].includes(id)?'fill="currentColor"':'')+'/></svg></i>'}
$$('[data-i]').forEach(node=>node.outerHTML=icon(node.dataset.i));
const make=(tag,content,cls)=>{const e=document.createElement(tag);if(content!==undefined)e.textContent=content;if(cls)e.className=cls;return e};
const btn=(s,cb,cls='btn')=>{const b=make('button',s,cls);b.onclick=cb;return b};
function choices(el,items,chosen){
  el.replaceChildren(...items.map(([value,name])=>new Option(name,value)));
  el.value=String(chosen);
}
let file,idx=0,band=2,start=0,span=30,tab='overview',mode='water',view;
let samples,spec,stft,profile,indices,order=0,reverse=false;
let signed=false,loop=false,playing=false,timer,toastTimer,drag=null,loadId=0,renderId;
let opts={hp:0,lp:0,notch:0,car:false};
const resetView=()=>{view={yaw:.235,pitch:.355,zoom:1}};resetView();
const maxStart=()=>Math.max(0,file.duration-span);
const unit=u=>u==='abs'?'µV²':'%';
const bandRange=k=>bands[k][2]+'–'+Math.min(bands[k][3],file.fs/2)+' Hz';
function notify(str){
  $('toast').textContent=str;$('toast').hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').hidden=true,3900);
}
let refreshDialog;
function dialog(title,refresh){
  refreshDialog=refresh;
  pause();$('dTitle').textContent=title;
  const b=$('dBody');b.replaceChildren();$('dialog').scrollTop=0;
  if(!$('dialog').open)$('dialog').showModal();
  return b;
}
function close(){ $('dialog').close(); }
$('close').onclick=close;
$('dialog').onclose=()=>{
  if(!$('dialog').open){$('dBody').replaceChildren();refreshDialog=null}
};
$('dialog').onclick=e=>{if(e.target===$('dialog')&&!e.target.matches(':hover'))close()};
const paragraph=(s,tag='p')=>make(tag,s);
function fail(e){
  const b=dialog(tx('openError'),()=>fail(e));
  b.append(paragraph(e.explain?.()||tx('readError')),btn(tx('retry'),openDialog,'btn primary'));
}
function updateTabs(){
  $$('.page').forEach(node=>node.hidden=node.id!==tab);
  $('under').hidden=!['raw','overview'].includes(tab);
  document.body.classList.toggle('detail',tab==='raw');
  $$('nav button').forEach(b=>{b.classList.toggle('sel',b.dataset.tab===tab);b.setAttribute('aria-pressed',b.dataset.tab===tab)});
  $('allChannels').setAttribute('aria-label',tab==='raw'?tx('backOverview'):tx('all'));
  $('allChannels').innerHTML=tab==='raw'?tx('backOverview')+icon('restore'):tx('all')+icon('expand');
  const narrow=window.matchMedia('(max-width:720px)').matches;
  const player=document.querySelector('.player');
  if(narrow&&tab==='overview')$('spectrumCard').after(player);
  else $('overview').after(player);
}
function switchTab(next){
  if(tab===next)return;
  pause();
  tab=next;updateTabs();analyze();
  window.scrollTo({top:0,behavior:'instant'});
}
$$('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
$('allChannels').onclick=()=>switchTab(tab==='raw'?'overview':'raw');
function updateBands(){
  const root=$('mapBands');
  root.replaceChildren(...bands.map(([symbol,name,lo,,col],i)=>{
      const b=btn(symbol,()=>{band=i;updateBands();draw()},'');
      b.title=name+' · '+bandRange(i);b.setAttribute('aria-label',name);
      b.disabled=lo>=file.fs/2;b.classList.toggle('sel',band===i);b.setAttribute('aria-pressed',band===i);
      b.style.setProperty('--band',col);return b;
  }));
}
function load(rec){
  pause();close();cancelAnimationFrame(renderId);
  document.querySelector('.expanded [data-expand]')?.click();
  file=rec;start=rec.sample?24:0;
  idx=Math.max(0,rec.names.findIndex(s=>Records.key(s)==='O1'));
  opts={hp:0,lp:0,notch:0,car:false};band=rec.fs/2>8?2:1;
  $('filter').classList.remove('enabled');
  describeRecord();

  $('fs').textContent=+rec.fs.toFixed(3)+' Hz';
  $('duration').textContent=$('total').textContent=clock(rec.duration);
  $('total').classList.toggle('long',rec.duration>=3600);
  const list=rec.names.map((n,i)=>[i,n]);
  choices($('channel'),list,idx);
  const maxLength=Math.min(rec.duration,Math.floor(19000000/rec.fs/rec.names.length-6));
  const spans=[5,10,15,20,30,60].filter(n=>n<maxLength);
  if(maxLength<=60)spans.push(maxLength);
  span=Math.min(maxLength,30);
  choices($('window'),spans.map(n=>[n,tx('seconds',+n.toFixed(2))]),span);
  $('gain').value='0';$('powerRef').value='one';
  resetView();signed=false;order=0;reverse=false;tab='overview';mode='water';setMode();
  updateTabs();updateBands();getProfile();analyze();
  window.scrollTo({top:0,behavior:'instant'});
}
function getProfile(){
  const bins=Math.min(1100,Math.floor(file.count/4));
  profile=new Float64Array(bins);
  const cache=file.data?.[idx];
  for(let i=0;i<bins;i++){
    const a=Math.floor(i*file.count/bins);
    const n=Math.min(100,Math.floor(file.count/bins));
    const x=cache?cache.subarray(a,a+n):file.slice(a,a+n,idx)[idx];
    let low=x[0],high=x[0];for(const v of x){if(v<low)low=v;if(v>high)high=v}
    profile[i]=high-low;
  }
  const p=profile.slice().sort()[Math.floor(.98*bins)]||1;
  for(let i=0;i<bins;i++)profile[i]/=p;
}
function analyze(){
  if(!file)return;
  $('tooltip').hidden=true;
  start=clamp(Math.round(start*file.fs)/file.fs,0,maxStart());
  samples=Signal.segment(file,start,span,opts);
  spec=samples.map(x=>Signal.spectrum(x,file.fs));
  stft=null;
  updateNotice();
  draw();
}
function updateNotice(){
  const notes=[];
  if(file.excluded.length)notes.push(tx('skipped',file.excluded.length));
  if(file.fs/2<45)notes.push(tx('nyquist',fmt(file.fs/2)));
  if(!spec[idx].total)notes.push(tx('noPower'));
  if(opts.hp||opts.lp||opts.notch||opts.car)notes.push(filterLine());
  $('notice').hidden=!notes.length;$('notice').textContent=notes.join('  ');

}
function queue(){
  cancelAnimationFrame(renderId);renderId=requestAnimationFrame(analyze);
}
function filterLine(){
  return [opts.car?tx('car'):tx('original'),opts.hp?tx('high')+' '+opts.hp+' Hz':'',opts.lp?tx('low')+' '+opts.lp+' Hz':'',opts.notch?tx('notch')+' '+opts.notch+' Hz':''].filter(Boolean).join('  ·  ');
}
function selectChannel(i){
  if(i===idx)return;
  idx=i;$('channel').value=i;getProfile();analyze();
}
$('channel').onchange=e=>selectChannel(+e.target.value);
$('window').onchange=e=>{span=+e.target.value;analyze()};
$('seek').oninput=e=>{pause();start=Math.min(maxStart(),+e.target.value);queue()};
$('prev').onclick=()=>{pause();start-=span;analyze()};
$('next').onclick=()=>{pause();start+=span;analyze()};
$('loop').onclick=()=>{loop=!loop;$('loop').setAttribute('aria-pressed',loop)};
function pause(){
  playing=false;clearTimeout(timer);$('play').innerHTML=icon('play');$('play').setAttribute('aria-label',tx('play'));
}
function togglePlay(){
  desk.stop();
  if(playing)return pause();
  if(!maxStart())return;
  playing=true;$('play').innerHTML=icon('pause');$('play').setAttribute('aria-label',tx('pause'));
  if(start>=maxStart())start=0;
  let last=performance.now();
  function tick(){
    if(!playing)return;
    const t=performance.now();start+=(t-last)/1000*Number($('speed').value); last=t;
    if(start>=maxStart()){
      if(loop)start=0;else pause();
    }
    analyze();
    if(playing)timer=setTimeout(tick,Math.max(35,160-performance.now()+t));
  }
  tick();
}
$('play').onclick=togglePlay;
function transport(){
  $('now').textContent=clock(start);$('seek').max=file.duration;
  $('seek').value=start;$('seek').setAttribute('aria-valuetext',tx('range',clock(start),clock(start+span)));
  $('seek').disabled=$('play').disabled=!maxStart();
  if(!maxStart()&&playing)pause();
  $('prev').disabled=start<=0;$('next').disabled=start>=maxStart();
  Charts.rail($('rail'),file,profile,start,span);
}
function getSTFT(){
  if(!stft){
    stft=Signal.spectrum(samples[idx],file.fs,{dense:true,seconds:Math.min(2,span*.5)});
    stft.range=Charts.bounds(stft.frames.flatMap(v=>Array.from(v,Signal.db)),.09,.999);
  }
  return stft;
}
function setMode(){
  $$('[data-mode]').forEach(b=>{b.classList.toggle('sel',b.dataset.mode===mode);b.setAttribute('aria-pressed',b.dataset.mode===mode)});
  $('spectrum').classList.toggle('drag',mode==='water');$('reset').hidden=$('signed').hidden=mode!=='water';
  $('signed').setAttribute('aria-pressed',signed);
}
function mainChart(){
  const a=$('spectrum'),s=getSTFT();
  if(mode==='water')Charts.waterfall(a,s,view,start,signed);
  if(mode==='heat')Charts.heat(a,s,start);
  if(mode==='psd')Charts.linePlot(a,spec[idx],start);
  $('scale').innerHTML=mode==='psd'?'Welch PSD · dB re 1 µV²/Hz':s.range[0]+'<span class="ramp" style="background:linear-gradient(90deg,'+Charts.stops.join(',')+')"></span>'+s.range[1]+' dB';
  $('scale').title=tx('scaleHint');
  $('hint').title=mode==='psd'?tx('welchHint'):tx('stftHint');
  $('hint').innerHTML=mode==='water'?icon('drag')+tx('rotate'):mode==='heat'?tx('axes'):tx('hann');
}
$$('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;setMode();mainChart();desk.update()});
$('signed').onclick=()=>{signed=!signed;setMode();mainChart();desk.update()};
$('reset').onclick=()=>{resetView();mainChart()};
function points(k,u){
  const known=new Set(),out=[];
  file.names.forEach((name,i)=>{
    const xy=Records.xy(name);
    if(xy&&!known.has(xy)){
      known.add(xy);out.push({xy,i,name,value:spec[i][u][k]});
    }
  });
  return out;
}
function map(){
  const u=$('mapUnit').value,pts=points(band,u);
  Charts.scalp($('scalp'),pts,unit(u),idx);
  $('mapCaption').innerHTML='<strong style="color:'+bands[band][4]+'">'+bands[band][1]+'</strong> '+bandRange(band)+' <span>·</span> '+(pts.length===1?tx('electrodeOne'):tx('electrodes',pts.length));
}
function wave(){
  const full=tab==='raw';
  indices=full?file.names.map((_,i)=>i):[idx,...file.names.map((_,i)=>i).filter(i=>i!==idx).slice(0,5)];
  const box=document.querySelector('.wavebox');
  box.style.flex=full?'none':'1';
  box.style.height=full?Math.max(235,indices.length*43+32)+'px':'';
  $('wavefoot').textContent=full?tx('waveNote'):'';
  Charts.waves($('waves'),samples,file.names,indices,file.fs,start,+$('gain').value,idx);
  if(full)Charts.linePlot($('trend'),getSTFT(),start,true);
}
function power(){
  let s=spec[idx];
  if($('powerRef').value==='avg'){
    const p=s.p.map((_,i)=>spec.reduce((z,q)=>z+q.p[i],0)/spec.length);
    s=Signal.integrate(p,s.df);
  }
  $('powerRows').replaceChildren(...bands.map(([sign,name,lo,,col],k)=>{
    const b=btn('',()=>{band=k;updateBands();map()},'powerline');
    b.style.setProperty('--band',col);b.disabled=lo>=file.fs/2;
    b.innerHTML='<i>'+sign+'</i><span>'+name+'</span><small>'+(b.disabled?'—':bandRange(k))+'</small><span class="meter"><span style="width:'+s.rel[k]+'%"></span></span><b>'+(b.disabled||!s.total?'—':fmt(s.rel[k])+'%')+'</b>';
    b.title=name+' · '+bandRange(k)+' · '+s.abs[k].toPrecision(4)+' µV² · '+tx('powerHint');return b;
  }));
  $('stats').innerHTML='<span>'+tx('peak')+'<b>'+(s.peak?fmt(s.peak)+' Hz':'—')+'</b></span><span>θ / β<b>'+(s.abs[3]? (s.abs[1]/s.abs[3]).toFixed(2):'—')+'</b></span>';
}
function topology(){
  const u=$('topUnit').value;
  for(let i=0;i<bands.length;i++){
    const a=$('map'+i);
    if(bands[i][2]>=file.fs/2)Charts.empty(a,tx('beyond'));
    else Charts.scalp(a,points(i,u),unit(u),idx,true);
  }
  $('topnote').textContent=tx('topologyNote',points(0,u).length,spec.length,unit(u));
  const head=make('thead'),r=make('tr');
  [tx('channel'),tx('peakHz'),...bands.map(b=>b[1]+' '+unit(u)),'θ / β'].forEach((s,i)=>{
    const th=make('th');if(order===i)th.setAttribute('aria-sort',reverse?'descending':'ascending');
    th.append(btn(s+(order===i?(reverse?' ▾':' ▴'):''),()=>{reverse=order===i?!reverse:true;order=i;topology()},''));
    r.append(th);
  });
  head.append(r);
  const body=make('tbody');
  spec.map((s,i)=>[i,s.peak||null,...s[u].map((v,j)=>bands[j][2]>=file.fs/2||(!s.total&&u==='rel')?null:v),s.abs[3]?s.abs[1]/s.abs[3]:null])
    .sort((a,b)=>((a[order]??-1)-(b[order]??-1))*(reverse?-1:1)).forEach(row=>{
      const tr=make('tr');tr.classList.toggle('sel',row[0]===idx);
      tr.onclick=()=>selectChannel(row[0]);tr.tabIndex=0;
      tr.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();tr.click()}};
      row.forEach((v,i)=>tr.append(make('td',i===0?file.names[v]:v===null?'—':v.toFixed(2))));body.append(tr);
    });
  $('values').replaceChildren(head,body);
}
function draw(){
  transport();
  if(tab==='overview'){mainChart();map();wave();power()}
  if(tab==='raw')wave();
  if(tab==='topo')topology();
  desk.update();
}
$('mapUnit').onchange=()=>{$('topUnit').value=$('mapUnit').value;map()};
$('topUnit').onchange=()=>{$('mapUnit').value=$('topUnit').value;topology()};
$('powerRef').onchange=power;
$('gain').onchange=wave;

function openDialog(){
  const d=dialog(tx('pickTitle'),openDialog),choose=btn('',()=>$('file').click(),'pick');
  choose.innerHTML=icon('folder')+tx('pick')+'<span>EDF · EDF+ · BDF · CSV · TSV</span>';
  d.append(paragraph(tx('pickNotice')),choose,paragraph(tx('pickLimits')),
    btn(tx('loadDemo'),()=>{loadId++;load(Records.demo())}),
    btn(tx('privacyTitle'),showPrivacy));
}
$('open').onclick=openDialog;
async function read(f){
  if(!f)return;
  const token=++loadId;
  pause();const ext=f.name.split('.').pop().toLowerCase();
  try{
    if(!['csv','tsv','txt','edf','bdf'].includes(ext))throw I18n.problem('unsupported');
    const isBinary=ext==='edf'||ext==='bdf';
    if(f.size>(isBinary?352:48)*1048576)throw I18n.problem('tooLarge');
    const value=isBinary?await f.arrayBuffer():await f.text();
    if(token!==loadId)return;
    if(isBinary){
      const rec=Records.edf(value);rec.name=f.name;load(rec);
    }else{
      const table=Records.rows(value);
      confirmTable(f.name,table);
    }
  }catch(e){if(token===loadId)fail(e)}
}
function confirmTable(name,table,problem){
  const d=dialog(tx('confirm'),()=>confirmTable(name,table,problem));
  const fs=make('input');fs.type='number';fs.min=16;fs.max=4096;fs.step='any';fs.value=table.fs||256;fs.disabled=!!table.fs;
  const u=make('select');choices(u,[['uV',tx('uv')],['mV',tx('mv')],['V',tx('v')],['nV',tx('nv')]],'uV');
  const l=make('label',tx('sampling'));l.append(fs);
  const l2=make('label',tx('units'));l2.append(u);
  const summary=paragraph(name+' · '+tx('rows',table.lines.length)+'\n'+table.header.slice(0,8).join(' / '));
  const error=paragraph(problem?.explain?.()||'');
  d.append(summary,paragraph(table.fs?tx('inferred'):tx('manual')),l,l2,error,
    btn(tx('analyze'),()=>{
      try{const rec=Records.csv(table,+fs.value,u.value);rec.name=name;load(rec)}
      catch(e){problem=e;error.textContent=e.explain?.()||tx('readError')}
    },'btn primary'));

}
$('file').onchange=e=>{read(e.target.files[0]);e.target.value=''};
let enter=0;
document.addEventListener('dragenter',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();enter++;$('drop').hidden=false}});
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('dragleave',()=>{if(--enter<=0){enter=0;$('drop').hidden=true}});
document.addEventListener('drop',e=>{e.preventDefault();enter=0;$('drop').hidden=true;read(e.dataTransfer.files[0])});
$('filter').onclick=()=>{
  const d=dialog(tx('settings'),$('filter').onclick),fields={};
  d.append(paragraph(tx('filterHint')));
  function field(id,title,items,chosen){
    const label=make('label',title),el=make('select');fields[id]=el;
    choices(el,items,chosen);label.append(el);d.append(label);
  }
  field('car',tx('reference'),file.names.length>1?[[0,tx('original')],[1,tx('car')]]:[[0,tx('original')]],+opts.car);
  for(const [id,name,items] of [['hp',tx('high'),[.1,.5,1,2,4]],['lp',tx('low'),[15,30,40,45,50,70,100]],['notch',tx('lineNoise'),[50,60]]]){
    field(id,name,[[0,tx('off')],...items.filter(x=>x<file.fs/2).map(n=>[n,n+' Hz'])],opts[id]);
  }
  const msg=paragraph('');
  d.append(msg,btn(tx('apply'),()=>{
    const next=Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,+e.value]));
    if(next.lp&&next.lp<=next.hp){msg.textContent=tx('filterError');return}
    opts=next;$('filter').classList.toggle('enabled',!!Object.values(opts).some(Boolean));close();analyze();
  },'btn primary'),btn(tx('defaults'),()=>{Object.values(fields).forEach(f=>f.value=0)}));
};
$('recInfo').onclick=()=>{
  const d=dialog(tx('details'),$('recInfo').onclick);
  d.append(paragraph(file.name+' · '+(file.sample?tx('demoData'):file.format)),paragraph(tx('samples',file.fs,file.count,file.duration.toFixed(3))),
    paragraph(tx('included',file.names.length,file.names.join(tx('listSeparator')))),
    paragraph(tx('excluded',file.excluded.join(tx('listSeparator'))||tx('none'))),paragraph(filterLine()));
  if(file.events.length){
    const select=make('select');choices(select,file.events.map((v,i)=>[i,clock(v.time)+'  '+v.label+Records.eventSpan(v)]),0);
    select.style.width='100%';d.append(paragraph(tx('annotations')),select,btn(tx('jump'),()=>{start=file.events[+select.value].time;close();analyze()}));
  }
  d.append(btn(file.sample?tx('restartDemo'):tx('closeFile'),()=>{loadId++;load(Records.demo())}));
};
$('help').onclick=()=>{
  const d=dialog(tx('methodsTitle'),$('help').onclick);
  const content=[
    [tx('timeline'),tx('timelineText')],
    [tx('spectra'),tx('spectraText')],
    [tx('bands'),tx('bandsText')],
    [tx('spatial'),tx('spatialText')],
    [tx('limits'),tx('limitsText')]
  ];
  for(const [title,s] of content)d.append(make('strong',title),paragraph(s));
};
function download(blob,name){
  const url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function csvCell(v){
  if(typeof v==='number')return String(+v.toPrecision(10));
  let s=String(v);if(/^\s*[=+\-@]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
function saveCSV(rows,name){
  download(new Blob(['\ufeff',rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'NeuroAtlas-Lite-'+name+'.csv');close();
}
function png(id,title){
  const src=$(id),canvas=make('canvas');canvas.width=src.width;canvas.height=src.height+116;
  const c=canvas.getContext('2d');c.fillStyle='#101720';c.fillRect(0,0,canvas.width,canvas.height);
  c.fillStyle='#d3e2f2';c.font='bold 18px sans-serif';
  c.fillText('NeuroAtlas Lite  ·  '+title,14,25,canvas.width-26);
  c.font='14px sans-serif';
  c.fillText(file.names[idx]+'  ·  '+start.toFixed(2)+'–'+(start+span).toFixed(2)+' s  ·  '+file.fs+' Hz'+(file.sample?'  ·  '+tx('demo'):''),14,51,canvas.width-26);
  c.drawImage(src,0,65);
  c.fillText(filterLine(),14,canvas.height-28,canvas.width-25);
  if(id==='spectrum'){
    const note=mode!=='psd'?stft.range.join(' … ')+' dB re 1 µV²/Hz':'dB re 1 µV²/Hz';
    c.fillText(note,14,canvas.height-7,canvas.width-28);
  }
  canvas.toBlob(blob=>{if(blob)download(blob,'NeuroAtlas-Lite-'+id+'.png');else notify(tx('imageError'))});
  close();
}
$('export').onclick=()=>{
  const d=dialog(tx('exportWindow'),$('export').onclick);
  const topTitle=b=>bands[b][1]+' '+bandRange(b)+' · '+unit($('mapUnit').value);
  const items={
    overview:[['spectrum',document.querySelector('[data-mode].sel').textContent+(signed&&mode==='water'?' · '+tx('twoSided'):'')],['scalp',tx('mapExport')+' · '+topTitle(band)],['waves',tx('waveExport')]],
    raw:[['waves',tx('wavesExport')],['trend',tx('trendExport')]],
    topo:bands.map((b,i)=>['map'+i,tx('mapExport')+' · '+topTitle(i)]).filter((_,i)=>bands[i][2]<file.fs/2),
  }[tab];
  d.append(paragraph(tx('exportInfo',file.names[idx],start.toFixed(2),(start+span).toFixed(2))));
  for(const [id,title] of items)d.append(btn(title+'  ·  PNG',()=>png(id,title)));
  if(file.events.length)d.append(btn(tx('annotationCsv'),()=>saveCSV(Records.annotations(file.events),'annotations')));
  d.append(btn(tx('bandsCsv'),()=>{
    const cols=bands.map(b=>b[1]);
    saveCSV([['channel','start_s','end_s','fs_Hz','filter','peak_Hz',...cols.map(c=>c+'_uV2'),...cols.map(c=>c+'_pct')],
      ...spec.map((s,i)=>[file.names[i],start,start+span,file.fs,filterLine(),s.peak||'',...s.abs.map((v,j)=>bands[j][2]>=file.fs/2?'':v),...s.rel.map((v,j)=>bands[j][2]>=file.fs/2||!s.total?'':v)])],'bands');
  }));
  d.append(btn(tx('psdCsv'),()=>{
    const s=spec[idx];saveCSV([['channel','start_s','end_s','Hz','PSD_uV2_per_Hz'],...Array.from(s.p,(v,i)=>[file.names[idx],start,start+span,i*s.df,v])],'spectrum');
  }));
};
function bindCanvas(el){
  const tip=$('tooltip');
  const hit=e=>{const b=el.getBoundingClientRect();return el.hit?.(e.clientX-b.left,e.clientY-b.top)};
  el.addEventListener('pointermove',e=>{
    if(drag)return;
    const data=hit(e);
    if(!data){tip.hidden=true;el.style.cursor='';return}
    el.style.cursor=data.index!==undefined?'pointer':'';
    tip.textContent=data.text||data;tip.hidden=false;
    tip.style.left=clamp(e.clientX+13,5,innerWidth-tip.offsetWidth-8)+'px';
    tip.style.top=(e.clientY+tip.offsetHeight+25>innerHeight?e.clientY-tip.offsetHeight-10:e.clientY+14)+'px';
  });
  el.onpointerleave=()=>tip.hidden=true;
  el.onclick=e=>{const data=hit(e);if(data?.index!==undefined){selectChannel(data.index);tip.hidden=true}};
}
const a=$('spectrum');
a.onpointerdown=e=>{
  if(mode!=='water')return;
  drag={x:e.clientX,y:e.clientY,...view};a.setPointerCapture(e.pointerId);$('tooltip').hidden=true;
};
a.addEventListener('pointermove',e=>{
  if(!drag)return;
  view.yaw=clamp(drag.yaw+(e.clientX-drag.x)/a.clientWidth,-.43,.43);
  view.pitch=clamp(drag.pitch-(e.clientY-drag.y)/a.clientHeight*.55,.18,.55);mainChart();
});
a.onlostpointercapture=a.onpointercancel=a.onpointerup=()=>drag=null;
a.onwheel=e=>{
  if(mode!=='water'||e.ctrlKey)return;
  e.preventDefault();view.zoom=clamp(view.zoom*Math.exp(-e.deltaY*.001),.4,1.65);mainChart();
};
a.onkeydown=e=>{
  if(mode!=='water'||!e.key.startsWith('Arrow'))return;
  e.preventDefault();e.stopPropagation();
  view.yaw=clamp(view.yaw+({ArrowLeft:-.04,ArrowRight:.04}[e.key]||0),-.43,.43);
  view.pitch=clamp(view.pitch+({ArrowUp:.04,ArrowDown:-.04}[e.key]||0),.18,.55);mainChart();
};
$$('[data-expand]').forEach(b=>b.onclick=()=>{
  const big=$(b.dataset.expand).classList.toggle('expanded');
  b.innerHTML=icon(big?'restore':'expand');b.title=big?tx('restore'):tx('enlarge');b.setAttribute('aria-label',b.title);
  $('tooltip').hidden=true;requestAnimationFrame(draw);
});
document.addEventListener('keydown',e=>{
  if($('dialog').open)return;
  if(e.key==='Escape'){document.querySelector('.expanded [data-expand]')?.click();return}
  if(e.target.matches('input,button,select')||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='Space'){e.preventDefault();togglePlay()}
  if(e.key==='ArrowRight')$('next').click();
  if(e.key==='ArrowLeft')$('prev').click();
});
let resizeId;
window.addEventListener('resize',()=>{
  cancelAnimationFrame(resizeId);resizeId=requestAnimationFrame(()=>{updateTabs();draw()});
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
bands.forEach(([symbol,name,,,col],i)=>{
  const panel=make('section'),label=make('div',symbol+'  '+name),el=make('canvas');el.id='map'+i;label.style.color=col;
  el.setAttribute('aria-label',tx('mapLabel',name));panel.append(label,el);$('strip').append(panel);
  const key=make('span',symbol+'  '+name);key.style.color=col;document.querySelector('.legend').append(key);
});
function showEdition(){
  const d=dialog('NeuroAtlas Lite',showEdition);
  d.append(paragraph(tx('aboutText')));
  const table=make('table',undefined,'editions'),head=make('thead'),header=make('tr'),body=make('tbody');
  for(const h of [tx('features'),'Lite',tx('full')])header.append(make('th',h));
  head.append(header);
  const features=[
    [tx('localFiltering'),true],[tx('basicCharts'),true],[tx('fiveMaps'),true],
    [tx('motion'),true],[tx('basicExport'),true],[tx('decks28'),true],[tx('monitor28'),true],[tx('advanced28'),false],[tx('studio'),false],[tx('brain'),false],
    [tx('coupling'),false],[tx('cleaning'),false]
  ];
  for(const [label,included] of features){
    const row=make('tr');
    row.append(make('td',label),make('td',included?tx('yes'):'—',included?'yes':''),make('td',tx('yes')));
    body.append(row);
  }
  table.append(head,body);
  d.append(table,paragraph(tx('privateText')),
    btn(tx('openGuide'),showGuide,'btn primary'),btn(tx('privacyTitle'),showPrivacy));
}
function showPrivacy(){
  const d=dialog(tx('privacyTitle'),showPrivacy);
  const lines=[
    [tx('localOnly'),tx('localText')],
    [tx('site'),tx('siteText')],
    [tx('sharing'),tx('sharingText')],
    [tx('research'),tx('researchText')]
  ];
  if(location.protocol==='file:'||!$('offline'))lines[1]=[tx('usingOffline'),tx('offlineText')];
  for(const [h,v] of lines)d.append(make('strong',h),paragraph(v));
  d.append(btn(tx('return'),close,'btn primary'));
}
function showGuide(){
  const d=dialog(tx('tourTitle'),showGuide);
  if(file.sample){
    d.append(paragraph(tx('tourIntro')));
    for(const [ch,begin,k,target,peak] of [['O1',20,2,'water',10],['Fz',7,1,'heat',6],['Fz',15,0,'psd',1.5]]){
      const [symbol,name,,,color]=bands[k];
      const b=btn('',()=>{
        loadId++; load(Records.demo());span=5;start=begin;mode=target;band=k;
        idx=file.names.indexOf(ch);$('channel').value=idx;$('window').value=span;
        $('mapUnit').value=$('topUnit').value='rel';
        setMode();updateBands();getProfile();analyze();
      },'btn tour');
      const mark=make('b',symbol);mark.style.color=color;
      b.append(mark,make('strong',name+' · '+ch),make('span',begin+'–'+(begin+5)+' s'),make('small',tx('peak')+' '+peak+' Hz'));
      d.append(b);
    }
  }else{
    d.append(paragraph(tx('tourLocal')));
  }
  const words=[
    [tx('tourPlots'),'STFT · Short-Time Fourier Transform',tx('tourPlotsText')],
    [tx('psd'),'PSD · Power Spectral Density',tx('tourPsdText')],
    [tx('tourScalp'),'EEG · Electroencephalography',tx('tourScalpText')]
  ];
  for(const [title,term,description] of words){
    const a=make('div',undefined,'word');a.append(make('strong',title),make('small',term),paragraph(description));d.append(a);
  }
  d.append(btn(tx('methodsTitle'),()=>$('help').click()),btn(tx('compare'),showEdition));
}
$('edition').onclick=$('versions').onclick=showEdition;
$('guide').onclick=showGuide;
$('privacy').onclick=showPrivacy;
function renderLabels(){
  I18n.render();
  for(const [selector,text] of [
  ['[data-mode=water]',tx('waterTitle')],
  ['[data-mode=heat]',tx('heatTitle')],
  ['[data-mode=psd]',tx('psdTitle')],
  ['#fs',tx('samplingTitle')],
  ['#count',tx('countTitle')],
  ['#mapUnit',tx('mapUnitTitle')],
  ['#stats',tx('statsTitle')]
  ])document.querySelector(selector).title=text;
  bands.forEach(([,name],i)=>$('map'+i).setAttribute('aria-label',tx('mapLabel',name)));
}
function describeRecord(){
  $('fname').textContent=file.sample?tx(file.miDemo?'miDemo':'demoName'):tx('local');
  $('recInfo').title=tx(file.sample?'demoInfo':'localInfo');
  $('badge').textContent=file.sample?tx('demo'):file.format;
  $('count').textContent=file.names.length===1?tx('channelOne'):tx('channelCount',file.names.length);
}
function changeLanguage(){
  const panel=$('dialog');
  const inDialog=panel.open&&refreshDialog;
  const controls=()=>Array.from($('dBody').querySelectorAll('input,select'));
  const draft=inDialog?controls().map(el=>el.value):[];
  const scroll=panel.scrollTop;
  I18n.setLanguage(I18n.lang==='en'?'zh-Hant':'en');
  $('tooltip').hidden=true;$('toast').hidden=true;
  renderLabels();
  describeRecord();desk.translate();
  for(const option of $('window').options)option.textContent=tx('seconds',+Number(option.value).toFixed(2));
  $('play').setAttribute('aria-label',tx(playing?'pause':'play'));
  const expanded=document.querySelector('.expanded [data-expand]');
  if(expanded){expanded.title=tx('restore');expanded.setAttribute('aria-label',expanded.title)}
  updateTabs();
  updateNotice();
  draw();
  if(inDialog){
    refreshDialog();
    controls().forEach((el,i)=>{if(i<draft.length)el.value=draft[i]});
    panel.scrollTop=scroll;
  }
}
$$('.language').forEach(b=>b.onclick=changeLanguage);
renderLabels();
$$('canvas').forEach(bindCanvas);
const desk=createDesk({
  channel:selectChannel,redraw:draw,
  state:()=>({file,idx,band,start,span,tab,mode,opts,samples,spec}),pause,download,saveCSV,load,notify,
  point(k){},
  jump(t,d,i){
    pause();
    if(i!=null&&file.names[i]!=null&&i!==idx){idx=i;$('channel').value=i;getProfile()}
    if(d){
      span=clamp(d,2,Math.min(60,file.duration,Math.floor(19000000/file.fs/file.names.length-6)));
      const list=$('window');list.querySelector('[data-custom]')?.remove();
      if(!Array.from(list.options).some(o=>+o.value===span)){
        const option=make('option',+span.toFixed(3)+' s');option.value=span;option.dataset.custom='';list.append(option)
      }
      list.value=span
    }
    start=clamp(d?t:t-span/2,0,maxStart());analyze()
  }
});
const cebra=createCebraUI({state:()=>({file,start,span,opts}),saveCSV,pause,load,button:btn});
const compare=createCompareUI({state:()=>({file,start,span,opts}),saveCSV,pause,load,button:btn,cebra});
const align=createAlignUI({saveCSV,pause,button:btn,cebra,kit:compare.kit});
load(['#cebra','#compare'].includes(location.hash)?Records.miDemo():Records.demo());
if(location.hash==='#cebra')cebra.open();
else if(location.hash==='#compare')compare.open();
else if(location.hash==='#align')align.open(true);
else if(location.hash==='#guide')showGuide();
else if(location.hash==='#versions')showEdition();
else if(location.hash==='#privacy')showPrivacy();
if(location.hash==='#studio'||location.hash==='#performance')desk.dj.switchMode(location.hash==='#studio'?'studio':'perform');
})();
