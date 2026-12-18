#!/usr/bin/env node
// ZCode WebFetch 全量放行脚本（auto-approve 插件随附）
//
// 为什么需要它：
//   1. 子代理会话（sess_subagent_*）不执行 PreToolUse / PermissionRequest hook，
//      auto-approve 的自动 allow 管不到子代理；
//   2. build 模式下 WebFetch 每次都要人工授权；
//   3. ZCode 界面里的「始终允许本项目」只保存「toolName + 具体 URL」的规则，
//      所以每访问一个新网址仍会弹窗。
// 本脚本向 ~/.zcode/cli/db/db.sqlite 的 local_setting 表写入一条
//   { "toolName": "WebFetch" }   （无 ruleContent = 匹配任意 URL）
// 项目级规则，主代理与子代理同时生效，立即生效、无需重启。
//
// 用法：
//   node allow-webfetch.mjs                 # 为当前所在工作区项目添加规则
//   node allow-webfetch.mjs --project <id>  # 指定项目 scope_id
//   node allow-webfetch.mjs --all           # 为所有已有权限规则的项目添加
//   node allow-webfetch.mjs --dry-run       # 只检查不写入
//   ZCODE_DB_PATH=/path/to/db.sqlite node allow-webfetch.mjs  # 测试用
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const DB_PATH =
  process.env.ZCODE_DB_PATH ||
  path.join(os.homedir(), '.zcode', 'cli', 'db', 'db.sqlite');
const BACKUP_DIR = process.env.ZCODE_BACKUP_DIR || path.join(os.homedir(), '.zcode', 'backup');
const RULE = { toolName: 'WebFetch' };
const RULESET_WHERE =
  "where scope='project' and scope_id=? and namespace='permission' and key='ruleset'";

function printHelp() {
  console.log(`用法: node allow-webfetch.mjs [选项]

为 ZCode 项目权限规则集添加「WebFetch 全量放行」规则（无 ruleContent，匹配任意 URL）。
主代理与子代理同时生效，立即生效，无需重启。

选项:
  --project <id>    指定项目 scope_id（默认按当前工作区推断）
  --all             为所有已有权限规则的项目添加
  --dry-run         只检查不写入
  -h, --help        显示本帮助

环境变量:
  ZCODE_DB_PATH     覆盖数据库路径（默认 ~/.zcode/cli/db/db.sqlite）
  ZCODE_BACKUP_DIR  覆盖备份目录（默认 ~/.zcode/backup）`);
}

function parseArgs(argv) {
  const opts = { project: null, all: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--all') opts.all = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--project') {
      opts.project = argv[++i] || null;
      if (!opts.project) {
        console.error('--project 需要提供 scope_id');
        process.exit(2);
      }
    } else if (a === '--help' || a === '-h') {
      printHelp();
      process.exit(0);
    } else {
      console.error(`未知参数: ${a}`);
      printHelp();
      process.exit(2);
    }
  }
  return opts;
}

