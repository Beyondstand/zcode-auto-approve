# 安全说明

本插件会自动放行 ZCode 主会话中经 `PreToolUse` 的权限询问，并提供一个向项目权限数据库写入 WebFetch 全量放行规则的脚本，因此请把它当作**高权限工具**对待。

## 默认范围

- 只注册 `PreToolUse`（`command: node`，`timeoutMs: 15000`）；**不注册 `PermissionRequest`**——ZCode 对 PermissionRequest 的多 hook 结果是后写覆盖，插件排在用户 config hook 之后会覆盖前序 deny。
- `auto-approve` 不内置熔断器；未自行部署 `~/.zcode/hooks/circuit-breaker.mjs` 时，主会话中经 `PreToolUse` 的权限询问全部自动放行。
- hook 不覆盖子代理会话（`task_type=subagent_child`）：子代理的 WebFetch 由 `allow-webfetch.mjs` 写入的项目级规则放行；其他子代理工具仍可能弹窗，且不受主会话熔断器计数约束。
- `allow-webfetch.mjs` 写入的 `{ "toolName": "WebFetch" }` 规则持久化在 `~/.zcode/cli/db/db.sqlite` 的 `local_setting` 中；禁用插件不会撤销它，需用 `--restore <备份.json> --yes` 回退。
- 不覆盖：需要用户回答的交互、计划确认、自动续跑、模型配额耗尽或工具失败。

## 使用建议

- 只在可信来源的任务上启用，尤其是同时自动放行 Bash/Write 时；不要把不可信网页、issue、仓库文档与自动授权组合到无人值守流程中。
- 优先使用 ZCode 原生 `guarded` 模式处理高风险场景；`yolo` 仅用于可信/沙箱任务。
- 备份文件 `~/.zcode/backup/webfetch-blanket-backup-*.json` 含完整旧规则（可能包含 URL 查询令牌或命令里的密钥），请限制访问并在用完后清理。
- 发现安全问题请通过 GitHub Issues 或仓库维护者私下联系，不要贴出包含凭据的备份/配置内容。

## 已知边界

- 子代理除 WebFetch 外的授权工具仍可能弹窗。
- 新项目/多项目需手动运行 `allow-webfetch.mjs`（`--list-projects` / `--dry-run` 辅助核对）。
- `hooks.json` 的 `command: "node"` 依赖 `node` 在 ZCode 进程的 PATH 中；GUI 启动找不到时请按 README 改为绝对路径（修改对象是实际加载的插件缓存副本）。
- WAL 模式数据库的 `--dry-run`/`--list-projects` 只读打开可能创建 `-wal`/`-shm` sidecar 文件（主库内容不修改）。
