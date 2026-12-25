// build.mjs が共通解答から抽出した site をこのファイルの前に配置する。
const { views, departments, required } = site;
const limits = { lastName: 10, firstName: 10, lastKana: 20, firstKana: 20 };
const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

function render(template, data = {}, rows = []) {
  const values = { ...data, genderName: Number(data.gender) === 1 ? '男性' : '女性', deptName: departments[data.deptNo] };
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) =>
    key === 'rows' ? rows.map(row => render(views.row, row)).join('') : escape(values[key]));
}

function form(kind, values = {}, errors = {}) {
  const html = views[kind]
    .replace(/(<option value="(\d+)")>/g, (_, tag, n) => tag + (n === String(values.deptNo) ? ' selected>' : '>'))
    .replace(/(type="radio" value="([12])")/g, (_, tag, n) => tag + (n === String(values.gender) ? ' checked' : ''));
  return render(html, { ...values, ...errors });
}

function validate(values, confirm) {
  const errors = {};
  for (const [key, max] of Object.entries(limits)) {
    if (!values[key]?.trim()) errors[key + 'Error'] = required[key];
    else if (values[key].length > max) errors[key + 'Error'] = required[key].replace('必須項目です', max + '文字以内で入力してください');
  }
  // 共通機能にはログインがないため、仮パスワードは確認時だけ検証し、転送・保存しない。
  if (confirm) {
    if (!values.password?.trim()) errors.passwordError = required.password;
    else if (values.password.length < 4 || values.password.length > 16) {
      errors.passwordError = 'パスワードは4文字以上16文字以内で入力してください';
    }
  }
  if (!['1', '2'].includes(values.gender)) errors.genderError = required.gender;
  if (!Object.hasOwn(departments, values.deptNo)) errors.deptNoError = required.deptNo;
  return errors;
}

const noResult = (message = '検索条件に一致する社員は見つかりませんでした。') => render(views.empty, { message });
const cannotDelete = () => noResult('指定された社員情報は存在しないため、削除できません。');
const searchError = message => render(views.searchError, { message });

async function getPage(db, path, params) {
  if (path === '/' || path === '/index') return views.index;
  if (path === '/search') return views.search;
  if (path === '/input') return form('input');

  const match = path.match(/^\/(detail|changeInput|deleteConfirm)\/(\d+)$/);
  if (match || path === '/selectByEmpNo') {
    const number = match ? match[2] : params.get('empNo');
    if (!number?.trim()) return searchError('社員番号を入力してください。');
    const row = await db.prepare('SELECT * FROM employee WHERE empNo = ?').bind(number).first();
    if (!row) return match?.[1] === 'deleteConfirm' ? cannotDelete() : noResult();
    if (match?.[1] === 'changeInput') return form('change', row);
    return render(match?.[1] === 'deleteConfirm' ? views.remove : views.detail, row);
  }

  let query;
  if (path === '/employeeList') {
    query = db.prepare('SELECT * FROM employee ORDER BY empNo');
  } else if (path === '/selectByEmpName') {
    const keyword = params.get('keyword');
    if (!keyword?.trim()) return searchError('社員名を入力してください。');
    query = db.prepare('SELECT * FROM employee WHERE instr(lower(lastName), lower(?1)) OR instr(lower(firstName), lower(?1)) ORDER BY empNo').bind(keyword);
  } else if (path === '/selectByDeptNo') {
    const deptNo = params.get('deptNo');
    if (!deptNo?.trim()) return searchError('部署を選択してください。');
    query = db.prepare('SELECT * FROM employee WHERE deptNo = ? ORDER BY empNo').bind(deptNo);
  } else return null;
  const { results } = await query.all();
  if (path === '/employeeList') return render(views.list, {}, results);
  return results.length ? render(views.result, {}, results) : noResult();
}

async function postPage(db, path, values) {
  if (path === '/deleteEmployee') {
    const result = await db.prepare('DELETE FROM employee WHERE empNo = ?').bind(values.empNo ?? '').run();
    return result.meta.changes ? views.deleted : cannotDelete();
  }
  if (path === '/input') return form('input', values);
  const back = path.match(/^\/changeInput\/(\d+)$/);
  if (back) return form('change', { ...values, empNo: back[1] });
  if (!['/inputConfirm', '/changeConfirm', '/saveEmployee', '/changeEmployee'].includes(path)) return null;

  const change = path.startsWith('/change');
  const kind = change ? 'change' : 'input';
  const confirm = path.endsWith('Confirm');
  const errors = validate(values, confirm);
  if (Object.keys(errors).length) return form(kind, values, errors);
  if (confirm) return render(views[kind + 'Confirm'], values);

  const fields = [values.lastName, values.firstName, values.lastKana, values.firstKana, values.gender, values.deptNo];
  if (change) {
    const result = await db.prepare('UPDATE employee SET lastName=?, firstName=?, lastKana=?, firstKana=?, gender=?, deptNo=? WHERE empNo=?')
      .bind(...fields, values.empNo ?? '').run();
    return result.meta.changes ? views.changed : noResult('指定された社員情報は存在しないため、変更できません。');
  }
  await db.prepare('INSERT INTO employee (lastName, firstName, lastKana, firstKana, gender, deptNo) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(...fields).run();
  return views.saved;
}

// 採番履歴を使い、全員を削除した後や同時アクセス時にも初期データを再登録しない。
let initialized = false;
async function initialize(db) {
  if (initialized) return;
  await db.prepare("INSERT INTO employee (empNo, lastName, firstName, lastKana, firstKana, gender, deptNo) " +
    "SELECT value->>'empNo', value->>'lastName', value->>'firstName', value->>'lastKana', value->>'firstKana', value->>'gender', value->>'deptNo' " +
    "FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name='employee')")
    .bind(JSON.stringify(site.employees)).run();
  initialized = true;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/css/bootstrap.min.css') {
      return new Response(site.css, { headers: { 'Content-Type': 'text/css; charset=utf-8' } });
    }
    if (!['GET', 'POST', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
    const post = request.method === 'POST';
    if (post && request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
    await initialize(env.DB);
    const html = post
      ? await postPage(env.DB, url.pathname, Object.fromEntries(new URLSearchParams(await request.text())))
      : await getPage(env.DB, url.pathname, url.searchParams);
    return new Response(request.method === 'HEAD' ? null : html ?? 'ページが見つかりません。', {
      status: html ? 200 : 404,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'none'",
        'Referrer-Policy': 'same-origin',
      },
    });
  },
};
