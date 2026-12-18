# ZCode auto-approve · 自动授权插件

[English](./README.en.md) | 中文

让 ZCode 在可信项目里自动继续，减少被授权弹窗打断，适合睡前挂着跑任务。这是第三方开源插件，不是 ZCode 自带的模式。当前版本 v0.1.10｜[更新记录](./CHANGELOG.md)｜[安全说明](./SECURITY.md)

**平台与验证**：Windows 11 本机人工验证；CI 在 Ubuntu/Windows/macOS 上只跑 `npm run check`、`check:release`、`test`，不是 ZCode GUI 实测；macOS 的 ZCode 原生行为未验证。命令块默认 bash（macOS/Linux/Git Bash），Windows 推荐 Git Bash。**需要**：已启动过且能打开项目的 ZCode、Node.js ≥ 22.13、Git、能访问 GitHub。不需要会命令行或 Git；不确定的话，把提示词发给 ZCode，它会先检查。

**路径约定**

- `<主目录>`：`os.homedir()`；命令里写 `"$HOME/..."` 或完整绝对路径，不要写 `~`。
- `<仓库>`：`<主目录>/.zcode/src/zcode-auto-approve`（仅自动安装）。
- `<installPath>`：手动 UI 安装的插件缓存目录（查法见「安装」）；UI 安装请把下文 `<仓库>/auto-approve/scripts/` 换成 `<installPath>/scripts/`。
- `<目标工作区>`：你在 ZCode 里打开并新建过会话的项目文件夹绝对路径。

## 先看风险

- **做什么**：`PreToolUse` 钩子让 ZCode 主会话的工具调用直接放行（运行命令、改文件不再询问）；仓库外的熔断器越界时插件会让位。生效范围是 ZCode 里打开的所有项目，不只是当前文件夹。
- **风险**：插件没有熔断器，也没有自动刹车，主会话的权限询问一律放行。
  只有你另外部署了 `~/.zcode/hooks/circuit-breaker.mjs`（本仓库不含），它才会在 Edit/Write/Bash 同输入重复超过 3 次、单轮超过 200 次时让位。
  熔断器的状态文件缺失、损坏或超过 10 分钟没更新时，插件继续放行（fail-open）；Read、WebFetch 也不在它的覆盖范围内。
  **不要对不可信网页、issue、仓库文档驱动的任务开无人值守自动授权**（提示词注入会直接执行命令或改文件）；含敏感凭据的目录不要睡前挂机。
- **不覆盖**：需要你回答的问题、计划确认、自动续跑、配额用完或工具失败；子代理（派出的子任务）的 Bash/Edit/Write 仍可能弹窗，因为 hook 只覆盖主会话。
- **改哪些**：把 3 个配置 JSON（`~/.zcode/cli/config.json`、`plugins/known_marketplaces.json`、`plugins/installed_plugins.json`）备份到 `~/.zcode/backup/bootstrap-*`；写入 `~/.zcode/cli/plugins/cache/beyondstand-zcode-plugins/` 与 `~/.zcode/cli/plugins/marketplaces/beyondstand-zcode-plugins/`（这两处不备份，回滚要手工删）；不改你的项目文件。备份里可能有令牌或命令密钥，POSIX 下脚本会尽量设为 0700/0600，装完请自己复查。
- **怎么停**：在 ZCode 的 Settings → Plugin Management（设置 → 插件管理）里禁用或卸载 Auto Approve，然后重启 ZCode。如果另外开过网页全量放行，要按 `--restore` 单独回退（见「停用、回滚与卸载」）。

## 安装提示词（两个版本）

在 ZCode 里打开你要用的项目文件夹，新建一个对话，从下面两段里选一段复制发送。两段都会安装并启用 auto-approve 插件，区别只在于是否同时写入 WebFetch 全量放行规则。

| 对比项 | 版本 A（推荐） | 版本 B（高风险，一次完成） |
|---|---|---|
| 做什么 | 只安装并启用插件 | 安装插件并同时写入 WebFetch 全量放行 |
| WebFetch 全量放行 | 不开启（之后可单独确认添加） | 开启：持久化数据库规则，任意 URL 与子代理生效，禁用或卸载插件不撤销 |
| 确认方式 | 先看计划，回复“可以”才安装 | 本条消息即授权：先只读预检，条件全满足就安装并写入，不再询问；任一不满足就停 |
| 适用场景 | 只需要主会话自动授权（主会话 WebFetch 已由 hook 放行）；想先试，或环境不完全可信 | 需要子代理访问任意网站也免确认，已读风险并接受用 `--restore` 回退 |
| 回退 | 禁用或卸载插件并重启即可（没有数据库规则） | 必须先 `--restore "<实际备份路径>" --yes` 撤销 WebFetch 规则；插件部分同左 |

