import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'auto-approve', 'scripts', 'allow-webfetch.mjs');

function setup(
  initialRules = { proj_test: { version: 1, allow: [{ toolName: 'Bash', ruleContent: 'ls' }] } },
  sessions = [],
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'allow-webfetch-test-'));
  const dbPath = path.join(dir, 'db.sqlite');
  const backupDir = path.join(dir, 'backup');
  const db = new DatabaseSync(dbPath);
  db.exec(
    'create table local_setting (scope text, scope_id text, namespace text, key text, value text, schema_version integer, time_created integer, time_updated integer)',
  );
  db.exec(
    'create table session (id text, project_id text, directory text, parent_id text, time_deleted integer, task_type text, time_updated integer)',
  );
  const ins = db.prepare(
    "insert into local_setting values ('project', ?, 'permission', 'ruleset', ?, 1, 1, 1)",
  );
  for (const [pid, rs] of Object.entries(initialRules)) {
    ins.run(pid, typeof rs === 'string' ? rs : JSON.stringify(rs));
  }
  const insS = db.prepare('insert into session values (?, ?, ?, ?, ?, ?, ?)');
  for (const s of sessions) {
    insS.run(
      s.id ?? 'sess_main',
      s.projectId,
      s.dir,
      s.parentId ?? null,
      s.timeDeleted ?? null,
      s.taskType ?? 'interactive',
      s.time ?? Date.now(),
    );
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
  const readRaw = (pid = 'proj_test') => {
    const d = new DatabaseSync(dbPath, { readOnly: true });
    try {
      return d
        .prepare(
          "select value, schema_version from local_setting where scope='project' and scope_id=? and namespace='permission' and key='ruleset'",
        )
        .get(pid);
    } finally {
      d.close();
    }
  };
  const read = (pid = 'proj_test') => {
    const r = readRaw(pid);
    return r ? JSON.parse(r.value) : null;
  };
  const backupFiles = () =>
    fs.existsSync(backupDir) ? fs.readdirSync(backupDir).sort() : [];
  const cleanup = () => fs.rmSync(dir, { recursive: true, force: true });
  return { dir, dbPath, backupDir, env, run, read, readRaw, backupFiles, cleanup };
}

function writeBackup(file, obj) {
  fs.writeFileSync(file, JSON.stringify(obj), 'utf8');
  return file;
}

test('dry-run 显示 cwd/匹配目录/规则数，不写库不生成备份', (t) => {
  const holder = {};
  const ctx = setup(undefined, [
    { id: 'sess_main', projectId: 'proj_test', dir: '' },
  ]);
  holder.ctx = ctx;
  t.after(ctx.cleanup);
  // 用临时目录自身作为会话目录与 cwd
  const db = new DatabaseSync(ctx.dbPath);
  db.prepare('update session set directory=?').run(ctx.dir);
  db.close();
  const res = ctx.run(['--dry-run'], { cwd: ctx.dir });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /当前目录:/);
  assert.match(res.stdout, /目标项目: proj_test/);
  assert.match(res.stdout, /匹配目录:/);
  assert.match(res.stdout, /规则数 1 → 2/);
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
  const backups = ctx.backupFiles();
  assert.equal(backups.length, 1);
  const b = JSON.parse(fs.readFileSync(path.join(ctx.backupDir, backups[0]), 'utf8'));
  assert.equal(b.rows[0].scope_id, 'proj_test');
  assert.equal(b.rows[0].existed, true);
  assert.equal(JSON.parse(b.rows[0].oldValue).allow.length, 1);

  const res2 = ctx.run(['--project', 'proj_test']);
  assert.equal(res2.status, 0, res2.stderr);
  assert.match(res2.stdout, /\[已存在\] proj_test/);
  assert.equal(ctx.read().allow.length, 2);
  assert.equal(ctx.backupFiles().length, 1);
});

test('空值与参数边界：--project= / --restore= / 分离选项 / 重复与互斥', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  for (const args of [
    ['--project='],
    ['--project', '--dry-run'],
    ['--restore='],
    ['--project', 'proj_test', '--project', 'proj_test', '--dry-run'],
    ['--project', 'proj_test', '--all'],
    ['--list-projects', '--all'],
    ['--project', 'proj_test', '--restore', 'x.json'],
    ['--allow-cross-db', '--project', 'proj_test'],
  ]) {
    const res = ctx.run(args);
    assert.equal(res.status, 2, `args=${args.join(' ')} stderr=${res.stderr}`);
  }
  assert.equal(ctx.read().allow.length, 1);
  assert.equal(fs.existsSync(ctx.backupDir), false);

  const ok = ctx.run(['--project=proj_test', '--dry-run']);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /\[将添加\]/);
});

