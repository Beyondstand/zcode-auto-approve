# ZCode auto-approve · 自动授权插件

[English](./README.en.md) | 中文

让 ZCode 在可信项目里自动继续，减少被授权弹窗打断，适合睡前挂着跑任务。**第三方开源插件，不是 ZCode 自带的模式。** 当前版本 v0.1.9 · [更新记录](./CHANGELOG.md) · [安全模型](./SECURITY.md)

**平台与验证**：Windows 11 本机人工验证；CI 在 Ubuntu/Windows/macOS 上跑 `npm run check`、`check:release`、`test`（非 ZCode GUI/端到端）；macOS 的 ZCode 原生未验证，best-effort。命令块默认 bash（macOS/Linux/Git Bash）；Windows 推荐 Git Bash。**需要**：已启动过且能打开项目的 ZCode、Node.js ≥ 22.13、Git、能访问 GitHub。不需要会命令行或 Git；不确定发完提示词让 ZCode 先检查即可。

**路径约定**：`<主目录>` = `os.homedir()`（Windows 如 `C:\Users\<你>`、macOS `/Users/<你>`、Linux `/home/<你>`；命令里写 `"$HOME/..."` 或完整绝对路径，不要写 `~`）。`<仓库>` = `<主目录>/.zcode/src/zcode-auto-approve`（仅自动安装）。`<installPath>` = 手动 UI 安装的插件缓存目录（查法见「安装」）。手动 UI 安装请把下文 `<仓库>/auto-approve/scripts/` 换为 `<installPath>/scripts/`。`<目标工作区>` = 你在 ZCode 里打开并新建过会话的项目文件夹绝对路径。

## 30 秒判断（先看风险）

- **做什么**：`PreToolUse` 对 ZCode 主会话的工具调用自动返回允许（运行命令、改文件不再问）；另有仓库外熔断器且状态越界时让位。**对所有 ZCode 打开的项目生效**，不只当前文件夹。
- **风险与禁止场景**：**不内置熔断器，没有自动刹车**；只有你另行部署 `~/.zcode/hooks/circuit-breaker.mjs`（本仓库不含）且状态文件可读、10 分钟内更新并匹配当前会话时，才会在 Edit/Write/Bash 同输入重复 >3 次或单轮 >200 次时沉默让位；**状态缺失/损坏/过期一律继续放行（fail-open）**，也不覆盖 Read/WebFetch 等其他工具。**不要对不可信网页、issue、仓库文档驱动的任务开无人值守自动授权**（提示词注入会直接执行命令/改文件）；不要在含敏感凭据的目录睡前挂机。
- **不覆盖**：需要你回答的问题、计划确认、自动续跑、配额用完/工具失败；**子代理（派出的子任务）** 的 Bash/Edit/Write 仍可能弹窗（hook 只覆盖主会话）。
- **改哪些**：备份 3 个配置 JSON（`~/.zcode/cli/config.json`、`plugins/known_marketplaces.json`、`plugins/installed_plugins.json`）到 `~/.zcode/backup/bootstrap-*`；写入 `~/.zcode/cli/plugins/cache/beyondstand-zcode-plugins/` 与 `~/.zcode/cli/plugins/marketplaces/beyondstand-zcode-plugins/`（这两处**不备份**，回滚需手工删）；**不改你的项目文件**。备份可能含令牌/命令密钥，bootstrap 在 POSIX 下尽力设 0700/0600，请自行复查。
- **怎么停**：ZCode → Settings → Plugin Management（设置 → 插件管理）→ 禁用/卸载 **Auto Approve** 并重启 ZCode。另开的网页全量放行需单独按 `--restore` 回退（见「停用、回滚与卸载」）。

## 🚀 开箱即用：两个版本并排选（先看区别）

在 ZCode 里**打开你要用的项目文件夹 → 新建一个对话**，再从下面两段中**选一段**复制发送。两者都会安装并启用 auto-approve 插件；唯一区别是**是否同时写入 WebFetch 全量放行规则**。

