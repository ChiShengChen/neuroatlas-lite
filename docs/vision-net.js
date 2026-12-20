/* Compact EEGNet variant for 17 posterior channels × 12 ten-ms time bins.
   Pure JavaScript. Time convolutions commute with the linear spatial projection. */
'use strict';
const CompactEEGNet=(()=>{
  const C=17,T=12,F=4,D=2,H=8,P=12,K=200,M=36,eps=1e-5;
  const zeros=n=>new Float64Array(n);
  function random(seed){
    let state=seed>>>0;
    return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
  }
  function param(n,fan,rand){
    const w=zeros(n),g=zeros(n),m=zeros(n),v=zeros(n);
    for(let i=0;i<n;i++)w[i]=(rand()*2-1)*Math.sqrt(3/fan);
    function step(t){
      const a=.003*Math.sqrt(1-.999**t)/(1-.9**t);
      for(let i=0;i<n;i++){
        m[i]=.9*m[i]+.1*g[i];v[i]=.999*v[i]+.001*g[i]*g[i];
        w[i]-=a*m[i]/(Math.sqrt(v[i])+1e-8);g[i]=0
      }
    }
    return {w,g,step}
  }
  // Batch normalization over trials and time, without learned affine parameters.
  // Each pair of samples is averaged after ELU. Inference freezes running statistics.
  function block(channels,times){
    const size=channels*times,mu=zeros(channels),variance=zeros(channels);let seen=false;
    function forward(x,n,training){
      const z=zeros(x.length),out=zeros(x.length/2),inv=zeros(channels),count=n*times;
      for(let j=0;j<channels;j++){
        let a=mu[j],b=variance[j];
        if(training){
          a=0;b=0;
          for(let i=j;i<x.length;i+=channels){a+=x[i];b+=x[i]*x[i]}
          a/=count;b=Math.max(0,b/count-a*a);
          mu[j]=seen?.9*mu[j]+.1*a:a;variance[j]=seen?.9*variance[j]+.1*b:b
        }
        inv[j]=1/Math.sqrt(b+eps);
        for(let i=j,k=j;i<x.length;i+=channels){
          const v=z[i]=(x[i]-a)*inv[j];out[k]+=.5*(v<0?Math.expm1(v):v);
          if(Math.floor(i/channels)%2===1)k+=channels
        }
      }
      if(training)seen=true;
      function back(d){
        const grad=zeros(n*size);
        for(let j=0;j<channels;j++){
          let sum=0,prod=0;
          for(let i=j,k=j;i<x.length;i+=channels){
            const a=grad[i]=.5*d[k]*(z[i]<0?Math.exp(z[i]):1);
            sum+=a;prod+=a*z[i];
            if(Math.floor(i/channels)%2===1)k+=channels
          }
          for(let i=j;i<x.length;i+=channels)grad[i]=inv[j]*(grad[i]-(sum+z[i]*prod)/count)
        }
        return grad
      }
      return {out,back}
    }
    return forward
  }
  function create(train,seed=6301){
    if(!train.length)throw Error('empty');
    const rand=random(seed),center=zeros(C*T),scale=zeros(C*T);
    for(const {x} of train)for(let j=0;j<x.length;j++){center[j]+=x[j];scale[j]+=x[j]*x[j]}
    for(let j=0;j<center.length;j++){
      center[j]/=train.length;scale[j]=1/Math.sqrt(Math.max(1e-6,scale[j]/train.length-center[j]**2))
    }
    const space=param(C*H,C,rand),time=param(F*5,5,rand),depth=param(3*H,3,rand),point=param(H*P,H,rand),head=param(M*K,M,rand);
    const pars=[space,time,depth,point,head],first=block(H,T),second=block(P,T/2);
    let steps=0;
    function batch(rows,training,drop=.25){
      const n=rows.length,raw=zeros(n*C*T),a=zeros(n*T*H),b=zeros(a.length);
      for(let s=0;s<n;s++){
        const x=rows[s].x;
        for(let j=0;j<C*T;j++)raw[s*C*T+j]=(x[j]-center[j])*scale[j];
        for(let t=0;t<T;t++){
          const i=(s*T+t)*H;
          for(let c=0;c<C;c++){
            const v=raw[(s*T+t)*C+c];
            for(let h=0;h<H;h++)a[i+h]+=v*space.w[c*H+h]
          }
        }
        for(let t=0;t<T;t++)for(let j=Math.max(-t,-2);j<=Math.min(T-1-t,2);j++){
          const i=(s*T+t)*H;
          for(let h=0;h<H;h++)b[i+h]+=a[i+j*H+h]*time.w[(h>>1)*5+j+2]
        }
      }
      const norm1=first(b,n,training),c=norm1.out,u=zeros(c.length),v=zeros(n*6*P);
      for(let s=0;s<n;s++)for(let t=0;t<6;t++){
        const i=(s*6+t)*H,l=(s*6+t)*P;
        for(let j=Math.max(-t,-1);j<=Math.min(5-t,1);j++)
          for(let h=0;h<H;h++)u[i+h]+=c[i+j*H+h]*depth.w[(j+1)*H+h];
        for(let h=0;h<H;h++)for(let p=0;p<P;p++)v[l+p]+=u[i+h]*point.w[h*P+p]
      }
      const norm2=second(v,n,training),features=norm2.out,mask=zeros(features.length);
      const scores=zeros(n*K);
      for(let s=0;s<n;s++)for(let j=0;j<M;j++){
        const i=s*M+j;
        mask[i]=training?(rand()<drop?0:1/(1-drop)):1;
        const val=features[i]*mask[i];
        for(let k=0;k<K;k++)scores[s*K+k]+=val*head.w[j*K+k]
      }
      if(!training)return scores;
      const df=zeros(features.length);let loss=0;
      for(let s=0;s<n;s++){
        const q=scores.subarray(s*K,(s+1)*K);let peak=-Infinity,total=0;
        for(let k=0;k<K;k++)peak=Math.max(peak,q[k]);
        loss+=peak-q[rows[s].y];
        for(let k=0;k<K;k++){q[k]=Math.exp(q[k]-peak);total+=q[k]}
        loss+=Math.log(total);
        for(let k=0;k<K;k++)q[k]=(q[k]/total-Number(rows[s].y===k))/n;
        for(let j=0;j<M;j++){
          const i=s*M+j,val=features[i]*mask[i];let g=0;
          for(let k=0;k<K;k++){
            head.g[j*K+k]+=val*q[k];g+=head.w[j*K+k]*q[k]
          }
          df[i]=mask[i]*g
        }
      }
      const dv=norm2.back(df),du=zeros(u.length),dc=zeros(c.length);
      for(let s=0;s<n;s++)for(let t=0;t<6;t++){
        const i=(s*6+t)*H,l=(s*6+t)*P;
        for(let h=0;h<H;h++)for(let p=0;p<P;p++){
          point.g[h*P+p]+=u[i+h]*dv[l+p];du[i+h]+=point.w[h*P+p]*dv[l+p]
        }
        for(let j=Math.max(-t,-1);j<=Math.min(5-t,1);j++)for(let h=0;h<H;h++){
          depth.g[(j+1)*H+h]+=du[i+h]*c[i+j*H+h];
          dc[i+j*H+h]+=du[i+h]*depth.w[(j+1)*H+h]
        }
      }
      const db=norm1.back(dc),da=zeros(a.length);
      for(let s=0;s<n;s++)for(let t=0;t<T;t++)for(let j=Math.max(-t,-2);j<=Math.min(T-1-t,2);j++){
        const i=(s*T+t)*H;
        for(let h=0;h<H;h++){
          const l=(h>>1)*5+j+2;
          time.g[l]+=a[i+j*H+h]*db[i+h];da[i+j*H+h]+=time.w[l]*db[i+h]
        }
      }
      for(let t=0;t<n*T;t++)for(let c=0;c<C;c++)for(let h=0;h<H;h++)space.g[c*H+h]+=raw[t*C+c]*da[t*H+h];
      return loss/n
    }
    function* trainSteps(epochs=12){
      const shuffled=train.slice(),batchSize=64;
      for(let e=0;e<epochs;e++){
        for(let i=shuffled.length-1;i>0;i--){
          const j=Math.floor(rand()*(i+1)),tmp=shuffled[i];shuffled[i]=shuffled[j];shuffled[j]=tmp
        }
        let total=0;
        for(let i=0;i<shuffled.length;i+=batchSize){
          const part=shuffled.slice(i,i+batchSize);
          total+=batch(part,true)*part.length;
          if(!Number.isFinite(total))throw Error('nonfinite');
          steps++;for(const p of pars)p.step(steps);
          yield {fraction:(e+(i+part.length)/train.length)/epochs,loss:total/(i+part.length)}
        }
      }
    }
    return {trainSteps,predict:x=>batch([{x}],false),batch,pars}
  }
  return {create}
})();
if(typeof module!=='undefined')module.exports=CompactEEGNet;