test('--all：需 --yes；dry-run 预览；成功批量；非法 scope_id 中止且不写库', (t) => {
  const ctx = setup(
    {
      proj_a: { version: 1, allow: [] },
      proj_b: { version: 1, allow: [] },
    },
    [{ projectId: 'proj_a', dir: '/tmp/a' }],
  );
  t.after(ctx.cleanup);
  const no = ctx.run(['--all']);
  assert.equal(no.status, 2);
  assert.match(no.stderr, /--yes/);
  const dry = ctx.run(['--all', '--dry-run']);
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /proj_a/);
  assert.match(dry.stdout, /proj_b/);
  assert.equal(ctx.read('proj_a').allow.length, 0);

  const ok = ctx.run(['--all', '--yes']);
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(ctx.read('proj_a').allow[0], { toolName: 'WebFetch' });
  assert.deepEqual(ctx.read('proj_b').allow[0], { toolName: 'WebFetch' });

  const bad = setup({
    proj_ok: { version: 1, allow: [] },
    Legacy_ID: { version: 1, allow: [] },
  });
  t.after(bad.cleanup);
  const res = bad.run(['--all', '--yes']);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /不合规 scope_id/);
  assert.equal(bad.read('proj_ok').allow.length, 0);
  assert.equal(bad.read('Legacy_ID').allow.length, 0);
  assert.equal(bad.backupFiles().length, 0);
});

test('--restore：需 --yes；dry-run；恢复旧值；生成恢复前备份', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  assert.equal(ctx.run(['--project', 'proj_test']).status, 0);
  const backup = path.join(ctx.backupDir, ctx.backupFiles()[0]);

  const no = ctx.run(['--restore', backup]);
  assert.equal(no.status, 2);
  assert.match(no.stderr, /--yes/);

  const dry = ctx.run(['--restore', backup, '--dry-run']);
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /\[将还原\] proj_test/);
  assert.equal(ctx.read().allow[0].toolName, 'WebFetch');

  const res = ctx.run(['--restore', backup, '--yes']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /\[已还原\] proj_test/);
  assert.deepEqual(ctx.read(), {
    version: 1,
    allow: [{ toolName: 'Bash', ruleContent: 'ls' }],
  });
  assert.equal(ctx.backupFiles().filter((f) => f.startsWith('webfetch-pre-restore-backup-')).length, 1);
});

test('--restore：新项目无 ruleset 行时恢复为删除该行', (t) => {
  const ctx = setup({}, [{ projectId: 'proj_fresh', dir: '/tmp/fresh' }]);
  t.after(ctx.cleanup);
  assert.equal(ctx.run(['--project', 'proj_fresh']).status, 0);
  assert.deepEqual(ctx.read('proj_fresh').allow[0], { toolName: 'WebFetch' });
  const backup = path.join(ctx.backupDir, ctx.backupFiles()[0]);
  assert.equal(ctx.run(['--restore', backup, '--yes']).status, 0);
  assert.equal(ctx.read('proj_fresh'), null);
});

test('--restore：损坏/跨库/重复/类型错误备份被拒绝且不改库', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const badDir = fs.mkdtempSync(path.join(ctx.dir, 'bad-'));
  const cases = [
    [{ dbPath: ctx.dbPath, rows: [{ scope_id: 'proj_test', existed: true, schemaVersion: 1, oldValue: 'not-json' }] }, /oldValue 不是合法 JSON/],
    [{ dbPath: 'C:/other/db.sqlite', rows: [{ scope_id: 'proj_test', existed: true, schemaVersion: 1, oldValue: '{"version":1,"allow":[]}' }] }, /其他数据库/],
    [{ dbPath: ctx.dbPath, rows: [
      { scope_id: 'proj_test', existed: true, schemaVersion: 1, oldValue: '{"version":1,"allow":[]}' },
      { scope_id: 'proj_test', existed: true, schemaVersion: 1, oldValue: '{"version":1,"allow":[]}' },
    ] }, /重复 scope_id/],
    [{ dbPath: ctx.dbPath, rows: [{ scope_id: 'proj_test', existed: true, schemaVersion: 'abc', oldValue: '{"version":1,"allow":[]}' }] }, /schemaVersion/],
    [{ dbPath: ctx.dbPath, rows: [{ scope_id: 'proj_ghost', existed: true, schemaVersion: 1, oldValue: '{"version":1,"allow":[]}' }] }, /不存在或已删除/],
  ];
  for (let i = 0; i < cases.length; i++) {
    const [obj, re] = cases[i];
    const file = writeBackup(path.join(badDir, `bad-${i}.json`), obj);
    for (const extra of [['--dry-run'], ['--yes']]) {
      const res = ctx.run(['--restore', file, ...extra]);
      assert.equal(res.status, 1, `case=${i} extra=${extra} stderr=${res.stderr}`);
      assert.match(res.stderr, re);
    }
    assert.equal(ctx.read().allow.length, 1);
  }
  // 跨库显式允许后可 dry-run 通过
  const cross = writeBackup(path.join(badDir, 'cross.json'), {
    dbPath: 'C:/other/db.sqlite',
    rows: [{ scope_id: 'proj_test', existed: true, schemaVersion: 1, oldValue: '{"version":1,"allow":[]}' }],
  });
  assert.equal(ctx.run(['--restore', cross, '--dry-run', '--allow-cross-db']).status, 0);
});

