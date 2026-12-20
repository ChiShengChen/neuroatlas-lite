'use strict';
const fs=require('node:fs'),path=require('node:path'),v8=require('node:v8'),assert=require('node:assert/strict');
const [work,num,src]=process.argv.slice(2);
const root=path.resolve(__dirname,'../..'),dir=src?path.resolve(src):path.join(root,fs.existsSync(path.join(root,'dist/vision.js'))?'dist':'docs');
const V=require(dir+'/vision.js'),D=require(dir+'/vision-decode.js'),ref=require(dir+'/vision-reference.js');
const g=D.gram(V.unpack(ref.clip)),id=String(num).padStart(2,'0'),epochs=v8.deserialize(fs.readFileSync(path.join(work,id+'.bin')));
const out={id},save=(name,a)=>fs.writeFileSync(path.join(work,id+name),JSON.stringify(a),{mode:0o600});
for(const name of ['post','pre']){
 const data=D.split(epochs,name==='pre'),row=out[name]={};
 for(const mode of D.modes){
  const r=D.finish(D.evaluate(mode,data,g));
  if(mode==='cosine'){
   const old=ref.bySubject[num-1];
   assert.equal(r.repeat.top1,old[name==='post'?'within':'withinPre']);
   assert.equal(r.single.top1,old[name==='post'?'single':'singlePre'])
  }
  row[mode]={single:r.single,repeat:r.repeat};
  if(name==='post')save('-'+mode+'.json',r.scores.map(v=>[...v]))
 }
 const novel=D.finish(D.novel(data,g));
 row.new40={top1:novel.top1,top5:novel.top5,meanRank:novel.meanRank,n:novel.n};
 save('-'+name+'-novel.json',novel.rows);
 console.log(id,name,...D.modes.map(m=>row[m].repeat.top1),row.new40.top1)
}
save('-metrics.json',out)
