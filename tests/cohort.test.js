'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../docs/reader.js'),S=require('../docs/signal.js'),C=require('../docs/cohort.js')(R,S);
function sample(n=400){
  const x=Float32Array.from({length:n},(_,j)=>j);
  return {fs:100,names:['Pz'],count:n,events:[{label:'A',time:1},{label:'A',time:2},{label:'A',time:0},{label:'A',time:3,exclude:true}],slice:(a,b)=>[x.slice(a,b)]}
}
function f(name,body,dir='root'){
  return {name,webkitRelativePath:dir+'/'+name,arrayBuffer:async()=>typeof body==='string'?new TextEncoder().encode(body).buffer:body}
}
test('channel alerts distinguish flat lines, gain, imported flags and missing coordinates',()=>{
  const v=sample().slice(0,400)[0],z=new Float32Array(400);
  const q=C.quality(['C3','C4','Cz','Fz','Pz','auxXX'],[v,v,v,v.map(x=>x*10),z,v],['C3']);
  assert.deepEqual(q.map(x=>x.reasons),[['bids'],[],[],['scale'],['flat'],[]]);assert.equal(q[5].near,null);
  assert.equal(C.corr(v,v.map(x=>-x)),-1)
});
test('ERP uses rounded stimulus samples, excludes marks, reports edge loss, no endpoint overlap',()=>{
  const ep=C.epochs(sample(),0,'A');assert.equal(ep.dropped,1);
  assert.deepEqual(ep.ids,[100,200]);assert.equal(ep.avg[20],10.5);
  assert.equal(ep.times.at(-1),.79);assert.equal(ep.amplitude,55.5);
  assert.equal(C.epochs(sample(),0,'A',.2,.8,.4).amplitude,55.5);
  assert.throws(()=>C.epochs(sample(),0,'none'),/noEpochs/)
});
test('30 s summaries cover the whole file once, merge short tails, honor cancellation',async()=>{
  const rec=sample(6100),a=await C.summarize(rec),b=await C.summarize(rec,true);
  assert.deepEqual([a.seconds,a.parts,b.seconds,b.parts],[30,1,61,2]);
  assert.equal(b.channels[0].abs.length,5);assert(b.power.every(Number.isFinite));
  await assert.rejects(()=>C.summarize(rec,true,()=>true),/cancel/)
});
test('BIDS pairs files in one folder only, ignores derivatives, extracts subject and task',()=>{
  const q='sub-a_task-P3_',name=q+'eeg.fdt',side=q+'events.tsv';
  const a=C.catalog([f('dataset_description.json'),f(name),f(side,'wrong','other'),f(side,'right'),f(name,'','root/derivatives'),f('participants.tsv')]);
  assert.equal(a.length,1);assert.equal(a[0].subject,'a');assert.equal(a[0].condition,'P3');
  assert.equal(a[0].events.webkitRelativePath,'root/'+side);
  assert.equal(C.catalog([f('S043R07.edf')])[0].subject,'043')
});
test('continuous FDT uses the sidecars, units, event codes, channel types and hashes',async()=>{
  const q='sub-a_task-P3_',data=Float32Array.from({length:800},(_,j)=>j%2?4:2);
  const a=[f(q+'eeg.fdt',data.buffer),f(q+'channels.tsv','name\ttype\tunits\tstatus\nPz\tEEG\tmV\tbad\nAux\tEOG\tuV\tgood\n'),
    f(q+'events.tsv','onset\tduration\ttrial_type\tvalue\n1.5\t0.2\tstimulus\t11\n-1\t0\tout\t2\n'),
    f(q+'eeg.json','{"SamplingFrequency":100,"RecordingType":"continuous"}')];
  const rec=await C.open(C.catalog(a)[0]);assert.deepEqual(rec.names,['Pz']);assert.deepEqual(rec.bad,['Pz']);
  assert.equal(rec.events.length,1);assert.equal(rec.events[0].code,'11');assert.equal(rec.slice(0,4,0)[0][2],2000);
  assert.equal(rec.inputs.length,4);if(globalThis.crypto?.subtle)assert.equal(rec.digest.length,64);
  await assert.rejects(()=>C.open(C.catalog(a.slice(0,3))[0]),/format/);
  a[3]=f(q+'eeg.json','{"SamplingFrequency":100,"RecordingType":"epoched"}');
  await assert.rejects(()=>C.open(C.catalog(a)[0]),/format/)
});
test('BrainVision conversion is little endian with one-based event positions',()=>{
  const hdr='DataFormat=BINARY\nDataOrientation=MULTIPLEXED\nBinaryFormat=INT_16\nNumberOfChannels=2\nSamplingInterval=10000\nCh1=Pz,,0.1,µV\nCh2=EOG,,1,µV';
  const data=new Int16Array(800).fill(-10);
  const x=C.brainVision(hdr,data.buffer,'Mk1=New Segment,,1,1,0\nMk2=Stimulus,S  1,101,10,0');
  assert.deepEqual(x.names,['Pz']);assert.equal(x.events[0].time,1);assert.equal(x.slice(0,1)[0][0],-1);
  assert.throws(()=>C.brainVision(hdr.replace('MULTIPLEXED','VECTORIZED'),data.buffer,''),/format/);
  assert.throws(()=>C.brainVision(hdr,data.buffer.slice(2),''),/format/)
});
