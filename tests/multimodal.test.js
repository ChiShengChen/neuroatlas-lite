const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../docs/reader.js'),S=require('../docs/signal.js'),M=require('../docs/multimodal.js')(S);
const close=(x,y,e=1e-5)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y);
function stream(fs,duration,fn,offset=0){
  const count=fs*duration,x=Float32Array.from({length:count},(_,i)=>fn(i/fs,i));
  return {fs,count,duration,offset,slice:(a,b)=>x.subarray(a,b)}
}
for(const width of [2,3])test('auxiliary calibration / native record boundaries, '+width+' bytes',()=>{
  const names=['EEG O1','EMG chin','EOG','Marker'],n=[128,256,32,1],size=1280+3*417*width;
  const b=Buffer.alloc(size);b.fill(32,0,1280);
  if(width===3){b[0]=255;b.write('BIOSEMI',1)}else b.write('0',0);
  for(const [i,v] of [[184,1280],[236,3],[244,1],[252,4]])b.write(String(v),i);
  let o=256;
  for(const [len,v] of [[16,names],[80,''],[8,['uV','mV','uV','ID']],[8,-1],[8,1],[8,-1000],[8,1000],[80,''],[8,n],[32,'']]){
    for(let i=0;i<4;i++){b.write(String(Array.isArray(v)?v[i]:v),o);o+=len}
  }
  for(let r=0;r<3;r++)for(let j=0;j<4;j++)for(let i=0;i<n[j];i++){
    b.writeIntLE(i+r*n[j]-256,o,width);o+=width
  }
  const rec=R.edf(b.buffer);assert.deepEqual(rec.names,['EEG O1']);
  assert.deepEqual(rec.auxiliary.map(x=>x.fs),[256,32]);assert.deepEqual([...rec.auxiliary[0].slice(254,258)],[-2,-1,0,1]);
  assert.equal(R.edf(b.buffer,'tracks').length,3);
  b.fill(32,256,272);b.write('EMG A',256);assert.throws(()=>R.edf(b.buffer));
  assert.equal(R.edf(b.buffer,'tracks').length,3)
});
test('EEG-only processing remains isolated from CSV auxiliary channels and bad auxiliary samples',()=>{
  const x='time_ms,O1,EMG (mV),EOG\n'+Array.from({length:256},(_,i)=>[i*10,i,.25,i===5?'':1].join(',')).join('\n');
  const f=R.csv(R.rows(x));assert.deepEqual(f.names,['O1']);assert.equal(f.auxiliary.length,1);assert.equal(f.auxiliary[0].slice(0,2)[1],250);
  assert.throws(()=>R.csv(R.rows(x),200,'uV','tracks'));
  const txt='EMG [mV]\n'+'.125\n'.repeat(256);
  assert.throws(()=>R.csv(R.rows(txt),100));assert.equal(R.csv(R.rows(txt),100,'uV','tracks')[0].slice(1,2)[0],125)
});
test('offset, drift, half-open boundaries, partial overlap and extrema',()=>{
  const s=stream(512,4,(t,i)=>i===512?90:-5,1);
  assert.equal(M.range(s,0,2),null);assert.deepEqual(M.range(s,1,2),[0,512]);assert.deepEqual(M.range(s,0,2,true),[0,512]);
  assert.equal(M.rms(s,0,2),null);assert.equal(M.rms(s,1,2),5);
  const x=M.envelope(s,0,6,6);assert.deepEqual([...x.high],[-Infinity,-5,90,-5,-5,-Infinity]);assert.equal(x.peak,90);
  s.ppm=1000;assert.deepEqual(M.range(s,1,2.001),[0,512]);close(M.local(M.at(123.4,s),s),123.4);
  s.offset=-2;assert.equal(M.range(s,0,1)[0],1023)
});
test('paired windows, positive lag, zero variance, stereo RMS and Nyquist',()=>{
  const e=stream(256,12,t=>10*Math.sin(20*Math.PI*t)),r=stream(200,8,()=>3,2);
  const rows=M.features(e,[r],0,12,2,[{start:2,duration:2,text:'one'}]);
  assert.deepEqual(rows.map(x=>x.v[0]),[null,3,3,3,3,null]);close(rows[0].p,50);
  assert.deepEqual(rows.map(x=>x.cues),['','one','','','','']);assert.equal(rows[1].invalid[0],true);assert.deepEqual(M.correlate(rows,0),{n:0,r:null});
  assert.deepEqual(M.correlate(rows.map(({p,v})=>({p,v})),0),{n:4,r:null});
  const lag=[1,7,2,6,3,8].map((p,i)=>({p,v:[[9,1,7,2,6,3][i]]}));
  close(M.correlate(lag,0,1).r,1);assert.equal(M.correlate(lag,0,3).r,null);
  assert.throws(()=>M.features(e,[],0,602,2));
  r.pcm=[new Float32Array(r.count).fill(-3),new Float32Array(r.count).fill(3)];assert.equal(M.rms(r,2,4),3);
  assert.equal(M.power(stream(16,4,()=>1),0,2,2),null)
});
test('cue timestamps and intervals, plain text spacing and explicit malformed rows',()=>{
  const srt='1\n00:00:01,250 --> 00:00:02,000\n甲\n乙\n\n2\n00:00:04,000 --> 00:00:05,000\nB';
  assert.deepEqual(M.subtitles(srt)[0],{start:1.25,duration:.75,text:'甲 乙',kind:'text'});
  assert.equal(M.subtitles('WEBVTT\n\n00:01.500 --> 00:03.000 align:center\nA')[0].start,1.5);
  assert.equal(M.subtitles('onset,duration,text\n-1,2,"a,b"')[0].text,'a,b');
  assert.equal(M.subtitles('A\nB',4,3)[1].start,7);
  for(const s of ['1\n00:02.000 --> 00:01.000\nA','WEBVTT\n','onset,duration,text\n,1,x','start,text\n1,no'])assert.throws(()=>M.subtitles(s))
});
test('event response excludes boundaries, deduplicates identical onsets and uses post minus pre',()=>{
  const e=stream(256,8,t=>(t<4?2:6)*Math.sin(20*Math.PI*t));
  const r=M.events(e,[1,4,4,7,8].map(start=>({start})),0,8,2);
  assert.equal(r.total,3);assert.equal(r.rows.length,1);close(r.delta,16)
});
