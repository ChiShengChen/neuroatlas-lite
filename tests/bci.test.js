const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dir=fs.existsSync(path.join(__dirname,'../dist/bci-core.js'))?'../dist/':'../docs/';
const B=require(dir+'bci-core.js');
const read=k=>fs.readFileSync(path.join(__dirname,dir+k),'utf8');
const row=(n,y=0,age=-1)=>B.synth(n,y,age);
test('Replay, fragmentation and rolling export preserve full sample rows',()=>{
  const a=[],m=B.monitor((x,i)=>a.push([i,x]),50);
  const data=B.vector(100,j=>row(j,1,j-10)).join('');
  let state;
  for(let i=0;i<data.length;i+=7)state=m.feed(data.slice(i,i+7),i);
  assert.equal(state.seen,100);assert.equal(state.truncated,true);assert.equal(state.stored,50);
  assert.equal(state.lost,0);assert.equal(a.length,1);assert.equal(a[0][0],10);assert.equal(a[0][1].length,204);
  const numeric=s=>s.trim().split(/[,\n]/).map(Number);assert.deepEqual(numeric(m.csv()),numeric(data.split('\n').slice(50).join('\n')));
  assert.equal(m.rows.at(-1).length,19)
});
test('Gaps cannot stitch together a plausible epoch, replay recovers after a full baseline',()=>{
  let n=0,state;const m=B.monitor(()=>n++);
  for(let i=0;i<80;i++)if(i<13||i>15)state=m.feed(row(i,2,i<30?i-10:i-45),i);
  assert.equal(n,1);assert.equal(state.lost,3);
  state=m.feed(row(79),90);assert.equal(state.resets,1);
  state=m.feed('x'.repeat(1500)+'\n'+row(0),100);
  assert.ok(state.flags>=2);assert.equal(m.rows.length,1)
});
test('17-lead QC flags flat and large leads and resolves a 10 Hz peak',()=>{
  const rows=B.vector(100,t=>[t,0,...B.vector(17,j=>j===0?0:j===1&&t===5?1000:Math.sin(.2*Math.PI*t))]);
  const s=B.stats(rows);
  assert.deepEqual(s.bad,['P7','P5']);assert.equal(s.power.indexOf(Math.max(...s.power))+1,10);
  assert.equal(s.corr[0],null);assert.ok(s.corr[15]>.999);assert.equal(B.stats(rows.slice(1)),null)
});
test('Learner abstains on ties and prediction never changes calibration data',()=>{
  const a=B.learner(),x=new Float64Array(204);x[0]=1;
  assert.equal(a.predict(x),null);
  for(let i=0;i<8;i++){assert.equal(a.next(),i%4);a.train(x,a.next())}
  assert.equal(a.predict(x).answer,null);assert.deepEqual(a.counts,[2,2,2,2]);assert.throws(()=>a.train(x,4));
  assert.throws(()=>a.train(new Float64Array(204),0));assert.throws(()=>a.predict([1,2]))
});
test('Synthetic feedback sees only 204 voltages. Four labels can be calibrated and held out',()=>{
  const a=B.learner();let trial=0,tested=0,correct=0;
  const m=B.monitor(x=>{
    const j=trial++%4;
    if(trial<=8)a.train(x,j);else{tested++;if(a.predict(x).answer===j)correct++}
  });
  for(let t=0;t<130*32;t++)m.feed(row(t,Math.floor(t/130)%4,t%130-35),t);
  assert.equal(tested,24);assert.ok(correct>=18);assert.deepEqual(a.counts,[2,2,2,2])
});
test('BIDS inventory matches exact identifiers and rejects ambiguous pairings',()=>{
  const file=name=>({name}),a='sub-01_ses-01_task-test_',b='sub-01_ses-02_task-test_';
  const v=B.index([file(a+'eeg.bdf'),file(b+'events.tsv'),file(a+'events.tsv'),file('x')]);
  assert.equal(v.ready.length,1);assert.equal(v.ready[0].when,'ses-01');
  assert.equal(B.index([file(a+'eeg.bdf'),file(a+'eeg.edf'),file(a+'events.tsv')]).ready.length,0)
});
test('Aggregate reports exclude private case arrays and pair all five candidates correctly',()=>{
  const r=vm.runInNewContext(read('bci-study.js')+';NeuroStudy');
  assert.equal(r.sessions,4);assert.equal(r.people,10);assert.equal(r.epochs,162240);
  assert.deepEqual([...r.budgets],[0,1,4,8,16,32,64]);assert.equal(r.examples.length,12);
  for(const s of r.examples){
    assert.equal(new Set(s.top).size,5);assert.ok(s.top.every(i=>i%5===s.target%5));
    assert.ok(s.score.every((x,i)=>!i||x<=s.score[i-1]));assert.equal(s.rgb,undefined)
  }
  for(const v of Object.values(r.within))for(const a of Object.values(v)){
    assert.ok(a[0].mean<=a[1].mean);assert.ok(!a[0].people)
  }
  for(const name of ['bci-core.js','bci-study.js','bci-ui.js'])new vm.Script(read(name))
});
test('The viewer preserves local-only policies and loads the workspace after the dashboard',()=>{
  const doc=read('index.html');assert.ok(doc.includes("connect-src 'none'"));
  assert.ok(doc.indexOf('app.js')<doc.indexOf('bci-ui.js'));
  for(const h of ['#bci','#transfer','#feedback','#retrieval','#datasets'])assert.ok(read('bci-ui.js').includes(h));
  if(dir==='../docs/'){assert.ok(!doc.includes('bci-private'));assert.ok(!doc.includes('bci-blocks'))}
});
test('Unseen concept gallery keeps only aggregate image and text examples',()=>{
  const r=vm.runInNewContext(read('bci-study.js')+';NeuroStudy');
  assert.equal(r.bank.train_events,668400);
  for(const [k,v] of Object.entries(r.bank.methods)){
    assert.ok(v.length===3&&v.every(x=>x>=0&&x<=1)&&v[0]<=v[1],k)
  }
  for(const k of ['image','text']){
    assert.equal(r.bank.examples[k].length,12);
    for(const e of r.bank.examples[k]){
      assert.equal(e.subject,undefined);assert.equal(e.score.length,20);assert.equal(new Set(e.top).size,20);
      assert.ok(e.top.every(i=>Number.isInteger(i)&&i>=0&&i<200));
      assert.ok(e.score.every((v,i)=>Number.isFinite(v)&&(!i||v<=e.score[i-1])))
    }
  }
});
test('Degenerate or exactly cancelling templates abstain, diagnostics preserve calibration counts',()=>{
  const a=B.learner(2),x=B.vector(204,i=>+(i===5));
  a.train(x,0);a.train(x.map(v=>-v),0);a.train(x,1);
  assert.equal(a.predict(x).answer,null);assert.equal(a.predict(B.vector(204,()=>0)).answer,null);
  assert.deepEqual(a.counts,[2,1])
});
