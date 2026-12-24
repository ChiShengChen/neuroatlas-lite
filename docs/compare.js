/* Held-out comparison of trial representations. Every scale, mean, axis and encoder
   is fitted on the training trials of a fold, without labels. All representations then
   go through one fixed ridge classifier, so differences come from the features.
   Tangent space: Barachant et al., IEEE TBME 59, 920-928 (2012), doi:10.1109/TBME.2011.2172210
   Long stages pause often because Lite computes on the page. */
'use strict';
function createCompare(C,umap){
  const METHODS=['power','tangent','pca','umap','cebra','untrained'],STRIDE=4,RANK=24;
  const mat=(n,m)=>Array.from({length:n},()=>new Float64Array(m));
  // Cyclic Jacobi for symmetric matrices, eigenvalues in descending order.
  function eigen(M){
    const n=M.length,a=M.map(r=>Float64Array.from(r)),v=mat(n,n);for(let i=0;i<n;i++)v[i][i]=1;
    for(let sweep=0;sweep<40;sweep++){
      let off=0,diag=0;for(let i=0;i<n;i++){diag+=a[i][i]**2;for(let j=0;j<i;j++)off+=a[i][j]**2}
      if(off<=1e-24*diag||!off)break;
      for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){
        if(!a[p][q])continue;
        const h=(a[q][q]-a[p][p])/(2*a[p][q]),t=(h<0?-1:1)/(Math.abs(h)+Math.sqrt(h*h+1)),c=1/Math.sqrt(t*t+1),s=t*c;
        for(let k=0;k<n;k++){const x=a[k][p],y=a[k][q];a[k][p]=c*x-s*y;a[k][q]=s*x+c*y}
        const u=a[p],w=a[q];for(let k=0;k<n;k++){const x=u[k],y=w[k];u[k]=c*x-s*y;w[k]=s*x+c*y}
        const e=v[p],f=v[q];for(let k=0;k<n;k++){const x=e[k],y=f[k];e[k]=c*x-s*y;f[k]=s*x+c*y}
      }
    }
    const order=Array.from({length:n},(_,i)=>i).sort((i,j)=>a[j][j]-a[i][i]);
    return {values:order.map(i=>a[i][i]),vectors:order.map(i=>v[i])};
  }
  const spectral=(M,fn)=>{
    const {values,vectors}=eigen(M),n=M.length,out=mat(n,n);
    values.forEach((l,k)=>{const g=fn(l),v=vectors[k];for(let i=0;i<n;i++)for(let j=0;j<n;j++)out[i][j]+=g*v[i]*v[j]});
    return out;
  };
  const multiply=(A,B)=>A.map(row=>{
    const r=new Float64Array(B[0].length);row.forEach((x,k)=>{const b=B[k];for(let j=0;j<r.length;j++)r[j]+=x*b[j]});return r;
  });
  const average=Ms=>{const out=mat(Ms[0].length,Ms[0][0].length);for(const M of Ms)M.forEach((r,i)=>r.forEach((v,j)=>{out[i][j]+=v/Ms.length}));return out};
  function covariance(rows){
    const n=rows[0].length,x=rows.map(r=>{let m=0;for(const v of r)m+=v/n;return Float64Array.from(r,v=>v-m)}),out=mat(rows.length,rows.length);
    for(let i=0;i<x.length;i++)for(let j=0;j<=i;j++){let s=0;for(let t=0;t<n;t++)s+=x[i][t]*x[j][t];out[i][j]=out[j][i]=s/(n-1)}
    return out;
  }
  const floor=l=>Math.max(l,1e-10);
  // Affine-invariant (Karcher) mean by fixed-point iteration.
  function* meanSteps(covs){
    let G=average(covs),step=1,last=Infinity;
    for(let k=0;k<80;k++){
      const h=spectral(G,l=>Math.sqrt(floor(l))),w=spectral(G,l=>1/Math.sqrt(floor(l)));
      const logs=[];
      for(let i=0;i<covs.length;i++){logs.push(spectral(multiply(multiply(w,covs[i]),w),l=>Math.log(floor(l))));if(i%40===39)yield 0}
      const J=average(logs);
      let norm=0;for(const r of J)for(const v of r)norm+=v*v;norm=Math.sqrt(norm);
      if(norm<1e-9)break;
      // Widely spread covariances make the full step overshoot. Damp it when progress stalls.
      if(norm>.6*last)step*=.75;last=norm;
      G=multiply(multiply(h,spectral(J,l=>Math.exp(step*l))),h);
      for(let i=0;i<G.length;i++)for(let j=0;j<i;j++)G[i][j]=G[j][i]=(G[i][j]+G[j][i])/2;
    }
    return G;
  }
  function riemannMean(covs){const g=meanSteps(covs);let s;while(!(s=g.next()).done);return s.value}
  function tangent(covs,G){
    const w=spectral(G,l=>1/Math.sqrt(floor(l))),d=G.length;
    return covs.map(M=>{
      const L=spectral(multiply(multiply(w,M),w),l=>Math.log(floor(l))),out=[];
      for(let i=0;i<d;i++)for(let j=i;j<d;j++)out.push(L[i][j]*(i===j?1:Math.SQRT2));
      return out;
    });
  }
  // Average reference or removed ICs leave covariances singular. Work in the
  // directions with variance in the training mean, whitened, at most RANK of them.
  function reducer(covs){
    const {values,vectors}=eigen(average(covs)),keep=values.map((_,i)=>i).filter(i=>values[i]>values[0]*1e-6).slice(0,RANK);
    const W=keep.map(i=>vectors[i].map(v=>v/Math.sqrt(values[i]))),Wt=W[0].length?Array.from(W[0],(_,j)=>Float64Array.from(W,r=>r[j])):[];
    return M=>multiply(multiply(W,M),Wt);
  }
  // Leading axes of centred rows, by orthogonal iteration on whichever side is smaller.
  function axes(X,k,seed=3){
    const n=X.length,p=X[0].length,r=C.rng(seed);k=Math.min(k,p,n-1);
    let V=Array.from({length:k},()=>Float64Array.from({length:p},()=>r()-.5));
    let S=null;
    if(p<=n){S=mat(p,p);for(const x of X)for(let i=0;i<p;i++){const a=x[i],s=S[i];if(a)for(let j=0;j<p;j++)s[j]+=a*x[j]}}
    const apply=v=>{
      const out=new Float64Array(p);
      if(S)for(let i=0;i<p;i++){let s=0;for(let j=0;j<p;j++)s+=S[i][j]*v[j];out[i]=s}
      else for(const x of X){let s=0;for(let j=0;j<p;j++)s+=x[j]*v[j];for(let j=0;j<p;j++)out[j]+=s*x[j]}
      return out;
    };
    const ortho=A=>A.map((v,i)=>{
      for(let q=0;q<i;q++){let s=0;for(let j=0;j<p;j++)s+=v[j]*A[q][j];for(let j=0;j<p;j++)v[j]-=s*A[q][j]}
      let s=0;for(const x of v)s+=x*x;s=Math.sqrt(s)||1;for(let j=0;j<p;j++)v[j]/=s;return v;
    });
    V=ortho(V);for(let it=0;it<60;it++)V=ortho(V.map(apply));
    return V;
  }
  function scaler(X,unit){
    const n=X.length,p=X[0].length,m=new Float64Array(p),s=new Float64Array(p);
    for(const x of X)for(let j=0;j<p;j++)m[j]+=x[j]/n;
    for(const x of X)for(let j=0;j<p;j++)s[j]+=(x[j]-m[j])**2/n;
    for(let j=0;j<p;j++)s[j]=unit?1:s[j]>1e-20?1/Math.sqrt(s[j]):0;
    return x=>Float64Array.from(x,(v,j)=>(v-m[j])*s[j]);
  }
  // Mean and second moments over time turn a d-dimensional path into one trial vector.
  function moments(z,d){
    const n=z.length/d,out=[];
    for(let i=0;i<d;i++){let s=0;for(let t=0;t<n;t++)s+=z[t*d+i];out.push(s/n)}
    for(let i=0;i<d;i++)for(let j=i;j<d;j++){let s=0;for(let t=0;t<n;t++)s+=z[t*d+i]*z[t*d+j];out.push(s/n)}
    return out;
  }
  const dist=(a,b)=>{let s=0;for(let j=0;j<a.length;j++)s+=(a[j]-b[j])**2;return s};

  // Unsupervised features for all trials, fitted on `train` only.
  function* features(method,segments,covs,train,opt){
    const all=segments.map((_,i)=>i);
    if(method==='power')return covs.map(M=>M.map((r,i)=>Math.log(Math.max(r[i],1e-12))));
    if(method==='tangent'){
      const cut=reducer(train.map(i=>covs[i])),small=covs.map(cut);
      const G=yield* meanSteps(train.map(i=>small[i])),out=[];
      for(let i=0;i<small.length;i+=40){out.push(...tangent(small.slice(i,i+40),G));yield 0}
      return out;
    }
    if(method==='umap'){
      const X=covs.map(M=>M.map((r,i)=>Math.log(Math.max(r[i],1e-12)))),scale=scaler(train.map(i=>X[i])),Z=X.map(scale),fit=train.map(i=>Z[i]);
      const V=axes(fit,3),start=fit.map(x=>Array.from({length:3},(_,k)=>V[k]?x.reduce((s,v,j)=>s+v*V[k][j],0):0));
      const k=Math.max(3,Math.min(15,Math.floor(train.length/4))),Y=umap(fit,start,k,17);
      if(!Y.length)throw Error('umap');
      const at=new Map(train.map((i,q)=>[i,q]));
      // A held-out trial sits at the weighted mean of its nearest training trials.
      return all.map(i=>{
        if(at.has(i))return Array.from(Y[at.get(i)]);
        const near=fit.map((x,q)=>[dist(x,Z[i]),q]).sort((a,b)=>a[0]-b[0]).slice(0,k),out=[0,0,0];let sum=0;
        for(const [d,q] of near){const w=1/(Math.sqrt(d)+1e-9);sum+=w;for(let h=0;h<3;h++)out[h]+=w*Y[q][h]}
        return out.map(v=>v/sum);
      });
    }
    const d=opt.dims;
    if(method==='pca'){
      const ch=segments[0].rows.length,F=C.FIELD,pool=scaler(train.flatMap(i=>{
        const r=segments[i].rows,out=[];for(let t=0;t<r[0].length;t+=STRIDE)out.push(r.map(x=>x[t]));return out;
      }));
      const windows=(rows,step)=>{const out=[];for(let t=0;t+F<=rows[0].length;t+=step){
        const w=new Float64Array(F*ch);for(let q=0;q<F;q++)w.set(pool(rows.map(x=>x[t+q])),q*ch);out.push(w)}return out};
      const total=train.reduce((s,i)=>s+segments[i].rows[0].length,0),step=Math.max(STRIDE,Math.ceil(total/6000));
      const V=axes(train.flatMap(i=>windows(segments[i].rows,step)),d);
      yield 0;
      const summary=s=>{
        const W=windows(s.rows,STRIDE),z=new Float64Array(W.length*d);
        W.forEach((w,t)=>V.forEach((v,k)=>{let q=0;for(let j=0;j<w.length;j++)q+=w[j]*v[j];z[t*d+k]=q}));
        return moments(z,d);
      };
      const out=[];for(const s of segments){out.push(summary(s));if(out.length%20===0)yield 0}
      return out;
    }
    const job=C.trainer(train.map(i=>({rows:segments[i].rows})),{...opt,exclude:false});
    if(method==='cebra')for(let more=true,k=0;more;k++){more=job.step();yield (k+1)/opt.steps}
    const out=[];for(const s of segments){out.push(moments(job.project(s.rows,STRIDE),d));if(out.length%20===0)yield 1}
    return out;
  }
  // Ridge regression on class indicators in its dual form. The smoother ignores
  // labels, so the permutation reference refits the classifier at almost no cost.
  function smoother(train,test){
    const n=train.length,dot=(a,b)=>{let s=0;for(let j=0;j<a.length;j++)s+=a[j]*b[j];return s};
    const L=mat(n,n);let trace=0;for(const x of train)trace+=dot(x,x)/n;
    for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
      let s=dot(train[i],train[j])+(i===j?Math.max(trace,1e-12):0);
      for(let k=0;k<j;k++)s-=L[i][k]*L[j][k];
      L[i][j]=i===j?Math.sqrt(s):s/L[j][j];
    }
    return test.map(x=>{
      const y=Float64Array.from(train,t=>dot(t,x));
      for(let i=0;i<n;i++){for(let k=0;k<i;k++)y[i]-=L[i][k]*y[k];y[i]/=L[i][i]}
      for(let i=n-1;i>=0;i--){for(let k=i+1;k<n;k++)y[i]-=L[k][i]*y[k];y[i]/=L[i][i]}
      return y;
    });
  }
  function classify(H,train,code,classes){
    const n=new Float64Array(classes);for(const i of train)n[code[i]]++;
    const base=H.map(h=>h.reduce((a,b)=>a+b,0)/train.length);
    return H.map((h,q)=>{
      const s=new Float64Array(classes);for(let k=0;k<h.length;k++)s[code[train[k]]]+=h[k];
      let best=0,top=-Infinity;for(let c=0;c<classes;c++){const v=n[c]?s[c]/n[c]*train.length-base[q]*train.length:-Infinity;if(v>top){top=v;best=c}}
      return best;
    });
  }
  function balanced(pred,code,ids,classes){
    const hit=new Float64Array(classes),size=new Float64Array(classes);
    ids.forEach((i,q)=>{size[code[i]]++;if(pred[q]===code[i])hit[code[i]]++});
    let s=0,k=0;for(let c=0;c<classes;c++)if(size[c]){s+=hit[c]/size[c];k++}
    return s/k;
  }
  // Consecutive blocks inside every class, so test trials are apart in time.
  function blocks(code,k){
    const out=Array.from({length:k},()=>[]);
    for(const c of new Set(code)){const ids=code.map((v,i)=>v===c?i:-1).filter(i=>i>=0);ids.forEach((i,q)=>out[Math.floor(q*k/ids.length)].push(i))}
    return out.map(v=>v.sort((a,b)=>a-b));
  }
  /* Generator: yields {method,fold,part} and returns one result per method.
     `folds` holds test indices and defaults to blocked cross-validation. */
  function* evaluate(segments,labels,options={}){
    const opt={methods:METHODS,k:5,dims:3,steps:300,units:16,batch:256,rate:3e-4,temperature:1,offset:8,fs:125,seed:1,reps:499,...options};
    const names=[...new Set(labels)],code=labels.map(v=>names.indexOf(v)),K=names.length;
    if(K<2)throw Error('classes');
    if(!opt.folds&&names.some((_,c)=>code.filter(v=>v===c).length<opt.k))throw Error('trials');
    const folds=opt.folds||blocks(code,opt.k),covs=segments.map(s=>covariance(s.rows)),random=C.rng(91);
    const perms=Array.from({length:opt.reps},()=>{const p=code.slice();for(let i=p.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[p[i],p[j]]=[p[j],p[i]]}return p});
    const results=[];
    for(const method of opt.methods){
      const ids=[],pred=[],flat=[],Hs=[];let view=null,size=0;
      for(let f=0;f<folds.length;f++){
        const test=folds[f],out=new Set(test),train=code.map((_,i)=>i).filter(i=>!out.has(i));
        yield {method,fold:f,folds:folds.length,part:0};
        const run=features(method,segments,covs,train,opt);let step=run.next();
        while(!step.done){yield {method,fold:f,folds:folds.length,part:step.value};step=run.next()}
        const X=step.value,scale=scaler(train.map(i=>X[i]),method==='tangent'),Z=X.map(scale),fit=train.map(i=>Z[i]),H=smoother(fit,test.map(i=>Z[i]));
        size=Z[0].length;
        const V=method==='umap'?null:axes(fit,3),P=V?Z.map(z=>[0,1,2].map(k=>V[k]?z.reduce((s,v,j)=>s+v*V[k][j],0):0)):Z.map(z=>Array.from(z));
        const prior=new Float64Array(K);for(const i of train)prior[code[i]]++;
        for(const i of test){
          const votes=new Float64Array(K);
          train.map(j=>[dist(P[i],P[j]),j]).sort((a,b)=>a[0]-b[0]).slice(0,9).forEach(([,j])=>{votes[code[j]]+=1/prior[code[j]]});
          flat.push(votes.indexOf(Math.max(...votes)));
        }
        ids.push(...test);pred.push(...classify(H,train,code,K));Hs.push([H,train,test]);
        if(!f)view={points:P,test:test.slice()};
      }
      const accuracy=balanced(pred,code,ids,K);
      const nulls=perms.map(p=>balanced(Hs.flatMap(([H,train])=>classify(H,train,p,K)),p,ids,K)).sort((a,b)=>a-b);
      const confusion=Array.from({length:K},()=>Array(K).fill(0));ids.forEach((i,q)=>confusion[code[i]][pred[q]]++);
      results.push({method,accuracy,map:balanced(flat,code,ids,K),upper:nulls[Math.min(nulls.length-1,Math.ceil(.95*(nulls.length+1))-1)],
        p:(1+nulls.filter(v=>v>=accuracy-1e-12).length)/(nulls.length+1),confusion,size,view,
        predictions:ids.map((i,q)=>[i,pred[q]]).sort((a,b)=>a[0]-b[0]).map(v=>v[1])});
      yield {result:results[results.length-1]};
    }
    return {classes:names,code,results,folds:folds.length,tested:folds.flat().length,options:opt};
  }
  return {METHODS,eigen,covariance,riemannMean,tangent,axes,moments,blocks,evaluate};
}
const Compare=createCompare(typeof module!=='undefined'?require('./cebra.js'):Cebra,typeof module!=='undefined'?require('./compare-umap.js'):CompareUMAP);
if(typeof module!=='undefined')module.exports=Compare;
