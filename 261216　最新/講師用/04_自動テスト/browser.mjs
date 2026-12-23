import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

export const startBrowser = async () => {
  if (fs.existsSync(chromium.executablePath())) return chromium.launch();
  for(const channel of ['msedge','chrome']) {
    try { return await chromium.launch({channel}); } catch {}
  }
  return chromium.launch();
};

export async function context(browser, baseURL) {
  const ctx = await browser.newContext({baseURL,locale:'ja-JP',viewport:{width:1400,height:900}});
  ctx.setDefaultTimeout(12000);
  ctx.setDefaultNavigationTimeout(25000);
  // 教材が指定するCDNと同版の静的ファイルを利用する。アプリやAPIの応答は置き換えない。
  const assets = {
    'bootstrap@5.3.0/dist/css/bootstrap.min.css':'bootstrap/dist/css/bootstrap.min.css',
    'bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js':'bootstrap/dist/js/bootstrap.bundle.min.js',
    'bootstrap-icons@1.10.5/font/bootstrap-icons.css':'bootstrap-icons/font/bootstrap-icons.css',
    'bootstrap-icons@1.10.5/font/fonts/bootstrap-icons.woff2':'bootstrap-icons/font/fonts/bootstrap-icons.woff2',
    'bootstrap-icons@1.10.5/font/fonts/bootstrap-icons.woff':'bootstrap-icons/font/fonts/bootstrap-icons.woff'
  };
  const resources = new Map();
  for (const [url,file] of Object.entries(assets)) {
    const type={'.woff':'font/woff','.woff2':'font/woff2','.css':'text/css','.js':'application/javascript'};
    resources.set(url,{body:fs.readFileSync('node_modules/'+file),contentType:type[path.extname(file)]});
  }
  await ctx.route('https://cdn.jsdelivr.net/npm/**', route => {
    const name = new URL(route.request().url()).pathname.slice(5);
    return resources.has(name) ? route.fulfill({...resources.get(name),headers:{'access-control-allow-origin':'*'}}) : route.abort();
  });
  return ctx;
}
export const clean = text => text.replace(/\s+/g,' ').trim();
export const body = async p => clean(await p.locator('body').innerText());
// 初回ログイン後などにサーブレットが付加するセッションIDはURL照合と記録から除く。
const currentPath = p => new URL(p.url()).pathname.replace(/;jsessionid=[^/;]+/ig,'');
export function at(p, expected) {
  assert.equal(currentPath(p),expected);
}
export async function visit(p, url) {
  const response = await p.goto(url);
  assert.equal(response.status(),200,'GET '+url+' → '+response.status());
  at(p,url);
}
export async function click(p, target) {
  const link = typeof target==='string' ? p.locator('a,button').and(p.getByText(target,{exact:true})) : target;
  const [response] = await Promise.all([p.waitForNavigation(),link.click()]);
  assert.equal(response?.status(),200, '遷移先 '+p.url()+' HTTP '+response?.status());
  if(target==='修正する') {
    assert.equal(response.request().method(),'GET');
    const {pathname,searchParams:query}=new URL(p.url());
    assert.match(pathname,/^\/(input|changeInput\/\d+)$/);
    assert.deepEqual([...query.keys()],['draftId']);
    assert(query.get('draftId'));
    const url=p.url();
    const reload=await p.reload();
    assert.equal(reload.status(),200);
    assert.equal(p.url(),url);
    assert.equal(await p.locator('input[name="draftId"]').inputValue(),query.get('draftId'));
  }
}
export async function has(p,...values) {
  const text=await body(p);
  for (const value of values) assert(text.includes(value),'表示なし「'+value+'」 実際の表示「'+text.slice(0,230)+'」');
}
export async function lacks(p,...values) {
  const text=await body(p);
  for(const value of values) assert(!text.includes(value),'余分な表示「'+value+'」');
}
export async function labels(p, selector) {
  return (await p.locator(selector).allInnerTexts()).map(clean);
}
export const field = (p,name) => p.locator('[name="'+name+'"]:visible');
export const cells = p => labels(p,'table td');
export const colheads = p => labels(p,'table thead th');
export const entry = (p,no) => p.locator('tbody tr').filter({has:p.getByText(String(no),{exact:true})});
export const initial = Array.from({length:20}, (_,i)=>10001+i);
export async function numbers(p,expected) {
  const ids=await p.locator('tbody tr').evaluateAll(rows=>rows.map(row=>{
    const cell=[...row.cells].find(td=>/^\d+$/.test(td.innerText.trim()));
    return Number(cell?.innerText);
  }));
  assert.deepEqual(ids.sort((x,y)=>x-y),[...expected].sort((x,y)=>x-y));
  return ids;
}
export async function deptOptions(p) {
  const options=await field(p,'deptNo').locator('option').evaluateAll(items=>items.map(o=>[o.value,o.text.trim()]));
  assert.deepEqual(options[0],['','部署を選択してください']);
  assert.deepEqual(options.slice(1).sort(),[['100','人事部'],['200','経理部'],
    ['300','営業部'],['400','総務部'],['500','開発部'],['600','企画部']].sort());
}
export const blankPasswords=['',' ','　'.repeat(4)];
export const lengthError='パスワードは4文字以上16文字以内で入力してください';
export async function passwordError(p,password,required='パスワードは必須項目です') {
  const text=await body(p);
  const expected=password.trim()?lengthError:required;
  const unwanted=password.trim()?required:lengthError;
  assert.equal(text.split(expected).length-1,1,'1件だけ表示するメッセージ「'+expected+'」');
  assert(!text.includes(unwanted),'余分な表示「'+unwanted+'」');
}
export async function searchForms(p) {
  const forms=await p.locator('form[action*="/selectBy"]').evaluateAll(items=>
    items.map(f=>[f.method,new URL(f.action).pathname]));
  assert.deepEqual(forms,[['get','/selectByEmpNo'],['get','/selectByEmpName'],['get','/selectByDeptNo']]);
}
export async function search(p,key,value,fresh=true) {
  if(fresh) await visit(p,'/search');
  const input=field(p,key);
  if(key==='deptNo') {
    if(value) await input.selectOption(value);
  } else await input.fill(String(value));
  const endpoint={empNo:'/selectByEmpNo',keyword:'/selectByEmpName',deptNo:'/selectByDeptNo'}[key];
  await click(p,p.locator('form[action="'+endpoint+'"] button'));
  at(p,endpoint);
  if(value) assert.equal(new URL(p.url()).searchParams.get(key),String(value));
}
export async function warning(p,key) {
  const msg={empNo:'社員番号を入力してください。',keyword:'社員名を入力してください。',deptNo:'部署を選択してください。'}[key];
  await has(p,'社員検索',msg);
  assert.equal(await p.locator('.alert:visible').count(),1);
  assert.equal(clean(await p.locator('.alert').innerText()),msg);
  assert.equal(await p.locator('form[action^="/selectBy"]').count(),3);
  await deptOptions(p);
}
export async function emptyResult(p,additional=false) {
  await has(p,'検索結果一覧',additional?'該当する在籍社員は存在しませんでした。':'検索条件に一致する社員は見つかりませんでした。');
  assert.equal(await p.locator('table:visible').count(),0);
  await lacks(p,'検索件数');
}
export const registered = {lastName:'星野',firstName:'初音',lastKana:'ホシノ',firstKana:'ハツネ',password:'test1234',gender:'2',deptNo:'600'};
export const edited = {lastName:'青木',firstName:'直人',lastKana:'アオキ',firstKana:'ナオト',password:'edit5678',gender:'1',deptNo:'500'};
export const retired = {lastName:'検証',firstName:'花音',lastKana:'ケンショウ',firstKana:'カノン',password:'trial456',gender:'2',deptNo:'600'};
export async function fill(p,values) {
  for (const [name,value] of Object.entries(values)) {
    if(name==='deptNo') await field(p,name).selectOption(value);
    else if(name==='gender') {
      if(value) await p.locator('input[name=gender][value="'+value+'"]').check();
      else assert.equal(await p.locator('input[name=gender]:checked').count(),0);
    } else await field(p,name).fill(value);
  }
}
export async function retained(p,expected) {
  for(const [k,v] of Object.entries({...expected,password:''})) {
    if(k==='gender') assert.equal(await p.locator('input[name=gender]:checked').getAttribute('value'),v);
    else assert.equal(await field(p,k).inputValue(),v,k+' の再表示が不一致');
  }
  await deptOptions(p);
}
export async function masked(p,...secrets) {
  const value=clean(await p.locator('tr').filter({hasText:'パスワード'}).locator('td').innerText());
  assert.match(value,/^[*＊●•]+(?:（非表示）)?$/);
  await lacks(p,...secrets);
  return value;
}
export async function countDB(query) {
  return (await query('SELECT COUNT(*) n FROM employee'))[0].n;
}
export async function rowDB(query,id) {
  const rows=await query('SELECT * FROM employee WHERE emp_no=?',[id]);
  assert.equal(rows.length,1);
  return rows[0];
}
export async function checkDB(query,id,values) {
  const row=await rowDB(query,id);
  const cols={lastName:'last_name',firstName:'first_name',lastKana:'last_kana',firstKana:'first_kana',
    password:'password',gender:'gender',deptNo:'dept_no'};
  for(const [k,v] of Object.entries(values)) assert(String(row[cols[k]])===v,'DBの'+cols[k]+'が不一致');
  return row;
}

