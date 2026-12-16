import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { unzipSync } from 'fflate';
import mysql from 'mysql2/promise';

const host = '127.0.0.1';
const read = file => fs.readFileSync(file);
export const sha = data => createHash('sha256').update(data).digest('hex');
export function input(dir, suffix) {
  const names = fs.readdirSync('../' + dir).filter(n => n.endsWith(suffix) && !n.startsWith('~$'));
  assert.equal(names.length, 1, dir + ' の ' + suffix + ' を1つにしてください');
  return path.join('..', dir, names[0]);
}
export const files = {
  basic: input('01_共通機能', '.zip'), additional: input('02_追加機能', '.zip'),
  db: input('03_DB・テストコード', 'DBSET.zip'),
  commonBook: input('01_共通機能', '.xlsx'), fullBook: input('02_追加機能', '.xlsx')
};
export const hashes = Object.values(files).map(f => [path.basename(f), sha(read(f))]);

async function port() {
  const listener = createServer();
  await new Promise((ok, fail) => listener.once('error', fail).listen(0, host, ok));
  const n = listener.address().port;
  await new Promise(ok => listener.close(ok));
  return n;
}

function unpack(file, root) {
  for (const [name, bytes] of Object.entries(unzipSync(read(file)))) {
    const dest = path.resolve(root, name);
    assert(dest.startsWith(root + path.sep), 'ZIP内の不正なパス');
    if (name.endsWith('/')) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, bytes, { flag: 'wx' });
  }
}

function start(command, args, options, logfile) {
  const log = fs.openSync(logfile, 'w');
  const child = spawn(command, args, { ...options, stdio: ['ignore', log, log], windowsHide: true });
  fs.closeSync(log);
  child.done = new Promise(resolve => {
    child.once('error', e => { child.problem = e; resolve(-1); });
    child.once('exit', resolve);
  });
  return child;
}
async function waitFor(child, probe, what) {
  let reason;
  for (let i = 0; i < 180; i++) {
    if (child.problem) throw child.problem;
    if (child.exitCode !== null) break;
    try { return await probe(); } catch (e) { if (e.code === 'PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED' || e.code === 'ER_ACCESS_DENIED_ERROR') throw e;
      reason = e; }
    await sleep(500);
  }
  throw Error(what + ' が起動しません。ログをご確認ください。' + (reason?.code || ''));
}
async function stop(child) {
  if (!child?.pid || child.exitCode !== null) return;
  child.kill();
  await child.done;
}

