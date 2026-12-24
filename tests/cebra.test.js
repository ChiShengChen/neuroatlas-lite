'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../docs/cebra.js');
const Records=require('../docs/reader.js');
const noise=(r,c,n)=>Array.from({length:c},()=>Float64Array.from({length:n},()=>r()-.5));
test('Analytic gradients match central differences through skips and normalization',()=>{
  const r=C.rng(4),B=6,net=C.network(3,5,3,r),x=Float32Array.from({length:3*B*C.FIELD*3},()=>2*r()-1);
  const groups={ref:[0,1,2,0,1,2],neg:[0,0,1,1,2,2]};
  const f=()=>C.infonce(C.forward(net,x,3*B).z,B,3,.5,groups).loss;
  const p=C.forward(net,x,3*B),g=C.backward(net,p,C.infonce(p.z,B,3,.5,groups).dz,3*B);
  net.forEach((l,k)=>{for(const key of ['w','b'])for(const i of [0,l[key].length-1]){
    const v=l[key][i],h=.002;l[key][i]=v+h;const a=f();l[key][i]=v-h;const b=f();l[key][i]=v;
    assert.ok(Math.abs((a-b)/(2*h)-g[k][key][i])<1e-2,k+key+i);
  }});
});
test('Cross-trial option removes same-trial negatives and reports the reduced chance level',()=>{
  const z=new Float32Array(3*2*3);for(let i=0;i<6;i++)z[i*3]=1;
  assert.ok(Math.abs(C.infonce(z,2,3,1).loss-Math.log(2))<1e-9);
  const r=C.infonce(z,2,3,1,{ref:[0,1],neg:[0,1]});
  assert.equal(r.chance,0);assert.ok(Math.abs(r.loss)<1e-9);
  assert.throws(()=>C.infonce(z,2,3,1,{ref:[0,0],neg:[0,0]}),/negatives/);
});
test('Training is reproducible, keeps the unit sphere and finds slow structure but not white noise',()=>{
  const run=slow=>{
    const r=C.rng(8),seg=Array.from({length:12},()=>{
      const rows=noise(r,4,160);
      if(slow)for(const x of rows){let v=0;for(let i=0;i<x.length;i++)x[i]=v=.97*v+x[i]}
      return {rows};
    }),job=C.trainer(seg,{units:8,batch:64,steps:250,rate:3e-3,offset:8});
    const before=job.embed();while(job.step());return C.finish(job,null,before);
  };
  const a=run(true),b=run(true),w=run(false);
  assert.deepEqual(a.z,b.z);
  for(let i=0;i<a.group.length;i++)assert.ok(Math.abs(Math.hypot(a.z[3*i],a.z[3*i+1],a.z[3*i+2])-1)<1e-5);
  assert.ok(a.bits>.3,String(a.bits));assert.ok(w.bits<.08,String(w.bits));
});
test('Windows never cross a trial and flat or short input is handled',()=>{
  const r=C.rng(1),seg=[{rows:noise(r,2,30)},{rows:noise(r,2,40)}];seg.forEach(s=>s.rows[1].fill(5));
  const job=C.trainer(seg,{units:4,batch:8,steps:2,offset:4,fs:100});job.step();
  const e=job.embed();
  assert.equal(job.points,21+31);assert.equal(e.group.length,52);
  assert.equal(Math.max(...e.time.filter((_,i)=>e.group[i]===0)),.25);
  assert.ok(e.z.every(Number.isFinite));
  assert.throws(()=>C.trainer([{rows:noise(r,2,12)}],{offset:4}),/short/);
  assert.throws(()=>C.trainer([seg[0]],{offset:4,exclude:true}),/negatives/);
});
test('Neighbour readout separates planted clusters and rejects shuffled ones',()=>{
  const r=C.rng(2),group=[],z=[],labels=Array.from({length:24},(_,i)=>'ab'[i%2]);
  const fill=signal=>{z.length=group.length=0;labels.forEach((l,g)=>{for(let i=0;i<20;i++){
    const v=[(signal?(l==='a'?1:-1):0)+r()-.5,r()-.5,r()-.5],n=Math.hypot(...v);z.push(...v.map(x=>x/n));group.push(g)}})};
  fill(true);const good=C.readout({z,dims:3,group},labels);assert.ok(good.accuracy>.95&&good.p<.01);
  fill(false);const bad=C.readout({z,dims:3,group},labels);assert.ok(bad.accuracy<.65);
  assert.equal(C.readout({z,dims:3,group},labels.map(()=>'a')),null);
});
test('Synthetic motor imagery record is balanced and events fit inside it',()=>{
  const d=Records.miDemo(),n={};d.events.forEach(e=>n[e.label]=(n[e.label]||0)+1);
  assert.deepEqual(Object.values(n),[12,12,12,12]);
  assert.ok(d.events.every(e=>e.time+4<=d.duration));assert.ok(d.data.every(x=>x.every(Number.isFinite)));
});
