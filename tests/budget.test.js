'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const B=require('../docs/budget.js')();
test('handles empty sets, tied scores, cancellations, uniform shrinkage and malformed input',()=>{
  assert.deepEqual(B.choose([],[],.01).w,[]);
  assert.deepEqual(B.choose([.99,.82],[[2,-2],[-2,2]],0).w,[1,1]);
  for(const [s,uniform] of [[[.89,.89],false],[[.94,.81],true]]){
    const row=B.choose(s,[[1,0],[0,3]],.01,uniform);
    for(const a of row.w)assert.ok(Math.abs(a-.05)<1e-13)
  }
  assert.throws(()=>B.choose([.88],[[NaN]],1));
  assert.throws(()=>B.choose([.8],[[.3]],-1));
  assert.throws(()=>B.choose([.8],[],1));
});
test('budget is feasible and no larger score prefix is feasible, across 200 deterministic Gram matrices',()=>{
 let state=55;
 const uniform=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
 for(let t=0;t<200;t++){
  const vec=Array.from({length:t%7+1},()=>Array.from({length:6},()=>uniform()-.5));
  const s=vec.map(()=>.8+.01*Math.floor(uniform()*18));
  const matrix=vec.map(a=>vec.map(b=>a.reduce((q,v,j)=>q+v*b[j],0)));
  const b=uniform(),u=B.choose(s,matrix,b);
  const norm=w=>vec[0].reduce((q,_,j)=>q+vec.reduce((z,r,i)=>z+w[i]*r[j],0)**2,0);
  assert.ok(norm(u.w)<=b+1e-12);
  for(let i=0;i<s.length;i++){
   if(u.w[i]<1-1e-10)assert.ok(norm(s.map(v=>+(v>=s[i])))>=b-1e-12);
   s.forEach((q,j)=>{if(q>=s[i])assert.ok(u.w[j]>=u.w[i])})
  }
 }
});