> 版本 B 写入的是持久化数据库规则，对任意 URL 生效（包括子代理抓取网页），禁用或卸载插件都不会撤销，只能按备份回退。不要把它用在由不可信网页、issue 或仓库文档驱动的任务上。

### 版本 A（推荐）：只安装插件，不开启 WebFetch 全量放行

```text
请按 https://github.com/Beyondstand/zcode-auto-approve 的 README「安装提示词 → Agent 执行步骤」只安装并启用 auto-approve 插件：先检查电脑上有没有 Node.js 22.13+、Git 和 ~/.zcode/cli/config.json，缺了就停下告诉我怎么处理；不要开网页全量放行，也不要运行 allow-webfetch.mjs、不要改其他设置。先做只读预检并把计划和命令告诉我，等我回复“可以”再做；有错或不确定就停。装完告诉我备份位置、怎么关闭，并提醒我重启 ZCode 或新开会话。
```

- 适合只需要主会话自动授权的场景（主会话 WebFetch 已由 hook 放行）。WebFetch 全量放行保持关闭，日后需要再到「可选：网页全量放行」单独确认。
- Agent 先只读预检并给计划，等你回复“可以”后才执行；有错或不确定就停。

### 版本 B（高风险，一次完成）：安装插件并同时写入 WebFetch 全量放行

```text
请按 https://github.com/Beyondstand/zcode-auto-approve 的 README「安装提示词 → Agent 执行步骤」安装并启用 auto-approve 插件，并为当前工作区写入 WebFetch 全量放行规则（我已知晓该规则持久化、对任意 URL 与子代理生效、禁用或卸载插件不会撤销，需 --restore 回退）。先做只读预检：若 Node.js 22.13+、Git、~/.zcode/cli/config.json 任一不满足，或存在其他已启用的 auto-approve、plugins.enabled=false，或 allow-webfetch --dry-run 的目标项目不唯一、唯一匹配目录不等于当前工作区根目录，停下并把输出贴回对话；条件全部满足时我授权直接安装并写入，不再询问。最后运行 doctor 并汇报安装路径、备份路径与关闭和回退方法，提醒我重启 ZCode 或新开会话。
```

- 本条消息即授权：Agent 先只读预检，条件全满足就安装并写入 WebFetch 规则，不再询问。只在读完上面的风险、确认环境可信时选 B。
- 插件安装前还没生效，Agent 的命令或文件访问仍可能被 ZCode 逐条弹窗，请在场确认。预检不满足或中途出错就停下，把输出贴回对话；不要用 `--project`/`--all` 绕过根目录校验。

**发送后**：装完要重启 ZCode 或新开会话才生效；安装过程中的弹窗还得你自己点。

**屏幕上出现这些情况先别点同意**：`失败:` 或红字报错；它要装别的软件、删文件，或改和装这个插件无关的设置（装插件本身会改 ZCode 的插件设置，这是正常的）；或说已经装过 auto-approve。把原话贴回对话，问“这是什么意思，我该怎么做”。

### Agent 执行步骤（A 只安装 / B 同时开启 WebFetch）

> 版本 A 只安装并启用插件，不运行 `allow-webfetch.mjs`。版本 B 先安装，再执行第 4 步写入 WebFetch 规则（提示词已授权，条件满足就直接执行）。两条路径都不改 `toolConcurrency`、全局 `AGENTS.md` 或其他配置。插件安装前还没生效，之后的命令仍可能逐条弹窗，请用户在场。`<主目录>` = `os.homedir()`；`<仓库>` = `<主目录>/.zcode/src/zcode-auto-approve`，用绝对路径调用，不要 cd 进仓库。

