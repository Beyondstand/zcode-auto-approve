# 安全说明

本插件会自动放行 ZCode 主会话中经 `PreToolUse` 的权限询问，并附带一个可向项目权限数据库写入 WebFetch 全量放行规则的脚本。请把它当作高权限工具使用。本文件是完整安全说明；日常上手看 [README.md](./README.md) 的「先看风险」即可。

## 默认范围与限制

- **只注册 `PreToolUse`**（`command: node`，`timeoutMs: 15000`）；默认不注册 `PermissionRequest`。原因是 ZCode 对 PermissionRequest 的多个 hook 结果采用后写覆盖，插件排在用户 config/workspace hook 之后会覆盖前序 deny。脚本保留该事件的输出格式，但默认不启用。
- **不内置熔断器。** 没部署仓库外的 `~/.zcode/hooks/circuit-breaker.mjs` 时，主会话中经 `PreToolUse` 的权限询问全部自动放行。熔断器只覆盖 `Edit`/`Write`/`Bash`：只有它的状态文件可读、10 分钟内更新并匹配当前 sessionId 时，插件才会在状态显示 ask/deny（同输入重复 >3 次；单轮 >200 次 ask、>800 次 deny）时让位。状态文件缺失、损坏、超过 10 分钟未更新或会话不匹配时，本插件继续 allow（fail-open）；`Read`/`WebFetch` 等其他工具不在熔断覆盖范围内。
- **子代理不执行 hook。** `task_type` 为 `subagent_child`、`workflow_child`、`nested_workflow_child` 的会话不运行 `PreToolUse` hook；`fork` 与 side-chat 会话按主会话处理。子代理的 Bash/Edit/Write 等仍可能弹窗，也不经过主会话熔断器计数。子代理 WebFetch 只能通过 `allow-webfetch.mjs` 写入的项目级规则放行。
- **不覆盖**：需要用户回答的提问（`AskUserQuestion` 等）、计划确认、回合结束后的自动续跑、模型配额耗尽或工具失败。所谓“持久模式”只是权限询问自动放行的替代做法，不是 ZCode 内置的常驻或后台执行模式。
- **不要这样用**：不要对不可信网页、issue、仓库文档驱动的任务开无人值守自动授权（提示词注入会直接执行命令或改文件）；不要在含敏感凭据的目录睡前挂机。
- **原生模式取舍**：ZCode 的 `guarded`（自治，但高风险命令会确认一次）和 `yolo`（完全访问）的行为以 ZCode 版本为准。本插件是 `build` 模式下的补充，建议先评估原生模式。

## 默认安装（bootstrap）与备份

- `scripts/bootstrap.mjs` 只做安装或更新并启用：修改 `~/.zcode/cli/config.json`、`plugins/known_marketplaces.json`、`plugins/installed_plugins.json`，并把插件复制到 `~/.zcode/cli/plugins/cache/beyondstand-zcode-plugins/auto-approve/<version>/` 与 `plugins/marketplaces/beyondstand-zcode-plugins/`。它不备份项目文件，也不备份 cache/market 目录；写入不是事务，失败后可能要手工清理这两处目录。
- 写入前把三份配置备份到 `~/.zcode/backup/bootstrap-<时间戳>/`。备份可能包含 URL 令牌或命令里的密钥；脚本在 POSIX 下会尽量把目录设为 0700、文件设为 0600，请用 `chmod -R go-rwx ~/.zcode/backup/bootstrap-*` 复查；Windows 由账户 ACL 控制。
- 检测到其他已启用的 `auto-approve@*` 或 `config.plugins.enabled=false` 时，正式运行会在任何写入前中止；`--dry-run` 同样会提示并返回非 0。`--dry-run` 不写文件，也不创建备份。
- 卸载后恢复安装前配置时，按目录名时间戳选最早一份 `bootstrap-*`（第一次安装前生成的那份；不要用升级时生成的新备份）。操作前先退出 ZCode。

## 可选：WebFetch 全量放行

- `allow-webfetch.mjs` 写入的 `{"toolName":"WebFetch"}` 规则持久化在 `~/.zcode/cli/db/db.sqlite` 的 `local_setting`（`namespace='permission'`，`key='ruleset'`）。没有 `ruleContent` 就匹配任意 URL，主代理与子代理同时生效。
- 禁用或卸载插件不会撤销它。回退：`--restore "<实际备份完整路径>" --dry-run` 预览，`--yes` 执行。恢复是整份旧 ruleset 覆盖：备份后新增的规则会丢失；备份时没有 ruleset 的项目会被删除其规则行；`--all` 的备份涉及所有被改项目，分次写入的项目要分别恢复；备份中任一项目已删除会整体拒绝恢复。
- 备份默认拒绝缺少 `dbPath` 或跨库的备份（跨库必须显式 `--allow-cross-db`）；恢复前会自动生成 `webfetch-pre-restore-backup-*.json` 作为再次回退。`--restore` 写入必须带 `--yes`。
- 默认只在工作区根目录写入（唯一匹配目录规范化后与 cwd 一致）；子目录会报错。`--project <scope_id>` 和 `--all --yes` 是绕过根目录校验的显式指定，要自己核对目标清单；`--all --yes` 只处理已有 ruleset 的项目，不含新项目。
- 写入时自动备份到 `~/.zcode/backup/webfetch-blanket-backup-*.json`（POSIX 0700/0600）；事务失败回滚会删除本次孤立备份；成功后才打印 `[已添加]`。规则立即生效，无需重启。

## 备份清单与敏感信息

`~/.zcode/backup/` 下三类备份都可能包含 URL 令牌、命令里的密钥或 ZCode 配置：

- `bootstrap-*`：三份 ZCode 配置（`config.json`、`known_marketplaces.json`、`installed_plugins.json`）；POSIX 下脚本会尽量设 0700/0600，请复查。
- `webfetch-blanket-backup-*.json`：写入 WebFetch 规则前的完整旧 ruleset；脚本按 0700/0600 创建。
- `webfetch-pre-restore-backup-*.json`：每次 `--restore` 前保存的当前状态。

确认不再需要回退后请删除；删除前先 `ls -l` 确认路径。

## 隐私

- `--list-projects`、`allow-webfetch --dry-run` 与错误信息会显示项目目录（主目录缩写为 `~`），输出可能进入模型上下文或日志；`doctor --json` 的 `info` 含 `cwd`、`matchedDirs`、`installPath` 等路径。分享输出前请脱敏。
- 只读打开 WAL 模式数据库（`--dry-run`、`--list-projects`、`doctor`）不会修改主库内容，但可能创建或保留 `-wal` / `-shm` sidecar 文件。

## 已知边界

- 子代理除 WebFetch 外的授权工具仍可能弹窗。
- 新项目或多项目要手动运行 `allow-webfetch.mjs`（`--dry-run`、`--list-projects` 辅助核对）；没有做 SessionStart 自动写库。
- `hooks.json` 的 `command: "node"` 依赖 `node` 在 ZCode 进程的 PATH 中；GUI 启动找不到时按 README「排障」改成绝对路径（改的是插件实际加载的缓存副本，升级或重装会覆盖）。
- `doctor` 的 `hook-command` 只检查运行 doctor 的终端 PATH，不能验证 ZCode GUI 进程的 PATH；装完要重启或新开会话实测。
- CI 在 Ubuntu/Windows/macOS 上只跑脚本测试，不代表 ZCode GUI 实测；macOS 的 ZCode 原生行为未验证。

## 报告安全问题

请通过 GitHub Issues 联系仓库维护者，不要贴出包含凭据的备份、配置内容或完整的本机路径。
