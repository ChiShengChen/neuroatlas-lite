'use strict';
(()=>{
const $=id=>document.getElementById(id), $$=s=>Array.from(document.querySelectorAll(s));
const {bands}=Signal,{clock,clamp,fmt}=Charts;
const glyphs={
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
function dialog(title){
  pause();$('dTitle').textContent=title;
  const b=$('dBody');b.replaceChildren();$('dialog').scrollTop=0;
  if(!$('dialog').open)$('dialog').showModal();
  return b;
}
function close(){ $('dialog').close(); }
$('close').onclick=close;
$('dialog').onclose=()=>{$('dBody').replaceChildren()};
$('dialog').onclick=e=>{if(e.target===$('dialog')&&!e.target.matches(':hover'))close()};
const paragraph=(s,tag='p')=>make(tag,s);
function fail(e){
  const b=dialog('無法開啟記錄');
  b.append(paragraph(e.message||'檔案讀取失敗。'),btn('重新選檔',openDialog,'btn primary'));
}
function updateTabs(){
  $$('.page').forEach(node=>node.hidden=node.id!==tab);
  $('under').hidden=!['raw','overview'].includes(tab);
  document.body.classList.toggle('detail',tab==='raw');
  $$('nav button').forEach(b=>{b.classList.toggle('sel',b.dataset.tab===tab);b.setAttribute('aria-pressed',b.dataset.tab===tab)});
  $('allChannels').setAttribute('aria-label',tab==='raw'?'返回總覽':'全部通道');
  $('allChannels').innerHTML=tab==='raw'?'返回總覽'+icon('restore'):'全部通道'+icon('expand');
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
  $('fname').textContent=rec.sample?rec.name:'本機記錄';
  $('recInfo').title=rec.sample?'檢視合成範例資訊':'查看記錄資訊與本機檔名';
  $('badge').textContent=rec.sample?'合成範例':rec.format;
  $('count').textContent=rec.names.length+' 通道';
  $('fs').textContent=+rec.fs.toFixed(3)+' Hz';
  $('duration').textContent=$('total').textContent=clock(rec.duration);
  const list=rec.names.map((n,i)=>[i,n]);
  choices($('channel'),list,idx);
  const maxLength=Math.min(rec.duration,Math.floor(19000000/rec.fs/rec.names.length-6));
  const spans=[5,10,15,20,30,60].filter(n=>n<maxLength);
  if(maxLength<=60)spans.push(maxLength);
  span=Math.min(maxLength,30);
  choices($('window'),spans.map(n=>[n,+n.toFixed(2)+' 秒']),span);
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
  const notes=[];
  if(file.excluded.length)notes.push('已略過 '+file.excluded.length+' 個輔助、非電壓或不同取樣率的通道。點檔名查看。');
  if(file.fs/2<45)notes.push('頻帶上限受取樣率限制，最高 '+fmt(file.fs/2)+' Hz。');
  if(!spec[idx].total)notes.push('所選通道沒有可用頻段功率。');
  if(opts.hp||opts.lp||opts.notch||opts.car)notes.push(filterLine());
  $('notice').hidden=!notes.length;$('notice').textContent=notes.join('  ');
  draw();
}
function queue(){
  cancelAnimationFrame(renderId);renderId=requestAnimationFrame(analyze);
}
function filterLine(){
  return [opts.car?'平均參考':'原始參考',opts.hp?'高通 '+opts.hp+' Hz':'',opts.lp?'低通 '+opts.lp+' Hz':'',opts.notch?'陷波 '+opts.notch+' Hz':''].filter(Boolean).join('  ·  ');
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
  playing=false;clearTimeout(timer);$('play').innerHTML=icon('play');$('play').setAttribute('aria-label','播放');
}
function togglePlay(){
  if(playing)return pause();
  if(!maxStart())return;
  playing=true;$('play').innerHTML=icon('pause');$('play').setAttribute('aria-label','暫停');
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
  $('seek').value=start;$('seek').setAttribute('aria-valuetext',clock(start)+' 至 '+clock(start+span));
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
  $('scale').title='Power Spectral Density · 功率譜密度，0 dB = 1 µV²/Hz。顏色範圍隨時間窗調整。';
  $('hint').title=mode==='psd'?'Welch Power Spectral Density · 功率譜密度':'Short-Time Fourier Transform · 短時傅立葉轉換';
  $('hint').innerHTML=mode==='water'?icon('drag')+'拖曳旋轉 · 滾輪縮放':mode==='heat'?'橫軸為時間 · 縱軸為頻率':'2 秒 Hann 窗 · 50% 重疊';
}
$$('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;setMode();mainChart()});
$('signed').onclick=()=>{signed=!signed;setMode();mainChart()};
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
  $('mapCaption').innerHTML='<strong style="color:'+bands[band][4]+'">'+bands[band][1]+'</strong> '+bandRange(band)+' <span>·</span> '+pts.length+' 個電極';
}
function wave(){
  const full=tab==='raw';
  indices=full?file.names.map((_,i)=>i):[idx,...file.names.map((_,i)=>i).filter(i=>i!==idx).slice(0,5)];
  const box=document.querySelector('.wavebox');
  box.style.flex=full?'none':'1';
  box.style.height=full?Math.max(235,indices.length*43+32)+'px':'';
  $('wavefoot').textContent=full?'單位 µV · 各列以自身均值置中，游標顯示取樣值。選取通道後可返回總覽。':'';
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
    b.title=name+' · '+bandRange(k)+' · '+s.abs[k].toPrecision(4)+' µV² · 點選查看頭皮分布';return b;
  }));
  $('stats').innerHTML='<span>主峰<b>'+(s.peak?fmt(s.peak)+' Hz':'—')+'</b></span><span>θ / β<b>'+(s.abs[3]? (s.abs[1]/s.abs[3]).toFixed(2):'—')+'</b></span>';
}
function topology(){
  const u=$('topUnit').value;
  for(let i=0;i<bands.length;i++){
    const a=$('map'+i);
    if(bands[i][2]>=file.fs/2)Charts.empty(a,'超出可用頻率');
    else Charts.scalp(a,points(i,u),unit(u),idx,true);
  }
  $('topnote').textContent='依標準電極名稱定位 '+points(0,u).length+' / '+spec.length+' 個通道。每圖獨立色階，範圍單位為 '+unit(u)+'。頭皮顏色來自近似座標插值。';
  const head=make('thead'),r=make('tr');
  ['通道','主峰 Hz',...bands.map(b=>b[1]+' '+unit(u)),'θ / β'].forEach((s,i)=>{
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
}
$('mapUnit').onchange=()=>{$('topUnit').value=$('mapUnit').value;map()};
$('topUnit').onchange=()=>{$('mapUnit').value=$('topUnit').value;topology()};
$('powerRef').onchange=power;
$('gain').onchange=wave;


function openDialog(){
  const d=dialog('開啟本機腦波檔案'),choose=btn('',()=>$('file').click(),'pick');
  choose.innerHTML=icon('folder')+'選擇檔案或拖曳到此處<span>EDF · EDF+ · BDF · CSV · TSV</span>';
  d.append(paragraph('僅供研究與教學，無法提供診斷。請使用有權處理的去識別化資料。檔案只在此裝置分析。'),choose,paragraph('支援連續型 EDF / BDF（最多 256 MiB），文字檔最多 48 MiB。CSV 第一列為通道名稱，可加 time 或 time_ms 欄。'),
    btn('載入合成範例',()=>{loadId++;load(Records.demo())}),
    btn('資料隱私與使用限制',showPrivacy));
}
$('open').onclick=openDialog;
async function read(f){
  if(!f)return;
  const token=++loadId;
  pause();const ext=f.name.split('.').pop().toLowerCase();
  try{
    if(!['csv','tsv','txt','edf','bdf'].includes(ext))throw Error('請選取 EDF、BDF、CSV 或 TSV。其他格式可先轉換為 EDF。');
    const isBinary=ext==='edf'||ext==='bdf';
    if(f.size>(isBinary?256:48)*1048576)throw Error('檔案超出大小限制。請先切成較短的連續片段。');
    const value=isBinary?await f.arrayBuffer():await f.text();
    if(token!==loadId)return;
    if(isBinary){
      const rec=Records.edf(value);rec.name=f.name;load(rec);
    }else{
      const table=Records.rows(value);
      const d=dialog('確認文字檔格式');
      const fs=make('input');fs.type='number';fs.min=16;fs.max=4096;fs.step='any';fs.value=table.fs||256;fs.disabled=!!table.fs;
      const u=make('select');choices(u,[['uV','µV · 微伏'],['mV','mV · 毫伏'],['V','V · 伏特'],['nV','nV · 奈伏']],'uV');
      const l=make('label','取樣率（Hz）');l.append(fs);
      const l2=make('label','所有通道單位');l2.append(u);
      const summary=paragraph(f.name+' · '+table.lines.length+' 列\n'+table.header.slice(0,8).join(' / '));
      const error=paragraph('');
      d.append(summary,paragraph(table.fs?'已由時間欄推算取樣率。請確認電壓單位。':'沒有時間欄。請依照錄製設定填入取樣率及電壓單位。'),l,l2,error,
        btn('開始分析',()=>{
          try{const rec=Records.csv(table,+fs.value,u.value);rec.name=f.name;load(rec)}
          catch(e){error.textContent=e.message}
        },'btn primary'));
    }
  }catch(e){if(token===loadId)fail(e)}
}
$('file').onchange=e=>{read(e.target.files[0]);e.target.value=''};
let enter=0;
document.addEventListener('dragenter',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();enter++;$('drop').hidden=false}});
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('dragleave',()=>{if(--enter<=0){enter=0;$('drop').hidden=true}});
document.addEventListener('drop',e=>{e.preventDefault();enter=0;$('drop').hidden=true;read(e.dataTransfer.files[0])});
$('filter').onclick=()=>{
  const d=dialog('訊號設定'),fields={};
  d.append(paragraph('設定會套用到波形與所有分析圖。預設保留檔案中的參考與濾波狀態。'));
  function field(id,title,items,chosen){
    const label=make('label',title),el=make('select');fields[id]=el;
    choices(el,items,chosen);label.append(el);d.append(label);
  }
  field('car','參考方式',file.names.length>1?[[0,'原始參考'],[1,'平均參考']]:[[0,'原始參考']],+opts.car);
  for(const [id,name,items] of [['hp','高通',[.1,.5,1,2,4]],['lp','低通',[15,30,40,45,50,70,100]],['notch','市電陷波',[50,60]]]){
    field(id,name,[[0,'關閉'],...items.filter(x=>x<file.fs/2).map(n=>[n,n+' Hz'])],opts[id]);
  }
  const msg=paragraph('');
  d.append(msg,btn('套用設定',()=>{
    const next=Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,+e.value]));
    if(next.lp&&next.lp<=next.hp){msg.textContent='低通頻率必須高於高通頻率。';return}
    opts=next;$('filter').classList.toggle('enabled',!!Object.values(opts).some(Boolean));close();analyze();
  },'btn primary'),btn('還原預設',()=>{Object.values(fields).forEach(f=>f.value=0)}));
};
$('recInfo').onclick=()=>{
  const d=dialog('記錄資訊');
  d.append(paragraph(file.name+' · '+(file.sample?'合成範例，不含真實個案資料':file.format)),paragraph(file.fs+' Hz · '+file.count+' 點 / 通道 · '+file.duration.toFixed(3)+' 秒'),
    paragraph('分析通道（'+file.names.length+'） '+file.names.join('、')),
    paragraph('略過的通道  '+(file.excluded.join('、')||'無')),paragraph(filterLine()));
  if(file.events.length){
    const select=make('select');choices(select,file.events.map((v,i)=>[i,clock(v.time)+'  '+v.label]),0);
    select.style.width='100%';d.append(paragraph('檔案標註（最多讀取 5,000 筆）'),select,btn('跳至標註',()=>{start=file.events[+select.value].time;close();analyze()}));
  }
  d.append(btn(file.sample?'重新載入合成範例':'關閉記錄並回到合成範例',()=>{loadId++;load(Records.demo())}));
};
$('help').onclick=()=>{
  const d=dialog('分析方法與限制');
  const content=[
    ['時間軸','時間為相對於記錄起點的秒數，亮色區域是分析窗。底圖為選取通道的原始振幅抽樣。空白鍵播放，左右鍵切換時間窗。'],
    ['頻譜','Welch 使用 2 秒週期 Hann 窗，50% 重疊，每段去均值。3D 與熱圖使用較密的 STFT 時間格點。色階依視窗分位數自動調整。瀑布圖預設為單邊。按 ±Hz 可展開雙側頻譜，同一實數訊號的正負頻率對稱，除直流及奈奎斯特頻率外兩側各分得一半功率。時間標籤是相對於視窗起點的窗中心。'],
    ['頻帶','δ 0.5–4、θ 4–8、α 8–13、β 13–30、γ 30–45 Hz。含下界、未含上界。相對值除以可用頻帶總功率。主峰取此範圍功率譜密度的最大值。'],
    ['空間分布','頭皮圖採近似 10–20 電極座標和反距離插值。每張圖獨立調整色階，請用下方表格核對數值。不可用來定位腦內訊號來源。'],
    ['使用範圍','研究與展示用途。Lite 保留眼動與肌電等偽跡，不提供臨床診斷。匯出前請檢查通道名稱和檔案內容。']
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
  c.fillText(file.names[idx]+'  ·  '+start.toFixed(2)+'–'+(start+span).toFixed(2)+' s  ·  '+file.fs+' Hz'+(file.sample?'  ·  合成範例':''),14,51,canvas.width-26);
  c.drawImage(src,0,65);
  c.fillText(filterLine(),14,canvas.height-28,canvas.width-25);
  if(id==='spectrum'){
    const note=mode!=='psd'?stft.range.join(' … ')+' dB re 1 µV²/Hz':'dB re 1 µV²/Hz';
    c.fillText(note,14,canvas.height-7,canvas.width-28);
  }
  canvas.toBlob(blob=>{if(blob)download(blob,'NeuroAtlas-Lite-'+id+'.png');else notify('圖片太大，請縮小視窗再試。')});
  close();
}
$('export').onclick=()=>{
  const d=dialog('匯出目前時間窗');
  const topTitle=b=>bands[b][1]+' '+bandRange(b)+' · '+unit($('mapUnit').value);
  const items={
    overview:[['spectrum',document.querySelector('[data-mode].sel').textContent+(signed&&mode==='water'?' · 雙側':'')],['scalp','頭皮分布 · '+topTitle(band)],['waves','通道波形 · µV']],
    raw:[['waves','多通道波形 · µV'],['trend','頻段功率趨勢 · %']],
    topo:bands.map((b,i)=>['map'+i,'頭皮分布 · '+topTitle(i)]).filter((_,i)=>bands[i][2]<file.fs/2),
  }[tab];
  d.append(paragraph(file.names[idx]+' · '+start.toFixed(2)+' 至 '+(start+span).toFixed(2)+' 秒。匯出內容可能包含通道名稱與波形。分享前請檢查是否含個人資訊。'));
  for(const [id,title] of items)d.append(btn(title+'  ·  PNG',()=>png(id,title)));
  d.append(btn('所有通道頻段功率  ·  CSV',()=>{
    const cols=bands.map(b=>b[1]);
    saveCSV([['channel','start_s','end_s','fs_Hz','filter','peak_Hz',...cols.map(c=>c+'_uV2'),...cols.map(c=>c+'_pct')],
      ...spec.map((s,i)=>[file.names[i],start,start+span,file.fs,filterLine(),s.peak||'',...s.abs.map((v,j)=>bands[j][2]>=file.fs/2?'':v),...s.rel.map((v,j)=>bands[j][2]>=file.fs/2||!s.total?'':v)])],'bands');
  }));
  d.append(btn('選取通道功率譜  ·  CSV',()=>{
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
  b.innerHTML=icon(big?'restore':'expand');b.title=big?'還原大小':'放大圖表';b.setAttribute('aria-label',b.title);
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
  el.setAttribute('aria-label',name+' 頻帶頭皮功率分布');panel.append(label,el);$('strip').append(panel);
  const key=make('span',symbol+'  '+name);key.style.color=col;document.querySelector('.legend').append(key);
});
function showEdition(){
  const d=dialog('NeuroAtlas Lite');
  d.append(paragraph('Lite 是公開的腦波檢視器。你可以用自己的資料檢查訊號，也可以用合成範例練習判讀圖表。'));
  const table=make('table',undefined,'editions'),head=make('thead'),header=make('tr'),body=make('tbody');
  for(const h of ['分析功能','Lite','完整版'])header.append(make('th',h));
  head.append(header);
  const features=[
    ['本機讀檔與訊號濾波',true],['波形與 3D 頻譜',true],['五頻段頭皮圖',true],
    ['圖片與頻譜統計匯出',true],['3D 腦模型與通道連結',false],
    ['跨頻耦合與進階頻譜',false],['獨立成分分類與整段清理',false]
  ];
  for(const [label,included] of features){
    const row=make('tr');
    row.append(make('td',label),make('td',included?'支援':'—',included?'yes':''),make('td','支援'));
    body.append(row);
  }
  table.append(head,body);
  d.append(table,paragraph('完整版為獨立的私人研究版本。Lite 的分析都在瀏覽器內執行，無需帳號。'),
    btn('開啟圖表導覽',showGuide,'btn primary'),btn('資料隱私與使用限制',showPrivacy));
}
function showPrivacy(){
  const d=dialog('資料隱私與使用限制');
  const lines=[
    ['檔案留在裝置上','Lite 在瀏覽器記憶體中讀取和計算訊號，不會把檔案送到伺服器，也不會將記錄存進網站資料庫。重新整理即可回到範例。'],
    ['開啟網站','載入網頁時，主機服務可能記錄一般連線資訊，例如 IP 位址。若希望全程離線，可先下載頁尾的離線版，在本機開啟。'],
    ['匯出與分享','匯出檔會留在下載位置。波形、通道名稱、標註與自訂檔名可能包含個人資訊。請在分享截圖或檔案前檢查內容。'],
    ['研究與教學用途','合成訊號用來示範圖表。頭皮圖為電極間的插值。請勿據此診斷疾病或決定治療方式。']
  ];
  if(location.protocol==='file:')lines[1]=['離線使用','這份單檔包含所有執行所需的程式與合成範例，可在離線狀態下使用。'];
  for(const [h,v] of lines)d.append(make('strong',h),paragraph(v));
  d.append(btn('返回檢視器',close,'btn primary'));
}
function showGuide(){
  const d=dialog('圖表導覽與名詞');
  if(file.sample){
    d.append(paragraph('點選合成範例中的一個片段，同時查看通道頻譜和頭皮分布。套用示範時會重設濾波設定。'));
    for(const [ch,begin,k,target,peak] of [['O1',20,2,'water',10],['Fz',7,1,'heat',6],['Fz',15,0,'psd',1.5]]){
      const [symbol,name,,,color]=bands[k];
      const b=btn('',()=>{
        loadId++; load(Records.demo());span=5;start=begin;mode=target;band=k;
        idx=file.names.indexOf(ch);$('channel').value=idx;$('window').value=span;
        $('mapUnit').value=$('topUnit').value='rel';
        setMode();updateBands();getProfile();analyze();
      },'btn tour');
      const mark=make('b',symbol);mark.style.color=color;
      b.append(mark,make('strong',name+' · '+ch),make('span',begin+'–'+(begin+5)+' s'),make('small','主峰 '+peak+' Hz'));
      d.append(b);
    }
  }else{
    d.append(paragraph('點選一條波形或頭皮圖上的電極，即可切換分析通道。回到合成範例後可選擇三段圖表導覽。'));
  }
  const words=[
    ['3D 瀑布圖與時頻熱圖','STFT · Short-Time Fourier Transform','用短時傅立葉轉換查看頻率分布如何隨時間變化。3D 圖可拖曳旋轉，熱圖用顏色顯示功率。'],
    ['功率譜','PSD · Power Spectral Density','功率譜密度以頻率為橫軸。切換時間窗，觀察主峰的位置及高度。'],
    ['頭皮圖','EEG · Electroencephalography','選擇頻段後，顏色顯示不同電極的頻帶功率。切換相對功率可比較各電極中該頻帶所占的百分比。']
  ];
  for(const [title,term,description] of words){
    const a=make('div',undefined,'word');a.append(make('strong',title),make('small',term),paragraph(description));d.append(a);
  }
  d.append(btn('分析方法與限制',()=>$('help').click()),btn('比較 Lite 和完整版',showEdition));
}
$('edition').onclick=$('versions').onclick=showEdition;
$('guide').onclick=showGuide;
$('privacy').onclick=showPrivacy;
for(const [selector,text] of [
  ['[data-mode=water]','3D Waterfall · STFT · Short-Time Fourier Transform · 短時傅立葉轉換'],
  ['[data-mode=heat]','STFT · Short-Time Fourier Transform · 短時傅立葉轉換'],
  ['[data-mode=psd]','PSD · Power Spectral Density · 功率譜密度'],
  ['#fs','Sampling Frequency · 取樣率，每秒的取樣點數'],
  ['#count','EEG · Electroencephalography · 腦電訊號通道數'],
  ['#mapUnit','Band Power · 頻帶功率，單位為 µV² 或百分比'],
  ['#stats','主峰為最大功率譜密度對應的頻率。θ / β 為 Theta 與 Beta 的功率比。']
])document.querySelector(selector).title=text;
$$('canvas').forEach(bindCanvas);
load(Records.demo());
if(location.hash==='#guide')showGuide();
else if(location.hash==='#versions')showEdition();
else if(location.hash==='#privacy')showPrivacy();
})();
