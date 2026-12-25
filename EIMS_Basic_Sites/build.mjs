import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8');
const site = JSON.parse(read('views.json'));
site.css += '\n' + read('mobile.css');
mkdirSync('dist/server', { recursive: true });
writeFileSync('dist/server/index.js', 'const site = ' + JSON.stringify(site) + ';\n' + read('worker.mjs'));
cpSync('drizzle', 'dist/.openai/drizzle', { recursive: true });
