# ZCode auto-approve

[中文](./README.md) | English

A ZCode plugin that lets main-session `PreToolUse` permission prompts pass without asking, so unattended runs are not blocked by dialogs. Third-party open-source plugin, not a built-in ZCode mode. This page is a short entry; the [Chinese README](./README.md) is the reference for manual steps and troubleshooting.

## Read this before installing

- **No built-in circuit breaker.** Main-session `PreToolUse` prompts (Bash / Edit / Write) are allowed directly. The plugin only steps aside when you separately deploy `~/.zcode/hooks/circuit-breaker.mjs` (not in this repo) and its state file is readable, updated within 10 minutes and matches the session, when the same Edit/Write/Bash input repeats more than 3 times, or one round exceeds 200 calls. Missing, corrupt or expired state keeps allowing (fail-open), and other tools such as Read/WebFetch are not covered.
- **Scope:** the hook applies to every project you open in ZCode, not only the current folder.
- **Not covered:** user questions, plan confirmations, auto-resume, quota or tool failures. Subagents do not run the hook; their Bash/Edit/Write may still prompt.
- **Do not run unattended auto-approval on tasks driven by untrusted web pages, issues or repo docs** — prompt injection can execute local commands. Avoid unattended runs in folders with secrets.
- **WebFetch blanket allow is optional and off by default.** It writes a persistent DB rule for any URL (main session and subagents); disabling or uninstalling the plugin does not remove it — roll back with `--restore`.
- **What changes:** bootstrap backs up three JSON files (`config.json`, `known_marketplaces.json`, `installed_plugins.json`) to `~/.zcode/backup/bootstrap-*`, and writes `~/.zcode/cli/plugins/cache/beyondstand-zcode-plugins/` and `marketplaces/beyondstand-zcode-plugins/` (not backed up; delete manually to roll back). Your project files are not touched. Backups may contain tokens or keys; POSIX modes are attempted 0700/0600 — verify them.
- **How to stop:** Settings → Plugin Management → disable or uninstall Auto Approve, then restart ZCode. WebFetch rules need a separate `--restore`.

## Install prompts — pick one version

Open your project folder in ZCode, start a new conversation, and copy one of the two prompts below. Both install and enable the plugin; they differ only in whether the WebFetch blanket-allow rule is written at the same time.

| | Version A (recommended) | Version B (high risk, one pass) |
|---|---|---|
| Does | Install plugin only | Install plugin and write the WebFetch blanket-allow rule |
| WebFetch | Off (can be added later with confirmation) | On: persistent DB rule for any URL and subagents; disabling or uninstalling does not remove it; revert with `--restore` |
| Confirmation | Shows the plan, waits for your "可以" | This message is the authorization: read-only prechecks first, install and write only if every condition passes, no further question; stop otherwise |
| Use when | You only need main-session auto-approval, or want to try first | You need subagents' WebFetch to never prompt and accept the risk |

### Version A (recommended): install only

```text
Follow the "安装提示词 → Agent 执行步骤" section of https://github.com/Beyondstand/zcode-auto-approve to install and enable the auto-approve plugin only: first check Node.js 22.13+, Git and ~/.zcode/cli/config.json (stop and tell me how to fix if missing); do not enable WebFetch blanket allow, do not run allow-webfetch.mjs, and do not change other settings. Do read-only prechecks first, show me your plan and commands, and wait for my "可以" before acting; stop on any error or uncertainty. When done, tell me the backup location, how to disable it, and remind me to restart ZCode or open a new session.
```

### Version B (high risk, one pass): install and write WebFetch blanket allow

