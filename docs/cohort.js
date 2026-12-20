/* Local EEG quality, recording summaries and event averages. Inputs are raw µV. */
'use strict';
function createCohort(R,S){
  const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
  function median(a){const v=Array.from(a).sort((x,y)=>x-y),k=v.length>>1;return v.length%2?v[k]:(v[k-1]+v[k])/2}
  function corr(a,b){
    let x=0,y=0,z=0,u=0,v=0;
    for(let i=0;i<a.length;i++){x+=a[i];y+=b[i];z+=a[i]*b[i];u+=a[i]*a[i];v+=b[i]*b[i]}
    const n=a.length,d=Math.sqrt(Math.max(0,u-x*x/n)*Math.max(0,v-y*y/n));
    return d?Math.min(1,Math.max(-1,(z-x*y/n)/d)):0
  }
  function neighbors(names,i,skip=[]){
    const p=R.xy(names[i]);if(!p)return [];
    return names.flatMap((name,j)=>{
      const q=R.xy(name);if(!q||j===i||skip.includes(j))return [];
      const d=Math.hypot(p[0]-q[0],p[1]-q[1]);
      return d>1e-6?[{j,d}]:[]
    }).sort((a,b)=>a.d-b.d).slice(0,4)
  }
  function quality(names,rows,bids=[]){
    const SD=rows.map(x=>{const m=mean(x);return Math.sqrt(x.reduce((s,v)=>s+(v-m)**2,0)/x.length)});
    const typical=median(SD.filter(x=>x>.05))||1;
    return names.map((name,i)=>{
      const adj=neighbors(names,i),near=adj.length?median(adj.map(({j})=>Math.abs(corr(rows[i],rows[j])))):null;
      const sd=SD[i],reasons=[];
      if(sd<.05)reasons.push('flat');
      else if(rows.length>=4&&(sd>5*typical||sd<.1*typical))reasons.push('scale');
      if(adj.length>=3&&near<.1&&sd>1.5*typical)reasons.push('weak');
      if(bids.includes(name))reasons.push('bids');
      return {name,i,sd,near,reasons}
    })
  }
  async function summarize(rec,all=false,stop=()=>false){
    const step=Math.round(rec.fs*30),n=rec.names.length,sums=Array.from({length:n},()=>[0,0,0,0,0]),bad=new Array(n).fill(0);
    let parts=0,used=0;
    for(let j=0;j<rec.count;){
      if(stop())throw Error('cancel');
      const end=(rec.count-j<=step+Math.ceil(2*rec.fs)&&all)?rec.count:Math.min(j+step,rec.count);
      const x=rec.slice(j,end),q=quality(rec.names,x,rec.bad);
      x.forEach((r,i)=>{const p=S.spectrum(r,rec.fs);
        p.abs.forEach((v,k)=>sums[i][k]+=v*r.length);if(q[i].reasons.length)bad[i]++});
      parts++;used+=end-j;j=end;if(!all)break;
      if(!(parts%4))await new Promise(r=>setTimeout(r,0))
    }
    const channels=sums.map((row,i)=>({name:rec.names[i],abs:row.map(v=>v/used),alerts:bad[i]}));
    return {file:rec.name,subject:rec.subject||'',condition:rec.condition||'',Hz:rec.fs,seconds:used/rec.fs,parts,channels,alerts:bad.filter(Boolean).length,
      power:sums[0].map((_,i)=>mean(channels.map(c=>c.abs[i]))),sha256:rec.digest||'',inputs:rec.inputs||[]}
  }
  function baseline(r,a,pad=0){const m=mean(r.subarray(pad,pad+a));return Float64Array.from(r,v=>v-m)}
  function epochs(rec,i,label,pre=.2,post=.8,margin=0){
    const fs=rec.fs,a=Math.round(fs*pre),b=Math.round(fs*post),pad=Math.round(fs*margin);
    if(!(a>0&&b>1&&a+b<=fs*10&&pad>=0&&pad<=fs*2&&rec.names[i]!=null))throw Error('epoch');
    const events=rec.events.filter(e=>!e.exclude&&(Array.isArray(label)?label.includes(e.label):e.label===label)),trials=[],ids=[],avg=new Float64Array(a+b);
    let dropped=0;
    for(const e of events){
      const zero=Math.round(fs*e.time),left=zero-a-pad,right=zero+b+pad;
      if(left<0||right>rec.count||!Number.isFinite(zero)){dropped++;continue}
      if((trials.length+1)*(right-left)>6000000)throw Error('size');
      const x=baseline(rec.slice(left,right,i)[i],a,pad);
      for(let j=0;j<a+b;j++)avg[j]+=x[j+pad];
      trials.push(x);ids.push(zero)
    }
    if(!trials.length)throw Error('noEpochs');
    const times=Array.from(avg,(_,j)=>(j-a)/fs);
    let peak=-Infinity,latency=null,area=0,k=0;
    avg.forEach((v,j)=>{v=avg[j]=v/trials.length;
      if(times[j]>=.3&&times[j]<=.6){area+=v;k++;if(v>peak){peak=v;latency=times[j]}}
    });
    return {label,trials,avg,times,ids,fs,a,pad,dropped,latency,peak:k?peak:null,amplitude:k?area/k:null}
  }
  function tsv(text){
    const [h,...lines]=text.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/),keys=h.split('\t');
    return lines.filter(l=>l.trim()).map(l=>{const cols=l.split('\t');return Object.fromEntries(keys.map((k,i)=>[k,cols[i]??'']))})
  }
  const path=f=>f.webkitRelativePath||f.name;
  function catalog(files){
    const all=Array.from(files),bids=all.some(f=>/\/?dataset_description\.json$/i.test(f.name));
    return all.filter(f=>!/(^|\/)(derivatives|sourcedata|\.git)\//i.test(path(f))&&
      (bids?/_eeg\.(edf|bdf|vhdr|fdt|csv|tsv)$/i:/\.(edf|bdf|vhdr|fdt|csv)$|_eeg\.tsv$/i).test(f.name)).map(f=>{
      const p=path(f),stem=p.replace(/\.[^.]+$/,''),sub=stem.replace(/_eeg$/i,''),dir=p.slice(0,p.lastIndexOf('/')+1);
      const find=k=>all.find(g=>path(g)===k);
      const key=s=>new RegExp('(?:^|_)'+s+'-([^_.]+)').exec(f.name)?.[1];
      const side=k=>find(sub+'_'+k+'.tsv');
      const id=f.name.match(/^S(\d{3})R(\d+)\.edf$/i);
      return {f,path:p,subject:key('sub')||id?.[1]||'',condition:key('task')||(id?'R'+id[2]:''),events:side('events'),ch:side('channels'),json:find(stem+'.json'),data:find(stem+'.eeg'),markers:find(stem+'.vmrk'),local:n=>find(dir+n)}
    }).sort((a,b)=>a.path.localeCompare(b.path))
  }
  function brainVision(header,bytes,markers){
    const cfg=Object.fromEntries(header.split(/\r?\n/).filter(l=>l.includes('=')).map(l=>[l.split('=')[0].trim(),l.slice(l.indexOf('=')+1).trim()]));
    const n=+cfg.NumberOfChannels,fs=1e6/+cfg.SamplingInterval,fmt=cfg.BinaryFormat,width=fmt==='IEEE_FLOAT_32'||fmt==='INT_32'?4:2;
    const count=bytes.byteLength/n/width;
    if(cfg.DataFormat!=='BINARY'||cfg.DataOrientation!=='MULTIPLEXED'||!['INT_16','UINT_16','IEEE_FLOAT_32','INT_32'].includes(fmt)||!Number.isInteger(n)||n<1||n>256||!Number.isInteger(count)||!(fs>=16&&fs<=4096&&count>=2*fs))throw Error('format');
    const view=new DataView(bytes),names=[],cols=[],excluded=[],events=[];
    for(let j=0;j<n;j++){
      const [name,,resolution,unit]=(cfg['Ch'+(j+1)]||'').split(',');
      const gain=({V:1e6,mV:1000,uV:1,'µV':1,'μV':1,nV:.001})[unit||'µV']*Number(resolution||1);
      if(!name||!isFinite(gain)||!gain||/^(?:EOG|[HV]EOG|ECG|EMG|TRIG|STATUS|STI)/i.test(name)){excluded.push(name);continue}
      names.push(name);cols.push({j,gain})
    }
    if(!names.length||names.length>128||new Set(names).size!==names.length)throw Error('format');
    for(const l of markers.split(/\r?\n/))if(/^Mk\d+=/.test(l)){
      const [type,label,pos,len]=l.slice(l.indexOf('=')+1).split(',');
      if(type!=='New Segment'&&+pos>=1&&+pos<=count)events.push({time:(+pos-1)/fs,label:label||type,duration:(+len||0)/fs})
    }
    return {names,excluded,count,events,fs,format:'BrainVision',duration:count/fs,slice:(a,b,one)=>cols.map(({j,gain},i)=>one!=null&&one!==i?null:Float32Array.from({length:b-a},(_,k)=>{
      const offset=((k+a)*n+j)*width,v=gain*view[fmt==='IEEE_FLOAT_32'?'getFloat32':fmt==='INT_32'?'getInt32':fmt==='UINT_16'?'getUint16':'getInt16'](offset,true);
      if(!Number.isFinite(v))throw Error('format');return v
    }))}
  }
  async function open(item,rate,unit='uV'){
    const {f,ch,events,json}=item,inputs=[];
    async function read(file,text=false){
      if(!file)throw Error('format');
      const data=await file.arrayBuffer(),hash=globalThis.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join(''):'';
      inputs.push({file:file.name,bytes:data.byteLength,sha256:hash});
      return text?new TextDecoder().decode(data):data
    }
    const entries=ch?tsv(await read(ch,true)):[];
    const meta=json?JSON.parse(await read(json,true)):{};
    let rec;
    if(/\.[eb]df$/i.test(f.name))rec=R.edf(await read(f));
    else if(/\.vhdr$/i.test(f.name)){
      const h=await read(f,true),pair=(key,fallback)=>item.local(h.match(new RegExp('^'+key+'=(.+)$','mi'))?.[1]?.trim())||fallback;
      const m=pair('MarkerFile',item.markers);
      rec=brainVision(h,await read(pair('DataFile',item.data)),m?await read(m,true):'')
    }else if(/\.fdt$/i.test(f.name)){
      if(!entries.length||!meta.SamplingFrequency||meta.RecordingType&&meta.RecordingType!=='continuous')throw Error('format');
      const rows=entries.map(({name,units},i)=>'Ch'+(i+1)+'='+name+',,1,'+String(units).replace('micro','µ'));
      rec=brainVision(['DataFormat=BINARY','DataOrientation=MULTIPLEXED','BinaryFormat=IEEE_FLOAT_32','NumberOfChannels='+entries.length,'SamplingInterval='+1e6/meta.SamplingFrequency,...rows].join('\n'),await read(f),'');
      rec.format='EEGLAB FDT';
      if(meta.RecordingDuration>0&&Math.abs(rec.duration-meta.RecordingDuration)>1)throw Error('format')
    }else rec=R.csv(R.rows(await read(f,true)),meta.SamplingFrequency||rate,unit);
    if(meta.SamplingFrequency&&Math.abs(+meta.SamplingFrequency-rec.fs)>.01)throw Error('rate');
    if(ch){
      rec.bad=entries.filter(o=>o.status==='bad').map(o=>o.name);
      const omit=entries.filter(x=>x.type&&x.type!=='EEG').map(x=>x.name),old=rec.slice;
      const keep=rec.names.map((_,i)=>i).filter(i=>!omit.includes(rec.names[i]));
      if(!keep.length)throw Error('format');
      if(keep.length<rec.names.length){
        rec.excluded.push(...rec.names.filter(x=>omit.includes(x)));rec.names=keep.map(i=>rec.names[i]);
        rec.slice=(a,b,i)=>{const x=old(a,b,i==null?undefined:keep[i]);return keep.map(j=>x[j])}
      }
    }
    if(events)rec.events=tsv(await read(events,true)).flatMap(e=>{
      const time=+e.onset,duration=+e.duration;
      if(!Number.isFinite(time)||!e.onset||time<0||time>=rec.duration)return [];
      return [{time,code:e.value,label:[e.trial_type,e.value,e.stim_type].find(s=>s&&s!=='n/a')||'event',...(e.duration&&duration>=0?{duration}:{})}]
    });
    return Object.assign(rec,{name:f.name,subject:item.subject,condition:item.condition||meta.TaskName||'',inputs,digest:inputs.find(o=>o.file===f.name)?.sha256})
  }
  return {baseline,quality,neighbors,mean,median,corr,summarize,epochs,catalog,brainVision,tsv,open}
}
if(typeof module!=='undefined')module.exports=createCohort;