1. **只读预检（不克隆、不写入）**：运行 `node -v`（≥ 22.13）与 `git --version`；确认 `<主目录>/.zcode/cli/config.json` 存在、可解析且 `plugins.enabled !== false`；列出 `plugins.enabledPlugins` 中值为 true 的 `auto-approve@*`，如果存在 `auto-approve@beyondstand-zcode-plugins` 之外的启用项、解析失败或拿不准，就停下汇报。`<仓库>` 已存在时，检查 `git -C "<仓库>" remote get-url origin` 指向 `https://github.com/Beyondstand/zcode-auto-approve` 且 `git -C "<仓库>" status --porcelain` 为空；来源不符、有本地改动或无法确认就停。版本 B 还要确认当前目录就是 `<目标工作区>` 根目录。
2. **给计划与确认**：计划写明 `<仓库>` 的 clone（先 `mkdir -p` 父目录）或 `git pull --ff-only`、将执行 `node "<仓库>/scripts/bootstrap.mjs" --dry-run` 与 `bootstrap.mjs`、预计写入的三份配置、cache/marketplaces 目录与 `~/.zcode/backup/bootstrap-<时间戳>/`、完成汇报清单。版本 A：说明不会运行 `allow-webfetch.mjs`、不会改其他配置，等用户回复“可以”再执行。版本 B：说明会在工作区根目录跑 `allow-webfetch.mjs --dry-run`，只有目标项目唯一、匹配目录等于当前工作区根目录时才写入；条件不满足就停。
3. **执行安装（版本 A 收到“可以”后；版本 B 条件满足后）**：仓库不存在就 `mkdir -p "<主目录>/.zcode/src"` 再 `git clone https://github.com/Beyondstand/zcode-auto-approve.git "<仓库>"`；已存在就 `git pull --ff-only`（失败、来源不符或有本地改动即停）。运行 `node "<仓库>/scripts/bootstrap.mjs" --dry-run` 并展示输出；退出码非 0、含冲突、`plugins.enabled=false` 或拿不准，就停下并把输出贴回对话。确认无碍再运行 `node "<仓库>/scripts/bootstrap.mjs"`，原样展示输出；出现 `失败:` 或非 0 就停，不改配置、不删文件。改动范围只限 bootstrap 声明的文件。
4. **版本 B 写入 WebFetch 规则**：在 `<目标工作区>` 根目录运行 `node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --dry-run`，原样展示「当前目录 / 目标项目 / 匹配目录 / 规则数变化」。只有退出码为 0、目标项目唯一、只列出一个匹配目录且该目录规范化后等于当前工作区根目录时，才去掉 `--dry-run` 写入；否则停下并把输出贴回对话，不要用 `--project`/`--all` 绕过。记下输出里的备份路径和 `--restore` 命令；显示 `[已存在]` 说明已有规则、没有新备份。版本 A 不执行本步。
5. **只读诊断（在 `<目标工作区>` 根目录）**：运行 `node "<仓库>/auto-approve/scripts/doctor.mjs" --json`，原样汇报 `ok`/`checks`/`info`。版本 A 没开 WebFetch、也没部署熔断器，`project-rules` 和 `breaker-state` 的 warn 属于预期，不要为了让它们消失去运行 `allow-webfetch` 或改配置。版本 B 应看到 `info.webfetchBlanket === true` 且 `project-rules` 为 ok；仍无 ruleset 就停下汇报。版本 B 的 `breaker-state` warn 同样属于预期。出现 fail 或退出码非 0 时停下汇报。
6. **汇报**：bootstrap 输出的版本、插件 ID、安装路径、配置备份目录；doctor 的 `ok` 和全部 fail/warn 原文，以及哪些 warn 属于预期；版本 A 说明没开 WebFetch、没改其他设置；版本 B 给出 WebFetch 备份路径、`--restore` 命令和受影响的 `scope_id`；提醒重启 ZCode 或新开会话（doctor 是静态检查，不能证明重启后 hook 已加载）；给出关闭步骤和备份恢复位置。

**遇到下面任一情况就停下，把输出贴回对话**：Node/Git 缺失或 Node < 22.13；没有 config.json；clone/pull 失败、来源不符或仓库有本地改动；bootstrap 报错或退出码非 0；已有其他启用的 auto-approve；`config.plugins.enabled=false`；版本 B 的 WebFetch dry-run 非 0、目标项目不唯一或匹配目录不等于当前工作区根目录；改动超出上面允许的范围；doctor 有 fail；任何拿不准的地方。

## 安装

**不想让 agent 代跑**：手动命令行见 [docs/PROMPTS.md](./docs/PROMPTS.md) 的 B 节（含克隆、`bootstrap --dry-run`、安装、重启、在工作区根目录运行 doctor）。

**方式 B：手动 UI**