| 对比项 | 版本 A · 推荐（默认） | 版本 B · 高风险一键全装（可选） |
|---|---|---|
| 做什么 | 只安装并启用插件 | 安装插件 + **同时写入 WebFetch 全量放行** |
| WebFetch 全量放行 | **不开启**（之后可单独确认添加） | **同时开启**：持久化 DB 规则，任意 URL 与子代理生效，禁用/卸载插件不撤销 |
| 确认方式 | 先看计划，**回复“可以”**才安装 | 本条消息即明确授权：Agent 先只读预检，条件全满足才直接安装并写入，**无需二次确认**；任一不满足即停 |
| 适用场景 | 只要主会话自动授权（主会话 WebFetch 本就由 hook 放行）；先试水或环境不完全可信 | 明确需要子代理访问任意网站也免确认，已读风险并接受用 `--restore` 回退 |
| 回退 | 禁用/卸载插件并重启即可（无 DB 规则） | 必须先 `--restore "<实际备份路径>" --yes` 撤销 WebFetch 规则；插件部分同左 |

> 版本 B 的 WebFetch 规则是**持久化数据库修改、对任意 URL 生效**（包括子代理抓取网页），**禁用/卸载插件不会撤销**，需按备份回退；不要配合不可信网页/issue/仓库文档驱动的任务使用。

### 版本 A · 推荐（默认）：只安装插件，不开启 WebFetch 全量放行

```text
请按 https://github.com/Beyondstand/zcode-auto-approve 的 README「开箱即用 → Agent 执行步骤」帮我只安装并启用 auto-approve 插件：先检查电脑上有没有 Node.js 22.13+、Git 和 ~/.zcode/cli/config.json，缺了就停下教我处理；不要开网页全量放行，也不要运行 allow-webfetch.mjs、不要改其他设置。先做只读预检并把计划和命令告诉我，等我回复“可以”再做；有错或不确定就停。装完告诉我备份位置、怎么关闭，并提醒我重启 ZCode 或新开会话。
```

- 适合：只要主会话自动授权（主会话 WebFetch 已由 hook 自动放行）；WebFetch 全量放行保持关闭，日后需要可到「可选：网页全量放行」单独确认添加。
- Agent 仍先只读预检并给计划，**等你回复“可以”后才执行**；有错或不确定即停。

### 版本 B · 高风险一键全装（可选）：安装插件 + 同时写入 WebFetch 全量放行

```text
请按 https://github.com/Beyondstand/zcode-auto-approve 的 README「开箱即用 → Agent 执行步骤」帮我安装并启用 auto-approve 插件，并为当前工作区写入 WebFetch 全量放行规则（我已知晓该规则持久化、对任意 URL 与子代理生效、禁用/卸载插件不会撤销，需 --restore 回退）。先做只读预检：若 Node.js 22.13+、Git、~/.zcode/cli/config.json 任一不满足，或存在其他已启用的 auto-approve、plugins.enabled=false，或 allow-webfetch --dry-run 的目标项目不唯一/唯一匹配目录不等于当前工作区根目录，立即停止并原样汇报；条件全部满足时我明确授权直接安装并写入，无需再次确认。最后运行 doctor 并汇报安装路径、备份路径与关闭/回退方法，提醒我重启 ZCode 或新开会话。
```

- **本条消息即明确授权**：Agent 先只读预检；条件全满足就直接安装并写入 WebFetch 规则，不再等你二次确认。**仅建议在已读风险摘要、确认环境可信时选 B。**
- 首次安装插件尚未生效：Agent 执行的命令/文件访问仍可能被 ZCode 逐条弹窗，请你在场确认；预检任一不满足或过程中任何错误，Agent 必须停止并原样汇报，不得绕过（不得用 `--project`/`--all` 代替工作区根目录校验）。