export function group(sheet,page,record,dir) {
  return async function test(id, action) {
    const started=Date.now();
    let result;
    try {
      await page.bringToFront();
      const notes=new Set();
      const note=await action(message=>notes.add(message));
      const observed=await page.locator('h1,h2,.alert,.text-danger:not(button):not(a),.mb-3.text-muted').allInnerTexts();
      const title=clean(observed.filter(Boolean).join(' / ')).slice(0,170);
      result={status:'OK', note:typeof note==='string' ? note : title, url:currentPath(page)};
      if (notes.size) {
        result.review=[...notes].join(' ');
        const png=sheet===8 && id===19 ? fs.readFileSync(path.join(dir,'search-390.png'))
          : await page.screenshot({fullPage:true,timeout:5000}).catch(()=>null);
        result.image=png?.toString('base64');
      }
    } catch(e) {
      const file='T'+String(sheet).padStart(4,'0')+'-'+(sheet<7?'TC':'AT')+String(id).padStart(3,'0')+'.png';
      console.error('NG',file,e.stack?.replace(/;jsessionid=[\w.-]+/ig,'').slice(0,530));
      const png=await page.screenshot({path:path.join(dir,file),fullPage:true,timeout:5000}).catch(()=>null);
      result={status:'NG',note:e.message.replace(/;jsessionid=[\w.-]+/ig,'').replace(/\x1b\[[0-9;]*m/g,'').slice(0,750),url:currentPath(page),image:png?.toString('base64')};
    }
    record(sheet,id,{...result,ms:Date.now()-started});
  };
}