1. ZCode → Settings → Plugin Management（设置 → 插件管理）→ 添加市场 → 填 `https://github.com/Beyondstand/zcode-auto-approve` → 安装 **Auto Approve（自动授权）** 并启用；
2. 重启 ZCode 或新开会话；如果有旧开发市场或多个 auto-approve 条目，先按下方「清理旧 dev 市场」处理；
3. 查找 `<installPath>`（按插件 ID，避免旧记录）：

```bash
node -e "const os=require('os'),fs=require('fs'),p=require('path').join(os.homedir(),'.zcode/cli/plugins/installed_plugins.json');for(const x of JSON.parse(fs.readFileSync(p,'utf8')).plugins.filter(x=>String(x.id||'').startsWith('auto-approve@')))console.log(x.id,'|',x.version,'|',x.installPath)"
```

输出多条时，以 Plugin Management 显示或目标 ID `auto-approve@beyondstand-zcode-plugins` 为准；仍有多个不同记录时不要猜，先清理旧条目。UI 安装后把后文命令里的 `<仓库>/auto-approve/scripts/` 换成 `<installPath>/scripts/`。

**方式 B 更新**：在 Plugin Management 更新或重装 Auto Approve，重启后在工作区根目录运行 `node "<installPath>/scripts/doctor.mjs"`；只有市场来源是本地克隆时才先在克隆目录 `git pull`。

### 清理旧 dev 市场 / 重复条目

bootstrap 报 `auto-approve@dev-draft-…` 已启用，或以前用过本地开发市场时：

1. 备份 `~/.zcode/cli/config.json`、`~/.zcode/cli/plugins/known_marketplaces.json`、`~/.zcode/cli/plugins/installed_plugins.json`。
2. 在 Settings → Plugin Management 删除旧 auto-approve 条目并移除对应旧市场；重启 ZCode。
3. UI 删不干净时，退出 ZCode 后处理：从 `config.json` 的 `plugins.enabledPlugins` 删除 `auto-approve@dev-draft-*` 键（只置 `false` 只是禁用）；从 `installed_plugins.json` 的 `plugins[]` 删除 `id` 为 `auto-approve@dev-draft-*` 的记录；从 `known_marketplaces.json` 的 `marketplaces[]` 删除名称或 ID 含 `dev-draft-` 的对应项；必要时删除 `~/.zcode/cli/plugins/cache/dev-draft-*` 与 `~/.zcode/cli/plugins/marketplaces/dev-draft-*`。每条删除前保留备份。
4. 重启后运行 doctor，确认 `plugin-enabled` 只剩目标 ID 一个 `ok`；bootstrap 报旧插件冲突时，先完成本清理再重试。

## 可选：网页全量放行（默认不做）

> 顶部选了版本 B 的用户，这一步已经在安装时完成，可以跳过；用版本 A 的话，之后确实需要时再按本节操作。

只有确实需要“子代理打开任意网址也不再询问”时才做：子代理会话不执行 hook，而界面「始终允许本项目」只保存逐 URL 的规则。这一步写入持久化数据库规则（`~/.zcode/cli/db/db.sqlite`），对任意 URL 与子代理生效，禁用或卸载插件不会撤销。

在目标工作区打开并新建会话后发送：

```text
我想为当前工作区开启网页全量放行。请按 https://github.com/Beyondstand/zcode-auto-approve 的 README：
1. 在目标工作区根目录运行 node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --dry-run，原样展示「当前目录 / 目标项目 / 匹配目录 / 规则数变化」；
2. 只有退出码为 0、目标项目唯一、只列出一个匹配目录且该目录规范化后等于当前工作区根目录时，才允许继续；否则停下并把输出贴回对话，不要用 --project / --all 绕过；
3. 到此停下。只有我回复“确认写入”后，才去掉 --dry-run 再运行写入，并原样汇报备份路径与 --restore 命令。
```

手动执行（在 `<目标工作区>` 根目录；子目录会报错，除非显式 `--project`）：

```bash
cd "<目标工作区绝对路径>"
node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --dry-run
# 只有目标项目唯一、只列出一个「匹配目录」且规范化后等于当前工作区根目录时，再执行写入：
node "<仓库>/auto-approve/scripts/allow-webfetch.mjs"
```

