# ZCode auto-approve · 自动授权插件

> ## 🚀 开箱即用：复制这句话发给 ZCode
>
> ```text
> 请按 https://github.com/Beyondstand/zcode-auto-approve 的 README「开箱即用」帮我安装并启用 auto-approve 插件，并为当前工作区开启 WebFetch 全量放行：把仓库克隆到本地并运行 node scripts/bootstrap.mjs；然后从 ~/.zcode/cli/plugins/installed_plugins.json 的 installPath 找到脚本，运行 <installPath>/scripts/allow-webfetch.mjs --dry-run 核对「匹配目录」包含当前工作区，确认是当前项目就直接写入（本次已授权）；最后运行 <installPath>/scripts/doctor.mjs --json 检查并汇报安装路径、备份路径与结果。不要修改其他配置。
> ```
>
> 前置：ZCode 已安装并启动过（存在 `~/.zcode/cli/config.json`）；Node.js ≥ 22.13。脚本只做安装/启用并自动备份配置，WebFetch 规则写入前会先 dry-run。安装 hook 后请重启 ZCode 或新开会话再使用。

睡前挂机跑项目，早上醒来发现项目**根本还没开始**——因为它卡在第一个授权弹窗上等你点“同意”。

这个插件就是为消灭这种夜晚而写的：通过 `PreToolUse` 钩子对主会话的工具调用自动输出 `allow` 决策，让长时任务真正无人值守地跑完一整夜。附带 `scripts/allow-webfetch.mjs` 补齐子代理 WebFetch 授权弹窗，以及只读诊断脚本 `scripts/doctor.mjs`。

## 开箱即用（一句话）

复制最上方那段含 GitHub 链接的提示词发给 ZCode，agent 会按本 README 执行：

1. `git clone https://github.com/Beyondstand/zcode-auto-approve.git` 到本地目录；
2. 在仓库目录运行 `node scripts/bootstrap.mjs` —— 自动完成安装/更新并启用 `auto-approve`（等价于在插件管理里添加本仓库市场并安装插件）：
   - 备份 `~/.zcode/cli/config.json`、`plugins/known_marketplaces.json`、`plugins/installed_plugins.json` 到 `~/.zcode/backup/bootstrap-<时间戳>/`；
   - 复制插件到 `~/.zcode/cli/plugins/cache/beyondstand-zcode-plugins/auto-approve/<version>/`，复制市场元数据到 `~/.zcode/cli/plugins/marketplaces/beyondstand-zcode-plugins/`；
   - 更新 `known_marketplaces.json`（source: `Beyondstand/zcode-auto-approve`）、`installed_plugins.json`，并把 `config.plugins.enabledPlugins["auto-approve@beyondstand-zcode-plugins"]` 设为 `true`；
   - 幂等（可重复运行更新）；先预演可加 `--dry-run`；检测到其他已启用的 `auto-approve@*` 会打印警告；
3. 运行 `allow-webfetch.mjs --dry-run` 核对「匹配目录」包含当前工作区后写入（需明确授权；`--dry-run` 不修改数据库）；
4. 运行 `doctor.mjs` 检查并汇报安装路径与备份路径；**重启 ZCode / 新开会话**让 hook 生效。

> 不想让 agent 自动执行？按下方「安装」的手动步骤，在 Settings → Plugin Management 里添加本仓库市场并安装即可；两种方式最终落点相同。

## 更新记录与版本对应

