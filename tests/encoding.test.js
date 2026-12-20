const {test}=require('node:test'),assert=require('node:assert/strict'),R=require('../docs/reader.js');
const M=require('../docs/multimodal.js')(require('../docs/signal.js')),E=require('../docs/encoding.js')(M);
const near=(v,u,eps=1e-8)=>assert.ok(Math.abs(v-u)<eps,v+' vs '+u);
function signal(fs,seconds,fn){
 const x=Float32Array.from({length:fs*seconds},(_,i)=>fn(i/fs,i));
 return {fs,count:x.length,duration:seconds,offset:0,slice:(i,j)=>x.subarray(i,j)}
}
test('BIDS headers support words, events, quoted commas and instantaneous markers',()=>{
 const q=E.bids('onset\tduration\ttrial_type\tword\tstim_file\n3.772\t.562721\tword\tAlice\tpart1.wav\n4.29\t0\tword\twas\tpart1.wav');
 assert.equal(q[0].text,'Alice');assert.equal(q[1].point,true);assert.equal(q[0].start,3.772);
 assert.equal(E.bids('onset,duration,text\n.5,.2,"A, B"')[0].text,'A, B');
 for(const bad of ['onset,duration,word\n,1,x','onset,duration,text\n1,-1,x','a,b,c\n1,2,3'])assert.throws(()=>E.bids(bad))
});
test('robust drift on paired events excludes a bad timestamp and preserves signed residuals',()=>{
 const q=E.pairs('eeg_s,track_s,id\n0.5,0,A\n6.503,6,B\n12.506,12,C\n19.009,18,D\n24.512,24,E');
 const m=E.fitClock(q,.025);near(m.offset,.5);near(m.ppm,500);assert.equal(m.n,4);
 assert.equal(m.points[3].keep,false);near(m.points[3].residual,.5);
 assert.throws(()=>E.fitClock([q[0],q[0]]));assert.throws(()=>E.fitClock(q.slice(0,1)));
 assert.throws(()=>E.fitClock([q[0],{id:'x',x:2,y:5}]));
 assert.throws(()=>E.fitClock(q.slice(1,4),.001))
});
test('event labels must be unique on both clocks',()=>{
 const m=E.matching([{id:'x',t:3},{id:'y',t:6},{id:'y',t:7},{id:'z',t:8}],[{id:'y',t:4},{id:'x',t:1}]);
 assert.deepEqual(m,[{id:'x',x:1,y:3}])
});
test('sample clocks and pulse pairing respect first rising edges and count mismatch',()=>{
 const a=signal(200,21,t=>+((t+.5)%5<.05)),b=signal(500,21,t=>+((t+1)%5<.05));
 const r=E.fitClock(E.edgePairs(a,b,.5,.5));near(r.offset,.5);near(r.ppm,0);
 assert.throws(()=>E.edgePairs(a,signal(500,4,()=>0),.5,.5),/pulseCount/);
 const x=R.csv(R.rows('time_ms,O1,Sync\n'+Array.from({length:250},(_,i)=>[10*i,i,i>7?5:0].join(',')).join('\n')),100,'mV');
 assert.deepEqual(x.names,['O1']);assert.deepEqual(E.edges(x.sync[0],1),[.08])
});
test('video runs at reciprocal clock slope and is not visible across missing data',()=>{
 const v={duration:10,offset:2,ppm:500};
 near(E.videoState(v,3.0005).position,1);near(E.videoState(v,3).rate,1/1.0005);
 assert.ok(!E.videoState(v,1.999).live);assert.ok(E.videoState(v,2).live);assert.ok(!E.videoState(v,12.006).live)
});
test('regular features retain initial offset, timestamps and blank gaps',()=>{
 const s=E.feature('time_ms,value\n500,2\n510,1\n520,5','music');
 near(s.offset,.5);near(s.fs,100);assert.equal(s.feature,true);assert.equal(M.range(s,0,.5),null);
 assert.throws(()=>E.feature('time_s,value\n0,2\n0.01,3\n.03,1','bad'));
 assert.throws(()=>E.feature('time_s,value\n0,2\n.01,\n.02,3','bad'))
});
test('lagged ridge recovers a four-bin delay with a strictly separate holdout',()=>{
 let seed=37;const x=Float64Array.from({length:3200},()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-.5);
 const y=x.map((_,i)=>3+5*(x[i-4]||0)),input={stim:x,target:y,hz:32,a:0},f=E.encode(input);
 assert.equal(f.weights.indexOf(Math.max(...f.weights)),4);
 assert.ok(f.r>.99&&f.r2>.95&&Math.abs(f.shifted)<.15);
 assert.equal(f.start-f.split,16);
 y.fill(1,f.split,f.split+600);x.fill(-20,f.split,f.split+700);
 const g=E.encode(input);
 assert.deepEqual(g.weights,f.weights);assert.equal(f.mu,g.mu);assert.notEqual(g.r,f.r)
});
test('text and audio features use the same physical bins without inventing missing data',()=>{
 const e=signal(256,60,t=>Math.sin(8*t)),s=signal(44100,21,t=>Math.sin(440*t));s.pcm=[s.slice(0,s.count)];s.offset=1;
 const a=E.series(e,s,[],'music',0,31);assert.equal(a.a,1);assert.equal(a.target.length,21*32);
 const cues=[{start:2,text:'字串',kind:'text'},{start:2,text:'a',kind:'text'},{start:2,text:'img',kind:'image'}];
 const txt=E.series(e,null,cues,'length',0,30);assert.equal(txt.stim[64],3);
 assert.throws(()=>E.encode(txt),/variation/);
 assert.throws(()=>E.series(e,s,[],'music',14,30),/length/)
});

