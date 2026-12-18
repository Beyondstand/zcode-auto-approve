# ZCode auto-approve

[中文](./README.md) | English

A ZCode plugin that auto-approves **main-session `PreToolUse`** permission prompts so unattended runs don't stall on dialogs. Third-party open-source plugin — not a built-in ZCode mode.

## Safety first (30 seconds)

- **No built-in circuit breaker.** After installation, main-session `PreToolUse` prompts (including Bash / Edit / Write) are allowed directly. It only defers when you separately deploy `~/.zcode/hooks/circuit-breaker.mjs` and its state says ask/deny.
- **Not covered:** user questions, plan confirmations, auto-resume, quota/tool failures. **Subagents** do not run the hook; their Bash/Edit/Write may still prompt.
- **WebFetch blanket allow is optional and OFF by default.** It writes a persistent DB rule for any URL (main session + subagents); disabling/uninstalling the plugin does **not** remove it — restore via `--restore`.
- Backups only cover **ZCode config** (`~/.zcode/backup/bootstrap-*`), not your project files. Use only on trusted projects. Full model: [SECURITY.md](./SECURITY.md).

## Quick start (copy this into ZCode — install only)

Open your project folder in ZCode, start a new conversation, and send:

```text
Follow the "开箱即用" section of https://github.com/Beyondstand/zcode-auto-approve to install and enable the auto-approve plugin: first check Node.js 22.13+ and Git (stop and tell me how to install if missing); clone the repo to <HOME>/.zcode/src/zcode-auto-approve and run node scripts/bootstrap.mjs; install the plugin only, do not enable WebFetch blanket allow, do not change other settings. Show me your plan and wait for my "yes" before acting; stop on any error. Report backup locations and how to disable it when done.
```

Requirements: ZCode has been started once; **Node.js ≥ 22.13**; **Git**; GitHub reachable. Verified on Windows 11; CI covers Ubuntu + Windows; macOS is best-effort (not natively verified). First install still needs you present to approve tool calls (the plugin isn't active yet). **Restart ZCode or open a new session** after installing. Detailed manual steps: [README.md](./README.md).

## Manual install

```bash
mkdir -p "$HOME/.zcode/src"
git clone https://github.com/Beyondstand/zcode-auto-approve.git "$HOME/.zcode/src/zcode-auto-approve"
node "$HOME/.zcode/src/zcode-auto-approve/scripts/bootstrap.mjs" --dry-run
node "$HOME/.zcode/src/zcode-auto-approve/scripts/bootstrap.mjs"
node "$HOME/.zcode/src/zcode-auto-approve/auto-approve/scripts/doctor.mjs"
```

`bootstrap.mjs` backs up `config.json`, `known_marketplaces.json`, `installed_plugins.json` to `~/.zcode/backup/bootstrap-<timestamp>/`, copies the plugin into the cache, registers the marketplace and enables `auto-approve@beyondstand-zcode-plugins`. It aborts without writing if Node < 22.13, another `auto-approve@*` is already enabled, or `config.plugins.enabled === false`. You can also add `https://github.com/Beyondstand/zcode-auto-approve` via Settings → Plugin Management.

## Optional: WebFetch blanket allow (high risk, off by default)

Run `allow-webfetch.mjs --dry-run` from the target workspace root, inspect "当前目录 / 目标项目 / 匹配目录", and only write when the single matched directory equals the workspace root. It requires confirmation and is persistent in `~/.zcode/cli/db/db.sqlite`; rollback with `--restore <backup.json> --dry-run` then `--yes`. See [README.md](./README.md) and [docs/PROMPTS.md](./docs/PROMPTS.md).

## Upgrade / disable / rollback

- Upgrade: `cd <repo> && git pull`, rerun `node scripts/bootstrap.mjs`, restart ZCode, run `doctor.mjs`.
- Disable/uninstall: Settings → Plugin Management disable/uninstall Auto Approve, restart ZCode. WebFetch rules remain until restored via `--restore`.
- Restore installer config: copy the three JSON files from `~/.zcode/backup/bootstrap-<timestamp>/` back while ZCode is closed.

## More docs

- [docs/PROMPTS.md](./docs/PROMPTS.md) — strict step-by-step prompts, manual commands, optional advanced prompts
- [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) — repo layout, tests/CI, version map, release checks
- [SECURITY.md](./SECURITY.md) · [CHANGELOG.md](./CHANGELOG.md) · MIT License
