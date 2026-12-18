# 更新记录（Changelog）

本文件记录 beyondstand-zcode-plugins 仓库与 auto-approve 插件的对外更新。

## v0.1.3 · 2026-12-18 — WebFetch 全量放行脚本（补齐持久模式）

### 背景

- auto-approve 的 hook 只覆盖主会话：**子代理会话不执行 `PreToolUse` / `PermissionRequest` hook**（实查子代理日志 0 条 `hook.run.*`，却有 104 次 `tool.permission.resolved`），build 模式下子代理每次 WebFetch 仍会弹授权框。
- ZCode「始终允许本项目」保存的是**带具体 URL 的规则**（某个项目规则集累积了 964 条逐 URL 的 WebFetch 规则），访问新网址仍会再次询问——所以手动点「始终允许」并不能形成无人值守。

### 新增

- `auto-approve/scripts/allow-webfetch.mjs`：向 `~/.zcode/cli/db/db.sqlite` 的 `local_setting`（`namespace='permission'`, `key='ruleset'`）写入一条**无 `ruleContent`** 的 `{"toolName":"WebFetch"}` 项目权限规则（匹配任意 URL），主代理与子代理同时放行、立即生效无需重启。
  - 支持 `--dry-run` / `--project <scope_id>` / `--all`，可用 `ZCODE_DB_PATH`、`ZCODE_BACKUP_DIR` 覆盖路径
  - 写入前自动备份到 `~/.zcode/backup/webfetch-blanket-backup-*.json`；幂等（已存在则不写）；事务写入，失败回滚
- README 新增「全量放行 WebFetch（持久模式的关键一环）」小节；ZCode 版提示词补充运行脚本的步骤；文件结构、已验证清单同步更新
- `auto-approve` 插件版本 0.1.1 → 0.1.2（`plugin.json` / `marketplace.json`）

### 已验证

- `--dry-run` 能识别本机项目规则集已含全量规则
- 临时 SQLite 库验证：首次写入、二次幂等、备份文件生成、`--project` 显式指定均通过

## v0.1.2 · 2026-12-18 — 多子代理 + Codex 式「持久模式」说明

> 本次为**文档更新**，不改变插件运行行为；对应 PR [#1](https://github.com/Beyondstand/zcode-auto-approve/pull/1)（已合并）。

### 这次更新解决什么

把 [@thsottiaux](https://x.com/thsottiaux) 分享的 Codex 玩法——「允许 128 个子代理 + 启用持久模式」——对照适配到 ZCode：

- **“持久模式”**：ZCode 没有内置同名开关；用 auto-approve 的「零弹窗、全程无人值守」作为等价替代，权限询问自动放行，长任务不会停在授权对话框。
- **多开子代理**：ZCode 没有独立的子代理数量上限配置；对应的是 `~/.zcode/cli/config.json` → `toolConcurrency.maxConcurrency`（内置默认 10，作者本机设为 30，视机器性能与模型配额调整）。
- **整合提示词**：README 新增「推荐提示词」一节的 ZCode 版可直接复制的指令，把 `toolConcurrency.maxConcurrency` 设为 30，并确认 auto-approve 在 `plugins.enabledPlugins` 中为 `true`。

### 核查结论（2026-12-18 实测，本机 8 核 CPU）

| 项目 | 结论 |
|---|---|
| 128 是否有硬上限 | 无；`toolConcurrency.maxConcurrency` 只要求有限正数，可设 128 |
| `Agent` 工具单次调用 | 1 个子代理；多开需并发多次 Agent 调用 |
| 存活子代理总数 | 无硬上限（面板 `maxSubagents: 64` 仅是展示截断） |
| 动态工作流默认并发 | 本机 6（`clamp(CPU 核数 - 2, 4, 16)`），跨机默认上限 16；`max_concurrency` 可显式设 128 |
| 128 稳定性 | 不保证：受 Provider 并发配额/限流与本机 CPU 制约；作者按需设为 30 |

### 变更文件

- `README.md`：新增「推荐提示词：把 auto-approve 当作 ZCode 的『持久模式』」小节；新增本更新记录入口
- `docs/origin-tweet.jpg`：X 原推（中文翻译）截图
- `CHANGELOG.md`：本文件

---

## v0.1.1 · 2026-11-19 — 熔断阈值调整（无人值守优先）

- `auto-approve/hooks/auto-approve.mjs` 与 `~/.zcode/hooks/circuit-breaker.mjs` 同步：`ASK_AFTER` 15 → 200，`DENY_AFTER` 30 → 800；同输入重复 >3 次的死循环拦截保持不变
- `auto-approve/.zcode-plugin/plugin.json`、`marketplace.json` 版本 0.1.0 → 0.1.1；README 阈值说明同步
- 目的：正常长任务整夜零打扰，同时保留死循环与硬上限兜底

## v0.1.0 · 2026-11-19 — 首次发布

- 新增 auto-approve 插件：`PreToolUse` / `PermissionRequest` 钩子自动输出 `allow`，并在熔断器判 ask/deny 时沉默让位
- 仓库根目录 `marketplace.json` 支持作为 ZCode 插件市场安装
