const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../docs/reader.js'),S=require('../docs/signal.js');
const close=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
const sine=(f,fs=256,seconds=20,phase=0)=>Float32Array.from({length:seconds*fs},(_,i)=>10*Math.sin(2*Math.PI*f*i/fs+phase));
function fixture(bdf=false,code='EDF+C',nr=4){
  const names=[...'Fp1 Fp2 F7 F3 Fz F4 F8 T7 C3 Cz C4 T8 P7 P3 Pz P4 P8 O1 O2 I II MK EKG'.split(' '),bdf?'BDF Annotations':'EDF Annotations'];
  const ns=names.length,offset=256*(1+ns),width=bdf?3:2;
  const sizes=names.map((_,i)=>i===ns-1?48:i===20?100:200),stride=sizes.reduce((a,b)=>a+b)*width;
  const buf=Buffer.alloc(offset+stride*nr);buf.fill(32,0,offset);
  if(bdf){buf[0]=255;buf.write('BIOSEMI',1)}else buf.write('0',0);
  for(const [i,s] of [[184,offset],[192,bdf?'BDF+C':code],[236,nr],[244,1],[252,ns]])buf.write(String(s),i);
  let o=256;
  for(const [n,x] of [[16,names],[80,''],[8,'mV'],[8,'-1.0'],[8,'1.0'],[8,'-10000'],[8,'10000'],[80,''],[8,sizes],[32,'']]){
    for(let i=0;i<ns;i++){buf.write(String(Array.isArray(x)?x[i]:x),o);o+=n}
  }
  for(let r=0;r<nr;r++)for(let j=0;j<ns;j++){
    if(j===ns-1)buf.write('+'+r+'\x14\x14\0+'+r+'.5\x14mark\x14\0',o);
    else for(let i=0;i<sizes[j];i++)buf.writeIntLE(Math.round(200*Math.sin(Math.PI*i/10))+j,o+i*width,width);
    o+=sizes[j]*width;
  }
  return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
}
for(const bdf of [false,true])test((bdf?'BDF':'EDF')+'+ 23 signals and TAL, calibration, offsets and auxiliary filtering',()=>{
  let r=R.edf(fixture(bdf));assert.equal(r.fs,200);assert.equal(r.names.length,19);
  assert.equal(r.excluded.length,4);assert.equal(r.duration,4);assert.equal(r.events[2].time,2.5);
  const x=r.slice(195,406);
  close(x[0][0],-20);close(x[0][10],20);close(x[18][210],21.8);
  close(S.spectrum(x[0],200).peak,10,.3);
});
test('discontinuous data and incomplete records are rejected',()=>{
  assert.throws(()=>R.edf(fixture(false,'EDF+D')),/不連續/);
  assert.throws(()=>R.edf(fixture().slice(0,-1)),/截斷/);
  assert.throws(()=>R.edf(new ArrayBuffer(15)),/標頭/);
});
test('time_ms; TSV; units; missing data and gaps',()=>{
  const lines=Array.from({length:800},(_,i)=>[i*5,i/1000,1,2].join('\t'));
  const load=()=>R.csv(R.rows('time_ms\tFp1\tO2\tECG\n'+lines.join('\n')),256,'mV');
  const x=load();assert.equal(x.fs,200);assert.equal(x.names.length,2);close(x.data[0][321],321);
  lines[60]='300\t\t1\t2';assert.throws(load,/缺值/);
  lines[60]='303\t0\t1\t2';assert.throws(load,/缺口/);
});
test('manual sample clock, no fabricated coordinates',()=>{
  const t=R.rows('EEG O1-REF,Unknown\n'+'1,2\n'.repeat(500));const r=R.csv(t,250);
  assert.equal(r.duration,2);assert.deepEqual(R.xy(r.names[0]),R.xy('O1'));
  assert.equal(R.xy('O1-O2'),undefined);assert.equal(R.xy('Unknown'),undefined);
});
test('one-sided density integrates to squared RMS; alpha and zero signal',()=>{
  for(const fs of [128,200,250,256,512]){
    const s=S.spectrum(sine(10,fs),fs);
    close(s.peak,10,.26);close(s.total,50,.001);close(s.rel[2],100,.01);
    close(s.rel.reduce((x,y)=>x+y),100);
  }
  const z=S.spectrum(new Float32Array(512),256);close(z.total,0);assert.equal(z.peak,0);
});
test('CAR cancels identical channels, notch attenuates line',()=>{
  const x=sine(60),rec={names:["L","R"],fs:256,count:x.length,slice:(a,b)=>[x.slice(a,b),x.slice(a,b)]};
  assert.ok(S.segment(rec,5,3,{car:true})[0].every(v=>v===0));
  assert.ok(Math.max(...S.segment(rec,5,3,{notch:60})[0])<.001);
});
test('STFT follows frequency transition in time',()=>{
  const x=new Float32Array([...sine(6,200,5),...sine(20,200,5)]);
  const {frames,df}=S.spectrum(x,200,{dense:true});
  const peak=row=>row.indexOf(Math.max(...row))*df;
  close(peak(frames[0]),6,.25);close(peak(frames.at(-1)),20,.25);
});

