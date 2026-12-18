# 更新记录（Changelog）

本文件记录 Beyondstand/zcode-auto-approve 仓库与 auto-approve 插件的对外更新。

**版本映射（历史）**：
- v0.1.0 Release → 插件 0.1.0；v0.1.1 Release → 插件 0.1.1
- v0.1.2 Release（推荐提示词文档）→ 插件 0.1.1
- v0.1.3 Release（WebFetch 脚本）→ 插件 0.1.2
- 自 v0.1.4 起，仓库 Release 版本与 auto-approve 插件版本保持一致

## v0.1.7 · 2026-12-18 — 上手成本优化：表述与文档重构（插件 0.1.6 → 0.1.7）

来自 5 位模拟用户仅凭 GitHub 链接的独立评测（修复前评分：小白 3.5/10、回访维护 4/10、AI 代理执行者 5/10、资深开发者 5.5/10、谨慎安全用户 6/10，均分约 4.8）。

### 文档与表述

- **首屏重排**：标题下先给「先看风险（30 秒）」摘要（不内置熔断器、主会话自动放行范围、子代理边界、WebFetch 持久规则、备份仅配置、禁止场景），再给默认提示词；更新记录/版本表/文件结构/测试明细移出首屏。
- **默认提示词改为只安装插件**：去掉预授权的 WebFetch 写入与“本次已授权”；改为「先检查 Node/Git → 给计划 → 等用户回复『可以』→ 安装 → 报告备份与关闭方式」；固定克隆路径 `<主目录>/.zcode/src/zcode-auto-approve`，明确首次安装仍需本人在场确认、装完重启 ZCode/新开会话。
- **WebFetch 全量放行拆为独立可选节（默认不做）**：先 `--dry-run`，仅当目标项目唯一且唯一匹配目录与当前工作区根目录一致才允许写入，等用户回复“确认写入”后执行；补充多项目、`--all`、`--restore` 破坏性说明。
- **新增「发送后会发生什么」「这些情况先停」「升级与版本确认」「停用与回滚 / 卸载」「排障」小节**：补齐 `git pull` 升级步骤、旧 dev 市场/重复启用清理、禁用/卸载步骤、bootstrap 三份 JSON 备份恢复、WebFetch 备份清单与密钥清理提示、doctor cwd 要求与 warning 解读、超时/仍弹窗/GUI PATH 排查。
- **长内容拆分**：新增 `docs/PROMPTS.md`（严格逐步确认版提示词、手动命令、可选 WebFetch/进阶并发与全局指令提示词、占位符约定）、`docs/DEVELOPMENT.md`（文件结构、测试/CI、关键设计约定、版本映射、发布清单）、`README.en.md`（简短英文入口）；README 保持首屏速查与链接。
- 首次出现术语时给中文解释；README 顶部不再重复 CHANGELOG 与完整安全长文（链接到 SECURITY.md/CHANGELOG.md）。

### 脚本小修（配套表述真实准确）

- `scripts/bootstrap.mjs`：启动前预检 Node ≥ 22.13；`--dry-run` 显示当前已装版本 → 目标版本、缓存/市场/备份目录与冲突插件；若检测到其他已启用 `auto-approve@*` 或 `config.plugins.enabled=false` 则**中止且不写入**（不再只警告后继续）。
- `auto-approve/scripts/doctor.mjs`：`--json` 增加 `info`（`pluginId`/`installPath`/`version`/`projectId`/`rules`/`webfetchBlanket`/`maxConcurrency`）；新增 `plugins.enabled=false` 失败检查；最低插件版本要求更新为 0.1.7。
- `auto-approve/scripts/allow-webfetch.mjs`：`--restore` 拒绝缺少 `dbPath` 的备份（需显式 `--allow-cross-db`）；支持 `ZCODE_HOME`，与 `ZCODE_DB_PATH`/`ZCODE_BACKUP_DIR` 一致。
- 新增回归测试：bootstrap 冲突中止不写文件、restore 拒绝缺 `dbPath` 备份；测试总数 23 → 25。
- 版本统一 0.1.7：`plugin.json` / `marketplace.json` / `package.json`；`check-release` 校验新增文档与开箱即用入口。

## v0.1.6 · 2026-12-18 — 开箱即用：一句话提示词 + 自动安装引导（插件 0.1.5 → 0.1.6）

### 新增

- **`scripts/bootstrap.mjs`**：克隆仓库后一条命令完成 auto-approve 安装/更新并启用（备份 config/known_marketplaces/installed_plugins 到 `~/.zcode/backup/bootstrap-<时间戳>/`；复制插件到 cache 与 marketplaces；更新注册表与 `config.plugins.enabledPlugins`；支持 `--dry-run`、幂等、重复启用警告）
- README 顶部新增「🚀 开箱即用：复制这句话发给 ZCode」（v0.1.7 已改写为默认只安装）
- `tests/bootstrap.test.mjs`：测试总数 20 → 23
- `doctor` 最低版本 0.1.6；plugin/marketplace/package 统一 0.1.6

