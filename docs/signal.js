/* All spectra use calibrated microvolts, Hz and a common sample clock. */
function createSignal(){
  const bands=[
    ['δ','Delta',.5,4,'#a18bff'],['θ','Theta',4,8,'#649dff'],['α','Alpha',8,13,'#45e3c3'],
    ['β','Beta',13,30,'#ffbd72'],['γ','Gamma',30,45,'#fa84aa']
  ];
  const tau=Math.PI*2, pow2=n=>2**Math.ceil(Math.log2(n)), db=x=>10*Math.log10(Math.max(x,1e-12));
  const plans=new Map();
  function fft(re,im,inverse=false){
    const n=re.length;
    if(!plans.has(n)){
      const rev=new Uint32Array(n),c=new Float64Array(n/2),s=new Float64Array(n/2);
      for(let i=0;i<n;i++){
        rev[i]=(rev[i>>1]>>1)|((i&1)?n>>1:0);
        if(i<n/2){c[i]=Math.cos(tau*i/n); s[i]=-Math.sin(tau*i/n)}
      }
      plans.set(n,{rev,c,s});
    }
    const {rev,c,s}=plans.get(n);
    for(let i=0;i<n;i++){
      let j=rev[i];
      if(i<j){
        const a=re[i],b=im[i];re[i]=re[j];im[i]=im[j];re[j]=a;im[j]=b;
      }
    }
    for(let h=1;h<n;h*=2){
      const step=n/(h*2);
      for(let i=0;i<n;i+=2*h){
        for(let j=i,k=0;j<i+h;j++,k+=step){
          const l=j+h, sn=inverse?-s[k]:s[k];
          const r=re[l]*c[k]-im[l]*sn, t=im[l]*c[k]+re[l]*sn;
          re[l]=re[j]-r; im[l]=im[j]-t; re[j]+=r; im[j]+=t;
        }
      }
    }
    if(inverse) for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}
  }

  function biquad(x,fs,cut,type){
    if(!cut||cut>=fs/2)return;
    const w=tau*cut/fs,c=Math.cos(w),a=Math.sin(w)/(type==='notch'?60:Math.SQRT2);
    const a1=-2*c/(1+a),a2=(1-a)/(1+a);
    const b0=(type==='notch'?1:(1+(type==='hp'?c:-c))/2)/(1+a);
    const b1=type==='notch'?a1:2*b0*(type==='hp'?-1:1);
    for(const dir of [1,-1]){
      const start=dir>0?0:x.length-1;
      let x1=x[start],x2=x1,y1=type==='hp'?0:x1,y2=y1;
      for(let i=start;i>=0&&i<x.length;i+=dir){
        let v=x[i],y=b0*v+b1*x1+b0*x2-a1*y1-a2*y2;
        x2=x1;x1=v;y2=y1;y1=y;x[i]=y;
      }
    }
  }
  function segment(rec,start,length,opts={}){
    const {fs,count}=rec;
    const a=Math.max(0,Math.round(start*fs)),b=Math.min(count,a+Math.round(length*fs));
    const pad=Math.round(fs*(opts.notch?3:2)),left=Math.max(0,a-pad),right=Math.min(count,b+pad);
    if((right-left)*rec.names.length>19000000)throw (typeof module==='undefined'?I18n:require('./i18n.js')).problem('signalLimit');
    return filterRows(rec.slice(left,right),fs,opts).map(x=>x.subarray(a-left,b-left));
  }
  function filterRows(rows,fs,opts){
    if(opts.car&&rows.length>1){
      for(let j=0;j<rows[0].length;j++){
        let avg=0;for(const x of rows)avg+=x[j]/rows.length;
        for(const x of rows)x[j]-=avg;
      }
    }
    return rows.map(x=>{
      for(const type of ['notch','hp','lp'])biquad(x,fs,opts[type],type);
      return x;
    });
  }
  function integrate(p,df){
    const abs=bands.map(([, ,lo,hi])=>{
      let z=0;
      for(let i=Math.ceil(lo/df);i<p.length&&i*df<hi;i++)z+=p[i]*df;
      return z;
    });
    const total=abs.reduce((x,y)=>x+y,0), rel=abs.map(x=>total?100*x/total:0);
    let peak=0;
    for(let i=Math.ceil(.5/df);i<p.length&&i*df<45;i++)if(p[i]>0 && (!peak||p[i]>p[peak]))peak=i;
    return {abs,rel,total,peak:peak*df};
  }
  // Periodic Hann, 2-second Welch windows, optional dense STFT frames.
  function spectrum(x,fs,{dense=false,seconds=2}={}){
    const win=Math.min(x.length,Math.round(seconds*fs)),n=pow2(win),df=fs/n;
    const bins=Math.min(n/2,Math.floor(45/df))+1;
    const w=Float64Array.from({length:win},(_,i)=>.5-.5*Math.cos(tau*i/win));
    let scale=0;for(const v of w)scale+=v*v;scale=1/(scale*fs);
    const re=new Float64Array(n),im=new Float64Array(n);
    const p=new Float64Array(bins),frames=[],times=[];
    const hop=Math.max(1,Math.floor(win/2)),end=x.length-win;
    const nFrames=dense?Math.min(144,Math.ceil(end/(fs*.1))+1):1+Math.floor(end/hop);
    for(let j=0;j<nFrames;j++){
      const left=dense?Math.round(end*j/Math.max(nFrames-1,1)):hop*j;
      let mean=0;for(let i=0;i<win;i++)mean+=x[left+i];mean/=win;
      for(let i=0;i<win;i++)re[i]=(x[left+i]-mean)*w[i];
      re.fill(0,win);im.fill(0);fft(re,im);
      const row=dense?new Float64Array(bins):null;
      for(let i=0;i<bins;i++){
        const den=(re[i]*re[i]+im[i]*im[i])*scale*((i===0||i===n/2)?1:2);
        p[i]+=den/nFrames;
        if(dense)row[i]=den;
      }
      if(dense){frames.push(row);times.push((left+win/2)/fs)}
    }
    return {p,frames,times,df,bins,nFrames,nyquist:fs/2,...integrate(p,df)};
  }

  // Interior bins in a one-sided periodogram already include both Fourier partners.
  function signedDensity(row,i,df,nyquist){
    return i>0&&i*df<nyquist ? row[i]*.5 : row[i];
  }

  return {bands,fft,spectrum,integrate,db,segment,filterRows,signedDensity};
}
const Signal=createSignal();
if(typeof module!=='undefined')module.exports=Signal;
