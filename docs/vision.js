/* V59–62. All matrices use the same explicit THINGS test ID order. */
'use strict';
const VisualEEG=(()=>{
  const montage='P7 P5 P3 P1 Pz P2 P4 P6 P8 PO7 PO3 POz PO4 PO8 O1 Oz O2'.split(' ');
  // Four manually assigned groups, fixed without EEG scores. IDs start at 1.
  const groups=[
    [2,12,33,39,46,58,63,69,72,88,129,150],
    [5,15,22,38,50,57,61,91,125,135,157,174],
    [1,14,17,59,75,84,85,100,115,154,172,175],
    [19,37,45,52,83,94,96,128,155,176,177,187]
  ];
  const make=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)),zeros=n=>new Float64Array(n);
  const fail=s=>{throw Error(s)}, finite=Number.isFinite;
  function add(a,b,w=1){for(let j=0;j<a.length;j++)a[j]+=b[j]*w;return a}
  function mean(x){const v=zeros(x[0].length);for(const y of x)add(v,y,1/x.length);return v}
  function dot(x,y){let s=0;for(let j=0;j<x.length;j++)s+=x[j]*y[j];return s}
  function unit(x,c){
    const d=Float64Array.from(x,(v,j)=>v-(c?c[j]:0)),q=Math.sqrt(dot(d,d));
    if(!(q>1e-12)||!finite(q))fail('flat');
    return d.map(v=>v/q)
  }
  // 80 ms pre-baseline and six 20 ms bins. Center each bin across posterior sensors.
  function bins(x,edges,start,baseStart,step=2){
    const avg=(a,b)=>{let s=0;for(let i=edges[a];i<edges[b];i++)s+=x[i];return s/(edges[b]-edges[a])};
    const base=avg(baseStart,baseStart+8);
    return make(12/step,j=>avg(start+step*j,start+step*j+step)-base)
  }
  function project(cols){
    const out=zeros(cols.length*cols[0].length);
    for(let j=0;j<cols[0].length;j++){
      let center=0;
      for(const c of cols)center+=c[j]/cols.length;
      for(let k=0;k<cols.length;k++)out[j*cols.length+k]=cols[k][j]-center
    }
    return out
  }
  // Baseline for evoked potentials and positive-latency decoding is [-80,0) ms.
  // Use a generator so that long recordings can yield to the interface.
  function* extract(file,plan,R,decode=false){
    const epochs=[];
    const {rows,things}=plan,fs=file.fs;
    if(!rows.length||rows.length>5000||!finite(fs)||fs<100||fs>4096)fail('rate');
    const keys=file.names.map(n=>R.key(n)),map=file.names.map((n,i)=>({i,name:n,xy:R.xy(n)})).filter(c=>c.xy);
    const posterior=montage.map(n=>keys.indexOf(n.toUpperCase())).filter(i=>i>=0);
    if(map.length<3)fail('channels');
    const edges=make(61,i=>Math.round((i-20)*fs/100)),dur=edges[60]-edges[0];
    for(let i=0;i<=60;i++)edges[i]-=Math.round(-.2*fs);
    const scalp=map.map(()=>zeros(50)),samples=[],split=Math.floor(rows.length/2);
    let n=0;
    const mid=split?(rows[split].sample+rows[split-1].sample)/2:0;
    const ids=new Set();
    for(let i=0;i<rows.length;i++){
      const r=rows[i],s=r.sample;
      if(!Number.isSafeInteger(s)||s<0||s>=file.count||(i&&s<=rows[i-1].sample))fail('order');
      const start=s+Math.round(-.2*fs),end=start+dur;
      if(start<0||end>file.count)continue;
      const seg=file.slice(start,end);
      if(!map.every(c=>seg[c.i]?.length===dur&&seg[c.i].every(finite)))continue;
      for(let k=0;k<map.length;k++){
        const x=seg[map[k].i],target=scalp[k];
        let base=0;
        for(let t=edges[12];t<edges[20];t++)base+=x[t];
        base/=edges[20]-edges[12];
        for(let b=0;b<50;b++){
          const l=edges[b+10],h=edges[b+11];let val=0;
          for(let t=l;t<h;t++)val+=x[t];
          target[b]+=val/(h-l)-base
        }
      }
      n++;
      if(posterior.length>=3){
        const id=things?Number(r.id.slice(0,5)):r.id;
        if(things&&(!Number.isInteger(id)||id<1||id>200))fail('order');
        ids.add(id);
        // Image windows straddling the half boundary never enter either split.
        const half=end<=mid?0:start>=mid?1:-1;
        const post=posterior.map(k=>bins(seg[k],edges,26,12));
        if(decode&&things&&posterior.length===17&&half!==-1){
          const window=(t,b)=>project(posterior.map(k=>bins(seg[k],edges,t,b,1)));
          epochs.push({y:id-1,t:s/fs,half,x:window(26,12),pre:window(8,0)})
        }
        samples.push({id,half,post:project(post),pre:project(posterior.map(k=>bins(seg[k],edges,8,0)))})
      }
      if(i%48===0)yield (i+1)/rows.length
    }
    if(!n)fail('empty');
    const ordered=[...ids].sort((a,b)=>things?a-b:String(a).localeCompare(String(b)));
    function pool(which,part){
      const table=new Map();
      for(const x of samples){
        if(part!==undefined&&part!==x.half)continue;
        if(!table.has(x.id))table.set(x.id,{v:zeros(x[which].length),n:0});
        const acc=table.get(x.id);add(acc.v,x[which]);acc.n++
      }
      return ordered.map(id=>{const a=table.get(id);return a?a.v.map(v=>v/a.n):null})
    }
    const frames=make(50,j=>scalp.map(v=>v[j]/n));
    return {n,epochs,frames,names:map.map(x=>x.name),posterior:posterior.length,ordered,
      complete:things&&ordered.length===200&&posterior.length===17,
      first:pool('post',0),second:pool('post',1),preFirst:pool('pre',0),preSecond:pool('pre',1),
      post:pool('post'),pre:pool('pre'),trials:samples.filter(x=>x.half===1),gap:samples.filter(x=>x.half<0).length}
  }
  function score(train,test,labels){
    // Center all vectors with the training mean only. Ties receive fractional credit.
    const center=mean(train),reference=train.map(x=>unit(x,center));
    const rows=test.map((v,i)=>{
      const x=unit(v,center),scores=reference.map(p=>dot(x,p)),key=labels?labels[i]:i;
      const ahead=scores.filter(z=>z>scores[key]).length,equal=scores.filter(z=>z===scores[key]).length;
      const credit=k=>Math.max(0,Math.min(1,(k-ahead)/equal));
      const best=Math.max(...scores);
      return {key,guess:scores.indexOf(best),ties:scores.filter(z=>z===best).length,top1:credit(1),top5:credit(5),rank:ahead+(equal+1)/2}
    });
    const avg=k=>rows.reduce((s,r)=>s+r[k],0)/rows.length;
    return {top1:avg('top1'),top5:avg('top5'),n:rows.length,rows}
  }
  function within(p){
    const indices=p.ordered.map((_,i)=>i).filter(i=>p.first[i]&&p.second[i]);
    if(indices.length<2||indices.length>500)return null;
    const get=k=>indices.map(i=>p[k][i]);
    const ids=indices.map(i=>p.ordered[i]),index=new Map(ids.map((k,i)=>[k,i]));
    const result={post:score(get('first'),get('second')),pre:score(get('preFirst'),get('preSecond')),ids};
    if(p.trials?.length){
      const test=p.trials.filter(x=>index.has(x.id)),labels=test.map(x=>index.get(x.id));
      try{
        const single=score(get('first'),test.map(x=>x.post),labels);
        const before=score(get('preFirst'),test.map(x=>x.pre),labels);
        result.single={post:single.top1,pre:before.top1,n:test.length}
      }catch(e){if(e.message!=='flat')throw e}
    }
    return result
  }
  function categories(train,test){
    const rows=[],confusion=make(4,()=>[0,0,0,0]);
    for(let fold=0;fold<4;fold++){
      const ref=groups.map(ids=>mean(ids.filter((_,i)=>i%4!==fold).map(id=>train[id-1])));
      const ids=groups.flatMap(g=>g.filter((_,i)=>i%4===fold));
      const result=score(ref,ids.map(id=>test[id-1]),ids.map((_,i)=>Math.floor(i/3)));
      result.rows.forEach((row,j)=>{
        if(row.ties===1)confusion[row.key][row.guess]++;
        rows.push({...row,id:ids[j],fold})
      })
    }
    return {top1:rows.reduce((a,b)=>a+b.top1,0)/rows.length,rows,confusion}
  }
  function identity(p){return JSON.stringify(p.post)}
  function validate(p){
    if(!p||typeof p.subject!=='string'||p.format!=='NeuroAtlas-THINGS-62'||!/^[-_a-z0-9]{1,32}$/i.test(p.subject))fail('profile');
    for(const data of [p.post,p.pre]){
      if(!Array.isArray(data)||data.length!==200||data.some(v=>!Array.isArray(v)||v.length!==102||!v.every(x=>finite(x)&&Math.abs(x)<1e9)))fail('profile')
    }
    return p
  }
  function profile(p,subject){
    if(!p.complete||typeof subject!=='string')fail('profile');
    return validate({format:'NeuroAtlas-THINGS-62',subject,post:p.post.map(x=>[...x]),pre:p.pre.map(x=>[...x])})
  }
  function cohort(profiles){
    if(profiles.length<2||profiles.length>20)fail('profile');
    profiles.forEach(validate);
    if(new Set(profiles.map(p=>p.subject.toLowerCase())).size!==profiles.length||
       new Set(profiles.map(identity)).size!==profiles.length)fail('duplicate');
    return profiles.map((p,i)=>{
      const others=profiles.filter((_,j)=>j!==i);
      function test(key){
        const train=make(200,k=>mean(others.map(q=>q[key][k])));
        return {image:score(train,p[key]),category:categories(train,p[key])}
      }
      return {subject:p.subject,post:test('post'),pre:test('pre')}
    })
  }
  function rdm(matrix){
    const c=mean(matrix),x=matrix.map(v=>unit(v,c)),out=[];
    for(let i=0;i<x.length;i++)for(let j=i+1;j<x.length;j++)out.push(1-Math.max(-1,Math.min(1,dot(x[i],x[j]))));
    return out
  }
  function ranks(x){
    if(!x.length||!x.every(finite))fail('flat');
    const idx=make(x.length,i=>i).sort((i,j)=>x[i]-x[j]),v=zeros(x.length);
    for(let l=0,r;l<idx.length;l=r){
      r=l+1;while(r<idx.length&&x[idx[l]]===x[idx[r]])r++;
      for(let j=l;j<r;j++)v[idx[j]]=(l+r-x.length)/2
    }
    return unit(v)
  }
  function unpack(encoded){
    const s=atob(encoded);
    if(s.length!==39800)fail('reference');
    return make(19900,i=>s.charCodeAt(i*2)+256*s.charCodeAt(i*2+1))
  }
  function rsa(p,ref){
    if(!p.complete)fail('profile');
    const d=rdm(p.post),pre=rdm(p.pre),a=ranks(d),b=ranks(pre),v=ranks(ref);
    return {post:dot(a,v),pre:dot(b,v),d}
  }
  return {montage,groups,extract,within,score,categories,cohort,profile,validate,rdm,ranks,unpack,rsa}
})();
if(typeof module!=='undefined')module.exports=VisualEEG;
