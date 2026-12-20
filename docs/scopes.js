/* Two synchronized channels. Offline, centred two-second Hann frames. No browser state. */
'use strict';
function createScopeMeters(S){
  const labels={
    xy:['X–Y 向量示波器','X–Y vectorscope'],gonio:['相位示波器與相關係數','Goniometer & correlation'],
    phase:['頻帶相位差','Band phase difference'],levels:['各頻帶振幅','Band levels'],
    radial:['環形頻譜','Radial spectrum'],fft:['頻譜峰值保持與平均','Peak hold & mean spectrum'],
    waterfall:['頻譜瀑布圖','Spectrum waterfall'],persistence:['餘暉示波器','Persistence scope'],
    centroid:['頻譜重心軌跡','Spectral centroid trail']
  };
  const modes=Object.keys(labels),zh=(z,e)=>z,title=(mode,T=zh)=>T(...labels[mode]);
  const mint='#57e5c9',blue='#83b5ff',amber='#ffbd72',ice='#ecf6ff',fg='#a3bbce',
    grid='#243d4e',soft='#192e3d',bg='#0c151f',palette=[mint,blue],tau=2*Math.PI;
  const vec=n=>new Float64Array(n),seq=(n,f)=>Array.from({length:n},(_,i)=>f(i));
  const clip=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
  const fmt=(x,p=1)=>Number.isFinite(x)?Math.abs(x)>=1e4||Math.abs(x)>0&&Math.abs(x)<.01?
    x.toExponential(1):String(+x.toFixed(p)):'—';
  function ceiling(x){
    if(!(x>0))return 1;
    const unit=10**Math.floor(Math.log10(x));
    return ([1,1.25,1.5,2,2.5,3,4,5,6,8].find(v=>v*unit>=x)||10)*unit;
  }
  // Input rows share a sampling clock. Use their common prefix and at most 60 s.
  function analyze(rows,fs,{names=['A','B'],band=2}={}){
    if(!Number.isFinite(fs)||fs<16||fs>4096)throw RangeError('fs');
    if(!Array.isArray(rows)||rows.length!==2||rows.some(x=>!Number.isInteger(x?.length)))throw RangeError('channels');
    if(!Number.isInteger(band)||!S.bands[band])throw RangeError('band');
    const n=Math.min(rows[0].length,rows[1].length,Math.round(fs*60));
    if(!(n>=4))throw RangeError('samples');
    let amp=0,maxLevel=0,maxPower=0;
    const signals=rows.map(x=>{
      const y=vec(n);let mu=0;
      for(let i=0;i<n;i++){
        if(!Number.isFinite(x[i])||Math.abs(x[i])>1e15)throw RangeError('samples');
        mu+=(x[i]-mu)/(i+1);
      }
      for(let i=0;i<n;i++){y[i]=x[i]-mu;amp=Math.max(amp,Math.abs(y[i]))}
      return y;
    });
    const win=Math.min(n,Math.round(2*fs)),N=2**Math.ceil(Math.log2(win)),df=fs/N,high=Math.min(45,fs/2);
    const bins=Math.ceil(high/df),low=Math.ceil(.5/df),freq=seq(bins,i=>i*df);
    const weights=Float64Array.from({length:win},(_,i)=>.5-.5*Math.cos(tau*i/win));
    const scale=2/(fs*weights.reduce((s,v)=>s+v*v,0));
    const ranges=S.bands.map(([,,a,b])=>b<=high&&a*(win+1)>=fs&&Math.ceil(a/df)<Math.ceil(b/df)?
      [Math.ceil(a/df),Math.ceil(b/df)]:null);
    const re=[vec(N),vec(N)],im=[vec(N),vec(N)],mean=vec(bins),hold=vec(bins);
    const count=Math.min(241,1+Math.ceil((n-win)*8/fs));
    const frames=seq(count,j=>{
      const start=Math.round(j*(n-win)/Math.max(1,count-1)),time=(start+win/2)/fs;
      const p=[vec(bins),vec(bins)],levels=[],peak=[],centroid=[];
      let ab=0,aa=0,bb=0;
      for(let q=0;q<2;q++){
        const u=re[q],v=im[q],x=signals[q];let m=0;
        for(let i=0;i<win;i++)m+=(x[start+i]-m)/(i+1);
        for(let i=0;i<win;i++)u[i]=x[start+i]-m;
        u.fill(0,win);v.fill(0);
      }
      for(let i=0;i<win;i++){
        const a=re[0][i],b=re[1][i];
        aa+=a*a;bb+=b*b;ab+=a*b;
        re[0][i]*=weights[i];re[1][i]*=weights[i];
      }
      const correlation=aa>0&&bb>0?clip(ab/Math.sqrt(aa*bb),-1,1):null;
      for(let q=0;q<2;q++){
        const u=re[q],v=im[q],line=p[q];S.fft(u,v);
        let power=0,moment=0,k=low;
        for(let i=low;i<bins;i++){
          const density=scale*(u[i]*u[i]+v[i]*v[i]);
          line[i]=density;power+=density;moment+=density*freq[i];
          maxPower=Math.max(maxPower,density);
          if(density>line[k])k=i;
          if(!q){mean[i]+=(density-mean[i])/(j+1);hold[i]=Math.max(hold[i],density)}
        }
        const valid=power*df>(q?bb:aa)/win*1e-12;
        peak.push(valid?freq[k]:null);centroid.push(valid?moment/power:null);
        levels.push(ranges.map(r=>{
          if(!r)return null;
          let a=0;for(let i=r[0];i<r[1];i++)a+=line[i]*df;
          const rms=Math.sqrt(a);maxLevel=Math.max(maxLevel,rms);return rms;
        }));
      }
      // Cross spectrum A × conj(B). Suppress unsupported or cancelling phasors.
      let phase=null;
      const r=ranges[band],x=levels[0][band],y=levels[1][band];
      if(r&&x*x>aa/win*1e-6&&y*y>bb/win*1e-6){
        let u=0,v=0;
        for(let i=r[0];i<r[1];i++){
          u+=re[0][i]*re[1][i]+im[0][i]*im[1][i];
          v+=im[0][i]*re[1][i]-re[0][i]*im[1][i];
        }
        if(Math.hypot(u,v)*scale*df>x*y*1e-6)phase=Math.atan2(v,u)*360/tau;
      }
      return {time,correlation,levels,peak,centroid,phase,p,mean:mean.slice(),hold:hold.slice()};
    });
    const hi=Math.max(-75,5*Math.ceil(S.db(maxPower||1)/5));
    const centers=frames.flatMap(f=>f.centroid).filter(Number.isFinite);
    const extent=centers.length?[Math.max(0,Math.floor(Math.min(...centers)-.75)),
      Math.min(high,Math.ceil(Math.max(...centers)+.75))]:[0,high];
    return {fs,signals,n,win,extent,duration:n/fs,names:[0,1].map(i=>String(names[i]||'AB'[i])),band,
      frames,times:frames.map(f=>f.time),amp:ceiling(amp),maxLevel:ceiling(maxLevel),
      dB:[hi-45,hi],freq,df,low,high};
  }
  function read(d,t){
    t=Number.isFinite(t)?clip(t,0,d.duration):0;
    const a=d.times;
    let lo=0,hi=a.length-1;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(t<(a[mid]+a[mid+1])/2)hi=mid;else lo=mid+1;
    }
    return {...d.frames[lo],index:lo,t};
  }
  function paint(g,mode,t,d,T=zh){
    const {c,w,h}=g,r=read(d,t);
    if(!(w>0&&h>0))return r;
    const {names,signals,amp,fs,frames,high,low,freq,dB}=d,cy=h/2,cx=w/2;
    const narrow=w<345,sm=narrow?10:11;
    const text=(s,x,y,color=fg,align='center',size=sm,max=w-10,bold=500)=>{
      c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
      c.font=bold+' '+size+'px system-ui,Arial,"Noto Sans TC",sans-serif';
      c.fillText(String(s),x,y,Math.max(1,max));
    };
    const stroke=(color,width=1)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke()};
    const line=(x,y,u,v,color=grid,width=1)=>{c.beginPath();c.moveTo(x,y);c.lineTo(u,v);stroke(color,width)};
    const dot=(x,y,size,color)=>{c.beginPath();c.arc(x,y,size,0,tau);c.fillStyle=color;c.fill()};
    const head=(x,y,color)=>{dot(x,y,7,color+'22');dot(x,y,4,bg);dot(x,y,2.6,color)};
    const arc=(x,y,radius,color,start=0,end=tau,lw=1)=>{
      c.beginPath();c.arc(x,y,Math.max(0,radius),start,end);stroke(color,lw)
    };
    const fade=(y,Y,color)=>{
      const f=c.createLinearGradient(0,y,0,Y);f.addColorStop(0,color+'4c');f.addColorStop(1,color+'02');return f;
    };
    const legend=(items=names,y=13,gap=0)=>{
      for(let i=0;i<2;i++){
        const x=i?w-13:13;
        dot(x,y,3,palette[i]);text(items[i],x+(i?-8:8),y,palette[i],i?'right':'left',sm,cx-24-gap,600);
      }
    };
    const scale=(v)=>clip((S.db(v)-dB[0])/(dB[1]-dB[0]));
    const polar=(x,y,a,radius)=>[x+Math.sin(a)*radius,y-Math.cos(a)*radius];
    const ticks=(top,n=4)=>seq(n+1,j=>top*j/n);
    const fftTicks=high===45?(narrow?[0,15,30,45]:[0,10,20,30,40,45]):ticks(high,narrow?3:4);
    const unavailable=()=>text(T('無可用訊號','No usable signal'),cx,cy,fg);
    c.save();c.fillStyle=bg;c.fillRect(0,0,w,h);
    c.lineCap='round';c.lineJoin='round';c.beginPath();c.rect(0,0,w,h);c.clip();
    if(w<175||h<132){text(title(mode,T),cx,cy);c.restore();return r}
    if(freq.length<=low&&['radial','fft','waterfall','centroid'].includes(mode)){
      unavailable();c.restore();return r;
    }
    if(mode==='xy'||mode==='gonio'){
      const gonio=mode==='gonio',y=cy-(gonio?12:0),R=Math.min(cx-30,cy-(gonio?33:25));
      if(gonio){
        for(let i=1;i<=4;i++)arc(cx,y,R*i/4,i===4?'#38556b':grid);
        for(let i=0;i<72;i++){
          const a=tau*i/72;
          line(...polar(cx,y,a,i%9?R-3:0),...polar(cx,y,a,R),i%9?grid:'#3b586b');
        }
        text('A + B',cx,y-R-10,ice);text('±'+fmt(2*amp,2)+' µV',cx-R-6,y,fg,'right',10,cx-R-8);text('A − B',cx+R+7,y,fg,'left',10,cx-R-9);
        text('B',cx-R*.83,y-R*.83,blue);text('A',cx+R*.83,y-R*.83,mint);
        text('A  '+names[0],10,13,mint,'left',sm,cx-39);text('B  '+names[1],w-10,13,blue,'right',sm,cx-39);
        const L=cx-Math.min(cx-28,R*1.36),W=2*(cx-L),Y=h-15;
        text('−1',L-8,Y,amber,'right');text('+1',L+W+8,Y,mint,'left');
        line(L,Y,cx,Y,amber+'65',4);line(cx,Y,L+W,Y,mint+'65',4);
        line(cx,Y-5,cx,Y+5,fg);
        if(r.correlation!=null){
          const a=r.correlation,v=cx+W*a/2,color=a<0?amber:mint;
          line(cx,Y,v,Y,color,4);head(v,Y,color);
        }
        text('r  '+(r.correlation==null?'—':(r.correlation>0?'+':'')+r.correlation.toFixed(2)),cx,Y-15,ice,'center',12,w-20,600);
      }else{
        legend(['X  '+names[0],'Y  '+names[1]],13,16);
        for(let i=-4;i<=4;i++){
          const o=R*i/4,b=i?soft:'#3b6073';
          line(cx-R,y+o,cx+R,y+o,b);line(cx+o,y-R,cx+o,y+R,b);
        }
        line(cx-R,y+R,cx+R,y-R,'#284c59');line(cx-R,y-R,cx+R,y+R,'#284c59');
        arc(cx,y,R,grid);arc(cx,y,R/2,grid);
        text('+Y',cx,y-R-10,blue);text('+X',cx+R+7,y,mint,'left');
        text('±'+fmt(amp,2)+' µV',cx,h-12,ice);
      }
      const end=clip(Math.round(r.t*fs),0,d.n-1),start=Math.max(0,end-Math.round(.6*fs));
      const xy=i=>{
        const u=signals[0][i]*R/amp,v=signals[1][i]*R/amp;
        return gonio?[cx+(u-v)/2,y-(u+v)/2]:[cx+u,y-v];
      };
      const steps=Math.min(12,end-start);
      for(let k=0;k<steps;k++){
        const a=Math.round(start+(end-start)*k/steps),b=Math.round(start+(end-start)*(k+1)/steps);
        c.beginPath();c.moveTo(...xy(a));
        for(let i=a+1;i<=b;i++)c.lineTo(...xy(i));
        c.globalAlpha=.12+.82*(k+1)/steps;stroke(mint+'28',4);stroke(mint,1.25);
      }
      c.globalAlpha=1;head(...xy(end),amber);
    }else if(mode==='phase'){
      const [letter,,a,b]=S.bands[d.band],R=Math.min(cx-39,cy-39);
      const phase=r.phase,deg=phase==null?'—':(phase>.05?'+':'')+(Math.abs(phase)<.05?0:phase).toFixed(1)+'°';
      text(letter+'  '+a+'–'+b+' Hz',10,13,mint,'left',sm,cx-25,600);
      text('A − B',w-10,13,blue,'right');
      for(let i=1;i<=3;i++)arc(cx,cy,R*i/3,i===3?'#416278':grid);
      for(let i=0;i<72;i++){
        const u=tau*i/72;
        line(...polar(cx,cy,u,i%18?R-3:0),...polar(cx,cy,u,R+(i%6?0:4)),i%6?grid:fg);
      }
      text('0°',cx,cy-R-12);text('+90°',cx+R+7,cy,fg,'left');text('−90°',cx-R-7,cy,fg,'right');text('±180°',cx,cy+R+12);
      for(let i=Math.max(0,r.index-14);i<r.index;i++)if(frames[i].phase!=null){
        c.globalAlpha=.75*(1-(r.index-i)/16);
        dot(...polar(cx,cy,frames[i].phase*tau/360,R*.88),2.7,blue);
      }
      c.globalAlpha=1;
      if(phase!=null){
        const u=phase*tau/360,P=polar(cx,cy,u,R*.91);
        arc(cx,cy,R+1,mint,Math.min(u,0)-tau/4,Math.max(u,0)-tau/4,2.6);
        line(cx,cy,...P,mint+'28',6);line(cx,cy,...P,mint,1.8);head(...P,amber);dot(cx,cy,3,mint);
      }
      const desc=phase==null?T('頻帶訊號不足','Insufficient band signal'):deg;
      text(desc,cx,h-12,phase==null?fg:ice,'center',phase==null?sm:14,w-16,600);
      text('A  '+names[0],10,h-12,mint,'left',sm,cx-(phase==null?85:46));
      text('B  '+names[1],w-10,h-12,blue,'right',sm,cx-(phase==null?85:46));
    }else if(mode==='levels'){
      legend(names,13,31);const L=narrow?28:64,W=w-L-49,H=(h-52)/5;
      ticks(1,narrow?2:4).forEach(s=>{
        const x=L+s*W;line(x,25,x,h-27,grid);text(fmt(d.maxLevel*s,2),x,h-13,fg);
      });
      text('µV RMS',cx,13,fg);
      S.bands.forEach(([tag,,a,b,col],j)=>{
        const y=26+H*(j+.5);
        text(tag,13,y,col,'center',15,w,600);
        if(!narrow)text(a+'–'+b,27,y,fg,'left',10);
        for(let i=0;i<2;i++){
          const level=r.levels[i][j],Y=y+(i?1:-1)*H*.155,color=palette[i],th=Math.max(2,H*.19);
          c.fillStyle=soft;c.fillRect(L,Y-th/2,W,th);
          if(level!=null){
            const z=level/d.maxLevel*W;
            c.fillStyle=color;c.fillRect(L,Y-th/2,z,th);
            for(let x=L+6;x<L+z;x+=7){c.fillStyle='#1326348a';c.fillRect(x,Y-th/2,1,th)}
          }
          text(level!=null&&level<1e-9?'0':fmt(level),w-9,Y,color,'right',Math.min(11,H*.34),38);
        }
      });
    }else if(mode==='radial'){
      const R=Math.min(cx-29,cy-30),y=cy+6,inner=Math.min(R*.55,Math.max(25,R*.37)),angle=f=>(f/high-.5)*tau*.80;
      legend();
      for(let k=0;k<=3;k++)arc(cx,y,inner+(R-inner)*k/3,grid,angle(0)-tau/4,angle(high)-tau/4);
      for(const f of fftTicks){
        const a=angle(f);
        line(...polar(cx,y,a,inner),...polar(cx,y,a,R+4),grid);
        text(fmt(f),...polar(cx,y,a,R+14),fg);
      }
      for(let q=1;q>=0;q--){
        const color=palette[q];
        c.beginPath();
        for(let i=low;i<freq.length;i++){
          const xy=polar(cx,y,angle(freq[i]),inner+scale(r.p[q][i])*(R-inner));
          if(i===low)c.moveTo(...xy);else c.lineTo(...xy);
        }
        stroke(color,1.55);
        c.arc(cx,y,inner,angle(freq.at(-1))-tau/4,angle(freq[low])-tau/4,true);
        c.closePath();c.fillStyle=color+'29';c.fill();
        if(r.peak[q]!=null){
          const f=r.peak[q],v=r.p[q][Math.round(f/d.df)];
          dot(...polar(cx,y,angle(f),inner+scale(v)*(R-inner)),2.8,color);
        }
      }
      text(T('峰值 Hz','Peak Hz'),cx,y-13,fg,'center',10,inner*2);
      text(fmt(r.peak[0]),cx,y,mint,'center',12,inner*2,600);
      text(fmt(r.peak[1]),cx,y+13,blue,'center',12,inner*2,600);
      text(dB[0]+'…'+dB[1]+' dB (µV²/Hz)',cx,h-10,fg);
    }else if(mode==='fft'){
      const L=37,W=w-L-15,Y=36,H=h-Y-25,map=i=>L+freq[i]/high*W;
      text(names[0]+'   ·   dB (µV²/Hz)',10,13,fg,'left',sm,w-103);
      text(T('峰值 ','Peak ')+fmt(r.peak[0])+' Hz',w-10,13,mint,'right',sm,92,600);
      const traces=[[r.hold,amber,T('峰值保持','Peak hold')],[r.mean,blue,T('平均','Mean')],[r.p[0],mint,T('當前','Current')]];
      traces.forEach(([,color,name],i)=>{
        const x=L+i*W/3;line(x,27,x+9,27,color,2);text(name,x+13,27,color,'left',10,W/3-13);
      });
      ticks(1,3).forEach(s=>{
        const y=Y+H*(1-s);line(L,y,L+W,y);text(dB[0]+s*45,L-6,y,fg,'right')
      });
      fftTicks.forEach(f=>{
        const x=L+f/high*W;line(x,Y,x,Y+H,soft);text(fmt(f),x,h-12);
      });
      text('Hz',10,h-12,fg,'left');
      for(const [lineP,color] of traces){
        c.beginPath();for(let i=low;i<freq.length;i++){
          const x=map(i),y=Y+H*(1-scale(lineP[i]));
          if(i===low)c.moveTo(x,y);else c.lineTo(x,y);
        }
        if(color===amber)c.setLineDash([4,3]);stroke(color,color===mint?1.7:1.2);c.setLineDash([]);
        if(color===mint){c.lineTo(map(freq.length-1),Y+H);c.lineTo(map(low),Y+H);c.closePath();c.fillStyle=fade(Y,Y+H,mint);c.fill()}
      }
    }else if(mode==='waterfall'){
      const L=15,W=(w-34)*.87,dx=w-30-W,H=(h-49)*.49,depth=h-49-H,Y=h-26;
      const first=Math.max(0,r.index-30),steps=r.index-first;
      text(names[0]+'  ·  '+dB[0]+'…'+dB[1]+' dB (µV²/Hz)',10,13,fg,'left',sm,w-109);
      text(fmt(d.times[first])+'–'+fmt(r.time)+' s',w-10,13,ice,'right',sm,95);
      for(const f of fftTicks){
        const x=L+W*f/high;
        line(x,Y,x+dx,Y-depth);text(fmt(f),x,Y+14);
      }
      text('Hz',w-11,Y+14,fg,'right');
      for(let j=0;j<=steps;j++){
        const p=frames[first+j].p[0],s=(steps-j)/Math.max(1,steps),base=Y-depth*s;
        const x=i=>L+dx*s+W*freq[i]/high;
        c.beginPath();
        for(let i=low;i<freq.length;i++){
          const y=base-H*scale(p[i]);if(i===low)c.moveTo(x(i),y);else c.lineTo(x(i),y);
        }
        const f=c.createLinearGradient(0,base-H,0,base);
        f.addColorStop(0,amber);f.addColorStop(.42,mint);f.addColorStop(1,'#4982e8');
        c.globalAlpha=1-.5*s;stroke(f,j===steps?1.9:1);
        c.lineTo(x(freq.length-1),base);c.lineTo(x(low),base);c.closePath();
        c.fillStyle='#0d2033df';c.fill();c.fillStyle=fade(base-H,base,mint);c.fill();
      }
      c.globalAlpha=1;
    }else if(mode==='persistence'){
      const L=16,W=w-32,H=(h-51)/2,Y=24,duration=Math.min(1,d.duration);
      const end=clip(Math.round(r.t*fs),Math.round(duration*fs),d.n),span=Math.round(duration*fs),start=end-span;
      legend(names,13,36);text('±'+fmt(amp,2)+' µV',cx,13,fg);
      for(let j=0;j<=10;j++)line(L+j*W/10,Y,L+j*W/10,Y+2*H,j%5?soft:grid);
      for(let q=0;q<2;q++){
        const base=Y+H*(q+.5),color=palette[q];
        for(let j=-2;j<=2;j++)line(L,base+H*j/4,L+W,base+H*j/4,j?soft:'#325266');
        const step=Math.max(1,Math.ceil(span/W));
        for(let sweep=Math.min(5,Math.floor(start/span));sweep>=0;sweep--){
          const a=start-sweep*span;
          c.beginPath();
          // Keep extrema in temporal order, including sub-pixel spikes.
          const point=i=>[L+i*W/span,base-H*.46*signals[q][a+i]/amp];
          c.moveTo(...point(0));
          for(let i=0;i<span;i+=step){
            let lo=i,hi=i;
            for(let k=i+1;k<Math.min(span,i+step);k++){
              if(signals[q][a+k]<signals[q][a+lo])lo=k;
              if(signals[q][a+k]>signals[q][a+hi])hi=k;
            }
            c.lineTo(...point(Math.min(lo,hi)));if(lo!==hi)c.lineTo(...point(Math.max(lo,hi)));
          }
          c.globalAlpha=1/(1+sweep*2);if(!sweep)stroke(color+'24',4);stroke(color,sweep?1:1.45);
        }
        c.globalAlpha=1;
      }
      const x=L+W*clip((r.t*fs-start)/span);line(x,Y,x,Y+2*H,amber,1.2);
      text(fmt(start/fs,2)+' s',L,h-12,fg,'left');text(fmt(end/fs,2)+' s',L+W,h-12,fg,'right');
      text(T('每格 ','Per div ')+fmt(duration*1000/10)+' ms',cx,h-12,fg);
    }else if(mode==='centroid'){
      const L=34,W=w-L-18,Y=30,H=h-Y-26;
      const [bottom,top]=d.extent,x=t=>L+W*t/d.duration,y=v=>Y+H*(top-v)/(top-bottom);
      legend(names.map((n,i)=>n+'   '+fmt(r.centroid[i])+' Hz'));
      ticks(top-bottom,3).map(v=>v+bottom).forEach(v=>{line(L,y(v),L+W,y(v));text(fmt(v),L-5,y(v),fg,'right',sm,29)});
      ticks(d.duration,narrow?3:5).forEach(v=>{line(x(v),Y,x(v),Y+H,soft);text(fmt(v),x(v),h-12)});
      text('s',14,h-12);
      for(let q=1;q>=0;q--){
        const color=palette[q];
        c.beginPath();let first=true;
        frames.forEach(f=>{
          const v=f.centroid[q];if(v==null){first=true;return}
          if(first)c.moveTo(x(f.time),y(v));else c.lineTo(x(f.time),y(v));first=false;
        });
        stroke(color+'29',5);stroke(color,1.7);
        if(frames.every(f=>f.centroid[q]!=null)){
          c.lineTo(x(d.times.at(-1)),Y+H);c.lineTo(x(d.times[0]),Y+H);c.closePath();c.fillStyle=fade(Y,Y+H,color);c.fill()
        }
      }
      line(x(r.t),Y,x(r.t),Y+H,amber);
      for(let q=0;q<2;q++)if(r.centroid[q]!=null)head(x(r.time),y(r.centroid[q]),palette[q]);
      if(r.centroid.every(v=>v==null))unavailable();
    }
    c.restore();return r;
  }
  return {analyze,read,paint,modes,title};
}
const ScopeMeters=createScopeMeters(typeof module!=='undefined'?require('./signal.js'):Signal);
if(typeof module!=='undefined')module.exports=ScopeMeters;
