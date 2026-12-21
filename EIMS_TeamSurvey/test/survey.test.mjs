import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { handle } from '../lib/survey.mjs';
import { memoryStore } from '../lib/memory.mjs';

const key = randomBytes(16).toString('hex');
const adminHash = createHash('sha256').update(key).digest('hex');
const answer = {
  name: 'テスト 受講者', department: '検証部', main: 'Java', career: 0,
  levels: { java: 1, sql: 2, html: 3, spring: 1, other: 2, git: 3 },
};

function client(store = memoryStore()) {
  return async (body, expected = 200, token) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const request = new Request('https://example.org/api/survey', {
      method: 'POST', headers, body: JSON.stringify(body),
    });
    const response = await handle(request, store, adminHash);
    assert.equal(response.status, expected, body.action);
    const data = await response.json();
    if (token !== key) assert.ok(!JSON.stringify(data).includes(answer.name));
    return data;
  };
}

test('回答は管理者だけが参照でき、再送しても1件。全削除後は再送も不可', async () => {
  const post = client();
  const endsAt = Date.now() + 3600000;
  const { survey: { id } } = await post({ action: 'start', endsAt }, 200, key);
  const submit = { action: 'submit', id, consent: true, requestId: randomUUID(), answer };
  assert.deepEqual(await post(submit), { ok: true });
  assert.deepEqual(await post(submit), { ok: true });
  assert.deepEqual(await post({ action: 'status', id }), { endsAt });
  for (const action of ['dashboard', 'start', 'clear']) {
    await post({ action, id, endsAt }, 401);
    await post({ action, id, endsAt }, 401, randomBytes(16).toString('hex'));
  }
  const { survey } = await post({ action: 'dashboard' }, 200, key);
  assert.equal(survey.answers.length, 1);
  assert.equal(survey.answers[0].name, answer.name);
  assert.deepEqual(await post({ action: 'clear', id }, 200, key), { survey: null });
  await post({ action: 'status', id }, 410);
  await post(submit, 410);
});

test('同意なし、入力不備、別の演習宛ての回答は保存しない', async () => {
  const post = client();
  const { survey: { id } } = await post({ action: 'start', endsAt: Date.now() + 3600000 }, 200, key);
  const submit = { action: 'submit', id, consent: true, requestId: randomUUID(), answer };
  await post({ ...submit, consent: false }, 400);
  for (const invalid of [{ name: '  ' }, { name: '山田太郎' }, { name: '山田　' }, { career: 5 }, { levels: { ...answer.levels, java: 0 } }]) {
    await post({ ...submit, answer: { ...answer, ...invalid } }, 400);
  }
  await post({ ...submit, id: randomUUID() }, 410);
  await post({ action: 'status', id: randomUUID() }, 410);
  assert.deepEqual((await post({ action: 'dashboard' }, 200, key)).survey.answers, []);
});

test('講師だけが受付番号と既存回答を一括で引き継げる。失敗時や二重実行では上書きしない', async () => {
  const post = client();
  const id = randomUUID();
  const endsAt = Date.now() + 60000;
  const answers = Array.from({ length: 4 }, (_, i) => ({ ...answer, name: '検証 受講者' + i }));
  const restore = { action: 'restore', id, endsAt, answers, consent: true };
  await post(restore, 401);
  await post({ ...restore, id: 'invalid' }, 400, key);
  await post({ ...restore, answers: [...answers, {}] }, 400, key);
  await post({ ...restore, consent: false }, 400, key);
  assert.equal((await post({ action: 'dashboard' }, 200, key)).survey, null);
  const { survey } = await post(restore, 200, key);
  assert.equal(survey.id, id);
  assert.equal(new Set(survey.answers.map(a => a.requestId)).size, 4);
  assert.deepEqual(survey.answers.map(({ requestId, ...a }) => a), answers);
  assert.deepEqual(await post({ action: 'status', id }), { endsAt });
  await post({ action: 'submit', id, consent: true, requestId: randomUUID(), answer });
  await post(restore, 409, key);
  const rows = (await post({ action: 'dashboard' }, 200, key)).survey.answers;
  assert.deepEqual(rows.slice(0, 4), survey.answers);
  assert.equal(rows.length, 5);
});

