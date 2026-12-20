'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,fs.existsSync(path.join(root,'dist','vision.js'))?'dist':'docs');
const R=require(dir+'/reader.js'),V=require(dir+'/vision.js'),M=require(dir+'/multimodal.js')(require(dir+'/signal.js')),E=require(dir+'/encoding.js')(M);
const [inputs,bdf,out]=process.argv.slice(2);
const names=JSON.parse(fs.readFileSync(path.join(inputs,'image_names.json'),'utf8')).map(stem=>({name:stem+'.jpg'}));
const profiles=[],results=[];
const packed=JSON.parse(fs.readFileSync(path.join(inputs,'geometry.json'),'utf8')),ref=V.unpack(packed.clip);
function analyze(id){
 const base='sub-'+id+'_ses-01_task-test_',filename=base+'eeg.bdf';
 const data=fs.readFileSync(path.join(bdf,filename)),file=R.edf(data.buffer);
 file.name=filename;
 assert.equal(data.byteLength,data.buffer.byteLength);
 const plan=E.imagePlan(fs.readFileSync(path.join(inputs,base+'events.tsv'),'utf8'),names,file);
 assert.equal(plan.rows.length,4056);assert.equal(plan.checked,4080);assert.equal(plan.used.length,200);
 const iter=V.extract(file,plan,R);let step;do{step=iter.next()}while(!step.done);
 const p=step.value;
 assert.equal(p.n,4056);assert.equal(p.gap,0);assert.equal(p.complete,true);
 const w=V.within(p),a=V.rsa(p,ref);
 assert.equal(w.post.n,200);assert.equal(w.single.n,2028);const profile=V.profile(p,id);profiles.push(profile);
 const q={subject:id,n:p.n,matched:plan.checked,names:p.names,frames:p.frames,within:w.post.top1,
     single:w.single.post,singlePre:w.single.pre,within5:w.post.top5,pre:w.pre.top1,rho:a.post,rhoPre:a.pre};
 fs.writeFileSync(path.join(out,id+'.json'),JSON.stringify({profile,...q}));results.push(q);
 console.log(id,q.n,q.within,q.pre,q.rho)
}
for(let s=1;s<=10;s++){analyze(String(s).padStart(2,'0'));global.gc?.()}
const rows=V.cohort(profiles).map((r,i)=>({subject:r.subject,within:results[i].within,within5:results[i].within5,
 withinPre:results[i].pre,rho:results[i].rho,rhoPre:results[i].rhoPre,across:r.post.image.top1,
 across5:r.post.image.top5,acrossPre:r.pre.image.top1,category:r.post.category.top1,
 categoryPre:r.pre.category.top1,confusion:r.post.category.confusion}));
fs.writeFileSync(path.join(out,'scores.json'),JSON.stringify(rows,null,2)+'\n')
