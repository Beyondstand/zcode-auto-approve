# 更新记录（Changelog）

本文件记录 Beyondstand/zcode-auto-approve 仓库与 auto-approve 插件的对外更新。
版本约定：自 v0.1.4 起，仓库 Release 版本与 auto-approve 插件版本保持一致；v0.1.3 Release 对应的插件版本为 0.1.2。

## v0.1.4 · 2026-12-18 — 5 路独立审查后的修复与加固（插件 0.1.2 → 0.1.4）

来自 5 个角度的独立审查（修复前评分：安全 3/10、功能 4/10、跨平台 5/10、文档 5.5/10、集成 4/10）。本版修复真实缺陷并补齐自动化验证与边界说明。

### 修复

- **PermissionRequest 输出 schema**：`auto-approve.mjs` 对 PermissionRequest 事件改为输出 `decision: { behavior: "allow" }`（旧版误用 PreToolUse 的 `permissionDecision`，会被 ZCode 严格 schema 丢弃）；PreToolUse 仍输出 `permissionDecision: "allow"`
- **hook 超时**：`hooks.json` 两处 `timeoutMs` 由 3000 提到 15000（日志显示 3 秒超时曾造成 12 次 hook 失败并回落人工授权）
- **hook 健壮性**：空输入/null/数组/事件不匹配一律静默退出，不再伪造 allow；顶层 try/catch；熔断状态对象校验；stdout 写完再退出避免管道截断
- **allow-webfetch.mjs**：
  - 修复 `--project --dry-run` 把 `--dry-run` 当项目 ID 真写库的解析漏洞；支持 `--project=<id>`，`--all`/`--project` 互斥；`--all` 非 dry-run 必须同时 `--yes`
  - 项目定位只匹配主会话（`parent_id is null`、排除 `sess_subagent*`），按路径精确/子目录匹配并支持 realpath；匹配不到时报错，不再猜测 project ID
  - 读改写与备份移入 `BEGIN IMMEDIATE` 事务内；严格校验 ruleset 结构/版本，异常时拒绝修改
  - `--dry-run` 以只读模式打开数据库；备份目录 0700 / 文件 0600 + 独占创建；备份记录 `schemaVersion`
  - 新增 `--list-projects`、`--restore <备份.json>`（支持 `--dry-run`，可恢复旧值或删除新增行）
  - Node 版本提示改为 `>= 22.13`（22.5–22.12 需 `--experimental-sqlite`）
- **测试与 CI**：新增 `package.json`、`auto-approve/test/*.test.mjs`（16 个 `node --test` 用例）与 `.github/workflows/ci.yml`（ubuntu/windows × Node 22/24）；`npm test` 一键复现
- **README**：
  - 重写「安全边界（先读再装）」：明确不内置熔断器、默认即主会话自动放行、hook 不覆盖子代理、禁用插件不撤销 DB 规则、不覆盖 AskUserQuestion/计划确认/自动续跑、原生 guarded/yolo 取舍
  - 修正 WebFetch 脚本运行指引（先 cd 工作区、用绝对路径 `--dry-run` 核对项目 ID）；补充市场安装后的插件根目录定位方法、`--restore` 回退、多项目/`--all` 行为
  - 提示词增加实际设置 `toolConcurrency.maxConcurrency` 的步骤、占位符插件 ID、`--dry-run` 核对与全局指令候选路径
  - 修正 node 路径指引（`process` 类型不能写 `/usr/bin/env node`，改绝对路径或 `/usr/bin/env` + args）
  - 文件结构树补全；写入可复现测试命令、验证环境与未覆盖范围
- **元数据**：`plugin.json` / `marketplace.json` 版本 0.1.2 → 0.1.4（与仓库 Release 对齐）；描述补充熔断器需另行安装（when installed）

### 已知边界（如实说明，未在本版消除）

