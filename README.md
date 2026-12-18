# ZCode auto-approve · 自动授权插件

睡前挂机跑项目，早上醒来发现项目**根本还没开始**——因为它卡在第一个授权弹窗上等你点“同意”。

这个插件就是为消灭这种夜晚而写的：通过 `PreToolUse` / `PermissionRequest` 钩子对主会话的工具调用自动输出 `allow` 决策，让长时任务真正无人值守地跑完一整夜。附带 `scripts/allow-webfetch.mjs` 补齐子代理 WebFetch 授权弹窗。

## 更新记录

> **v0.1.4 · 2026-12-18 — 5 路独立审查后的修复与加固（插件 0.1.2 → 0.1.4）**：修复 `PermissionRequest` 输出 schema（改为 `decision: {behavior:"allow"}`）、hook 超时 3s → 15s、`allow-webfetch.mjs` 参数解析/项目定位/事务/只读 dry-run/`--restore`，新增 `node --test` 测试与 CI，重写安全边界、安装与提示词文档。从本版起仓库 Release 版本与 `auto-approve` 插件版本对齐。详见 [CHANGELOG.md](./CHANGELOG.md)。
>
> **v0.1.3 · 2026-12-18 — WebFetch 全量放行脚本**：新增 `auto-approve/scripts/allow-webfetch.mjs`，把无 URL 限定的 `{"toolName":"WebFetch"}` 项目权限规则随仓库分发，补齐子代理会话不走 hook 的缺口。
>
> **v0.1.2 · 2026-12-18 — 多子代理 + Codex 式「持久模式」说明**：对照 @thsottiaux 的 Codex 玩法，新增推荐提示词、原推截图与核查结论。

## 安全边界（先读再装）

- **本插件不内置熔断器。** 默认安装后，主会话中经 `PreToolUse` 的权限询问（含 Bash、Edit/Write 等）都会直接 `allow`。只有当你另外部署了 `~/.zcode/hooks/circuit-breaker.mjs` 并在 `~/.zcode/cli/config.json` 的 `hooks.events.PreToolUse` / `UserPromptSubmit` 中注册后，本插件才会在熔断器判 `ask` / `deny` 时保持沉默让位；**未部署熔断器时没有任何自动兜底**。
- **hook 只覆盖主会话。** 子代理会话（`sess_subagent_*`）不执行 `PreToolUse` / `PermissionRequest` hook。子代理的 WebFetch 由 `allow-webfetch.mjs` 写入的项目级规则放行；**子代理的 Bash / Edit / Write 等其他需要授权的工具仍可能弹窗，且不经过主会话熔断器计数**。
- **WebFetch 全量放行是持久化 DB 规则。** 禁用插件不会撤销它；用 `--restore <备份.json>` 或删除对应项目 ruleset 中的 `{ "toolName": "WebFetch" }` 项回退（见下文）。
- **不覆盖**：需要用户作答的提问（`AskUserQuestion` 等）、计划确认、轮次结束后的自动续跑、模型配额耗尽或工具失败。所谓“持久模式”是**权限询问自动放行的等价替代**，不是 ZCode 内置的常驻/后台执行模式。
- **原生模式取舍**：ZCode 已有 `guarded`（自治但高风险命令会确认一次）与 `yolo`（完全访问）。建议先评估原生模式；本插件定位为 `build` 模式下的自动授权补充。
- **不要用于“含敏感凭据 + 不可信网页”的无人值守场景**：WebFetch 规则对任意 URL 生效，网页内容属于不可信输入，配合自动放行的 Bash/Write 会放大提示词注入风险。

## 它做什么

- `PreToolUse` / `PermissionRequest` 钩子：对工具调用输出 `allow`（两种事件分别遵循 ZCode 严格输出 schema）
- 已部署熔断器时：若熔断器判 `ask` / `deny`（同输入重复 3 次以上，或单轮 Edit/Write/Bash 超过 200 次会 ask、超过 800 次会 deny），插件保持沉默让位
- 空输入、畸形输入或内部异常一律静默 `exit 0`，绝不阻塞工作流
- `scripts/allow-webfetch.mjs`：为当前项目写入项目级 WebFetch 全量放行规则（主代理 + 子代理同时生效）
- 支持 `--dry-run` / `--list-projects` / `--restore`；规则写入后立即生效

## 安装（先完成本节，再看推荐提示词）

1. **前置**：ZCode 已安装；Node.js ≥ 22.13（`node -v` 检查；22.5–22.12 运行脚本需加 `--experimental-sqlite`）。`hooks.json` 默认 `command` 为 Windows 标准路径 `C:\Program Files\nodejs\node.exe`；macOS / Linux 或自定义 node 位置见下文「自定义 node 路径」。
2. **获取仓库**（或确保本机已有该目录）：
   ```bash
   git clone https://github.com/Beyondstand/zcode-auto-approve.git
   ```