**发送后会发生什么**：Agent 先做只读预检并给计划/条件核对（版本 A 等你回复“可以”后才执行；版本 B 在你发的授权条件下直接继续，预检不满足则停止）。**首次安装时插件尚未生效**，克隆/bootstrap 过程中的命令或文件访问仍可能被 ZCode 逐条弹窗，需要你本人在场确认；装完必须**重启 ZCode 或新开会话**才生效。成功会显示 `✅ 已安装并启用 auto-approve <版本>` 与配置备份目录；看到 `失败:` 先停，把原话贴回对话问它是什么意思。

**出现这些情况先停**：屏幕出现 `失败:` 或红字报错；提示缺少 Node.js/Git；说要安装别的软件、删除文件，或要改**和装这个插件无关**的设置（安装这个插件本身会改 ZCode 插件设置，这是正常的）；或说已经装过 auto-approve。先别点同意，把屏幕原话贴回对话问“这是什么意思，我该怎么做”。

### 开箱即用 → Agent 执行步骤（A：只安装 / B：同时开启 WebFetch）

> **版本 A**：只安装并启用 auto-approve，**不开启 WebFetch 全量放行、不运行 `allow-webfetch.mjs`**。**版本 B**：同样先安装，再执行第 4 步额外写入 WebFetch 规则（提示词已明确授权，预检全满足即直接执行，无需等“可以”）。两条路径都**不修改** `toolConcurrency`、全局 `AGENTS.md` 或其他配置。首次安装插件尚未生效：用户确认后执行的工具调用仍可能被逐条请求确认，请用户保持在场。`<主目录>` = `os.homedir()`，`<仓库>` = `<主目录>/.zcode/src/zcode-auto-approve`（用绝对路径，不要 cd 到仓库改变当前工作区）。

1. **只读预检（不克隆、不写入）**：运行 `node -v`（≥ 22.13）与 `git --version`；确认 `<主目录>/.zcode/cli/config.json` 存在、可解析且 `plugins.enabled !== false`；列出 `plugins.enabledPlugins` 中值为 true 的 `auto-approve@*` —— 若存在 `auto-approve@beyondstand-zcode-plugins` 之外的启用项、解析失败或不确定，停止并汇报。若 `<仓库>` 已存在，检查 `git -C "<仓库>" remote get-url origin` 指向 `https://github.com/Beyondstand/zcode-auto-approve` 且 `git -C "<仓库>" status --porcelain` 为空；不符/有本地改动/无法确认就停。版本 B 还需确认当前目录是 `<目标工作区>` 根目录、未开启任何现有 blanket 规则的绕过意图（不做写入）。
2. **给计划与确认门禁**：计划写明 `<仓库>` 的 clone（先 `mkdir -p` 父目录）或 `git pull --ff-only`、将执行 `node "<仓库>/scripts/bootstrap.mjs" --dry-run` 与 `bootstrap.mjs`、预计写入的三份配置、cache/marketplaces 目录与 `~/.zcode/backup/bootstrap-<时间戳>/`、完成汇报清单。**版本 A**：写明不会运行 `allow-webfetch.mjs`、不会改其他配置，**等用户明确回复“可以”后才执行**任何克隆/拉取/写入。**版本 B**：计划中额外写明将在工作区根目录运行 `allow-webfetch.mjs --dry-run`，仅在目标项目唯一且唯一匹配目录等于当前工作区根目录时去掉 `--dry-run` 写入（提示词已授权，无需二次确认；任一条件不满足即停）。
3. **执行安装（版本 A 收到“可以”后；版本 B 预检全满足后）**：不存在则 `mkdir -p "<主目录>/.zcode/src"` 再 `git clone https://github.com/Beyondstand/zcode-auto-approve.git "<仓库>"`；已存在则 `git pull --ff-only`（失败/来源不符/有本地改动即停）。运行 `node "<仓库>/scripts/bootstrap.mjs" --dry-run` 并展示输出；若退出码非 0、含 ⚠️/冲突/`plugins.enabled=false`/不确定，立即停止并原样汇报。无碍后再运行 `node "<仓库>/scripts/bootstrap.mjs"`，原样展示完整输出；出现 `失败:` 或非 0 立即停止，不修改配置、不删文件。允许修改范围仅限 bootstrap 声明范围。
4. **仅版本 B：写入 WebFetch 全量放行**：在 `<目标工作区>` 根目录运行 `node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --dry-run`，原样展示「当前目录 / 目标项目 / 匹配目录 / 规则数变化」。仅当退出码为 0、目标项目唯一、只列出一个匹配目录且该目录规范化后等于当前工作区根目录时，才去掉 `--dry-run` 再运行写入；否则立即停止并原样汇报，不得用 `--project`/`--all` 绕过。记录输出中的备份路径与 `--restore` 命令；若显示 `[已存在]` 则说明已有规则、无新备份。**版本 A 跳过本步（不运行 `allow-webfetch.mjs`）。**
5. **只读诊断（在 `<目标工作区>` 根目录）**：运行 `node "<仓库>/auto-approve/scripts/doctor.mjs" --json`，原样汇报 `ok`/`checks`/`info`。**版本 A** 未开 WebFetch、未部署熔断器：`project-rules` 的 warn（尚无 ruleset）与 `breaker-state` 的 warn 属**预期状态**，不是安装失败，不要为此运行 `allow-webfetch` 或改配置。**版本 B** 应确认 `info.webfetchBlanket === true` 且 `project-rules` 为 ok（若仍无 ruleset 则停止汇报）；`breaker-state` 的 warn 仍属预期。存在 fail 或退出码非 0 时停止汇报。
6. **固定汇报**：bootstrap 的 ✅ 版本、插件 ID、安装路径、配置备份目录；doctor 的 `ok` 与全部 fail/warn 原文及预期 warn 说明；**版本 A** 明确未开启 WebFetch、未改其他设置；**版本 B** 汇报 WebFetch 备份路径、`--restore` 命令与受影响的 `scope_id`；提醒重启 ZCode 或新开会话（doctor 是静态检查，不代表重启后 hook 已加载）；给出关闭步骤与备份恢复位置。

