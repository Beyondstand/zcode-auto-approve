#!/usr/bin/env node
// ZCode auto-approve 只读诊断（doctor）
// 检查：Node 版本、插件启用与安装文件、hook 命令可执行性、当前项目 WebFetch 规则、
// toolConcurrency.maxConcurrency、熔断器状态文件。
// 本脚本只读：不修改配置 / 数据库 / 备份，不执行会写状态的 hook。
//
// 用法：
//   node doctor.mjs            # 人类可读输出
//   node doctor.mjs --json     # 机器可读 JSON
// 环境变量（测试用）：
//   ZCODE_HOME        默认 ~/.zcode
//   ZCODE_DB_PATH     覆盖数据库路径
//   ZCODE_BREAKER_STATE 覆盖熔断状态文件路径
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ZCODE_HOME = process.env.ZCODE_HOME || path.join(os.homedir(), '.zcode');
const CLI_CONFIG = path.join(ZCODE_HOME, 'cli', 'config.json');
const INSTALLED = path.join(ZCODE_HOME, 'cli', 'plugins', 'installed_plugins.json');
const DB_PATH = process.env.ZCODE_DB_PATH || path.join(ZCODE_HOME, 'cli', 'db', 'db.sqlite');
const BREAKER_STATE =
  process.env.ZCODE_BREAKER_STATE ||
  path.join(os.homedir(), '.zcode', 'hooks', '.circuit-state.json');
