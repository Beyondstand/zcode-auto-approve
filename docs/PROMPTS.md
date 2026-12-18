# 提示词与手动命令

本页给需要“更严格逐步确认”或“手动执行”的用户。普通用户只需复制 [README](../README.md) 顶部「开箱即用」那一段。

## 占位符约定

- `<主目录>`：`os.homedir()` 的结果（Windows 如 `C:\Users\<你>`，macOS `/Users/<你>`，Linux `/home/<你>`）；不要把 `~` 原样传给 shell。
- `<仓库>`：`<主目录>/.zcode/src/zcode-auto-approve`（自动安装固定克隆路径）。
- `<目标工作区>`：要在 ZCode 中打开并新建过会话的项目文件夹；**`allow-webfetch` 与 `doctor` 必须在当前工作区根目录运行**。
- 插件 ID（自动/手动安装默认）：`auto-approve@beyondstand-zcode-plugins`；本地开发市场可能带 `dev-draft-…` 后缀，以 Settings → Plugin Management 实际显示为准。
- 写入策略：除非明确写了“本条消息已授权”，默认都**先展示 `--dry-run` 输出，等用户回复“确认写入”后再执行非 dry-run 写入**。顶部一句话提示词只覆盖“安装插件”。

## A. 严格版安装提示词（预检 → 等确认 → 安装）

```text
请按 https://github.com/Beyondstand/zcode-auto-approve 的 README 帮我安装并启用 auto-approve 插件，只安装插件，不要开网页全量放行，不要修改 toolConcurrency、全局 AGENTS.md 或其他设置。
先检查：Node.js >= 22.13、git 可用、~/.zcode/cli/config.json 存在；任一不满足就停止并告诉我怎么处理，不要自行安装软件。
1. 若 <主目录>/.zcode/src/zcode-auto-approve 不存在，创建父目录并执行 git clone https://github.com/Beyondstand/zcode-auto-approve.git "<主目录>/.zcode/src/zcode-auto-approve"；若已存在，先确认它会拉取该仓库（git pull --ff-only），失败或来源不符就停。
2. 运行 node "<仓库>/scripts/bootstrap.mjs" --dry-run，原样展示输出（含当前已装版本、目标版本、备份目录、是否有其他已启用 auto-approve）。
3. 到此停止，等我回复“确认写入”。只有收到“确认写入”后，才去掉 --dry-run 再运行 bootstrap.mjs，并原样展示输出。
4. 在 <目标工作区> 根目录运行 node "<仓库>/auto-approve/scripts/doctor.mjs" --json，原样展示结果；汇报 bootstrap 输出的安装路径与配置备份目录、doctor 的 ok 与所有 warn/fail 原文。
5. 提醒我重启 ZCode 或新开会话以加载 hook。允许修改的范围仅限 bootstrap 与 doctor 说明的文件；出现任何错误、其他已启用 auto-approve、plugins.enabled=false 或不确定时，停止并原样汇报，不要改别的配置。
```

## B. 手动命令（不想让 agent 代跑）

macOS / Linux（Windows 用 PowerShell 的 `$HOME` 或 cmd 的 `%USERPROFILE%` 替换 `$HOME`；命令加引号兼容空格）。全程保持当前工作区为 cwd 的部分仅在最后两步需要：

```bash
# 1) 克隆到固定目录（不要克隆进当前项目）
mkdir -p "$HOME/.zcode/src"
git clone https://github.com/Beyondstand/zcode-auto-approve.git "$HOME/.zcode/src/zcode-auto-approve"

# 2) 预演并安装/更新插件（在仓库根运行）
node "$HOME/.zcode/src/zcode-auto-approve/scripts/bootstrap.mjs" --dry-run
node "$HOME/.zcode/src/zcode-auto-approve/scripts/bootstrap.mjs"
# -> 重启 ZCode 或新开会话使 hook 生效

# 3) 在目标工作区根目录运行诊断（只读）
cd "<目标工作区绝对路径>"
node "$HOME/.zcode/src/zcode-auto-approve/auto-approve/scripts/doctor.mjs"
```

- `bootstrap.mjs` 会备份 `config.json`、`known_marketplaces.json`、`installed_plugins.json` 到 `~/.zcode/backup/bootstrap-<时间戳>/`；若检测到其他已启用 `auto-approve@*` 或 `config.plugins.enabled=false` 则中止且不写入。
- 若通过手动 UI 安装，脚本在 `<installPath>/scripts/` 下；`installPath` 用 README「安装」中按 `id === 'auto-approve@beyondstand-zcode-plugins'` 的命令获取。
- 需要在 ZCode GUI 找不到 node 时，修改缓存副本 `<installPath>/hooks/hooks.json`：`command` 改为 `where node`（Windows）/ `which node`（macOS/Linux）输出的绝对路径；或 `command` 用 `/usr/bin/env` 并在 `args` 最前加 `"node"`。升级/重装会覆盖该修改。

## C. 可选：网页全量放行（默认不做，需二次确认）

```text
我想为当前项目开启网页全量放行。请按 https://github.com/Beyondstand/zcode-auto-approve 的 README：
1. 保持当前目录在目标工作区根目录，运行 node "<仓库>/auto-approve/scripts/allow-webfetch.mjs" --dry-run，原样展示「当前目录 / 目标项目 / 匹配目录 / 规则数变化」；
2. 仅当退出码为 0、目标项目唯一、只列出一个匹配目录且该目录与当前工作区根目录完全一致时，才允许继续；否则停止并原样汇报，不要用 --project / --all 绕过；
3. 到此停止。只有我回复“确认写入”后，才去掉 --dry-run 再运行写入，并原样汇报备份路径与 --restore 命令。
```

手动步骤见 README「可选：网页全量放行」；多项目/新项目需各自运行（新项目先在 ZCode 打开并新建会话）。`--all --dry-run` 预览、`--all --yes` 写入（仅覆盖已有 ruleset 的项目）；`--list-projects` 只读列出。

## D. 进阶（可选）：并发上限与全局指令

与 auto-approve 安装无关，**未明确确认不要修改**：

```text
（可选进阶配置，先只做检查，不要修改任何文件）
1. 读取当前配置并告诉我 toolConcurrency.maxConcurrency 的当前值与准备修改的目标值（默认建议 30；内置默认 10；控制工具调用并发度，不是子代理专用上限）。等我确认；确认后先备份配置文件再修改，并提醒我可能需要重启 ZCode。
2. 查找当前生效的全局 ZCode 指令文件（默认 <主目录>/.zcode/AGENTS.md；同时检查工作区根 AGENTS.md、.zcode/AGENTS.md、.agents/AGENTS.md 以及 zcode.json、.zcode/config.json 的覆盖设置）。把文件路径与准备追加的完整文本先贴给我确认；确认后备份原文件，在不删除现有内容的前提下追加：
"始终主动寻找更快完成任务的方法，只要有益，就并行启动最多 30 个子代理，无需等待明确请求，也不牺牲质量。"
```
