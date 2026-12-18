import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BOOTSTRAP = path.join(ROOT, 'scripts', 'bootstrap.mjs');
const REPO_PLUGIN = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'auto-approve', '.zcode-plugin', 'plugin.json'), 'utf8'),
);
const REPO_MARKET = JSON.parse(fs.readFileSync(path.join(ROOT, 'marketplace.json'), 'utf8'));

function makeHome({ initialConfig = { plugins: { enabledPlugins: { 'other@m': true } } } } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-approve-bootstrap-'));
  const cli = path.join(home, 'cli');
  fs.mkdirSync(path.join(cli, 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(cli, 'config.json'), JSON.stringify(initialConfig, null, 2));
  fs.writeFileSync(
    path.join(cli, 'plugins', 'known_marketplaces.json'),
    JSON.stringify({ version: 1, marketplaces: [] }, null, 2),
  );
  fs.writeFileSync(
    path.join(cli, 'plugins', 'installed_plugins.json'),
    JSON.stringify({ version: 1, plugins: [] }, null, 2),
  );
  const env = { ...process.env, ZCODE_HOME: home };
  const run = (args = []) =>
    spawnSync(process.execPath, [BOOTSTRAP, ...args], { encoding: 'utf8', env });
  const config = () => JSON.parse(fs.readFileSync(path.join(cli, 'config.json'), 'utf8'));
  const installed = () => JSON.parse(fs.readFileSync(path.join(cli, 'plugins', 'installed_plugins.json'), 'utf8'));
  const known = () => JSON.parse(fs.readFileSync(path.join(cli, 'plugins', 'known_marketplaces.json'), 'utf8'));
  return { home, cli, env, run, config, installed, known, cleanup: () => fs.rmSync(home, { recursive: true, force: true }) };
}

test('bootstrap --dry-run 只预览，不写任何文件', (t) => {
  const ctx = makeHome();
  t.after(ctx.cleanup);
  const res = ctx.run(['--dry-run']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /\[dry-run\]/);
  assert.equal(ctx.config().plugins.enabledPlugins['auto-approve@beyondstand-zcode-plugins'], undefined);
  assert.equal(fs.existsSync(path.join(ctx.cli, 'plugins', 'cache')), false);
  assert.equal(fs.existsSync(path.join(ctx.home, 'backup')), false);
});

test('bootstrap 安装并启用插件：cache/marketplaces/registry/config + 备份 + 幂等', (t) => {
  const ctx = makeHome();
  t.after(ctx.cleanup);
  const res = ctx.run();
  assert.equal(res.status, 0, res.stderr);
  const id = `auto-approve@${REPO_MARKET.name}`;
  assert.equal(ctx.config().plugins.enabledPlugins[id], true);
  assert.equal(ctx.config().plugins.enabledPlugins['other@m'], true, '保留已有配置');

  const rec = ctx.installed().plugins.find((p) => p.id === id);
  assert.ok(rec);
  assert.equal(rec.version, REPO_PLUGIN.version);
  assert.equal(rec.marketplace, REPO_MARKET.name);
  assert.equal(fs.existsSync(path.join(rec.installPath, 'hooks', 'hooks.json')), true);
  assert.equal(fs.existsSync(path.join(rec.installPath, 'scripts', 'doctor.mjs')), true);
  assert.equal(fs.existsSync(path.join(rec.installPath, 'scripts', 'allow-webfetch.mjs')), true);

  const mk = ctx.known().marketplaces.find((m) => m.id === REPO_MARKET.name);
  assert.ok(mk);
  assert.deepEqual(mk.source, { source: 'github', repo: 'Beyondstand/zcode-auto-approve' });
  const mkDir = path.join(ctx.cli, 'plugins', 'marketplaces', REPO_MARKET.name);
  assert.equal(fs.existsSync(path.join(mkDir, 'marketplace.json')), true);
  assert.equal(fs.existsSync(path.join(mkDir, 'auto-approve', 'hooks', 'hooks.json')), true);

  const backups = fs.readdirSync(path.join(ctx.home, 'backup'));
  assert.ok(backups.some((b) => b.startsWith('bootstrap-')));
  const bdir = path.join(ctx.home, 'backup', backups[0]);
  assert.equal(fs.existsSync(path.join(bdir, 'config.json')), true);
  assert.equal(fs.existsSync(path.join(bdir, 'installed_plugins.json')), true);
  assert.equal(fs.existsSync(path.join(bdir, 'known_marketplaces.json')), true);

  // 幂等：再次运行不新增重复记录，保留 installedAt
  const firstInstalledAt = rec.installedAt;
  const res2 = ctx.run();
  assert.equal(res2.status, 0, res2.stderr);
  const matches = ctx.installed().plugins.filter((p) => p.id === id);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].installedAt, firstInstalledAt);
  assert.equal(ctx.installed().plugins.length, 1);
  assert.equal(ctx.known().marketplaces.filter((m) => m.id === REPO_MARKET.name).length, 1);
});

test('bootstrap 在缺少 ZCode 配置时报错退出', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-approve-bootstrap-empty-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const res = spawnSync(process.execPath, [BOOTSTRAP], {
    encoding: 'utf8',
    env: { ...process.env, ZCODE_HOME: home },
  });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /未找到 ZCode 配置/);
});

test('bootstrap 检测到其他已启用 auto-approve 时中止且不写文件', (t) => {
  const ctx = makeHome({ initialConfig: { plugins: { enabledPlugins: { 'auto-approve@old': true } } } });
  t.after(ctx.cleanup);
  const res = ctx.run();
  assert.equal(res.status, 1);
  assert.match(res.stderr, /检测到其他已启用的 auto-approve/);
  assert.equal(ctx.config().plugins.enabledPlugins['auto-approve@beyondstand-zcode-plugins'], undefined);
  assert.equal(fs.existsSync(path.join(ctx.cli, 'plugins', 'cache')), false);
  assert.equal(fs.existsSync(path.join(ctx.home, 'backup')), false);
});

test('bootstrap --dry-run 遇其他启用插件或 plugins.enabled=false 返回非 0 且不写文件', (t) => {
  const a = makeHome({ initialConfig: { plugins: { enabledPlugins: { 'auto-approve@old': true } } } });
  t.after(a.cleanup);
  const ra = a.run(['--dry-run']);
  assert.equal(ra.status, 2);
  assert.match(ra.stdout, /检测到其他已启用的 auto-approve/);
  assert.equal(fs.existsSync(path.join(a.cli, 'plugins', 'cache')), false);

  const b = makeHome({ initialConfig: { plugins: { enabled: false, enabledPlugins: {} } } });
  t.after(b.cleanup);
  const rb = b.run(['--dry-run']);
  assert.equal(rb.status, 2);
  assert.match(rb.stdout, /plugins.enabled=false/);
  assert.equal(fs.existsSync(path.join(b.cli, 'plugins', 'cache')), false);
});
