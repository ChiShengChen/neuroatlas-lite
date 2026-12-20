/* Read-only trigger-aligned input. 100 Hz, sample,trigger,17 posterior µV values.
   Only zero/one onset pulses are accepted, never a target image label. */
'use strict';
const VisionStream=(()=>{
  function parser(onEpoch,observe=()=>{}){
    let previous=null,chunk='',seen=0,skipped=0,emitted=0,last=-Infinity;
    const ring=[];
    function reset(){ring.length=0;previous=null;last=-Infinity}
    function reject(){reset();skipped++;observe(null)}
    function line(s){
      if(!s.trim())return;
      const fields=s.trim().split(','),row=fields.map(Number);
      if(fields.length!==19||!fields.every(v=>/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(v.trim()))||
        !row.every(Number.isFinite)||!Number.isSafeInteger(row[0])||row[0]<0||![0,1].includes(row[1])||
        row.slice(2).some(v=>Math.abs(v)>1e6)){reject();return}
      if(previous!==null&&row[0]!==previous+1)reject();
      previous=row[0];seen++;observe(row);
      if(row[1]&&row[0]-last<18){reject();return}
      if(row[1]){last=row[0];if(ring.length<8)skipped++}
      ring.push(row);if(ring.length>26)ring.shift();
      if(ring.length!==26||!ring[8][1])return;
      const x=new Float64Array(204);
      for(let k=0;k<17;k++){
        let b=0;
        for(let j=0;j<8;j++)b+=ring[j][k+2]/8;
        for(let t=0;t<12;t++)x[17*t+k]=ring[14+t][k+2]-b
      }
      let energy=0;
      for(let t=0;t<12;t++){
        let m=0;for(let k=0;k<17;k++)m+=x[t*17+k]/17;
        for(let k=0;k<17;k++){x[t*17+k]-=m;energy+=x[t*17+k]**2}
      }
      if(energy<1e-12){skipped++;return}
      onEpoch(x,ring[8][0]);emitted++
    }
    let overflow=false;
    function feed(text){
      for(const c of text){
        if(c==='\n'){
          if(!overflow)line(chunk);
          chunk='';overflow=false
        }else if(!overflow){
          chunk+=c;
          if(chunk.length>1024){overflow=true;chunk='';reject()}
        }
      }
      return {seen,skipped,emitted}
    }
    return {feed}
  }
  // The caller must explicitly request a port. No writer is ever acquired.
  function session(port,feed){
    let stopped=false,reader;
    async function run(){
      let opened=false;
      try{
        await port.open({baudRate:230400});opened=true;
        if(stopped)return;
        reader=port.readable.getReader();
        const decoder=new TextDecoder();
        while(!stopped){
          const {value,done}=await reader.read();
          if(done||stopped)break;
          feed(decoder.decode(value,{stream:true}))
        }
      }finally{
        try{reader?.releaseLock()}finally{if(opened)await port.close()}
      }
    }
    function stop(){stopped=true;if(reader)reader.cancel().catch(()=>{})}
    return {run,stop}
  }
  return {parser,session}
})();
if(typeof module!=='undefined')module.exports=VisionStream;
