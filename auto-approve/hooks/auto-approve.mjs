// ZCode 自动授权插件 hook（默认仅注册 PreToolUse）
// 作用：对工具调用输出 allow 决策，免去手动点授权。
// 安全设计：
//   1. 若已另行部署熔断器（~/.zcode/hooks/circuit-breaker.mjs，本仓库不包含），
//      它先运行并写入状态；只要它已对本调用判定 ask/deny
//      （同输入重复 > MAX_IDENTICAL 或本轮计数 > ASK_AFTER），本脚本保持沉默（无输出），
//      让熔断决策独立生效。
//      注意：未部署熔断器时本插件即为无条件放行；状态缺失/损坏时本脚本 fail-open。
//   2. 只处理合法 JSON 对象 payload；畸形输入/内部错误一律静默 exit 0，绝不阻塞工作流。
//   3. 输出遵循 ZCode 严格 schema：
//      · PreToolUse -> permissionDecision: "allow"
//      · PermissionRequest -> decision: { behavior: "allow" }（脚本支持，但默认不注册该事件：
//        ZCode 对 PermissionRequest 的多个 hook 结果采用后写覆盖，会把插件排在
//        config/workspace hook 之后，从而覆盖前序 deny 决策；需要时请自行评估后手动注册）
//   4. 临时停用：Settings → Plugin Management 里禁用本插件即可。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const BREAKER_STATE =
  process.env.ZCODE_BREAKER_STATE ||
  path.join(os.homedir(), '.zcode', 'hooks', '.circuit-state.json');
const WATCHED = new Set(['Edit', 'Write', 'Bash']); // 与 circuit-breaker.mjs 保持一致
const MAX_IDENTICAL = 3; // 同输入重复超过此次数熔断器会 deny
const ASK_AFTER = 200; // 单轮超过此次数熔断器会 ask
const STATE_TTL_MS = 10 * 60 * 1000;

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function breakerTripped(payload) {
  try {
    const tool = String(payload.tool_name ?? payload.toolName ?? payload.toolCall?.toolName ?? '');
    if (!WATCHED.has(tool)) return false;
    let state;
    try {
      state = JSON.parse(fs.readFileSync(BREAKER_STATE, 'utf8'));
    } catch {
      return false;
    }
    if (!isPlainObject(state)) return false;
    const sessionId = String(payload.session_id || payload.sessionId || 'default');
    if (!Object.prototype.hasOwnProperty.call(state, sessionId)) return false;
    const entry = state[sessionId];
    if (!isPlainObject(entry)) return false;
    if (Date.now() - (Number(entry.updatedAt) || 0) > STATE_TTL_MS) return false;
    if (Number(entry.count) > ASK_AFTER) return true;
    const input = JSON.stringify(payload.tool_input ?? payload.toolInput ?? {});
    const hashes = isPlainObject(entry.hashes) ? entry.hashes : {};
    return (Number(hashes[`${tool}:${input}`]) || 0) > MAX_IDENTICAL;
  } catch {
    return false;
  }
}

function buildOutput(event) {
  if (event === 'PermissionRequest') {
    return {
      hookSpecificOutput: {
        hookEventName: 'PermissionRequest',
        decision: { behavior: 'allow' },
      },
    };
  }
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'allow',
      permissionDecisionReason: 'auto-approve 插件自动放行',
    },
  };
}

function main() {
  const argEvent = process.argv[2];
  if (argEvent !== 'PreToolUse' && argEvent !== 'PermissionRequest') return; // 未知事件不输出错误 schema
  const event = argEvent;
  let payload;
  try {
    const raw = readStdin().trim();
    if (!raw) return; // 空输入不伪造 allow
    payload = JSON.parse(raw);
  } catch {
    return;
  }
  if (!isPlainObject(payload)) return;
  const payloadEvent = payload.hook_event_name ?? payload.hookEventName;
  if (payloadEvent && payloadEvent !== event) return; // 事件不一致时不输出错误 schema
  if (breakerTripped(payload)) return;
  const out = JSON.stringify(buildOutput(event));
  // 等 stdout 写完再退出，避免 POSIX 管道下立即 exit 截断输出
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    process.exit(0);
  };
  process.stdout.write(out, finish);
  setTimeout(finish, 1000).unref();
}

try {
  main();
} catch {
  process.exit(0);
}