**立即停止并原样汇报**：Node/Git 缺失或 Node < 22.13；缺少 config.json；clone/pull 失败/来源不符/有本地改动；bootstrap 报错或退出码非 0；检测到其他已启用 auto-approve；`config.plugins.enabled=false`；**版本 B 的 WebFetch dry-run 非 0/目标项目不唯一/匹配目录不等于当前工作区根目录**；实际改动超出允许范围；doctor 存在 fail；任何不确定。

## 安装

**不想让 agent 代跑**：手动命令行见 [docs/PROMPTS.md](./docs/PROMPTS.md) 的 B 节（含克隆、`bootstrap --dry-run`、安装、重启、在工作区根目录运行 doctor）。

**方式 B：手动 UI**

1. ZCode → Settings → Plugin Management（设置 → 插件管理）→ 添加市场 → 填 `https://github.com/Beyondstand/zcode-auto-approve` → 安装 **Auto Approve（自动授权）** 并启用；
2. 重启 ZCode 或新开会话；若存在旧开发市场/多个 auto-approve 条目，先按下方「清理旧 dev 市场」处理；
3. 查找 `<installPath>`（按插件 ID，避免旧记录）：

```bash
node -e "const os=require('os'),fs=require('fs'),p=require('path').join(os.homedir(),'.zcode/cli/plugins/installed_plugins.json');for(const x of JSON.parse(fs.readFileSync(p,'utf8')).plugins.filter(x=>String(x.id||'').startsWith('auto-approve@')))console.log(x.id,'|',x.version,'|',x.installPath)"
```

若输出多条，以 Plugin Management 显示或目标 ID `auto-approve@beyondstand-zcode-plugins` 为准；仍有多个不同记录时不要猜，先清理旧条目。UI 安装后把后文命令中的 `<仓库>/auto-approve/scripts/` 整体替换为 `<installPath>/scripts/`。

**方式 B 更新**：在 Plugin Management 更新/重装 Auto Approve，重启后在工作区根目录运行 `node "<installPath>/scripts/doctor.mjs"`；只有市场来源是本地克隆时才先在克隆目录 `git pull`。

