# 更新记录（Changelog）

本文件记录 Beyondstand/zcode-auto-approve 仓库与 auto-approve 插件的对外更新。

**版本映射（历史）**：
- v0.1.0 Release → 插件 0.1.0；v0.1.1 Release → 插件 0.1.1
- v0.1.2 Release（推荐提示词文档）→ 插件 0.1.1
- v0.1.3 Release（WebFetch 脚本）→ 插件 0.1.2
- 自 v0.1.4 起，仓库 Release 版本与 auto-approve 插件版本保持一致

## v0.1.10 · 2026-12-18 — 文档改版：平实表述与去重（插件 0.1.9 → 0.1.10）

- 用户可见文档改成平实表述：删掉营销词（清单见 `scripts/check-wording.mjs`）与正文 emoji，减少箭头和重复模板句
- 停止条件合并为两份：README 给用户的一句提醒，Agent 执行步骤保留完整清单；删除重复的「发送后」复述段
- README 顶部两个提示词改名为「安装提示词」，提示词与 Agent 步骤统一引用「安装提示词 → Agent 执行步骤」；`docs/PROMPTS.md` 不再重复维护版本 B 提示词全文
- 长句拆成列表（路径约定、风险说明、`--restore` 语义）；英文页修正直译、补上“作用于所有项目”与 `规则数变化` 字段
- 新增 `scripts/check-wording.mjs`（`npm run check:wording`）：对用户可见文档检查禁用词与正文 emoji，`check:release` 一并执行
- 独立子代理对改写后的文档做了 AI 味判定（README 7、README.en 6、SECURITY 8、PROMPTS 7、DEVELOPMENT 6），并按其意见完成修订
- 安全事实保留：主会话放行范围、熔断器 fail-open、子代理不执行 hook、WebFetch 持久化与回退、备份与停止条件均未删减
- 版本统一 0.1.10；doctor 最低要求保持 0.1.8
## v0.1.9 · 2026-12-18 — README 顶部并列「推荐版 A / 高风险一次完成版 B」（插件 0.1.8 → 0.1.9）

- README 顶部改为两个提示词并排可选：**版本 A · 推荐（默认）** 只安装插件、等用户回复“可以”才执行；**版本 B · 高风险一次完成（可选）** 明确授权同时写入 WebFetch 全量放行（本条消息即授权，Agent 先只读预检，条件全满足直接安装并写入，无需二次确认；任一不满足即停，不得用 --project/--all 绕过）
- 新增两版本区别对照表：做什么 / WebFetch 是否开启 / 确认方式 / 适用场景 / 回退差异
- Agent 执行步骤扩展为 A/B 两条路径：版本 B 在执行步骤第 4 步运行 allow-webfetch --dry-run，仅唯一匹配目录等于当前工作区根目录才写入，并汇报备份路径与 --restore；doctor 确认 info.webfetchBlanket=true；版本 A 跳过该步
- docs/PROMPTS.md 新增 A2「版本 B：高风险一次完成提示词」并区分确认词；README.en.md 同步双版本入口；README「可选：网页全量放行」标注版本 B 已完成可跳过
- 版本统一 0.1.9（plugin/marketplace/package）；doctor 最低要求保持 0.1.8（兼容）

## v0.1.8 · 2026-12-18 — 第二轮上手成本评分优化（插件 0.1.7 → 0.1.8）

5 位模拟用户对 v0.1.7 的二轮评分：小白 6/10（上轮 3.5）、资深开发者 7.0（5.5）、AI 代理执行者 7.5（5.0）、谨慎安全用户 7.5（6.0）、回访维护用户 7.0（4.0）；均分 7.0（上轮 4.8）。针对二轮报告中的剩余 P1 继续优化：

### 文档与表述