## v0.1.5 · 2026-12-18 — 第二轮 5 路审查后的修复与产品化（插件 0.1.4 → 0.1.5）

第二轮独立审查评分（修复前）：发布工程 6/10、安全回归 4/10、产品化 5.5/10、测试边界 7/10、运行时契约 6.5/10。

### 安全修复

- **默认移除 `PermissionRequest` hook 注册**：ZCode 对该事件多 hook 结果后写覆盖；插件排在 config/workspace hook 之后会覆盖前序 deny。现只注册 `PreToolUse`；脚本保留 schema 实现但默认不注册。
- **allow-webfetch.mjs 参数加固**：`--project=` / `--restore=` 空值不再绕过校验；`--project` / `--all` / `--list-projects` / `--restore` 互斥；拒绝重复 `--project`/`--restore`；`--allow-cross-db` 仅用于 `--restore`。
- **`--restore` 全面加固**：校验 `oldValue` ruleset、`schemaVersion`、拒绝重复 `scope_id`、限制文件大小/行数；默认拒绝 `dbPath` 不匹配（需 `--allow-cross-db`）；写入需 `--yes`；恢复前校验项目活跃并生成 `webfetch-pre-restore-backup-*.json`；提交成功才打印 `[已还原]`。
- **`--all`**：校验 `scope_id` 合规，不合规即中止不生成不可恢复备份；非 dry-run 需 `--yes`。
- **项目定位**：按 `task_type` 排除 `subagent_child` / `workflow_child` / `nested_workflow_child`（保留 `fork` 与 side-chat），移除 5000 行上限；`projectExists` 只认活跃主会话或既有 ruleset。
- **事务与输出**：回滚删除本次孤立备份；非 dry-run 不再提前打印 `[将添加]`；`sessionId` 回退与熔断器一致（`||`）；未知事件参数静默。

### 跨平台与发布工程

- `hooks.json` 的 `command` 改为 `"node"`（PATH + PATHEXT 解析），`timeoutMs` 15000
- 测试移至仓库根 `tests/`；新增 `scripts/check-release.mjs`；CI 加固（Node 22.13.0/24.x × ubuntu/windows、tag 触发、permissions/concurrency/timeout、actions v5）；`package.json` 元数据、`.gitattributes`、`SECURITY.md`
- 新增只读 `doctor.mjs`（`--json`、退出码）；`--dry-run` 输出 cwd/匹配目录/规则数
- README 重写基础/进阶提示词与安全边界；版本统一 0.1.5

## v0.1.4 · 2026-12-18 — 5 路独立审查后的修复与加固（插件 0.1.2 → 0.1.4）

修复前评分：安全 3/10、功能 4/10、跨平台 5/10、文档 5.5/10、集成 4/10。

- PermissionRequest 输出 schema 修复（v0.1.5 起默认不注册）；hook `timeoutMs` 3000 → 15000；空/null/数组/事件不匹配静默退出；顶层 try/catch；stdout 写完成再退出
- `allow-webfetch.mjs` 重写：事务、只读 dry-run、`--restore`、`--list-projects`、参数/空值校验、严格 ruleset 校验；Node 版本 22.13
- 新增 `package.json`、16 个 `node --test` 用例与 CI；README 重写安全边界/安装/回退；版本 0.1.4

## v0.1.3 · 2026-12-18 — WebFetch 全量放行脚本（补齐持久模式）

- 新增 `auto-approve/scripts/allow-webfetch.mjs`：向 `local_setting`（`permission/ruleset`）写入无 `ruleContent` 的 `{"toolName":"WebFetch"}` 项目规则，主代理与子代理同时生效、立即生效无需重启
- 背景：子代理会话不执行 hook；界面「始终允许本项目」只保存逐 URL 规则
- 插件版本 0.1.1 → 0.1.2

## v0.1.2 · 2026-12-18 — 多子代理 + Codex 式「持久模式」说明

- 文档更新（PR #1 / #2）：新增「推荐提示词」、原推截图 `docs/origin-tweet.jpg`、核查结论（128 子代理无硬上限、`toolConcurrency.maxConcurrency` 默认 10、作者设为 30；动态工作流默认并发 clamp(CPU核数-2,4,16)）

## v0.1.1 · 2026-11-19 — 熔断阈值调整（无人值守优先）

- `auto-approve.mjs` 与 `circuit-breaker.mjs` 同步：`ASK_AFTER` 15 → 200，`DENY_AFTER` 30 → 800；同输入重复 >3 次死循环拦截不变
- 插件版本 0.1.0 → 0.1.1

## v0.1.0 · 2026-11-19 — 首次发布

- auto-approve 插件：`PreToolUse` / `PermissionRequest` 钩子自动输出 `allow`，熔断器判 ask/deny 时沉默让位；根目录 `marketplace.json` 支持作为 ZCode 插件市场安装