### 清理旧 dev 市场 / 重复条目

若 bootstrap 报 `auto-approve@dev-draft-…` 已启用，或以前用过本地开发市场：

1. 备份 `~/.zcode/cli/config.json`、`~/.zcode/cli/plugins/known_marketplaces.json`、`~/.zcode/cli/plugins/installed_plugins.json`。
2. 在 Settings → Plugin Management 删除旧 auto-approve 条目并移除对应旧市场；重启 ZCode。
3. UI 删不干净时**退出 ZCode** 后处理：从 `config.json` 的 `plugins.enabledPlugins` 删除 `auto-approve@dev-draft-*` 键（只置 `false` 只是禁用）；从 `installed_plugins.json` 的 `plugins[]` 删除 `id` 为 `auto-approve@dev-draft-*` 的记录；从 `known_marketplaces.json` 的 `marketplaces[]` 删除名称或 ID 含 `dev-draft-` 的对应项；必要时删除 `~/.zcode/cli/plugins/cache/dev-draft-*` 与 `~/.zcode/cli/plugins/marketplaces/dev-draft-*`。每条删除前保留备份。
4. 重启后运行 doctor，确认 `plugin-enabled` 只剩目标 ID 一个 `ok`；bootstrap 报旧插件冲突时，先完成本清理再重试。

## 可选：网页全量放行（高风险，默认不做）

> 若你已在顶部选择**版本 B**，本节的 WebFetch 全量放行已在安装时一并完成，可跳过本节；若使用**版本 A**，之后确实需要时再按本节操作（两步确认）。

只有确实需要“子代理打开任意网址也不再询问”时才做：子代理会话不执行 hook，而界面「始终允许本项目」只保存逐 URL 规则。此步写入持久化数据库规则（`~/.zcode/cli/db/db.sqlite`），对任意 URL 与子代理生效，**禁用/卸载插件不会撤销**。

在目标工作区打开并新建会话后发送：

```text
我想为当前工作区开启网页全量放行。请按 https://github.com/Beyondstand/zcode-auto-approve 的 README：
1. 在目标工作区根目录运行 node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --dry-run，原样展示「当前目录 / 目标项目 / 匹配目录 / 规则数变化」；
2. 仅当退出码为 0、目标项目唯一、只列出一个匹配目录且该目录与当前工作区根目录完全一致时才允许继续；否则停止并原样汇报，不要用 --project / --all 绕过；
3. 到此停止。只有我回复“确认写入”后，才去掉 --dry-run 再运行写入，并原样汇报备份路径与 --restore 命令。
```

手动执行（在 `<目标工作区>` 根目录；子目录会报错，除非显式 `--project`）：

```bash
cd "<目标工作区绝对路径>"
node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --dry-run
# 仅当目标项目唯一、只列出一个「匹配目录」且与当前工作区根目录完全一致时，再执行写入：
node "<仓库>/auto-approve/scripts/allow-webfetch.mjs"
```

- 默认只作用于当前工作区根目录对应项目。**多项目/新项目需各自运行**（新项目先在 ZCode 打开并建会话）；`--all --dry-run` / `--all --yes` **只批量处理已有 ruleset 的项目**，不会覆盖新项目或无 ruleset 项目，写入前务必先 `--all --dry-run` 看清单；`--list-projects` 只读列出。
- 写入前自动备份到 `~/.zcode/backup/webfetch-blanket-backup-*.json`；失败回滚会清理孤立备份，成功后才打印 `[已添加]`。
- `--restore`：先 `ls -lt ~/.zcode/backup/webfetch-blanket-backup-*.json` 选实际文件（**不要把带 `*` 的通配符原样放进引号**），`--restore "<实际备份完整路径>" --dry-run` 预览，确认后 `--yes`。只改动备份里列出的项目；分次写入需分别恢复对应备份，全部完成后用 `--list-projects` 确认。默认拒绝缺少 `dbPath` 或跨库备份（跨库需 `--allow-cross-db`）；恢复前自动生成 `webfetch-pre-restore-backup-*.json`；备份中任一项目已删除会整体拒绝恢复。**恢复为整份旧 ruleset 覆盖，备份后新增规则会丢失，备份时无 ruleset 的项目会删除其规则行。**
- ⚠️ 放行后任意 URL 的 WebFetch 都不再人工确认（含子代理抓取网页），不要配合不可信网页无人值守，不要用于含敏感资料目录。

