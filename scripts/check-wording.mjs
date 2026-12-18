#!/usr/bin/env node
// 用户可见文档的措辞检查：禁用营销词、英文 AI 常用词与正文 emoji。
// 用法: node scripts/check-wording.mjs  （退出码 0=通过，1=发现命中）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  'README.md',
  'README.en.md',
  'SECURITY.md',
  'docs/PROMPTS.md',
  'docs/DEVELOPMENT.md',
];
const bannedZh = [
  '开箱即用',
  '一键',
  '一句话',
  '端到端',
  '极致',
  '完美',
  '无缝',
  '赋能',
  '闭环',
  '显著',
  '大幅',
  '轻松搞定',
];
const bannedEn = [
  'simply',
  'seamless',
  'seamlessly',
  'robust',
  'leverage',
  'comprehensive',
  'effortless',
  'empower',
  'streamline',
  'cutting-edge',
  'best-in-class',
  'unlock',
  'supercharge',
  'zero-friction',
  'delight',
];
const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

const problems = [];
for (const rel of files) {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) {
    problems.push(`${rel}: 文件缺失`);
    continue;
  }
  const lines = fs.readFileSync(abs, 'utf8').split('\n');
  let inFence = false;
  lines.forEach((line, idx) => {
    const n = idx + 1;
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return;
    }
    for (const w of bannedZh) {
      if (line.includes(w)) problems.push(`${rel}:${n} 禁用词「${w}」`);
    }
    for (const w of bannedEn) {
      const re = new RegExp(`(?<![A-Za-z])${w.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}(?![A-Za-z])`, 'i');
      if (re.test(line)) problems.push(`${rel}:${n} 禁用词「${w}」`);
    }
    if (!inFence && emojiRe.test(line)) problems.push(`${rel}:${n} 正文 emoji`);
  });
}

if (problems.length) {
  console.error('措辞检查未通过:');
  for (const p of problems) console.error(' - ' + p);
  process.exit(1);
}
console.log(`措辞检查通过: ${files.length} 个用户可见文档，未发现禁用词或正文 emoji`);