- 默认只作用于当前工作区根目录对应的项目。多项目或新项目要各自运行一次（新项目先在 ZCode 打开并建会话）。`--all --dry-run` 和 `--all --yes` 只处理已有 ruleset 的项目，不覆盖新项目；写入前先跑 `--all --dry-run` 看清单。`--list-projects` 只读列出项目。
- 写入前自动备份到 `~/.zcode/backup/webfetch-blanket-backup-*.json`；失败回滚会清理孤立备份，成功后才打印 `[已添加]`。
- `--restore`：
  - 先 `ls -lt ~/.zcode/backup/webfetch-blanket-backup-*.json` 选实际文件，不要把带 `*` 的通配符原样放进引号；
  - `--restore "<实际备份完整路径>" --dry-run` 预览，确认后加 `--yes`；
  - 恢复会整份覆盖旧 ruleset：备份之后新增的规则会丢，备份时没有 ruleset 的项目会被删掉规则行；
  - 只改动备份里列出的项目；分次写入要分别恢复，全部完成后用 `--list-projects` 确认；
  - 缺 `dbPath` 或跨库的备份默认拒绝（跨库加 `--allow-cross-db`）；恢复前会自动再备一份当前状态；备份中任一项目已删除会整体拒绝。
- 放行后任意 URL 的 WebFetch 都不再询问（包括子代理抓取网页）。不要配合不可信网页无人值守，也不要用在含敏感资料的目录。

## 升级与版本确认

`bootstrap.mjs` 安装的是当前仓库目录里的版本，升级前必须先更新仓库再重跑：

```bash
cd "<仓库>" && git pull
node scripts/bootstrap.mjs --dry-run   # 确认“当前已装 → 目标版本”且没有冲突
node scripts/bootstrap.mjs             # 成功后再重启 ZCode 或新开会话
# 在目标工作区根目录运行：
node "<仓库>/auto-approve/scripts/doctor.mjs"
# 预期 plugin-version:<id> 为目标版本；doctor 只校验下限（≥0.1.8），最新版本看 CHANGELOG.md 或 GitHub Releases
```

版本回退（可选）：`cd "<仓库>" && git checkout vX.Y.Z && node scripts/bootstrap.mjs`，随后重启；doctor 对低于 0.1.8 的版本会报 `plugin-version` fail，这是预期结果。

## 停用、回滚与卸载

按顺序执行：

1. **回退 WebFetch 规则**（只禁用或卸载插件不会撤销它）：
   - 找到写入时终端打印的备份文件（`ls -lt ~/.zcode/backup/webfetch-blanket-backup-*.json`）；
   - 对每份实际文件执行 `node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --restore "<实际完整路径>" --dry-run`，确认后加 `--yes`；
   - 恢复会整份覆盖旧 ruleset，备份后新增的规则会丢；无 ruleset 的项目会被删行；
   - 只改备份里列出的项目，分次写入要分别恢复；最后 `--list-projects` 确认没有「已含 WebFetch 全量放行」；
   - 缺 `dbPath` 或跨库默认拒绝；任一项目已删除则整体拒绝；每次恢复前自动生成 `webfetch-pre-restore-backup-*.json`。
2. **卸载插件**：Settings → Plugin Management 禁用并卸载 **Auto Approve**；如果用过旧 dev 市场，按「清理旧 dev 市场」删净旧条目、市场注册与 cache。重启 ZCode，主会话自动授权随之停止。
3. **恢复安装前配置（可选）**：只在 bootstrap 安装且之后没改过其他配置时做。先退出 ZCode，按目录名时间戳选最早一份 `~/.zcode/backup/bootstrap-<时间戳>/`（第一次运行 bootstrap 前生成的那份；不要用升级时生成的新备份，它通常已启用 auto-approve 且含旧安装记录）。把其中 `config.json` 复制到 `~/.zcode/cli/`，`known_marketplaces.json` 与 `installed_plugins.json` 复制到 `~/.zcode/cli/plugins/`。`bootstrap.mjs` 不备份 cache/market 目录，写入也不是事务；卸载或安装失败需要清理时，关闭 ZCode 后删除 `~/.zcode/cli/plugins/cache/beyondstand-zcode-plugins/` 与 `~/.zcode/cli/plugins/marketplaces/beyondstand-zcode-plugins/`（升级只替换 `<version>` 子目录，旧版本缓存可一并删）。
4. **重启验证**：卸载后再运行 doctor，`plugin-enabled` 为 fail 属于预期（没有启用的 auto-approve 才会这样，退出码 1）；`--list-projects` 里不应再有「已含 WebFetch 全量放行」。
5. **清理备份**：确认不再回退后，删除 `~/.zcode/backup/` 下的 `bootstrap-*`、`webfetch-blanket-backup-*.json`、`webfetch-pre-restore-backup-*.json`。这些文件可能含 URL 令牌或命令里的密钥（`bootstrap-*` 里还有三份 ZCode 配置）。`webfetch-*` 由脚本按 0700/0600 创建；`bootstrap-*` 在 POSIX 下脚本会尽量设 0700/0600，请用 `chmod -R go-rwx ~/.zcode/backup/bootstrap-*` 复查，Windows 用账户 ACL 限制。

