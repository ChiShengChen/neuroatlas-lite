/* Canvas plots. Each chart gets pixels from an analysis or from the recording. */
const Charts=(()=>{
  const mint='#5be8ca',soft='#9aacc2',grid='#243341',ink='#e1ebf7';
  const lines=['#53ddc2','#58bbff','#ac96ff','#f5b46b','#f180aa','#6edfd8'];
  const stops=['#30206e','#4b43c9','#4377ee','#19abe8','#22ded5','#55efae','#b5f77f','#ffe37c','#ff9661'];
  const topoStops=['#362279','#3f4fcd','#2687ef','#18b6dc','#2ed9b6','#92e990','#f0ed84','#ffb458','#fa6755'];
  const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
  const fmt=x=>Math.abs(x)>=100?x.toFixed(0):x.toFixed(1);
  const clock=x=>{
    const t=Math.max(0,Math.floor(x+.00001)),n=v=>String(v).padStart(2,'0');
    return (t>=3600?n(Math.floor(t/3600))+':':'')+n(Math.floor(t%3600/60))+':'+n(t%60);
  };
  function palette(stops){
    const colors=stops.map(s=>s.slice(1).match(/../g).map(x=>parseInt(x,16)));
    return Array.from({length:256},(_,i)=>{
      let u=i/255*(colors.length-1),j=Math.min(colors.length-2,Math.floor(u)),z=u-j;
      const rgb=colors[j].map((v,k)=>Math.round(v*(1-z)+colors[j+1][k]*z));
      return {rgb,css:'rgb('+rgb.join(',')+')'};
    });
  }
  const spectral=palette(stops),thermal=palette(topoStops);
  const color=(u,p=spectral)=>p[Math.round(clamp(u)*255)].css;
  const gradient=(ctx,x,y,X,Y,p=stops)=>{
    const g=ctx.createLinearGradient(x,y,X,Y);p.forEach((v,i)=>g.addColorStop(i/(p.length-1),v));return g;
  };
  function init(el){
    el.atlasAxis=null;if(el.timeGuide)el.timeGuide.hidden=true;
    const {width:w,height:h}=el.getBoundingClientRect();
    const scale=Math.min(2,window.devicePixelRatio||1,7800/Math.max(1,h),Math.sqrt(13000000/Math.max(1,w*h)));
    if(el.width!==Math.round(w*scale)||el.height!==Math.round(h*scale)){
      el.width=Math.round(w*scale);el.height=Math.round(h*scale);
    }
    const c=el.getContext('2d');
    c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,w,h);el.hit=null;
    c.lineWidth=1;c.lineCap='round';c.lineJoin='round';
    return {c,w,h};
  }
  function text(c,s,x,y,align='center',fill=soft,size=12,bold=400){
    c.fillStyle=fill;c.textAlign=align;c.textBaseline='middle';
    c.font=bold+' '+size+'px "Segoe UI",Arial,"Noto Sans TC",sans-serif';c.fillText(s,x,y);
  }
  function line(c,x,y,X,Y,stroke=grid,width=1){
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
  }
  function dot(c,x,y,r,fill,stroke,lw=1){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke()}
  }
  function empty(el,message){
    const {c,w,h}=init(el);message.split('\n').forEach((s,i)=>text(c,s,w/2,h/2+i*23-8,'center',soft,14));
  }
  function bounds(values,lo=.03,hi=.997){
    values.sort((a,b)=>a-b);
    let a=5*Math.floor(values[Math.floor((values.length-1)*lo)]/5),b=5*Math.ceil(values[Math.floor((values.length-1)*hi)]/5);
    if(b<a+5)b=a+5;
    return [Math.max(a,b-65),b];
  }
  function waterfall(el,s,view,start,mirror=false){
    const {c,w,h}=init(el),{frames,times,df,bins}=s;
    const maxF=(bins-1)*df, narrow=w<520;
    let [lo,hi]=s.range;
    const yaw=view.yaw, pitch=view.pitch, tcount=Math.min(frames.length,Math.floor(Math.max(h*.37,65)));
    const height=Math.max(26,h-((narrow?29:34)+12)-h*(pitch+Math.abs(yaw)*.57))*view.zoom;
    const side=Math.abs(yaw),dx=(w-(narrow?78:103))*side;
    const left=(narrow?36:47)+(yaw<0?dx:0);
    const width=w-dx-(narrow?78:103),skew=yaw*h*.57;
    const base=h-(narrow?29:34)-Math.max(skew,0),depth=h*pitch;
    const x=(f,t)=>left+width*f+Math.sign(yaw)*dx*t;
    const y=(f,t,z)=>base+skew*f-depth*t-height*z;
    const p=(f,t,z=0)=>[x(f,t),y(f,t,z)];
    const join=(a,b,stroke=grid,width=.8)=>line(c,...a,...b,stroke,width);
    const ticks=narrow?4:8,steps=narrow?3:5;
    const ampTick=narrow||height<100?2:4;
    const axis=yaw<0?1:0;
    for(let i=0;i<=ticks;i++){
      const f=i/ticks;
      join(p(f,0),p(f,1));join(p(f,1),p(f,1,1),'#2534429c');
    }
    for(let i=0;i<=steps;i++){
      const t=i/steps;
      join(p(0,t),p(1,t));join(p(axis,t),p(axis,t,1),'#25344299');
    }
    for(let i=0;i<=ampTick;i++){
      const z=i/ampTick;
      join(p(0,1,z),p(1,1,z),'#2a394a96');join(p(axis,0,z),p(axis,1,z),'#304051b0');
      const [u,v]=p(axis,0,z);
      if(v>11)text(c,+(lo+(hi-lo)*z).toFixed(1),u+(axis?9:-9),v,axis?'left':'right',soft,12);
    }
    const [u,v]=p(axis,0,1);
    if(v>30)text(c,'dB',u+(axis?10:-6),v-18,axis?'left':'right',soft);
    join(p(axis,0),p(axis,0,1),'#455267');
    const saved=[];
    const stepsX=mirror?(bins-1)*2:bins-1;
    // Back-to-front opaque curtains, with the line colour evaluated at each spectral ordinate.
    for(let j=tcount-1;j>=0;j--){
      const t=j/Math.max(1,tcount-1),r=Math.round(t*(frames.length-1)),row=frames[r];
      const g=c.createLinearGradient(x(0,t),0,x(1,t),0);
      const ridge=new Path2D(),xx=[],yy=[];
      const density=i=>mirror?Signal.signedDensity(row,i,df,s.nyquist):row[i];
      for(let i=0;i<=stepsX;i++){
        const k=mirror?Math.abs(i-(bins-1)):i,f=i/stepsX;
        const smooth=(density(Math.max(0,k-1))+density(k)*3+density(Math.min(bins-1,k+1)))/5;
        const z=clamp((Signal.db(smooth)-lo)/(hi-lo));
        const a=x(f,t),b=y(f,t,z);
        xx.push(a);yy.push(b);
        g.addColorStop(f,color(z));
        saved.push({x:a,y:b,r,k,hz:mirror?(i-bins+1)*df:k*df,value:density(k)});
      }
      ridge.moveTo(xx[0],yy[0]);
      for(let i=1;i<stepsX;i++)ridge.quadraticCurveTo(xx[i],yy[i],(xx[i]+xx[i+1])/2,(yy[i]+yy[i+1])/2);
      ridge.lineTo(xx[stepsX],yy[stepsX]);
      const body=new Path2D(ridge);
      body.lineTo(...p(1,t));body.lineTo(...p(0,t));body.closePath();
      c.fillStyle='#101535';c.fill(body);
      c.globalAlpha=.24;c.fillStyle=g;c.fill(body);c.globalAlpha=1;
      const shade=c.createLinearGradient(0,y(.5,t,1),0,y(.5,t,0));
      shade.addColorStop(0,'#16275110');shade.addColorStop(.56,'#0d133344');shade.addColorStop(1,'#0b102ec9');
      c.fillStyle=shade;c.fill(body);
      c.strokeStyle=g;c.globalAlpha=.80+.2*(1-t);c.lineWidth=narrow?1:1.18;c.stroke(ridge);c.globalAlpha=1;
    }
    join(p(0,0),p(1,0),'#516079',1);
    const freqStep=maxF>35?(narrow&&mirror?20:narrow||mirror?10:5):maxF>18&&narrow&&mirror?10:5;
    for(let i=mirror?-Math.floor(maxF/freqStep)*freqStep:0;i<=maxF+.01;i+=freqStep){
      const f=mirror?.5+i/(2*maxF):i/maxF,[a,b]=p(f,0);
      line(c,a,b,a,b+4,'#596780');text(c,i,a,b+16,'center','#b4c3d6');
    }
    const [e,d]=p(1,0);text(c,'Hz',e+17,d+16,'center',soft,12);
    for(let i=1;i<=steps;i++){
      const sec=+(times[0]+i/steps*(times.at(-1)-times[0])).toFixed(1);
      const t=(sec-times[0])/(times.at(-1)-times[0]||1),other=1-axis,[a,b]=p(other,t);
      text(c,(sec%1===0?sec:sec.toFixed(1))+' s',a+(other?9:-9),b,other?'left':'right',soft,12);
    }
    el.hit=(a,b)=>{
      let dist=440,pick=null;
      for(let i=saved.length-1;i>=0;i--){
        const q=saved[i],d=(q.x-a)**2+(q.y-b)**2;
        if(d<dist){dist=d;pick=q}
      }
      if(!pick)return;
      const {r,k}=pick;
      el.dispatchEvent(new CustomEvent('atlasframe',{bubbles:true,detail:start+times[r]}));
      return clock(start+times[r])+'   ·   '+fmt(pick.hz)+' Hz\n'+fmt(Signal.db(pick.value))+' dB re 1 µV²/Hz';
    };
  }
  function pixelLayer(c,w,h,fn){
    const tmp=document.createElement('canvas');tmp.width=w;tmp.height=h;
    const ctx=tmp.getContext('2d'),im=ctx.createImageData(w,h),a=im.data;
    for(let j=0,q=0;j<h;j++)for(let i=0;i<w;i++,q+=4){
      let rgb=fn(i,j);if(!rgb)continue;
      a[q]=rgb[0];a[q+1]=rgb[1];a[q+2]=rgb[2];a[q+3]=255;
    }
    ctx.putImageData(im,0,0);return tmp;
  }
  function heat(el,s,start){
    const {c,w,h}=init(el),W=w-79,H=h-54,L=47,T=20;
    el.atlasAxis=[L,32,start+s.times[0],start+s.times.at(-1)];
    const v=s.frames,n=v.length,b=v[0].length;
    const [lo,hi]=s.range;
    const nx=n,ny=b;
    const value=(x,y)=>Signal.db(v[x][y]);
    const img=pixelLayer(c,nx,ny,(i,j)=>spectral[Math.round(255*clamp((value(i,ny-1-j)-lo)/(hi-lo)))].rgb);
    c.drawImage(img,L,T,W,H);
    const xt=i=>clock(start+s.times[i]),yt=i=>Math.round(i*s.df*10)/10;
    const ticks=w<500?3:6;
    for(let i=0;i<=ticks;i++){
      text(c,xt(Math.round((nx-1)*i/ticks)),L+W*i/ticks,h-16);
    }
    for(let i=0;i<=5;i++){
      text(c,yt(Math.round((ny-1)*i/5)),L-9,T+H*(1-i/5),'right');
    }
    text(c,'Hz',L-2,9,'left');
    el.hit=(x,y)=>{
      const a=(x-L)/W,d=1-(y-T)/H;
      if(a<0||a>1||d<0||d>1)return;
      const i=Math.round(a*(nx-1)),j=Math.round(d*(ny-1));
      return xt(i)+'   ·   '+yt(j)+' Hz\n'+fmt(value(i,j))+' dB re 1 µV²/Hz';
    };
  }
  function linePlot(el,s,start,trend=false){
    const {c,w,h}=init(el),L=45,W=w-76,H=h-58,T=24;
    if(trend)el.atlasAxis=[L,31,start+s.times[0],start+s.times.at(-1)];
    const data=trend?s.frames.map(row=>Signal.integrate(row,s.df).rel):[...s.p].map(x=>[Signal.db(x)]);
    const [lo,hi]=trend?[0,100]:bounds(data.slice(1).flat(),0,1);
    const X=i=>L+W*i/(data.length-1),Y=v=>T+H-H*clamp((v-lo)/(hi-lo));
    for(let j=0;j<=4;j++){
      line(c,L,T+j*H/4,L+W,T+j*H/4);
      text(c,Math.round(hi-j*(hi-lo)/4),L-9,T+j*H/4,'right');
    }
    const xlab=j=>trend?clock(start+s.times[j]):Math.round(j*s.df*10)/10;
    const nt=trend?Math.min(w<500?4:8,Math.max(1,Math.floor(s.times.at(-1)-s.times[0]))):w<500?4:8;
    for(let j=0;j<=nt;j++){
      const i=Math.round((data.length-1)*j/nt);
      line(c,X(i),T,X(i),H+T);text(c,xlab(i),X(i),h-15);
    }
    text(c,trend?'%':'dB',L-5,9,'right');
    if(!trend)text(c,'Hz',w-1,h-15,'right');
    for(let k=0;k<data[0].length;k++){
      const path=new Path2D();data.forEach((v,i)=>path.lineTo(X(i),Y(v[k])));
      c.strokeStyle=trend?Signal.bands[k][4]:mint;c.lineWidth=2;c.stroke(path);
      if(!trend){
        path.lineTo(L+W,H+T);path.lineTo(L,H+T);path.closePath();
        c.fillStyle=gradient(c,0,T,0,T+H,['#4de6c43b','#4de6c400']);c.fill(path);
      }
    }
    el.hit=x=>{
      if(x<L||x>L+W)return;
      const i=Math.round((x-L)*(data.length-1)/W);
      return trend?xlab(i)+'\n'+data[i].map((v,k)=>Signal.bands[k][1]+'   '+fmt(v)+'%').join('\n'):xlab(i)+' Hz   ·   '+fmt(data[i][0])+' dB re 1 µV²/Hz';
    };
  }

  const scalpCache=new Map();
  function scalp(el,points,unit,selected,small=false){
    if(points.length<4)return empty(el,I18n.t('notEnough'));
    const {c,w,h}=init(el);
    const r=Math.min((w-(small?10:98))/2.32,(h-(small?33:17))/2.2);
    if(r<=2)return;
    const cx=small?w/2:(w-63)/2,cy=(h-(small?30:0))/2+.06*r;
    const vals=points.map(p=>p.value),low=Math.min(...vals),high=Math.max(...vals),span=high-low;
    const size=small?150:Math.min(420,Math.max(220,Math.round(r*2)));
    const id=size+'|'+points.map(p=>p.xy.join(',')).join(';');
    // Cache inverse-distance weights, bounded so changing files releases old layouts.
    let cache=scalpCache.get(id);
    if(!cache){
      if(scalpCache.size>=2)scalpCache.clear();
      const weights=new Float32Array(size*size*points.length);
      for(let j=0;j<size;j++)for(let i=0;i<size;i++){
        const x=2*(i+.5)/size-1,y=2*(j+.5)/size-1;
        if(x*x+y*y>1)continue;
        let total=0,o=(j*size+i)*points.length;
        for(let k=0;k<points.length;k++){
          const [a,b]=points[k].xy;
          const d=(x-a)**2+(y-b)**2;
          total+=(weights[o+k]=1/((d+.0001)**1.55));
        }
        for(let k=0;k<points.length;k++)weights[o+k]/=total;
      }
      cache=weights;scalpCache.set(id,weights);
    }
    const img=pixelLayer(c,size,size,(i,j)=>{
      let o=(j*size+i)*points.length;
      if(!cache[o])return;
      let v=0;for(let k=0;k<points.length;k++)v+=cache[o+k]*vals[k];
      const u=span<1e-9?.5:clamp((v-low)/span),rgb=thermal[Math.round(255*u)].rgb;
      return span>1e-9&&Math.abs(u*11-Math.round(u*11))<.029?rgb.map(v=>v*.86):rgb;
    });
    c.save();c.translate(cx,cy);c.scale(r,r);c.lineWidth=1.7/r;c.strokeStyle='#bacddd';
    c.beginPath();c.moveTo(-.127,-.995);c.lineTo(0,-1.115);c.lineTo(.127,-.995);c.stroke();
    for(const s of [-1,1]){
      c.beginPath();c.moveTo(.99*s,-.16);
      c.bezierCurveTo(1.14*s,-.26,1.12*s,.19,.984*s,.184);c.stroke();
    }
    c.restore();c.drawImage(img,cx-r,cy-r,r*2,r*2);
    c.beginPath();c.arc(cx,cy,r,0,Math.PI*2);c.strokeStyle='#c6d9e6';c.lineWidth=1.7;c.stroke();
    for(const p of points){
      let x=cx+r*p.xy[0],y=cy+r*p.xy[1];
      if(p.i===selected)dot(c,x,y,small?5:7,'#08172666','#f3fffc',1.7);
      dot(c,x,y,small?2.2:3.3,'#10202c','#e6f5ff',1.1);
      if(!small&&points.length<=32&&r>83){
        const l=Records.key(p.name).replace('FP','Fp').replace('Z','z'),v=y+(p.xy[1]>.7?-13:13);
        c.font='600 12px Arial';c.textAlign='center';c.textBaseline='middle';
        c.strokeStyle='#122037a3';c.lineWidth=2.3;c.strokeText(l,x,v);
        text(c,l,x,v,'center','#fff',12,600);
      }
    }
    if(small){
      const left=cx-r*.68; c.fillStyle=gradient(c,left,0,cx+r*.68,0,topoStops);c.fillRect(left,h-25,r*1.36,5);
      text(c,fmt(low),left,h-9);text(c,fmt(high),cx+r*.68,h-9);
    }else{
      const x=cx+1.13*r+17,barH=r*1.53,y=cy-barH/2;
      c.fillStyle=gradient(c,x,y+barH,x,y,topoStops);c.fillRect(x,y,8,barH);
      text(c,unit,x+5,y-17);
      for(let i=0;i<=4;i++)text(c,fmt(high-span*i/4),x+14,y+i*barH/4,'left');
    }
    el.hit=(x,y)=>{
      // Resolve overlapping touch targets by distance rather than file order.
      let p=null,best=small?12:16;
      for(const q of points){
        const dist=Math.hypot(x-cx-r*q.xy[0],y-cy-r*q.xy[1]);
        if(dist<best){best=dist;p=q}
      }
      if(p)return {text:p.name+'   ·   '+fmt(p.value)+' '+unit,index:p.i};
    };
  }


  function waves(el,rows,names,indices,fs,start,gain,selected){
    const {c,w,h}=init(el),len=rows[0].length,dur=len/fs,L=w<450?48:68,W=w-L-12;
    const row=(h-30)/indices.length;
    const ticks=Math.min(Math.floor(dur),w<430?4:w<700?6:10);
    for(let j=0;j<=ticks;j++){
      const x=L+W*j/ticks;
      line(c,x,4,x,h-30,grid);
      text(c,clock(start+dur*j/ticks),x,h-12,j===ticks?'right':'center');
    }
    const info=[];
    for(let j=0;j<indices.length;j++){
      const i=indices[j],x=rows[i],mid=(j+.5)*row;
      let mean=0,sq=0;
      for(const v of x){mean+=v;sq+=v*v}
      mean/=len;
      const amp=gain||Math.max(.01,3.35*Math.sqrt(Math.max(0,sq/len-mean*mean)));
      info.push({mean,amp});
      const col=i===selected?mint:lines[1+(j%5)];
      if(i===selected){c.fillStyle='#54ecc508';c.fillRect(0,mid-row/2,w,row)}
      let label=names[i].replace(/^EEG\s*/i,'').replace(/-REF$/i,'');
      text(c,label.length>7?label.slice(0,6)+'…':label,L-12,mid,'right',col,13,550);
      line(c,L,mid,L+W,mid,'#23313e');
      c.save();c.beginPath();c.rect(L,mid-.48*row,W,row*.96);c.clip();c.beginPath();
      const getY=v=>mid-(v-mean)/amp*row*.47;
      const step=Math.max(1,Math.floor(len/(W*1.5)));
      for(let k=0;k<len;k+=step){
        const xx=L+W*k/len;
        let min=x[k],max=min;
        for(let m=k+1;m<k+step&&m<len;m++){min=Math.min(x[m],min);max=Math.max(x[m],max)}
        if(step===1)c.lineTo(xx,getY(min));
        else{c.lineTo(xx,getY(min));c.lineTo(xx+.2,getY(max))}
      }
      c.strokeStyle=col;c.lineWidth=step>1?.82:1.1;c.globalAlpha=.92;c.stroke();c.restore();
    }
    el.hit=(x,y)=>{
      const j=Math.floor(y/row);if(j<0||j>=indices.length)return;
      const i=indices[j],k=clamp(Math.round((x-L)/W*len),0,len-1);
      return {index:i,text:names[i]+(x>=L?'   ·   '+(start+k/fs).toFixed(3)+' s   ·   '+rows[i][k].toFixed(2)+' µV':'')+'\n'+I18n.t('center')+' '+fmt(info[j].mean)+' µV   ·   ±'+fmt(info[j].amp)+' µV'};
    };
  }
  function rail(el,rec,profile,start,span){
    const {c,w,h}=init(el),x=w*start/rec.duration,windowW=w*span/rec.duration;
    c.fillStyle='#15403d99';c.fillRect(x,1,windowW,h-2);
    for(let i=0;i<w;i+=3){
      const a=profile[Math.min(profile.length-1,Math.floor(i/w*profile.length))];
      const size=clamp(a*.83,.04,1)*h*.45;
      line(c,i,h/2-size,i,h/2+size,i>=x&&i<=x+windowW?'#53dec5':i<x?'#378d87':'#435467',1.85);
    }
    for(const ev of rec.events){
      const a=ev.time/rec.duration*w;line(c,a,2,a,8,'#f5bb7a',2);
    }
    line(c,x,1,x,h-1,mint,2);
    dot(c,x,4,3.6,mint);line(c,x+windowW,3,x+windowW,h-3,'#50c4ae',1);
  }
  return {waterfall,heat,linePlot,scalp,waves,rail,empty,clock,fmt,bounds,clamp,stops};
})();
