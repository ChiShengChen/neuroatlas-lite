/* V19–28. Pure operations over immutable EEG windows, with a separate monitor mix. */
'use strict';
function createDJModel(S,Roll){
  const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
  const channels=names=>names.map(n=>({gain:1,pan:0,mute:false,solo:false,region:Roll.region(n),eq:[0,0,0,0,0]}));
  const buses=ch=>Object.fromEntries([...new Set(ch.map(x=>x.region))].map(r=>[r,{gain:1,mute:false,solo:false}]));
  function mix(ch,bus,bypass=false){
    const s=ch.some(v=>v.solo),b=Object.values(bus).some(v=>v.solo);
    return ch.map(v=>{
      const group=bus[v.region],angle=(1+(bypass?0:v.pan))*Math.PI/4;
      const amp=bypass?1:v.mute||group.mute||s&&!v.solo||b&&!group.solo?0:v.gain*group.gain;
      return {amp,l:amp*Math.cos(angle),r:amp*Math.sin(angle)}
    })
  }
  function stereo(rows,coefs){
    const n=rows[0].length,L=new Float64Array(n),R=new Float64Array(n);
    const norm=Math.max(1,coefs.filter(q=>q.amp>0).length);
    rows.forEach((row,i)=>{
      const {l,r,amp}=coefs[i];if(!amp)return;
      for(let j=0;j<n;j++){L[j]+=l*row[j]/norm;R[j]+=r*row[j]/norm}
    });
    return [L,R]
  }
  function rms(x,fs,t,span=.25){
    const n=Math.min(x.length,Math.max(1,Math.round(fs*span))),a=clamp(Math.round(fs*t-n/2),0,x.length-n);
    let v=0,pk=0;
    for(let i=a;i<a+n;i++){v+=x[i]**2;pk=Math.max(pk,Math.abs(x[i]))}
    return {rms:Math.sqrt(v/n),peak:pk}
  }
  function overview(x,fs){
    const n=Math.min(180,Math.max(1,Math.ceil(x.length/fs*5))),length=Math.min(x.length,Math.round(1.5*fs));
    return Array.from({length:n},(_,i)=>{
      const a=clamp(Math.floor(x.length*(i+.5)/n-length/2),0,x.length-length);
      const p=S.spectrum(x.subarray(a,a+length),fs),r=p.rel;
      const rgb=[0,0,0],weight=r.map(v=>(v/100)**1.45),sum=weight.reduce((a,b)=>a+b,0)||1;
      S.bands.forEach((b,k)=>rgb.forEach((_,j)=>rgb[j]+=parseInt(b[4].slice(j*2+1,j*2+3),16)*weight[k]/sum));
      return {color:p.total?'rgb('+rgb.map(Math.round).join(',')+')':'#567080',abs:p.abs,rel:r}
    })
  }
  function blend(A,B,position,offset=0){
    const y=new Float64Array(A.x.length),a=clamp(position);
    let count=0;
    for(let i=0;i<y.length;i++){
      const j=Math.round((i/A.fs+offset)*B.fs);
      if(j<0||j>=B.x.length){y[i]=NaN;continue}
      y[i]=A.x[i]*(1-a)+B.x[j]*a;count++
    }
    return {y,count}
  }
  function validateScene(input,names){
    const check=x=>{if(!x)throw Error('scene')},num=(v,a,b)=>{check(Number.isFinite(v)&&v>=a&&v<=b);return v};
    const s=input;check(s?.format==='NeuroAtlas-28'&&Array.isArray(s.names)&&JSON.stringify(names)===JSON.stringify(s.names));
    const clean=(o,ch=false)=>{
      check(o&&typeof o.mute==='boolean'&&typeof o.solo==='boolean');
      const out={gain:num(o.gain,0,2),mute:o.mute,solo:o.solo};
      if(ch){
        check(Array.isArray(o.eq)&&o.eq.length===5);
        out.pan=num(o.pan,-1,1);check(o.eq.every(q=>q===0))
      }
      return out
    };
    const rows=channels(names);check(s.rows?.length===rows.length);
    rows.forEach((r,i)=>Object.assign(r,clean(s.rows[i],true)));
    const bus=buses(rows);for(const k of Object.keys(bus))bus[k]=clean(s.bus[k]);
    check(Array.isArray(s.decks)&&s.decks.length===2);
    const decks=s.decks.map(d=>{
      check(Array.isArray(d.cues)&&d.cues.length===8&&typeof d.sensor==='string'&&d.sensor.length<=120);
      return {sensor:d.sensor,grid:!!d.grid,roll:!!d.roll,rate:num(d.rate,.25,2),hz:num(d.hz,1,45),snap:!!d.snap,slip:!!d.slip,
        cues:d.cues.map(t=>t==null?null:num(t,0,1e10)),time:num(d.time,0,1e10),loop:d.loop&&{start:num(d.loop.start,0,1e10),length:num(d.loop.length,.01,61)}}
    });
    check(Array.isArray(s.scopes)&&s.scopes.length===2&&s.scopes.every(v=>typeof v==='string'));
    const bSource=s.bSource??'follow';check(['follow','input'].includes(bSource));
    return {format:s.format,bSource,names:names.slice(),rows,bus,decks,cross:num(s.cross,0,1),band:num(s.band,0,4)|0,
      scopes:s.scopes.slice(),bypass:!!s.bypass,synced:!!s.synced,offset:num(s.offset,-61,61)}
  }
  return {channels,buses,mix,stereo,rms,overview,blend,validateScene}
}
if(typeof module!=='undefined')module.exports=createDJModel;