test('local image joins preserve repeats and correctly resolve selected paths',()=>{
 const files=['a/cat.jpg','b/cat.jpg','dog.png'].map(webkitRelativePath=>({webkitRelativePath:'root/'+webkitRelativePath,name:webkitRelativePath.split('/').at(-1)}));
 const p=E.imagePlan('onset,duration,stim_file,sample\n1,.1,b/cat.jpg,100\n0,.1,a/cat.jpg,0\n3,.1,b/cat.jpg,300',files,{fs:100,count:400});
 assert.deepEqual(p.rows.map(x=>x.index),[0,1,1]);assert.equal(p.unused,1);assert.equal(p.checked,0);
 assert.throws(()=>E.imagePlan('onset,duration,stim_file\n1,.1,cat.jpg',files,{fs:100,count:500}),/ambiguous/)
});
test('image timing, malformed IDs, ambiguous files and dangerous paths fail closed',()=>{
 const check=(row)=>E.imagePlan('onset,duration,stim_file,sample\n'+row,[{name:'a.jpg'}],{fs:100,count:400});
 assert.throws(()=>check('1,.1,a.jpg,101'),/sample/);
 assert.throws(()=>check('1,.1,b.jpg,100'),e=>e.message==='missing'&&e.first==='b.jpg');
 assert.throws(()=>check('1,.1,a.jpg,100\n1,.1,a.jpg,100'),/duplicate/);
 assert.throws(()=>check('1,.1,y/a.jpg,100\n2,.1,x/a.jpg,200'),/ambiguous/);
 for(const path of ['/a.jpg','../a.jpg','file:/a.jpg','blob:any/a.jpg','no.wav','n/a'])assert.throws(()=>check('1,.1,'+path+',100'));
 for(const row of ['4,.1,a.jpg,400','0,0,a.jpg,0','1,-1,a.jpg,100'])assert.throws(()=>check(row),/bounds/)
});
test('THINGS test ID selects exact original or alias, skips targets and checks EEG triggers',()=>{
 const table='onset,duration,trial_type,tot_img_number,category_name\n.2,.1,image,5,00005_banana\n.4,.1,target,n/a,n/a';
 const eeg={fs:1000,count:500,events:[{label:'image',time:.2},{label:'target',time:.4}]};
 const run=(name,t=table)=>E.imagePlan(t,[{name}],eeg);
 for(const name of ['banana_09s.jpg','stim-test005_image.jpg']){
  const p=run(name);assert.equal(p.rows[0].text,'banana');assert.equal(p.checked,2);assert.equal(p.skipped,1)
 }
 assert.throws(()=>run('banana_08s.jpg'),/missing/);
 assert.throws(()=>run('banana_09s.jpg',table.replace('5,00005','6,00005')),/things/);
 assert.throws(()=>run('banana_09s.jpg',table.replace('.4,.1,target','.3,.1,target')),/triggers/);
 assert.throws(()=>run('banana_09s.jpg',table.replace('banana','banana2')),/things/)
});
test('image ERP baseline, edge exclusion, overlap and response scale',()=>{
 const e=signal(100,3,(_,i)=>5+(i===100||i===130?7:0));
 const m=E.imageERP(e,[0,100,130,290].map(sample=>({sample})));
 assert.equal(m.n,2);assert.equal(m.overlap,1);assert.equal(m.mean.length,50);
 near(m.mean[m.pre],7);near(m.mean[0],0);
 assert.throws(()=>E.imageERP(e,[{sample:299}]),/bounds/)
});
test('19 circular holdout shifts agree with an explicit held-out rotation and refit',()=>{
 const orig={stim:Float64Array.from({length:641},(_,i)=>Math.sin(i*.131)+Math.cos(i**2)),hz:32,a:0};
 orig.target=orig.stim.map((_,i)=>orig.stim[i-4]||0);
 const fit=E.encode(orig,32,.1),c=E.shifts(orig,fit);
 assert.equal(c.n,19);assert.equal(c.wins,19);assert.equal(c.rows[9].shift,fit.shift);near(c.rows[9].r,fit.shifted);
 for(const {r,shift} of c.rows){
  const {split}=fit,stim=orig.stim.slice(),n=stim.length-split;
  assert.ok(shift>=33&&n-shift>=33);
  for(let j=0;j<n;j++)stim[j+split]=orig.stim[split+(j+shift)%n];
  near(E.encode({...orig,stim},32,.1).r,r)
 }
});
