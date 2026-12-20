/* Replay real held-out BDF epochs as 100 Hz packets, without image IDs. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),v8=require('node:v8'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,fs.existsSync(path.join(root,'dist/vision.js'))?'dist':'docs');
const R=require(dir+'/reader.js'),V=require(dir+'/vision.js'),D=require(dir+'/vision-decode.js'),S=require(dir+'/vision-stream.js');
const [raw,cache]=process.argv.slice(2),rec=R.edf(fs.readFileSync(path.join(raw,'sub-01_ses-01_task-test_eeg.bdf')).buffer);
const channels=V.montage.map(n=>rec.names.indexOf(n));
assert.ok(channels.every(i=>i>=0));assert.equal(rec.fs,1000);
const data=D.split(v8.deserialize(fs.readFileSync(path.join(cache,'01.bin'))));
const g=D.gram(V.unpack(require(dir+'/vision-reference.js').clip));
const models=D.modes.map(m=>D.finish(D.fit(m,data.train,g)));
let count=0,maxError=0,n=0;
const parser=S.parser((x,onset)=>{
  assert.equal(onset,26*count+8);
  const target=data.test[count++].x;
  for(let j=0;j<204;j++)maxError=Math.max(maxError,Math.abs(target[j]-x[j]));
  for(const model of models)assert.deepEqual(D.rank(model(x)).top,D.rank(model(target)).top)
});
for(const trial of data.test){
 const start=Math.round(trial.t*1000)-80,samples=rec.slice(start,start+260);
 let text='';
 for(let j=0;j<26;j++){
  const values=channels.map(i=>samples[i].subarray(10*j,10*j+10).reduce((a,b)=>a+b,0)/10);
  text+=[n++,Number(j===8),...values].join(',')+'\n'
 }
 for(let k=0;k<text.length;k+=127)parser.feed(text.slice(k,k+127))
}
assert.equal(count,2028);assert.ok(maxError<1e-8);
console.log({epochs:count,identicalTopFive:models.length*count,maxError})