test('two-sided spectra conserve one-sided power, including endpoints',()=>{
  const s=S.spectrum(sine(10,64),64);
  let z=0;
  for(let k=0;k<s.p.length;k++){
    const density=S.signedDensity(s.p,k,s.df,s.nyquist);
    z+=density*(k===0||k===s.p.length-1?1:2);
  }
  close(z,s.p.reduce((a,b)=>a+b,0));
  close(S.signedDensity([12,14,16],0,1,2),12);
  close(S.signedDensity([12,14,16],1,1,2),7);
  close(S.signedDensity([12,14,16],2,1,2),16);
});
test('4-minute recording at 200 Hz: 23 signals and TAL, ten-second page 4',()=>{
  const r=R.edf(fixture(false,'EDF+C',240));
  assert.deepEqual(r.excluded,['I','II','MK','EKG']);
  assert.equal(r.duration,240);
  const x=S.segment(r,30,10);
  assert.equal(x.length,19);assert.equal(x[0].length,2000);
  const stats=S.spectrum(x[17],r.fs);
  close(stats.peak,10,stats.df/2);
  assert.ok(stats.rel[2]>99.99);
  assert.deepEqual(r.slice(6000,8000,17)[17],x[17]);
  assert.equal(r.events[239].time,239.5);
});

test('outer ring retains distinct, normalized T9, T10 and Iz positions',()=>{
  const outer=['EEG T9..','T10.','Iz..'],labels=['T7','T8','Oz',...outer];
  assert.equal(new Set(labels.map(n=>R.xy(n).join(','))).size,6);
  for(const n of labels)assert.ok(Math.hypot(...R.xy(n))<=1);
  assert.ok(R.xy(outer[0])[0]<R.xy('T7')[0]&&R.xy(outer[1])[0]>R.xy('T8')[0]&&R.xy(outer[2])[1]>R.xy('OZ')[1]);
});
for(const bdf of [false,true])test((bdf?'BDF+':'EDF+')+' timed, zero-length, unknown and malformed annotation spans',()=>{
  const data=fixture(bdf),raw=Buffer.from(data);
  const start=raw.indexOf(Buffer.from('+0\x14\x14\0+0.5\x14mark'));
  assert.ok(start>0);
  const t='+0.25\x14\x14\0+0.75\x154.125\x14a\x14b\x14\0+1\x150\x14zero\x14\0+2\x14x\x14\0+3\x15-1\x14y\x14\0+3.5\x15NaN\x14z\x14\0';
  assert.ok(t.length<96);raw.write(t,start);
  const r=R.edf(data),first=r.events.slice(0,6);
  assert.deepEqual(first.map(x=>x.label),['a','b','zero','x','y','z']);
  assert.deepEqual(first.map(x=>x.duration),[4.125,4.125,0,undefined,undefined,undefined]);
  assert.deepEqual(R.annotations(first).slice(1,5),[[.5,4.125,4.625,'a'],[.5,4.125,4.625,'b'],[.75,0,.75,'zero'],[1.75,'','','x']]);
  assert.equal(R.eventSpan(first[2]),' · 0 s');assert.equal(R.eventSpan(first[3]),'');
  assert.equal(r.events[6].time,1.25);
});