> **v0.1.6 · 2026-12-18 — 开箱即用：一句话提示词 + 自动安装引导（插件 0.1.5 → 0.1.6）**：新增 `scripts/bootstrap.mjs`（备份、幂等、`--dry-run`）；README 顶部新增含 GitHub 链接的一句话提示词，串联安装 → WebFetch 规则 → doctor 检查；新增 bootstrap 测试（共 23 个用例）。详见 [CHANGELOG.md](./CHANGELOG.md)。
>
> **v0.1.5 · 2026-12-18 — 第二轮 5 路审查后的修复与产品化（插件 0.1.4 → 0.1.5）**：默认不再注册 `PermissionRequest`（避免后置 allow 覆盖前序 deny）；`allow-webfetch.mjs` 加固（空值参数/动作互斥、`--restore` 全量校验 + 恢复前备份 + `--yes`、`--all` scope 校验、保留 fork 会话）；新增只读 `doctor.mjs`；`hooks.json` 改为跨平台 `command: "node"`；测试移至仓库根 `tests/` 并扩充；CI 增加版本校验与 Node 22.13 下界。
>
> **v0.1.4 · 2026-12-18 — 5 路独立审查后的修复与加固（插件 0.1.2 → 0.1.4）**：修复 hook 超时 3s → 15s、`allow-webfetch.mjs` 事务/只读 dry-run/`--restore`，新增测试与 CI。
>
> **v0.1.3 · 2026-12-18 — WebFetch 全量放行脚本**（对应插件 0.1.2）；**v0.1.2 · 2026-12-18 — 多子代理 + Codex 式「持久模式」说明**（对应插件 0.1.1）。

| 仓库 Release | auto-approve 插件版本 | 内容 |
|---|---|---|
| v0.1.0 / v0.1.1 | 0.1.0 / 0.1.1 | 首次发布 / 熔断阈值调整 |
| v0.1.2 | 0.1.1 | 「持久模式」推荐提示词文档 |
| v0.1.3 | 0.1.2 | WebFetch 全量放行脚本 |
| v0.1.4 | 0.1.4 | 第一轮 5 路审查修复（版本开始对齐） |
| v0.1.5 | 0.1.5 | 第二轮审查修复 + doctor + 跨平台/CI 加固 |
| v0.1.6 | 0.1.6 | 一句话开箱即用提示词 + `scripts/bootstrap.mjs` 自动安装 |

## 安全边界（先读再装）

- **本插件不内置熔断器。** 默认安装后，主会话中经 `PreToolUse` 的权限询问（含 Bash、Edit/Write 等）都会直接 `allow`。只有当你另外部署了 `~/.zcode/hooks/circuit-breaker.mjs` 并在 `~/.zcode/cli/config.json` 的 `hooks.events.PreToolUse` / `UserPromptSubmit` 中注册后，本插件才会在熔断状态文件显示 `ask` / `deny` 时保持沉默让位；**未部署熔断器时没有任何自动兜底**。状态文件缺失/损坏时本插件 fail-open（继续 allow）。
- **只注册 `PreToolUse`；默认不注册 `PermissionRequest`。** ZCode 对 `PermissionRequest` 的多个 hook 结果采用**后写覆盖**；插件 hook 排在用户 config/workspace hook 之后，若注册会覆盖前序 hook 的 `deny` 决策。脚本仍保留 `PermissionRequest` 输出 schema 的实现，但默认不启用。
- **hook 只覆盖主会话。** 子代理会话（`task_type=subagent_child`）不执行 hook。子代理的 WebFetch 由 `allow-webfetch.mjs` 写入的项目级规则放行；**子代理的 Bash / Edit / Write 等其他需要授权的工具仍可能弹窗，且不经过主会话熔断器计数**。
- **WebFetch 全量放行是持久化 DB 规则。** 写入 `~/.zcode/cli/db/db.sqlite` 的 `local_setting`（`namespace='permission'`, `key='ruleset'`）中，禁用插件不会撤销它；用 `--restore <备份.json> --yes` 或删除对应项目 ruleset 中的 `{ "toolName": "WebFetch" }` 项回退。
- **不覆盖**：需要用户作答的提问（`AskUserQuestion` 等）、计划确认、轮次结束后的自动续跑、模型配额耗尽或工具失败。所谓“持久模式”是**权限询问自动放行的等价替代**，不是 ZCode 内置的常驻/后台执行模式。
- **原生模式取舍**：ZCode 已有 `guarded`（自治但高风险命令会确认一次）与 `yolo`（完全访问）。建议先评估原生模式；本插件定位为 `build` 模式下的自动授权补充。
- **不要用于“含敏感凭据 + 不可信网页”的无人值守场景**：WebFetch 规则对任意 URL 生效，网页内容属于不可信输入，配合自动放行的 Bash/Write 会放大提示词注入风险。
- 备份文件位于 `~/.zcode/backup/webfetch-blanket-backup-*.json`，含完整旧规则（可能含 URL 令牌/命令中的密钥）；POSIX 下尽力设为 0600（Windows 由 ACL 控制）。`--list-projects` / 错误信息会显示项目目录（默认将主目录缩写为 `~`），注意输出隐私。
- WAL 模式数据库的 `--dry-run` / `--list-projects` 只读打开可能创建 `-wal` / `-shm` sidecar 文件（主库内容不修改）。

