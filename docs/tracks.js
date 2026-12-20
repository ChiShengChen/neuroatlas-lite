/* V81 · All timeline times are seconds. Sources stay in their original sample clock. */
'use strict';
function createTracks(S){
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),inside=(v,l,h)=>Number.isFinite(v)&&v>=l&&v<=h;
  const check=(v,code='project')=>{if(!v)throw Error(code)};
  const kinds=['EEG','ECG','EMG','PPG','EOG','AUX','Audio','Video'];
  const filters={raw:{},delta:{hp:.5,lp:4},theta:{hp:4,lp:8},alpha:{hp:8,lp:13},beta:{hp:13,lp:30},gamma:{hp:30,lp:45},clean:{hp:1,lp:40},line50:{notch:50},line60:{notch:60}};
  const allowed=(s,k)=>Object.hasOwn(filters,k)&&(k==='raw'||(s.kind!=='Video'&&s.kind!=='Audio'&&Math.max(...Object.values(filters[k]))<s.fs/2));
  const length=p=>Math.max(0,...p.rows.map(t=>t.offset+t.duration));
  const create=()=>({format:'neuroatlas.tracks.v81',rows:[],time:0,rate:1,loop:false,view:0,span:30,level:2,slow:6,fast:34,pair:[],markers:[]});
  function add(p,s,group=''){
    check(p.rows.length<128,'limit');
    const t={id:Math.max(0,...p.rows.map(r=>r.id))+1,source:s.key,kind:s.kind,duration:s.duration,fs:s.fs,
      name:s.name.slice(0,90),group,color:p.rows.length%8,offset:0,gain:1,filter:'raw',mute:false,solo:false,cue:null};
    p.rows.push(t);repair(p);return t
  }
  function repair(p){
    p.time=clamp(p.time,0,length(p));p.view=clamp(p.view,0,Math.max(0,length(p)-p.span));
    const ids=p.rows.filter(t=>t.kind!=='Video').map(t=>t.id);
    p.pair=Array.from(new Set([...p.pair.filter(id=>ids.includes(id)),...ids])).slice(0,2)
  }
  function move(p,id,to){
    const i=p.rows.findIndex(r=>r.id===id);check(i>=0&&Number.isInteger(to));
    const [t]=p.rows.splice(i,1);p.rows.splice(clamp(to,0,p.rows.length),0,t)
  }
  function duplicate(p,id){
    const i=p.rows.findIndex(t=>t.id===id),a=p.rows[i];check(a);
    const t=add(p,{...a,key:a.source});Object.assign(t,a,{id:t.id,name:a.name.slice(0,86)+' · 2',color:(a.color+1)%8,solo:false});
    move(p,t.id,i+1);return t
  }
  function remove(p,id){p.rows=p.rows.filter(t=>t.id!==id);repair(p)}
  function align(p,a,b){
    check(a&&b&&a!==b&&a.cue!==null&&b.cue!==null,'cue');
    const x=a.offset+a.cue-b.cue;
    check(x>-b.duration&&x<=86400,'offset');b.offset=x;repair(p)
  }
  const audible=(p,t)=>!t.mute&&(!p.rows.some(a=>a.solo)||t.solo);
  function advance(t,dt,end,loop){
    if(end<=0)return 0;
    const pos=Math.max(0,t+dt);
    return loop?pos%end:Math.min(end,pos)
  }
  // Only serialize the reviewed fields, never source bytes, object URLs or handles.
  function project(obj){
    const p=create(),ids=new Set();
    const string=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\u0000-\u001f]/.test(v);
    check(obj?.format===p.format&&Array.isArray(obj.rows)&&obj.rows.length<=128);
    for(const r of obj.rows){
      check(r&&Number.isSafeInteger(r.id)&&inside(r.id,1,1e8)&&!ids.has(r.id));ids.add(r.id);
      check(typeof r.source==='string'&&/^[0-9a-f]{64}$/.test(r.source)&&kinds.includes(r.kind));
      check(inside(r.duration,.001,86400)&&inside(r.fs,0,4096)&&(r.kind==='Video'?r.fs===0:r.fs>=16));
      check(string(r.name,90)&&r.name.trim()&&string(r.group,48)&&Number.isInteger(r.color)&&inside(r.color,0,7));
      check(inside(r.gain,0,['Audio','Video'].includes(r.kind)?1:3)&&inside(r.offset,-r.duration,86400)&&r.offset>-r.duration&&allowed(r,r.filter));
      check((r.cue===null||inside(r.cue,0,r.duration))&&typeof r.solo==='boolean'&&typeof r.mute==='boolean');
      const {id,source,kind,duration,fs,name,group,color,gain,offset,filter,mute,solo,cue}=r;
      p.rows.push({id,source,kind,duration,fs,name,group,color,gain,offset,filter,mute,solo,cue})
    }
    check([.25,.5,1,1.5,2].includes(obj.rate)&&typeof obj.loop==='boolean'&&inside(obj.time,0,length(p)));
    check(inside(obj.span,1,172800)&&inside(obj.view,0,length(p)));
    check(Array.isArray(obj.pair)&&obj.pair.length<=2&&obj.pair.every(i=>ids.has(i)));
    check(Number.isInteger(obj.level)&&inside(obj.level,0,4)&&Number.isInteger(obj.slow)&&inside(obj.slow,2,10));
    check([16,20,24,28,30,32,34,36,40,44].includes(obj.fast));
    Object.assign(p,{level:obj.level,slow:obj.slow,fast:obj.fast});
    check(Array.isArray(obj.markers)&&obj.markers.length<=512);
    p.markers=obj.markers.map(m=>{check(m&&string(m.label,72)&&inside(m.time,0,172800));return {label:m.label,time:m.time}});
    Object.assign(p,{time:obj.time,rate:obj.rate,loop:obj.loop,span:obj.span,view:obj.view,pair:obj.pair.slice()});
    repair(p);return p
  }
  function assign(t,s){
    check(s,'source');
    if(t.group===t.kind)t.group=s.kind;
    Object.assign(t,{source:s.key,kind:s.kind,fs:s.fs,duration:s.duration,name:s.name.slice(0,90),cue:null});
    if(t.offset<=-t.duration)t.offset=0;
    if(!allowed(t,t.filter))t.filter='raw';
    if(['Audio','Video'].includes(t.kind))t.gain=Math.min(1,t.gain)
  }
  function matches(t,s){
    return !!s&&t.source===s.key&&t.kind===s.kind&&t.fs===s.fs&&Math.abs(t.duration-s.duration)<1e-6
  }
  function trace(t,s){
    check(matches(t,s)&&s.x&&allowed(t,t.filter),'source');
    if(t.filter==='raw')return s.x;
    return S.filterRows([Float64Array.from(s.x)],t.fs,filters[t.filter])[0]
  }
  // Tapered sinc with an anti-alias cutoff when mapping different clocks to a common grid.
  function sample(x,fs,first,n,rate){
    const step=fs/rate,q=first*fs;
    const index=Math.round(q);
    if(step===1&&index>=0&&index+n<=x.length&&Math.abs(q-index)<1e-7)return x.slice(index,index+n);
    const cut=Math.min(1,rate/fs),r=Math.ceil(12/cut),pi=Math.PI;
    const dst=new Float64Array(n);
    for(let i=0;i<n;i++){
      const at=clamp(q+i*step,0,x.length-1);let sum=0,weight=0;
      for(let j=Math.max(0,Math.ceil(at-r));j<=Math.min(x.length-1,Math.floor(at+r));j++){
        const d=j-at,u=d*pi*cut,w=(Math.abs(u)<1e-9?1:Math.sin(u)/u)*(.5+.5*Math.cos(pi*d/r));
        sum+=x[j]*w;weight+=w
      }
      dst[i]=sum/weight
    }
    return dst
  }
  function overlap(a,b,x,y,start,end){
    check(a&&b&&a!==b&&x&&y&&a.fs>=16&&b.fs>=16,'source');
    const from=Math.max(start,a.offset,b.offset),to=Math.min(end,a.offset+a.duration,b.offset+b.duration);
    const fs=Math.min(a.fs,b.fs,256),n=Math.floor((to-from)*fs+1e-7);
    check(n>=Math.ceil(2*fs),'overlap');check(n<=fs*120,'zoom');
    const left=sample(x,a.fs,from-a.offset,n,fs),right=sample(y,b.fs,from-b.offset,n,fs);
    const avg=z=>z.reduce((s,v)=>s+v,0)/z.length,ma=avg(left),mb=avg(right);
    let ab=0,aa=0,bb=0;
    for(let i=0;i<n;i++){const u=left[i]-ma,v=right[i]-mb;aa+=u*u;bb+=v*v;ab+=u*v}
    return {from,to:from+n/fs,fs,left,right,r:aa*bb>0?clamp(ab/Math.sqrt(aa*bb),-1,1):null}
  }
  function mix(p,resolve,start,end,rate=256){
    check(end>start&&end-start<=120,'zoom');
    const n=Math.floor((end-start)*rate+1e-8),output=new Float64Array(n);
    let count=0;
    for(const t of p.rows){
      if(!audible(p,t)||t.kind==='Video'||t.kind==='Audio'||t.gain===0)continue;
      const i=Math.max(0,Math.ceil((t.offset-start)*rate-1e-8)),j=Math.min(n,Math.ceil((t.offset+t.duration-start)*rate-1e-8));
      if(j<=i)continue;
      const x=resolve(t);check(x,'source');
      const z=sample(x,t.fs,start+i/rate-t.offset,j-i,rate);count++;
      for(let k=i;k<j;k++)output[k]+=t.gain*z[k-i]
    }
    check(count,'source');
    return output
  }
  return {check,clamp,kinds,filters,allowed,create,add,remove,duplicate,repair,move,align,length,advance,audible,project,assign,matches,trace,sample,overlap,mix}
}
if(typeof module!=='undefined')module.exports=createTracks;
