/* V57. Pure clock, event and FIR calculations shared by the desktop and Lite builds. */
'use strict';
function createEncoding(M){
  const finite=Number.isFinite,fail=k=>{throw Error(k)},bound=(x,a,b)=>Math.min(b,Math.max(a,x));
  function table(source){
    const lines=source.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(x=>x.trim()&&!x.startsWith('#'));
    if(lines.length<2)fail('format');
    const sep=lines[0].includes('\t')?'\t':',';
    function fields(line){
      const out=[];let q=false,col='';
      for(let i=0;i<line.length;i++){
        if(line[i]==='"'){
          if(q&&line[i+1]==='"'){col+='"';i++}else q=!q
        }else if(!q&&line[i]===sep){out.push(col.trim());col=''}
        else col+=line[i]
      }
      if(q)fail('format');out.push(col.trim());return out
    }
    const header=fields(lines.shift()).map(v=>v.toLowerCase());
    if(new Set(header).size!==header.length||header.includes(''))fail('format');
    return {header,lines,parse:line=>{const values=fields(line);if(values.length!==header.length)fail('format');return values}}
  }
  function number(x){
    if(x==null||!String(x).trim()||!finite(+x))fail('format');return +x
  }
  function bids(source){
    const {header,lines,parse}=table(source),index=k=>header.indexOf(k),a=index('onset'),b=index('duration'),
      types=['word','text','label','stim_file','trial_type'].map(index).filter(i=>i>=0);
    if(a<0||b<0||!types.length||lines.length>5000)fail('format');
    return lines.map(line=>{
      const v=parse(line),start=number(v[a]),duration=number(v[b]),text=types.map(i=>v[i]).find(x=>x&&x!=='n/a');
      if(!text||text.length>2000||duration<0||!finite(start+duration))fail('format');
      return {start,duration:duration||.05,text,kind:'text',link:true,point:duration===0}
    })
  }
  function feature(source,name){
    const {header,lines,parse}=table(source),t=header.findIndex(x=>/^(time|time_s|time_ms|seconds|t)$/.test(x)),
      col=header.indexOf('value'),factor=header[t]==='time_ms'?.001:1;
    if(t<0||col<0||lines.length<3||lines.length>2500000)fail('format');
    const values=new Float32Array(lines.length),first=number(parse(lines[0])[t])*factor,
      last=number(parse(lines.at(-1))[t])*factor,fs=(lines.length-1)/(last-first);
    if(!(fs>=1&&fs<=16384)||Math.abs(first)>86400)fail('format');
    let prev=-Infinity;
    lines.forEach((x,i)=>{
      const v=parse(x),time=number(v[t])*factor;
      if(time<=prev||Math.abs((time-first)*fs-i)>.05)fail('clock');
      prev=time;values[i]=number(v[col]);if(!finite(values[i])||Math.abs(values[i])>1e15)fail('format')
    });
    return {name,fs,count:values.length,duration:values.length/fs,offset:first,ppm:0,feature:true,slice:(i,j)=>values.subarray(i,j)}
  }
  function pairs(source){
    const {header,lines,parse}=table(source),a=header.indexOf('track_s'),b=header.indexOf('eeg_s'),id=header.indexOf('id');
    if(a<0||b<0||lines.length>2000)fail('anchors');
    return lines.map((line,i)=>{const v=parse(line);return {x:number(v[a]),y:number(v[b]),id:id<0?String(i+1):v[id]}})
  }
  function matching(left,right){
    function unique(items){
      const m=new Map();
      for(const {id,t} of items){
        const key=String(id||'').trim();if(!key||!finite(t))continue;
        m.set(key,m.has(key)?null:t)
      }
      return m
    }
    const a=unique(left),b=unique(right),out=[];
    for(const [id,y] of a)if(finite(y)&&finite(b.get(id)))out.push({id,x:b.get(id),y});
    return out
  }
  // Rising edges on recorded sync/TTL channels only. No physiological lag optimization.
  function edges(s,threshold,gap=.08){
    if(!finite(threshold)||!(gap>=0)||!s?.count||s.count>20000000)fail('anchors');
    const out=[];let prev;
    for(let i=0;i<s.count;i+=65536){
      const col=s.slice(i,Math.min(s.count,i+65536));
      for(let j=0;j<col.length;j++){
        const t=(i+j)/s.fs;
        if(prev<threshold&&col[j]>=threshold&&(!out.length||t-out.at(-1)>=gap))out.push(t);
        if(out.length>2000)fail('anchors');
        prev=col[j]
      }
    }
    return out
  }
  function edgePairs(master,other,l,r){
    const left=edges(master,l),right=edges(other,r);
    if(left.length!==right.length)fail('pulseCount');
    return left.map((y,i)=>({id:String(i+1),x:right[i],y}))
  }
  function median(v){v.sort((a,b)=>a-b);return .5*(v[v.length>>1]+v[(v.length-1)>>1])}
  function fitClock(points,tolerance=.025){
    const v=[...points].sort((a,b)=>a.x-b.x);
    if(v.length<2||v.length>2000||!(tolerance>0&&tolerance<=1)||new Set(v.map(p=>p.id)).size!==v.length||
      v.some((p,i)=>!p.id||!finite(p.x+p.y)||(i&&p.x<=v[i-1].x)))fail('anchors');
    const sample=v.length<=100?v:Array.from({length:100},(_,i)=>v[Math.round(i*(v.length-1)/99)]);
    const slopes=[];
    for(let i=0;i<sample.length;++i)for(let j=0;j<i;++j)slopes.push((sample[i].y-sample[j].y)/(sample[i].x-sample[j].x));
    let slope=median(slopes),offset=median(v.map(p=>p.y-slope*p.x));
    const err=p=>p.y-(offset+slope*p.x);
    let good;
    for(let pass=0;pass<4;pass++){
      good=v.filter(p=>Math.abs(err(p))<=tolerance+1e-10);
      if(good.length<Math.max(2,Math.ceil(v.length*.7))||good.at(-1).x-good[0].x<1)fail('agreement');
      const mx=good.reduce((s,p)=>s+p.x,0)/good.length,my=good.reduce((s,p)=>s+p.y,0)/good.length;
      slope=good.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0)/good.reduce((s,p)=>s+(p.x-mx)**2,0);
      offset=my-slope*mx
    }
    if(!finite(slope+offset)||Math.abs(slope-1)>.1||Math.abs(offset)>1e8||
       good.some(p=>Math.abs(err(p))>tolerance+1e-10))fail('agreement');
    return {offset,ppm:(slope-1)*1e6,n:good.length,total:v.length,
      span:good.at(-1).x-good[0].x,rmse:Math.sqrt(good.reduce((s,p)=>s+err(p)**2,0)/good.length),
      max:Math.max(...good.map(p=>Math.abs(err(p)))),points:v.map(p=>({...p,residual:err(p),keep:good.includes(p)}))}
  }
  function videoState(track,t){
    const raw=M.local(t,track),live=raw>=0&&raw<track.duration;
    return {live,position:bound(raw,0,track.duration),rate:1/(1+(track.ppm||0)/1e6)}
  }
  // A row is the mean EEG in a 31.25 ms bin. Lag zero uses that same stimulus bin.
  function series(e,s,cues,mode,a,b){
    const hz=32;
    if(e.fs<hz||b-a>600.00001||b-a<20)fail('length');
    if(s){a=Math.max(a,s.offset);b=Math.min(b,M.at(s.duration,s));if(s.fs<hz)fail('rate')}
    const n=Math.floor((b-a)*hz+1e-8);
    if(n<20*hz)fail('length');
    const stim=new Float64Array(n),target=new Float64Array(n);
    function mean(track,l,r){
      const slice=M.range(track,l,r);
      if(!slice)fail('coverage');
      const x=track.slice(...slice);
      let val=0;for(const sample of x)val+=sample;
      return val/x.length
    }
    for(let j=0;j<n;j++){
      const l=a+j/hz,r=a+(j+1)/hz;
      target[j]=mean(e,l,r);
      if(s)stim[j]=s.pcm?M.rms(s,l,r):mean(s,l,r)
    }
    if(!s){
      for(const c of cues){
        if(c.kind!=='text')continue;
        const j=Math.floor((c.start-a)*hz+1e-8);
        if(j<0||j>=n)continue;
        stim[j]+=mode==='length'?Array.from(c.text.replace(/\s/g,'')).length:1
      }
    }
    return {stim,target,hz,a}
  }
  function correlation(x,y){
    let sx=0,sy=0;
    for(let j=0;j<x.length;j++){sx+=x[j];sy+=y[j]}
    let xx=0,xy=0,yy=0;
    for(let j=0;j<x.length;j++){
      const u=x[j]-sx/x.length,v=y[j]-sy/x.length;xx+=u*u;xy+=u*v;yy+=v*v
    }
    return xx*yy>0?bound(xy/Math.sqrt(xx*yy),-1,1):null
  }
  function solve(H,g){
    // Cholesky factor of the positive definite penalized Gram matrix.
    const p=g.length,L=Array.from({length:p},()=>new Float64Array(p)),w=new Float64Array(p);
    for(let i=0;i<p;i++){
      for(let j=0;j<=i;j++){
        let v=H[i][j];for(let k=0;k<j;k++)v-=L[i][k]*L[j][k];
        L[i][j]=i===j?Math.sqrt(v):v/L[j][j]
      }
      let v=g[i];for(let j=0;j<i;j++)v-=L[i][j]*w[j];w[i]=v/L[i][i]
    }
    for(let i=p-1;i>=0;i--){
      let v=w[i];for(let j=i+1;j<p;j++)v-=L[j][i]*w[j];w[i]=v/L[i][i]
    }
    return w
  }
  function encode({stim:x,target:y,hz,a},lag=16,lambda=.1){
    const n=x.length,split=Math.floor(n*.7),start=split+lag,p=lag+1,train=split-lag;
    if(n!==y.length||!Number.isInteger(lag)||lag<1||lag>32||!finite(lambda)||lambda<=0||n<640||n>19200)fail('length');
    const stats=(v,l,r)=>{
      let mean=0,q=0;
      for(let i=l;i<r;i++){const d=v[i]-mean;mean+=d/(i-l+1);q+=(v[i]-mean)*d}
      if(!finite(q)||q<=1e-24)fail('variation');
      return [mean,Math.sqrt(q/(r-l))]
    };
    const [mu,sd]=stats(x,0,split),[baseline]=stats(y,lag,split);
    stats(x,split,n);stats(y,start,n);
    const z=Float64Array.from(x,v=>(v-mu)/sd);
    const means=new Float64Array(p);
    for(let j=0;j<p;j++)for(let t=lag;t<split;t++)means[j]+=z[t-j]/train;
    const H=Array.from({length:p},()=>new Float64Array(p)),g=new Float64Array(p);
    for(let j=0;j<p;j++){
      for(let t=lag;t<split;t++){
        const v=z[t-j]-means[j];
        g[j]+=v*(y[t]-baseline);
        for(let k=0;k<=j;k++)H[j][k]+=v*(z[t-k]-means[k])
      }
      H[j][j]+=lambda*train
    }
    const weights=solve(H,g),pred=new Float64Array(n-start),observed=y.slice(start),control=new Float64Array(n-start);
    const shift=Math.floor((n-split)/2);
    let loss=0,baseLoss=0;
    for(let t=start;t<n;t++){
      let m=baseline,c=baseline;
      for(let j=0;j<p;j++){
        m+=weights[j]*(z[t-j]-means[j]);
        c+=weights[j]*(z[split+(t-j-split+shift)%(n-split)]-means[j])
      }
      pred[t-start]=m;control[t-start]=c;
      loss+=(m-y[t])**2;baseLoss+=(baseline-y[t])**2
    }
    return {a,hz,split,start,train,test:n-start,weights,means,mu,sd,baseline,lambda,observed,pred,control,shift,
      r:correlation(observed,pred),r2:baseLoss>0?1-loss/baseLoss:null,shifted:correlation(observed,control)}
  }
  return {pairs,matching,edges,edgePairs,fitClock,feature,bids,videoState,series,encode}
}
if(typeof module!=='undefined')module.exports=createEncoding;