export async function exercise(logDir, actions) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eims-check-'));
  const data = path.join(tmp, 'data');
  const dbPort = await port();
  const rootPw = randomBytes(24).toString('hex');
  const password = randomBytes(24).toString('hex');
  const server = process.env.EIMS_MYSQLD || 'mysqld.exe';
  const log = name => path.join(logDir, name + '.log');
  const dbOptions = ['--no-defaults', '--datadir=' + data, '--console'];
  let db, admin, app;

  // 既存サービスを使わず、実行ごとに別のデータディレクトリ・ポート・認証情報を作る。
  try {
    console.log('一時MySQLと配布用プロジェクトを準備しています。');
    const init = start(server, [...dbOptions, '--initialize-insecure'], {}, log('mysql-init'));
    if (await init.done !== 0) throw init.problem || Error('MySQLの初期化失敗。mysql-init.log を確認してください。');
    const initFile = path.join(tmp, 'init.sql');
    fs.writeFileSync(initFile, "ALTER USER 'root'@'localhost' IDENTIFIED BY '" + rootPw + "';\n");
    db = start(server, [...dbOptions, '--port=' + dbPort, '--bind-address=' + host,
      '--no-monitor', '--mysqlx=OFF', '--performance-schema=OFF', '--innodb-buffer-pool-size=32M', '--secure-file-priv=NULL', '--init-file=' + initFile], {}, log('mysql'));
    admin = await waitFor(db, () => mysql.createConnection({ host, port:dbPort, user:'root',
      password:rootPw, serverPublicKey:read(path.join(data,'public_key.pem')), multipleStatements:true, charset:'UTF8MB4', connectTimeout:1500 }), '一時MySQL');
    const [[identity]] = await admin.query('SELECT @@datadir dir, @@version version');
    assert.equal(fs.realpathSync(identity.dir), fs.realpathSync(data), '接続先が一時DBと違います');
    fs.unlinkSync(initFile);
    const sql = unzipSync(read(files.db));
    const seed = name => Buffer.from(sql['DBSET/' + name + '/createDB.sql']).toString('utf8').replace(/^\uFEFF/,'');
    await admin.query(seed('EIMS_DBSET'));
    // 末尾の quit は mysql コマンド用の終了指示。DBへはSQL文のみ送信する。
    await admin.query(seed('EIMS_TEST_DBSET').replace(/\r?\nquit\s*$/i,''));
    await admin.query("CREATE USER 'checks'@'127.0.0.1' IDENTIFIED BY ?", [password]);
    for (const schema of ['eimsdb','eimsdb_test']) {
      await admin.query("GRANT SELECT, INSERT, UPDATE, DELETE ON " + schema + ".* TO 'checks'@'127.0.0.1'");
    }
    await admin.query('USE eimsdb');
    const query = async (statement, args) => (await admin.execute(statement, args))[0];
    const env = schema => ({ ...process.env,
      SPRING_DATASOURCE_URL:'jdbc:mysql://' + host + ':' + dbPort + '/' + schema + '?serverTimezone=Asia/Tokyo',
      SPRING_DATASOURCE_USERNAME:'checks', SPRING_DATASOURCE_PASSWORD:password,
      SPRING_JPA_HIBERNATE_DDL_AUTO:'validate', SPRING_DEVTOOLS_RESTART_ENABLED:'false'
    });
    const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME,'bin','java.exe') : 'java.exe';
    const version = spawnSync(java, ['-version'], {encoding:'utf8', windowsHide:true});
    if (version.status !== 0) throw Error('JDK 17が見つかりません。');
    const runtime = { java:version.stderr.split(/\r?\n/)[0], mysql:identity.version, node:process.version };
    async function build(kind) {
      await stop(app); app = undefined;
      unpack(files[kind], tmp);
      const cwd = path.join(tmp, 'EIMS_SpringBoot_' + (kind==='basic' ? 'Basic' : 'Additional'));
      if (kind === 'basic') {
        const testRoot = path.join(cwd,'src/test/java/jp/co/trainocate/eims');
        for (const name of fs.readdirSync('junit').filter(n => n.endsWith('Test.java'))) {
          fs.copyFileSync(path.join('junit',name), path.join(testRoot,name), fs.constants.COPYFILE_EXCL);
        }
      }
      console.log('JUnit実行・ビルド中　' + kind);
      const mvn = start('cmd.exe', ['/d','/c','mvnw.cmd -B -ntp -Dmaven.test.failure.ignore=true package'],
        {cwd,env:env('eimsdb_test')},log(kind+'-maven'));
      if (await mvn.done !== 0) throw Error(kind+' のビルド失敗。'+kind+'-maven.log を確認してください。');
      return cwd;
    }
    async function serve(cwd, kind) {
      await stop(app);
      const appPort = await port();
      const base = 'http://' + host + ':' + appPort;
      const jar = fs.readdirSync(path.join(cwd,'target')).find(n => n.endsWith('.jar'));
      assert(jar, '実行用JARがありません。');
      app = start(java, ['-Xmx384m','-jar',path.join('target',jar),'--server.address='+host,'--server.port='+appPort],
        {cwd,env:env('eimsdb')},log(kind+'-spring'));
      await waitFor(app, async () => {
        const response = await fetch(base+'/', {signal:AbortSignal.timeout(3000)});
        if(!response.ok) throw Error('HTTP '+response.status);
        await response.text();
      },kind);
      return base;
    }
    await actions({build,serve,query,runtime});
  } finally {
    await stop(app);
    if (admin) {
      admin.on('error', () => {});
      await admin.query('SHUTDOWN').catch(() => {});
      admin.destroy();
      await Promise.race([db.done, sleep(5000, null, {ref:false})]);
    }
    await stop(db);
    if (path.dirname(tmp) === path.resolve(os.tmpdir()) && path.basename(tmp).startsWith('eims-check-')) {
      fs.rmSync(tmp, {recursive:true, force:true, maxRetries:6, retryDelay:300});
    }
  }
}