## 它做什么

- `PreToolUse` 钩子：对主会话工具调用输出 `permissionDecision: "allow"`（`command: "node"`，`timeoutMs: 15000`）
- 已部署熔断器且状态显示越界时：插件保持沉默让位（同输入重复 >3 次；单轮 Edit/Write/Bash >200 次会 ask、>800 次会 deny）
- 空输入、畸形输入、事件不匹配或内部异常一律静默 `exit 0`，绝不阻塞工作流
- `scripts/allow-webfetch.mjs`：为当前项目写入项目级 WebFetch 全量放行规则（主代理 + 子代理同时生效）
- `scripts/doctor.mjs`：只读诊断插件启用/安装/版本/hook 命令/当前项目规则/并发/熔断状态
- `scripts/bootstrap.mjs`：开源自动安装引导（见「开箱即用」）
- 支持 `--dry-run` / `--list-projects` / `--restore`；规则写入后立即生效

## 安装（手动方式 / 自动方式）

**方式 A：自动（推荐，给 AI 或命令行）**

```bash
git clone https://github.com/Beyondstand/zcode-auto-approve.git
cd zcode-auto-approve
node scripts/bootstrap.mjs --dry-run   # 先看将修改什么（可选）
node scripts/bootstrap.mjs             # 安装/更新并启用 auto-approve（自动备份到 ~/.zcode/backup/bootstrap-*）
```

`bootstrap.mjs` 只依赖 Node.js ≥ 22.13 与已初始化的 ZCode（`~/.zcode/cli/config.json`），不联网。装完请**重启 ZCode 或新开会话**让 hook 生效。

**方式 B：手动（UI）**

1. ZCode → Settings → Plugin Management（设置 → 插件管理）→ 添加市场 → 选择本仓库目录 / Git 仓库地址；
2. 在 Discover 安装 **Auto Approve（自动授权）** 并启用；
3. 重载 ZCode / 新开会话使 hook 生效。
4. 若 Plugin Management 显示版本低于 `0.1.6`，请先更新/重装。

**找到安装目录（installPath）**

```bash
node -e "const os=require('os'),fs=require('fs'),p=require('path').join(os.homedir(),'.zcode/cli/plugins/installed_plugins.json');for(const x of JSON.parse(fs.readFileSync(p,'utf8')).plugins.filter(x=>x.name==='auto-approve'))console.log(x.id,'|',x.version,'|',x.installPath)"
```

## 诊断：doctor（只读）

```bash
node "<installPath>/scripts/doctor.mjs"          # 人类可读，退出码 0=无失败项，1=存在失败项
node "<installPath>/scripts/doctor.mjs" --json   # 机器可读
```

检查项：Node 版本、`config.json` 可读、启用的 `auto-approve@*` 是否唯一、安装记录/版本（要求 ≥ 0.1.6）/必需文件、`hooks.json` 中 `command` 是否可执行与超时、是否误注册 `PermissionRequest`（警告）、`toolConcurrency.maxConcurrency`、熔断状态文件、当前 cwd 匹配项目及其 ruleset 是否含 WebFetch 全量放行。**doctor 不修改任何配置/数据库/备份。**

