'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const dir=fs.existsSync(path.join(__dirname,'../docs/tracks.js'))?'../docs/':'../dist/';
const file=n=>path.join(__dirname,dir,n);
const S=require(dir+'signal.js'),M=require(dir+'tracks.js')(S),R=require(dir+'reader.js');
const tau=2*Math.PI;
const make=(seed='a',rate=256,f=t=>Math.cos(tau*10*t),seconds=12)=>({
  key:seed.repeat(64),kind:'EEG',name:'O1',fs:rate,duration:seconds,
  x:Float32Array.from({length:rate*seconds},(_,i)=>f(i/rate))
});
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);

test('V81 reorder, duplicate, remove and reselect by stable ID',()=>{
  const p=M.create(),s=make();
  const [a,b,c]=Array.from({length:8},()=>M.add(p,s,'Occipital'));
  p.pair=[c.id,a.id];a.gain=.55;a.offset=.34;
  const t=M.duplicate(p,a.id);
  assert.equal(p.rows[1],t);assert.notEqual(t.id,a.id);
  assert.equal(t.gain,a.gain);t.gain=2;assert.equal(a.gain,.55);
  M.move(p,a.id,7);assert.equal(p.rows[7],a);assert.deepEqual(p.pair,[c.id,a.id]);
  M.remove(p,c.id);assert.deepEqual(p.pair,[a.id,t.id]);assert.equal(p.rows.length,8);
  M.remove(p,b.id);assert.deepEqual(M.project(p),p)
});
test('V81 128 tracks share a source, the 129th leaves the project untouched',()=>{
  const p=M.create(),s=make();
  for(let i=0;i<128;i++)M.add(p,s);
  const snapshot=M.project(p);
  assert.equal(new Set(p.rows.map(t=>t.id)).size,128);
  assert.throws(()=>M.duplicate(p,1),/limit/);
  assert.deepEqual(p,snapshot);assert.equal(M.mix(p,()=>s.x,0,1)[0],128)
});
test('V81 timeline supports fractional, signed event alignment, looping and end clamp',()=>{
  const p=M.create(),a=M.add(p,make()),b=M.add(p,make('b'));
  assert.throws(()=>M.align(p,a,b),/cue/);
  a.cue=.711;b.cue=1.56;a.offset=.1;M.align(p,a,b);
  close(b.offset,-.749);close(a.cue+a.offset,b.cue+b.offset);
  close(M.advance(11.95,.1,12,true),.05);close(M.advance(11.95,.1,12,false),12);
  p.time=12.1;M.remove(p,a.id);close(p.time,M.length(p))
});
test('V81 settings survive JSON while raw samples, paths and handles stay out',()=>{
  const p=M.create(),s=make(),a=M.add(p,s,'Case B'),b=M.duplicate(p,a.id);
  p.pair=[b.id,a.id];p.time=7;p.rate=.5;p.span=5;p.view=3;p.loop=true;
  p.markers.push({label:'cue',time:6});p.level=1;p.slow=4;p.fast=32;
  a.cue=2;a.filter='alpha';a.gain=.8;a.solo=true;
  const safe=M.project({...p,rows:[{...a,x:s.x,blob:true,path:'secret',events:[1]},b],data:s.x});
  assert.deepEqual(M.project(JSON.parse(JSON.stringify(safe))),p);
  assert.ok(JSON.stringify(safe).length<1500);
  assert.ok(!M.matches(a,undefined)&&!M.matches(a,make('b'))&&M.matches(a,s));
  assert.ok(!M.matches(a,{...s,fs:128})&&!M.matches(a,{...s,duration:9}))
});
test('V81 rejects invalid projects and media settings',()=>{
  const p=M.create(),a=M.add(p,make());
  for(const patch of [{gain:NaN},{offset:-12},{name:' '},{filter:'toString'},{source:'same.wav'},
      {kind:'Video',fs:0,gain:2},{kind:'Audio',filter:'alpha'},{cue:16},{mute:'no'}])
    assert.throws(()=>M.project({...p,rows:[{...a,...patch}]}),/project/);
  for(const patch of [{format:'v75'},{pair:[222]},{rows:[a,a]},{slow:-1},{markers:[{time:NaN,label:'a'}]}])
    assert.throws(()=>M.project({...p,...patch}),/project/)
});
test('V81 channel replacement invalidates obsolete filters, offsets, cues and video pairs',()=>{
  const p=M.create(),t=M.add(p,make()),u=M.add(p,make('b')),v=M.add(p,make('c'));
  Object.assign(t,{filter:'line60',cue:5,gain:2,offset:-6});
  M.assign(t,{name:'run.mp4',key:'d'.repeat(64),kind:'Video',fs:0,duration:4});M.repair(p);
  assert.deepEqual([t.filter,t.gain,t.cue,t.offset],['raw',1,null,0]);
  assert.deepEqual(p.pair,[u.id,v.id]);assert.deepEqual(M.project(p),p)
});
test('V81 preview gates affect only the rendered mix, with zero fill beyond clips',()=>{
  const p=M.create(),s=make('a',256,()=>1),a=M.add(p,s),b=M.duplicate(p,a.id);
  b.offset=.5;b.gain=.25;a.gain=2;a.solo=true;
  const render=()=>M.mix(p,()=>s.x,0,13);
  assert.equal(render()[150],2);
  b.solo=true;assert.equal(render()[150],2.25);a.mute=true;
  const mixed=render();assert.equal(mixed[127],0);assert.equal(mixed[128],.25);assert.equal(mixed[3200],0);
  b.mute=true;assert.throws(render,/source/);assert.throws(()=>M.mix(p,()=>s.x,0,121),/zoom/);
  assert.equal(M.overlap(a,b,s.x,s.x,0,10).r,null)
});
test('V81 same-rate right edge stays finite with fractional sample placements',()=>{
  const s=make(),p=M.create(),t=M.add(p,s);
  for(const offset of [.1,.35,.125,.00000000001,-.1345]){
    t.offset=offset;
    const m=M.mix(p,()=>s.x,0,13);assert.equal(m.length,3328);assert.ok(m.every(Number.isFinite))
  }
});
test('V81 common grid respects offsets and mixed clocks and rejects disjoint clips',()=>{
  const delta=.2135,s=make('a',250),z=make('b',128,t=>Math.cos(tau*10*(t+delta)));
  const p=M.create(),a=M.add(p,s),b=M.add(p,z);b.offset=delta;a.gain=0;b.mute=true;
  const r=M.overlap(a,b,s.x,z.x,0,12);
  assert.equal(r.fs,128);assert.equal(r.from,delta);assert.equal(r.left.length,r.right.length);assert.ok(r.r>.9999);
  assert.throws(()=>M.overlap(a,b,s.x,null,0,8),/source/);
  b.offset=12;assert.throws(()=>M.overlap(a,b,s.x,z.x,0,20),/overlap/);
  assert.throws(()=>M.overlap(a,a,s.x,s.x,0,3),/source/)
});
test('V81 resampling rejects an out-of-band tone before decimation',()=>{
  const u=make('a',256,t=>Math.sin(tau*92*t));
  const z=M.sample(u.x,256,0,12*128,128);
  assert.ok(z.slice(20,-20).every(y=>Math.abs(y)<.002))
});
test('V81 filtering is independent per track and leaves the original samples intact',()=>{
  const p=M.create(),s=make(),copy=s.x.slice(),t=M.add(p,s);t.filter='alpha';
  const filtered=M.trace(t,s);assert.equal(filtered.length,copy.length);assert.deepEqual(s.x,copy);
  assert.ok(filtered.every(Number.isFinite));assert.notEqual(filtered,s.x);
  assert.equal(M.allowed({kind:'ECG',fs:100},'line50'),false)
});
test('V81 CSV loads EEG, EMG, ECG and PPG with header-specific scaling',()=>{
  const csv=['time,O1,EMG (mV),ECG (V),PPG (uV)',...Array.from({length:384},(_,i)=>[i/128,1,2,.003,4].join(','))].join('\n');
  const src=R.csv(R.rows(csv),256,'uV','tracks');
  assert.deepEqual(src.map(s=>s.name),['O1','EMG','ECG','PPG']);
  assert.deepEqual(src.map(s=>s.slice(0,1)[0]),[1,2000,3000,4]);
  assert.ok(src.every(s=>s.fs===128&&s.count===384))
});
test('V81 preserves the two-deck entry and loads the track model before app startup',()=>{
  const read=n=>fs.readFileSync(file(n),'utf8'),html=read('index.html');
  assert.ok(html.includes('tracks.js')&&html.indexOf('tracks.js')<html.indexOf('tracks-ui.js')&&html.indexOf('tracks-ui.js')<html.indexOf('app.js'));
  assert.match(read('dj.js'),/function readDecks/);assert.match(read('desk.js'),/createTrackStudio/);
  assert.match(read('tracks-ui.js'),/location.hash==='#tracks'/)
});
