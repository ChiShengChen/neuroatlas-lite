/* EEG piano roll. Independent of UI, locale, audio playback and storage. */
function createRoll(S){
  'use strict';
  const colors=Object.freeze({frontal:'#77b5ff',central:'#52dfbe',temporal:'#ef97ca',
    parietal:'#f3ba68',occipital:'#ac98ff',other:'#9eafc5'});
  const clip=(x,a,b)=>Math.min(b,Math.max(a,x)),vec=n=>new Float64Array(n);
  // Approximate scalp group, never a source-localization label.
  function region(label){
    const key=String(label).toUpperCase().trim().replace(/^EEG[\s:_-]*/,'').replace(/\s+/g,'')
      .replace(/\.+$/,'').replace(/[-_](REF|AVG|LE|A1|A2|M1|M2|AR|CAR|RE)$/,'');
    const prefix=/^(FP|AF|FC|FT|F|C|CP|T|TP|P|PO|O|I)(?:[0-9]{1,2}|Z)$/.exec(key)?.[1];
    if(!prefix)return 'other';
    if(['FP','AF','FC','F'].includes(prefix))return 'frontal';
    if(['T','FT','TP'].includes(prefix))return 'temporal';
    if(['P','CP'].includes(prefix))return 'parietal';
    if(['O','PO','I'].includes(prefix))return 'occipital';
    return 'central';
  }
  // Transpose measured frequency by six octaves. 10 Hz becomes 640 Hz
  // before equal-tempered rounding. MIDI note 69 is concert A at 440 Hz.
  const pitch=hz=>clip(Math.round(69+12*Math.log2(hz*64/440)),0,127);
  const velocity=rms=>clip(Math.round(18+22*Math.log2(1+rms)),1,127);
  const voice=row=>row%15+(row%15>=9?1:0); // skip GM percussion channel 10

  // When sampling faster than 256 Hz, low-pass before decimation with a
  // symmetric Blackman FIR. Output rate exceeds 128 Hz so the 45 Hz limit
  // stays below the transition. Reflected padding keeps centers aligned.
  function reduceRate(factor){
    if(factor===1)return x=>x;
    const half=16*factor,h=vec(2*half+1),fc=.45/factor;
    let sum=0;
    for(let k=-half;k<=half;k++){
      const t=Math.PI*k/half;
      const win=.42+.5*Math.cos(t)+.08*Math.cos(2*t);
      h[k+half]=win*(k?Math.sin(2*Math.PI*k*fc)/(Math.PI*k):2*fc);
      sum+=h[k+half];
    }
    return x=>{
      const y=vec(Math.ceil(x.length/factor));
      for(let i=0;i<y.length;i++){
        let v=0;
        for(let j=0;j<h.length;j++){
          const k=Math.abs(i*factor+j-half);
          v+=x[k<x.length?k:2*x.length-k-2]*h[j];
        }
        y[i]=v/sum;
      }
      return y;
    };
  }
  // Reuse a single one-sided FFT workspace across all channels. With 2 s
  // for delta and 1 s for other bands, the hop stays independent of record
  // length. Only time, band power and a resolved spectral peak are retained.
  function analyze(fs,n,step,seconds,indices){
    const w=Math.min(n,Math.round(seconds*fs));
    const N=2**Math.ceil(Math.log2(2*w)),df=fs/N;
    const count=Math.floor((n-w)/step)+1;
    const re=vec(N),im=vec(N),weight=vec(w);
    const last=Math.min(N/2,Math.ceil(45/df)+1),p=vec(last+1);
    let norm=0,mass=0;
    for(let j=0;j<w;j++){
      weight[j]=.5-.5*Math.cos(2*Math.PI*j/w);
      norm+=weight[j]**2;mass+=weight[j];
    }
    // Interior one-sided bin power is density multiplied by df.
    const scale=2/(N*norm);
    const rows=indices.map(band=>{
      const [,,lo,hi]=S.bands[band];
      return {band,lo,hi,first:Math.ceil(lo/df),stop:Math.min(N/2,Math.ceil(hi/df)),
        power:vec(count),freq:vec(count)};
    });
    return function scan(x){
      for(let frame=0;frame<count;frame++){
        const start=frame*step;
        let mean=0;
        for(let j=0;j<w;j++)mean+=weight[j]*x[start+j];
        mean/=mass;
        for(let j=0;j<w;j++)re[j]=(x[start+j]-mean)*weight[j];
        re.fill(0,w);im.fill(0);
        S.fft(re,im);
        let max=0;
        for(let k=0;k<=last;k++){
          p[k]=(re[k]**2+im[k]**2)*scale;
          if(k*df>=.5&&k*df<45&&p[k]>max)max=p[k];
        }
        for(const row of rows){
          let sum=0,best=max*.006,hz=0;
          for(let k=row.first;k<row.stop;k++)sum+=p[k];
          // A local maximum, not merely spillover from the next band.
          // Extra boundary bins allow interpolation across fractional fs.
          for(let k=Math.max(1,row.first-1);k<=Math.min(row.stop,last-1);k++){
            if(!(p[k]>best&&p[k]>p[k-1]&&p[k]>=p[k+1]))continue;
            const a=Math.log(Math.max(1e-16,p[k-1]/p[k])),c=Math.log(Math.max(1e-16,p[k+1]/p[k]));
            let f=(k+.5*(a-c)/(a+c))*df;
            // Snap uncertain boundary estimates within one fifth of a bin.
            if(Math.abs(f-row.lo)<.2*df)f=row.lo;
            if(f>=row.lo&&f<row.hi-.2*df){best=p[k];hz=f}
          }
          row.power[frame]=sum;
          row.freq[frame]=best>=sum*.14*df*seconds?hz:0;
        }
      }
      return rows;
    };
  }
  function detect(row,meta,notes,win,hop,duration,sensitivity){
    const {band,power,freq}=row,n=power.length;
    if(n<3)return;
    // Rolling ±8-second robust baseline using a small sorted queue.
    const radius=Math.ceil(8/hop),local=[],active=new Uint8Array(n);
    for(let i=0;i<Math.min(n,radius);i++)local.push(power[i]);
    local.sort((a,b)=>a-b);
    for(let i=0;i<n;i++){
      if(i>radius)local.splice(local.indexOf(power[i-radius-1]),1);
      if(i+radius<n){
        const value=power[i+radius];
        let lo=0,hi=local.length;
        while(lo<hi){
          const j=(lo+hi)>>1;
          if(local[j]<=value)lo=j+1;else hi=j;
        }
        local.splice(lo,0,value);
      }
      const m=local.length-1,q20=local[Math.floor(.2*m)],q35=local[Math.floor(.35*m)];
      const threshold=Math.max(1e-4,.10*local[m]/sensitivity,
        q20+Math.max(2*q20,8*(q35-q20))/sensitivity);
      active[i]=+(freq[i]>0&&power[i]>threshold);
    }
    // Bridge isolated missed frames. Discard isolated peaks and require
    // coverage of at least 1.5 oscillation cycles at the measured peak.
    for(let i=1;i<n-1;i++)if(active[i-1]&&active[i+1])active[i]=1;
    for(let i=0;i<n;){
      if(!active[i]){i++;continue}
      const begin=i;
      let peak=i,energy=0;
      while(i<n&&active[i]){
        if(freq[i]&&power[i]>power[peak])peak=i;
        const left=i===0?0:win/2+(i-.5)*hop;
        const right=i===n-1?duration:win/2+(i+.5)*hop;
        energy+=power[i]*(right-left);
        i++;
      }
      const start=begin===0?0:win/2+(begin-.5)*hop;
      const end=i===n?duration:win/2+(i-.5)*hop;
      const hz=freq[peak],amp=Math.sqrt(power[peak]);
      if(i-begin<2||end-start<1.5/hz)continue;
      notes.push({start,end,time:win/2+peak*hop,hz,amp,power:power[peak],energy,
        channel:meta.index,sensor:meta.sensor,region:meta.region,color:meta.color,
        band,pitch:pitch(hz),velocity:velocity(amp),midiChannel:voice(meta.index)});
    }
  }
  function run(rows,fs,names=[],opt={}){
    const n=rows?.[0]?.length;
    if(!Array.isArray(rows)||!Number.isFinite(fs)||fs<15.999||fs>4096.1||
      !Number.isInteger(n)||n<Math.round(fs)||rows.some(x=>x?.length!==n||!x.every(Number.isFinite)))
      throw Error('Invalid piano roll input');
    const sensitivity=Number.isFinite(opt.sensitivity)?clip(opt.sensitivity,.5,2):1;
    const factor=Math.ceil(fs/256),analysisFs=fs/factor,length=Math.ceil(n/factor);
    const prepare=reduceRate(factor);
    const duration=n/fs,step=Math.max(1,Math.round(analysisFs*.1)),hop=step/analysisFs;
    const bands=S.bands.map((_,i)=>i).filter(i=>S.bands[i][2]<fs/2);
    const notes=[],sensors=rows.map((_,index)=>{
      const sensor=String(names[index]??('Ch '+(index+1))),group=region(sensor);
      return {index,sensor,region:group,color:colors[group]};
    });
    const window=Math.round(analysisFs)/analysisFs;
    const deltaWindow=Math.min(length,Math.round(2*analysisFs))/analysisFs;
    const fast=analyze(analysisFs,length,step,1,bands.filter(b=>b>0));
    const slow=analyze(analysisFs,length,step,2,[0]);
    rows.forEach((x,index)=>{
      const y=prepare(x);
      for(const row of fast(y))detect(row,sensors[index],notes,window,hop,duration,sensitivity);
      for(const row of slow(y))detect(row,sensors[index],notes,deltaWindow,hop,duration,sensitivity);
    });
    notes.sort((a,b)=>a.start-b.start||a.channel-b.channel||a.band-b.band);
    return {notes,duration,fs,analysisFs,window,deltaWindow,hop,bands,sensors,sensitivity};
  }

  // Standard MIDI File format 0. One track, 480 ticks per quarter at
  // 120 BPM gives 960 ticks per second. No device-specific routing or labels.
  function midi(notes,{speed=1,duration=0}={}){
    if(!Number.isFinite(speed)||speed<=0||!Number.isFinite(duration)||duration<0)
      throw Error('Invalid piano roll timing');
    const tick=t=>Math.round(t*960/speed),events=[],buckets=new Map();
    for(const note of notes){
      if(!Number.isFinite(note.start)||!Number.isFinite(note.end)||note.start<0||note.end<=note.start)continue;
      const ch=note.midiChannel??voice(note.channel??0),key=note.pitch??pitch(note.hz);
      const v=note.velocity??velocity(note.amp??1);
      if(!Number.isInteger(ch)||ch<0||ch>15||!Number.isInteger(key)||key<0||key>127||!Number.isFinite(v))continue;
      const id=ch*128+key,a=tick(note.start),b=Math.max(a+1,tick(note.end));
      if(!buckets.has(id))buckets.set(id,[]);
      buckets.get(id).push({a,b,v:clip(Math.round(v),1,127)});
    }
    // Overlapping identical (channel, pitch) intervals share one gate.
    // Adjacent notes rearticulate, always sending note-off before note-on.
    for(const [id,intervals] of buckets){
      const ch=id>>7,key=id&127;
      intervals.sort((x,y)=>x.a-y.a);
      for(let i=0;i<intervals.length;){
        let {a,b,v}=intervals[i++];
        while(i<intervals.length&&intervals[i].a<b){
          b=Math.max(b,intervals[i].b);v=Math.max(v,intervals[i++].v);
        }
        events.push([a,0x90+ch,key,v],[b,0x80+ch,key,0]);
      }
    }
    events.sort((x,y)=>x[0]-y[0]||x[1]-y[1]||x[2]-y[2]);
    const track=[0,255,81,3,7,161,32]; // 500000 µs per quarter
    function delta(t){
      if(!Number.isInteger(t)||t<0||t>0x0fffffff)throw Error('Invalid MIDI delta');
      let shift=0;
      while(t>>>(shift+7))shift+=7;
      for(;shift>0;shift-=7)track.push(128|((t>>>shift)&127));
      track.push(t&127);
    }
    let now=0;
    for(const [t,status,key,value] of events){
      delta(t-now);track.push(status,key,value);now=t;
    }
    delta(Math.max(0,tick(duration)-now));track.push(255,47,0);
    const bytes=new Uint8Array(22+track.length);
    bytes.set([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107]);
    new DataView(bytes.buffer).setUint32(18,track.length);
    bytes.set(track,22);
    return bytes;
  }
  return {run,midi,region,colors,pitch,velocity};
}
const Roll=typeof module!=='undefined'?createRoll(require('./signal.js')):createRoll(Signal);
if(typeof module!=='undefined')module.exports=Roll;
