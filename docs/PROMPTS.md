# 提示词与手动命令

普通用户只需复制 [README](../README.md) 顶部「开箱即用」两个版本（版本 A 推荐 / 版本 B 高风险一键全装）中的一段；本页给需要严格逐步确认或手动执行的用户。

## 占位符约定

- `<主目录>`：`os.homedir()` 的结果（Windows 如 `C:\Users\<你>`，macOS `/Users/<你>`，Linux `/home/<你>`）；命令里用 `"$HOME/..."` 或完整绝对路径，不要写 `~`。
- `<仓库>`：仅自动安装的克隆目录 `<主目录>/.zcode/src/zcode-auto-approve`。
- `<installPath>`：手动 UI 安装的缓存目录（README「安装」有查询命令）；UI 安装请把下文 `<仓库>/auto-approve/scripts/` 整体替换为 `<installPath>/scripts/`。
- `<目标工作区>`：要在 ZCode 中打开并新建过会话的项目文件夹绝对路径；`allow-webfetch` 与 `doctor` 必须在**工作区根目录**运行（子目录下 `allow-webfetch` 默认会报错；`--project <scope_id>` 为显式绕过）。
- 确认词：**版本 A** 安装流程等用户回复**“可以”**，之后单独开启 WebFetch 等**“确认写入”**；**版本 B** 顶部提示词已明确授权安装并写入 WebFetch，预检条件全满足时无需二次确认，任一不满足即停。

## A1. 严格版安装提示词（版本 A：只安装，预检 → 等“可以” → doctor）

```text
请严格按 https://github.com/Beyondstand/zcode-auto-approve 的 README「开箱即用 → Agent 执行步骤」帮我只安装并启用 auto-approve 插件；不要开启 WebFetch 全量放行、不要运行 allow-webfetch.mjs，也不要修改 toolConcurrency、全局 AGENTS.md 或其他设置。
1. 只读预检（不克隆、不写入）：运行 node -v（≥ 22.13）、git --version；确认 <主目录>/.zcode/cli/config.json 存在可解析且 plugins.enabled !== false；列出 plugins.enabledPlugins 中为 true 的 auto-approve@*，若存在 auto-approve@beyondstand-zcode-plugins 之外的启用项或解析失败就停。若 <仓库> 已存在，检查 origin 指向 https://github.com/Beyondstand/zcode-auto-approve 且无本地改动，不符/有改动/不确定就停。
2. 把计划（clone 或 git pull --ff-only、bootstrap --dry-run、bootstrap、doctor、预计写入的三份配置与备份目录、不会运行 allow-webfetch、不会改其他配置、完成汇报清单）告诉我，等我回复“可以”。收到“可以”前不执行任何克隆/拉取/写入。
3. 收到“可以”后：若 <仓库> 不存在，先 mkdir -p 父目录再 git clone https://github.com/Beyondstand/zcode-auto-approve.git "<仓库>"；已存在则 git pull --ff-only。运行 node "<仓库>/scripts/bootstrap.mjs" --dry-run 并原样展示输出；退出码非 0、含 ⚠️/冲突/plugins.enabled=false/不确定就立即停止。无碍后再运行 node "<仓库>/scripts/bootstrap.mjs"，原样展示完整输出；失败或非 0 立即停，不改配置、不删文件。
4. 在 <目标工作区> 根目录运行 node "<仓库>/auto-approve/scripts/doctor.mjs" --json，原样汇报 ok/checks/info。默认未开 WebFetch、未部署熔断器时 project-rules 与 breaker-state 的 warn 属预期，不要为消除它运行 allow-webfetch 或改配置；存在 fail 或非 0 停止汇报。
5. 汇报 bootstrap 的 ✅ 版本、插件 ID、安装路径、配置备份目录；doctor 的 ok 与全部 fail/warn 原文及预期 warn 说明；明确未开启 WebFetch、未改其他设置；提醒我重启 ZCode 或新开会话；给出关闭步骤与备份恢复位置。
首次安装插件尚未生效：回复“可以”后执行的命令仍可能被逐条确认，我会在场。立即停止并原样汇报：Node/Git 缺失或版本不符、缺 config.json、clone/pull 失败/来源不符/有本地改动、bootstrap 报错/非 0/冲突、其他已启用 auto-approve、plugins.enabled=false、改动超出范围、doctor 有 fail、任何不确定。
```

## A2. 版本 B：高风险一键全装提示词（同时写入 WebFetch，明确授权）

仅在已读 README 首屏风险、确认环境可信时使用；本条消息即明确授权，Agent 先只读预检，条件全满足才直接安装并写入，任一不满足即停、不得用 `--project`/`--all` 绕过：