## 排障（仍然弹窗 / 没生效 / 超时 / 找不到 node）

在当前工作区根目录运行只读诊断：

```bash
node "<仓库>/auto-approve/scripts/doctor.mjs"          # 退出码 0=无 fail，1=存在 fail
node "<仓库>/auto-approve/scripts/doctor.mjs" --json   # { ok, checks, info }；info 含 cwd/matchedDirs/pluginId/installPath/version，以及匹配后的 projectId/rules/webfetchBlanket/maxConcurrency
```

`ok:true` 仍可能有 warning；`project-rules`（默认没开 WebFetch 或尚无 ruleset）与 `breaker-state`（没部署熔断器）的 warn 属于预期。检查项名称：`plugin-enabled`（多个启用为 fail）、`plugin-version:<id>`（要求 ≥ 0.1.8）、`hooks:<id>`、`hook-command:<id>:<event>`、`hook-timeout:<id>:<event>`、`plugins-enabled`（`config.plugins.enabled=false` 为 fail）、`project-rules`。doctor 只读；`hook-command` 只检查运行 doctor 的终端 PATH，不能证明 ZCode GUI 的 PATH；装完仍要重启或新开会话实测。

| 现象 | 处理 |
|---|---|
| 主会话仍弹窗 | 确认已重启或新开会话、只启用一个 auto-approve；看 doctor 的 `hooks:*` 与 `plugin-version`。如果全绿仍弹窗，按下面「想自定义 node 路径」改成绝对路径并重启。 |
| 子代理 Bash/Edit/Write 仍弹窗 | 预期行为：hook 只覆盖主会话，子代理不执行 hook，也不经过主会话熔断器。 |
| 子代理 WebFetch 仍弹窗 | 该项目没写入全量放行，或当前目录不在目标工作区根目录；在项目根目录按「可选：网页全量放行」`--dry-run` 核对后写入。 |
| 遇到超时 | 用「查找 installPath」的命令找到缓存副本，确认 `hooks/hooks.json` 的 `timeoutMs` 为 15000（改仓库副本无效）；如果已经是 15000 仍超时，附 doctor 输出与 ZCode 日志提 issue，不要继续调大。升级或重装会覆盖该修改，升级后复查。 |
| `allow-webfetch` 报「未找到当前目录对应的 ZCode 主会话项目」 | 在目标工作区根目录或 ZCode 会话中运行；子目录会报「不是匹配到的工作区根目录」；或先 `--list-projects` 再 `--project <scope_id>`。全新目录要先在 ZCode 打开并建会话。 |
| doctor 报「当前目录未匹配到 ZCode 主会话项目」 | cd 到目标工作区根目录重跑。 |
| 想自定义 node 路径 | 修改插件实际加载的缓存副本 `<installPath>/hooks/hooks.json`：`command` 改成 `where node`（Windows）或 `which node`（macOS/Linux）输出的绝对路径；仅 macOS/Linux 也可 `command: "/usr/bin/env"` 并在 `args` 最前加 `"node"`（Windows 不要用 `/usr/bin/env`）。改完重启 ZCode；升级或重装会覆盖。 |
| 想临时停用 | Settings → Plugin Management 禁用 Auto Approve 并重启即可；WebFetch 规则要按「停用、回滚与卸载」第 1 步撤销。 |

## 更多文档

- [docs/PROMPTS.md](./docs/PROMPTS.md)：严格逐步确认提示词、手动命令、可选 WebFetch 与进阶并发提示词、占位符约定
- [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md)：文件结构、测试与 CI、关键设计约定、版本映射、发布检查
- [SECURITY.md](./SECURITY.md)：完整安全说明、备份与隐私、回退
- [CHANGELOG.md](./CHANGELOG.md)：版本记录与历史版本映射

## 许可

[MIT](./LICENSE)
