'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../docs/compare.js'),C=require('../docs/cebra.js');
const near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<e,a+' '+b);
const last=g=>{let s;while(!(s=g.next()).done);return s.value};
// Class changes which channels share a rhythm. Channel powers stay equal.
function trials(n,{effect=1,seed=5}={}){
  const r=C.rng(seed),gauss=()=>Math.sqrt(-2*Math.log(r()+1e-12))*Math.cos(2*Math.PI*r());
  const labels=Array.from({length:n},(_,i)=>i%2?'b':'a');
  return {labels,segments:labels.map(l=>{
    const rows=Array.from({length:4},()=>new Float64Array(200));
    for(let t=0;t<200;t++){const s=gauss(),sign=l==='a'?1:-1;for(let c=0;c<4;c++)rows[c][t]=gauss()+(c<2?effect*s*(c?sign:1):0)}
    return {rows};
  })};
}
test('Eigenvectors rebuild the matrix, and the Riemannian mean of a commuting pair is geometric',()=>{
  const A=[[4,1,0],[1,3,.5],[0,.5,2]],{values,vectors}=M.eigen(A);
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)near(values.reduce((s,l,k)=>s+l*vectors[k][i]*vectors[k][j],0),A[i][j]);
  const G=M.riemannMean([[[1,0],[0,4]],[[9,0],[0,16]]]);near(G[0][0],3,1e-7);near(G[1][1],8,1e-7);near(G[0][1],0,1e-7);
});
test('Tangent vectors average to zero at the mean and distances ignore channel mixing',()=>{
  const {segments}=trials(10),c=segments.map(s=>M.covariance(s.rows)),G=M.riemannMean(c),t=M.tangent(c,G);
  for(let j=0;j<t[0].length;j++)near(t.reduce((s,v)=>s+v[j],0),0,1e-7);
  const W=[[1,.5,0,0],[0,2,0,1],[.3,0,1,0],[0,0,-.4,1.5]],mixed=segments.map(s=>M.covariance(W.map(w=>s.rows[0].map((_,q)=>w.reduce((a,v,k)=>a+v*s.rows[k][q],0)))));
  const u=M.tangent(mixed,M.riemannMean(mixed)),norm=v=>Math.hypot(...v);t.forEach((v,i)=>near(norm(v),norm(u[i]),1e-6));
});
test('Folds hold out every trial once, in consecutive blocks within a class',()=>{
  const code=Array.from({length:23},(_,i)=>i%2),b=M.blocks(code,5);
  assert.deepEqual(b.flat().sort((x,y)=>x-y),code.map((_,i)=>i));
  for(const f of b)for(const c of [0,1]){const v=f.filter(i=>code[i]===c);assert.ok(v.length>=2);v.slice(1).forEach((x,i)=>assert.equal(x-v[i],2))}
});
test('Tangent space finds a pure covariance effect that band power cannot see',()=>{
  const {segments,labels}=trials(80),r=last(M.evaluate(segments,labels,{methods:['power','tangent'],reps:99})).results;
  assert.ok(r[1].accuracy>.95&&r[1].p<=.01,String(r[1].accuracy));assert.ok(r[0].accuracy<.7,String(r[0].accuracy));
  assert.equal(r[1].confusion.flat().reduce((a,b)=>a+b),80);assert.equal(r[1].predictions.length,80);
});
test('Every representation stays near chance without a class effect',()=>{
  const {segments,labels}=trials(80,{effect:0,seed:12}),r=last(M.evaluate(segments,labels,{reps:99,steps:10,units:4,batch:32})).results;
  assert.equal(r.length,6);for(const v of r)assert.ok(v.accuracy>.25&&v.accuracy<.72,v.method+v.accuracy);
});
test('Held-out trials cannot influence what is fitted on the training trials',()=>{
  const {segments,labels}=trials(30),folds=[[24,25,26,27,28,29]],opt={folds,reps:9,steps:4,units:4,batch:16};
  const a=last(M.evaluate(segments,labels,opt)).results;
  const changed=segments.map((s,i)=>i<24?s:{rows:s.rows.map((x,c)=>x.map(v=>v*(3+c)))}),b=last(M.evaluate(changed,labels,opt)).results;
  a.forEach((v,k)=>{for(let i=0;i<24;i++)assert.deepEqual(v.view.points[i],b[k].view.points[i],v.method)});
});
test('Average reference, silent channels, one class and too few trials are handled',()=>{
  const {segments,labels}=trials(20);
  for(const s of segments){for(let t=0;t<200;t++){const m=s.rows.reduce((a,x)=>a+x[t]/4,0);for(const x of s.rows)x[t]-=m}s.rows.push(new Float64Array(200))}
  for(const r of last(M.evaluate(segments,labels,{reps:9,steps:3,units:4,batch:16})).results)assert.ok(r.view.points.flat().every(Number.isFinite),r.method);
  assert.throws(()=>last(M.evaluate(segments,labels.map(()=>'a'))),/classes/);
  assert.throws(()=>last(M.evaluate(segments.slice(0,6),labels.slice(0,6))),/trials/);
});
