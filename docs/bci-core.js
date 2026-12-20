/* Streaming signal tools. Raw rows stay in memory until an explicit local export. */
'use strict';
const NeuroBCI=(()=>{
  const stream=typeof module==='undefined'?VisionStream:require('./vision-stream.js');
  const names='P7 P5 P3 P1 Pz P2 P4 P6 P8 PO7 PO3 POz PO4 PO8 O1 Oz O2'.split(' ');
  const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const norm=a=>Math.sqrt(dot(a,a));
  const vector=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
  function unit(a){
    const d=norm(a);
    if(!(d>1e-9)||!Number.isFinite(d))throw Error('flat');
    return a.map(x=>x/d)
  }
  function stats(rows){
    if(rows.length<100)return null;
    const series=names.map((_,i)=>rows.slice(-100).map(a=>a[i+2]));
    const channels=series.map(a=>{
      const m=mean(a),ac=a.map(v=>v-m),sd=norm(ac)/10;
      return {sd,bad:sd<.05||Math.max(...ac.map(Math.abs))>150,ac}
    });
    const oz=channels[15],power=vector(45,k=>{
      let r=0,i=0,w=0;
      oz.ac.forEach((x,t)=>{
        const h=.5-.5*Math.cos(2*Math.PI*t/99),phase=2*Math.PI*t*(k+1)/100;
        w+=h*h;r+=x*h*Math.cos(phase);i+=x*h*Math.sin(phase)
      });
      return 2*(r*r+i*i)/(100*w)
    });
    const sums=[[1,4],[4,8],[8,13],[13,30],[30,46]].map(([a,b])=>power.slice(a-1,b-1).reduce((s,v)=>s+v,0));
    const corr=channels.map(a=>a.bad||oz.bad?null:dot(a.ac,oz.ac)/(100*a.sd*oz.sd));
    return {bad:channels.map((c,i)=>c.bad?names[i]:null).filter(Boolean),power,sums,corr}
  }
  function monitor(onEpoch=()=>{},limit=180000){
    const rows=[],log=new Array(limit);
    let total=0,lost=0,resets=0,last=null,start=null,flags=0,elapsed=0;
    const parser=stream.parser(onEpoch,row=>{
      if(!row){rows.length=0;flags++;return}
      if(last!==null&&row[0]!==last+1){
        if(row[0]>last+1)lost+=row[0]-last-1;else resets++;
        rows.length=0
      }
      last=row[0];rows.push(row);if(rows.length>500)rows.shift();
      log[total%limit]=row;total++
    });
    return {
      rows,feed(text,now){
        if(start===null)start=now;
        const counts=parser.feed(text);
        elapsed=now-start;
        return {...counts,lost,resets,flags,elapsed,last,stored:Math.min(limit,total),truncated:total>limit}
      },
      csv(){return vector(Math.min(limit,total),i=>log[(Math.max(0,total-limit)+i)%limit].join(',')).join('\n')+'\n'}
    }
  }
  // Synthetic class-specific ERP for exercising feedback. Neither physiology nor validation.
  function synth(n,cue=-1,age=-1){
    const vals=names.map((_,j)=>{
      const t=n/100;
      const pulse=age<6||age>=18||cue<0?0:(Math.sin((j+1)*(cue+1))*Math.sin((age-5)*.24*(cue+1))*22);
      return (pulse+Math.sin(t*62.832+j*.12)*(6+.4*j)+4*Math.sin(2.8*t+j)+2.8*Math.sin(38.7*t+j*2)+Math.sin(t*115.4+j*t)).toFixed(3)
    });
    return [n,+(age===0),...vals].join(',')+'\n'
  }
  // Train on labeled cues only. Query vectors have no label field.
  function learner(k=4){
    const center=vector(k,()=>new Float64Array(204)),counts=vector(k,()=>0),mistakes=vector(k,()=>0);
    function validate(x){if(x.length!==204||!x.every(Number.isFinite))throw Error('shape')}
    return {
      counts,
      train(x,y){
        validate(x);if(!Number.isInteger(y)||y<0||y>=k)throw Error('label');
        const v=unit(x);
        if(counts[y]>=2&&!counts.includes(0)&&this.predict(x,0)?.answer!==y)mistakes[y]++;
        v.forEach((a,i)=>center[y][i]+=a);counts[y]++
      },
      predict(x,margin=.05){
        validate(x);if(counts.includes(0))return null;
        if(norm(x)<=1e-9||center.some(c=>norm(c)<=1e-9))return {rank:[],gap:0,answer:null};
        const v=unit(x),rank=center.map((a,i)=>({i,value:dot(unit(a),v)})).sort((a,b)=>b.value-a.value);
        const gap=rank[0].value-rank[1].value;
        return {rank,gap,answer:gap>=margin?rank[0].i:null}
      },

      next(){
        if(Math.min(...counts)<2)return counts.indexOf(Math.min(...counts));
        // Expected posterior variance reduction for a Beta(1,1) error-rate model.
        const score=counts.map((n,i)=>{
          const tests=n-2,a=1+mistakes[i],b=1+tests-mistakes[i];
          return a*b/((a+b)**2*(a+b+1)**2)
        });
        return score.indexOf(Math.max(...score))
      }
    }
  }
  function index(files){
    const map=new Map(),bad=[];
    for(const f of files){
      const name=f.webkitRelativePath||f.name;
      const r=/(?:^|\/)(sub-[a-z0-9]+)(?:_(ses-[a-z0-9]+))?(_task-[a-z0-9]+(?:_[a-z]+-[a-z0-9]+)*)_(eeg\.(?:bdf|edf|vhdr|set)|events\.tsv)$/i.exec(name);
      if(!r)continue;
      const key=r.slice(1,4).join(''),slot=r[4].toLowerCase().startsWith('events')?'events':'signal';
      const g=map.get(key)||{id:key,who:r[1],when:r[2]||'—'};
      if(g[slot]){g.conflict=true;bad.push(name)}
      else g[slot]=f;
      map.set(key,g)
    }
    const records=Array.from(map.values());
    return {records,bad,ready:records.filter(v=>v.signal&&v.events&&!v.conflict)}
  }
  return {names,stats,monitor,learner,synth,index,unit,mean,dot,vector}
})();
if(typeof module!=='undefined')module.exports=NeuroBCI;
