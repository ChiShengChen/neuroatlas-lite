'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const V=require('../docs/vision.js'),ref=require('../docs/vision-reference.js'),R=require('../docs/reader.js');
const read=file=>fs.readFileSync(path.resolve(__dirname,'../docs',file),'utf8');
const make=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);

test('visual release uses fixed local assets and admits the largest reference recording',()=>{
  const page=read('index.html'),app=read('app.js');
  const tags=['vision-reference','vision','vision-ui','multimodal'].map(n=>page.indexOf('src="'+n+'.js"'));
  assert.ok(tags.every((n,i)=>n>0&&(!i||n>tags[i-1])));
  const limit=Number(app.match(/isBinary\?(\d+):48/)[1]);
  assert.ok(limit*1048576>=343460015);
  for(const n of ['vision','vision-ui','vision-reference']){
    assert.doesNotMatch(read(n+'.js'),/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|localStorage|indexedDB|sessionStorage)\b/)
  }
  assert.match(read('multimodal.js'),/location.hash==='#vision'/)
});

test('temporal split discards every boundary crossing, retaining only shared IDs',()=>{
  const fs=1000, names=['O1','Oz','O2'];
  const file={fs,names,count:7000,slice:(lo,hi)=>names.map((_,k)=>Float32Array.from({length:hi-lo},(_,i)=>Math.sin((lo+i)*(.007+k*.005))))};
  const rows=[500,1200,1900,3000,3200,4100,4900,5800].map((sample,i)=>({sample,id:['a','b','only','a','b','b','a','other'][i]}));
  const iter=V.extract(file,{rows},R);let item;do{item=iter.next()}while(!item.done);
  const p=item.value;assert.equal(p.gap,2);assert.equal(p.n,8);assert.equal(p.posterior,3);
  assert.equal(p.frames.length,50);assert.equal(p.frames[0].length,3);
  for(let k=0;k<3;k++)close(p.frames.slice(2,10).reduce((x,f)=>x+f[k],0),0);
  const r=V.within(p);assert.deepEqual(r.ids,['a','b']);assert.equal(r.single.n,2);
  assert.throws(()=>[...V.extract(file,{rows:rows.slice().reverse()},R)],/order/);
  assert.throws(()=>[...V.extract({...file,fs:99},{rows},R)],/rate/);
  assert.throws(()=>V.profile(p,'A'),/profile/)
});

test('fractional top-k, training-only centering and flat-signal guard',()=>{
  const train=[[1,0],[1,0],[-2,0]];
  const r=V.score(train,train);close(r.top1,2/3);assert.equal(r.top5,1);
  assert.equal(r.rows[0].rank,1.5);assert.equal(r.rows[0].ties,2);
  assert.throws(()=>V.score([[1],[1]],[[1]],[0]),/flat/);
  const fixed=V.score(train,[[1,0],[800,0]],[0,2]);
  assert.deepEqual(fixed.rows[0],r.rows[0])
});

test('packed CLIP distances and group map are complete and contain no individual profiles',()=>{
  const d=V.unpack(ref.clip);assert.equal(d.length,19900);
  assert.ok(d.every(x=>x>=0&&x<=65535));
  assert.throws(()=>V.unpack('AA=='),/reference/);
  assert.equal(ref.names.length,59);assert.ok(ref.names.every(x=>R.xy(x)));
  assert.ok(ref.frames.length===50&&ref.frames.every(row=>row.length===59&&row.every(Number.isFinite)));
  assert.equal(ref.bySubject.length,10);assert.ok(ref.bySubject.every(p=>Object.values(p).every(v=>typeof v==='number'||typeof v==='string')));
  assert.equal(ref.confusion.flat().reduce((a,b)=>a+b,0),480);
  for(const k of Object.keys(ref.mean))close(ref.mean[k],ref.bySubject.reduce((s,r)=>s+r[k],0)/10);
  assert.ok(ref.max_compression_delta<.00001);assert.equal(ref.category_permutation_p,.062)
});

test('rank normalization averages ties and recovers a known image geometry',()=>{
  const r=V.ranks([7,3,3,1]);assert.equal(r[1],r[2]);close(r.reduce((a,b)=>a+b,0),0);
  assert.throws(()=>V.ranks([1,1]),/flat/);
  const post=make(200,i=>[Math.sin(i),Math.cos(i*.2),Math.sin(i*1.1)]);
  const result=V.rsa({post,pre:post.slice().reverse(),complete:true},V.rdm(post));
  close(result.post,1);assert.ok(result.pre<.99)
});

test('four folds exclude all held-out pictures from the training templates',()=>{
  const ids=V.groups.flat();assert.equal(new Set(ids).size,48);
  const features=make(200,i=>make(4,k=>+V.groups[k].includes(i+1)));
  const r=V.categories(features,features);assert.equal(r.top1,1);
  for(let f=0;f<4;f++){
    const rows=r.rows.filter(x=>x.fold===f);assert.equal(rows.length,12);
    const held=new Set(rows.map(x=>x.id));
    const changed=features.map((x,i)=>held.has(i+1)?x.map(y=>-100*y):x);
    assert.deepEqual(V.categories(changed,features).rows.filter(x=>x.fold===f),rows)
  }
});

test('cohort holds out each person and rejects repeated IDs, identical signals and invalid profiles',()=>{
  const x=make(200,i=>make(102,k=>Math.sin(i*3.1+k*.23)+Math.cos(i*k*.007)));
  const a=V.profile({complete:true,post:x,pre:x},'A');
  const b=V.profile({complete:true,post:x.map(r=>r.map(t=>t+.00001)),pre:x},'B');
  assert.throws(()=>V.cohort([a]),/profile/);
  assert.throws(()=>V.cohort([a,{...b,subject:'a'}]),/duplicate/);
  assert.throws(()=>V.cohort([a,{...a,subject:'B'}]),/duplicate/);
  assert.throws(()=>V.cohort([a,{...b,pre:x.slice(1)}]),/profile/);
  assert.throws(()=>V.validate({...a,subject:'=A1'}),/profile/);
  const r=V.cohort([a,b]);assert.equal(r.length,2);
  assert.deepEqual(r[0].post.image,V.score(b.post,a.post));
  assert.deepEqual(r[1].post.category,V.categories(a.post,b.post));
  b.post[0][0]=Infinity;assert.throws(()=>V.validate(b),/profile/)
});
