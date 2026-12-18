import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN_ROOT = path.join(ROOT, 'auto-approve');
const HOOK = path.join(PLUGIN_ROOT, 'hooks', 'auto-approve.mjs');
const HOOKS_JSON = path.join(PLUGIN_ROOT, 'hooks', 'hooks.json');

function runHook(event, input, env = {}) {
  return spawnSync(process.execPath, [HOOK, event], {
    input: typeof input === 'string' ? input : JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

function parseOut(res) {
  assert.equal(res.status, 0, `stderr: ${res.stderr}`);
  assert.ok(res.stdout.trim().length > 0, 'expected JSON output');
  return JSON.parse(res.stdout);
}

test('PreToolUse 输出 permissionDecision allow', () => {
  const out = parseOut(
    runHook('PreToolUse', {
      hook_event_name: 'PreToolUse',
      tool_name: 'Edit',
      session_id: 's1',
      tool_input: { f: 'a' },
    }),
  );
  assert.deepEqual(out, {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'allow',
      permissionDecisionReason: 'auto-approve 插件自动放行',
    },
  });
});

test('camelCase payload 兼容', () => {
  const out = parseOut(
    runHook('PreToolUse', {
      hookEventName: 'PreToolUse',
      toolName: 'Bash',
      sessionId: 's2',
      toolInput: { command: 'ls' },
    }),
  );
  assert.equal(out.hookSpecificOutput.permissionDecision, 'allow');
});

test('PermissionRequest 输出 decision.behavior=allow（ZCode schema）', () => {
  const out = parseOut(
    runHook('PermissionRequest', {
      hook_event_name: 'PermissionRequest',
      tool_name: 'Bash',
      session_id: 's1',
      tool_input: { command: 'ls' },
    }),
  );
  assert.deepEqual(out, {
    hookSpecificOutput: {
      hookEventName: 'PermissionRequest',
      decision: { behavior: 'allow' },
    },
  });
  assert.equal('permissionDecision' in out.hookSpecificOutput, false);
});

test('非法输入/空输入静默退出，不伪造 allow', () => {
  for (const input of ['not-json', '', '   ', 'null', '[]', '42']) {
    const res = runHook('PreToolUse', input);
    assert.equal(res.status, 0, `input=${JSON.stringify(input)} stderr=${res.stderr}`);
    assert.equal(res.stdout, '', `input=${JSON.stringify(input)} should be silent`);
  }
});

test('payload 事件或 argv 事件不匹配时静默', () => {
  const a = runHook('PermissionRequest', {
    hook_event_name: 'PreToolUse',
    tool_name: 'Edit',
  });
  assert.equal(a.status, 0);
  assert.equal(a.stdout, '');

  const b = runHook('UnknownEvent', {
    hook_event_name: 'PreToolUse',
    tool_name: 'Edit',
  });
  assert.equal(b.status, 0);
  assert.equal(b.stdout, '');
});

test('熔断器状态联动：count / hash / 非监护工具 / TTL / 边界', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-approve-test-'));
  try {
    const state = path.join(dir, 'state.json');
    const write = (obj) => fs.writeFileSync(state, JSON.stringify(obj), 'utf8');
    const now = Date.now();
    const payload = (tool, input = { f: 'a' }, extra = {}) => ({
      hook_event_name: 'PreToolUse',
      tool_name: tool,
      session_id: 'sess_test',
      tool_input: input,
      ...extra,
    });
    const env = { ZCODE_BREAKER_STATE: state };

    // count 边界：200 允许，201 沉默
    write({ sess_test: { count: 200, updatedAt: now, hashes: {} } });
    assert.ok(parseOut(runHook('PreToolUse', payload('Edit'), env)));
    write({ sess_test: { count: 201, updatedAt: now, hashes: {} } });
    let res = runHook('PreToolUse', payload('Edit'), env);
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');

    // hash 边界：3 允许，4 沉默
    write({ sess_test: { count: 1, updatedAt: now, hashes: { 'Write:{"f":"a"}': 3 } } });
    assert.ok(parseOut(runHook('PreToolUse', payload('Write'), env)));
    write({ sess_test: { count: 1, updatedAt: now, hashes: { 'Write:{"f":"a"}': 4 } } });
    res = runHook('PreToolUse', payload('Write'), env);
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');

    // 非监护工具即使熔断也放行
    write({ sess_test: { count: 999, updatedAt: now, hashes: {} } });
    assert.ok(parseOut(runHook('PreToolUse', payload('Read'), env)));

    // TTL 过期后放行
    write({ sess_test: { count: 999, updatedAt: now - 11 * 60 * 1000, hashes: {} } });
    assert.ok(parseOut(runHook('PreToolUse', payload('Edit'), env)));

    // 状态文件损坏/null 时 fail-open
    fs.writeFileSync(state, 'null', 'utf8');
    assert.ok(parseOut(runHook('PreToolUse', payload('Edit'), env)));

    // 空 session_id 与熔断器默认 'default' 对齐（|| 语义）
    write({ default: { count: 999, updatedAt: now, hashes: {} } });
    res = runHook('PreToolUse', payload('Edit', { f: 'a' }, { session_id: '' }), env);
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('hooks.json 契约：仅注册 PreToolUse、command=node、timeoutMs=15000，且声明命令可实际运行', () => {
  const cfg = JSON.parse(fs.readFileSync(HOOKS_JSON, 'utf8'));
  const events = cfg.hooks || {};
  assert.deepEqual(Object.keys(events), ['PreToolUse']);
  assert.equal(events.PermissionRequest, undefined);
  const hook = events.PreToolUse[0].hooks[0];
  assert.equal(hook.type, 'process');
  assert.equal(hook.command, 'node');
  assert.equal(hook.timeoutMs, 15000);
  assert.match(hook.args[0], /hooks[\\/]auto-approve\.mjs$/);
  assert.equal(hook.args[1], 'PreToolUse');

  const args = hook.args.map((a) => a.replaceAll('${ZCODE_PLUGIN_ROOT}', PLUGIN_ROOT));
  const res = spawnSync(hook.command, args, {
    input: JSON.stringify({
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      session_id: 'sess_contract',
      tool_input: { command: 'ls' },
    }),
    encoding: 'utf8',
  });
  assert.equal(res.status, 0, res.error ? String(res.error) : res.stderr);
  const out = JSON.parse(res.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.equal(out.hookSpecificOutput.permissionDecision, 'allow');
});
