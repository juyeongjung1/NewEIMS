// 共通解答の実行用JARを、講師用テストの一時MySQLにつないで画面を出力する。
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const output = resolve('views.json');
const project = resolve('../EIMS_SpringBoot_Basic');
const logs = resolve(project, 'target/sites-export');
mkdirSync(logs, { recursive: true });
process.chdir('../261216　最新/講師用/04_自動テスト');
const { exercise } = await import('../261216　最新/講師用/04_自動テスト/environment.mjs');

await exercise(logs, async ({ serve, query }) => {
  const base = await serve(project, 'basic');
  async function page(path, form) {
    const response = await fetch(base + path, form && { method: 'POST', body: new URLSearchParams(form) });
    assert.equal(response.status, 200, path);
    return (await response.text()).replace('<html>', '<html lang="ja">')
      .replace('<head>', '<head>\n    <meta name="viewport" content="width=device-width, initial-scale=1">')
      .replace(/https:\/\/cdn\.jsdelivr\.net\/[^"]+\.css/, '/css/bootstrap.min.css')
      .replace(/\s*<!--.*?-->/g, '');
  }

  // 抽出する列を限定し、配布SQLのパスワードや本体の接続設定は持ち出さない。
  const employees = await query('SELECT emp_no empNo, last_name lastName, first_name firstName, last_kana lastKana, first_kana firstKana, gender, dept_no deptNo FROM employee ORDER BY emp_no');
  const departments = Object.fromEntries((await query('SELECT * FROM department')).map(d => [d.dept_no, d.dept_name]));
  assert.equal(employees.length, 20);
  assert.equal(Object.keys(departments).length, 6);
  const views = { index: await page('/'), search: await page('/search') };
  views.searchError = (await page('/selectByEmpNo')).replace('社員番号を入力してください。', '{{message}}');
  views.empty = (await page('/selectByEmpNo?empNo=0')).replace('検索条件に一致する社員は見つかりませんでした。', '{{message}}');

  // 一時DBだけに識別用の社員を登録し、Thymeleafが展開した値を置換する。
  const names = { lastName: 'X_LAST_X', firstName: 'X_FIRST_X', lastKana: 'X_SEI_X', firstKana: 'X_MEI_X' };
  const sample = { ...names, password: 'X_DEMO_X', gender: 1, deptNo: 100 };
  views.saved = await page('/saveEmployee', sample);
  const [{ empNo }] = await query('SELECT emp_no empNo FROM employee WHERE last_name=?', [names.lastName]);
  const change = { ...sample, empNo };
  function record(html) {
    for (const [key, value] of Object.entries({ ...names, empNo, genderName: '男性', deptName: departments[100] })) {
      html = html.replaceAll(String(value), '{{' + key + '}}');
    }
    return html.replace(/<input type="hidden" id="password"[^>]*>/g, '')
      .replaceAll('name="deptNo" value="100"', 'name="deptNo" value="{{deptNo}}"')
      .replaceAll('name="gender" value="1"', 'name="gender" value="{{gender}}"');
  }
  views.detail = record(await page('/detail/' + empNo));
  views.remove = record(await page('/deleteConfirm/' + empNo));
  views.inputConfirm = record(await page('/inputConfirm', sample));
  views.changeConfirm = record(await page('/changeConfirm', change));
  const result = await page('/selectByEmpName?keyword=' + names.lastName);
  views.row = record(result.match(/<tbody>\s*(<tr>[\s\S]*?<\/tr>)\s*<\/tbody>/)[1])
    .replace('({{lastKana}} {{firstKana}})', '<span>({{lastKana}} {{firstKana}})</span>');
  const table = html => html.replace(/<tbody>[\s\S]*?<\/tbody>/, '<tbody>{{rows}}</tbody>');
  views.list = table(await page('/employeeList'));
  views.result = table(result);

  const fields = [...Object.keys(names), 'password', 'gender', 'deptNo'];
  const required = {};
  for (const kind of ['input', 'change']) {
    const blank = await page('/' + kind + 'Confirm', kind === 'change' ? { empNo } : {});
    let index = 0;
    views[kind] = blank.replaceAll(String(empNo), '{{empNo}}')
      .replace(/<div class="text-danger mt-1">([^<]+)<\/div>/g, (_, text) => {
        const key = fields[index++];
        required[key] = text;
        return '<div class="text-danger mt-1" role="alert">{{' + key + 'Error}}</div>';
      })
      .replace(/name="(lastName|firstName|lastKana|firstKana)" value=""/g, 'name="$1" value="{{$1}}"')
      .replace(/(<label class="form-label fw-bold")>([^<]+)<\/label>(\s*<(?:input|select) [^>]*id="(\w+)")/g, '$1 for="$4">$2</label>$3')
      .replace('type="password"', 'type="password" autocomplete="new-password" placeholder="仮のパスワード（4〜16文字）"');
    assert.equal(index, fields.length);
  }
  views.changed = await page('/changeEmployee', change);
  views.deleted = await page('/deleteEmployee', { empNo });
  const css = await page('/css/bootstrap.min.css');
  const json = JSON.stringify({ views, employees, departments, required, css });
  assert.doesNotMatch(json, /X_(?:LAST|FIRST|SEI|MEI|DEMO)_X|cdn\.jsdelivr\.net/);
  writeFileSync(output, json);
  console.log('共通解答の画面と初期データを出力しました。');
});