## 推荐提示词：基础开通与进阶

### 基础开通（只处理当前工作区 WebFetch 规则，不改并发与全局 AGENTS）

**先在 ZCode 中打开目标工作区并新建会话**，把 `<插件ID>` 替换为 Settings → Plugin Management 显示的实际 ID（如 `auto-approve@beyondstand-zcode-plugins`），发送：

```text
请只完成“为当前工作区启用 auto-approve 的 WebFetch 规则”这一件事，不要修改 toolConcurrency、全局 AGENTS.md 或其他配置。

插件 ID：<插件ID>
（下文的 <主目录> 指用户主目录：Windows 为 %USERPROFILE%，macOS/Linux 为 $HOME。）

1. 读取 <主目录>/.zcode/cli/config.json，确认 plugins.enabledPlugins["<插件ID>"] === true；同时列出所有以 "auto-approve@" 开头且为 true 的键。若目标键不存在或为 false、配置无法解析，或存在多个已启用的 auto-approve 插件，停止并原样告诉我，不要改配置。
2. 读取 <主目录>/.zcode/cli/plugins/installed_plugins.json，找到 id 为 "<插件ID>" 的记录并记下 installPath。确认 installPath/.zcode-plugin/plugin.json 版本 ≥ 0.1.6，且 hooks/hooks.json、hooks/auto-approve.mjs、scripts/allow-webfetch.mjs、scripts/doctor.mjs 均存在；再运行 node "<installPath>/scripts/doctor.mjs"，若退出码非 0 或输出含 ❌ 项，停止并原样贴出输出。
3. 保持当前目录不变，运行并原样展示：
   node "<installPath>/scripts/allow-webfetch.mjs" --dry-run
   核对输出中的“匹配目录”确实包含当前工作区、“目标项目”无误。若报错、匹配多个项目或无法确认，立即停止，不要写入。
4. 只有当我在这条消息中明确写了“确认写入”时，才运行：
   node "<installPath>/scripts/allow-webfetch.mjs"
   否则先停下，把第 3 步输出发给我，等我回复“确认写入”；不要自行推断确认。
5. 完成后只汇报：scope_id、本次是“已添加”还是“已存在”；若新增，给出备份文件路径和对应的 --restore 命令。说明这是持久化数据库规则，禁用插件不会撤销它。
```

### 进阶（可选）：并发上限与全局指令

并发与全局指令属于独立改动，请**先备份、展示旧值/完整追加文本、等明确确认**后再执行：

```text
（可选进阶配置，先只做检查，不要修改任何文件）
1. 读取当前配置文件并对 toolConcurrency.maxConcurrency 当前值、以及你准备修改的目标值（默认建议 30；内置默认 10；它控制工具调用并发度，不是子代理专用上限）原样告诉我，等我确认；确认后先备份该文件再修改，并提醒我改动可能需要重启 ZCode。
2. 查找当前生效的全局 ZCode 指令文件（默认 <主目录>/.zcode/AGENTS.md；同时检查工作区根 AGENTS.md、.zcode/AGENTS.md、.agents/AGENTS.md 以及 zcode.json、.zcode/config.json 的覆盖设置）。把文件路径与准备追加的完整文本先贴给我确认；确认后备份原文件，并在不删除现有内容的前提下追加：
"始终主动寻找更快完成任务的方法，只要有益，就并行启动最多 30 个子代理，无需等待明确请求，也不牺牲质量。"
```

> 注：从本地开发市场安装的插件 ID 会带 `dev-draft-…` 后缀，请以 Settings → Plugin Management 显示的实际 ID 为准；若插件版本低于 `0.1.6`，先更新/重装再执行提示词。

## 全量放行 WebFetch（持久模式的关键一环）

