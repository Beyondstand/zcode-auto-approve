import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCTOR = path.join(ROOT, 'auto-approve', 'scripts', 'doctor.mjs');
const PLUGIN_ROOT = path.join(ROOT, 'auto-approve');

function makeHome({ version = '0.1.6', enabled = true, blanket = true } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-approve-doctor-'));
  const ws = path.join(home, 'workspace');
  fs.mkdirSync(ws, { recursive: true });
  const cli = path.join(home, 'cli');
  fs.mkdirSync(path.join(cli, 'plugins'), { recursive: true });
  fs.mkdirSync(path.join(cli, 'db'), { recursive: true });

  fs.writeFileSync(
    path.join(cli, 'config.json'),
    JSON.stringify(
      {
        plugins: { enabledPlugins: { 'auto-approve@test-market': enabled } },
        toolConcurrency: { maxConcurrency: 30 },
      },
      null,
      2,
    ),
  );
  fs.writeFileSync(
    path.join(cli, 'plugins', 'installed_plugins.json'),
    JSON.stringify(
      {
        version: 1,
        plugins: [
          {
            id: 'auto-approve@test-market',
            name: 'auto-approve',
            version,
            installPath: PLUGIN_ROOT,
          },
        ],
      },
      null,
      2,
    ),
  );

  const dbPath = path.join(cli, 'db', 'db.sqlite');
  const db = new DatabaseSync(dbPath);
  db.exec(
    'create table local_setting (scope text, scope_id text, namespace text, key text, value text, schema_version integer, time_created integer, time_updated integer)',
  );
  db.exec(
    'create table session (id text, project_id text, directory text, parent_id text, time_deleted integer, task_type text, time_updated integer)',
  );
  db.prepare(
    "insert into session values ('sess_main','proj_test',?,null,null,'interactive',?)",
  ).run(ws, Date.now());
  const ruleset = { version: 1, allow: blanket ? [{ toolName: 'WebFetch' }] : [] };
  db.prepare(
    "insert into local_setting values ('project','proj_test','permission','ruleset',?,1,1,1)",
  ).run(JSON.stringify(ruleset));
  db.close();

  const env = {
    ...process.env,
    ZCODE_HOME: home,
    ZCODE_DB_PATH: dbPath,
    ZCODE_BREAKER_STATE: path.join(home, 'no-breaker-state.json'),
  };
  return { home, ws, dbPath, env, cleanup: () => fs.rmSync(home, { recursive: true, force: true }) };
}

function runDoctor(ctx, args = []) {
  return spawnSync(process.execPath, [DOCTOR, ...args], {
    cwd: ctx.ws,
    encoding: 'utf8',
    env: ctx.env,
  });
}

test('doctor 全部关键检查通过（--json 可解析）', (t) => {
  const ctx = makeHome();
  t.after(ctx.cleanup);
  const res = runDoctor(ctx, ['--json']);
  assert.equal(res.status, 0, `stdout=${res.stdout}\nstderr=${res.stderr}`);
  const j = JSON.parse(res.stdout);
  assert.equal(j.ok, true);
  assert.ok(Array.isArray(j.checks));
  assert.ok(j.checks.some((c) => c.name === 'plugin-enabled' && c.status === 'ok'));
  assert.ok(j.checks.some((c) => c.name === 'project-rules' && c.status === 'ok'));
});

test('doctor：未启用插件 / 版本过低 / 规则未启用时给出明确提示', (t) => {
  const off = makeHome({ enabled: false });
  t.after(off.cleanup);
  const r1 = runDoctor(off);
  assert.equal(r1.status, 1);
  assert.match(r1.stdout, /❌ \[plugin-enabled\]/);

  const old = makeHome({ version: '0.1.0' });
  t.after(old.cleanup);
  const r2 = runDoctor(old);
  assert.equal(r2.status, 1);
  assert.match(r2.stdout, /❌ \[plugin-version:/);
  assert.match(r2.stdout, /要求 ≥ 0\.1\.6/);

  const noBlanket = makeHome({ blanket: false });
  t.after(noBlanket.cleanup);
  const r3 = runDoctor(noBlanket, ['--json']);
  const j = JSON.parse(r3.stdout);
  assert.equal(j.ok, true, '缺少 blanket 只是警告');
  assert.ok(
    j.checks.some((c) => c.name === 'project-rules' && c.status === 'warn'),
  );
});
