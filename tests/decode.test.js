'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const N=require('../docs/vision-net.js'),D=require('../docs/vision-decode.js'),S=require('../docs/vision-stream.js'),V=require('../docs/vision.js');
const study=require('../docs/vision-study.js'),ref=require('../docs/vision-reference.js');
const make=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const wave=i=>Float64Array.from({length:204},(_,j)=>Math.sin(.27*(i+1)*(j+1))+Math.cos(.39*(i+j+1)));
const rows=make(400,i=>({x:wave(i%200),pre:wave(i+1),t:i,y:i%200,half:i<200?0:1}));
const g=D.gram(V.unpack(ref.clip)),ids=make(200,i=>i);
const close=(x,y,d=1e-8)=>assert.ok(Math.abs(x-y)<d,x+' versus '+y);

test('V66 split uses only ordered, finite, complete, temporally disjoint trials',()=>{
 const data=D.split(rows);
 assert.equal(data.test.length,200);assert.equal(data.train.at(-1).y,199);
 assert.equal(D.split(rows,true).test[1].x,rows[201].pre);
 assert.throws(()=>D.split(rows.slice(1)),/epochs/);
 assert.throws(()=>D.split([{...rows[0],y:1},...rows.slice(1)]),/split/);
 for(const r of [{t:199.2},{half:2},{x:wave(5).fill(NaN)},{y:200}]){
   const bad=rows.slice();bad[200]={...bad[200],...r};assert.throws(()=>D.split(bad))
 }
});
test('EEGNet temporal, spatial, separable and readout gradients match central differences',()=>{
 const b=rows.slice(0,16),m=N.create(b);
 const loss=()=>{for(const p of m.pars)p.g.fill(0);return m.batch(b,true,0)};
 for(const p of m.pars){
  loss();const magnitudes=Array.from(p.g,Math.abs),j=magnitudes.indexOf(Math.max(...magnitudes));
  const v=p.w[j],target=p.g[j];assert.ok(Math.abs(target)>1e-6);
  p.w[j]=v+.00001;const high=loss();p.w[j]=v-.00001;const low=loss();p.w[j]=v;
  close(target,(high-low)/.00002,1e-6)
 }
});
test('EEGNet training is reproducible and inference does not update batch statistics',()=>{
 const b=rows.slice(0,68),m=N.create(b),n=N.create(b),before=m.pars[0].w.slice();
 D.finish(m.trainSteps(2));D.finish(n.trainSteps(2));
 assert.notDeepEqual(before,m.pars[0].w);
 const prediction=m.predict(wave(94));assert.equal(prediction.length,200);
 m.predict(wave(131));assert.deepEqual(m.predict(wave(94)),prediction);assert.deepEqual(n.predict(wave(94)),prediction)
});
test('matrix logarithm has the correct diagonal and is invariant to rescaling and offsets',()=>{
 const u=new Float64Array(204);u[0]=1;u[17]=-1;
 const v=D.logCov(u);close(v[0],Math.log(13));close(v[2],Math.log(.25));close(v[1],0);
 const x=wave(17),base=D.logCov(x),changed=D.logCov(x.map((a,i)=>6*a+i%17));
 assert.equal(base.length,153);base.forEach((a,i)=>close(a,changed[i]));
 assert.throws(()=>D.logCov(new Float64Array(204)),/flat/)
});
test('unseen-image fitting excludes held-out EEG templates, including centering',()=>{
 const templates=ids.map(i=>D.coarse(wave(i))),fit=ids.slice(0,12),test=ids.slice(12,20);
 const a=D.finish(D.contrast(templates,g,fit,test));
 const b=D.finish(D.contrast(templates.map((x,i)=>i<12?x:null),g,fit,test));
 assert.deepEqual(a.weights,b.weights);assert.equal(a.predict(templates[15]).length,8);
 assert.ok(a.loss<Math.log(fit.length));assert.equal(g.length,200);close(g[15][89],g[89][15]);close(g[89][89],1)
});
test('identity lookup and ties use fractional credit and stable display order',()=>{
 const t=D.rank([2,2,2,2,2,2],4);
 close(t.rank,3.5);close(t.one,1/6);close(t.five,5/6);
 assert.deepEqual(t.top,[0,1,2,3,4]);assert.throws(()=>D.rank([NaN],0));
 const r=D.finish(D.evaluate('cosine',D.split(rows),g));close(r.repeat.top1,1);close(r.single.top1,1)
});
test('public rankings are aggregate ID lists, with consistent target positions',()=>{
 for(const mode of D.modes){
   const set=study.group[mode];assert.equal(set.length,200);
   set.forEach((row,y)=>{
    const top=row.slice(0,5),rank=row[5];
    assert.equal(row.length,6);assert.equal(new Set(top).size,5);
    assert.ok(top.every(i=>Number.isInteger(i)&&i>=0&&i<200));assert.ok(rank>=1&&rank<=200);
    assert.equal(top.indexOf(y),rank<=5?rank-1:-1)
   })
 }
 close(study.mean.post.cosine.single.top1,ref.mean.single);
 close(study.mean.post.cosine.repeat.top1,ref.mean.within);close(study.mean.post.new40.top1,.064)
});
function packet(i,pulse=i===8){return [i,+pulse,...make(17,j=>j*i)].join(',')+'\r\n'}
test('stream framing waits until 180 ms, rejects targets as triggers and ignores later samples',()=>{
 let calls=0;
 const p=S.parser((x,sample)=>{
   calls++;assert.equal(sample,8);assert.equal(x.length,204);
   close(x[0],(0-8)*(14-3.5));close(x[203],(16-8)*(25-3.5))
 });
 for(const c of make(25,i=>packet(i)).join(''))p.feed(c);
 assert.equal(calls,0);const out=p.feed(packet(25));assert.equal(out.emitted,1);
 p.feed(packet(26));assert.equal(calls,1);
 assert.equal(p.feed(packet(27,16)).skipped,1)
});
test('missing samples, invalid rows, constant signals and overlong lines cannot yield a rank',()=>{
 for(const replacement of ['',packet(11).replace(',0,',',NaN,'),'x'.repeat(1200)+'\n']){
  const p=S.parser(()=>assert.fail());const out=p.feed(make(26,i=>i===11?replacement:packet(i)).join(''));assert.ok(out.skipped>0)
 }
 const p=S.parser(()=>assert.fail());p.feed(make(26,i=>[i,+(i===8),...Array(17).fill(10)].join(',')+'\n').join(''))
});
test('serial session only reads, cancels pending input and closes the port',async()=>{
 let release,closed=0,unlocked=0;
 const reader={read:()=>new Promise(r=>release=r),cancel:async()=>release({done:true}),releaseLock(){unlocked++}};
 const port={open:async o=>assert.equal(o.baudRate,230400),readable:{getReader:()=>reader},close:async()=>closed++};
 const s=S.session(port,()=>assert.fail()),running=s.run();
 await Promise.resolve();s.stop();await running;
 assert.equal(closed,1);assert.equal(unlocked,1)
});
