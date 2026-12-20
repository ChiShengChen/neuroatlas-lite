'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Signal=require('../docs/signal.js'),Roll=require('../docs/roll.js');
const V=require('../docs/dj-model.js')(Signal,Roll),names=['F3','F4','O1'];
const {readFileSync,readdirSync}=require('node:fs'),path=require('node:path');
function example(){
  const rows=V.channels(names),bus=V.buses(rows);
  const track=sensor=>({sensor,rate:1.5,hz:10,grid:true,roll:true,snap:false,slip:true,time:1.25,cues:[1,2,3,4,null,null,null,null],loop:{start:1,length:2}});
  return {format:'NeuroAtlas-28',names,rows,bus,bypass:false,bSource:'input',decks:[track('F3'),track('O1')],cross:.35,band:2,scopes:['fft','xy'],synced:true,offset:-.5}
}
test('mono sources use constant-power pan, gain and bus attenuation without modifying inputs',()=>{
 const {rows,bus}=example(),x=Float32Array.of(2,-4,1);
 rows[0].gain=.75;rows[0].pan=-1;rows[0].solo=true;bus.frontal.gain=.5;
 const c=V.mix(rows,bus),[l,r]=V.stereo([x,x,x],c);
 assert.equal(c[0].amp,.375);assert.deepEqual([...l],[.75,-1.5,.375]);assert.ok(r.every(v=>v===0));assert.deepEqual([...x],[2,-4,1]);
 for(const pan of [-1,-.75,-.2,0,.14,.75,1]){
   rows[0].pan=pan;const q=V.mix(rows,bus)[0];assert.ok(Math.abs(Math.hypot(q.l,q.r)-.375)<1e-12)
 }
});
test('explicit mutes supersede solos, bus and channel solos intersect, bypass resets monitoring',()=>{
 const {rows,bus}=example();rows[0].solo=rows[2].solo=bus.frontal.solo=true;
 const amps=()=>V.mix(rows,bus).map(c=>c.amp);
 assert.deepEqual(amps(),[1,0,0]);rows[0].mute=true;assert.deepEqual(amps(),[0,0,0]);
 rows[0].mute=false;bus.frontal.mute=true;assert.deepEqual(amps(),[0,0,0]);
 assert.deepEqual(V.mix(rows,bus,true).map(c=>c.amp),[1,1,1])
});
test('meter edge clamping, quiet channels and spectral coloring',()=>{
 const x=Float64Array.from({length:1024},(_,i)=>20*Math.sin(2*Math.PI*10*i/256));
 assert.ok(V.overview(x,256).every(b=>b.rel[2]>90&&b.color.startsWith('rgb(')));
 const flat=new Float32Array(512);
 assert.ok(V.overview(flat,256).every(b=>b.color==='#567080'));
 assert.deepEqual(V.rms(flat,256,4),{rms:0,peak:0});
 const s=Float32Array.of(3,4,0,0);
 assert.equal(V.rms(s,8,100).peak,0);assert.equal(V.rms(s,8,-1).rms,Math.sqrt(12.5))
});
test('crossfader mixes at common physical times and does not fabricate missing samples',()=>{
 const a={x:[1,2,3,4],fs:2},b={x:[10,0,20,0,30,0,40,0],fs:4};
 assert.deepEqual([...V.blend(a,b,.5).y],[5.5,11,16.5,22]);
 const x=V.blend(a,b,1,.5);assert.deepEqual([...x.y],[20,30,40,NaN]);assert.equal(x.count,3)
});
test('scene survives JSON round trip with native loops, signed offsets and cue times',()=>{
 const v=example(),s=V.validateScene(JSON.parse(JSON.stringify(v)),names);
 assert.deepEqual(s,v);v.rows[0].gain=1.5;v.decks[0].cues[0]=9;assert.equal(s.rows[0].gain,1);assert.equal(s.decks[0].cues[0],1)
});
test('scene rejects unknown deck sources, channel mismatches and unsafe values, ignores unrecognized fields',()=>{
 for(const f of [s=>s.bSource='other',s=>s.decks[1].cues.push(2),s=>s.rows[1].pan=2,s=>s.rows[0].gain=Infinity,s=>s.offset=NaN,s=>s.decks[1].loop.length=-1,s=>s.bus.frontal.mute=0,s=>s.cross=12]){
   const s=example();f(s);assert.throws(()=>V.validateScene(s,names))
 }
 const s=example();assert.throws(()=>V.validateScene(s,['O1','F4','F3']));
 s.samples=[123];s.rows[0].samples=[123];assert.deepEqual(V.validateScene(s,names),example())
});
test('dashboard, studio and performance entry points and script ordering',()=>{
 const d=path.join(__dirname,'../docs/'),read=f=>readFileSync(path.join(d,f),'utf8'),doc=read('index.html'),ui=read('dj.js');
 for(const k of ['decks','roll','scopes','dj-model','dj'])assert.ok(doc.indexOf('"'+k+'.js"')>0&&doc.indexOf('"'+k+'.js"')<doc.indexOf('"app.js"'));
 for(const s of ['儀表板','Dashboard','編輯室','Studio','演出','Performance','鋼琴卷軸','Piano roll','展開九圖','Show all nine'])assert.ok(ui.includes(s));
 assert.match(read('desk.js'),/badge.textContent='V55'/);
 assert.match(read('app.js'),/#studio/);assert.match(read('app.js'),/#performance/);
 if(!readdirSync(d).includes('edit.js'))assert.doesNotMatch(ui,/secondFile|mix-engine|createEditUI|\bIC[A-Z]\w+|[.]equalize[(]/)
});
