/* Fixed THINGS test order, zero-based labels internally. Larger scores rank first. */
'use strict';
const VisionDecode=(()=>{
  const Net=typeof module!=='undefined'?require('./vision-net.js'):CompactEEGNet;
  const C=17,T=12,K=200,L=C*T,zeros=n=>new Float64Array(n);
  const make=(n,f)=>Array.from({length:n},(_,i)=>f(i)),ids=make(K,i=>i);
  const modes=['cosine','eegnet','mdm','clip'];
  const dot=(a,b)=>{let v=0;for(let j=0;j<a.length;j++)v+=a[j]*b[j];return v};
  const add=(x,y,w=1)=>{for(let i=0;i<x.length;i++)x[i]+=w*y[i];return x};
  const mean=rows=>{const c=zeros(rows[0].length);for(const r of rows)add(c,r,1/rows.length);return c};
  function unit(x,c){
    const a=add(x.slice(),c,-1),d=Math.sqrt(dot(a,a));
    if(!(d>1e-12))throw Error('flat');
    for(let i=0;i<a.length;i++)a[i]/=d;
    return a
  }
  function coarse(x){
    const a=zeros(102);
    for(let k=0;k<102;k++){const i=k+Math.floor(k/C)*C;a[k]=(x[i]+x[i+C])*.5}
    return a
  }
  function split(epochs,control=false){
    if(!Array.isArray(epochs)||epochs.length<400||epochs.length>5000)throw Error('epochs');
    const train=[],test=[];
    let t=-Infinity;
    for(const r of epochs){
      const x=control?r.pre:r.x;
      if(x?.length!==L||!x.every(Number.isFinite)||!Number.isInteger(r.y)||r.y<0||r.y>=K||
        ![0,1].includes(r.half)||!Number.isFinite(r.t)||r.t<=t||(!r.half&&test.length))throw Error('epoch');
      t=r.t;(r.half?test:train).push({x,y:r.y,t})
    }
    if(new Set(train.map(r=>r.y)).size!==K||new Set(test.map(r=>r.y)).size!==K||
      test[0].t-train.at(-1).t<.6-1e-8)throw Error('split');
    return {train,test}
  }
  function classMeans(rows,feature){
    const n=zeros(K),sums=make(K,()=>null);
    for(const r of rows){
      const f=feature(r.x);
      if(!sums[r.y])sums[r.y]=zeros(f.length);
      add(sums[r.y],f);n[r.y]++
    }
    return sums.map((x,i)=>{if(!x)throw Error('missing');return x.map(v=>v/n[i])})
  }
  function gram(distances){
    if(distances.length!==19900)throw Error('reference');
    const g=make(K,()=>zeros(K));let z=0;
    for(let i=0;i<K;i++){
      g[i][i]=1;
      for(let j=i+1;j<K;j++)g[i][j]=g[j][i]=1-distances[z++]/32767.5
    }
    return g
  }
  // Frobenius-isometric packing of the log of a .25-shrunk, trace-normalized SPD.
  // Diagonalize the smaller time Gram matrix. The 17-D null space has log(.25).
  function logCov(x){
    const u=zeros(L);let power=0;
    for(let c=0;c<C;c++){
      let mu=0;
      for(let t=0;t<T;t++)mu+=x[t*C+c]/T;
      for(let t=0;t<T;t++){const i=t*C+c;u[i]=x[i]-mu;power+=u[i]*u[i]}
    }
    if(!(power>1e-15))throw Error('flat');
    const scale=Math.sqrt(.75*C/power);
    for(let i=0;i<L;i++)u[i]*=scale;
    // One-sided Jacobi SVD using rotations of pairs of time rows.
    for(let sweep=0;sweep<20;sweep++){
      let done=true;
      for(let i=0;i<T;i++)for(let j=i+1;j<T;j++){
        const a=i*C,b=j*C;let aa=0,bb=0,ab=0;
        for(let k=0;k<C;k++){aa+=u[a+k]**2;bb+=u[b+k]**2;ab+=u[a+k]*u[b+k]}
        if(Math.abs(ab)<1e-12+1e-10*Math.sqrt(aa*bb))continue;
        const r=(bb-aa)/(2*ab),t=(r<0?-1:1)/(Math.abs(r)+Math.sqrt(1+r*r)),co=1/Math.sqrt(1+t*t),si=co*t;
        for(let k=0;k<C;k++){
          const l=u[a+k],h=u[b+k];u[a+k]=l*co-h*si;u[b+k]=l*si+h*co
        }
        done=false
      }
      if(done)break
    }
    const v=zeros(C*(C+1)/2);
    for(let j=0;j<C;j++)v[j*(j+3)/2]=Math.log(.25);
    for(let t=0;t<T;t++){
      const p=t*C;let z=0,q=0;
      for(let k=0;k<C;k++)z+=u[p+k]**2;
      const factor=z?Math.log1p(4*z)/z:4;
      for(let i=0;i<C;i++)for(let j=0;j<=i;j++)v[q++]+=factor*u[p+i]*u[p+j]*(i===j?1:Math.SQRT2)
    }
    return v
  }
  function mdm(templates){
    const norm=templates.map(v=>.5*dot(v,v));
    return x=>{
      const v=logCov(x);
      return Float64Array.from(templates,(a,k)=>dot(v,a)-norm[k])
    }
  }
  // Linear EEG-to-image projection expressed in the span of training CLIP vectors.
  // Logits = X W G. The update below is ordinary gradient descent in image space.
  function* contrast(templates,g,fitIds=ids,choices=ids,steps=10){
    const n=fitIds.length,raw=fitIds.map(i=>templates[i]),center=mean(raw),xx=raw.map(x=>unit(x,center));
    const h=xx.map(a=>Float64Array.from(xx,b=>dot(a,b)));
    const kernel=fitIds.map(i=>Float64Array.from(fitIds,j=>g[i][j]));
    const alpha=make(n,()=>zeros(n)),rate=1.5;
    let loss;
    for(let s=0;s<steps;s++){
      loss=0;
      const scores=make(n,()=>zeros(n));
      for(let i=0;i<n;i++)for(let j=0;j<n;j++)add(scores[i],kernel[j],alpha[i][j]);
      for(let i=0;i<n;i++){
        const z=zeros(n);
        for(let j=0;j<n;j++)add(z,scores[j],h[i][j]);
        let m=-Infinity,b=0;
        for(let j=0;j<n;j++)m=Math.max(m,z[j]);
        loss+=m-z[i];
        for(let j=0;j<n;j++){z[j]=Math.exp(z[j]-m);b+=z[j]}
        loss+=Math.log(b);
        for(let j=0;j<n;j++)alpha[i][j]+=rate*(Number(i===j)-z[j]/b)
      }
      loss/=n;if(!Number.isFinite(loss))throw Error('nonfinite');
      yield {fraction:(s+1)/(steps+1),loss}
    }
    // Compile an EEG-space weight vector per candidate. Test identities enter here only.
    const eeg=make(n,()=>zeros(102));
    for(let j=0;j<n;j++)for(let i=0;i<n;i++)add(eeg[j],xx[i],alpha[i][j]);
    const w=choices.map(k=>{
      const v=zeros(102);
      for(let j=0;j<n;j++)add(v,eeg[j],g[fitIds[j]][k]);
      return v
    });
    return {loss,weights:w,predict:x=>{
      const v=unit(x,center);
      return Float64Array.from(w,a=>dot(a,v))
    }}
  }
  function finish(it){let s;do{s=it.next()}while(!s.done);return s.value}
  function rank(z,truth){
    if(!z.length||!z.every(Number.isFinite))throw Error('scores');
    const top=make(z.length,i=>i).sort((i,j)=>z[j]-z[i]||i-j).slice(0,5);
    const result={top,values:top.map(i=>z[i])};
    if(truth===undefined)return result;
    if(!Number.isInteger(truth)||truth<0||truth>=z.length)throw Error('truth');
    let ahead=0,equal=0;
    for(const x of z){ahead+=Number(x>z[truth]);equal+=Number(x===z[truth])}
    return {...result,rank:ahead+(equal+1)*.5,one:ahead?0:1/equal,five:Math.min(1,Math.max(0,(5-ahead)/equal))}
  }
  function summary(rows){
    const avg=k=>rows.reduce((s,r)=>s+r[k],0)/rows.length;
    return {top1:avg('one'),top5:avg('five'),meanRank:avg('rank'),n:rows.length}
  }
  function* fit(mode,train,g){
    if(mode==='eegnet'){
      const network=Net.create(train);
      yield* network.trainSteps();
      return network.predict
    }
    if(mode==='mdm'){
      const reps=make(K,()=>zeros(153)),counts=zeros(K);
      for(let j=0;j<train.length;j++){
        const r=train[j];add(reps[r.y],logCov(r.x));counts[r.y]++;
        if(j%48===0)yield {fraction:j/train.length}
      }
      return mdm(reps.map((v,i)=>v.map(q=>q/counts[i])))
    }
    const means=classMeans(train,coarse);
    if(mode==='clip'){
      const model=yield* contrast(means,g);
      return x=>model.predict(coarse(x))
    }
    if(mode!=='cosine')throw Error('mode');
    const center=mean(means),w=means.map(a=>unit(a,center));
    return x=>{
      const v=unit(coarse(x),center);
      return Float64Array.from(w,a=>dot(v,a))
    }
  }
  function* evaluate(mode,splitData,g){
    const {train,test}=splitData;
    const training=fit(mode,train,g);
    let loss,model;
    while(true){
      const s=training.next();
      if(s.done){model=s.value;break}
      loss=s.value.loss;yield {fraction:.7*s.value.fraction,loss}
    }
    const playback=[],means=make(K,()=>zeros(K)),n=zeros(K);
    for(let j=0;j<test.length;j++){
      const r=test[j],z=model(r.x);
      playback.push({...rank(z,r.y),t:r.t,y:r.y});add(means[r.y],z);n[r.y]++;
      if(j%48===0)yield {fraction:.7+.3*j/test.length}
    }
    const scores=mode==='cosine'||mode==='clip'?classMeans(test,x=>x).map(model):means.map((s,i)=>s.map(v=>v/n[i]));
    const pooled=scores.map((z,i)=>({...rank(z,i),y:i}));
    return {mode,model,playback,pooled,scores,loss,single:summary(playback),repeat:summary(pooled)}
  }
  // Each person's first half supplies 160 training identities, never the held-out 40.
  function* novel(data,g){
    const a=classMeans(data.train,coarse),b=classMeans(data.test,coarse),rows=[];
    for(let f=0;f<5;f++){
      const test=ids.filter(i=>i%5===f),train=ids.filter(i=>i%5!==f);
      const it=contrast(a,g,train,test);let m;
      while(true){const s=it.next();if(s.done){m=s.value;break}yield {fraction:(f+s.value.fraction)/5}}
      for(let k=0;k<test.length;k++){
        const r=rank(m.predict(b[test[k]]),k);rows.push({...r,y:test[k],fold:f,top:r.top.map(i=>test[i])})
      }
    }
    return {rows,...summary(rows)}
  }
  return {modes,coarse,logCov,gram,split,classMeans,fit,contrast,novel,rank,summary,evaluate,finish}
})();
if(typeof module!=='undefined')module.exports=VisionDecode;
