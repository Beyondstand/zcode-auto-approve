# 开发与维护文档

## 文件结构

```
├── .github/workflows/ci.yml        # CI：ubuntu/windows/macos × Node 22.13.0/24.x；check / check:release / test
├── .gitattributes                  # 统一 LF
├── .gitignore
├── CHANGELOG.md                    # 更新记录（v0.1.0 → 最新）
├── LICENSE                         # MIT
├── README.md                       # 首屏：先看风险 + 安装提示词（两个版本）+ Agent 执行步骤 + 安装/可选/升级/回滚/排障
├── README.en.md                    # 简短英文入口
├── SECURITY.md                     # 安全说明、备份与隐私、回退
├── package.json                    # check / check:release / check:wording / test 脚本
├── marketplace.json                # 插件市场清单（市场名: beyondstand-zcode-plugins）
├── docs/
│   ├── PROMPTS.md                  # 严格版提示词、手动命令、进阶提示词
│   ├── DEVELOPMENT.md              # 本文件
│   └── origin-tweet.jpg            # 缘起推文截图
├── scripts/
│   ├── bootstrap.mjs               # 自动安装或更新并启用插件（预检、冲突中止、备份、幂等、--dry-run）
│   ├── check-release.mjs           # 版本、清单、hooks 契约、必需文件校验
│   └── check-wording.mjs           # 用户可见文档的禁用词与正文 emoji 检查
├── tests/
│   ├── bootstrap.test.mjs          # dry-run、安装启用幂等、冲突中止、缺配置报错
│   ├── auto-approve.test.mjs       # hook 输出格式、熔断边界、hooks.json 契约
│   ├── allow-webfetch.test.mjs     # 参数、写入、restore、回滚、项目定位
│   └── doctor.test.mjs             # doctor 通过与失败路径
└── auto-approve/
    ├── .zcode-plugin/plugin.json   # 插件元数据
    ├── scripts/
    │   ├── allow-webfetch.mjs      # 项目级 WebFetch 全量放行规则（子代理也生效）
    │   └── doctor.mjs              # 只读诊断（--json、退出码、info）
    └── hooks/
        ├── hooks.json              # 只注册 PreToolUse（command node，timeoutMs 15000）
        └── auto-approve.mjs        # 决策脚本（PreToolUse allow；保留 PermissionRequest 输出格式但默认不注册）
```

## 测试与验证

```bash
npm run check          # node --check 全部脚本（含 bootstrap 与 check-wording）
npm run check:release  # 版本、清单、hooks 契约、必需文件
npm run check:wording  # 用户可见文档的禁用词与正文 emoji 检查
npm test               # node --test，26 个用例
```

- 2026-12-18 在 Windows 11、Node v24.19.0 上：`npm run check`、`npm run check:release`、`npm run check:wording` 通过；`npm test` 26 passed, 0 failed
- 四个测试文件覆盖 bootstrap 的预检、备份、幂等与冲突中止，hook 输出格式与熔断边界，allow-webfetch 的写入与 restore 校验，以及 doctor 的各条失败路径
- CI：`.github/workflows/ci.yml` 在 ubuntu-latest、windows-latest、macos-latest × Node 22.13.0/24.x 上运行 `npm run check`、`npm run check:release`、`npm test`（只跑脚本测试，不是 ZCode GUI 实测）
- 未验证：macOS 上的 ZCode GUI 原生行为；ZCode 升级后的 hook 输出格式变化（若有差异，以 `zcode.cjs` 的 hook 输出 schema 为准）

## 关键设计约定

- **只注册 `PreToolUse`**：ZCode 对 `PermissionRequest` 的多 hook 结果采用后写覆盖，插件排在用户 config/workspace hook 之后注册 `decision:{behavior:"allow"}` 会覆盖前序 `deny`。脚本保留该事件的输出格式，但 `hooks.json` 不注册；`check-release` 会检查这一点。
- **不内置熔断器**：熔断器在 `~/.zcode/hooks/circuit-breaker.mjs`（仓库外）；插件只在它的状态可读、10 分钟内更新并匹配当前 sessionId 且显示越界时让位（Edit/Write/Bash 重复 >3 次或单轮 >200 次 ask、>800 次 deny）。状态缺失、损坏或过期时继续放行（fail-open），Read/WebFetch 等其他工具不在覆盖范围内；README 与 SECURITY.md 已写明这一边界。
- **WebFetch 规则**：项目级 `local_setting(namespace='permission', key='ruleset')` 中的 `{ "toolName": "WebFetch" }`（无 `ruleContent` 即匹配任意 URL）。子代理会话不执行 hook，只能通过项目规则覆盖；默认只在工作区根目录（唯一匹配目录等于 cwd）写入，子目录报错，`--project`/`--all` 是显式指定。
- **doctor 的 PATH 限制**：`hook-command` 只检查运行 doctor 的终端 PATH，不能证明 ZCode GUI 进程能找到 node；README 排障节给了 GUI PATH 的处理办法，仍以新会话实测为准。
- **备份权限**：`webfetch-*` 备份在 POSIX 下按目录 0700、文件 0600 创建；`bootstrap-*` 同样尝试 0700/0600（Windows 由 ACL 控制），README 仍提示复查与清理。
- **措辞检查**：`scripts/check-wording.mjs` 在 CI 里挡住营销词和正文 emoji（清单见脚本内），`check:release` 会一并执行。

## 版本映射

| 仓库 Release | auto-approve 插件 | 内容 |
|---|---|---|
| v0.1.0 / v0.1.1 | 0.1.0 / 0.1.1 | 首次发布 / 熔断阈值调整 |
| v0.1.2 | 0.1.1 | 「持久模式」推荐提示词文档 |
| v0.1.3 | 0.1.2 | WebFetch 全量放行脚本 |
| v0.1.4 | 0.1.4 | 修复 hook 输出格式与权限边界问题；版本开始对齐 |
| v0.1.5 | 0.1.5 | 默认不注册 PermissionRequest、doctor、跨平台与 CI 加固 |
| v0.1.6 | 0.1.6 | 安装提示词与 bootstrap |
| v0.1.7 | 0.1.7 | 风险前置、默认只安装提示词、升级与回滚文档、docs 拆分 |
| v0.1.8 | 0.1.8 | Agent 执行步骤、严格根目录匹配、fail-open 披露、SECURITY 与英文页同步、macOS CI |
| v0.1.9 | 0.1.9 | README 顶部并列版本 A（只安装）与版本 B（安装并写入 WebFetch），标注区别与回退 |
| v0.1.10 | 0.1.10 | 文档改版：平实表述、减少重复与装饰性符号、补全 WebFetch 回退步骤，新增 `check-wording` 措辞检查 |

## 发布检查清单

1. 同步 `auto-approve/.zcode-plugin/plugin.json`、`marketplace.json`、`package.json` 版本；
2. 更新 `CHANGELOG.md` 顶部 `## vX.Y.Z` 条目与 README、DEVELOPMENT 的版本引用；
3. `npm run check && npm run check:release && npm test` 全绿（`check:release` 含措辞检查）；
4. PR 合并到 `main`；
5. 创建 Release `vX.Y.Z` 并设为 Latest；如需，回顾历史 Release 映射。

## 更多

- [PROMPTS.md](./PROMPTS.md) · [SECURITY.md](../SECURITY.md) · [CHANGELOG.md](../CHANGELOG.md)
