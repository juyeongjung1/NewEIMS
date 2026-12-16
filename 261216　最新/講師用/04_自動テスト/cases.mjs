import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { XMLParser } from 'fast-xml-parser';
import { files } from './environment.mjs';

const xml = new XMLParser({ removeNSPrefix:true, ignoreAttributes:false, attributeNamePrefix:'@',
  parseTagValue:false, trimValues:false });
const array = x => x == null ? [] : Array.isArray(x) ? x : [x];
const text = x => typeof x === 'object' ? x?.['#text'] : x;

// 仕様書の表を読み取り専用で取得。入力済みの実施記録は判定に利用しない。
function workbook(file) {
  const data = unzipSync(fs.readFileSync(file));
  const part = key => xml.parse(strFromU8(data[key]));
  const shared = data['xl/sharedStrings.xml'] ? array(part('xl/sharedStrings.xml').sst.si).map(v=>text(v.t)) : [];
  const sheets = part('xl/workbook.xml').workbook.sheets.sheet;
  const rel = array(part('xl/_rels/workbook.xml.rels').Relationships.Relationship);
  return sheets.map((sheet,i) => {
    const title = sheet['@name'];
    assert(title.startsWith('T'+String(i+1).padStart(4,'0')),title);
    const location = rel.find(r=>r['@Id']===sheet['@id'])['@Target'];
    const page = part(path.posix.resolve('/xl',location).slice(1)).worksheet;
    const rows = [];
    for(const row of page.sheetData.row) {
      const index = Number(row['@r']);
      if(index < 6) continue;
      const values = {};
      for (const c of array(row.c)) {
        const col = c['@r'].replace(/\d+$/,'');
        values[col] = c['@t']==='s' ? shared[Number(c.v)] : text(c.v ?? c.is?.t);
      }
      if(!values.B) continue;
      const id=values.B;
      assert.match(id,i<6 ? /^TC\d{3}$/ : /^AT\d{3}$/);
      rows.push({sheet:i+1,title,index,id,key:title.slice(0,5)+'-'+id,name:values.C,
        pre:values.D,steps:values.E,expected:values.F,ref:values.G});
    }
    return rows;
  });
}
export function loadCases() {
  const first = workbook(files.commonBook);
  const all = workbook(files.fullBook);
  assert.deepEqual(first, all.slice(0,6),'共通6シートが2冊で異なります');
  assert.deepEqual(all.map(s=>s.length),[17,31,37,35,10,45,16,15,21,24],'仕様書の件数が変わりました');
  const rows = all.flat();
  assert.equal(new Set(rows.map(r=>r.key)).size,251,'ID重複');
  for(const r of rows) assert(r.name && r.steps && r.expected,r.key);
  return rows;
}

export function junit(cwd,kind,record) {
  const dir = path.join(cwd,'target','surefire-reports');
  const extra = [];
  for(const name of fs.readdirSync(dir).filter(n=>n.startsWith('TEST-') && n.endsWith('.xml'))) {
    const suite = xml.parse(fs.readFileSync(path.join(dir,name),'utf8')).testsuite;
    for(const t of array(suite.testcase)) {
      const group = t['@classname'].split('.').at(-1);
      const method = t['@name'];
      const failed = t.failure ?? t.error;
      const status = t.skipped !== undefined ? '未実施' : failed !== undefined ? 'NG' : 'OK';
      const note = group+'.'+method + (status==='NG' ? '  '+(failed?.['@message'] || text(failed) || '失敗') : '');
      const item = {status, note:note.slice(0,800), ms:Math.round(Number(t['@time'])*1000)};
      if(kind==='basic' && ['CaseRepositoryTest','CaseControllerTest'].includes(group)) {
        assert.match(method,/^tc\d{3}$/);
        record(6,Number(method.slice(2)),item);
      } else extra.push({...item,group,kind});
    }
  }
  assert(extra.length,'既存JUnitの結果がありません');
  console.log(kind+' の既存JUnit '+extra.filter(r=>r.status==='OK').length+'/'+extra.length);
  return extra;
}
