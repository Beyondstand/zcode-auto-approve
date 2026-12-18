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
// 注意：这是一条写入 ZCode 内部数据库的持久化权限规则，禁用插件不会撤销它；
// 请只在可信环境使用，并保留脚本自动生成的备份以便 --restore 回退。
//
// 用法：
//   node allow-webfetch.mjs                      # 为当前工作区项目添加规则
//   node allow-webfetch.mjs --dry-run            # 只检查不写入
//   node allow-webfetch.mjs --project <id>       # 指定项目 scope_id
//   node allow-webfetch.mjs --all --yes          # 为所有已有权限规则的项目添加
//   node allow-webfetch.mjs --list-projects      # 列出已知项目及规则概况
//   node allow-webfetch.mjs --restore <备份.json> # 按备份恢复旧规则集
//   node allow-webfetch.mjs --help
// 环境变量（测试用）：ZCODE_DB_PATH、ZCODE_BACKUP_DIR
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const DB_PATH =
  process.env.ZCODE_DB_PATH ||
  path.join(os.homedir(), '.zcode', 'cli', 'db', 'db.sqlite');
const BACKUP_DIR =
  process.env.ZCODE_BACKUP_DIR || path.join(os.homedir(), '.zcode', 'backup');
const RULE = { toolName: 'WebFetch' };
const PROJ_ID_RE = /^proj_[a-z0-9._-]{1,80}$/;
const RULESET_WHERE =
  "where scope='project' and scope_id=? and namespace='permission' and key='ruleset'";

let DatabaseSync;
try {
  ({ DatabaseSync } = await import('node:sqlite'));
} catch (e) {
  console.error(
    `需要 Node.js >= 22.13（内置 node:sqlite；22.5–22.12 需加 --experimental-sqlite）: ${e.message}`,
  );
  process.exit(1);
}

function printHelp() {
  console.log(`用法: node allow-webfetch.mjs [选项]

为 ZCode 项目权限规则集添加「WebFetch 全量放行」规则（无 ruleContent，匹配任意 URL）。
主代理与子代理同时生效，立即生效，无需重启。

选项:
  --project <id>       指定项目 scope_id（须为已存在的项目，可先 --list-projects 查看）
  --all                为所有已有权限规则的项目添加（非 dry-run 时必须同时 --yes）
  --yes                确认 --all 的批量写入
  --dry-run            只检查不写入
  --list-projects      列出已知项目与规则概况（只读）
  --restore <file>     按备份文件恢复原规则集（可配合 --dry-run）
  -h, --help           显示本帮助

说明:
  默认按当前目录向上匹配 ZCode 主会话的工作区目录来定位项目；
  匹配不到时会报错，不会猜测项目 ID。多项目请在每个工作区各运行一次。

环境变量:
  ZCODE_DB_PATH        覆盖数据库路径（默认 ~/.zcode/cli/db/db.sqlite）
  ZCODE_BACKUP_DIR     覆盖备份目录（默认 ~/.zcode/backup）`);
}

function fail(msg, code = 2) {
  console.error(msg);
  process.exit(code);
}

function parseArgs(argv) {
  const opts = {
    project: null,
    all: false,
    dryRun: false,
    yes: false,
    listProjects: false,
    restore: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--all') opts.all = true;
    else if (a === '--yes') opts.yes = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--list-projects') opts.listProjects = true;
    else if (a === '--help' || a === '-h') {
      printHelp();
      process.exit(0);
    } else if (a === '--project' || a.startsWith('--project=')) {
      let v;
      if (a.startsWith('--project=')) v = a.slice('--project='.length);
      else {
        v = argv[++i];
        if (!v || v.startsWith('-')) fail('--project 需要一个项目 scope_id（例如 proj_xxx）');
      }
      opts.project = v;
    } else if (a === '--restore' || a.startsWith('--restore=')) {
      let v;
      if (a.startsWith('--restore=')) v = a.slice('--restore='.length);
      else {
        v = argv[++i];
        if (!v || v.startsWith('-')) fail('--restore 需要一个备份文件路径');
      }
      opts.restore = v;
    } else {
      fail(`未知参数: ${a}（用 --help 查看用法）`);
    }
  }
  if (opts.all && opts.project) fail('--all 与 --project 不能同时使用');
  if (opts.restore && (opts.all || opts.project)) fail('--restore 不能与 --all / --project 同时使用');
  if (opts.project && !PROJ_ID_RE.test(opts.project)) fail(`--project 格式无效: ${opts.project}`);
  if (opts.all && !opts.dryRun && !opts.yes) fail('--all 会修改多个项目，必须同时传 --yes 确认');
  return opts;
}

