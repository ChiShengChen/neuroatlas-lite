/* Usage: node --expose-gc extract.cjs INPUT_DIRECTORY PRIVATE_CACHE [subject #] */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),v8=require('node:v8');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,fs.existsSync(path.join(root,'dist/vision.js'))?'dist':'docs');
const R=require(dir+'/reader.js'),V=require(dir+'/vision.js'),M=require(dir+'/multimodal.js')(require(dir+'/signal.js')),E=require(dir+'/encoding.js')(M);
const [input,work,subject]=process.argv.slice(2);
const hashes=new Map(fs.readFileSync(path.join(__dirname,'../V62/sources.csv'),'utf8').trim().split('\n').slice(1).map(line=>{const a=line.split(',');return [a[0],a[3]]}));
function read(name){
 const b=fs.readFileSync(path.join(input,name));
 assert.equal(crypto.createHash('sha256').update(b).digest('hex'),hashes.get(name));
 return b
}
function run(num){
 const id=String(num).padStart(2,'0'),base='sub-'+id+'_ses-01_task-test_',file=read(base+'eeg.bdf');
 assert.equal(file.byteLength,file.buffer.byteLength);
 const rec=R.edf(file.buffer);rec.name=base+'eeg.bdf';
 const plan=E.imagePlan(read(base+'events.tsv').toString(),Array.from({length:200},(_,i)=>({name:'stim-test'+String(i+1).padStart(3,'0')+'_image.jpg'})),rec);
 assert.equal(plan.checked,4080);assert.equal(plan.used.length,200);
 const it=V.extract(rec,plan,R,true);let s;do{s=it.next()}while(!s.done);
 const p=s.value;assert.equal(p.epochs.length,4056);assert.equal(p.gap,0);
 for(let h=0;h<2;h++){
  const part=p.epochs.filter(r=>r.half===h);assert.equal(part.length,2028);assert.equal(new Set(part.map(e=>e.y)).size,200);
  for(let y=0;y<200;y++){
   const rows=part.filter(r=>r.y===y);
   for(const k of ['x','pre'])for(let j=0;j<102;j++){
    const u=j+Math.floor(j/17)*17,v=rows.reduce((a,r)=>a+(r[k][u]+r[k][u+17])*.5,0)/rows.length;
    const z=p[k==='x'?(h?'second':'first'):(h?'preSecond':'preFirst')][y][j];
    assert.ok(Math.abs(v-z)<1e-7)
   }
  }
 }
 fs.writeFileSync(path.join(work,id+'.bin'),v8.serialize(p.epochs),{mode:0o600});
 console.log(id,p.epochs.length,plan.checked)
}
if(subject)run(+subject);else for(let n=1;n<=10;n++){run(n);global.gc?.()}
