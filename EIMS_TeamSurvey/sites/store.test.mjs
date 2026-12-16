import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { surveyStore } from './store.mjs';

const key = 'ab'.repeat(32);
const survey = { id: crypto.randomUUID(), endsAt: Date.now() + 3600000, answers: [{ name: '架空の受講者' }] };

function database(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  sql.exec(readFileSync(new URL('../drizzle/0000_survey.sql', import.meta.url), 'utf8'));
  return {
    prepare(query) {
      const stmt = sql.prepare(query);
      return { bind: (...args) => ({
        first: async () => stmt.get(...args) ?? null,
        run: async () => ({ meta: stmt.run(...args) }),
      }) };
    },
  };
}

test('保存内容は暗号化され、同じ鍵でのみ復元可能。改ざんも検出する', async t => {
  const db = database(t);
  const store = surveyStore(db, key);
  await store.write(survey, null);
  const row = await db.prepare('SELECT data FROM survey WHERE id = ?').bind(1).first();
  assert.ok(!row.data.includes(survey.answers[0].name));
  assert.deepEqual((await surveyStore(db, key).read()).survey, survey);
  await assert.rejects(surveyStore(db, 'cd'.repeat(32)).read());
  await db.prepare('UPDATE survey SET data = ?').bind((row.data[0] === 'A' ? 'B' : 'A') + row.data.slice(1)).run();
  await assert.rejects(store.read());
});

test('新規・更新・削除の競合時は、新しい回答を上書きしない', async t => {
  const store = surveyStore(database(t), key);
  const empty = { survey: null, version: null };
  assert.deepEqual(await store.read(), empty);
  assert.equal(await store.write(survey, null), true);
  const initial = await store.read();
  assert.equal(await store.write(survey, null), false);
  const next = { ...survey, answers: [...survey.answers, { name: '次の受講者' }] };
  assert.equal(await store.write(next, initial.version), true);
  assert.equal(await store.write(survey, initial.version), false);
  assert.equal(await store.write(null, initial.version), false);
  const latest = await store.read();
  assert.notEqual(latest.version, initial.version);
  assert.deepEqual(latest.survey, next);
  assert.equal(await store.write(null, latest.version), true);
  assert.deepEqual(await store.read(), empty);
  assert.equal(await store.write(survey, latest.version), false);
});