3. **添加市场并安装**：ZCode → Settings → Plugin Management（设置 → 插件管理）→ 添加市场 → 选择本仓库目录 / Git 仓库地址 → 在 Discover 安装 **Auto Approve（自动授权）** 并启用。
4. **生效**：插件启用/禁用或修改 `hooks.json` 通常需重载 ZCode / 新开会话；`toolConcurrency.maxConcurrency` 修改后建议重启 ZCode。
5. **升级**：若 Plugin Management 显示的版本低于 `0.1.4`，请先更新/重装。`scripts/allow-webfetch.mjs` 自插件 `0.1.2` 起才随缓存目录分发，实际路径以 `~/.zcode/cli/plugins/installed_plugins.json` 的 `installPath` 为准。

## 推荐提示词：把 auto-approve 当作 ZCode 的「持久模式」

### 缘起

X 上 [@thsottiaux](https://x.com/thsottiaux) 分享过一个让 Codex 放开手脚干活的玩法（截图为其中文翻译）：

> 在 codex 里运行这段话：「把我的系统设置改成允许 128 个子代理，并启用持久模式」，然后如果你想飞起来，再运行下面这段：
>
> 在 Windows 上，找到当前生效的全局 Codex 指令文件，同时考虑自定义路径和覆盖设置，并在不删除现有内容的情况下追加以下指令；如有必要，请创建 AGENTS.md。
>
> 「始终主动寻找更快完成任务的方法，只要有益，就并行启动最多 128 个子代理，无需等待明确请求，也不牺牲质量。」

![缘起：@thsottiaux 分享的 Codex 子代理与持久模式提示词](./docs/origin-tweet.jpg)

ZCode 没有内置名为「持久模式」的开关，但 auto-approve 的零弹窗、全程无人值守可作等价替代；ZCode 也没有独立的「子代理数量上限」配置，对应 `~/.zcode/cli/config.json` 里的 `toolConcurrency.maxConcurrency`（内置默认 10；作者本机设为 30，它控制的是工具调用并发度，并非子代理专用上限）。

### ZCode 版提示词

**先在 ZCode 中打开目标工作区并新建会话**，再把 `<插件ID>`（Settings → Plugin Management 显示的实际 ID，如 `auto-approve@<marketplace>`）与 `<插件根目录>`（`installed_plugins.json` 的 `installPath` 或仓库克隆目录）替换后发送：

```text
用我创建的 auto-approve 免打扰插件（插件 ID：<插件ID>）作为持久模式：
1. 读取 %USERPROFILE%\.zcode\cli\config.json，确认 plugins.enabledPlugins["<插件ID>"] === true；若为 false 或不存在，先停下告诉我，不要自行改配置。
2. 读取同一配置，把 toolConcurrency.maxConcurrency 设为 30（先打印旧值；内置默认 10；它控制工具调用并发度，不是子代理专用上限）。
3. 在当前工作区运行 "<插件根目录>/scripts/allow-webfetch.mjs" --dry-run，核对打印的 proj_... 是当前项目；确认后去掉 --dry-run 再运行一次。
4. 找到当前生效的全局 ZCode 指令文件（默认 %USERPROFILE%\.zcode\AGENTS.md；同时检查工作区根 AGENTS.md、.zcode/AGENTS.md、.agents/AGENTS.md 与 zcode.json、.zcode/config.json 中的覆盖设置）。在不删除现有内容的前提下，把下面一句追加到实际生效的全局指令文件；无法判断时写入默认路径，文件不存在则创建：
"始终主动寻找更快完成任务的方法，只要有益，就并行启动最多 30 个子代理，无需等待明确请求，也不牺牲质量。"
```

> 注：从本地开发市场安装的插件 ID 会带 `dev-draft-…` 后缀，请以 Settings → Plugin Management 显示的实际 ID 为准。若插件版本低于 `0.1.4`，请先更新/重装再执行第 3 步。

### 全量放行 WebFetch（持久模式的关键一环）

只有 auto-approve 的 hook 还不够：**子代理会话不执行 `PreToolUse` / `PermissionRequest` hook**，`build` 模式下子代理每次 WebFetch 仍会弹授权框；而界面里的「始终允许本项目」保存的是**带具体 URL** 的规则，换一个网址又会问一次。

脚本 [`auto-approve/scripts/allow-webfetch.mjs`](./auto-approve/scripts/allow-webfetch.mjs) 补上这一环：向 `~/.zcode/cli/db/db.sqlite` 的 `local_setting`（`namespace='permission'`, `key='ruleset'`）写入一条不带 `ruleContent` 的 `{ "toolName": "WebFetch" }` 规则（运行时对任意 URL 直接放行，主代理与子代理同时生效）。

```bash
# 1) 先 cd 到目标工作区（不是仓库根目录），用绝对路径运行 dry-run 核对项目 ID
cd "<目标工作区绝对路径>"
node "<仓库或插件安装目录>/auto-approve/scripts/allow-webfetch.mjs" --dry-run
# 2) 输出里的 proj_... 是当前项目后，去掉 --dry-run 再执行
node "<仓库或插件安装目录>/auto-approve/scripts/allow-webfetch.mjs"
```

> 市场安装后的脚本位于 `<installPath>/scripts/allow-webfetch.mjs`（通常为 `%USERPROFILE%\.zcode\cli\plugins\cache\<marketId>\auto-approve\<version>\scripts\allow-webfetch.mjs`，以 `installed_plugins.json` 的 `installPath` 为准）。仓库结构里插件位于 `auto-approve/` 子目录，所以从仓库克隆使用时路径是 `<仓库目录>/auto-approve/scripts/allow-webfetch.mjs`。

常用选项：

```bash
node allow-webfetch.mjs --project <scope_id>   # 明确指定项目（可先 --list-projects 查看）
node allow-webfetch.mjs --list-projects        # 只读列出已知项目、规则数量与 blanket 状态
node allow-webfetch.mjs --all --yes            # 对所有已有 ruleset 的项目批量添加（非 dry-run 必须 --yes）
node allow-webfetch.mjs --restore <备份.json>  # 按备份恢复旧规则集（可配合 --dry-run）
```

- 默认只处理当前工作区（或其子目录）匹配的主会话项目；匹配不到会报错，不会猜测项目 ID。多项目需在每个工作区各运行一次（新项目不会自动被 `--all` 纳入）。
- 写入前自动备份到 `~/.zcode/backup/webfetch-blanket-backup-*.json`（含旧规则快照，可能包含历史 URL/命令）；备份文件权限 0600（POSIX）。
- 写入后立即生效，无需重启。回退：用备份执行 `--restore`，或在对应项目 ruleset 的 `allow` 数组里删掉 `{ "toolName": "WebFetch" }` 这一项。

> ⚠️ 放行后任意 URL 的 WebFetch 都不再人工确认（包括子代理抓取的网页）。网页内容属于不可信输入，配合已自动授权的本地操作会放大提示词注入风险，请只对可信来源的任务使用。

## 自定义 node 路径

`auto-approve/hooks/hooks.json` 中 `command` 默认为：

```
C:\Program Files\nodejs\node.exe
```

这是 Windows 的标准安装位置。修改对象是**插件实际加载的缓存副本**（`installed_plugins.json` 的 `installPath` 下 `hooks/hooks.json`，通常为 `~/.zcode/cli/plugins/cache/<marketId>/auto-approve/<version>/hooks/hooks.json`）；仅改仓库副本不会生效，且插件更新/重装会覆盖缓存修改。

- **Windows 自定义安装位置**：把 `command` 改为 `where node` 输出的 `node.exe` 绝对路径。
- **macOS / Linux**：`process` 类型的 `command` 是单个可执行文件路径，不能写 `/usr/bin/env node`。请改为 `which node` 输出的绝对路径（如 `/opt/homebrew/bin/node`、`/usr/local/bin/node`）；或把 `command` 改为 `/usr/bin/env`，并在 `args` 数组最前加一项 `"node"`。
- 改完重载 ZCode / 重装插件使其生效。

## 文件结构

```
├── .github/workflows/ci.yml        # CI：ubuntu/windows × Node 22/24
├── .gitignore
├── CHANGELOG.md                    # 更新记录（v0.1.0 → v0.1.4）
├── LICENSE                         # MIT
├── README.md
├── package.json                    # npm run check / npm test
├── marketplace.json                # 插件市场清单（市场名: beyondstand-zcode-plugins）
├── docs/
│   └── origin-tweet.jpg            # 缘起推文截图
└── auto-approve/
    ├── .zcode-plugin/plugin.json   # 插件元数据（v0.1.4）
    ├── scripts/
    │   └── allow-webfetch.mjs      # 项目级 WebFetch 全量放行规则（子代理也生效）
    ├── hooks/
    │   ├── hooks.json              # PreToolUse / PermissionRequest 钩子注册（timeoutMs 15000）
    │   └── auto-approve.mjs        # 决策脚本（按事件输出严格 schema）
    └── test/
        ├── auto-approve.test.mjs   # hook 输出契约 / 熔断联动 / 异常输入
        └── allow-webfetch.test.mjs # 临时 SQLite：写入/幂等/restore/参数边界
```

## 测试与已验证

```bash
npm run check   # node --check 两个脚本
npm test        # node --test，16 个用例
```

- 2026-12-18 在 Windows 11、Node v24.19.0 上：`npm run check` 通过；`npm test` **16 passed, 0 failed**
- 用例覆盖：PreToolUse / PermissionRequest 输出契约、空/畸形/事件不匹配输入、熔断状态 count/hash/非监护/TTL、allow-webfetch 的 dry-run/写入/幂等/参数边界/`--all` 确认/`--restore`/cwd 推断/异常 ruleset 拒绝/`--list-projects`
- CI：`.github/workflows/ci.yml` 在 ubuntu-latest 与 windows-latest × Node 22.x/24.x 上运行 `npm run check` 与 `npm test`
- 未在本机直接验证：macOS 原生运行；ZCode 升级后的 hook schema 变化（若遇差异，以 `zcode.cjs` 的 Hook 输出 schema 为准）

## 许可

[MIT](./LICENSE)
