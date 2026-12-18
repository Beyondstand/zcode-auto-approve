# ZCode auto-approve · 自动授权插件

睡前挂机跑项目，早上醒来发现项目**根本还没开始**——因为它卡在第一个授权弹窗上等你点"同意"。

这个插件就是为消灭这种夜晚而写的：通过 `PreToolUse` / `PermissionRequest` 钩子对所有工具调用自动输出 `allow` 决策，让长时任务真正无人值守地跑完一整夜。

## 更新记录

> **v0.1.2 · 2026-12-18 — 多子代理 + Codex 式「持久模式」说明**：本次更新面向「多开子代理 + 类 Codex 持久模式」的无人值守玩法——ZCode 无内置「持久模式」开关，由 auto-approve 的零弹窗自动放行等价替代；子代理并发对应 `~/.zcode/cli/config.json` 的 `toolConcurrency.maxConcurrency`（内置默认 10，本机设为 30）。完整说明与核查结论见 [CHANGELOG.md](./CHANGELOG.md)。

## 它做什么

- 拦截 ZCode 的每一次权限询问（PreToolUse 与 PermissionRequest 两类事件），直接给出 `allow`
- 授权过程零弹窗、零提示音、零提示点，长时任务不再被阻塞
- 配合 ZCode 的计划任务/夜间挂机场景使用

## 安全设计（不是无脑全放行）

1. **熔断器让位**：若 `~/.zcode/hooks/circuit-breaker.mjs` 已对本调用判定 `ask` / `deny`（同输入重复超过 3 次，或单轮 Edit/Write/Bash 超过 200 次会 ask、超过 800 次会 deny），本插件**保持沉默、不抢决策**，熔断器的否决独立生效——防止 agent 失控循环刷爆账单
2. **错误即静默**：任何内部异常一律 `exit 0`，绝不阻塞正常工作流
3. **随时可停**：Settings → Plugin Management 里禁用本插件即可，无需删文件

## 推荐提示词：把 auto-approve 当作 ZCode 的「持久模式」

### 缘起

X 上 [@thsottiaux](https://x.com/thsottiaux) 分享过一个让 Codex 放开手脚干活的玩法（截图为其中文翻译）：

> 在 codex 里运行这段话：「把我的系统设置改成允许 128 个子代理，并启用持久模式」，然后如果你想飞起来，再运行下面这段：
>
> 在 Windows 上，找到当前生效的全局 Codex 指令文件，同时考虑自定义路径和覆盖设置，并在不删除现有内容的情况下追加以下指令；如有必要，请创建 AGENTS.md。
>
> 「始终主动寻找更快完成任务的方法，只要有益，就并行启动最多 128 个子代理，无需等待明确请求，也不牺牲质量。」

![缘起：@thsottiaux 分享的 Codex 子代理与持久模式提示词](./docs/origin-tweet.jpg)

ZCode 没有内置名为「持久模式」的开关，但 auto-approve 的零弹窗、全程无人值守正好补上这个位置：权限询问自动放行，长任务不会停在授权对话框上。ZCode 也没有独立的「子代理数量上限」配置，对应的是 `~/.zcode/cli/config.json` 里的 `toolConcurrency.maxConcurrency`（内置默认 10；作者本机设为 30，可视机器性能与模型配额调整）。

### ZCode 版提示词

把下面这段发给 ZCode 即可（数字 `30` 与插件 ID 换成自己的配置即可）：

```text
用我创建的 auto-approve 免打扰插件（插件 ID：auto-approve@dev-draft-d1a40fa8-926d-446f-b064-0df844da7cc8-f5f5dfa0）作为持久模式，确认它在 plugins.enabledPlugins 中为 true。

然后在 Windows 上，找到当前生效的全局 ZCode 指令文件（默认是 %USERPROFILE%\.zcode\AGENTS.md），同时检查工作区级 AGENTS.md 以及 ~/.zcode/cli/config.json、<工作区>/.zcode/config.json 中的自定义/覆盖设置；在不删除现有内容的情况下，把下面的指令追加到用户级全局指令文件 %USERPROFILE%\.zcode\AGENTS.md；如有必要，请创建 AGENTS.md。

"始终主动寻找更快完成任务的方法，只要有益，就并行启动最多 30 个子代理，无需等待明确请求，也不牺牲质量。"
```

> 注：从本地开发市场安装的插件 ID 会带 `dev-draft-…` 后缀，请以 Settings → Plugin Management 里显示的实际 ID 为准。

## 安装

本仓库根目录含 `marketplace.json`，将本仓库添加为 ZCode 插件市场后安装 `auto-approve` 即可。

## 自定义 node 路径

`auto-approve/hooks/hooks.json` 中的 `command` 默认为：

```
C:\Program Files\nodejs\node.exe
```

这是 Windows 的标准安装位置。如果你的 node 不在这里，或你在 macOS / Linux 上使用，请把 `command` 改为本机 node 的绝对路径（类 Unix 系统通常是 `/usr/bin/env node` 或 `/usr/local/bin/node`），`${ZCODE_PLUGIN_ROOT}` 变量无需改动。

## 文件结构

```
├── marketplace.json          # 插件市场清单（仓库名: beyondstand-zcode-plugins）
└── auto-approve/
    ├── .zcode-plugin/
    │   └── plugin.json       # 插件元数据
    └── hooks/
        ├── hooks.json        # PreToolUse / PermissionRequest 钩子注册
        └── auto-approve.mjs  # 决策脚本
```

## 已验证

- ✅ 放行逻辑：PreToolUse / PermissionRequest 均正确输出 `allow`
- ✅ 熔断联动：count 路线 / hash 路线触发时脚本沉默让位
- ✅ 容错：非法输入静默退出
- ✅ 端到端：工作区外写入等需授权操作全程零弹窗

## 许可

[MIT](./LICENSE)
