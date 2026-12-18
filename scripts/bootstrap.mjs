#!/usr/bin/env node
// ZCode auto-approve 开箱即用安装引导（bootstrap）
// 在已克隆的本仓库中运行：
//   node scripts/bootstrap.mjs            # 安装/更新并启用 auto-approve
//   node scripts/bootstrap.mjs --dry-run  # 只预览将修改什么，不写任何文件
//
// 它模拟 ZCode「添加本仓库为插件市场并安装插件」的落地结果（均带备份、幂等）：
//   1. 读取仓库根 marketplace.json 与 auto-approve/.zcode-plugin/plugin.json
//   2. 备份 ~/.zcode/cli/config.json、plugins/known_marketplaces.json、plugins/installed_plugins.json
//   3. 复制插件到 ~/.zcode/cli/plugins/cache/<marketplace>/auto-approve/<version>
//   4. 复制市场元数据到 ~/.zcode/cli/plugins/marketplaces/<marketplace>/
//   5. 更新 known_marketplaces.json（source: github Beyondstand/zcode-auto-approve）
//   6. 更新 installed_plugins.json（安装记录）
//   7. 把 config.json 的 plugins.enabledPlugins["auto-approve@<marketplace>"] 设为 true
//
// 脚本只负责“安装并启用”；WebFetch 全量放行默认关闭，仅在用户明确要求时按 README 可选节添加，
// 并用 doctor.mjs 只读检查（在目标工作区根目录运行）。安装 hook 后需重启 ZCode / 新开会话才会加载。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const ZCODE_HOME = process.env.ZCODE_HOME || path.join(os.homedir(), '.zcode');
const CLI_ROOT = path.join(ZCODE_HOME, 'cli');
const CONFIG = path.join(CLI_ROOT, 'config.json');
const PLUGINS_ROOT = path.join(CLI_ROOT, 'plugins');
const KNOWN = path.join(PLUGINS_ROOT, 'known_marketplaces.json');
const INSTALLED = path.join(PLUGINS_ROOT, 'installed_plugins.json');
const REPO_GITHUB = 'Beyondstand/zcode-auto-approve';

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function readJsonOr(file, fallback) {
  try {
    return readJson(file);
  } catch {
    return fallback;
  }
}

function display(p) {
  try {
    const home = os.homedir();
    const abs = path.resolve(String(p));
    return abs.toLowerCase().startsWith(home.toLowerCase() + path.sep)
      ? '~' + abs.slice(home.length)
      : abs;
  } catch {
    return String(p);
  }
}

function cmpVersion(a, b) {
  const pa = String(a).replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

function parseArgs(argv) {
  const opts = { dryRun: false };
  for (const a of argv) {
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--help' || a === '-h') {
      console.log('用法: node scripts/bootstrap.mjs [--dry-run]\n安装/更新并启用 auto-approve 插件（写入 ~/.zcode/cli 下的插件缓存与配置，先自动备份）。');
      process.exit(0);
    } else {
      console.error(`未知参数: ${a}`);
      process.exit(2);
    }
  }
  return opts;
}

