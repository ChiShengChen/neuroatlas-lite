const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const R=require('../docs/reader.js'),S=require('../docs/signal.js');
const directory=path.join(__dirname,'../docs/');
const read=name=>fs.readFileSync(path.join(directory,name),'utf8');
const scripts=['i18n.js','reader.js','signal.js','charts.js','desk.js','decks.js','roll.js','scopes.js','dj-model.js','dj.js','cohort.js','budget.js','benchmark.js','encoding.js','vision-reference.js','vision.js','vision-net.js','vision-decode.js','vision-study.js','vision-stream.js','vision-lab.js','vision-ui.js','multimodal.js','sessions.js','tracks.js','tracks-ui.js','cebra.js','trial.js','cebra-ui.js','compare-umap.js','compare.js','compare-ui.js','align.js','align-ui.js','app.js','bci-core.js','bci-study.js','bci-ui.js'];
const bundle='NeuroAtlas-Lite.html';

test('release contains only public viewer files and the offline copy',()=>{
  const expected=[...scripts,'index.html','style.css',bundle];
  assert.deepEqual(fs.readdirSync(directory).sort(),expected.sort());
  let bytes=0;
  for(const name of expected){
    const file=fs.lstatSync(path.join(directory,name));
    assert.ok(file.isFile());
    bytes+=file.size;
    const text=read(name);
    assert.doesNotMatch(text,/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|indexedDB|localStorage|sessionStorage|serviceWorker|postMessage|RTCPeerConnection)\b/);
    assert.doesNotMatch(text,/(?:https?:\/\/(?!www\.w3\.org\/)|(?:src|href)\s*=\s*["']\/\/|\.onnx\b|\.wasm\b|\.safetensors\b|\.weights\b|sourceMappingURL=|-----BEGIN .*PRIVATE KEY|github_pat_|gh[pors]_|appgprj_)/i);
    if(name.endsWith('.html')){
      for(const rule of ["default-src 'none'","connect-src 'none'","media-src blob:","base-uri 'none'","form-action 'none'","object-src 'none'"])
        assert.ok(text.includes(rule),rule);
    }
  }
  const vision=scripts.filter(n=>n.startsWith('vision')).reduce((n,file)=>n+Buffer.byteLength(read(file)),0);
  assert.ok(vision<180000);
  const bci=scripts.filter(n=>n.startsWith('bci-')).reduce((n,file)=>n+Buffer.byteLength(read(file)),0);
  assert.ok(bci<70000);
  const tracks=scripts.filter(n=>n.startsWith('tracks')).reduce((n,file)=>n+Buffer.byteLength(read(file)),0);
  assert.ok(tracks<57000);
  const cebra=scripts.filter(n=>n.startsWith('cebra')||n==='trial.js').reduce((n,file)=>n+Buffer.byteLength(read(file)),0);
  assert.ok(cebra<48000);
  const compare=scripts.filter(n=>n.startsWith('compare')).reduce((n,file)=>n+Buffer.byteLength(read(file)),0);
  assert.ok(compare<50000);
  const align=scripts.filter(n=>n.startsWith('align')).reduce((n,file)=>n+Buffer.byteLength(read(file)),0);
  assert.ok(align<33000);
  assert.ok(bytes-2*vision-2*bci-2*tracks-2*cebra-2*compare-2*align<850000);
  assert.ok(bytes<1703936);
});

test('offline viewer matches the sources, with all scripts pinned and no sidecar dependencies',async()=>{
  const html=read(bundle),{assemble}=await import('../tools/offline.mjs');
  assert.ok(html===assemble(),'Regenerate the offline file with node tools/offline.mjs');
  assert.doesNotMatch(html,/<script[^>]+src=|<link rel="stylesheet"|script-src 'self'/i);
  const inline=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(inline.length,scripts.length);
  const hashes=inline.map(([,js],i)=>{
    assert.ok(js===read(scripts[i]));
    return "'sha256-"+createHash('sha256').update(js).digest('base64')+"'";
  });
  assert.ok(html.includes('script-src '+hashes.join(' ')+';'));
  assert.ok(read('index.html').includes('href="'+bundle+'" download='));
});

test('guided examples show the advertised peaks in each five-second segment',()=>{
  const r=R.demo();
  assert.deepEqual([r.names.length,r.fs,r.duration],[19,256,120]);
  for(const [ch,start,k,peak] of [['O1',20,2,10],['Fz',7,1,6],['Fz',15,0,1.5]]){
    const row=r.slice(start*r.fs,(start+5)*r.fs)[r.names.indexOf(ch)];
    const out=S.spectrum(row,r.fs);
    assert.equal(out.peak,peak);
    assert.equal(out.rel.indexOf(Math.max(...out.rel)),k);
  }
});
