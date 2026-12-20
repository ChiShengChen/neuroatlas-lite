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