export function runCli(argv = process.argv.slice(2)) {
  try {
    const opts = parseArgs(argv);
    if (cmpVersion(process.versions.node, '22.13.0') < 0)
      throw new Error(`需要 Node.js >= 22.13（当前 ${process.versions.node}）`);
    if (!fs.existsSync(CONFIG)) {
      throw new Error(
        `未找到 ZCode 配置 ${display(CONFIG)}；请先安装并至少启动一次 ZCode（或检查 ZCODE_HOME）。`,
      );
    }
    const marketplace = readJson(path.join(REPO_ROOT, 'marketplace.json'));
    const plugin = readJson(path.join(REPO_ROOT, 'auto-approve', '.zcode-plugin', 'plugin.json'));
    const entry = Array.isArray(marketplace.plugins)
      ? marketplace.plugins.find((p) => p.name === plugin.name)
      : null;
    if (!entry) throw new Error(`marketplace.json 中找不到插件 ${plugin.name}`);
    if (entry.version !== plugin.version)
      throw new Error(`marketplace.json 版本 ${entry.version} 与 plugin.json 版本 ${plugin.version} 不一致`);
    if (entry.source !== './auto-approve')
      throw new Error(`marketplace.json 的 source 应为 ./auto-approve（实际 ${entry.source}）`);

    const marketplaceId = marketplace.name;
    const pluginId = `${plugin.name}@${marketplaceId}`;
    const version = plugin.version;
    const cacheDir = path.join(PLUGINS_ROOT, 'cache', marketplaceId, plugin.name, version);
    const marketDir = path.join(PLUGINS_ROOT, 'marketplaces', marketplaceId);
    const now = new Date().toISOString();
    const stamp = now.replace(/[:.]/g, '-');
    const backupDir = path.join(ZCODE_HOME, 'backup', `bootstrap-${stamp}`);

    // 先读配置并检查阻断条件（dry-run 也显示这些信息）
    const configExisting = readJson(CONFIG);
    if (!configExisting || typeof configExisting !== 'object' || Array.isArray(configExisting))
      throw new Error('config.json 顶层不是对象，拒绝修改');
    const enabledMap = configExisting.plugins?.enabledPlugins || {};
    const otherEnabled = Object.keys(enabledMap).filter(
      (k) => k.startsWith('auto-approve@') && k !== pluginId && enabledMap[k] === true,
    );
    const installedExisting = readJsonOr(INSTALLED, { version: 1, plugins: [] });
    const prevRec = Array.isArray(installedExisting.plugins)
      ? installedExisting.plugins.find(
          (p) => p && (p.id === pluginId || (p.name === plugin.name && p.marketplace === marketplaceId)),
        )
      : null;
    const currentVersion = prevRec?.version || '(未安装)';
    const pluginsDisabled = configExisting.plugins?.enabled === false;

    if (opts.dryRun) {
      console.log('[dry-run] 将安装 auto-approve ' + version + '（当前已安装: ' + currentVersion + '）');
      console.log('[dry-run] 插件 ID: ' + pluginId);
      console.log('[dry-run] 缓存目录: ' + display(cacheDir));
      console.log('[dry-run] 市场目录: ' + display(marketDir));
      console.log('[dry-run] 将更新: ' + display(KNOWN) + '、' + display(INSTALLED) + '、' + display(CONFIG));
      console.log('[dry-run] 配置备份目录: ' + display(backupDir));
      if (otherEnabled.length)
        console.log('[dry-run] ⚠️ 检测到其他已启用的 auto-approve 插件: ' + otherEnabled.join(', ') + '（正式运行将中止）');
      if (pluginsDisabled) console.log('[dry-run] ⚠️ config.plugins.enabled=false（正式运行将中止）');
      if (otherEnabled.length || pluginsDisabled) return 2;
      return 0;
    }
    if (otherEnabled.length)
      throw new Error(
        `检测到其他已启用的 auto-approve 插件: ${otherEnabled.join(', ')}；请先在 Plugin Management 禁用旧版本后重试（未做任何修改）。`,
      );
    if (pluginsDisabled)
      throw new Error('config.plugins.enabled 为 false（插件全局被禁用）；请先启用插件功能后重试（未做任何修改）。');
    fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
    try {
      fs.chmodSync(backupDir, 0o700);
    } catch {}
    for (const f of [CONFIG, KNOWN, INSTALLED]) {
      if (fs.existsSync(f)) {
        const dest = path.join(backupDir, path.basename(f));
        fs.copyFileSync(f, dest);
        try {
          fs.chmodSync(dest, 0o600);
        } catch {}
      }
    }

    // 1) 复制插件与市场缓存
    fs.rmSync(cacheDir, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(cacheDir), { recursive: true });
    fs.cpSync(path.join(REPO_ROOT, 'auto-approve'), cacheDir, { recursive: true });

    fs.rmSync(marketDir, { recursive: true, force: true });
    fs.mkdirSync(marketDir, { recursive: true });
    fs.copyFileSync(
      path.join(REPO_ROOT, 'marketplace.json'),
      path.join(marketDir, 'marketplace.json'),
    );
    fs.cpSync(
      path.join(REPO_ROOT, 'auto-approve'),
      path.join(marketDir, 'auto-approve'),
      { recursive: true },
    );

    // 2) known_marketplaces.json
    const known = readJsonOr(KNOWN, { version: 1, marketplaces: [] });
    if (!Array.isArray(known.marketplaces)) known.marketplaces = [];
    const prevKnown = known.marketplaces.find((m) => m.id === marketplaceId);
    const knownEntry = {
      id: marketplaceId,
      source: { source: 'github', repo: REPO_GITHUB },
      name: marketplace.name,
      description: 'ZCode plugins by Beyondstand (auto-approve + doctor)',
      addedAt: prevKnown?.addedAt || now,
      pluginCount: Array.isArray(marketplace.plugins) ? marketplace.plugins.length : 1,
      lastUpdated: now,
      cacheTransactionId: prevKnown?.cacheTransactionId || randomUUID(),
    };
    const kIdx = known.marketplaces.findIndex((m) => m.id === marketplaceId);
    if (kIdx >= 0) known.marketplaces[kIdx] = knownEntry;
    else known.marketplaces.push(knownEntry);
    fs.writeFileSync(KNOWN, JSON.stringify(known, null, 2), 'utf8');

    // 3) installed_plugins.json
    const installed = readJsonOr(INSTALLED, { version: 1, plugins: [] });
    if (!Array.isArray(installed.plugins)) installed.plugins = [];
    const iIdx = installed.plugins.findIndex(
      (p) => p && (p.id === pluginId || (p.name === plugin.name && p.marketplace === marketplaceId)),
    );
    const prevInstalled = iIdx >= 0 ? installed.plugins[iIdx] : null;
    const record = {
      id: pluginId,
      name: plugin.name,
      marketplace: marketplaceId,
      version,
      installPath: cacheDir,
      installedAt: prevInstalled?.installedAt || now,
      updatedAt: now,
      scope: 'user',
      source: entry.source,
      cacheTransactionId: prevInstalled?.cacheTransactionId || randomUUID(),
    };
    if (iIdx >= 0) installed.plugins[iIdx] = record;
    else installed.plugins.push(record);
    fs.writeFileSync(INSTALLED, JSON.stringify(installed, null, 2), 'utf8');

    // 4) config.json
    const config = configExisting;
    if (!config.plugins || typeof config.plugins !== 'object' || Array.isArray(config.plugins))
      config.plugins = {};
    if (
      !config.plugins.enabledPlugins ||
      typeof config.plugins.enabledPlugins !== 'object' ||
      Array.isArray(config.plugins.enabledPlugins)
    )
      config.plugins.enabledPlugins = {};
    config.plugins.enabledPlugins[pluginId] = true;
    fs.writeFileSync(CONFIG, JSON.stringify(config, null, 2), 'utf8');

    console.log(`✅ 已安装并启用 auto-approve ${version}`);
    console.log(`   插件 ID: ${pluginId}`);
    console.log(`   安装路径: ${display(cacheDir)}`);
    console.log(`   市场来源: https://github.com/${REPO_GITHUB}`);
    console.log(`   配置备份: ${display(backupDir)}`);
    const others = Object.keys(config.plugins.enabledPlugins).filter(
      (k) => k.startsWith('auto-approve@') && k !== pluginId && config.plugins.enabledPlugins[k] === true,
    );
    if (others.length)
      console.log(`⚠️ 检测到其他已启用的 auto-approve 插件: ${others.join(', ')}；建议在 Plugin Management 禁用旧版本避免重复`);
    if (config.plugins.enabled === false)
      console.log('⚠️ config.plugins.enabled 为 false，请在配置中开启插件功能后重试');
    console.log('');
    console.log('下一步：');
    console.log('  1. 重启 ZCode 或新开会话，让插件 hook 生效');
    console.log(`  2. 在目标工作区根目录运行 node "${path.join(cacheDir, 'scripts', 'doctor.mjs')}" 检查安装状态`);
    console.log('  3. （可选，默认不做）仅当确实需要“子代理打开任意 URL 也免确认”时，再按 README「可选：网页全量放行」先 --dry-run 核对并另行确认');
    return 0;
  } catch (e) {
    console.error(`失败: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(runCli());
}
