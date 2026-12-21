import { handle } from '../lib/survey.mjs';
import { surveyStore } from './store.mjs';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/survey') {
      if (!env.DB || !env.ADMIN_HASH || !env.DATA_KEY) {
        return Response.json({ message: '保存先の設定を確認してください。' }, { status: 503 });
      }
      return handle(request, surveyStore(env.DB, env.DATA_KEY), env.ADMIN_HASH, env.LEGACY_ADMIN_HASH);
    }
    const asset = SITE_ASSETS[pathname === '/' ? '/index.html' : pathname];
    if (!asset) return new Response('ページが見つかりません。', { status: 404 });
    const body = asset.type === 'image/png'
      ? Uint8Array.from(atob(asset.data), c => c.charCodeAt(0))
      : asset.data;
    return new Response(request.method === 'HEAD' ? null : body, {
      headers: {
        'Content-Type': asset.type,
        'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow'
      }
    });
  }
};