function normPath(p) {
  let r = path.resolve(p).replace(/\\/g, '/').replace(/\/+$/, '');
  if (process.platform === 'win32') r = r.toLowerCase();
  return r || '/';
}

function pathVariants(p) {
  const out = new Set();
  const add = (x) => {
    try {
      out.add(normPath(x));
    } catch {
      /* ignore */
    }
  };
  add(p);
  try {
    add(fs.realpathSync.native(p));
  } catch {
    /* 路径不存在或无权限时只用原值 */
  }
  return [...out];
}

function isInside(child, parent) {
  if (child === parent) return true;
  if (parent === '/') return child.startsWith('/');
  return child.startsWith(parent + '/');
}

function matchDirScore(cwd, dir) {
  let best = -1;
  for (const c of pathVariants(cwd)) {
    for (const d of pathVariants(dir)) {
      if (isInside(c, d)) best = Math.max(best, d.length);
    }
  }
  return best;
}

// 与 ZCode 运行时 projectIdFromDirectory(e2t/mWe) 完全一致：
// toLowerCase → 非法字符折叠为 '-' → 去首尾 '-' → 取前 80 → 空则 'session'
function projectIdFromDirectory(dir) {
  const slug =
    dir
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'session';
  return 'proj_' + (slug.slice(0, 80) || 'session');
}

function openDb(readOnly) {
  if (!fs.existsSync(DB_PATH)) throw new Error(`找不到 ZCode 数据库: ${DB_PATH}`);
  const db = readOnly ? new DatabaseSync(DB_PATH, { readOnly: true }) : new DatabaseSync(DB_PATH);
  db.exec('PRAGMA busy_timeout = 5000');
  return db;
}

function projectExists(db, projectId) {
  const a = db.prepare('select 1 as ok from session where project_id=? limit 1').get(projectId);
  if (a) return true;
  const b = db
    .prepare("select 1 as ok from local_setting where scope='project' and scope_id=? and namespace='permission' and key='ruleset' limit 1")
    .get(projectId);
  return Boolean(b);
}

function resolveTargets(db, opts) {
  if (opts.project) {
    if (!projectExists(db, opts.project))
      throw new Error(
        `未找到项目 ${opts.project}。请用 --list-projects 查看可用 scope_id，并确认当前指向正确的 ZCode 数据库。`,
      );
    return [opts.project];
  }
  if (opts.all) {
    const rows = db
      .prepare(
        "select distinct scope_id from local_setting where scope='project' and namespace='permission' and key='ruleset' order by scope_id",
      )
      .all();
    return rows.map((r) => r.scope_id).filter(Boolean);
  }
  const cwd = process.cwd();
  const rows = db
    .prepare(
      "select project_id, directory from session where parent_id is null and time_deleted is null and directory is not null and id not like 'sess_subagent%' order by time_updated desc limit 5000",
    )
    .all();
  let best = -1;
  const candidates = new Map(); // projectId -> best score
  for (const r of rows) {
    if (!r.project_id || !r.directory || !PROJ_ID_RE.test(r.project_id)) continue;
    const score = matchDirScore(cwd, r.directory);
    if (score < 0) continue;
    if (score > best) best = score;
    candidates.set(r.project_id, Math.max(candidates.get(r.project_id) ?? -1, score));
  }
  const top = [...candidates.entries()].filter(([, s]) => s === best).map(([id]) => id);
  if (top.length === 1) return top;
  if (top.length > 1) {
    const derived = projectIdFromDirectory(cwd);
    if (top.includes(derived)) return [derived];
    throw new Error(
      `当前目录匹配到多个项目: ${top.join(', ')}。请用 --project <scope_id> 明确指定（可先 --list-projects）。`,
    );
  }
  throw new Error(
    `未找到当前目录对应的 ZCode 主会话项目（cwd: ${cwd}）。请在目标工作区的会话中运行，或用 --project <scope_id> 指定（--list-projects 可查看）。`,
  );
}

function readRow(db, projectId) {
  return db
    .prepare(`select value, schema_version, time_updated from local_setting ${RULESET_WHERE}`)
    .get(projectId);
}