- **首屏「30 秒判断」卡**：用后果和范围描述（主会话运行命令/改文件自动同意、对所有 ZCode 项目生效、无自动刹车）；补充熔断器 fail-open（状态缺失/损坏/过期继续放行、只覆盖 Edit/Write/Bash）、**禁止场景**（不可信网页/issue/文档驱动的任务不要无人值守自动授权）、改哪些文件（3 份 JSON 备份 + cache/marketplaces 不备份）、怎么停（直接写出入口）。
- **默认提示词再精简**（去掉路径/命令/占位符，只保留 GitHub 链接、先检查 Node/Git/config、只安装、等“可以”、有错就停、报告备份与关闭方式、提醒重启）；确认词统一为“可以”。
- **新增 README「安装提示词 → Agent 执行步骤（只安装插件）」**：只读预检（Node/Git/config/plugins.enabled/启用条目/仓库来源与本地改动）→ 给计划等“可以” → clone/pull 与 bootstrap `--dry-run`/正式安装（冲突/⚠️/非 0 即停）→ 工作区根目录 `doctor --json`（说明 **默认未开 WebFetch/未部署熔断器时 `project-rules` 与 `breaker-state` 的 warn 属预期**）→ 固定汇报清单与立即停止条件；补充首次安装插件尚未生效需本人在场说明。
- **路径约定前置**：统一 `<主目录>`、`<仓库>`（仅自动安装）、`<installPath>`（UI 安装时替换 `<仓库>/auto-approve/scripts/`）、`<目标工作区>`；命令不再依赖 `~` 展开。
- **平台/命令说明**：明确 Windows 11 人工验证；CI 在 Ubuntu/Windows/macOS 跑脚本测试（非 GUI/GUI 实测）；macOS ZCode 未原生验证；命令块默认 bash，Windows 推荐 Git Bash，PowerShell 不支持 `&&`/`mkdir -p`；`/usr/bin/env` 方案仅限 macOS/Linux。
- **升级与卸载细节**：卸载恢复配置须选**首次安装前最早一份** `bootstrap-*` 备份（不要用升级时的备份）；多项目 `--restore` 需分别恢复、日志命令用 `ls -lt` 选实际文件（不要把带 `*` 的引号路径原样执行）、备份中项目已删除会整体拒绝、`--all` 只处理已有 ruleset 项目；新增独立「清理旧 dev 市场 / 重复条目」完整步骤（`enabledPlugins`、`installed_plugins`、`known_marketplaces`、旧 cache/marketplace）；补充备份权限/清理命令、cache 两处完整路径、超时/doctor 检查名（`:event` 后缀、`plugins-enabled`）与版本回退说明。
- **README 结构减重**：合并「它做什么」到 30 秒卡；手动命令行下沉到 `docs/PROMPTS.md` B；README 保留安装、可选 WebFetch、升级、停用回滚、排障与文档索引。
- **SECURITY.md 重写**：补齐默认 bootstrap 修改范围/非事务/备份权限、熔断器 fail-open 与仅覆盖 Edit/Write/Bash、子代理 task_type 列表、WebFetch restore 全部语义、三类备份清单与密钥清理、隐私与 WAL sidecar、已知边界。
- **README.en.md 同步**：声明中文 README 为准；更新安全摘要（fail-open、禁止场景、备份范围）、升级/卸载/最早备份与三份 JSON 目标路径、旧 dev 清理指引。
- **docs/DEVELOPMENT.md**：版本映射加入 v0.1.8、测试数 26、CI 覆盖 macOS、修正 fail-open/doctor PATH 等表述。

### 脚本与测试小修

- `scripts/bootstrap.mjs`：`--dry-run` 同样检查 `plugins.enabled=false` 与其他已启用 `auto-approve@*`，冲突时输出 ⚠️ 并返回退出码 2（不写文件）；POSIX 下备份目录/文件尽力设 0700/0600；成功输出第 2 条注明在目标工作区根目录运行 doctor，第 3 条改为「可选、默认不做」的 WebFetch 提示，不再推荐开启；头部注释同步。
- `auto-approve/scripts/doctor.mjs`：`info` 增加 `cwd`/`matchedDirs`；多个已启用 auto-approve 由 warn 改为 fail；无 ruleset 的提示改为「默认无需开启 WebFetch；如确需见 README 可选章节」。
- `auto-approve/scripts/allow-webfetch.mjs`：默认（无 `--project`/`--all`）仅在当前目录等于唯一匹配的工作区根目录时允许写入，子目录报错并提示 cd 到根目录或显式 `--project`；多个候选不再自动猜项目。
- 新增/更新测试：bootstrap `--dry-run` 冲突与 `plugins.enabled=false` 返回 2 且不写；allow-webfetch 仅在根目录匹配、子目录报错、fork 有效/子代理排除；测试总数 25 → 26。
- `doctor` 最低版本要求 0.1.8；`plugin.json` / `marketplace.json` / `package.json` 版本 0.1.8；CI 增加 macOS 测试矩阵。

## v0.1.7 · 2026-12-18 — 上手成本优化：表述与文档重构（插件 0.1.6 → 0.1.7）

