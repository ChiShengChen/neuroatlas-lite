/* V57. Pure clock, event and FIR calculations shared by the desktop and Lite builds. */
'use strict';
function createEncoding(M){
  const finite=Number.isFinite,fail=k=>{throw Error(k)},bound=(x,a,b)=>Math.min(b,Math.max(a,x));
  function table(source){
    const lines=source.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(x=>x.trim()&&!x.startsWith('#'));
    if(lines.length<2)fail('format');
    const sep=lines[0].includes('\t')?'\t':',';
    function fields(line){
      const out=[];let q=false,col='';
      for(let i=0;i<line.length;i++){
        if(line[i]==='"'){
          if(q&&line[i+1]==='"'){col+='"';i++}else q=!q
        }else if(!q&&line[i]===sep){out.push(col.trim());col=''}
        else col+=line[i]
      }
      if(q)fail('format');out.push(col.trim());return out
    }
    const header=fields(lines.shift()).map(v=>v.toLowerCase());
    if(new Set(header).size!==header.length||header.includes(''))fail('format');
    return {header,lines,parse:line=>{const values=fields(line);if(values.length!==header.length)fail('format');return values}}
  }
  function number(x){
    if(x==null||!String(x).trim()||!finite(+x))fail('format');return +x
  }
  function bids(source){
    const {header,lines,parse}=table(source),index=k=>header.indexOf(k),a=index('onset'),b=index('duration'),
      types=['word','text','label','stim_file','trial_type'].map(index).filter(i=>i>=0);
    if(a<0||b<0||!types.length||lines.length>5000)fail('format');
    return lines.map(line=>{
      const v=parse(line),start=number(v[a]),duration=number(v[b]),text=types.map(i=>v[i]).find(x=>x&&x!=='n/a');
      if(!text||text.length>2000||duration<0||!finite(start+duration))fail('format');
      return {start,duration:duration||.05,text,kind:'text',link:true,point:duration===0}
    })
  }
  function feature(source,name){
    const {header,lines,parse}=table(source),t=header.findIndex(x=>/^(time|time_s|time_ms|seconds|t)$/.test(x)),
      col=header.indexOf('value'),factor=header[t]==='time_ms'?.001:1;
    if(t<0||col<0||lines.length<3||lines.length>2500000)fail('format');
    const values=new Float32Array(lines.length),first=number(parse(lines[0])[t])*factor,
      last=number(parse(lines.at(-1))[t])*factor,fs=(lines.length-1)/(last-first);
    if(!(fs>=1&&fs<=16384)||Math.abs(first)>86400)fail('format');
    let prev=-Infinity;
    lines.forEach((x,i)=>{
      const v=parse(x),time=number(v[t])*factor;
      if(time<=prev||Math.abs((time-first)*fs-i)>.05)fail('clock');
      prev=time;values[i]=number(v[col]);if(!finite(values[i])||Math.abs(values[i])>1e15)fail('format')
    });
    return {name,fs,count:values.length,duration:values.length/fs,offset:first,ppm:0,feature:true,slice:(i,j)=>values.subarray(i,j)}
  }
  function pairs(source){
    const {header,lines,parse}=table(source),a=header.indexOf('track_s'),b=header.indexOf('eeg_s'),id=header.indexOf('id');
    if(a<0||b<0||lines.length>2000)fail('anchors');
    return lines.map((line,i)=>{const v=parse(line);return {x:number(v[a]),y:number(v[b]),id:id<0?String(i+1):v[id]}})
  }
  function matching(left,right){
    function unique(items){
      const m=new Map();
      for(const {id,t} of items){
        const key=String(id||'').trim();if(!key||!finite(t))continue;
        m.set(key,m.has(key)?null:t)
      }
      return m
    }
    const a=unique(left),b=unique(right),out=[];
    for(const [id,y] of a)if(finite(y)&&finite(b.get(id)))out.push({id,x:b.get(id),y});
    return out
  }
  // Rising edges on recorded sync/TTL channels only. No physiological lag optimization.
  function edges(s,threshold,gap=.08){
    if(!finite(threshold)||!(gap>=0)||!s?.count||s.count>20000000)fail('anchors');
    const out=[];let prev;
    for(let i=0;i<s.count;i+=65536){
      const col=s.slice(i,Math.min(s.count,i+65536));
      for(let j=0;j<col.length;j++){
        const t=(i+j)/s.fs;
        if(prev<threshold&&col[j]>=threshold&&(!out.length||t-out.at(-1)>=gap))out.push(t);
        if(out.length>2000)fail('anchors');
        prev=col[j]
      }
    }
    return out
  }
  function edgePairs(master,other,l,r){
    const left=edges(master,l),right=edges(other,r);
    if(left.length!==right.length)fail('pulseCount');
    return left.map((y,i)=>({id:String(i+1),x:right[i],y}))
  }
  function median(v){v.sort((a,b)=>a-b);return .5*(v[v.length>>1]+v[(v.length-1)>>1])}
  function fitClock(points,tolerance=.025){
    const v=[...points].sort((a,b)=>a.x-b.x);
    if(v.length<2||v.length>2000||!(tolerance>0&&tolerance<=1)||new Set(v.map(p=>p.id)).size!==v.length||
      v.some((p,i)=>!p.id||!finite(p.x+p.y)||(i&&p.x<=v[i-1].x)))fail('anchors');
    const sample=v.length<=100?v:Array.from({length:100},(_,i)=>v[Math.round(i*(v.length-1)/99)]);
    const slopes=[];
    for(let i=0;i<sample.length;++i)for(let j=0;j<i;++j)slopes.push((sample[i].y-sample[j].y)/(sample[i].x-sample[j].x));
    let slope=median(slopes),offset=median(v.map(p=>p.y-slope*p.x));
    const err=p=>p.y-(offset+slope*p.x);
    let good;
    for(let pass=0;pass<4;pass++){
      good=v.filter(p=>Math.abs(err(p))<=tolerance+1e-10);
      if(good.length<Math.max(2,Math.ceil(v.length*.7))||good.at(-1).x-good[0].x<1)fail('agreement');
      const mx=good.reduce((s,p)=>s+p.x,0)/good.length,my=good.reduce((s,p)=>s+p.y,0)/good.length;
      slope=good.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0)/good.reduce((s,p)=>s+(p.x-mx)**2,0);
      offset=my-slope*mx
    }
    if(!finite(slope+offset)||Math.abs(slope-1)>.1||Math.abs(offset)>1e8||
       good.some(p=>Math.abs(err(p))>tolerance+1e-10))fail('agreement');
    return {offset,ppm:(slope-1)*1e6,n:good.length,total:v.length,
      span:good.at(-1).x-good[0].x,rmse:Math.sqrt(good.reduce((s,p)=>s+err(p)**2,0)/good.length),
      max:Math.max(...good.map(p=>Math.abs(err(p)))),points:v.map(p=>({...p,residual:err(p),keep:good.includes(p)}))}
  }
  function videoState(track,t){
    const raw=M.local(t,track),live=raw>=0&&raw<track.duration;
    return {live,position:bound(raw,0,track.duration),rate:1/(1+(track.ppm||0)/1e6)}
  }
  // A row is the mean EEG in a 31.25 ms bin. Lag zero uses that same stimulus bin.
  function series(e,s,cues,mode,a,b){
    const hz=32;
    if(e.fs<hz||b-a>600.00001||b-a<20)fail('length');
    if(s){a=Math.max(a,s.offset);b=Math.min(b,M.at(s.duration,s));if(s.fs<hz)fail('rate')}
    const n=Math.floor((b-a)*hz+1e-8);
    if(n<20*hz)fail('length');
    const stim=new Float64Array(n),target=new Float64Array(n);
    function mean(track,l,r){
      const slice=M.range(track,l,r);
      if(!slice)fail('coverage');
      const x=track.slice(...slice);
      let val=0;for(const sample of x)val+=sample;
      return val/x.length
    }
    for(let j=0;j<n;j++){
      const l=a+j/hz,r=a+(j+1)/hz;
      target[j]=mean(e,l,r);
      if(s)stim[j]=s.pcm?M.rms(s,l,r):mean(s,l,r)
    }
    if(!s){
      for(const c of cues){
        if(c.kind!=='text')continue;
        const j=Math.floor((c.start-a)*hz+1e-8);
        if(j<0||j>=n)continue;
        stim[j]+=mode==='length'?Array.from(c.text.replace(/\s/g,'')).length:1
      }
    }
    return {stim,target,hz,a}
  }
  function correlation(x,y){
    let sx=0,sy=0;
    for(let j=0;j<x.length;j++){sx+=x[j];sy+=y[j]}
    let xx=0,xy=0,yy=0;
    for(let j=0;j<x.length;j++){
      const u=x[j]-sx/x.length,v=y[j]-sy/x.length;xx+=u*u;xy+=u*v;yy+=v*v
    }
    return xx*yy>0?bound(xy/Math.sqrt(xx*yy),-1,1):null
  }
  function solve(H,g){
    // Cholesky factor of the positive definite penalized Gram matrix.
    const p=g.length,L=Array.from({length:p},()=>new Float64Array(p)),w=new Float64Array(p);
    for(let i=0;i<p;i++){
      for(let j=0;j<=i;j++){
        let v=H[i][j];for(let k=0;k<j;k++)v-=L[i][k]*L[j][k];
        L[i][j]=i===j?Math.sqrt(v):v/L[j][j]
      }
      let v=g[i];for(let j=0;j<i;j++)v-=L[i][j]*w[j];w[i]=v/L[i][i]
    }
    for(let i=p-1;i>=0;i--){
      let v=w[i];for(let j=i+1;j<p;j++)v-=L[j][i]*w[j];w[i]=v/L[i][i]
    }
    return w
  }
  function encode({stim:x,target:y,hz,a},lag=16,lambda=.1){
    const n=x.length,split=Math.floor(n*.7),start=split+lag,p=lag+1,train=split-lag;
    if(n!==y.length||!Number.isInteger(lag)||lag<1||lag>32||!finite(lambda)||lambda<=0||n<640||n>19200)fail('length');
    const stats=(v,l,r)=>{
      let mean=0,q=0;
      for(let i=l;i<r;i++){const d=v[i]-mean;mean+=d/(i-l+1);q+=(v[i]-mean)*d}
      if(!finite(q)||q<=1e-24)fail('variation');
      return [mean,Math.sqrt(q/(r-l))]
    };
    const [mu,sd]=stats(x,0,split),[baseline]=stats(y,lag,split);
    stats(x,split,n);stats(y,start,n);
    const z=Float64Array.from(x,v=>(v-mu)/sd);
    const means=new Float64Array(p);
    for(let j=0;j<p;j++)for(let t=lag;t<split;t++)means[j]+=z[t-j]/train;
    const H=Array.from({length:p},()=>new Float64Array(p)),g=new Float64Array(p);
    for(let j=0;j<p;j++){
      for(let t=lag;t<split;t++){
        const v=z[t-j]-means[j];
        g[j]+=v*(y[t]-baseline);
        for(let k=0;k<=j;k++)H[j][k]+=v*(z[t-k]-means[k])
      }
      H[j][j]+=lambda*train
    }
    const weights=solve(H,g),pred=new Float64Array(n-start),observed=y.slice(start),control=new Float64Array(n-start);
    const shift=Math.floor((n-split)/2);
    let loss=0,baseLoss=0;
    for(let t=start;t<n;t++){
      let m=baseline,c=baseline;
      for(let j=0;j<p;j++){
        m+=weights[j]*(z[t-j]-means[j]);
        c+=weights[j]*(z[split+(t-j-split+shift)%(n-split)]-means[j])
      }
      pred[t-start]=m;control[t-start]=c;
      loss+=(m-y[t])**2;baseLoss+=(baseline-y[t])**2
    }
    return {a,hz,split,start,train,test:n-start,weights,means,mu,sd,baseline,lambda,observed,pred,control,shift,
      r:correlation(observed,pred),r2:baseLoss>0?1-loss/baseLoss:null,shifted:correlation(observed,control)}
  }
  // V58. Join against the local selection only. A path in a table is never opened.
  // Exact test basenames from nm000232 test_images.zip (see V58 sources). No images included.
  const testNames='aircraft_carrier_06s antelope_01b backscratcher_01b balance_beam_04s banana_09s baseball_bat_10s basil_05s basketball_05s bassoon_01b baton4_05s batter_01b beaver_04s bench_01b bike_22s birthday_cake_01b blowtorch_08s boat_01b bok_choy_03s bonnet_08s bottle_opener_13s brace_08s bread_19s breadbox_01b bug_08s buggy_07s bullet_01s bun_01b bush_07s calamari_01b candlestick_04s cart_09s cashew_01b cat_01b caterpillar_03s cd_player_02s chain_01b chaps_18s cheese_06s cheetah_05s chest2_02s chime_08s chopsticks_11s cleat_09s cleaver_07s coat_01b cobra_01b coconut_01b coffee_bean_01b coffeemaker_13s cookie_09s cordon_bleu_08s coverall_06s crab_17s creme_brulee_01b crepe_18s crib_14n croissant_06s crow_11s cruise_ship_03s crumb_12s cupcake_11s dagger_06s dalmatian_12s dessert_01b dragonfly_01b dreidel_01b drum_01b duffel_bag_03s eagle_06s eel_02s egg_12s elephant_11n espresso_01b face_mask_12s ferry_06s flamingo_05s folder_11s fork_07s freezer_04s french_horn_03s fruit_01b garlic_12n glove_11s golf_cart_06s gondola_11s goose_02s gopher_09s gorilla_18s grasshopper_06s grenade_03s hamburger_01s hammer_08s handbrake_08s headscarf_03s highchair_04s hoodie_08s hummingbird_01b ice_cube_11s ice_pack_01b jeep_05s jelly_bean_06s jukebox_01n kettle_03n kneepad_12s ladle_13s lamb_01b lampshade_05s laundry_basket_12s lettuce_05n lightning_bug_11s manatee_05s marijuana_13s meatloaf_12s metal_detector_02s minivan_17s modem_04s mosquito_02s muff_12s music_box_06s mussel_11s nightstand_05s okra_14n omelet_10s onion_10s orange_07s orchid_05s ostrich_03s pajamas_13s panther_01b paperweight_07s pear_01b pepper1_14s pheasant_20s pickax_05s pie_18s pigeon_05s piglet_02s pocket_04s pocketknife_01b popcorn_07s popsicle_04s possum_05s pretzel_01b pug_09s punch2_14s purse_06s radish_10s raspberry_10n recorder_14s rhinoceros_09s robot_02s rooster_03s rug_09s sailboat_05s sandal_03s sandpaper_08s sausage_04s scallion_04s scallop_02s scooter_07s seagull_09s seaweed_07s seed_07s skateboard_01b sled_10s sleeping_bag_01b slide_04s slingshot_07s snowshoe_04s spatula_08s spoon_04s station_wagon_04s stethoscope_11s strawberry_09n submarine_09s suit_13s t-shirt_15s table_07s taillight_08s tape_recorder_01b television_12s tiara_07s tick_06s tomato_sauce_02s tongs_12s tool_10s top_hat_13s treadmill_11s tube_top_11s turkey_01s unicycle_10s vise_11s volleyball_10s wallpaper_01b walnut_02s wheat_05n wheelchair_02s windshield_09s wine_05s wok_12s'.split(' ');
  function imagePlan(source,files,eeg){
    const {header,lines,parse}=table(source),has=k=>header.includes(k);
    const things=has('tot_img_number')&&has('category_name')&&!has('stim_file');
    if(!has('onset')||!has('duration')||(!things&&!has('stim_file'))||lines.length>5000)fail('manifest');
    if(!finite(eeg.fs)||!finite(eeg.count)||eeg.fs<1||eeg.count<1)fail('clock');
    const paths=new Map(),byName=new Map(),ids=new Map();
    function add(map,key,i){map.set(key,map.has(key)?-1:i)}
    const normalize=s=>s.normalize('NFC').replaceAll('\\','/').replace(/^\.\//,'');
    const names=files.map((f,i)=>{
      const path=normalize(f.webkitRelativePath||f.name),parts=path.split('/'),name=parts.pop();
      if(!/\.(png|jpe?g|webp)$/i.test(name))fail('manifest');
      add(byName,name,i);add(paths,path,i);
      if(parts.length>1)add(paths,[...parts.slice(1),name].join('/'),i);
      return name
    });
    const seen=new Set(),rows=[],used=new Set(),missing=new Set(),triggers=[];
    let skipped=0;
    for(const line of lines){
      const fields=parse(line),val=k=>fields[header.indexOf(k)]||'',type=val('trial_type');
      if(type==='target'||type==='rest_marker'){
        skipped++;
        if(type==='target')triggers.push({start:number(val('onset')),type});
        continue
      }
      const start=number(val('onset')),duration=number(val('duration')),sample=Math.round(start*eeg.fs);
      if(start<0||duration<=0||!finite(start+duration)||sample>=eeg.count||start+duration>eeg.count/eeg.fs+1e-8)fail('bounds');
      if(has('sample')&&val('sample')!=='n/a'&&number(val('sample'))!==sample)fail('sample');
      if(seen.has(sample))fail('duplicate');
      seen.add(sample);
      let id=normalize(val('stim_file')),i;
      if(things){
        const num=number(val('tot_img_number')),cat=val('category_name');
        if(type!=='image'||!Number.isInteger(num)||num<1||num>200||!cat.startsWith(String(num).padStart(5,'0')+'_'))fail('things');
        id=cat;
        const alias='stim-test'+String(num).padStart(3,'0')+'_image.jpg';
        const original=testNames[num-1]+'.jpg';
        if(original.slice(0,-8)!==cat.slice(6))fail('things');
        i=byName.get(original)??byName.get(alias);
        if(i>=0&&files[i].webkitRelativePath){
          const folder=normalize(files[i].webkitRelativePath).split('/').at(-2);
          if(/^\d{5}_/.test(folder)&&folder!==cat)fail('things')
        }
        if(ids.has(num)&&ids.get(num)!==cat)fail('things');
        ids.set(num,cat);triggers.push({start,type})
      }else{
        if(!/\.(?:png|jpe?g|webp)$/i.test(id)||!id||id==='n/a'||id.length>512||id.startsWith('/')||id.includes(':')||id.split('/').includes('..'))fail('manifest');
        i=paths.get(id)??byName.get(id.split('/').at(-1))
      }
      if(i===-1)fail('ambiguous');
      if(i==null){missing.add(id);continue}
      if(!things&&rows.length&&used.has(i)&&ids.get(i)!==id)fail('ambiguous');
      if(!things)ids.set(i,id);
      used.add(i);
      rows.push({start,duration,sample,id,index:i,text:things?id.slice(6):names[i],kind:'image',name:names[i]})
    }
    if(missing.size)throw Object.assign(Error('missing'),{count:missing.size,first:[...missing][0]});
    if(!rows.length)fail('manifest');
    if(things&&eeg.name&&/_task-train/i.test(eeg.name))fail('things');
    const marks=(eeg.events||[]).filter(e=>['image','target'].includes(e.label));
    if(things&&marks.length&&(marks.length!==triggers.length||marks.some((e,j)=>
      e.label!==triggers[j].type||Math.round(e.time*eeg.fs)!==Math.round(triggers[j].start*eeg.fs))))fail('triggers');
    rows.sort((a,b)=>a.start-b.start);
    return {rows,used:[...used],skipped,unused:files.length-used.size,checked:things?marks.length:0,things}
  }
  // Short event-locked waveform on the selected channel, in original sample units.
  function imageERP(e,rows){
    const pre=Math.round(.1*e.fs),post=Math.round(.4*e.fs);
    if(pre<2||post<4||e.fs>16384||!rows.length||rows.length>5000)fail('rate');
    const mean=new Float64Array(pre+post);
    let n=0,overlap=0;
    for(let i=0;i<rows.length;i++){
      const s=rows[i].sample;
      if(s<pre||s+post>e.count)continue;
      const x=e.slice(s-pre,s+post);
      if(x.length!==mean.length||!x.every(finite))continue;
      let baseline=0;
      for(let j=0;j<pre;j++)baseline+=x[j]/pre;
      for(let j=0;j<x.length;j++)mean[j]+=x[j]-baseline;
      if(rows[i+1]?.sample<s+post)overlap++;
      n++
    }
    if(!n)fail('bounds');
    for(let j=0;j<mean.length;j++)mean[j]/=n;
    return {n,pre,mean,overlap}
  }
  // Compute the periodic FIR response once, then index it for each holdout-only shift.
  function shifts({stim,hz},fit){
    const {weights:w,means,baseline,split,observed,mu,sd}=fit;
    const len=stim.length-split,lag=w.length-1,gap=Math.max(hz,lag+1);
    if(len<2*gap+18||observed.length!==len-lag)fail('length');
    const loop=new Float64Array(len);
    for(let i=0;i<len;i++){
      let v=baseline;
      for(let j=0;j<w.length;j++)v+=w[j]*((stim[split+(i-j+len)%len]-mu)/sd-means[j]);
      loop[i]=v
    }
    const rows=Array.from({length:19},(_,k)=>{
      const shift=gap+Math.floor(k*(len-2*gap)/18);
      const pred=Float64Array.from(observed,(_,i)=>loop[(i+lag+shift)%len]);
      return {shift,r:correlation(observed,pred)}
    });
    const valid=rows.map(x=>x.r).filter(finite);
    return {rows,n:valid.length,median:valid.length?median(valid):null,
      wins:finite(fit.r)?valid.filter(r=>r<fit.r).length:null}
  }
  return {testNames,imagePlan,imageERP,shifts,pairs,matching,edges,edgePairs,fitClock,feature,bids,videoState,series,encode}
}
if(typeof module!=='undefined')module.exports=createEncoding;

