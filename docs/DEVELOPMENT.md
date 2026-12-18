# 开发与维护文档

## 文件结构

```
├── .github/workflows/ci.yml        # CI：ubuntu/windows/macos × Node 22.13.0/24.x；check / check:release / test
├── .gitattributes                  # 统一 LF
├── .gitignore
├── CHANGELOG.md                    # 更新记录（v0.1.0 → 最新）
├── LICENSE                         # MIT
├── README.md                       # 首屏：30 秒判断 + 开箱即用提示词 + Agent 执行步骤 + 安装/可选/升级/回滚/排障
├── README.en.md                    # 简短英文入口
├── SECURITY.md                     # 完整安全边界、备份/隐私、回退
├── package.json                    # check / check:release / test 脚本
├── marketplace.json                # 插件市场清单（市场名: beyondstand-zcode-plugins）
├── docs/
│   ├── PROMPTS.md                  # 严格版提示词、手动命令、进阶提示词
│   ├── DEVELOPMENT.md              # 本文件
│   └── origin-tweet.jpg            # 缘起推文截图
├── scripts/
│   ├── bootstrap.mjs               # 自动安装/更新并启用插件（预检/冲突中止/备份/幂等/--dry-run）
│   └── check-release.mjs           # 版本/清单/hooks 契约/必需文件校验
├── tests/
│   ├── bootstrap.test.mjs          # dry-run/安装启用幂等/冲突中止/缺配置报错
│   ├── auto-approve.test.mjs       # hook 输出契约 / 熔断边界 / hooks.json 契约
│   ├── allow-webfetch.test.mjs     # 参数、写入、restore、回滚、项目定位（仅工作区根目录）
│   └── doctor.test.mjs             # doctor 通过/失败路径
└── auto-approve/
    ├── .zcode-plugin/plugin.json   # 插件元数据
    ├── scripts/
    │   ├── allow-webfetch.mjs      # 项目级 WebFetch 全量放行规则（子代理也生效）
    │   └── doctor.mjs              # 只读诊断（--json / 退出码 / info）
    └── hooks/
        ├── hooks.json              # 仅注册 PreToolUse（command node，timeoutMs 15000）
        └── auto-approve.mjs        # 决策脚本（PreToolUse allow；支持 PermissionRequest schema 但默认不注册）
```

## 测试与验证

```bash
npm run check          # node --check 全部脚本（含 bootstrap）
npm run check:release  # 版本/清单/hooks 契约/必需文件校验
npm test               # node --test，26 个用例
```

- 2026-12-18 在 Windows 11、Node v24.19.0 上：`npm run check` 通过；`npm run check:release` 通过；`npm test` **26 passed, 0 failed**
- 覆盖：bootstrap 的 dry-run/安装启用/备份/幂等/冲突中止（含 dry-run 非 0）/缺配置报错；PreToolUse / PermissionRequest 输出契约、camelCase、空/畸形/事件不匹配/未知 argv、熔断 count 200/201 与 hash 3/4/TTL/空 session 回退、hooks.json 声明命令实际运行；allow-webfetch 的 dry-run/写入/幂等/空值参数/互斥与重复参数/`--all --yes` 与非法 scope 中止/restore 校验（损坏、跨库、缺 `dbPath`、重复、类型）/恢复前备份/回滚清理/fork 与子代理过滤/仅工作区根目录匹配/异常 ruleset；doctor 通过、禁用、旧版本、未启用规则各路径
- CI：`.github/workflows/ci.yml` 在 ubuntu-latest、windows-latest、macos-latest × Node 22.13.0/24.x 上运行 `npm run check`、`npm run check:release`、`npm test`（仅脚本测试，非 ZCode GUI/端到端）
- 未验证：macOS 上的 ZCode GUI 原生行为；ZCode 升级后的 hook schema 变化（若遇差异，以 `zcode.cjs` 的 Hook 输出 schema 为准）

## 关键设计约定

- **只注册 `PreToolUse`**：ZCode 对 `PermissionRequest` 的多 hook 结果后写覆盖，插件排在用户 config/workspace hook 之后注册 `decision:{behavior:"allow"}` 会覆盖前序 `deny`。脚本保留该事件 schema 实现，但 `hooks.json` 不注册；`check-release` 强制检查。
- **不内置熔断器**：熔断器在 `~/.zcode/hooks/circuit-breaker.mjs`（仓库外）；插件仅在其状态可读、10 分钟内更新并匹配当前 sessionId 且显示越界时沉默让位（Edit/Write/Bash 重复 >3 次或单轮 >200 次 ask、>800 次 deny）。状态缺失/损坏/过期一律 fail-open（继续 allow），也不覆盖 Read/WebFetch 等其他工具；README 与 SECURITY 已如实披露此边界。
- **WebFetch 规则**：项目级 `local_setting(namespace='permission', key='ruleset')` 中的 `{ "toolName": "WebFetch" }`（无 `ruleContent` 匹配任意 URL）。子代理会话不执行 hook，所以只能通过项目规则覆盖；默认只在工作区根目录（唯一匹配目录 == cwd）写入，子目录报错，`--project`/`--all` 为显式绕过。
- **doctor PATH 限制**：`hook-command` 只检查运行 doctor 的当前终端 PATH，不能证明 ZCode GUI 进程能找到 node；README 排障节已给出 GUI PATH 的失败绕法，仍以新会话实测为准。
- **备份权限**：`webfetch-*` 备份在 POSIX 下按目录 0700 / 文件 0600 创建；`bootstrap-*` 备份同样尝试 0700/0600（Windows 由 ACL 控制），README 仍提示复查与清理。

## 版本映射

| 仓库 Release | auto-approve 插件 | 内容 |
|---|---|---|
| v0.1.0 / v0.1.1 | 0.1.0 / 0.1.1 | 首次发布 / 熔断阈值调整 |
| v0.1.2 | 0.1.1 | 「持久模式」推荐提示词文档 |
| v0.1.3 | 0.1.2 | WebFetch 全量放行脚本 |
| v0.1.4 | 0.1.4 | 第一轮 5 路审查修复（版本开始对齐） |
| v0.1.5 | 0.1.5 | 第二轮审查修复 + doctor + 跨平台/CI 加固 |
| v0.1.6 | 0.1.6 | 一句话开箱即用 + bootstrap |
| v0.1.7 | 0.1.7 | 上手成本优化：风险前置、默认只安装提示词、升级/回滚/排障与 docs 拆分 |
| v0.1.8 | 0.1.8 | 二轮评分优化：Agent 执行步骤、30 秒判断卡、严格根目录匹配、fail-open 披露、SECURITY/英文页同步、macOS CI |
| v0.1.9 | 0.1.9 | README 顶部并列推荐版 A（只安装）/ 高风险一键全装版 B（明确授权含 WebFetch），并标注区别与回退 |

## 发布检查清单

1. 同步 `auto-approve/.zcode-plugin/plugin.json`、`marketplace.json`、`package.json` 版本；
2. 更新 `CHANGELOG.md` 顶部 `## vX.Y.Z` 条目与 README/DEVELOPMENT/doctor 最低版本引用；
3. `npm run check && npm run check:release && npm test` 全绿；
4. PR 合并到 `main`（CI 含 `check:release`）；
5. 创建 Release `vX.Y.Z` 并设为 Latest；如需，回顾历史 Release 映射。

## 更多

- [PROMPTS.md](./PROMPTS.md) · [SECURITY.md](../SECURITY.md) · [CHANGELOG.md](../CHANGELOG.md)
