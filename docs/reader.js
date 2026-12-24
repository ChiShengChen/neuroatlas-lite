/* Local recordings. One unit (µV), one sample clock. No persistence or network calls. */
const Records = (() => {
  const strings=typeof module==='undefined'?I18n:require('./i18n.js');
  const positions = {
    FP1:[-.31,-.855], FPZ:[0,-.92], FP2:[.31,-.855],
    AF7:[-.52,-.745],AF3:[-.25,-.68],AFZ:[0,-.7],AF4:[.25,-.68],AF8:[.52,-.745],
    F7:[-.75,-.52], F5:[-.56,-.47], F3:[-.38,-.445], F1:[-.19,-.465], FZ:[0,-.465],
    F2:[.19,-.465],F4:[.38,-.445],F6:[.56,-.47], F8:[.75,-.52],
    FT7:[-.86,-.27],FC5:[-.64,-.24],FC3:[-.425,-.22],FC1:[-.21,-.225],FCZ:[0,-.23],
    FC2:[.21,-.225],FC4:[.425,-.22],FC6:[.64,-.24],FT8:[.86,-.27],
    T7:[-.9,0],C5:[-.67,0], C3:[-.445,0],C1:[-.22,0], CZ:[0,0], C2:[.22,0],C4:[.445,0],C6:[.67,0],T8:[.9,0],
    TP7:[-.86,.27],CP5:[-.64,.24],CP3:[-.425,.22],CP1:[-.21,.225],CPZ:[0,.23],
    CP2:[.21,.225],CP4:[.425,.22],CP6:[.64,.24],TP8:[.86,.27],
    P7:[-.75,.52],P5:[-.56,.47], P3:[-.38,.445],P1:[-.19,.465], PZ:[0,.465], P2:[.19,.465],P4:[.38,.445],P6:[.56,.47], P8:[.75,.52],
    PO7:[-.52,.745],PO3:[-.25,.68],POZ:[0,.7],PO4:[.25,.68],PO8:[.52,.745],
    O1:[-.31,.855],OZ:[0,.92], O2:[.31,.855],
    // Schematic outer ring. T9/T10 lie beyond T7/T8, Iz behind Oz.
    T9:[-.988,0],T10:[.988,0],IZ:[0,.994]
  };
  function key(label) {
    let s = label.toUpperCase().replace(/^EEG[\s:_-]*/,'').replace(/\s+/g,'').replace(/[-_](REF|AVG|LE|A1|A2|M1|M2|AR|CAR|RE)$/,'').replace(/\.+$/,'');
    return ({T3:'T7',T4:'T8',T5:'P7',T6:'P8'})[s] || s;
  }
  const xy = name => Object.hasOwn(positions,key(name)) ? positions[key(name)] : undefined;
  const aux = name => /^(?:I{1,3}|MK|EKG.*|ECG.*|[LRHV]?EOG.*|EMG.*|RESP.*|PULSE.*|SPO2.*|STATUS.*|EVENT.*|TRIG.*|MARK.*|PHOTIC.*|DC\d+|IBI|HR|TEMP.*|EXG.*|GSR.*|ANNOTATIONS?|STIM.*|SYNC.*|A[12]|M[12])$/.test(key(name));
  const check = (ok,key,...args) => { if(!ok)throw strings.problem(key,...args); };
  function meta(names,fs,count) {
    check(names.length>0 && names.length<=128,'badChannels');
    check(Number.isFinite(fs) && fs>=16 && fs<=4096,'badRate');
    check(count>=Math.ceil(fs*2),'tooShort');
    check(names.every(n=>n.length>0&&n.length<=96&&!/[\x00-\x1f\x7f]/.test(n)),'badName');
    check(new Set(names.map(x=>x.toUpperCase())).size===names.length,'duplicates');
    return {names,fs,count,duration:count/fs,excluded:[],events:[]};
  }
  function memory(names,fs,data,format){
    return {...meta(names,fs,data[0].length),format,data,
      slice(a,b){return data.map(x=>x.slice(a,b))}};
  }
  function demo(){
    const names='Fp1 Fp2 F7 F3 Fz F4 F8 T7 C3 Cz C4 T8 P7 P3 Pz P4 P8 O1 O2'.split(' ');
    const fs=256, N=120*fs, tau=Math.PI*2;
    let seed=912031;
    const noise=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)-.5;
    const env=(x,w)=>Math.exp(-.5*(x/w)**2);
    const data=names.map((name,c)=>{
      const [x,y]=xy(name);
      const post=env(y-.68,.52)*(.8+.2*Math.cos((x+.28)*4));
      const ant=env(y+.64,.48);
      const channel=new Float32Array(N);
      let brown=0,pink=0;
      const phase=noise()*5;
      for(let i=0;i<N;i++){
        const t=i/fs, s=Math.sin;
        const burst=(p,w)=>env((t%30)-p,w);
        brown=.953*brown+4.6*noise();
        pink=.58*pink+5.6*noise();
        const a=4+post*(5+14*burst(5,1.8)+8*burst(15,1.9)+19*burst(22,2.5))+2.4*s(2.3*t+x);
        const alpha=a*s(tau*10.1*t+2*s(t*1.19)+.65*x+1.2*y+.85*s(.7*t+c))
          +(2+4*post)*s(tau*11.8*t+2.3*s(1.8*t)+phase+t*.16*c);
        const theta=(3.3+ant*4+7*burst(9,2)+4*burst(27,1.5))*s(tau*5.65*t+3.9*s(t*1.2)+phase+2.1*s(t+x+c));
        const delta=(4+ant*6+6*burst(17,2))*s(tau*1.78*t+1.9*s(1.8*t+x)+phase*.4);
        const beta=(1.7+8*burst(12,1.7)+5*burst(26,2.3))*s(tau*18*t+12*s(1.58*t+y)+phase)+
          (1+4*burst(3,1.25)+2*burst(19,2))*s(tau*23.5*t+5*s(t*2.5)+c+t*phase);
        const g=(.7+2.2*burst(18,1.7))*s(tau*33*t+6*s(t*2.7)+c*1.4+t*phase);
        channel[i]=brown+pink+alpha+theta+delta+beta+g+ant*36*burst(11.5,.13);
      }
      return channel;
    });
    return {...memory(names,fs,data,'DEMO'),get name(){return strings.t('demoName')},sample:true};
  }

  const units = u => ({'uv':1,'mv':1e3,'v':1e6,'nv':.001})[u.toLowerCase().replace(/[µμ]/g,'u').trim()];
  // EDF+/BDF+ time-annotated lists use U+0015 between onset and
  // duration. A missing duration and a recorded zero are different.
  function readTAL(entry,origin,rec){
    const [when,...notes]=entry.split('\x14');
    const [onset,span]=when.split('\x15');
    if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(onset))return;
    const time=Number(onset)-origin;
    if(!Number.isFinite(time)||time<0||time>=rec.duration)return;
    const duration=span&&/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(span)?Number(span):NaN;
    const timed=Number.isFinite(duration)&&Number.isFinite(time+duration);
    for(const label of notes){
      if(rec.events.length>=5000)break;
      if(label)rec.events.push({time,label:label.slice(0,120),...(timed?{duration}:{})});
    }
  }
  const eventSpan=v=>Number.isFinite(v.duration)?' · '+v.duration+' s':'';
  function annotations(events){
    return [['onset','duration','end','label'],...events.map(v=>{
      const timed=Number.isFinite(v.duration);
      return [v.time,timed?v.duration:'',timed?v.time+v.duration:'',v.label];
    })];
  }
  function edf(buffer,mode) {
    const v = new DataView(buffer);
    const ascii=(i,n)=>new TextDecoder('latin1').decode(new Uint8Array(buffer,i,n)).replace(/\0/g,'').trim();
    check(v.byteLength>=256,'headerShort');
    const bdf=v.getUint8(0)===255 && ascii(1,7)==='BIOSEMI';
    check(bdf || ascii(0,8)==='0','headerUnknown');
    const width=bdf?3:2;
    const number=(i,n)=>{const s=ascii(i,n); return s===''?NaN:Number(s)};
    const ns=number(252,4), first=number(184,8), seconds=number(244,8), code=ascii(192,44);
    check(!/^(EDF|BDF)\+D/i.test(code),'discontinuous');
    check(Number.isInteger(ns)&&ns>0&&ns<=1024&&Number.isInteger(first)&&first>=256*(ns+1)&&first<=v.byteLength&&Number.isFinite(seconds)&&seconds>0,'headerBad');
    let offset=256;
    const column=(n,num=false)=>{let x=Array.from({length:ns},(_,i)=>(num?number:ascii)(offset+i*n,n));offset+=n*ns;return x};
    const names=column(16);column(80);
    const dim=column(8),p0=column(8,true),p1=column(8,true),d0=column(8,true),d1=column(8,true);
    column(80);
    const samples=column(8,true);
    let bytes=0;
    const all=names.map((label,i)=>{
      const n=samples[i], byte=bytes;
      check(Number.isInteger(n)&&n>0,'samplesBad');
      bytes+=n*width;
      return {label:label||('Ch '+(i+1)),n,byte,i,annotation:/^(EDF|BDF) Annotations/i.test(label)};
    });
    let nr=number(236,8);
    if(nr===-1)nr=(v.byteLength-first)/bytes;
    check(Number.isInteger(nr)&&nr>0&&first+nr*bytes===v.byteLength,'truncated');
    const candidates=all.filter(x=>!x.annotation&&(mode==='tracks'||!aux(x.label)));
    const voltage=candidates.filter(({i})=>units(dim[i]));
    check(voltage.length,'noVoltage');
    const priority=voltage.filter(x=>xy(x.label)||/^EEG/i.test(x.label));
    const groups=new Map();
    for (const {n} of priority.length?priority:voltage) groups.set(n,(groups.get(n)||0)+1);
    const m=[...groups].sort((a,b)=>b[1]-a[1]||b[0]-a[0])[0][0];
    const channels=voltage.filter(x=>x.n===m);
    const extra=[];
    for(const ch of all){
      if(!channels.includes(ch)){
        const j=ch.i;
        if(ch.annotation||!units(dim[j])||![p0[j],p1[j],d0[j],d1[j]].every(Number.isFinite)||
           p0[j]===p1[j]||d1[j]<=d0[j]||ch.n/seconds>65536)continue;
        extra.push(ch);
      }
      const i=ch.i;
      check([p0[i],p1[i],d0[i],d1[i]].every(Number.isFinite)&&p0[i]!==p1[i]&&d1[i]>d0[i],
        'calibration',ch.label);
      ch.scale=(p1[i]-p0[i])*units(dim[i])/(d1[i]-d0[i]);
      ch.bias=p0[i]*units(dim[i])-d0[i]*ch.scale;
    }
    // Channel-local clocks. Decode only the requested interval, including 24-bit BDF.
    function read({byte,scale,bias,n:m},a,b){
      const col=new Float32Array(b-a);
      let z=0;
      for(let k=a;k<b;){
        const rec=Math.floor(k/m), j=k%m, end=Math.min(b-k,m-j);
        let o=first+rec*bytes+byte+j*width;
        for(let i=0;i<end;i++,o+=width){
          const value=bdf?v.getUint16(o,true)+65536*v.getInt8(o+2):v.getInt16(o,true);
          col[z++]=value*scale+bias;
        }
        k+=end;
      }
      return col;
    }
    const track=ch=>({name:ch.label,fs:ch.n/seconds,count:nr*ch.n,duration:nr*seconds,slice:(a,b)=>read(ch,a,b)});
    if(mode==='tracks')return [...channels,...extra].map(track);
    const result=meta(channels.map(x=>x.label),m/seconds,nr*m);
    result.format=(bdf?'BDF':'EDF')+(/\+[CD]/.test(code)?'+':'');
    result.excluded=all.filter(x=>!x.annotation&&!channels.includes(x)).map(x=>x.label);
    result.auxiliary=extra.map(track);
    // Non-voltage sync channels keep their digital counts and never enter EEG analysis.
    result.sync=all.filter(x=>!x.annotation&&!units(dim[x.i])&&/^(?:STI[ _]?\d*|TTL|TRIG|STATUS|SYNC|PHOTO)/i.test(x.label))
      .map(ch=>({...track({...ch,scale:1,bias:0}),digital:true}));
    result.slice=(a,b,only)=>channels.map((ch,i)=>only===undefined||i===only?read(ch,a,b):null);
    const tal=all.filter(x=>x.annotation);
    if(tal.length){
      const utf8=new TextDecoder();
      let origin=0;
      for(let rec=0;rec<nr&&result.events.length<5000;rec++){
        for(const {byte,n} of tal){
          const str=utf8.decode(new Uint8Array(buffer,first+rec*bytes+byte,n*width));
          if(!rec && byte===tal[0].byte) origin=parseFloat(str)||0;
          for(const entry of str.split('\0')){
            if(result.events.length>=5000)break;
            readTAL(entry,origin,result);
          }
        }
      }
    }
    return result;
  }

  function rows(text){
    check(!text.includes('\0'),'utf8');
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(x=>x.trim()&&!/^\s*#/.test(x));
    check(lines.length>=3,'emptyCsv');
    const sep=lines[0].includes('\t')?'\t':lines[0].includes(';')?';':',';
    const split=s=>s.split(sep).map(x=>x.trim().replace(/^"(.*)"$/,'$1').trim());
    const header=split(lines.shift());
    check(header.length<=256&&header.every(x=>x&&!Number.isFinite(Number(x))),'csvHeader');
    const time=header.findIndex(x=>/^(?:time|timestamp|seconds?|sec|t|時間)(?:[\s_[\](]*m?s[\])]?)?$/i.test(x));
    const factor=time>=0&&/ms/i.test(header[time])?.001:1;
    const t=i=>{const s=split(lines[i])[time];return s?Number(s)*factor:NaN};
    const fs=time<0?null:(lines.length-1)/(t(lines.length-1)-t(0));
    if(time>=0)check(Number.isFinite(fs)&&fs>=15.999&&fs<=4096.1,'badTime');
    return {lines,split,header,time,factor,fs:fs&&Math.round(fs*1000)/1000};
  }
  function csv(table,fs,unit='uV',mode){
    const {lines,split,header,time,factor}=table;
    fs=table.fs||Number(fs);
    const scale=units(unit);
    check(scale,'badUnits');
    const columns=header.map((s,i)=>({name:s.replace(/\s*[(\[](?:[umµμn]?V)[)\]]$/i,''),i})).filter(x=>x.i!==time&&!/^sample(_?index)?$|^index$/i.test(x.name));
    const isPulse=x=>/^(?:TTL|TRIG|STATUS|SYNC|PHOTO)/i.test(x.name);
    const used=columns.filter(x=>mode==='tracks'||(!isPulse(x)&&!aux(x.name)));
    const extra=mode==='tracks'?[]:columns.filter(x=>isPulse(x)||/^(?:EMG|[LRHV]?EOG|ECG|EKG|EXG)/.test(key(x.name))).slice(0,16);
    const names=used.map(x=>x.name);
    meta(names,fs,lines.length);
    const data=names.map(()=>new Float32Array(lines.length));
    const factorFor=x=>units((header[x.i].match(/[(\[]([umµμn]?V)[)\]]$/i)||[])[1]||unit);
    for(const x of extra){x.data=new Float32Array(lines.length);x.scale=isPulse(x)?1:factorFor(x)}
    const scales=used.map(x=>mode==='tracks'?factorFor(x):scale);
    let last;
    for(let i=0;i<lines.length;i++){
      const fields=split(lines[i]), num=j=>fields[j]?Number(fields[j]):NaN;
      check(fields.length===header.length,'rowSize',i+2);
      if(time>=0){
        const t=num(time)*factor;
        check(Number.isFinite(t)&&(!i || (t>last&&Math.abs((t-last)*fs-1)<.35)),'rowGap',i+2);
        last=t;
      }
      for(let j=0;j<used.length;j++){
        const value=num(used[j].i)*scales[j];
        check(Number.isFinite(value)&&Math.abs(value)<1e15,'rowMissing',i+2,names[j]);
        data[j][i]=value;
      }
      for(const x of extra){
        const v=num(x.i)*x.scale;
        if(!Number.isFinite(v)||Math.abs(v)>=1e15)x.invalid=true;
        else x.data[i]=v;
      }
    }
    const track=(name,x)=>({name,fs,count:x.length,duration:x.length/fs,slice:(a,b)=>x.subarray(a,b)});
    if(mode==='tracks')return data.map((x,i)=>track(names[i],x));
    const sync=extra.filter(x=>!x.invalid&&isPulse(x)).map(x=>({...track(x.name,x.data),digital:true}));
    const auxiliary=extra.filter(x=>!x.invalid&&!isPulse(x)).map(x=>track(x.name,x.data));
    return {...memory(names,fs,data,'CSV'),sync,auxiliary,excluded:header.filter((_,i)=>i!==time&&!used.some(x=>x.i===i))};
  }
  // Four imagery classes with class-specific, partial 11/21 Hz suppression.
  // The class effect is planted, so this only checks the workflow.
  function miDemo(){
    const names='Fz FC3 FC1 FCz FC2 FC4 C5 C3 C1 Cz C2 C4 C6 CP3 CP1 CPz CP2 CP4 P1 Pz P2 POz'.split(' ');
    const fs=128,trials=48,every=6,n=trials*every*fs,tau=2*Math.PI;
    let seed=2024;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const labels=['left hand','right hand','feet','tongue'],order=[];
    for(let b=0;b<trials/4;b++){const q=labels.slice();for(let i=3;i>0;i--){const j=Math.floor(random()*(i+1));[q[i],q[j]]=[q[j],q[i]]}order.push(...q)}
    const events=order.map((label,i)=>({label,time:i*every+1.5,duration:4}));
    const centre=[[-4,0],[4,0],[0,0],[0,-2]];
    const place=name=>[/^[A-Z]*Z$/i.test(name)?0:(d=>d%2?-(d+1):d)(+name.match(/\d/)[0]),{F:3,FC:1.5,C:0,CP:-1.5,P:-3,PO:-4}[name.replace(/[z\d]/gi,'').toUpperCase()]];
    const osc=centre.map((_,k)=>{
      let phase=k,amp=1;
      return Float32Array.from({length:n},(_,i)=>{
        const t=i/fs,e=Math.min(trials-1,Math.floor(t/every)),dt=t-events[e].time,on=dt>.3&&dt<4;
        const target=on&&labels.indexOf(order[e])===[1,0,2,3][k]?.25:1;
        amp+=(target-amp)*.03;phase+=tau*(11+.4*(k-1.5)+1.6*(random()-.5))/fs;
        return amp*(9*Math.cos(phase)+3.5*Math.cos(2*phase));
      });
    });
    const data=names.map(name=>{
      const [x,y]=place(name),gain=centre.map(([a,b])=>Math.exp(-((x-a)**2+(y-b)**2)/7));
      let brown=0;
      return Float32Array.from({length:n},(_,i)=>{
        brown=.95*brown+2.2*(random()-.5);let v=brown+4*(random()-.5);
        for(let k=0;k<4;k++)v+=gain[k]*osc[k][i];
        return v;
      });
    });
    return {...memory(names,fs,data,'DEMO'),name:'運動想像合成範例',sample:true,miDemo:true,events,trial:{start:-1.5,cue:1.25,end:4,rest:4.5}};
  }
  return {demo,miDemo,edf,rows,csv,key,xy,eventSpan,annotations};
})();
if(typeof module!=='undefined')module.exports=Records;
