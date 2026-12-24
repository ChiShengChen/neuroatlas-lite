/** Create a portable viewer with a hash-pinned policy for each inline script. */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const dist=fileURLToPath(new URL('../docs/',import.meta.url));
const read=name=>readFileSync(resolve(dist,name),'utf8').replace(/\r\n/g,'\n');
export function assemble(){
  const hashes=[];
  let html=read('index.html')
    .replace(/<a id="offline"[^>]*>[\s\S]*?<\/a>/,'<span class="offlineInfo" data-msg="offlineInfo">本機離線版</span>')
    .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>');
  for(const name of ['i18n.js','reader.js','signal.js','charts.js','desk.js','decks.js','roll.js','scopes.js','dj-model.js','dj.js','cohort.js','budget.js','benchmark.js','encoding.js','vision-reference.js','vision.js','vision-net.js','vision-decode.js','vision-study.js','vision-stream.js','vision-lab.js','vision-ui.js','multimodal.js','sessions.js','tracks.js','tracks-ui.js','cebra.js','trial.js','cebra-ui.js','compare-umap.js','compare.js','compare-ui.js','align.js','align-ui.js','app.js','bci-core.js','bci-study.js','bci-ui.js']){
    const script=read(name);
    if(/<\/script/i.test(script))throw Error('Unexpected HTML in '+name);
    hashes.push("'sha256-"+createHash('sha256').update(script).digest('base64')+"'");
    const tag='<script src="'+name+'"></script>';
    if(!html.includes(tag))throw Error('Missing '+tag);
    html=html.replace(tag,()=>'<script>'+script+'</script>');
  }
  html=html.replace("script-src 'self';",'script-src '+hashes.join(' ')+';');
  if(/<script src=|<link rel="stylesheet"|script-src 'self'|<a id="offline"/.test(html))throw Error('Incomplete inlining');
  return html;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const out=resolve(dist,'NeuroAtlas-Lite.html');
  writeFileSync(out,assemble());
  console.log('Built '+out);
}
