import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'scripts',
  'allow-webfetch.mjs',
);

function setup(initialRules = { proj_test: { version: 1, allow: [{ toolName: 'Bash', ruleContent: 'ls' }] } }, sessions = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'allow-webfetch-test-'));
  const dbPath = path.join(dir, 'db.sqlite');
  const backupDir = path.join(dir, 'backup');
  const db = new DatabaseSync(dbPath);
  db.exec(
    'create table local_setting (scope text, scope_id text, namespace text, key text, value text, schema_version integer, time_created integer, time_updated integer)',
  );
  db.exec(
    'create table session (id text, project_id text, directory text, parent_id text, time_deleted integer, time_updated integer)',
  );
  const ins = db.prepare(
    "insert into local_setting values ('project', ?, 'permission', 'ruleset', ?, 1, 1, 1)",
  );
  for (const [pid, rs] of Object.entries(initialRules)) {
    ins.run(pid, typeof rs === 'string' ? rs : JSON.stringify(rs));
  }
  const insS = db.prepare('insert into session values (?, ?, ?, ?, ?, ?)');
  for (const s of sessions) {
    insS.run(s.id ?? 'sess_main', s.projectId, s.dir, s.parentId ?? null, null, s.time ?? Date.now());
  }
  db.close();
  const env = {
    ...process.env,
    ZCODE_DB_PATH: dbPath,
    ZCODE_BACKUP_DIR: backupDir,
  };
  const run = (args, opts = {}) =>
    spawnSync(process.execPath, [SCRIPT, ...args], {
      encoding: 'utf8',
      cwd: opts.cwd ?? dir,
      env: { ...env, ...(opts.env ?? {}) },
    });
  const read = (pid = 'proj_test') => {
    const d = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const r = d
        .prepare("select value from local_setting where scope='project' and scope_id=? and namespace='permission' and key='ruleset'")
        .get(pid);
      return r ? JSON.parse(r.value) : null;
    } finally {
      d.close();
    }
  };
  const cleanup = () => fs.rmSync(dir, { recursive: true, force: true });
  return { dir, dbPath, backupDir, env, run, read, cleanup };
}

test('dry-run 只检查，不写库、不生成备份', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const res = ctx.run(['--project', 'proj_test', '--dry-run']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /\[将添加\] proj_test/);
  assert.equal(ctx.read().allow.length, 1);
  assert.equal(fs.existsSync(ctx.backupDir), false);
});

test('写入规则、生成备份、第二次运行幂等', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const res = ctx.run(['--project', 'proj_test']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /\[已添加\] proj_test/);
  const after = ctx.read();
  assert.deepEqual(after.allow[0], { toolName: 'WebFetch' });
  assert.equal(after.allow.length, 2);
  const backups = fs.readdirSync(ctx.backupDir);
  assert.equal(backups.length, 1);
  const b = JSON.parse(fs.readFileSync(path.join(ctx.backupDir, backups[0]), 'utf8'));
  assert.equal(b.rows[0].scope_id, 'proj_test');
  assert.equal(b.rows[0].existed, true);
  assert.equal(JSON.parse(b.rows[0].oldValue).allow.length, 1);

  const res2 = ctx.run(['--project', 'proj_test']);
  assert.equal(res2.status, 0, res2.stderr);
  assert.match(res2.stdout, /\[已存在\] proj_test/);
  assert.equal(ctx.read().allow.length, 2);
});

test('--project --dry-run 参数边界报错，不写库', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const res = ctx.run(['--project', '--dry-run']);
  assert.equal(res.status, 2);
  assert.match(res.stderr, /--project 需要/);
  assert.equal(ctx.read().allow.length, 1);
});

test('--all 未带 --yes 报错；--all --dry-run 可只读预览', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const res = ctx.run(['--all']);
  assert.equal(res.status, 2);
  assert.match(res.stderr, /--yes/);
  const dry = ctx.run(['--all', '--dry-run']);
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /proj_test/);
  assert.equal(ctx.read().allow.length, 1);
});

test('--restore 还原旧规则集（含不存在行则删除）', (t) => {
  const ctx = setup({
    proj_test: { version: 1, allow: [{ toolName: 'Bash', ruleContent: 'ls' }] },
  }, [{ projectId: 'proj_test', dir: '/tmp/ws' }]);
  t.after(ctx.cleanup);
  assert.equal(ctx.run(['--project', 'proj_test']).status, 0);
  const backup = path.join(ctx.backupDir, fs.readdirSync(ctx.backupDir)[0]);
  const dry = ctx.run(['--restore', backup, '--dry-run']);
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /\[将还原\] proj_test/);
  assert.deepEqual(ctx.read().allow[0].toolName, 'WebFetch');

  const res = ctx.run(['--restore', backup]);
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(ctx.read(), {
    version: 1,
    allow: [{ toolName: 'Bash', ruleContent: 'ls' }],
  });
});

test('新项目无 ruleset 行：写入后 restore 删除该行', (t) => {
  const ctx = setup(
    { proj_test: { version: 1, allow: [] } },
    [{ projectId: 'proj_fresh', dir: '/tmp/fresh' }],
  );
  t.after(ctx.cleanup);
  assert.equal(ctx.run(['--project', 'proj_fresh']).status, 0);
  assert.deepEqual(ctx.read('proj_fresh').allow[0], { toolName: 'WebFetch' });
  const backup = path.join(ctx.backupDir, fs.readdirSync(ctx.backupDir)[0]);
  assert.equal(ctx.run(['--restore', backup]).status, 0);
  assert.equal(ctx.read('proj_fresh'), null);
});

test('按 cwd 推断项目（目录及其子目录）', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const sub = path.join(ctx.dir, 'a', 'b');
  fs.mkdirSync(sub, { recursive: true });
  const db = new DatabaseSync(ctx.dbPath);
  db.prepare('delete from session').run();
  db.prepare('insert into session values (?,?,?,?,?,?)').run(
    'sess_main',
    'proj_test',
    ctx.dir,
    null,
    null,
    Date.now(),
  );
  db.close();
  const res = ctx.run(['--dry-run'], { cwd: sub });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /\[将添加\] proj_test/);
});

test('找不到项目时报错，不猜 ID 不写库', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const res = ctx.run(['--dry-run'], { cwd: path.join(os.tmpdir()) });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /未找到当前目录对应的 ZCode 主会话项目/);
});

test('未知 --project 报错', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const res = ctx.run(['--project', 'proj_unknown', '--dry-run']);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /未找到项目/);
});

test('ruleset 结构异常时拒绝修改', (t) => {
  for (const bad of ['not-json', '[]', '{"version":1,"allow":"oops"}', '{"version":2,"allow":[]}']) {
    const ctx = setup({ proj_test: bad });
    t.after(ctx.cleanup);
    const res = ctx.run(['--project', 'proj_test']);
    assert.equal(res.status, 1, `bad=${bad}`);
    const d = new DatabaseSync(ctx.dbPath, { readOnly: true });
    const raw = d
      .prepare("select value from local_setting where scope_id='proj_test'")
      .get().value;
    d.close();
    assert.equal(raw, bad);
  }
});

test('--list-projects 只读列出项目', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const res = ctx.run(['--list-projects']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /proj_test/);
  assert.equal(ctx.read().allow.length, 1);
});
