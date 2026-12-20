/* On a fixed preview, bound the pooled 8–30 Hz filtered energy of the removed signal.
 * Select the last feasible score cutoff, then the largest fractional next step.
 * No reference EEG or event labels enter the calculation. */
'use strict';
function createBudget(S,F){
  const sumsq=rows=>{let e=0;for(const row of rows)for(const v of row)e+=v*v;return e};
  const dot=(a,b)=>{let x=0;for(let i=0;i<a.length;i++)x+=a[i]*b[i];return x};
  function choose(scores,gram,limit,uniform=false){
    if(!(Number.isFinite(limit)&&limit>=0&&limit<=1&&scores.length===gram.length&&scores.every(s=>Number.isFinite(s)&&s>=0&&s<=1)&&gram.every(r=>r.length===scores.length&&r.every(Number.isFinite))))throw Error('budget');
    const n=scores.length,order=scores.map((_,i)=>i).sort((i,j)=>scores[j]-scores[i]||i-j);
    const levels=uniform?[1]:[...new Set(order.map(i=>scores[i]))];
    const energy=w=>Math.max(0,w.reduce((s,x,i)=>s+x*dot(gram[i],w),0));
    let w=scores.map(()=>0),j=-1;
    for(let k=0;k<levels.length;k++){
      const v=scores.map(s=>+(uniform||s>=levels[k]));
      if(energy(v)<=limit){j=k;w=v}
    }
    let fraction=1;
    if(j+1<levels.length){
      const next=scores.map(s=>+(uniform||s===levels[j+1]));
      const blend=x=>w.map((v,i)=>v+x*next[i]);
      let lo=0,hi=1;
      for(let k=0;k<50;k++){const m=(lo+hi)/2;if(energy(blend(m))<=limit)lo=m;else hi=m}
      w=blend(lo);fraction=lo
    }
    return {w,energy:energy(w),cutoff:!n||uniform?null:levels[Math.min(j+1,levels.length-1)],fraction,limit}
  }
  function model(rows,fs,fit,labels){
    if(!(fs>60&&rows.length&&rows[0].length>=2*fs&&labels.length===fit.components.length))throw Error('samples');
    const eligible=labels.map((v,i)=>v?.flag&&v.score>=.8&&fit.components[i].converged&&!fit.highLeverage?i:-1).filter(i=>i>=0);
    const scores=eligible.map(i=>labels[i].score);
    const filter=x=>S.filterRows(x,fs,{hp:8,lp:30});
    const power=sumsq(filter(rows.map(r=>Float64Array.from(r))));
    if(!(power>1e-14&&Number.isFinite(power)))throw Error('power');
    const ics=eligible.map(i=>fit.components[i]);
    const y=ics.map(ic=>filter([F.project(rows,ic,fit.centers)])[0]);
    const gram=ics.map((a,i)=>ics.map((b,j)=>dot(a.map,b.map)*dot(y[i],y[j])/power));
    const expand=w=>{const v=Array(labels.length).fill(0);eligible.forEach((i,j)=>v[i]=w[j]);return v};
    function adapt(limit=.01,uniform=false){
      const res=choose(scores,gram,limit,uniform);return {...res,weights:expand(res.w)}
    }
    function fixed(t=.8,eye=false){
      const w=eligible.map((i,j)=>+(scores[j]>=t&&(!eye||labels[i].top==='Eye')));
      return {weights:expand(w),energy:Math.max(0,w.reduce((s,x,i)=>s+x*dot(gram[i],w),0))}
    }
    return {eligible,gram,scores,adapt,fixed,power}
  }
  function methods(m){
    return {keep:m.fixed(2),all:m.fixed(),eye:m.fixed(.8,true),strict:m.fixed(.95),adaptive:m.adapt(),uniform:m.adapt(.01,true),tight:m.adapt(.001),loose:m.adapt(.05)}
  }
  return {choose,model,methods}
}
if(typeof module!=='undefined')module.exports=createBudget;