```text
Follow the "安装提示词 → Agent 执行步骤" section of https://github.com/Beyondstand/zcode-auto-approve to install and enable the auto-approve plugin and write the WebFetch blanket-allow rule for the current workspace (I understand the rule is persistent, applies to any URL and subagents, is not removed by disabling or uninstalling the plugin, and must be rolled back with --restore). Do read-only prechecks first: if Node.js 22.13+, Git or ~/.zcode/cli/config.json is missing or fails, another auto-approve plugin is enabled, plugins.enabled=false, or allow-webfetch --dry-run finds multiple candidates or its single matched directory does not equal the current workspace root, stop and paste the output back. If all conditions pass, I authorize you to install and write without asking again. Finally run doctor and report the install path, backup paths, and how to disable or roll back; remind me to restart ZCode or open a new session.
```

You need ZCode (already launched, with a project open), Node.js 22.13 or newer, Git, and access to GitHub. You do not need to know the command line.

Verified on Windows 11; CI runs the test scripts on Ubuntu/Windows/macOS, not the ZCode GUI, and macOS ZCode is unverified. The first install still needs you present to approve tool calls (the plugin is not active yet). Restart ZCode or open a new session after installing. Full step-by-step agent instructions are in the [Chinese README](./README.md).

## Manual install

```bash
mkdir -p "$HOME/.zcode/src"
git clone https://github.com/Beyondstand/zcode-auto-approve.git "$HOME/.zcode/src/zcode-auto-approve"
node "$HOME/.zcode/src/zcode-auto-approve/scripts/bootstrap.mjs" --dry-run
node "$HOME/.zcode/src/zcode-auto-approve/scripts/bootstrap.mjs"
node "$HOME/.zcode/src/zcode-auto-approve/auto-approve/scripts/doctor.mjs"
```

`bootstrap.mjs` backs up the three JSON configs, copies the plugin into the cache, registers the marketplace and enables `auto-approve@beyondstand-zcode-plugins`. It aborts without writing if Node < 22.13, another `auto-approve@*` is already enabled, or `config.plugins.enabled === false`. You can also add `https://github.com/Beyondstand/zcode-auto-approve` via Settings → Plugin Management. For manual UI installs, replace `<repo>/auto-approve/scripts/` with `<installPath>/scripts/` in the commands below.

## Optional: WebFetch blanket allow (off by default)

Run `allow-webfetch.mjs --dry-run` from the target workspace root (a subdirectory fails), read the printed 当前目录 / 目标项目 / 匹配目录 / 规则数变化, and write only when the single matched directory equals the workspace root and you reply "确认写入". Roll back with `--restore "<actual backup path>" --dry-run` then `--yes`; restore overwrites the whole old ruleset (rules added later are lost), only touches projects listed in that backup, and multi-project writes need separate restores. See [README.md](./README.md) and [docs/PROMPTS.md](./docs/PROMPTS.md).

## Upgrade / disable / rollback

- Upgrade (auto-install clone `$HOME/.zcode/src/zcode-auto-approve`): `git pull`, `node scripts/bootstrap.mjs --dry-run`, `node scripts/bootstrap.mjs`, restart ZCode, run `node "$HOME/.zcode/src/zcode-auto-approve/auto-approve/scripts/doctor.mjs"` from the project root. For manual UI installs and old `dev-draft-*` cleanup, follow [README.md](./README.md).
- Uninstall / restore: only the earliest `bootstrap-<timestamp>` backup taken before the first install restores the pre-install state; do not use an upgrade-time backup for this. While ZCode is closed, copy `config.json` to `~/.zcode/cli/` and `known_marketplaces.json` / `installed_plugins.json` to `~/.zcode/cli/plugins/`. WebFetch rules remain after uninstall until restored with `--restore`.
- Delete `bootstrap-*`, `webfetch-blanket-backup-*.json` and `webfetch-pre-restore-backup-*.json` once you no longer need rollback; they may contain tokens or keys.

## More docs

- [docs/PROMPTS.md](./docs/PROMPTS.md) — step-by-step prompts, manual commands, optional advanced prompts
- [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) — repo layout, tests/CI, version map, release checks
- [SECURITY.md](./SECURITY.md) · [CHANGELOG.md](./CHANGELOG.md) · MIT License
