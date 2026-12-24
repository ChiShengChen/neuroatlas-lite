/* Cross-subject alignment of trial covariances, scored by leaving one subject out.
   EA: He & Wu, IEEE TBME 67, 399-410 (2020), doi:10.1109/TBME.2019.2913914
   RA (recentring): Zanini et al., IEEE TBME 65, 1107-1116 (2018), doi:10.1109/TBME.2017.2742541
   RPA: Rodrigues et al., IEEE TBME 66, 2390-2401 (2019), doi:10.1109/TBME.2018.2889705
   The target subject contributes only its first trials (calibration) to any estimate.
   Scores use the remaining trials. Yields often because Lite computes on the page. */
'use strict';
function createAlign(M,rng){
 const METHODS=['none','ea','ra','stretch','raPlus','rpa','own'],LABELLED=['raPlus','rpa','own'],LIMIT=24;
 const mat=(n,m=n)=>Array.from({length:n},()=>new Float64Array(m)),eye=n=>mat(n).map((r,i)=>{r[i]=1;return r});
 const mul=(A,B)=>A.map(row=>{const r=new Float64Array(B[0].length);row.forEach((x,k)=>{const b=B[k];for(let j=0;j<r.length;j++)r[j]+=x*b[j]});return r});
 const flip=A=>Array.from(A[0],(_,j)=>Float64Array.from(A,r=>r[j]));
 const wrap=(A,C)=>mul(mul(A,C),flip(A)),floor=l=>Math.max(l,1e-10);
 const power=(C,fn)=>{
  const {values,vectors}=M.eigen(C),n=C.length,out=mat(n);
  values.forEach((l,k)=>{const g=fn(l),v=vectors[k];for(let i=0;i<n;i++){const a=g*v[i];for(let j=0;j<n;j++)out[i][j]+=a*v[j]}});return out;
 };
 const log=C=>power(C,l=>Math.log(floor(l))),isqrt=C=>power(C,l=>1/Math.sqrt(floor(l)));
 const average=Cs=>{const out=mat(Cs[0].length);for(const C of Cs)C.forEach((r,i)=>r.forEach((v,j)=>{out[i][j]+=v/Cs.length}));return out};
 const square=C=>{let s=0;for(const r of C)for(const v of r)s+=v*v;return s};
 const flat=L=>{const out=[];L.forEach((r,i)=>{for(let j=i;j<r.length;j++)out.push(i===j?r[j]:Math.SQRT2*r[j])});return out};
 const squash=(L,k)=>L.map(r=>r.map(v=>v*k));

 // Orthogonal U minimizing the summed squared Riemannian distance between
 // U source U' and target class means. Gradient steps stay on the rotation group.
 function* turnSteps(source,target,steps=150){
  const n=source[0].length,roots=target.map(T=>[power(T,l=>Math.sqrt(floor(l))),isqrt(T)]);
  const loss=U=>source.reduce((s,A,k)=>s+square(log(wrap(roots[k][1],wrap(U,A)))),0);
  const exp=A=>{ // Scaled Taylor series of a skew matrix, then squaring.
   let size=Math.sqrt(square(A)),q=0;while(size>.25){size/=2;q++}
   const X=squash(A,2**-q);let term=eye(n),out=eye(n);
   for(let k=1;k<=10;k++){term=squash(mul(term,X),1/k);out=out.map((r,i)=>r.map((v,j)=>v+term[i][j]))}
   while(q--)out=mul(out,out);return out;
  };
  const tidy=U=>{for(let i=0;i<n;i++){for(let k=0;k<i;k++){let s=0;for(let j=0;j<n;j++)s+=U[i][j]*U[k][j];for(let j=0;j<n;j++)U[i][j]-=s*U[k][j]}
   const z=Math.hypot(...U[i]);for(let j=0;j<n;j++)U[i][j]/=z}return U};
  let U=eye(n),value=loss(U),step=.25;const start=value;
  for(let t=0;t<steps;t++){
   if(t%5===4)yield 0;
   const G=mat(n);
   source.forEach((A,k)=>{
    const [h,w]=roots[k],L=mul(mul(w,log(wrap(w,wrap(U,A)))),h);
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)G[i][j]+=2*(L[i][j]-L[j][i]);
   });
   const slope=square(G);if(slope<1e-12*(1+value))break;
   let next,found=false;
   for(let tries=0;tries<25;tries++){
    next=tidy(mul(exp(squash(G,-step)),U));const v=loss(next);
    if(v<value-1e-4*step*slope){found=value-v>1e-9*(1+value);value=v;U=next;step*=1.6;break}
    step/=2;
   }
   if(!found)break;
  }
  return {U,start,loss:value};
 }
 const finish=g=>{let s;while(!(s=g.next()).done);return s.value},rotation=(...a)=>finish(turnSteps(...a));

 // Ridge regression on class indicators, penalty equal to the mean squared norm.
 // Primal form of the classifier in the representation comparison.
 function classify(X,code,Y,K){
  const n=X.length,p=X[0].length,m=new Float64Array(p),count=new Float64Array(K);
  for(const x of X)for(let j=0;j<p;j++)m[j]+=x[j]/n;for(const c of code)count[c]++;
  const Z=X.map(x=>Float64Array.from(x,(v,j)=>v-m[j])),dual=n<p,q=dual?n:p,A=mat(q);let trace=0;
  for(const z of Z)for(const v of z)trace+=v*v/n;
  if(dual)for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let s=0;for(let k=0;k<p;k++)s+=Z[i][k]*Z[j][k];A[i][j]=s}
  else for(const z of Z)for(let i=0;i<p;i++){const a=z[i],r=A[i];for(let j=0;j<=i;j++)r[j]+=a*z[j]}
  for(let i=0;i<q;i++){A[i][i]+=Math.max(trace,1e-12);
   for(let j=0;j<=i;j++){let s=A[i][j];for(let k=0;k<j;k++)s-=A[i][k]*A[j][k];A[i][j]=i===j?Math.sqrt(s):s/A[j][j]}}
  const solve=b=>{for(let i=0;i<q;i++){for(let k=0;k<i;k++)b[i]-=A[i][k]*b[k];b[i]/=A[i][i]}for(let i=q-1;i>=0;i--){for(let k=i+1;k<q;k++)b[i]-=A[k][i]*b[k];b[i]/=A[i][i]}return b};
  const W=Array.from({length:K},(_,c)=>{
   if(!count[c])return null;
   if(!dual){const b=new Float64Array(p);Z.forEach((z,i)=>{if(code[i]===c)for(let j=0;j<p;j++)b[j]+=z[j]/count[c]});return solve(b)}
   const a=solve(Float64Array.from(code,v=>v===c?1/count[c]:0)),w=new Float64Array(p);Z.forEach((z,i)=>{for(let j=0;j<p;j++)w[j]+=a[i]*z[j]});return w;
  });
  return Y.map(y=>{let best=0,top=-Infinity;W.forEach((w,c)=>{if(!w)return;let s=0;for(let j=0;j<p;j++)s+=w[j]*(y[j]-m[j]);if(s>top){top=s;best=c}});return best});
 }
 function balanced(pred,code,K){
  const hit=new Float64Array(K),size=new Float64Array(K);code.forEach((c,i)=>{size[c]++;if(pred[i]===c)hit[c]++});
  let s=0,k=0;for(let c=0;c<K;c++)if(size[c]){s+=hit[c]/size[c];k++}return s/k;
 }
 // Exact two-sided sign-flip test of the mean paired difference (up to 16 subjects).
 function paired(a,b){
  const d=a.map((v,i)=>v-b[i]),n=d.length;if(n<2||n>16)return null;
  const seen=Math.abs(d.reduce((s,v)=>s+v,0))-1e-12;let k=0;
  for(let m=0;m<2**n;m++){let s=0;for(let i=0;i<n;i++)s+=(m>>i&1?-1:1)*d[i];if(Math.abs(s)>=seen)k++}
  return k/2**n;
 }

 // One value per person: files of the same person are averaged before testing.
 function summarize(results,base='none'){
  const people=[...new Set(results.map(r=>r.group))],mean=v=>v.reduce((s,x)=>s+x,0)/v.length;
  const value=(m,g)=>{const v=results.filter(r=>r.group===g).flatMap(r=>r.rows.filter(x=>x.method===m).map(x=>x.accuracy));return v.length?mean(v):NaN};
  return METHODS.filter(m=>results.some(r=>r.rows.some(x=>x.method===m))).map(method=>{
   const shared=people.filter(g=>Number.isFinite(value(method,g))&&Number.isFinite(value(base,g))),a=shared.map(g=>value(method,g)),b=shared.map(g=>value(base,g));
   return {method,people:shared.length,accuracy:mean(a),gain:mean(a)-mean(b),better:a.filter((v,i)=>v>b[i]+1e-12).length,p:method===base?null:paired(a,b)};
  });
 }
 /* domains: [{name,group,covs,labels}] with trials in time order. Yields progress and
  one result per held-out domain. Files of the same person share a group and
  never train a model that is tested on that person. */
 function* evaluate(domains,options={}){
  const opt={methods:METHODS,calibration:48,targets:null,reps:999,...options};
  const classes=[...new Set(domains[0].labels)].filter(l=>domains.every(d=>d.labels.includes(l))),K=classes.length;
  if(K<2)throw Error('classes');
  if(new Set(domains.map(d=>d.group??d.name)).size<2)throw Error('subjects');
  const D=domains.map(d=>{
   const keep=d.labels.map((l,i)=>classes.includes(l)?i:-1).filter(i=>i>=0);
   return {name:d.name,group:d.group??d.name,covs:keep.map(i=>d.covs[i]),code:keep.map(i=>classes.indexOf(d.labels[i])),index:keep};
  }),width=D[0].covs[0].length;
  if(D.some(d=>d.covs.some(C=>C.length!==width)))throw Error('channels');
  // Alignment statistics from the given trials only.
  function* fit(covs){
   const mean=yield* M.meanSteps(covs);
   const W=isqrt(mean),logs=[];for(const C of covs){logs.push(log(wrap(W,C)));if(logs.length%50===0)yield 0}
   return {mean,W,E:isqrt(average(covs)),logs,scale:1/Math.sqrt(Math.max(logs.reduce((s,L)=>s+square(L),0)/logs.length,1e-12))};
  }
  const cache=new Map(),means=new Map(),results=[];
  const list=opt.targets||D.map((_,i)=>i);
  for(let q=0;q<list.length;q++){
   const t=list[q],T=D[t],sources=D.filter(d=>d.group!==T.group),note=(method,part=0)=>({target:T.name,at:q+1,total:list.length,method,part});
   const n=opt.calibration;
   if(T.covs.length-n<K*2)throw Error('calibration');
   yield note('prepare');
   // Average references leave a null direction. Drop it with one orthonormal
   // projection from the sources. Full-rank data stay in channel space.
   const total=average(sources.map(d=>{const A=average(d.covs);let tr=0;A.forEach((r,i)=>{tr+=r[i]});return squash(A,1/(tr||1))})),{values,vectors}=M.eigen(total);
   const rank=Math.min(LIMIT,values.filter(v=>v>1e-7*values[0]).length),P=rank<width?vectors.slice(0,rank):null,cut=C=>P?wrap(P,C):C;
   const prep=new Map();
   for(const d of sources){
    let v=P?null:cache.get(d);
    if(!v){const covs=d.covs.map(cut);v={covs,...yield* fit(covs)};if(!P)cache.set(d,v);yield note('prepare')}
    prep.set(d,v);
   }
   const early=T.covs.slice(0,n).map(cut),late=T.covs.slice(n).map(cut),code=T.code.slice(n),known=T.code.slice(0,n);
   const own=n?yield* fit(early):null;yield 0;const lateLogs=own?late.map(C=>log(wrap(own.W,C))):null;yield note('prepare');
   const enough=n>0&&classes.every((_,c)=>known.filter(v=>v===c).length>=2),rows=[],views={};
   const trainCode=sources.flatMap(d=>d.code);
   for(const method of opt.methods){
    if(method!=='none'&&!n||LABELLED.includes(method)&&!enough)continue;
    yield note(method);
    let X=[],Y,y=trainCode;
    if(method==='none'||method==='ea'){
     const map=d=>method==='ea'?prep.get(d).E:null;
     const ref=M.riemannMean(sources.map(d=>map(d)?wrap(map(d),prep.get(d).mean):prep.get(d).mean)),W=isqrt(ref);
     for(const d of sources){const A=map(d)?mul(W,map(d)):W;for(const C of prep.get(d).covs){X.push(flat(log(wrap(A,C))));if(X.length%60===0)yield note(method,X.length/trainCode.length)}}
     const A=method==='ea'?mul(W,own.E):W;Y=late.map(C=>flat(log(wrap(A,C))));
    }else{
     const scaled=method==='stretch'||method==='rpa',k=v=>scaled?v.scale:1;
     Y=lateLogs.map(L=>flat(squash(L,k(own))));
     if(method==='own'){X=own.logs.map(flat);y=known}
     else for(const d of sources){
      const v=prep.get(d);let turn=null;
      if(method==='rpa'){
       const of=function*(logs,ids,s){const out=[];for(let c=0;c<K;c++){yield 0;out.push(yield* M.meanSteps(logs.filter((_,i)=>ids[i]===c).map(L=>power(squash(L,s),Math.exp))))}return out};
       const key=v;if(!means.has(key)||P)means.set(key,yield* of(v.logs,d.code,v.scale));yield note(method);
       if(!views.classMeans)views.classMeans=yield* of(own.logs,known,own.scale);
       turn=(yield* turnSteps(means.get(key),views.classMeans)).U;yield note(method);
      }
      for(const L of v.logs){const Z=squash(L,k(v));X.push(flat(turn?wrap(turn,Z):Z))}
     }
     if(method==='raPlus'||method==='rpa'){X=X.concat(own.logs.map(L=>flat(squash(L,k(own)))));y=trainCode.concat(known)}
    }
    yield note(method,1);
    const pred=classify(X,y,Y,K),accuracy=balanced(pred,code,K),random=rng(91+t),p=code.slice();let above=1;
    for(let r=0;r<opt.reps;r++){for(let i=p.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[p[i],p[j]]=[p[j],p[i]]}if(balanced(pred,p,K)>=accuracy-1e-12)above++}
    rows.push({method,accuracy,p:above/(opt.reps+1),predictions:pred});
    if(method!=='own'){
     const every=Math.max(1,Math.ceil(trainCode.length/600)),V=M.axes(X.slice(0,trainCode.length).filter((_,i)=>i%every===0),3),pts=[];
     const put=(x,name,c,test)=>pts.push([...[0,1,2].map(k=>V[k]?x.reduce((s,v,j)=>s+v*V[k][j],0):0),name,c,test]);
     let i=0;for(const d of sources)for(const c of d.code){if(i%every===0)put(X[i],D.indexOf(d),c,0);i++}
     Y.forEach((x,j)=>put(x,t,code[j],1));views[method]=pts;
    }
   }
   delete views.classMeans;
   results.push({target:T.name,group:T.group,index:t,tested:code.length,trials:T.index.slice(n),truth:code,rows,views});
   yield {result:results[results.length-1],classes};
  }
  return {classes,results,options:opt};
 }
 /* Synthetic people: shared class patterns, a different random sensor mixing for
  everyone. Class and subject effects are planted. */
 function demo(people=5,trials=80){
  const names=['left hand','right hand','feet','tongue'],n=8,out=[];
  for(let s=0;s<people;s++){
   const r=rng(300+s),gauss=()=>Math.sqrt(-2*Math.log(r()+1e-12))*Math.cos(2*Math.PI*r());
   const A=mat(n).map((row,i)=>row.map((_,j)=>(i===j?1:0)+.33*gauss())).map(row=>row.map(v=>v*(2+s))),labels=[],covs=[];
   for(let i=0;i<trials;i++){
    const c=i%4,x=Array.from({length:n},(_,k)=>{const a=Math.exp(.35*gauss())*(k===c?.45:1);return Float64Array.from({length:160},()=>a*gauss())});
    labels.push(names[c]);covs.push(M.covariance(mul(A,x)));
   }
   out.push({name:'Synthetic '+(s+1),group:'Synthetic '+(s+1),labels,covs});
  }
  return out;
 }
 return {METHODS,LABELLED,rotation,classify,paired,summarize,evaluate,demo,isqrt,log,wrap,average,power};
}
const Align=createAlign(typeof module!=='undefined'?require('./compare.js'):Compare,(typeof module!=='undefined'?require('./cebra.js'):Cebra).rng);
if(typeof module!=='undefined')module.exports=Align;