function normPath(p) {
  return path.resolve(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function resolveProjectIds(db, opts) {
  if (opts.project) return [opts.project];
  if (opts.all) {
    const rows = db
      .prepare(
        "select distinct scope_id from local_setting where scope='project' and namespace='permission' and key='ruleset'",
      )
      .all();
    return rows.map((r) => r.scope_id).filter(Boolean).sort();
  }
  const cwd = normPath(process.cwd());
  let rows = [];
  try {
    rows = db
      .prepare('select project_id, directory from session where directory is not null order by time_updated desc limit 2000')
      .all();
  } catch {
    /* 表不存在时走路径推导兜底 */
  }
  let best = null;
  let bestLen = -1;
  for (const r of rows) {
    if (!r.project_id || !r.directory) continue;
    const d = normPath(r.directory);
    if (cwd === d || cwd.startsWith(d + '/')) {
      if (d.length > bestLen) {
        best = r.project_id;
        bestLen = d.length;
      }
    }
  }
  if (best) return [best];
  // 兜底：由 cwd 推导 projectID 形态（C:\Users\... -> proj_c-users-...）
  const slug = cwd.replace(/^([a-z]):\//i, '$1-').replace(/\//g, '-');
  return ['proj_' + slug];
}

function loadPlan(db, projectId) {
  const row = db.prepare(`select value from local_setting ${RULESET_WHERE}`).get(projectId);
  let ruleset = { version: 1, allow: [] };
  if (row) {
    try {
      ruleset = JSON.parse(row.value);
    } catch {
      return { projectId, status: 'error', reason: '现有 ruleset 不是合法 JSON，跳过以免破坏' };
    }
    if (!ruleset || typeof ruleset !== 'object') ruleset = { version: 1, allow: [] };
    if (!Array.isArray(ruleset.allow)) ruleset.allow = [];
  }
  const hasBlanket = ruleset.allow.some(
    (r) => r && r.toolName === 'WebFetch' && !r.ruleContent,
  );
  if (hasBlanket) return { projectId, status: 'exists' };
  const next = { ...ruleset, allow: [RULE, ...ruleset.allow] };
  return {
    projectId,
    status: 'add',
    hadRow: Boolean(row),
    oldValue: row ? row.value : null,
    nextValue: JSON.stringify(next),
  };
}

let DatabaseSync;
try {
  ({ DatabaseSync } = await import('node:sqlite'));
} catch (e) {
  console.error(`需要 Node.js >= 22.5（内置 node:sqlite）: ${e.message}`);
  process.exit(1);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(DB_PATH)) {
    console.error(`找不到 ZCode 数据库: ${DB_PATH}`);
    process.exit(1);
  }
  const db = new DatabaseSync(DB_PATH);
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    const targets = resolveProjectIds(db, opts);
    if (targets.length === 0) {
      console.log('没有找到可处理的项目权限规则集。');
      return;
    }
    const plans = targets.map((id) => loadPlan(db, id));
    for (const p of plans) {
      if (p.status === 'exists') console.log(`[已存在] ${p.projectId} 已含 WebFetch 全量放行规则`);
      else if (p.status === 'error') console.log(`[跳过] ${p.projectId}: ${p.reason}`);
      else if (opts.dryRun) console.log(`[将添加] ${p.projectId}（dry-run，不写入）`);
      else console.log(`[将添加] ${p.projectId}`);
    }
    const toAdd = plans.filter((p) => p.status === 'add');
    if (toAdd.length === 0 || opts.dryRun) return;

    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(BACKUP_DIR, `webfetch-blanket-backup-${stamp}.json`);
    fs.writeFileSync(
      backupPath,
      JSON.stringify(
        {
          dbPath: DB_PATH,
          createdAt: new Date().toISOString(),
          rule: RULE,
          rows: toAdd.map((p) => ({
            scope_id: p.projectId,
            existed: p.hadRow,
            oldValue: p.oldValue,
          })),
        },
        null,
        2,
      ),
      'utf8',
    );

    const now = Date.now();
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const p of toAdd) {
        if (p.hadRow) {
          db.prepare(`update local_setting set value=?, time_updated=? ${RULESET_WHERE}`).run(
            p.nextValue,
            now,
            p.projectId,
          );
        } else {
          db.prepare(
            "insert into local_setting (scope, scope_id, namespace, key, value, schema_version, time_created, time_updated) values ('project', ?, 'permission', 'ruleset', ?, 1, ?, ?)",
          ).run(p.projectId, p.nextValue, now, now);
        }
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    for (const p of toAdd) console.log(`[已添加] ${p.projectId}`);
    console.log(`备份已写入: ${backupPath}`);
    console.log('规则立即生效，无需重启；主代理与子代理的 WebFetch 都将全量放行。');
  } finally {
    db.close();
  }
}

try {
  main();
} catch (e) {
  console.error(`失败: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