test('cwd 定位：仅工作区根目录有效；fork 会话有效，子代理会话被排除；子目录报错', (t) => {
  const ctx = setup(
    { proj_test: { version: 1, allow: [] }, proj_sub: { version: 1, allow: [] } },
    [],
  );
  t.after(ctx.cleanup);
  const sub = path.join(ctx.dir, 'a', 'b');
  fs.mkdirSync(sub, { recursive: true });
  const db = new DatabaseSync(ctx.dbPath);
  const ins = db.prepare('insert into session values (?,?,?,?,?,?,?)');
  ins.run('sess_main', 'proj_test', ctx.dir, null, null, 'interactive', Date.now());
  ins.run('sess_fork', 'proj_test', ctx.dir, 'sess_parent', null, 'fork', Date.now());
  ins.run('sess_subagent_x', 'proj_sub', ctx.dir, 'sess_main', null, 'subagent_child', Date.now());
  db.close();

  const rootRes = ctx.run(['--dry-run'], { cwd: ctx.dir });
  assert.equal(rootRes.status, 0, rootRes.stderr);
  assert.match(rootRes.stdout, /目标项目: proj_test/);
  assert.doesNotMatch(rootRes.stdout, /proj_sub/);

  const subRes = ctx.run(['--dry-run'], { cwd: sub });
  assert.equal(subRes.status, 1);
  assert.match(subRes.stderr, /不是匹配到的工作区根目录/);

  const no = ctx.run(['--dry-run'], { cwd: os.tmpdir() });
  assert.equal(no.status, 1);
  assert.match(no.stderr, /未找到当前目录对应的 ZCode 主会话项目/);
});

test('未知 --project 报错；ruleset 结构异常拒绝修改', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const unk = ctx.run(['--project', 'proj_unknown', '--dry-run']);
  assert.equal(unk.status, 1);
  assert.match(unk.stderr, /未找到项目/);

  for (const bad of [
    'not-json',
    '[]',
    '{"version":1,"allow":"oops"}',
    '{"version":2,"allow":[]}',
    '{"version":1,"allow":[{"toolName":123}]}',
  ]) {
    const c = setup({ proj_test: bad });
    t.after(c.cleanup);
    const res = c.run(['--project', 'proj_test']);
    assert.equal(res.status, 1, `bad=${bad}`);
    assert.equal(c.readRaw('proj_test').value, bad);
  }
});

test('写入失败回滚后清理孤立备份且不打印成功', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const db = new DatabaseSync(ctx.dbPath);
  db.exec(
    "create trigger fail_update before update on local_setting begin select raise(abort,'injected'); end;",
  );
  db.close();
  const res = ctx.run(['--project', 'proj_test']);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /失败/);
  assert.equal(ctx.read().allow.length, 1);
  assert.equal(ctx.backupFiles().length, 0);
  assert.doesNotMatch(res.stdout, /\[已添加\]/);
});

test('--list-projects 只读列出项目与规则状态', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const res = ctx.run(['--list-projects']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /proj_test/);
  assert.match(res.stdout, /rules=1/);
  assert.match(res.stdout, /未含 WebFetch 全量放行/);
  assert.equal(ctx.read().allow.length, 1);
});

test('--restore 拒绝缺少 dbPath 字段的备份', (t) => {
  const ctx = setup();
  t.after(ctx.cleanup);
  const bad = writeBackup(path.join(ctx.dir, 'no-dbpath.json'), {
    rows: [{ scope_id: 'proj_test', existed: true, schemaVersion: 1, oldValue: '{"version":1,"allow":[]}' }],
  });
  for (const extra of [['--dry-run'], ['--yes']]) {
    const res = ctx.run(['--restore', bad, ...extra]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /缺少 dbPath/);
  }
  assert.equal(ctx.read().allow.length, 1);
});
