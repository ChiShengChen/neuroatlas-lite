/* Single-trial timeline: which phase of the trial each moment belongs to.
   Times are seconds from the cue. Phases come from the recording's own events,
   a named protocol, or numbers typed by the user. Nothing is guessed. */
'use strict';
function createTrial(){
 // BCI Competition IV-2a: beep and cross at 0 s, cue at 2 s for 1.25 s, imagery until 6 s, then a short break.
 // The break varies between trials. 1.5 s is drawn.
 const IV2A={start:-2,cue:1.25,end:4,rest:5.5};
 const median=v=>{const s=v.slice().sort((a,b)=>a-b),n=s.length>>1;return s.length%2?s[n]:(s[n-1]+s[n])/2};
 function protocol({start,cue,end,rest}){
  if(![start,cue,end,rest].every(Number.isFinite)||!(start<=0&&cue>0&&end>=cue&&rest>=end))throw Error('schedule');
  return {origin:start,beep:start,phases:[{key:'fixation',from:start,to:end},{key:'cue',from:0,to:cue},{key:'imagery',from:0,to:end},...(rest>end?[{key:'break',from:end,to:rest}]:[])]};
 }
 // Events that keep a steady distance from the cue in at least 80% of trials.
 function recorded(events,labels){
  const chosen=new Set(labels),cues=events.filter(e=>chosen.has(e.label)).sort((a,b)=>a.time-b.time),phases=[];
  if(!cues.length)return {origin:0,beep:null,phases};
  const spans=cues.map(e=>e.duration).filter(v=>v>0);
  if(spans.length>=.8*cues.length)phases.push({key:'event',from:0,to:median(spans)});
  const gaps=cues.slice(1).map((e,i)=>e.time-cues[i].time),reach=Math.min(10,gaps.length?median(gaps)/2:10),others=new Map();
  for(const e of events)if(!chosen.has(e.label)){if(!others.has(e.label))others.set(e.label,[]);others.get(e.label).push(e)}
  for(const [label,list] of others){
   if(list.length<.8*cues.length||others.size>200)continue;
   const near=cues.map(c=>list.reduce((b,e)=>!b||Math.abs(e.time-c.time)<Math.abs(b.time-c.time)?e:b,null)).map((e,i)=>({at:e.time-cues[i].time,span:e.duration})).filter(v=>Math.abs(v.at)<=reach);
   if(near.length<.8*cues.length)continue;
   const at=median(near.map(v=>v.at));if(near.filter(v=>Math.abs(v.at-at)<=.15).length<.8*cues.length)continue;
   const long=near.map(v=>v.span).filter(v=>v>0);
   phases.push({key:'other',label,from:at,to:at+(long.length>=.8*near.length?median(long):0)});
  }
  phases.sort((a,b)=>a.from-b.from);return {origin:0,beep:null,phases:phases.slice(0,6)};
 }
 const extent=(plan,from,to)=>[Math.min(from,...plan.phases.map(p=>p.from)),Math.max(to,...plan.phases.map(p=>p.to))];
 const scale=(w,range)=>{const a=14,b=w-14,k=(b-a)/Math.max(1e-6,range[1]-range[0]);return {x:t=>a+(t-range[0])*k,t:x=>range[0]+(x-a)/k}};
 const HEIGHT=n=>58+30*Math.max(1,n);
 const fills={fixation:['#3a4a5a','#e8f1fa'],cue:['#e8f1fa','#0b1621'],imagery:['#7f93a8','#0b1621'],break:['#24313f','#c5d2df'],event:['#7f93a8','#0b1621'],other:['#3a4a5a','#e8f1fa']};
 /* s: {plan,from,to,at,names,color,origin}. from..to is the embedded interval. */
 function draw(g,w,h,s){
  const range=extent(s.plan,s.from,s.to),{x}=scale(w,range),top=24,bottom=h-30;
  g.fillStyle='#0b1621';g.fillRect(0,0,w,h);
  g.fillStyle='#60ebd21f';g.fillRect(x(s.from),top-4,x(s.to)-x(s.from),bottom-top+4);
  g.font='13px system-ui';g.textBaseline='middle';
  s.plan.phases.forEach((p,i)=>{
   const y=top+30*i,a=x(p.from),b=Math.max(a+3,x(p.to)),name=p.label||s.names[p.key],[fill,ink]=fills[p.key],on=s.at!=null&&s.at>=p.from&&s.at<p.to;
   g.globalAlpha=s.at==null||on?1:.55;g.fillStyle=fill;g.fillRect(a,y,b-a,24);if(on){g.strokeStyle='#60ebd2';g.lineWidth=2;g.strokeRect(a,y,b-a,24)}
   g.globalAlpha=1;const wide=g.measureText(name).width;
   if(wide+12<b-a){g.fillStyle=ink;g.textAlign='center';g.fillText(name,(a+b)/2,y+12)}
   else{g.fillStyle='#e8f1fa';const right=b+6+wide<w;g.textAlign=right?'left':'right';g.fillText(name,right?b+6:a-6,y+12)}
  });
  if(s.plan.beep!=null){const a=x(s.plan.beep);g.fillStyle='#ffc17b';g.beginPath();g.moveTo(a-5,5);g.lineTo(a+5,5);g.lineTo(a,14);g.fill();g.textAlign='left';g.fillText(s.names.beep,a+9,10)}
  g.strokeStyle='#8aa0b6';g.lineWidth=1;g.beginPath();g.moveTo(x(range[0]),bottom);g.lineTo(x(range[1]),bottom);
  const length=range[1]-range[0],step=[.5,1,2,5,10].find(v=>length/v*34<w)||20,first=Math.ceil((range[0]-s.plan.origin)/step-1e-9);
  g.fillStyle='#b0c1d4';g.textAlign='center';
  for(let k=first;k*step+s.plan.origin<=range[1]+1e-9;k++){const a=x(k*step+s.plan.origin);g.moveTo(a,bottom);g.lineTo(a,bottom+5);g.fillText(String(+(k*step).toFixed(2)),a,bottom+16)}
  g.stroke();
  if(s.at!=null){const a=x(s.at);g.strokeStyle=g.fillStyle=s.color||'#60ebd2';g.lineWidth=2;g.beginPath();g.moveTo(a,top-6);g.lineTo(a,bottom+5);g.stroke();g.beginPath();g.arc(a,top-6,4,0,7);g.fill()}
  g.textAlign='left';
 }
 return {IV2A,protocol,recorded,extent,scale,HEIGHT,draw};
}
const Trial=createTrial();
if(typeof module!=='undefined')module.exports=Trial;
