'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../docs/scopes.js'),S=require('../docs/signal.js');
const near=(x,y,tol=1e-8)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<tol,x+' vs '+y);
const tone=(fs,hz,deg=0,amp=10,n=fs*4)=>Float64Array.from({length:n},(_,i)=>
  65+amp*Math.cos(2*Math.PI*(i*hz/fs+deg/360)));

test('calibrated Hann density, integrated RMS, centroid and signed A minus B phase',()=>{
  const x=tone(256,10,30,12),y=tone(256,10,-30,5),a=x.slice();
  const d=M.analyze([x,y],256),r=M.read(d,1);
  assert.deepEqual(x,a);
  near(r.correlation,.5);near(r.phase,60);
  near(r.levels[0][2],12/Math.SQRT2);near(r.levels[1][2],5/Math.SQRT2);
  near(r.peak[0],10);near(r.centroid[1],10);
  const ref=S.spectrum(x.slice(0,512),256);
  for(let k=d.low;k<d.freq.length;k++)near(r.p[0][k],ref.p[k]);
  near(M.read(M.analyze([y,x],256),1).phase,-60);
  near(M.read(M.analyze([x,x.map(v=>-v)],256),1).correlation,-1);
});
test('selected frequency band and invalid phase support',()=>{
  const a=tone(256,6),b=tone(256,6,90);
  near(M.read(M.analyze([a,b],256,{band:1}),0).phase,-90);
  assert.equal(M.read(M.analyze([a,b],256),0).phase,null);
  const x=tone(16,3),r=M.read(M.analyze([x,x],16),1);
  assert.deepEqual(r.levels[0].slice(2),[null,null,null]);
  assert.equal(r.phase,null);near(r.levels[0][0],10/Math.SQRT2);
  const z=Array(512).fill(7),f=M.read(M.analyze([z,z],256),0);
  assert.deepEqual([f.phase,f.correlation,...f.centroid,...f.peak],Array(6).fill(null));
  assert.equal(f.levels[0][2],0);
});
test('peak hold and mean use only frames up to the cursor and survive backward seeks',()=>{
  const x=tone(256,10),y=x.map((v,i)=>v*(i<512?1:2)),d=M.analyze([y,x],256);
  const k=20,values=d.frames.map(f=>f.p[0][k]);
  for(const t of [0,1.2,2,4,2,1]){
    const f=M.read(d,t),seen=values.slice(0,f.index+1);
    near(f.hold[k],Math.max(...seen));near(f.mean[k],seen.reduce((a,b)=>a+b)/seen.length);
    assert.equal(f.time,d.times[f.index]);
  }
  assert.ok(M.read(d,4).hold[k]>M.read(d,1).hold[k]*3.9);
});
test('bounded frame count, different lengths, odd and noninteger sampling clocks',()=>{
  for(const fs of [16,19.2,127,250.1,256,4096]){
    const hz=fs<30?3:10,n=Math.round(fs*2),x=tone(fs,hz,0,10,n+8),y=x.slice(0,n);
    const d=M.analyze([x,y],fs);
    assert.equal(d.duration,n/fs);assert.equal(d.frames.length,1);
    assert.equal(M.read(d,-5).t,0);assert.equal(M.read(d,98).t,n/fs);
    near(M.read(d,0).correlation,1);
    assert.ok(d.frames[0].levels[0][0]!=null);
    assert.ok(d.freq.at(-1)<Math.min(45,fs/2));
  }
  const x=tone(256,10,0,5,256*62),d=M.analyze([x,x],256);
  assert.equal(d.duration,60);assert.equal(d.frames.length,241);
  assert.equal(d.times[0],1);assert.equal(d.times.at(-1),59);
});
test('nonfinite samples, invalid rates, channel counts and band indices',()=>{
  const x=tone(256,10),y=x.slice();y[6]=NaN;
  for(const a of [[],[x],[[1],[2]],[x,y]])assert.throws(()=>M.analyze(a,256),RangeError);
  for(const fs of [NaN,15,4097])assert.throws(()=>M.analyze([x,x],fs),RangeError);
  assert.throws(()=>M.analyze([x,x],256,{band:5}),RangeError);
});
test('all nine bilingual renderers use finite coordinates, including quiet and short rows',()=>{
  const seen=[];
  const noop=(...args)=>{
    for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v));
  };
  const c=new Proxy({
    fillText:(s,...args)=>{seen.push(s);noop(...args)},
    createLinearGradient:(...args)=>{noop(...args);return {addColorStop:noop}}
  },{get:(obj,key)=>obj[key]??noop});
  const x=tone(256,10),z=new Float64Array(64);
  const data=[M.analyze([x,x],256),M.analyze([z,z],16),M.analyze([z.slice(0,4),z],4096)];
  assert.equal(M.modes.length,9);
  for(const m of M.modes){
    assert.notEqual(M.title(m,(z,e)=>e),M.title(m,(z,e)=>z));
    for(const d of data)for(const t of [0,d.duration]){
      for(const w of [230,450]){
        seen.length=0;
        const r=M.paint({c,w,h:185},m,t,d,(z,e)=>w>300?e:z);
        assert.equal(r.t,t);assert.ok(seen.length);
      }
    }
  }
});
