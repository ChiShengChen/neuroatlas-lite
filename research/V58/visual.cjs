const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const lib=process.argv[2],root=process.argv[3],M=require(lib+'/multimodal.js')(require(lib+'/signal.js')),E=require(lib+'/encoding.js')(M),R=require(lib+'/reader.js');
const files=fs.readdirSync(root+'/test_images',{recursive:true}).filter(f=>/\.jpg$/i.test(f)).map(f=>({name:path.basename(f),webkitRelativePath:'test_images/'+f}));
assert.equal(files.length,200);
const sessions=fs.readdirSync(root).filter(f=>f.endsWith('task-test_events.tsv')).sort();
assert.equal(sessions.length,40);
const inputs=sessions.map(f=>{
 const t=fs.readFileSync(root+'/'+f,'utf8');
 // TSV-only sessions use a 2,000 s bound, not a claim about recording length.
 let raw,erp;
 if(f.startsWith('sub-01_ses-01')){
  const b=fs.readFileSync(root+'/'+f.replace('events.tsv','eeg.bdf'));
  raw=R.edf(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
  assert.equal(raw.fs,1000);assert.ok(raw.names.includes('Oz'))
 }
 const p=E.imagePlan(t,files,raw||{fs:1000,count:2e6});
 assert.equal(p.rows.length,4056);assert.equal(p.skipped,24);assert.equal(p.used.length,200);
 if(raw){
  assert.equal(p.checked,4080);
  const e=E.imageERP(M.row(raw,raw.names.indexOf('Oz')),p.rows);
  erp={n:e.n,overlap:e.overlap,mean:[...e.mean]}
 }
 return {session:f.split('_task')[0],images:p.rows.length,unique:p.used.length,targets:p.skipped,markers:p.checked,erp}
});
console.log(JSON.stringify(inputs))
