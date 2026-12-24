/* CEBRA-Time in plain JavaScript: time-contrastive InfoNCE training of a small
 convolutional encoder whose output lies on the unit sphere.
 Method: Schneider, Lee & Mathis, Nature 617, 360-368 (2023), doi:10.1038/s41586-023-06031-6
 Reference implementation: github.com/AdaptiveMotorControlLab/CEBRA
 Independent reimplementation of the published "offset10-model" and fixed-temperature
 cosine InfoNCE. No code or weights were copied.
   Channels-last layout [window][time][feature]. Weights are [output][time][input].
   Positive pairs never cross trials. Neighbours never come from the same trial. */
'use strict';
function createCebra(){
 const FIELD=10,LEFT=5;
 function rng(seed){
  let s=seed>>>0;
  return ()=>{
   s=(s+0x6D2B79F5)>>>0;let t=s;
   t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);
   return ((t^(t>>>14))>>>0)/4294967296;
  };
 }
 function phi(x){
  const z=Math.abs(x)*Math.SQRT1_2,t=1/(1+.3275911*z);
  const tail=.5*t*(.254829592+t*(-.284496736+t*(1.421413741+t*(-1.453152027+t*1.061405429))))*Math.exp(-z*z);
  return x<0?tail:1-tail;
 }
 const density=x=>.3989422804014327*Math.exp(-.5*x*x);

 function layer(inputs,outputs,kernel,random){
  const fan=inputs*kernel,bound=1/Math.sqrt(fan);
  const make=n=>Float32Array.from({length:n},()=>(2*random()-1)*bound);
  return {inputs,outputs,kernel,fan,w:make(outputs*fan),b:make(outputs)};
 }
 function network(channels,units,dims,random){
  return [layer(channels,units,2,random),layer(units,units,3,random),layer(units,units,3,random),
   layer(units,units,3,random),layer(units,dims,3,random)];
 }
 function convolve(l,x,n,time){
  const out=time-l.kernel+1,y=new Float32Array(n*out*l.outputs),{w,b,fan,inputs,outputs}=l;
  for(let i=0,q=0;i<n;i++)for(let t=0;t<out;t++){
   const base=(i*time+t)*inputs;
   for(let o=0;o<outputs;o++,q++){
    let v=b[o];const p=o*fan;
    for(let j=0;j<fan;j++)v+=w[p+j]*x[base+j];
    y[q]=v;
   }
  }
  return y;
 }
 function convolveBack(l,x,g,n,time,grad,needInput){
  const out=time-l.kernel+1,{w,fan,inputs,outputs}=l,dx=needInput?new Float32Array(x.length):null;
  for(let i=0,q=0;i<n;i++)for(let t=0;t<out;t++){
   const base=(i*time+t)*inputs;
   for(let o=0;o<outputs;o++,q++){
    const v=g[q];if(!v)continue;
    const p=o*fan;grad.b[o]+=v;
    for(let j=0;j<fan;j++)grad.w[p+j]+=v*x[base+j];
    if(dx)for(let j=0;j<fan;j++)dx[base+j]+=v*w[p+j];
   }
  }
  return dx;
 }
 function forward(net,x,n){
  const tape=[];let time=FIELD,h=x;
  for(let k=0;k<net.length;k++){
   const l=net[k],a=convolve(l,h,n,time),next=time-l.kernel+1;
   tape.push({x:h,a,time});
   if(k<net.length-1){
    const y=new Float32Array(a.length);
    for(let i=0;i<a.length;i++)y[i]=a[i]*phi(a[i]);
    if(k)for(let i=0,q=0;i<n;i++){
     let r=(i*time+1)*l.inputs;
     for(let j=0;j<next*l.outputs;j++)y[q++]+=h[r++];
    }
    h=y;
   }else h=a;
   time=next;
  }
  const d=net[net.length-1].outputs,z=new Float32Array(h.length),norm=new Float32Array(n);
  for(let i=0;i<n;i++){
   let s=0;for(let j=0;j<d;j++)s+=h[i*d+j]**2;
   norm[i]=Math.max(Math.sqrt(s),1e-12);
   for(let j=0;j<d;j++)z[i*d+j]=h[i*d+j]/norm[i];
  }
  return {z,norm,tape};
 }
 function backward(net,pass,dz,n){
  const d=net[net.length-1].outputs;let g=new Float32Array(dz.length);
  for(let i=0;i<n;i++){
   let s=0;for(let j=0;j<d;j++)s+=dz[i*d+j]*pass.z[i*d+j];
   for(let j=0;j<d;j++)g[i*d+j]=(dz[i*d+j]-s*pass.z[i*d+j])/pass.norm[i];
  }
  const grads=net.map(l=>({w:new Float32Array(l.w.length),b:new Float32Array(l.b.length)}));
  for(let k=net.length-1;k>=0;k--){
   const l=net[k],{x,a,time}=pass.tape[k],out=g;
   if(k<net.length-1){
    g=new Float32Array(out.length);
    for(let i=0;i<a.length;i++)g[i]=out[i]*(phi(a[i])+a[i]*density(a[i]));
   }
   const dx=convolveBack(l,x,g,n,time,grads[k],k>0);
   if(k&&k<net.length-1){
    const width=(time-l.kernel+1)*l.outputs;
    for(let i=0,q=0;i<n;i++){
     let r=(i*time+1)*l.inputs;
     for(let j=0;j<width;j++)dx[r++]+=out[q++];
    }
   }
   g=dx;
  }
  return grads;
 }
 function infonce(z,B,d,temperature,groups){
  const dz=new Float32Array(z.length),P=B*d,N=2*B*d,sim=new Float64Array(B),c=1/(temperature*B);
  let loss=0,chance=0;
  for(let i=0;i<B;i++){
   let pos=0,max=-Infinity,count=0;
   for(let k=0;k<d;k++)pos+=z[i*d+k]*z[P+i*d+k];
   for(let j=0;j<B;j++){
    if(groups&&groups.ref[i]===groups.neg[j]){sim[j]=-Infinity;continue}
    let v=0;for(let k=0;k<d;k++)v+=z[i*d+k]*z[N+j*d+k];
    sim[j]=v/temperature;count++;if(sim[j]>max)max=sim[j];
   }
   if(!count)throw Error('negatives');
   let sum=0;
   for(let j=0;j<B;j++){sim[j]=Math.exp(sim[j]-max);sum+=sim[j]}
   loss+=(-pos/temperature+max+Math.log(sum))/B;chance+=Math.log(count)/B;
   for(let k=0;k<d;k++){dz[i*d+k]-=c*z[P+i*d+k];dz[P+i*d+k]-=c*z[i*d+k]}
   for(let j=0;j<B;j++){
    const p=c*sim[j]/sum;if(!p)continue;
    for(let k=0;k<d;k++){dz[i*d+k]+=p*z[N+j*d+k];dz[N+j*d+k]+=p*z[i*d+k]}
   }
  }
  return {loss,chance,dz};
 }
 function adam(net,rate){
  const m=net.map(l=>[l.w,l.b].map(p=>[new Float64Array(p.length),new Float64Array(p.length)]));
  let step=0;
  return grads=>{
   step++;const u=1-.9**step,v=1-.999**step;
   net.forEach((l,k)=>[l.w,l.b].forEach((p,i)=>{
    const g=i?grads[k].b:grads[k].w,[a,b]=m[k][i];
    for(let j=0;j<p.length;j++){
     a[j]=.9*a[j]+.1*g[j];b[j]=.999*b[j]+.001*g[j]*g[j];
     p[j]-=rate*(a[j]/u)/(Math.sqrt(b[j]/v)+1e-8);
    }
   }));
  };
 }

 function trainer(segments,opt={}){
  const {fs=125,units=16,dims=3,batch=256,steps=1000,rate=3e-4,temperature=1,offset=8,exclude=false,seed=1}=opt;
  const range=(v,a,b,name)=>{if(!Number.isInteger(v)||v<a||v>b)throw RangeError(name)};
  range(units,2,128,'units');range(dims,2,16,'dims');range(batch,8,1024,'batch');
  range(steps,1,20000,'steps');range(offset,1,10000,'offset');
  if(!(rate>0)||!(temperature>0))throw RangeError('options');
  if(!segments.length)throw Error('segments');
  if(exclude&&segments.length<2)throw Error('negatives');
  const channels=segments[0].rows.length,mean=new Float64Array(channels),sd=new Float64Array(channels);
  let total=0;
  for(const s of segments){
   if(s.rows.length!==channels||s.rows.some(x=>x.length!==s.rows[0].length))throw RangeError('rows');
   total+=s.rows[0].length;
   s.rows.forEach((x,c)=>{for(const v of x){if(!Number.isFinite(v))throw Error('finite');mean[c]+=v}});
  }
  for(let c=0;c<channels;c++)mean[c]/=total;
  for(const s of segments)s.rows.forEach((x,c)=>{for(const v of x)sd[c]+=(v-mean[c])**2/total});
  for(let c=0;c<channels;c++)sd[c]=sd[c]>1e-12?1/Math.sqrt(sd[c]):0;
  const data=new Float32Array(total*channels),anchors=[],all=[];
  let at=0;
  segments.forEach((s,g)=>{
   const n=s.rows[0].length;
   for(let t=0;t<n;t++)for(let c=0;c<channels;c++)data[(at+t)*channels+c]=(s.rows[c][t]-mean[c])*sd[c];
   for(let t=0;t+FIELD<=n;t++){
    all.push([at+t,g,t+LEFT]);
    if(t+offset+FIELD<=n)anchors.push([at+t,g]);
   }
   at+=n;
  });
  if(!anchors.length)throw Error('short');
  const random=rng(seed),net=network(channels,units,dims,random),update=adam(net,rate),width=FIELD*channels;
  const pick=list=>list[Math.floor(random()*list.length)];
  const windows=starts=>{
   const x=new Float32Array(starts.length*width);
   starts.forEach((a,i)=>x.set(data.subarray(a*channels,a*channels+width),i*width));
   return x;
  };
  const history=[];let done=0;
  function step(){
   const starts=Array(3*batch),groups={ref:[],neg:[]};
   for(let i=0;i<batch;i++){
    const [a,g]=pick(anchors),[b,h]=pick(all);
    starts[i]=a;starts[batch+i]=a+offset;starts[2*batch+i]=b;groups.ref.push(g);groups.neg.push(h);
   }
   const pass=forward(net,windows(starts),3*batch);
   const r=infonce(pass.z,batch,dims,temperature,exclude?groups:null);
   if(!Number.isFinite(r.loss))throw Error('diverged');
   update(backward(net,pass,r.dz,3*batch));
   history.push([r.loss,r.chance]);
   return ++done<steps;
  }
  function embed(limit=6000){
   const every=Math.max(1,Math.ceil(all.length/limit));
   const chosen=all.filter(p=>(p[2]-LEFT)%every===0),z=new Float32Array(chosen.length*dims);
   for(let i=0;i<chosen.length;i+=512){
    const part=chosen.slice(i,i+512);
    z.set(forward(net,windows(part.map(p=>p[0])),part.length).z,i*dims);
   }
   return {z,dims,group:chosen.map(p=>p[1]),time:chosen.map(p=>p[2]/fs)};
  }
  function project(rows,stride=1){
   if(rows.length!==channels)throw RangeError('rows');
   const n=rows[0].length,starts=[];for(let t=0;t+FIELD<=n;t+=stride)starts.push(t);
   const x=new Float32Array(starts.length*width);
   starts.forEach((a,i)=>{for(let t=0;t<FIELD;t++)for(let c=0;c<channels;c++)x[i*width+t*channels+c]=(rows[c][a+t]-mean[c])*sd[c]});
   return forward(net,x,starts.length).z;
  }
  return {step,embed,project,net,history,steps,points:all.length,channels};
 }

 function readout(embedding,labels,{k=15,reps=199,limit=1500,seed=7}={}){
  const {z,dims,group}=embedding,random=rng(seed),classes=Array.from(new Set(labels));
  if(classes.length<2||classes.some(c=>labels.filter(v=>v===c).length<3))return null;
  const stride=Math.max(1,Math.ceil(group.length/limit)),ids=[];
  for(let i=0;i<group.length;i+=stride)ids.push(Math.min(group.length-1,i+Math.floor(random()*stride)));
  const code=labels.map(v=>classes.indexOf(v)),near=ids.map(i=>{
   const best=[];
   for(const j of ids){
    if(group[i]===group[j])continue;
    let s=0;for(let d=0;d<dims;d++)s+=z[i*dims+d]*z[j*dims+d];
    if(best.length<k||s>best[best.length-1][0]){
     let p=best.length;while(p&&best[p-1][0]<s)p--;
     best.splice(p,0,[s,group[j]]);if(best.length>k)best.pop();
    }
   }
   return best.map(b=>b[1]);
  });
  function score(map){
   const size=classes.map(()=>0),hit=classes.map(()=>0),prior=classes.map(()=>0);
   for(const i of ids)prior[map[group[i]]]++;
   near.forEach((list,q)=>{
    const votes=classes.map(()=>0),truth=map[group[ids[q]]];
    for(const g of list)votes[map[g]]+=1/prior[map[g]];
    size[truth]++;if(votes.indexOf(Math.max(...votes))===truth)hit[truth]++;
   });
   const used=size.map((n,c)=>n?hit[c]/n:null).filter(v=>v!==null);
   return used.reduce((a,b)=>a+b,0)/used.length;
  }
  const accuracy=score(code),nulls=[];
  for(let r=0;r<reps;r++){
   const m=code.slice();
   for(let i=m.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[m[i],m[j]]=[m[j],m[i]]}
   nulls.push(score(m));
  }
  nulls.sort((a,b)=>a-b);
  return {accuracy,chance:1/classes.length,upper:nulls[Math.min(reps-1,Math.ceil(.95*(reps+1))-1)],
   p:(1+nulls.filter(v=>v>=accuracy-1e-12).length)/(reps+1),reps,k,points:ids.length};
 }
 function finish(job,labels,before){
  const after=job.embed(),tail=job.history.slice(-Math.max(1,Math.min(50,Math.floor(job.history.length/4))));
  const avg=i=>tail.reduce((a,v)=>a+v[i],0)/tail.length,loss=avg(0),chance=avg(1);
  return {...after,history:job.history,loss,chance,bits:(chance-loss)/Math.LN2,
   trained:labels?readout(after,labels):null,untrained:labels?readout(before,labels):null,points:job.points};
 }
 return {trainer,readout,finish,forward,backward,infonce,network,rng,phi,FIELD};
}
const Cebra=createCebra();
if(typeof module!=='undefined')module.exports=Cebra;