来自 5 位模拟用户仅凭 GitHub 链接的独立评测（修复前：小白 3.5、回访维护 4、AI 执行者 5、资深开发者 5.5、谨慎安全用户 6，均分 4.8）。

- 首屏风险摘要前置；默认提示词改为只安装、先检查、等“可以”、不预授权 WebFetch；固定克隆路径
- WebFetch 全量放行拆为独立可选节（先 dry-run、唯一匹配目录==工作区根目录、等“确认写入”）
- 新增升级、停用回滚/卸载、排障、发送后说明；`docs/PROMPTS.md`、`docs/DEVELOPMENT.md`、`README.en.md` 拆分
- bootstrap 预检 Node 版本、显示当前→目标版本与冲突，冲突或 `plugins.enabled=false` 时中止不写入；doctor `--json` 增加 `info` 并检查 `plugins.enabled=false`；allow-webfetch 拒绝缺 `dbPath` 备份、支持 `ZCODE_HOME`；测试 23 → 25
- 版本统一 0.1.7

## v0.1.6 · 2026-12-18 — 安装提示词 + 自动安装引导（插件 0.1.5 → 0.1.6）

- 新增 `scripts/bootstrap.mjs`（备份/幂等/`--dry-run`）、README 顶部安装提示词提示词、`tests/bootstrap.test.mjs`；测试 20 → 23；版本 0.1.6

## v0.1.5 · 2026-12-18 — 第二轮 5 路审查后的修复与产品化（插件 0.1.4 → 0.1.5）

第二轮审查修复前评分：发布工程 6/10、安全回归 4/10、产品化 5.5/10、测试边界 7/10、运行时 6.5/10。

- 默认不再注册 `PermissionRequest`（避免后置 allow 覆盖前序 deny）；只保留 `PreToolUse`
- allow-webfetch 参数空值/动作互斥/重复校验；`--restore` 全量校验+跨库保护+恢复前备份+`--yes`；`--all` scope 校验；保留 fork、排除子代理、移除 5000 行上限；回滚清理孤立备份；`--dry-run` 输出 cwd/匹配目录/规则数
- `hooks.json` 改跨平台 `command: "node"`，`timeoutMs` 15000；测试移至根 `tests/`；新增 `check-release`、CI 加固、`package.json` 元数据、`.gitattributes`、`SECURITY.md`；新增只读 `doctor.mjs`；版本统一 0.1.5

## v0.1.4 · 2026-12-18 — 5 路独立审查后的修复与加固（插件 0.1.2 → 0.1.4）

修复前评分：安全 3/10、功能 4/10、跨平台 5/10、文档 5.5/10、集成 4/10。

- PermissionRequest 输出 schema 修复（v0.1.5 起默认不注册）；hook `timeoutMs` 3000 → 15000；空/null/数组/事件不匹配静默；顶层容错；stdout 写完再退出
- allow-webfetch 事务/只读 dry-run/`--restore`/`--list-projects`/参数与 ruleset 校验；Node 22.13
- 新增 `package.json`、16 个测试与 CI；README 重写；版本 0.1.4

## v0.1.3 · 2026-12-18 — WebFetch 全量放行脚本（补齐持久模式）

- 新增 `auto-approve/scripts/allow-webfetch.mjs`：向 `local_setting`（`permission/ruleset`）写入无 `ruleContent` 的 `{"toolName":"WebFetch"}` 项目规则，主代理与子代理同时生效、立即生效无需重启
- 插件版本 0.1.1 → 0.1.2

## v0.1.2 · 2026-12-18 — 多子代理 + Codex 式「持久模式」说明

- 文档更新（PR #1 / #2）：新增「推荐提示词」、原推截图 `docs/origin-tweet.jpg`、核查结论（128 子代理无硬上限、`toolConcurrency.maxConcurrency` 默认 10、作者设为 30；动态工作流默认并发 clamp(CPU核数-2,4,16)）

## v0.1.1 · 2026-11-19 — 熔断阈值调整（无人值守优先）

- `auto-approve.mjs` 与 `circuit-breaker.mjs` 同步：`ASK_AFTER` 15 → 200，`DENY_AFTER` 30 → 800；同输入重复 >3 次死循环拦截不变；插件版本 0.1.0 → 0.1.1

## v0.1.0 · 2026-11-19 — 首次发布

- auto-approve 插件：`PreToolUse` / `PermissionRequest` 钩子自动输出 `allow`，熔断器判 ask/deny 时沉默让位；根目录 `marketplace.json` 支持作为 ZCode 插件市场安装
