const {test,afterEach}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const lang=require('../docs/i18n.js');
const reader=require('../docs/reader.js');
const signal=require('../docs/signal.js');
const read=name=>fs.readFileSync(path.join(__dirname,'../docs/',name),'utf8');
afterEach(()=>lang.setLanguage('zh-Hant'));

test('explicit language overrides the browser and unsupported values fall back',()=>{
  assert.equal(lang.resolve('en','zh-TW'),'en');
  assert.equal(lang.resolve('zh-Hant','en-US'),'zh-Hant');
  assert.equal(lang.resolve('zh','de-DE'),'zh-Hant');
  assert.equal(lang.resolve(null,'zh-HK'),'zh-Hant');
  assert.equal(lang.resolve('unsupported','en-GB'),'en');
  assert.equal(lang.resolve(null,'fr-CA'),'en');
});

test('the online and offline interface keys exist in both languages',()=>{
  const codes=new Set();
  for(const file of ['index.html','NeuroAtlas-Lite.html']){
    const html=read(file);
    for(const [,key] of html.matchAll(/data-(?:msg|hint|description|label)="(\w+)"/g))codes.add(key);
    assert.equal((html.match(/class="language"/g)||[]).length,2);
  }
  for(const name of ['app.js','charts.js','signal.js','reader.js']){
    for(const [,key] of read(name).matchAll(/(?:\btx|\.t|\.problem)\('(\w+)'/g))codes.add(key);
  }
  assert.ok(codes.size>165);
  for(const code of codes){
    for(const locale of ['en','zh-Hant']){
      lang.setLanguage(locale);
      const result=lang.t(code,1,2,3);
      assert.ok(result.trim().length>0,code);
      assert.doesNotMatch(result,/undefined|\{\d+\}/,code);
      if(locale==='en')assert.doesNotMatch(result,/\p{Script=Han}/u,code);
    }
  }
  assert.throws(()=>lang.t('missingKey'));
});

test('file errors and names stay correct when the language changes',()=>{
  lang.setLanguage('en');
  assert.throws(()=>reader.edf(new ArrayBuffer(8)),/Incomplete EDF header/);
  const label='通道 {0} $&';
  const rows=reader.rows('time,'+label+'\n'+Array.from({length:64},(_,i)=>(i/32)+','+(i===16?'':i)).join('\n'));
  assert.throws(()=>reader.csv(rows),e=>{
    assert.equal(e.message,'Row 18 has a missing or invalid value in '+label+'.');
    lang.setLanguage('zh-Hant');
    assert.equal(e.explain(),'第 18 列的 '+label+' 缺值或非有效數字。');
    return true;
  });
});

test('the active recording and measured spectrum are language independent',()=>{
  const record=reader.demo();
  const samples=record.slice(7*record.fs,12*record.fs)[record.names.indexOf('Fz')];
  const peak=signal.spectrum(samples,record.fs).peak;
  assert.equal(peak,6);
  const originalName=record.name;
  lang.setLanguage('en');
  assert.equal(record.name,'Resting EEG');
  assert.equal(signal.spectrum(samples,record.fs).peak,peak);
  lang.setLanguage('zh-Hant');
  assert.equal(record.name,originalName);
});