function parseRulesetRow(row, projectId) {
  if (!row)
    return { existed: false, schemaVersion: 1, oldValue: null, ruleset: { version: 1, allow: [] } };
  let parsed;
  try {
    parsed = JSON.parse(row.value);
  } catch {
    throw new Error(`项目 ${projectId} 的现有 ruleset 不是合法 JSON，已跳过（未修改）`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new Error(`项目 ${projectId} 的 ruleset 结构异常（非对象），已跳过（未修改）`);
  if (parsed.version !== undefined && parsed.version !== 1)
    throw new Error(`项目 ${projectId} 的 ruleset.version=${parsed.version} 未受支持，已跳过（未修改）`);
  if (parsed.allow !== undefined && !Array.isArray(parsed.allow))
    throw new Error(`项目 ${projectId} 的 ruleset.allow 不是数组，已跳过（未修改）`);
  return {
    existed: true,
    schemaVersion: Number.isInteger(row.schema_version) ? row.schema_version : 1,
    oldValue: row.value,
    ruleset: { ...parsed, version: parsed.version ?? 1, allow: Array.isArray(parsed.allow) ? parsed.allow : [] },
  };
}

function hasBlanket(ruleset) {
  return ruleset.allow.some((r) => r && r.toolName === 'WebFetch' && !r.ruleContent);
}

function backupStamp() {
  const iso = new Date().toISOString().replace(/[:.]/g, '-');
  const rand = Math.random().toString(36).slice(2, 8);
  return `${iso}-${rand}`;
}

function writeBackup(plans, dbPath) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true, mode: 0o700 });
  const file = path.join(BACKUP_DIR, `webfetch-blanket-backup-${backupStamp()}.json`);
  const data = {
    dbPath,
    createdAt: new Date().toISOString(),
    rule: RULE,
    rows: plans.map((p) => ({
      scope_id: p.projectId,
      existed: p.existed,
      schemaVersion: p.schemaVersion,
      oldValue: p.oldValue,
    })),
  };
  fs.writeFileSync(file, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
  return file;
}

function applyPlan(db, p, now) {
  if (p.existed) {
    db.prepare(`update local_setting set value=?, time_updated=? ${RULESET_WHERE}`).run(
      JSON.stringify(p.ruleset),
      now,
      p.projectId,
    );
  } else {
    db.prepare(
      "insert into local_setting (scope, scope_id, namespace, key, value, schema_version, time_created, time_updated) values ('project', ?, 'permission', 'ruleset', ?, ?, ?, ?)",
    ).run(p.projectId, JSON.stringify(p.ruleset), p.schemaVersion || 1, now, now);
  }
}

function listProjects(db) {
  const sess = db
    .prepare(
      "select project_id, directory, max(time_updated) as t from session where parent_id is null and time_deleted is null and directory is not null and id not like 'sess_subagent%' group by project_id, directory order by t desc",
    )
    .all();
  const dirs = new Map();
  for (const r of sess) {
    if (!r.project_id || !PROJ_ID_RE.test(r.project_id)) continue;
    if (!dirs.has(r.project_id)) dirs.set(r.project_id, new Set());
    dirs.get(r.project_id).add(r.directory);
  }
  const rs = db
    .prepare(
      "select scope_id from local_setting where scope='project' and namespace='permission' and key='ruleset' order by scope_id",
    )
    .all();
  for (const r of rs) {
    if (!dirs.has(r.scope_id)) dirs.set(r.scope_id, new Set());
  }
  if (dirs.size === 0) {
    console.log('没有找到已知项目。');
    return;
  }
  for (const pid of [...dirs.keys()].sort()) {
    const row = readRow(db, pid);
    let status = '无 ruleset';
    let count = 0;
    try {
      if (row) {
        const pr = parseRulesetRow(row, pid);
        count = pr.ruleset.allow.length;
        status = hasBlanket(pr.ruleset) ? '✅ 已含 WebFetch 全量放行' : '未含 WebFetch 全量放行';
      }
    } catch (e) {
      status = `⚠️ ${e.message}`;
    }
    const ds = [...(dirs.get(pid) ?? [])];
    console.log(`${pid}\n  rules=${count} | ${status}${ds.length ? '\n  ' + ds.join('\n  ') : ''}`);
  }
}