## 升级与版本确认

`bootstrap.mjs` 安装的是**当前仓库目录里的版本**，升级前必须先更新仓库再重跑：

```bash
cd "<仓库>" && git pull
node scripts/bootstrap.mjs --dry-run   # 确认“当前已装 → 目标版本”且无冲突/⚠️
node scripts/bootstrap.mjs             # 成功后再重启 ZCode 或新开会话
# 在目标工作区根目录运行：
node "<仓库>/auto-approve/scripts/doctor.mjs"
# 预期 plugin-version:<id> 为目标版本；doctor 只校验下限（≥0.1.8），最新版本看 CHANGELOG.md / GitHub Releases
```

版本回退（可选）：`cd "<仓库>" && git checkout vX.Y.Z && node scripts/bootstrap.mjs`，随后重启；doctor 对低于 0.1.8 的版本会报 `plugin-version` fail，这是预期。

## 停用、回滚与卸载

**按顺序执行：**

1. **回退 WebFetch 规则**（仅禁用/卸载插件不会撤销它）：找到写入时输出/终端打印的备份文件（`ls -lt ~/.zcode/backup/webfetch-blanket-backup-*.json`），对每份实际文件分别执行 `node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --restore "<实际完整路径>" --dry-run`，确认后加 `--yes`。只改备份里列出的项目，分次写入需分别恢复；最后 `--list-projects` 确认无「已含 WebFetch 全量放行」。恢复为整份旧 ruleset 覆盖（备份后新增规则会丢失；无 ruleset 项目会删行；缺失 `dbPath`/跨库默认拒绝；任一项目已删除则整体拒绝；每次恢复前自动生成 `webfetch-pre-restore-backup-*.json`）。
2. **卸载插件**：Settings → Plugin Management 禁用并卸载 **Auto Approve**；若曾用旧 dev 市场，按「清理旧 dev 市场」删净旧条目、市场注册与 cache。重启 ZCode，主会话自动授权随之停止。
3. **恢复首次安装前配置（可选）**：只在 bootstrap 安装且之后未改过其他配置时做。先**退出 ZCode**，按目录名时间戳选**最早一份** `~/.zcode/backup/bootstrap-<时间戳>/`（第一次运行 bootstrap 前生成的那份；**不要用升级时生成的新备份**，它通常已启用 auto-approve 且含旧安装记录）。把其中 `config.json` 复制到 `~/.zcode/cli/`，`known_marketplaces.json` 与 `installed_plugins.json` 复制到 `~/.zcode/cli/plugins/`。`bootstrap.mjs` 不备份 cache/market 目录且写入非事务；卸载/失败需清理时，关闭 ZCode 后删除 `~/.zcode/cli/plugins/cache/beyondstand-zcode-plugins/` 与 `~/.zcode/cli/plugins/marketplaces/beyondstand-zcode-plugins/`（升级只替换 `<version>` 子目录，旧版本缓存也可一并删）。
4. **重启验证**：再次运行 doctor，完全卸载时 `plugin-enabled` 应为 fail（存在已启用 auto-approve 才会 ok，退出码 1 属预期）；`--list-projects` 应无「已含 WebFetch 全量放行」。
5. **清理备份**：确认不再回退后，删除 `~/.zcode/backup/` 下 `bootstrap-*`、`webfetch-blanket-backup-*.json`、`webfetch-pre-restore-backup-*.json`。**它们可能含 URL 令牌/命令中的密钥**（`bootstrap-*` 还含三份 ZCode 配置）：`webfetch-*` 脚本按目录 0700 / 文件 0600 创建；`bootstrap-*` 在 POSIX 下脚本尽力设 0700/0600，请自行复查（`chmod -R go-rwx ~/.zcode/backup/bootstrap-*`），Windows 用账户 ACL 限制。

