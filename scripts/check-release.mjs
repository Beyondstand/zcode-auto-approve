#!/usr/bin/env node
// 发布一致性校验：版本号、插件清单、hooks 契约、必需文件、文档版本引用与开箱即用入口。
// 用法: node scripts/check-release.mjs  （退出码 0=通过，1=失败）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

const plugin = readJson('auto-approve/.zcode-plugin/plugin.json');
const marketplace = readJson('marketplace.json');
const pkg = readJson('package.json');

if (pkg.version !== plugin.version)
  errors.push(`package.json version ${pkg.version} != plugin.json version ${plugin.version}`);
const entry = marketplace.plugins?.find((p) => p.name === plugin.name);
if (!entry) errors.push(`marketplace.json 缺少插件 ${plugin.name}`);
else {
  if (entry.version !== plugin.version)
    errors.push(`marketplace.json version ${entry.version} != plugin.json version ${plugin.version}`);
  if (entry.source !== './auto-approve')
    errors.push(`marketplace.json source 应为 ./auto-approve（实际 ${entry.source}）`);
}
if (!plugin.name || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(plugin.name))
  errors.push(`plugin.json name 不合规: ${plugin.name}`);

// hooks 契约：只注册 PreToolUse；command=node；timeoutMs>=15000
let hooks;
try {
  hooks = JSON.parse(fs.readFileSync(path.join(root, 'auto-approve', plugin.hooks || 'hooks/hooks.json'), 'utf8'));
} catch (e) {
  errors.push(`无法读取插件 hooks 配置: ${e.message}`);
}
if (hooks) {
  const events = hooks.hooks || {};
  const keys = Object.keys(events);
  if (keys.length !== 1 || keys[0] !== 'PreToolUse')
    errors.push(`hooks 应只注册 PreToolUse（当前 ${keys.join(', ') || '无'}）；不要注册 PermissionRequest（后写覆盖 deny 风险）`);
  for (const [ev, groups] of Object.entries(events)) {
    for (const g of groups || []) {
      for (const h of g.hooks || []) {
        if (h.type !== 'process') errors.push(`hooks.${ev}: 应为 type=process`);
        if (h.command !== 'node')
          errors.push(`hooks.${ev}: command 应为跨平台的 node（当前 ${JSON.stringify(h.command)}）`);
        if (typeof h.timeoutMs !== 'number' || h.timeoutMs < 15000)
          errors.push(`hooks.${ev}: timeoutMs 应 >= 15000（当前 ${h.timeoutMs}）`);
        if (!Array.isArray(h.args) || !String(h.args[0] || '').includes('hooks/auto-approve.mjs'))
          errors.push(`hooks.${ev}: args[0] 应指向 hooks/auto-approve.mjs`);
      }
    }
  }
}

const required = [
  'auto-approve/hooks/hooks.json',
  'auto-approve/hooks/auto-approve.mjs',
  'auto-approve/scripts/allow-webfetch.mjs',
  'auto-approve/scripts/doctor.mjs',
  'scripts/bootstrap.mjs',
  'scripts/check-release.mjs',
  'scripts/check-wording.mjs',
  'tests/bootstrap.test.mjs',
  'tests/auto-approve.test.mjs',
  'tests/allow-webfetch.test.mjs',
  'tests/doctor.test.mjs',
  'README.md',
  'README.en.md',
  'docs/PROMPTS.md',
  'docs/DEVELOPMENT.md',
  'SECURITY.md',
  'CHANGELOG.md',
  'LICENSE',
];
for (const rel of required) {
  if (!fs.existsSync(path.join(root, rel))) errors.push(`缺少必需文件: ${rel}`);
}
// 测试不应随插件打包进入市场缓存
if (fs.existsSync(path.join(root, 'auto-approve', 'test')))
  errors.push('auto-approve/test 不应存在；测试应放在仓库根 tests/ 以避免被打包进插件缓存');

// 文档应引用当前版本，并包含开箱即用入口
try {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  if (!readme.includes(`v${plugin.version}`) && !readme.includes(plugin.version))
    errors.push(`README.md 未出现当前版本 ${plugin.version}`);
  if (!readme.includes('https://github.com/Beyondstand/zcode-auto-approve'))
    errors.push('README.md 未包含仓库 GitHub 链接（开箱即用提示词需要）');
  if (!readme.includes('scripts/bootstrap.mjs'))
    errors.push('README.md 未提及 scripts/bootstrap.mjs（开箱即用安装入口）');
  if (!/安装提示词/.test(readme)) errors.push('README.md 缺少「安装提示词」区块');
  if (!/版本 A/.test(readme) || !/版本 B/.test(readme)) errors.push('README.md 缺少版本 A / 版本 B 双提示词');
  if (!readme.includes('先看风险')) errors.push('README.md 缺少首屏风险摘要（先看风险）');
} catch {
  /* missing already reported */
}
try {
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  if (!changelog.includes(`## v${plugin.version}`))
    errors.push(`CHANGELOG.md 缺少 ## v${plugin.version} 条目`);
} catch {
  /* missing already reported */
}
try {
  const dev = fs.readFileSync(path.join(root, 'docs', 'DEVELOPMENT.md'), 'utf8');
  if (!dev.includes(`v${plugin.version}`))
    errors.push(`docs/DEVELOPMENT.md 未出现当前版本 v${plugin.version}`);
} catch {
  /* missing already reported */
}

if (errors.length) {
  console.error('发布校验失败:');
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log(`发布校验通过: auto-approve v${plugin.version} (marketplace/package 一致；hooks 契约、必需文件与安装提示词入口齐全)`);
