import { build } from 'esbuild';
import { readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png'
};
const files = (await readdir('public')).filter(name => types[extname(name)]);
const assets = await Promise.all(files.map(async name => {
  const type = types[extname(name)];
  const data = await readFile('public/' + name, type === 'image/png' ? 'base64' : 'utf8');
  return ['/' + name, { type, data }];
}));

await build({
  entryPoints: ['sites/worker.mjs'], outfile: 'dist/server/index.js',
  bundle: true, format: 'esm', target: 'es2022',
  define: { SITE_ASSETS: JSON.stringify(Object.fromEntries(assets)) }
});