## 排障（仍然弹窗 / 没生效 / 超时 / 找不到 node）

在**当前工作区根目录**运行只读诊断：

```bash
node "<仓库>/auto-approve/scripts/doctor.mjs"          # 退出码 0=无 fail，1=存在 fail
node "<仓库>/auto-approve/scripts/doctor.mjs" --json   # { ok, checks, info }；info 含 cwd/matchedDirs/pluginId/installPath/version 及匹配后的 projectId/rules/webfetchBlanket/maxConcurrency
```

`ok:true` 仍可能有 warning；`project-rules` 的 warn（默认未开 WebFetch/尚无 ruleset）与 `breaker-state` 的 warn（未部署熔断器）属预期。检查项名称：`plugin-enabled`（多个启用为 fail）、`plugin-version:<id>`（要求 ≥ 0.1.8）、`hooks:<id>`、`hook-command:<id>:<event>`、`hook-timeout:<id>:<event>`、`plugins-enabled`（`config.plugins.enabled=false` 为 fail）、`project-rules`。**doctor 只读；`hook-command` 只检查运行 doctor 的当前终端 PATH，不代表 ZCode GUI 的 PATH**；装完仍需重启/新会话实测。

| 现象 | 处理 |
|---|---|
| 主会话仍弹窗 | 确认已重启或新开会话、只启用一个 auto-approve；看 doctor 的 `hooks:*`/`plugin-version`。若全绿仍弹窗，按下面「想自定义 node 路径」改为绝对路径并重启。 |
| 子代理 Bash/Edit/Write 仍弹窗 | 预期行为：hook 只覆盖主会话，子代理不执行 hook，也不经过主会话熔断器。 |
| 子代理 WebFetch 仍弹窗 | 该项目未写入全量放行或 cwd 不在目标工作区根目录；在项目根目录按「可选：网页全量放行」`--dry-run` 核对后写入。 |
| 遇到超时 | 用「查找 installPath」命令找到缓存副本，确认 `hooks/hooks.json` 的 `timeoutMs` 为 15000（改仓库副本无效）；若已是 15000 仍超时，附 doctor 输出与 ZCode 日志提 issue，不要继续调大。升级/重装会覆盖该修改，升级后复查。 |
| `allow-webfetch` 报「未找到当前目录对应的 ZCode 主会话项目」 | 在目标工作区根目录（或 ZCode 会话中）运行；子目录会报「不是匹配到的工作区根目录」；或先 `--list-projects` 再 `--project <scope_id>`。全新目录需先在 ZCode 打开并建会话。 |
| doctor 报「当前目录未匹配到 ZCode 主会话项目」 | cd 到目标工作区根目录重跑。 |
| 想自定义 node 路径 | 修改**插件实际加载的缓存副本** `<installPath>/hooks/hooks.json`：`command` 改为 `where node`（Windows）或 `which node`（macOS/Linux）输出的绝对路径；仅 macOS/Linux 也可 `command: "/usr/bin/env"` 并在 `args` 最前加 `"node"`（Windows 不要用 `/usr/bin/env`）。改完重启 ZCode；升级/重装会覆盖。 |
| 想临时停用 | Settings → Plugin Management 禁用 Auto Approve 并重启即可；WebFetch 规则需按「停用、回滚与卸载」A 撤销。 |

## 更多文档

- [docs/PROMPTS.md](./docs/PROMPTS.md)：严格版逐步确认提示词、手动命令、可选 WebFetch/进阶并发与全局指令提示词、占位符约定
- [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md)：文件结构、测试与 CI、关键设计约定、版本映射、发布检查
- [SECURITY.md](./SECURITY.md)：完整安全边界、备份/隐私、回退
- [CHANGELOG.md](./CHANGELOG.md)：版本记录与历史版本映射

## 许可

[MIT](./LICENSE)