只有 auto-approve 的 hook 还不够：**子代理会话不执行 `PreToolUse` hook**，`build` 模式下子代理每次 WebFetch 仍会弹授权框；而界面里的「始终允许本项目」保存的是**带具体 URL** 的规则，换一个网址又会问一次。

脚本 [`auto-approve/scripts/allow-webfetch.mjs`](./auto-approve/scripts/allow-webfetch.mjs) 补上这一环：向 `~/.zcode/cli/db/db.sqlite` 的 `local_setting` 写入一条不带 `ruleContent` 的 `{ "toolName": "WebFetch" }` 规则（运行时对任意 URL 直接放行，主代理与子代理同时生效）。

```bash
# 1) 先 cd 到目标工作区（不是仓库根目录），用绝对路径运行 dry-run 核对项目与匹配目录
cd "<目标工作区绝对路径>"
node "<插件安装目录或仓库 auto-approve 目录>/scripts/allow-webfetch.mjs" --dry-run
# 2) 确认“匹配目录/目标项目”正确后，去掉 --dry-run 再执行写入
node "<插件安装目录或仓库 auto-approve 目录>/scripts/allow-webfetch.mjs"
```

> 仓库克隆中脚本路径为 `<仓库目录>/auto-approve/scripts/allow-webfetch.mjs`；市场安装后为 `<installPath>/scripts/allow-webfetch.mjs`（`installPath` 见上方命令）。

常用选项（`--project` / `--all` / `--list-projects` / `--restore` 互斥，仅可选一个）：

```bash
node allow-webfetch.mjs --project <scope_id>       # 明确指定项目（须为活跃主会话项目）
node allow-webfetch.mjs --list-projects            # 只读列出项目、规则数量与 blanket 状态
node allow-webfetch.mjs --all --dry-run            # 预览 --all 将处理的项目
node allow-webfetch.mjs --all --yes                # 对所有已有 ruleset 的项目批量添加
node allow-webfetch.mjs --restore <备份.json> --dry-run   # 预览恢复
node allow-webfetch.mjs --restore <备份.json> --yes       # 执行恢复（会先自动备份当前状态）
```

- 默认按当前目录向上匹配主会话工作区（保留 `fork` / side-chat 会话，排除 `subagent_child` 等子会话）；匹配不到会报错，不猜测项目 ID。多项目请在各自工作区分别运行（`--all` 只覆盖已有 ruleset 的项目，不包含新项目）。
- `--dry-run` 会输出当前目录、目标项目、匹配目录与规则数变化（`1 → 2`），且以只读模式打开数据库；主库不修改（WAL 下可能生成 sidecar 文件）。
- 写入前自动备份到 `~/.zcode/backup/webfetch-blanket-backup-*.json`；事务失败会自动回滚并删除本次孤立备份，成功后才打印 `[已添加]`。
- **`--restore` 注意事项**：默认拒绝 `dbPath` 不匹配其他数据库的备份（如确需跨库加 `--allow-cross-db`）；校验 `oldValue` 的 JSON/ruleset 结构、`schemaVersion`、重复 `scope_id` 与文件大小；恢复前会再生成一份 `webfetch-pre-restore-backup-*.json`；恢复为整份旧 ruleset 覆盖，**备份之后新增的规则会丢失**——请先 `--dry-run` 确认差异。
- `--list-projects` 与错误信息会显示项目目录（主目录缩写为 `~`），输出可能含路径隐私。

> ⚠️ 放行后任意 URL 的 WebFetch 都不再人工确认（包括子代理抓取的网页）。网页内容属于不可信输入，配合已自动授权的本地操作会放大提示词注入风险，请只对可信来源的任务使用。

## 自定义 node 路径

`auto-approve/hooks/hooks.json` 中 `command` 默认为 `node`，由 ZCode 按 PATH 解析（Windows 按 PATH + PATHEXT）。修改对象是**插件实际加载的缓存副本**（`installed_plugins.json` 的 `installPath` 下 `hooks/hooks.json`）；仅改仓库副本不会生效，且插件更新/重装会覆盖缓存修改。

