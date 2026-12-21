import { skills } from '../public/scoring.mjs';

const json = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store' }
});
const error = (message, status = 400) => json({ message }, status);
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

async function authorized(request, adminHash) {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if (!token || !adminHash?.match(/^[a-f0-9]{64}$/i)) return false;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  let diff = 0;
  for (let i = 0; i < hash.length; i++) {
    diff |= hash[i] ^ parseInt(adminHash.slice(i * 2, i * 2 + 2), 16);
  }
  return diff === 0;
}

function validate({ requestId, consent, answer }) {
  if (consent !== true || typeof requestId !== 'string' || !uuid.test(requestId)) return;
  const { name, department, main, career, levels } = answer ?? {};
  if (![name, department, main].every(value =>
    typeof value === 'string' && value.trim() && value.length <= 80 && !/[\u0000-\u001f]/.test(value)
  )) return;
  if (!/\S\s+\S/.test(name)) return;
  if (![0, 1, 2, 3, 4].includes(career)) return;
  const clean = {};
  for (const { key } of skills) {
    if (![1, 2, 3].includes(levels?.[key])) return;
    clean[key] = levels[key];
  }
  return { requestId, name: name.trim(), department: department.trim(), main: main.trim(), career, levels: clean };
}

const pending = new WeakMap();
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// 同じ保存先・受付への同時送信をまとめ、保存が完了してから各端末に応答する。
async function submit(body, store) {
  const answer = validate(body);
  if (!answer) return error('回答と同意欄をご確認ください。');
  let batch = pending.get(store);
  if (!batch || batch.id !== body.id) {
    batch = { id: body.id, answers: new Map() };
    pending.set(store, batch);
    batch.result = wait(100).then(async () => {
      if (pending.get(store) === batch) pending.delete(store);
      for (let attempt = 0; ; attempt++) {
        try {
          return await processAction(body, store, batch.answers);
        } catch (err) {
          // 書き込み済みで応答だけ消えた場合も、再読込して送信IDで判定する。
          if (attempt >= 2 || err.retryAfter > 10) throw err;
          await wait((err.retryAfter || 0.5 * (attempt + 1)) * 1000 + Math.random() * 300);
        }
      }
    });
  }
  if (!batch.answers.has(answer.requestId)) batch.answers.set(answer.requestId, answer);
  return (await batch.result).clone();
}

// 保存中に別の受講者が更新した場合は、最新の回答を読み直してから追記する。
async function processAction(body, store, answers) {
  const { action, id, endsAt } = body;
  for (let attempt = 0; attempt < 10; attempt++) {
    if (attempt) await wait(40 + Math.random() * 150 * attempt);
    let { survey, version } = await store.read();
    if (survey && survey.endsAt <= Date.now()) {
      if (!await store.write(null, version)) continue;
      survey = null;
      version = null;
    }
    if (action === 'cleanup') return json({ ok: true });
    if (action === 'dashboard') return json({ survey });
    if (action === 'start' || action === 'restore') {
      if (survey) return error('すでに受付中です。画面を更新してください。', 409);
      const remaining = endsAt - Date.now();
      if (!Number.isSafeInteger(endsAt) || remaining <= 0 || remaining > 730 * 86400000) {
        return error('演習終了日時を現在より後、730日以内に設定してください。');
      }
      const next = { id: crypto.randomUUID(), endsAt, answers: [] };
      if (action === 'restore') {
        if (typeof id !== 'string' || !uuid.test(id) || !Array.isArray(body.answers) || !body.answers.length) {
          return error('引き継ぐ受付番号と回答を確認してください。');
        }
        next.id = id;
        for (const answer of body.answers) {
          const row = validate({ answer, consent: body.consent, requestId: crypto.randomUUID() });
          if (!row) return error('引き継ぐ回答の内容を確認してください。');
          next.answers.push(row);
        }
      }
      if (await store.write(next, null)) return json({ survey: next });
      continue;
    }
    if (!survey || survey.id !== id) return error('このアンケートの受付は終了しました。', 410);
    if (action === 'status') return json({ endsAt: survey.endsAt });
    if (action === 'clear') {
      if (await store.write(null, version)) return json({ survey: null });
      continue;
    }
    const saved = new Set(survey.answers.map(row => row.requestId));
    const additions = [...answers.values()].filter(row => !saved.has(row.requestId));
    if (!additions.length) return json({ ok: true });
    survey.answers.push(...additions);
    if (await store.write(survey, version)) return json({ ok: true });
  }
  return error('送信が集中しています。少し待ってから再度お試しください。', 409);
}

export async function handle(request, store, adminHash, legacyAdminHash) {
  try {
    if (request.method === 'GET') {
      const secret = globalThis.process?.env?.CRON_SECRET;
      if (!secret || request.headers.get('authorization') !== 'Bearer ' + secret) {
        return error('認証が必要です。', 401);
      }
      return await processAction({ action: 'cleanup' }, store);
    }
    if (request.method !== 'POST') return error('POSTで送信してください。', 405);
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return error('形式が正しくありません。', 415);
    const raw = await request.text();
    if (raw.length > 4096) return error('入力が長すぎます。', 413);
    let body;
    try { body = JSON.parse(raw); } catch { return error('形式が正しくありません。'); }
    if (['dashboard', 'start', 'restore', 'clear'].includes(body?.action)) {
      if (!await authorized(request, adminHash) && !await authorized(request, legacyAdminHash)) {
        return error('講師用キーをご確認ください。', 401);
      }
    } else if (!['status', 'submit'].includes(body?.action)) {
      return error('操作が正しくありません。');
    }
    if (body.action === 'submit') return await submit(body, store);
    return await processAction(body, store);
  } catch (err) {
    console.warn('アンケート保存先のエラー', err.constructor.name);
    return error('保存先に接続できません。時間をおいて再度お試しください。', 503);
  }
}
