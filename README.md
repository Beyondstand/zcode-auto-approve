# ZCode auto-approve · 自动授权插件

[English](./README.en.md) | 中文

让 ZCode 在可信项目里自动继续，减少被授权弹窗打断，适合睡前挂着跑任务。**第三方开源插件，不是 ZCode 自带的模式。**

> **先看风险（30 秒）**
> - **不内置熔断器**：安装后主会话中经 `PreToolUse` 的权限询问（含运行命令、改文件）会直接放行；未自行部署 `~/.zcode/hooks/circuit-breaker.mjs` 时没有自动兜底。
> - **不覆盖**：需要你回答的问题、计划确认、自动续跑、配额耗尽/工具失败；**子代理**的 Bash/Edit/Write 等仍可能弹窗（hook 只覆盖主会话）。
> - **网页全量放行（WebFetch）默认不做**：它是独立可选项，写入持久化数据库规则，对任意 URL 与子代理生效，**禁用/卸载插件不会撤销**，需按备份 `--restore` 回退。
> - 自动备份只保存 **ZCode 配置**（`~/.zcode/backup/bootstrap-*`），不备份你的项目文件。只建议在可信项目使用。
> - 完整安全模型见 [SECURITY.md](./SECURITY.md)。

## 🚀 开箱即用：复制这段话发给 ZCode（只安装插件）

先在 ZCode 里**打开你要用的项目文件夹 → 新建一个对话**，然后发送：

```text
请按 https://github.com/Beyondstand/zcode-auto-approve 的 README「开箱即用」帮我安装并启用 auto-approve 插件：先检查 Node.js 22.13+ 与 Git，缺了就停下告诉我怎么装；把仓库克隆到 <主目录>/.zcode/src/zcode-auto-approve，运行 node scripts/bootstrap.mjs 安装；只安装插件，不要开网页全量放行，也不要改其他设置。动手前先把计划告诉我，等我回复“可以”再开始；有错就停。完成后告诉我备份位置和怎么关闭。
```

**前置**：ZCode 已启动过且能打开项目；**Node.js ≥ 22.13**；**Git**；能访问 GitHub。`<主目录>` 指 `os.homedir()` 的结果（Windows 如 `C:\Users\<你>`，macOS `/Users/<你>`，Linux `/home/<你>`，不要把 `~` 原样传给 shell）。平台：Windows 11 本机验证；CI 覆盖 Ubuntu + Windows；macOS 仅 best-effort（未原生验证）。

**发送后会发生什么**

1. Agent 会先检查前置条件并把计划告诉你，**等你回复“可以”后才开始**。ZCode 可能请你确认运行命令或读取设置：确认它是在安装本插件再同意；若它要装其他软件、删文件或改别的设置，先拒绝并问清楚。
2. 成功时会显示 `✅ 已安装并启用 auto-approve <版本>`、安装路径与配置备份目录。若看到 `失败:`，先停，把原文发给 ZCode 让它解释。
3. 装完后请**重启 ZCode 或新开会话**让 hook 生效（WebFetch 规则写入后才立即生效）。若新会话仍弹窗，按下方「排障」检查 GUI 的 PATH。

**这些情况先停**：提示找不到 Node.js/Git、克隆失败、`bootstrap` 报错、检测到其他已启用的 auto-approve、`plugins.enabled=false`、它列出的项目不是你刚打开的、或它要改其他配置。停下后把屏幕内容发给 ZCode 问“这是什么意思，我该怎么做”，不要继续点同意。

## 它做什么 / 不覆盖什么

**做什么**：`PreToolUse` 钩子对主会话工具调用输出 `permissionDecision: "allow"`（`command: "node"`，`timeoutMs: 15000`）；已部署熔断器且状态越界时保持沉默让位（同输入重复 >3 次；单轮 Edit/Write/Bash >200 次 ask、>800 次 deny）。空/畸形输入与内部异常一律静默退出。附带 `allow-webfetch.mjs`（项目级 WebFetch 放行）与只读 `doctor.mjs`。

**不覆盖**：用户提问与确认、计划确认、自动续跑、模型配额/工具失败；子代理不执行 hook，只有 WebFetch 由项目规则补位。

## 安装

### 方式 A：自动（已在上方提示词里；也可手动执行）

```bash
# 固定安装到 <主目录>/.zcode/src/zcode-auto-approve（不要克隆进当前项目）
mkdir -p "$HOME/.zcode/src"
git clone https://github.com/Beyondstand/zcode-auto-approve.git "$HOME/.zcode/src/zcode-auto-approve"
node "$HOME/.zcode/src/zcode-auto-approve/scripts/bootstrap.mjs" --dry-run
node "$HOME/.zcode/src/zcode-auto-approve/scripts/bootstrap.mjs"
# 安装后在当前工作区根目录确认健康状态：
node "$HOME/.zcode/src/zcode-auto-approve/auto-approve/scripts/doctor.mjs"
```

