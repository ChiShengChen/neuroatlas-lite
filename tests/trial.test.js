'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../docs/trial.js');
const cue=(i,x={})=>({label:i%2?'left':'right',time:5+8*i,...x});
test('The IV-2a protocol matches its published trial, measured from the cue',()=>{
  const p=T.protocol(T.IV2A),at=k=>{const v=p.phases.find(q=>q.key===k);return [v.from-p.origin,v.to-p.origin]};
  assert.deepEqual([at('fixation'),at('cue'),at('imagery')],[[0,6],[2,3.25],[2,6]]);assert.equal(p.beep,-2);
  assert.throws(()=>T.protocol({start:1,cue:1,end:4,rest:5}),/schedule/);assert.throws(()=>T.protocol({start:-1,cue:NaN,end:4,rest:5}),/schedule/);
});
test('Recorded phases keep only events locked to the cue',()=>{
  const events=[];for(let i=0;i<20;i++){events.push(cue(i,{duration:1.25}),{label:'768',time:3+8*i},{label:'loose',time:8*i+(i*37%50)/10});if(i<5)events.push({label:'rare',time:6+8*i})}
  const p=T.recorded(events,['left','right']);
  assert.deepEqual(p.phases.map(v=>[v.key,v.label,+v.from.toFixed(6),+v.to.toFixed(6)]),[['other','768',-2,-2],['event',undefined,0,1.25]]);
});
test('Without durations or other events nothing is invented',()=>{
  assert.deepEqual(T.recorded([0,1,2].map(i=>cue(i)),['left','right']).phases,[]);
  assert.deepEqual(T.recorded([],[]).phases,[]);
});
test('Clicks map back to the time that was drawn, and the axis covers phases and the embedded interval',()=>{
  const p=T.protocol(T.IV2A);assert.deepEqual(T.extent(p,0,4),[-2,5.5]);assert.deepEqual(T.extent({phases:[]},-3,9),[-3,9]);
  const s=T.scale(420,[-2,5.5]);for(const t of [-2,0,3.3,5.5])assert.ok(Math.abs(s.t(s.x(t))-t)<1e-9);
});
