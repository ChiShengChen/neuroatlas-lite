'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const A=require('../docs/align.js'),M=require('../docs/compare.js'),C=require('../docs/cebra.js');
const near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<e,a+' '+b);
const last=g=>{let s;while(!(s=g.next()).done);return s.value};
const get=(r,m)=>r.rows.find(v=>v.method===m);
const random=seed=>{const r=C.rng(seed);return ()=>Math.sqrt(-2*Math.log(r()+1e-12))*Math.cos(2*Math.PI*r())};
test('Recentring moves the Riemannian mean, and EA the arithmetic mean, to the identity',()=>{
  const covs=A.demo(1,24)[0].covs;
  const R=M.riemannMean(covs.map(c=>A.wrap(A.isqrt(M.riemannMean(covs)),c))),E=A.average(covs.map(c=>A.wrap(A.isqrt(A.average(covs)),c)));
  for(const G of [R,E])G.forEach((r,i)=>r.forEach((v,j)=>near(v,+(i===j),1e-7)));
});
test('Rotation recovers a planted rotation of the class means',()=>{
  const g=random(4),n=5,sym=()=>{const B=Array.from({length:n},()=>Float64Array.from({length:n},()=>.3*g()));return B.map((r,i)=>r.map((v,j)=>v+B[j][i]))};
  const means=Array.from({length:4},()=>A.power(sym(),Math.exp)),skew=M.eigen(sym()).vectors;
  if(Math.sign(skew[0][0])<0)skew[0]=skew[0].map(v=>-v);
  // Small planted rotation: Cayley-like step from the identity, orthonormalized by the eigenbasis of I + S'S.
  const S=sym().map((r,i,B)=>r.map((v,j)=>i<j?.4*v:i>j?-.4*B[j][i]:0)),I=S.map((r,i)=>r.map((v,j)=>v+(i===j?1:0)));
  const W=A.isqrt(I.map(a=>I.map(b=>a.reduce((s,v,k)=>s+v*b[k],0)))),Q=W.map(w=>I[0].map((_,j)=>w.reduce((s,v,k)=>s+v*I[k][j],0)));
  const out=A.rotation(means,means.map(m=>A.wrap(Q,m)));
  assert.ok(out.start>.1);assert.ok(out.loss<1e-6,String(out.loss));
  out.U.forEach((a,i)=>out.U.forEach((b,j)=>near(a.reduce((s,v,k)=>s+v*b[k],0),+(i===j),1e-9)));
});
test('Ridge gives the same predictions in primal and dual form',()=>{
  const g=random(9),X=Array.from({length:14},(_,i)=>Array.from({length:13},(_,j)=>g()+(j===i%3?2:0))),y=X.map((_,i)=>i%3),Y=Array.from({length:30},()=>X[0].map(g));
  // A constant extra column changes no centred feature and switches the solver.
  const wide=v=>v.map(r=>[...r,1,1,1]);assert.deepEqual(A.classify(X,y,Y,3),A.classify(wide(X),y,wide(Y),3));
});
test('Sign-flip test is exact',()=>{
  near(A.paired([1,2,3,4,5,6],[0,0,0,0,0,0]),2/64);near(A.paired([1,-1],[0,0]),1);assert.equal(A.paired([1],[0]),null);
});
test('Alignment helps on planted sensor mixing, and results never score calibration trials',()=>{
  const D=A.demo(),out=last(A.evaluate(D,{calibration:24,reps:99})),sum=Object.fromEntries(A.summarize(out.results).map(s=>[s.method,s]));
  assert.ok(sum.ra.accuracy>sum.none.accuracy+.08);assert.ok(sum.rpa.accuracy>sum.ra.accuracy+.08);
  for(const r of out.results){assert.equal(r.tested,56);assert.equal(r.trials[0],24);assert.equal(r.rows.length,7)}
});
test('Scores of the held-out person do not depend on later trials, other than those scored',()=>{
  const D=A.demo(3,60),run=d=>last(A.evaluate(d,{calibration:24,reps:9,targets:[0]})).results[0],a=run(D);
  // Drop the last 12 target trials. Earlier predictions must stay identical.
  const cut=[{...D[0],covs:D[0].covs.slice(0,48),labels:D[0].labels.slice(0,48)},...D.slice(1)],b=run(cut);
  for(const m of A.METHODS)assert.deepEqual(get(a,m).predictions.slice(0,24),get(b,m).predictions,m);
});
test('Target labels change only the methods that declare them',()=>{
  const D=A.demo(3,60),turn={'left hand':'right hand','right hand':'feet',feet:'tongue',tongue:'left hand'};
  const fake=[{...D[0],labels:D[0].labels.map((l,i)=>i<24?turn[l]:l)},...D.slice(1)],run=d=>last(A.evaluate(d,{calibration:24,reps:9,targets:[0]})),a=run(D),b=run(fake);
  for(const m of A.METHODS)(A.LABELLED.includes(m)?assert.notDeepEqual:assert.deepEqual)(...[a,b].map(o=>get(o.results[0],m).predictions.map(c=>o.classes[c])));
});
test('Files of one person never train each other, and summaries count people',()=>{
  const D=A.demo(3,48),twin={...D[0],name:'again'},out=last(A.evaluate([...D,twin],{calibration:16,reps:9})),solo=last(A.evaluate(D,{calibration:16,reps:9}));
  assert.deepEqual(get(out.results[0],'ra').predictions,get(solo.results[0],'ra').predictions);
  assert.equal(A.summarize(out.results)[0].people,3);
  assert.throws(()=>last(A.evaluate([D[0],twin],{calibration:16})),/subjects/);
  assert.throws(()=>last(A.evaluate(D,{calibration:45})),/calibration/);
});
test('Average-referenced data work, and random labels stay near chance',()=>{
  const g=random(31),n=6,D=A.demo(4,80).map(d=>({...d,labels:d.labels.map(()=>g()>0?'a':'b'),covs:d.covs.map(c=>{const P=Array.from({length:8},(_,i)=>Float64Array.from({length:8},(_,j)=>(i===j?1:0)-1/8));return A.wrap(P,c)})}));
  const out=last(A.evaluate(D,{calibration:24,reps:9}));
  for(const s of A.summarize(out.results))assert.ok(s.accuracy>.35&&s.accuracy<.65,s.method+s.accuracy);
});