`bootstrap.mjs` 会：预检 Node ≥ 22.13；若检测到其他已启用的 `auto-approve@*` 或 `config.plugins.enabled=false` 则**中止且不写入**；备份 `config.json`、`known_marketplaces.json`、`installed_plugins.json` 到 `~/.zcode/backup/bootstrap-<时间戳>/`；复制插件到 `~/.zcode/cli/plugins/cache/beyondstand-zcode-plugins/auto-approve/<version>/` 与对应 `marketplaces/`；注册市场并启用 `auto-approve@beyondstand-zcode-plugins`。`--dry-run` 显示当前已装版本 → 目标版本、缓存/备份目录与冲突。**安装 hook 后请重启 ZCode 或新开会话。**

### 方式 B：手动 UI

ZCode → Settings → Plugin Management（设置 → 插件管理）→ 添加市场 → 填仓库地址 `https://github.com/Beyondstand/zcode-auto-approve` → 安装 **Auto Approve（自动授权）** 并启用 → 重启 ZCode / 新开会话。手动方式不会自动开启网页全量放行。

查找安装目录（按插件 ID，避免旧记录）：

```bash
node -e "const os=require('os'),fs=require('fs'),p=require('path').join(os.homedir(),'.zcode/cli/plugins/installed_plugins.json');for(const x of JSON.parse(fs.readFileSync(p,'utf8')).plugins.filter(x=>x.id==='auto-approve@beyondstand-zcode-plugins'))console.log(x.version,'|',x.installPath)"
```

## 可选：网页全量放行（高风险，默认不做）

只有确实需要“子代理打开任意网址也不再询问”时才做。原因是子代理会话不执行 hook，而界面「始终允许本项目」只保存逐 URL 的规则。此步写入持久化 DB 规则（`~/.zcode/cli/db/db.sqlite`），**禁用/卸载插件不会撤销**。

在目标工作区打开并新建会话后发送：

```text
我想为当前工作区开启网页全量放行。请按 https://github.com/Beyondstand/zcode-auto-approve 的 README 先做只读预检：在当前工作区根目录运行 node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --dry-run，把「当前目录 / 目标项目 / 匹配目录 / 规则数变化」原样给我看，然后停止。只有我回复“确认写入”后，才真正写入并汇报备份路径与 --restore 命令。
```

手动执行（`<仓库>` = `~/.zcode/src/zcode-auto-approve`；`<installPath>` 仅 UI 安装时需要）：

```bash
cd "<目标工作区绝对路径>"
node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --dry-run
# 仅当目标项目唯一、只列出一个「匹配目录」且与当前工作区根目录完全一致时，再执行写入：
node "<仓库>/auto-approve/scripts/allow-webfetch.mjs"
```

- 默认只作用于当前工作区对应项目；**多项目/新项目需各自运行**（新项目先在 ZCode 打开并建会话）。`--all --dry-run` 预览已有 ruleset 的项目，`--all --yes` 写入；`--list-projects` 只读列出项目。
- 写入前自动备份到 `~/.zcode/backup/webfetch-blanket-backup-*.json`；失败回滚会清理孤立备份，成功后才打印 `[已添加]`。
- `--restore <备份.json> --dry-run` 预览、`--restore <备份.json> --yes` 执行；默认拒绝跨库/缺少 `dbPath` 的备份（跨库需 `--allow-cross-db`），恢复前自动备份当前状态，**恢复为整份旧 ruleset 覆盖，备份后新增规则会丢失**。
- ⚠️ 放行后任意 URL 的 WebFetch 都不再人工确认（含子代理抓取网页），不要配合不可信网页无人值守，也不要用于含敏感资料的目录。

## 升级与版本确认

`bootstrap.mjs` 安装的是**当前仓库目录里的版本**；升级前必须先更新仓库再重跑，只重跑旧目录不会升级：

```bash
cd "<仓库>" && git pull
node scripts/bootstrap.mjs --dry-run
node scripts/bootstrap.mjs
# 重启 ZCode 或新开会话后，在目标工作区根目录运行：
node "<仓库>/auto-approve/scripts/doctor.mjs"
```

手动 UI 安装：先在仓库目录 `git pull`（若市场来源为本地克隆），在 Plugin Management 更新/重装 Auto Approve，重启后运行 doctor 确认。若存在旧开发市场条目（如 `auto-approve@dev-draft-…`）或多个已启用项：先在 Plugin Management 禁用并卸载旧条目/旧市场，重启，再用 doctor 确认 `plugin-enabled` 只有一个 `ok`；UI 删不干净时，备份 `config.json` 后把旧 `enabledPlugins` 键改为 `false`。当前版本见 [CHANGELOG.md](./CHANGELOG.md)（最新 v0.1.7）。

## 停用与回滚 / 卸载