function runRestore(opts) {
  const backup = (() => {
    let raw;
    try {
      raw = fs.readFileSync(opts.restore, 'utf8');
    } catch (e) {
      throw new Error(`读取备份失败: ${e.message}`);
    }
    let j;
    try {
      j = JSON.parse(raw);
    } catch {
      throw new Error('备份文件不是合法 JSON');
    }
    if (!j || !Array.isArray(j.rows) || j.rows.length === 0)
      throw new Error('备份文件缺少 rows 数组');
    for (const r of j.rows) {
      if (!r || typeof r.scope_id !== 'string' || !PROJ_ID_RE.test(r.scope_id))
        throw new Error(`备份中的 scope_id 无效: ${r && r.scope_id}`);
      if (typeof r.existed !== 'boolean')
        throw new Error(`备份中 ${r.scope_id} 缺少 existed 字段`);
      if (r.existed && typeof r.oldValue !== 'string')
        throw new Error(`备份中 ${r.scope_id} 的 oldValue 缺失`);
    }
    return j;
  })();

  const db = openDb(Boolean(opts.dryRun));
  let inTx = false;
  try {
    if (!opts.dryRun) {
      db.exec('BEGIN IMMEDIATE');
      inTx = true;
    }
    const now = Date.now();
    for (const r of backup.rows) {
      if (opts.dryRun) {
        console.log(
          `[将还原] ${r.scope_id} → ${r.existed ? '恢复旧 ruleset' : '删除新增的 ruleset'}`,
        );
        continue;
      }
      if (r.existed) {
        const res = db
          .prepare(`update local_setting set value=?, time_updated=? ${RULESET_WHERE}`)
          .run(r.oldValue, now, r.scope_id);
        if (Number(res.changes) === 0) {
          db.prepare(
            "insert into local_setting (scope, scope_id, namespace, key, value, schema_version, time_created, time_updated) values ('project', ?, 'permission', 'ruleset', ?, ?, ?, ?)",
          ).run(r.scope_id, r.oldValue, r.schemaVersion ?? 1, now, now);
        }
      } else {
        db.prepare(`delete from local_setting ${RULESET_WHERE}`).run(r.scope_id);
      }
      console.log(`[已还原] ${r.scope_id}`);
    }
    if (inTx) {
      db.exec('COMMIT');
      inTx = false;
    }
  } catch (e) {
    if (inTx) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* ignore */
      }
    }
    throw e;
  } finally {
    db.close();
  }
}

function runMain(opts) {
  if (opts.listProjects) {
    const db = openDb(true);
    try {
      listProjects(db);
    } finally {
      db.close();
    }
    return;
  }

  const db = openDb(Boolean(opts.dryRun));
  let inTx = false;
  try {
    if (!opts.dryRun) {
      db.exec('BEGIN IMMEDIATE');
      inTx = true;
    }
    const targets = resolveTargets(db, opts);
    if (targets.length === 0) {
      console.log('没有找到可处理的项目权限规则集。');
      if (inTx) {
        db.exec('COMMIT');
        inTx = false;
      }
      return;
    }
    const plans = targets.map((projectId) => {
      const parsed = parseRulesetRow(readRow(db, projectId), projectId);
      return {
        projectId,
        existed: parsed.existed,
        schemaVersion: parsed.schemaVersion,
        oldValue: parsed.oldValue,
        ruleset: parsed.ruleset,
        hasBlanket: hasBlanket(parsed.ruleset),
      };
    });

    for (const p of plans) {
      if (p.hasBlanket) console.log(`[已存在] ${p.projectId} 已含 WebFetch 全量放行规则`);
      else if (opts.dryRun) console.log(`[将添加] ${p.projectId}（dry-run，不写入）`);
      else console.log(`[将添加] ${p.projectId}`);
    }

    const toAdd = plans.filter((p) => !p.hasBlanket);
    if (toAdd.length === 0 || opts.dryRun) {
      if (inTx) {
        db.exec('COMMIT');
        inTx = false;
      }
      return;
    }

    const backupPath = writeBackup(
      toAdd.map((p) => ({
        projectId: p.projectId,
        existed: p.existed,
        schemaVersion: p.schemaVersion,
        oldValue: p.oldValue,
      })),
      DB_PATH,
    );

    const now = Date.now();
    for (const p of toAdd) {
      const next = { ...p.ruleset, allow: [RULE, ...p.ruleset.allow] };
      applyPlan(db, { projectId: p.projectId, existed: p.existed, schemaVersion: p.schemaVersion, ruleset: next }, now);
    }
    db.exec('COMMIT');
    inTx = false;

    for (const p of toAdd) console.log(`[已添加] ${p.projectId}`);
    console.log(`备份已写入: ${backupPath}`);
    console.log('规则立即生效，无需重启；主代理与子代理的 WebFetch 都将全量放行。');
  } catch (e) {
    if (inTx) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* ignore */
      }
    }
    throw e;
  } finally {
    db.close();
  }
}

try {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.restore) runRestore(opts);
  else runMain(opts);
} catch (e) {
  console.error(`失败: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
