import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { exercise, hashes } from './environment.mjs';
import { loadCases, junit } from './cases.mjs';
import { startBrowser } from './browser.mjs';
import { basic } from './basic.mjs';
import { additional } from './additional.mjs';

process.chdir(path.dirname(fileURLToPath(import.meta.url)));
const started=new Date();
const dir=path.resolve('results',started.toISOString().replace(/[:.]/g,'-'));
fs.mkdirSync(dir,{recursive:true});
const rows=loadCases();
const existing=[];
const errors=[];
const versions={};
const code=(sheet,no)=>'T'+String(sheet).padStart(4,'0')+'-'+(sheet<7?'TC':'AT')+String(no).padStart(3,'0');
function record(sheet,id,item) {
  const key=code(sheet,id);
  const r=rows.find(x=>x.key===key);
  assert(r && !r.status,'未定義または重複したテストID '+key);
  Object.assign(r,item);
  const {image,...data}=r;
  fs.appendFileSync(path.join(dir,'cases.jsonl'),JSON.stringify(data)+'\n');
  if(rows.filter(x=>x.sheet===sheet).every(x=>x.status)) {
    const part=rows.filter(x=>x.sheet===sheet);
    console.log(r.title+'　OK '+part.filter(x=>x.status==='OK').length+' / '+part.length);
  }
}
console.log('テスト開始　'+started.toLocaleString('ja-JP')+'　全'+rows.length+'件');
for(const [kind,suite] of [['basic',basic],['additional',additional]]) {
  const logs=path.join(dir,kind);
  fs.mkdirSync(logs);
  try {
    await exercise(logs,async({build,serve,query,runtime})=>{
      Object.assign(versions,runtime);
      const project=await build(kind);
      existing.push(...junit(project,kind,record));
      const base=await serve(project,kind);
      const browser=await startBrowser();
      try {
        versions.browser=browser.version();
        await suite(browser,base,query,record,dir,project);
      } finally { await browser.close(); }
    });
  } catch(e) {
    const message=kind+'　'+e.message;
    console.error(message);errors.push(message);
  }
}
for(const row of rows) if(!row.status) Object.assign(row,{status:'未実施',note:'実行記録なし。環境とログを確認してください。'});
const failed=errors.length || rows.some(r=>r.status!=='OK') || existing.some(r=>r.status!=='OK');
const data={started:started.toISOString(),finished:new Date().toISOString(),versions,hashes,rows,existing,errors};
fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify(data,null,2));
const {report}=await import('./report.mjs');
const html=report(data);
fs.writeFileSync(path.join(dir,'index.html'),html);
fs.writeFileSync('results/index.html',html);
console.log('仕様書 '+rows.filter(r=>r.status==='OK').length+'/'+rows.length+
  ' 件 OK　うち要確認 '+rows.filter(r=>r.review).length+'件');
console.log('実施結果　'+path.resolve('results/index.html'));
process.exitCode=failed?1:0;