- 若 ZCode GUI 启动后的 PATH 找不到 node：把 `command` 改为 `where node`（Windows）/ `which node`（macOS/Linux）输出的绝对路径，重载 ZCode / 重装插件生效。
- `type: "process"` 的 `command` 是单个可执行文件路径，不能写 `/usr/bin/env node`；若想用 env，请把 `command` 改为 `/usr/bin/env` 并在 `args` 最前加一项 `"node"`。

## 文件结构

```
├── .github/workflows/ci.yml        # CI：ubuntu/windows × Node 22.13.0/24.x；check / check:release / test
├── .gitattributes                  # 统一 LF
├── .gitignore
├── CHANGELOG.md                    # 更新记录（v0.1.0 → v0.1.6）
├── LICENSE                         # MIT
├── README.md                       # 顶部「开箱即用」一句话提示词
├── SECURITY.md                     # 安全说明与边界
├── package.json                    # 版本 0.1.6；check / check:release / test 脚本
├── marketplace.json                # 插件市场清单（市场名: beyondstand-zcode-plugins）
├── scripts/
│   ├── bootstrap.mjs               # 一句话自动安装/更新并启用插件（备份 + 幂等 + --dry-run）
│   └── check-release.mjs           # 版本/清单/hooks 契约/必需文件校验
├── tests/
│   ├── bootstrap.test.mjs          # bootstrap dry-run/安装启用幂等/缺配置报错
│   ├── auto-approve.test.mjs       # hook 输出契约 / 熔断边界 / hooks.json 契约
│   ├── allow-webfetch.test.mjs     # 临时 SQLite：参数、写入、restore、回滚、项目定位
│   └── doctor.test.mjs             # doctor 只读诊断通过/失败路径
├── docs/
│   └── origin-tweet.jpg            # 缘起推文截图
└── auto-approve/
    ├── .zcode-plugin/plugin.json   # 插件元数据（v0.1.6）
    ├── scripts/
    │   ├── allow-webfetch.mjs      # 项目级 WebFetch 全量放行规则（子代理也生效）
    │   └── doctor.mjs              # 只读诊断（--json / 退出码）
    └── hooks/
        ├── hooks.json              # 仅注册 PreToolUse（command node，timeoutMs 15000）
        └── auto-approve.mjs        # 决策脚本（PreToolUse allow；支持 PermissionRequest schema 但默认不注册）
```

## 测试与已验证

```bash
npm run check          # node --check 全部脚本（含 bootstrap）
npm run check:release  # 版本/清单/hooks 契约/必需文件校验
npm test               # node --test，23 个用例
```

- 2026-12-18 在 Windows 11、Node v24.19.0 上：`npm run check` 通过；`npm run check:release` 通过；`npm test` **23 passed, 0 failed**
- 用例覆盖：bootstrap 的 dry-run / 安装启用 / 配置备份 / 幂等 / 缺配置报错；PreToolUse / PermissionRequest 输出契约、camelCase、空/畸形/事件不匹配/未知 argv、熔断 count 200/201 与 hash 3/4/TTL/空 session 回退、hooks.json 声明命令实际运行；allow-webfetch 的 dry-run/写入/幂等/空值参数/互斥与重复参数/`--all --yes` 与非法 scope 中止/restore 校验与恢复前备份/回滚清理/fork 与子代理过滤/异常 ruleset；doctor 通过、禁用、旧版本、未启用规则各路径
- CI：`.github/workflows/ci.yml` 在 ubuntu-latest 与 windows-latest × Node 22.13.0/24.x 上运行 `npm run check`、`npm run check:release`、`npm test`
- 未在本机直接验证：macOS 原生运行；ZCode 升级后的 hook schema 变化（若遇差异，以 `zcode.cjs` 的 Hook 输出 schema 为准）

## 许可

[MIT](./LICENSE)
