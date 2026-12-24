/* Exact UMAP for small trial sets, from the full app. McInnes, Healy & Melville, arXiv:1802.03426. */
'use strict';
const CompareUMAP=(()=>{
  const vec=n=>new Float64Array(n),zeros=n=>Array(n).fill(0);
  function distanceSquared(x,y){
    let d=0;
    for(let i=0;i<x.length;i++)d+=(x[i]-y[i])**2;
    return d;
  }
  function fuzzyGraph(z,k){
    const n=z.length,g=z.map(()=>vec(n)),target=Math.log2(k);
    for(let i=0;i<n;i++){
      const near=[];
      for(let j=0;j<n;j++)if(j!==i)near.push({j,d:Math.sqrt(distanceSquared(z[i],z[j]))});
      near.sort((a,b)=>a.d-b.d);
      const last=near[k-1].d;
      // Equal distances at the cutoff are retained together. This also
      // prevents arbitrary order-dependent splits of repeated states.
      const neighbors=near.filter(p=>p.d<=last+1e-10);
      const rho=neighbors.find(p=>p.d>1e-10)?.d||0;
      let low=1e-8,high=Math.max(last,1e-8);
      for(let iter=0;iter<40;iter++){
        const sigma=(low+high)/2;
        let sum=0;
        for(const {d} of neighbors)sum+=Math.exp(-Math.max(0,d-rho)/sigma);
        if(sum>target)high=sigma;else low=sigma;
      }
      for(const {j,d} of neighbors)g[i][j]=Math.exp(-Math.max(0,d-rho)/high);
    }
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
      const x=g[i][j],y=g[j][i];
      g[i][j]=g[j][i]=x+y-x*y;
    }
    return g;
  }
  // Uniform Manifold Approximation and Projection. Local fuzzy kNN
  // memberships in standardized Euclidean feature space, probabilistic union
  // and the low-dimensional curve q=1/(1+a*distance^(2b)) for spread 1,
  // min_dist .1. Optimize all unordered pairs using exact cross-entropy
  // gradients and Adam. The 144-window cap bounds the quadratic work.
  function umap(z,initial,k,seed){
    const n=z.length;
    if(n<5||initial.length!==n)return [];
    const graph=fuzzyGraph(z,k),a=1.57694346,b=.89506088;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+.5)/4294967296;
    const max=initial.reduce((v,row)=>Math.max(v,...row.map(Math.abs)),0);
    if(!max)return [];
    const y=initial.map(row=>row.map(v=>v*3/max+.001*(random()-.5)));
    const m=y.map(()=>vec(3)),v=y.map(()=>vec(3)),grad=y.map(()=>vec(3));
    const epochs=160;
    for(let t=1;t<=epochs;t++){
      for(const row of grad)row.fill(0);
      for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
        const r2=distanceSquared(y[i],y[j])+1e-7;
        const q=1/(1+a*r2**b),weight=2*b*(graph[i][j]-q)/r2;
        for(let h=0;h<3;h++){
          const x=weight*(y[i][h]-y[j][h]);
          grad[i][h]+=x;grad[j][h]-=x;
        }
      }
      const step=.14*(1-.95*t/epochs)*Math.sqrt(1-.999**t)/(1-.9**t);
      const mean=zeros(3);
      for(let i=0;i<n;i++)for(let h=0;h<3;h++){
        const g=Math.max(-5,Math.min(5,grad[i][h]));
        m[i][h]=.9*m[i][h]+.1*g;v[i][h]=.999*v[i][h]+.001*g*g;
        y[i][h]-=step*m[i][h]/(Math.sqrt(v[i][h])+1e-8);
        mean[h]+=y[i][h]/n;
      }
      for(const row of y)for(let h=0;h<3;h++)row[h]-=mean[h];
    }
    return y;
  }
  return umap;
})();
if(typeof module!=='undefined')module.exports=CompareUMAP;