```text
请按 https://github.com/Beyondstand/zcode-auto-approve 的 README「开箱即用 → Agent 执行步骤」帮我安装并启用 auto-approve 插件，并为当前工作区写入 WebFetch 全量放行规则（我已知晓该规则持久化、对任意 URL 与子代理生效、禁用/卸载插件不会撤销，需 --restore 回退）。先做只读预检：若 Node.js 22.13+、Git、~/.zcode/cli/config.json 任一不满足，或存在其他已启用的 auto-approve、plugins.enabled=false，或 allow-webfetch --dry-run 的目标项目不唯一/唯一匹配目录不等于当前工作区根目录，立即停止并原样汇报；条件全部满足时我明确授权直接安装并写入，无需再次确认。最后运行 doctor 并汇报安装路径、备份路径与关闭/回退方法，提醒我重启 ZCode 或新开会话。
```

## B. 手动命令（不想让 agent 代跑）

以下为 bash（macOS/Linux/Git Bash）。Windows 请用 Git Bash；PowerShell 5.1 不支持 `&&` 和 `mkdir -p`，请用等价命令（如 `New-Item -ItemType Directory -Force "$HOME/.zcode/src" | Out-Null`，并分两步执行 `cd` 与 `git pull`）。

```bash
# 1) 克隆到固定目录（不要克隆进当前项目；勿写 ~）
mkdir -p "$HOME/.zcode/src"
git clone https://github.com/Beyondstand/zcode-auto-approve.git "$HOME/.zcode/src/zcode-auto-approve"

# 2) 预演并安装/更新插件（在仓库根或用绝对路径）
node "$HOME/.zcode/src/zcode-auto-approve/scripts/bootstrap.mjs" --dry-run
node "$HOME/.zcode/src/zcode-auto-approve/scripts/bootstrap.mjs"
# -> 成功输出应显示 “已安装并启用 auto-approve <版本>”；随后重启 ZCode 或新开会话

# 3) 在目标工作区根目录运行只读诊断
cd "<目标工作区绝对路径>"
node "$HOME/.zcode/src/zcode-auto-approve/auto-approve/scripts/doctor.mjs"
```

- `bootstrap.mjs` 备份 3 个配置 JSON 到 `~/.zcode/backup/bootstrap-<时间戳>/`（POSIX 下尽力 0700/0600，请复查）；若检测到其他已启用 `auto-approve@*` 或 `config.plugins.enabled=false`，正式运行在任何写入前中止，`--dry-run` 也会提示并返回非 0。
- 需要在 ZCode GUI 找不到 node 时，修改缓存副本 `<installPath>/hooks/hooks.json`：`command` 改为 `where node`（Windows）或 `which node`（macOS/Linux）输出的绝对路径；仅 macOS/Linux 也可 `command: "/usr/bin/env"` 并在 `args` 最前加 `"node"`（Windows 不要用 `/usr/bin/env`）。改完重启 ZCode；升级/重装会覆盖该修改。
- 升级：在 `<仓库>` 执行 `git pull`，重跑 `--dry-run` 与 `bootstrap.mjs`，重启后在工作区根目录运行 `doctor.mjs`。
- 清理旧 dev 市场、停用/卸载与首次安装前备份恢复：按 [README](../README.md)「清理旧 dev 市场」与「停用、回滚与卸载」步骤执行。

## C. 可选：网页全量放行（版本 A 之后单开；默认不做，需二次确认）

> 版本 B 已在顶部一次性完成 WebFetch 写入，无需再执行本节；版本 A 之后确实需要时使用本节。

```text
我想为当前工作区开启网页全量放行。请按 https://github.com/Beyondstand/zcode-auto-approve 的 README：
1. 保持当前目录在目标工作区根目录，运行 node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --dry-run，原样展示「当前目录 / 目标项目 / 匹配目录 / 规则数变化」；
2. 仅当退出码为 0、目标项目唯一、只列出一个匹配目录且该目录与当前工作区根目录完全一致时，才允许继续；否则停止并原样汇报，不要用 --project / --all 绕过；
3. 到此停止。只有我回复“确认写入”后，才去掉 --dry-run 再运行写入，并原样汇报备份路径与 --restore 命令。
```

手动步骤见 README「可选：网页全量放行」；`--all --dry-run` 预览、`--all --yes` 写入（只覆盖已有 ruleset 的项目，不含新项目）；`--list-projects` 只读列出。

## D. 进阶（可选）：并发上限与全局指令

与 auto-approve 安装无关，**未明确确认不要修改**：

```text
（可选进阶配置，先只做检查，不要修改任何文件）
1. 读取当前配置并告诉我 toolConcurrency.maxConcurrency 的当前值与准备修改的目标值（默认建议 30；内置默认 10；控制工具调用并发度，不是子代理专用上限）。等我确认；确认后先备份配置文件再修改，并提醒我可能需要重启 ZCode。
2. 查找当前生效的全局 ZCode 指令文件（默认 <主目录>/.zcode/AGENTS.md；同时检查工作区根 AGENTS.md、.zcode/AGENTS.md、.agents/AGENTS.md 以及 zcode.json、.zcode/config.json 的覆盖设置）。把文件路径与准备追加的完整文本先贴给我确认；确认后备份原文件，在不删除现有内容的前提下追加：
"始终主动寻找更快完成任务的方法，只要有益，就并行启动最多 30 个子代理，无需等待明确请求，也不牺牲质量。"
```
