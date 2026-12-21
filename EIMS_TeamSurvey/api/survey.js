const endpoint = 'https://trainocate-eims.juyeongjung.chatgpt.site/api/survey';
const json = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store' }
});
const error = (message, status) => json({ message }, status);

// 切り替え前に開かれた画面も、同じ受付ID・送信IDでSitesに保存する。
export default {
  async fetch(request) {
    const headers = { 'Content-Type': 'application/json' };
    const auth = request.headers.get('authorization');
    const cron = request.method === 'GET';
    const secret = process.env.CRON_SECRET;
    let body;
    if (cron) {
      if (!secret || auth !== 'Bearer ' + secret) return error('認証が必要です。', 401);
      // 受付IDなしの照会で期限処理だけを起動する。定期実行用の秘密は転送しない。
      body = JSON.stringify({ action: 'status' });
    } else {
      if (request.method !== 'POST') return error('POSTで送信してください。', 405);
      if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return error('形式が正しくありません。', 415);
      body = await request.text();
      if (body.length > 4096) return error('入力が長すぎます。', 413);
      let action;
      try { action = JSON.parse(body)?.action; } catch { return error('形式が正しくありません。', 400); }
      if (['dashboard', 'start', 'clear'].includes(action) && /^Bearer \S+$/.test(auth) && auth !== 'Bearer ' + secret) {
        headers.Authorization = auth;
      }
    }
    try {
      const result = await fetch(endpoint, {
        method: 'POST', headers, body, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000)
      });
      const data = await result.json();
      if (cron && result.status === 410) return json({ ok: true });
      if (!cron) return json(data, result.status);
    } catch {
      // 受講者の入力内容や認証情報は記録しない。
    }
    return error('保存先に接続できません。時間をおいて再度お試しください。', 503);
  }
};
