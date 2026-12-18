import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'hooks',
  'auto-approve.mjs',
);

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

test('payload 事件与 argv 不一致时静默', () => {
  const res = runHook('PermissionRequest', {
    hook_event_name: 'PreToolUse',
    tool_name: 'Edit',
  });
  assert.equal(res.status, 0);
  assert.equal(res.stdout, '');
});

test('熔断器状态联动：count / hash / 非监护工具', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-approve-test-'));
  try {
    const state = path.join(dir, 'state.json');
    const write = (obj) => fs.writeFileSync(state, JSON.stringify(obj), 'utf8');
    const now = Date.now();
    const payload = (tool, input = { f: 'a' }) => ({
      hook_event_name: 'PreToolUse',
      tool_name: tool,
      session_id: 'sess_test',
      tool_input: input,
    });

    write({ sess_test: { count: 23, updatedAt: now, hashes: {} } });
    assert.ok(parseOut(runHook('PreToolUse', payload('Edit'), { ZCODE_BREAKER_STATE: state })));

    write({ sess_test: { count: 201, updatedAt: now, hashes: {} } });
    let res = runHook('PreToolUse', payload('Edit'), { ZCODE_BREAKER_STATE: state });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');

    write({ sess_test: { count: 1, updatedAt: now, hashes: { 'Write:{"f":"a"}': 4 } } });
    res = runHook('PreToolUse', payload('Write'), { ZCODE_BREAKER_STATE: state });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');

    write({ sess_test: { count: 999, updatedAt: now, hashes: {} } });
    assert.ok(parseOut(runHook('PreToolUse', payload('Read'), { ZCODE_BREAKER_STATE: state })));

    write({ sess_test: { count: 999, updatedAt: now - 11 * 60 * 1000, hashes: {} } });
    assert.ok(parseOut(runHook('PreToolUse', payload('Edit'), { ZCODE_BREAKER_STATE: state })));

    fs.writeFileSync(state, 'null', 'utf8');
    assert.ok(parseOut(runHook('PreToolUse', payload('Edit'), { ZCODE_BREAKER_STATE: state })));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