**A. 撤销 WebFetch 全量放行**（仅禁用/卸载插件不会撤销它）

```bash
node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --restore "<webfetch-blanket-backup-*.json>" --dry-run
node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --restore "<webfetch-blanket-backup-*.json>" --yes
```

恢复作用于备份文件包含的**所有项目**（`--all` 生成的备份可能有多个项目）；备份时没有 ruleset 的项目会被删除其规则行；先看 dry-run 输出。每次恢复前还会自动生成 `webfetch-pre-restore-backup-*.json`。

**B. 禁用或卸载插件**

1. ZCode → Settings → Plugin Management：禁用并卸载 **Auto Approve**；一并移除旧开发市场/旧条目。重启 ZCode，主会话自动授权随之停止。
2. 如需恢复安装前配置（仅 bootstrap 安装且之后未改过其他配置）：退出 ZCode，把 `~/.zcode/backup/bootstrap-<时间戳>/` 中的 `config.json`、`known_marketplaces.json`、`installed_plugins.json` 复制回原位置（`config.json` 到 `~/.zcode/cli/`，另两个到 `~/.zcode/cli/plugins/`）。`bootstrap.mjs` 不备份 cache/market 目录且写入非事务，必要时手工删除 `~/.zcode/cli/plugins/cache/beyondstand-zcode-plugins/` 与 `marketplaces/beyondstand-zcode-plugins/`。
3. 确认不再需要回退后，清理 `~/.zcode/backup/` 下的 `bootstrap-*`、`webfetch-blanket-backup-*.json`、`webfetch-pre-restore-backup-*.json`——**它们可能包含 URL 令牌/命令中的密钥**，请限制访问（POSIX 下建议目录 0700 / 文件 0600）。

## 排障（仍然弹窗 / 没生效 / 超时 / 找不到 node）

先在**当前工作区根目录**运行只读诊断并附上输出：

```bash
node "<仓库>/auto-approve/scripts/doctor.mjs"          # 退出码 0=无 fail，1=存在 fail
node "<仓库>/auto-approve/scripts/doctor.mjs" --json   # { ok, checks, info }；info 含 pluginId/installPath/version/projectId/rules/webfetchBlanket
```

`ok:true` 仍可能有 warning，请检查 `checks[].name`：`plugin-enabled`（只应有一个 auto-approve 且 ok）、`plugin-version:<id>`（要求 ≥ 0.1.7）、`hook-command:<id>`/`hook-timeout:<id>`、`hooks:<id>`、`project-rules`（是否已匹配当前项目且 WebFetch 全量放行）。常见现象：

| 现象 | 处理 |
|---|---|
| 主会话仍弹窗 | 确认已重启或新开会话、只启用一个 auto-approve；看 doctor 的 `hooks:*`/`plugin-version`。**doctor 的 `hook-command` 只检查当前终端 PATH，不代表 ZCode GUI 的 PATH**：若全绿仍弹窗，按下方把 `command` 改为绝对路径。 |
| 子代理 Bash/Edit/Write 仍弹窗 | 预期行为：hook 只覆盖主会话，子代理不执行 hook，也不经过主会话熔断器。 |
| 子代理 WebFetch 仍弹窗 | 该项目未写入全量放行或 cwd 不在目标工作区；`cd` 到项目后按「可选：网页全量放行」`--dry-run` 核对再写入。 |
| 遇到超时 | 确认缓存副本 `hooks/hooks.json` 的 `timeoutMs` 为 15000（改仓库副本无效）；升级/重装会覆盖该修改，升级后复查。 |
| 报“未找到当前目录对应的 ZCode 主会话项目” | 在目标工作区的 ZCode 会话中运行；或先 `--list-projects` 再 `--project <scope_id>`。全新目录需先在 ZCode 打开并建会话。 |
| 想自定义 node 路径 | 修改**插件实际加载的缓存副本** `hooks/hooks.json`：把 `command` 改为 `where node`（Windows）/ `which node`（macOS/Linux）输出的绝对路径；或 `command` 用 `/usr/bin/env` 并在 `args` 最前加 `"node"`。`process` 类型不能写 `/usr/bin/env node`。改完重载 ZCode；升级/重装会覆盖缓存修改。 |
| 想临时停用 | Settings → Plugin Management 禁用 Auto Approve 即可，无需删文件；WebFetch 规则需按「停用与回滚」A 撤销。 |

## 更多文档

- [docs/PROMPTS.md](./docs/PROMPTS.md)：严格版逐步确认提示词、手动命令、可选 WebFetch/进阶并发与全局指令提示词、占位符约定
- [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md)：文件结构、测试与 CI、版本映射、发布校验
- [SECURITY.md](./SECURITY.md)：完整安全边界、隐私与回退
- [CHANGELOG.md](./CHANGELOG.md)：版本记录与历史版本映射

## 许可

[MIT](./LICENSE)