const MIN_PLUGIN_VERSION = '0.1.8';

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function cmpVersion(a, b) {
  const pa = String(a)
    .replace(/^v/i, '')
    .split('.')
    .map((x) => parseInt(x, 10) || 0);
  const pb = String(b)
    .replace(/^v/i, '')
    .split('.')
    .map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

function commandExists(cmd) {
  if (!cmd || typeof cmd !== 'string') return false;
  if (path.isAbsolute(cmd) || cmd.includes('/') || cmd.includes('\\')) {
    try {
      return fs.statSync(cmd).isFile();
    } catch {
      return false;
    }
  }
  const dirs = String(process.env.PATH || '')
    .split(path.delimiter)
    .filter(Boolean);
  const exts =
    process.platform === 'win32'
      ? String(process.env.PATHEXT || '.EXE;.CMD;.BAT;.COM')
          .split(';')
          .filter(Boolean)
      : [''];
  for (const dir of dirs) {
    for (const ext of exts) {
      try {
        if (fs.statSync(path.join(dir, cmd + ext)).isFile()) return true;
      } catch {
        /* next */
      }
    }
  }
  return false;
}

function display(p) {
  try {
    const home = os.homedir();
    const abs = path.resolve(String(p));
    return abs.toLowerCase().startsWith(home.toLowerCase() + path.sep)
      ? '~' + abs.slice(home.length)
      : abs;
  } catch {
    return String(p);
  }
}

async function diagnostic() {
  const checks = [];
  const info = { cwd: process.cwd() };
  const add = (name, status, detail) => checks.push({ name, status, detail });

  // 1. Node 版本
  if (cmpVersion(process.versions.node, '22.13.0') >= 0) {
    add('node-version', 'ok', `Node ${process.versions.node}`);
  } else {
    add(
      'node-version',
      'fail',
      `Node ${process.versions.node} 低于 22.13；22.5–22.12 需加 --experimental-sqlite`,
    );
  }

  // 2. 配置与启用插件
  let config = null;
  try {
    config = readJson(CLI_CONFIG);
    add('config', 'ok', display(CLI_CONFIG));
  } catch (e) {
    add('config', 'fail', `无法读取 ${display(CLI_CONFIG)}: ${e.message}`);
  }

  const enabledPlugins = config?.plugins?.enabledPlugins ?? {};
  const enabled = Object.entries(enabledPlugins)
    .filter(([id, v]) => id.startsWith('auto-approve@') && v === true)
    .map(([id]) => id);
  if (enabled.length === 0) {
    add('plugin-enabled', 'fail', '未在 config.plugins.enabledPlugins 中找到已启用的 auto-approve@*');
  } else if (enabled.length > 1) {
    add('plugin-enabled', 'fail', `启用了多个 auto-approve 插件: ${enabled.join(', ')}`);
  } else {
    add('plugin-enabled', 'ok', enabled[0]);
    info.pluginId = enabled[0];
  }
  if (config && config.plugins && config.plugins.enabled === false) {
    add('plugins-enabled', 'fail', 'config.plugins.enabled 为 false（插件全局被禁用）');
  }

  // 3. 安装记录、文件与 hook 命令
  let installed = null;
  try {
    installed = readJson(INSTALLED);
    add('installed-plugins', 'ok', display(INSTALLED));
  } catch (e) {
    add('installed-plugins', 'fail', `无法读取 ${display(INSTALLED)}: ${e.message}`);
  }
  for (const id of enabled) {
    const rec = installed?.plugins?.find((p) => p?.id === id);
    if (!rec) {
      add(`plugin:${id}`, 'fail', 'installed_plugins.json 中没有该插件的安装记录');
      continue;
    }
    const installPath = rec.installPath;
    info.installPath = installPath;
    info.version = rec.version;
    if (!installPath || !fs.existsSync(installPath)) {
      add(`plugin:${id}`, 'fail', `installPath 不存在: ${display(installPath || '(空)')}`);
      continue;
    }
    const versionOk = cmpVersion(rec.version || '0', MIN_PLUGIN_VERSION) >= 0;
    add(
      `plugin-version:${id}`,
      versionOk ? 'ok' : 'fail',
      `${rec.version || '?'}（要求 ≥ ${MIN_PLUGIN_VERSION}）${versionOk ? '' : ' — 请在 Plugin Management 更新/重装后重试'}`,
    );
    const required = [
      '.zcode-plugin/plugin.json',
      'hooks/hooks.json',
      'hooks/auto-approve.mjs',
      'scripts/allow-webfetch.mjs',
      'scripts/doctor.mjs',
    ];
    for (const rel of required) {
      const fp = path.join(installPath, rel);
      if (!fs.existsSync(fp)) add(`file:${id}/${rel}`, 'fail', `缺少文件: ${display(fp)}`);
    }
    try {
      const hj = readJson(path.join(installPath, 'hooks', 'hooks.json'));
      const events = hj?.hooks ?? {};
      if (events.PermissionRequest) {
        add(
          `hooks-permission-request:${id}`,
          'warn',
          '注册了 PermissionRequest hook：ZCode 对其结果后写覆盖，可能覆盖前序 deny hook，默认不建议注册',
        );
      }
      let hookCount = 0;
      for (const ev of Object.keys(events)) {
        for (const group of events[ev] || []) {
          for (const h of group?.hooks || []) {
            hookCount++;
            if (h?.command && !commandExists(h.command)) {
              add(
                `hook-command:${id}:${ev}`,
                'fail',
                `command 不可执行: ${h.command}（确认 node 在 PATH 中，或改为 node 绝对路径）`,
              );
            }
            if (typeof h?.timeoutMs === 'number' && h.timeoutMs < 12000) {
              add(`hook-timeout:${id}:${ev}`, 'warn', `timeoutMs=${h.timeoutMs} 偏低，建议 15000`);
            }
          }
        }
      }
      add(`hooks:${id}`, hookCount > 0 ? 'ok' : 'fail', `已注册 ${hookCount} 个 hook`);
    } catch (e) {
      add(`hooks:${id}`, 'fail', `hooks.json 无法解析: ${e.message}`);
    }
  }

  // 4. 并发配置
  const mc = config?.toolConcurrency?.maxConcurrency;
  if (mc === undefined) {
    add('maxConcurrency', 'ok', '未配置（内置默认 10）');
  } else if (typeof mc !== 'number' || !Number.isFinite(mc) || mc <= 0) {
    add('maxConcurrency', 'fail', `值无效: ${JSON.stringify(mc)}`);
  } else {
    add('maxConcurrency', 'ok', `${mc}（控制工具调用并发度，非子代理专用上限）`);
    info.maxConcurrency = mc;
  }

  // 5. 熔断状态
  try {
    const st = readJson(BREAKER_STATE);
    if (st && typeof st === 'object' && !Array.isArray(st)) {
      const sessions = Object.keys(st).length;
      add('breaker-state', 'ok', `状态文件可读（${sessions} 个会话）`);
    } else {
      add('breaker-state', 'warn', '状态文件结构异常（插件将 fail-open）');
    }
  } catch {
    add(
      'breaker-state',
      'warn',
      '未检测到熔断器状态文件（未部署熔断器时插件为无条件放行；仅建议可信环境使用）',
    );
  }

  // 6. 当前项目 WebFetch 规则
  if (!fs.existsSync(DB_PATH)) {
    add('project-rules', 'warn', `未找到数据库: ${display(DB_PATH)}`);
  } else {
    try {
      const sqlite = await import('node:sqlite');
      const af = await import(pathToFileURL(path.join(__dirname, 'allow-webfetch.mjs')).href);
      const db = new sqlite.DatabaseSync(DB_PATH, { readOnly: true });
      try {
        db.exec('PRAGMA busy_timeout = 5000');
        const rows = db
          .prepare(
            `select project_id, directory from session where ${af.MAIN_SESSION_FILTER} and directory is not null order by time_updated desc`,
          )
          .all();
        const cwd = process.cwd();
        let best = -1;
        const cands = new Map();
        for (const r of rows) {
          if (!r.project_id || !r.directory || !af.PROJ_ID_RE.test(r.project_id)) continue;
          const score = af.matchDirScore(cwd, r.directory);
          if (score < 0) continue;
          if (score > best) best = score;
          cands.set(r.project_id, Math.max(cands.get(r.project_id) ?? -1, score));
        }
        const top = [...cands.entries()].filter(([, s]) => s === best).map(([id]) => id);
        if (top.length === 0) {
          add('project-rules', 'warn', `当前目录未匹配到 ZCode 主会话项目: ${display(cwd)}`);
        } else if (top.length > 1) {
          add('project-rules', 'warn', `当前目录匹配到多个项目: ${top.join(', ')}`);
        } else {
          const pid = top[0];
          const row = db
            .prepare(
              "select value, schema_version from local_setting where scope='project' and scope_id=? and namespace='permission' and key='ruleset'",
            )
            .get(pid);
          if (!row) {
            info.projectId = pid;
          info.projectId = pid;
          info.matchedDirs = [...new Set(rows.filter((r) => r.project_id === pid && r.directory).map((r) => r.directory))];
          add('project-rules', 'warn', `${pid} 尚无 ruleset（默认无需开启 WebFetch；如确需见 README「可选：网页全量放行」）`);
          } else {
            const pr = af.parseRulesetRow(row, pid);
            const blanket = af.hasBlanket(pr.ruleset);
            info.projectId = pid;
            info.matchedDirs = [...new Set(rows.filter((r) => r.project_id === pid && r.directory).map((r) => r.directory))];
            info.rules = pr.ruleset.allow.length;
            info.webfetchBlanket = blanket;
            add(
              'project-rules',
              blanket ? 'ok' : 'warn',
              `${pid}: rules=${pr.ruleset.allow.length}, WebFetch 全量放行=${blanket ? '已启用' : '未启用'}`,
            );
          }
        }
      } finally {
        db.close();
      }
    } catch (e) {
      add('project-rules', 'fail', `读取失败: ${e.message}`);
    }
  }

  const ok = checks.every((c) => c.status !== 'fail');
  return { ok, checks, info };
}

export async function runCli(argv = process.argv.slice(2)) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('用法: node doctor.mjs [--json]\n只读诊断 auto-approve 插件与当前项目规则；退出码 0=无失败项，1=存在失败项。');
    return 0;
  }
  const json = argv.includes('--json');
  const res = await diagnostic();
  if (json) process.stdout.write(JSON.stringify(res, null, 2) + '\n');
  else {
    for (const c of res.checks) {
      const mark = c.status === 'ok' ? '✅' : c.status === 'warn' ? '⚠️' : '❌';
      console.log(`${mark} [${c.name}] ${c.detail}`);
    }
    console.log(res.ok ? '\n结论: 必要检查通过（警告项请按提示确认）' : '\n结论: 存在失败项，请按上面 ❌ 项修复');
  }
  return res.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().then((code) => process.exit(code));
}
