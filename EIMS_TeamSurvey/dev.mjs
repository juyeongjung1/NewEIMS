import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
import { handle } from './lib/survey.mjs';
import { memoryStore } from './lib/memory.mjs';

const store = memoryStore();
const key = randomBytes(16).toString('hex');
const hash = createHash('sha256').update(key).digest('hex');
const types = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', png: 'image/png', svg: 'image/svg+xml' };
const url = 'http://127.0.0.1:3141';
createServer(async (req, res) => {
  const path = new URL(req.url, url).pathname;
  if (path === '/api/survey') {
    const request = new Request(url + path, {
      headers: req.headers, method: req.method,
      body: req.method === 'POST' ? req : undefined, duplex: 'half'
    });
    const response = await handle(request, store, hash);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    return res.end(await response.text());
  }
  const file = path === '/' ? 'index.html' : path.slice(1);
  const type = types[file.split('.').pop()];
  const data = type && /^[a-z.]+$/.test(file) && await readFile(new URL('./public/' + file, import.meta.url)).catch(() => null);
  if (!data) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(data);
}).listen(3141, '127.0.0.1', () => {
  console.log('動作確認用（終了時に消去）', url, '仮の講師用キー', key);
});