test('演習終了時刻に回答を破棄し、受付を終了する', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const post = client();
  const { survey: { id } } = await post({ action: 'start', endsAt: Date.now() + 3600000 }, 200, key);
  const submit = { action: 'submit', id, consent: true, requestId: randomUUID(), answer };
  await post(submit);
  t.mock.timers.tick(3600000);
  await post({ action: 'status', id }, 410);
  await post(submit, 410);
  assert.deepEqual(await post({ action: 'dashboard' }, 200, key), { survey: null });
});

test('同時送信で他の回答を上書きしない', async () => {
  const post = client();
  const { survey: { id } } = await post({ action: 'start', endsAt: Date.now() + 60000 }, 200, key);
  const ids = Array.from({ length: 8 }, () => randomUUID());
  await Promise.all(ids.map(requestId => post({ action: 'submit', id, requestId, consent: true, answer })));
  const { survey } = await post({ action: 'dashboard' }, 200, key);
  assert.deepEqual(survey.answers.map(a => a.requestId).sort(), ids.sort());
});

test('既存4件を保ったまま13人の同時送信をまとめ、応答消失後の再送も重複させない', async () => {
  const store = memoryStore();
  const id = randomUUID();
  const existing = Array.from({ length: 4 }, () => ({ ...answer, requestId: randomUUID() }));
  store.write({ id, endsAt: Date.now() + 60000, answers: existing }, null);
  const write = store.write;
  let attempts = 0;
  store.write = (survey, version) => {
    attempts++;
    const ok = write(survey, version);
    if (attempts === 1) throw new DOMException('応答消失', 'TimeoutError');
    return ok;
  };
  const post = client(store);
  const submissions = Array.from({ length: 13 }, () =>
    ({ action: 'submit', id, consent: true, requestId: randomUUID(), answer }));
  await Promise.all([...submissions, submissions[0]].map(body => post(body)));
  const { survey } = await post({ action: 'dashboard' }, 200, key);
  assert.deepEqual(survey.answers.slice(0, 4), existing);
  assert.equal(survey.answers.length, 17);
  assert.deepEqual(survey.answers.slice(4).map(a => a.requestId), submissions.map(s => s.requestId));
  assert.equal(attempts, 1);
});

test('別のサーバーと競合した場合は回答を読み直し、別の受付や同意なしの回答は混ぜない', async () => {
  const store = memoryStore();
  const id = randomUUID();
  store.write({ id, endsAt: Date.now() + 60000, answers: [] }, null);
  const remote = { ...answer, requestId: randomUUID() };
  const write = store.write;
  let attempts = 0;
  store.write = (survey, version) => {
    if (++attempts === 1) write({ ...survey, answers: [remote] }, version);
    return write(survey, version);
  };
  const post = client(store);
  const send = { action: 'submit', id, consent: true, requestId: randomUUID(), answer };
  await Promise.all([post(send), post({ ...send, id: randomUUID() }, 410),
    post({ ...send, requestId: randomUUID(), consent: false }, 400)]);
  assert.deepEqual(store.read().survey.answers.map(a => a.requestId), [remote.requestId, send.requestId]);
});

test('定期削除では認証と終了日時の両方を確認する', async t => {
  const store = memoryStore();
  const now = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now });
  const previous = process.env.CRON_SECRET;
  const secret = randomUUID();
  process.env.CRON_SECRET = secret;
  t.after(() => {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  });
  store.write({ id: randomUUID(), endsAt: now + 1000, answers: [answer] }, null);
  const run = token => handle(new Request('https://example.org/api/survey', {
    headers: { Authorization: 'Bearer ' + token },
  }), store, adminHash);
  assert.equal((await run(secret)).status, 200);
  assert.ok(store.read().survey);
  t.mock.timers.tick(1000);
  assert.equal((await run(key)).status, 401);
  assert.ok(store.read().survey);
  assert.equal((await run(secret)).status, 200);
  assert.equal(store.read().survey, null);
});