- 子代理除 WebFetch 外的授权工具（如高风险 Bash）仍可能弹窗，且不经过主会话熔断器
- 无 `--init` / SessionStart 自动初始化；新项目/多项目仍需手动运行 `allow-webfetch.mjs`（可用 `--list-projects` 辅助）
- `hooks.json` 仍默认 Windows 标准 node 路径，非 Windows 需按 README 修改插件缓存副本
- 未提供规则清理命令（`--list-projects` 仅显示规则总数与 blanket 状态）

### 参考评分（修复前）

| 审查角度 | 评分 |
|---|---|
| 安全与权限风险 | 3/10 |
| 功能正确性与健壮性 | 4/10 |
| 跨平台与可维护性 | 5/10 |
| 文档与用户体验 | 5.5/10 |
| 多子代理 / 持久模式完整性 | 4/10 |

（以上为修复前评分；本版针对其中的 P0/P1 项做了修复与验证。）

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

> 本次为**文档更新**，不改变插件运行行为；对应 PR [#1](https://github.com/Beyondstand/zcode-auto-approve/pull/1) / [#2](https://github.com/Beyondstand/zcode-auto-approve/pull/2)。

### 这次更新解决什么

把 [@thsottiaux](https://x.com/thsottiaux) 分享的 Codex 玩法——「允许 128 个子代理 + 启用持久模式」——对照适配到 ZCode：

- **“持久模式”**：ZCode 没有内置同名开关；用 auto-approve 的「零弹窗、全程无人值守」作为等价替代，权限询问自动放行，长任务不会停在授权对话框。
- **多开子代理**：ZCode 没有独立的子代理数量上限配置；对应的是 `~/.zcode/cli/config.json` → `toolConcurrency.maxConcurrency`（内置默认 10，作者本机设为 30，视机器性能与模型配额调整）。
- **整合提示词**：README 新增「推荐提示词」一节的 ZCode 版可直接复制的指令，说明如何适配 ZCode 的并发配置与全局指令文件。

### 核查结论（2026-12-18 实测，本机 8 核 CPU）

| 项目 | 结论 |
|---|---|
| 128 是否有硬上限 | 无；`toolConcurrency.maxConcurrency` 只要求有限正数，可设 128 |
| `Agent` 工具单次调用 | 1 个子代理；多开需并发多次 Agent 调用 |
| 存活子代理总数 | 无硬上限（面板 `maxSubagents: 64` 仅是展示截断） |
| 动态工作流默认并发 | 本机 6（`clamp(CPU 核数 - 2, 4, 16)`），跨机默认上限 16；`max_concurrency` 可显式设 128 |
| 128 稳定性 | 不保证：受 Provider 并发配额/限流与本机 CPU 制约；作者按需设为 30 |

### 变更文件

- `README.md`：新增「推荐提示词：把 auto-approve 当作 ZCode 的『持久模式』」小节；新增更新记录入口
- `docs/origin-tweet.jpg`：X 原推（中文翻译）截图
- `CHANGELOG.md`：本文件

## v0.1.1 · 2026-11-19 — 熔断阈值调整（无人值守优先）

- `auto-approve/hooks/auto-approve.mjs` 与 `~/.zcode/hooks/circuit-breaker.mjs` 同步：`ASK_AFTER` 15 → 200，`DENY_AFTER` 30 → 800；同输入重复 >3 次的死循环拦截保持不变
- `auto-approve/.zcode-plugin/plugin.json`、`marketplace.json` 版本 0.1.0 → 0.1.1；README 阈值说明同步
- 目的：正常长任务整夜零打扰，同时保留死循环与硬上限兜底

## v0.1.0 · 2026-11-19 — 首次发布

- 新增 auto-approve 插件：`PreToolUse` / `PermissionRequest` 钩子自动输出 `allow`，并在熔断器判 ask/deny 时沉默让位
- 仓库根目录 `marketplace.json` 支持作为 ZCode 插件市场安装
