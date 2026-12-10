#!/usr/bin/env node
/**
 * openai-driver.mjs — 通用 OpenAI 兼容 API → benchmark P 组页面生成驱动（跨平台）
 * ============================================================================
 * 密钥纪律：本文件不含任何密钥，只从环境变量（默认 OPENAI_API_KEY，可通过 --api-key-env 指定）读取。
 *
 * 用法：
 *   OPENAI_API_KEY=sk-… node benchmark/openai-driver.mjs \
 *     --model=gpt-4o-mini \
 *     --base-url=https://api.openai.com/v1/chat/completions \
 *     --attempts=5 [--tasks=P01,P02]
 *
 * 无密钥干跑校验（不发网络请求）：
 *   node benchmark/openai-driver.mjs --model=test-model --dry-run
 * ============================================================================
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { assertSafeBaseUrl, shortErr } from './_guard.mjs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function getFlag(name, fallback) {
  const prefix = `--${name}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const DRY_RUN = process.argv.includes('--dry-run');
const MODEL = getFlag('model', 'gpt-4o-mini');
const BASE_URL = getFlag('base-url', 'https://api.openai.com/v1/chat/completions');
const KEY_ENV = getFlag('api-key-env', 'OPENAI_API_KEY');
const ATTEMPTS = Math.max(1, parseInt(getFlag('attempts', '5'), 10) || 5);
const TASK_FILTER = getFlag('tasks', '') ? getFlag('tasks', '').split(',').filter(Boolean) : null;

const TASKS = [
  { id: 'P01', prompt: '用给定数据做一页财务研究报告，含 KPI、趋势、明细表', libs: 'metric delta table analysis-report' },
  { id: 'P02', prompt: '把这份数据做成学术风格的表格页，含误差列与脚注', libs: 'table longform' },
  { id: 'P03', prompt: '做一页科学绘图，含误差带与坐标轴标注', libs: '09-assets/scientific-plot' },
  { id: 'P04', prompt: '长文排版，含引用、脚注、目录', libs: 'longform typography.css' },
  { id: 'P05', prompt: '两栏：正文 + 侧边说明，窄屏要能折叠', libs: '.cmp' },
  { id: 'P06', prompt: '做一个含 tabs 切换、内嵌 sparkline 的仪表板页', libs: 'tabs sparkline' },
  { id: 'P07', prompt: '做一个含 toast 通知和 dialog 确认框的交互页', libs: 'overlay' },
  { id: 'P08', prompt: '做一个含手风琴 FAQ 和分页的页面', libs: 'accordion pagination' },
  { id: 'P09', prompt: '做一个含表单校验和下拉选择的注册页', libs: 'form-validation select' },
  { id: 'P10', prompt: '做一个含 tooltip 提示和 badge 标签的数据展示页', libs: 'tooltip badge' },
];

const tasks = TASK_FILTER ? TASKS.filter((t) => TASK_FILTER.includes(t.id)) : TASKS;
const llmsTxt = readFileSync(join(ROOT, 'llms.txt'), 'utf8');
const SYSTEM_PROMPT = [
  '你是一个前端开发者，使用 agentcss 库生成移动端 HTML 页面。',
  '以下是 agentcss 的机器可读契约（llms.txt）。严格按照里面的类名、令牌和规则生成 HTML。',
  '不许内联任何 <style> 里的裸色值或裸字号——全部走 CSS 变量。',
  '只输出完整的 HTML 文件（<!doctype html> 到 </html>），不加解释。',
  '',
  llmsTxt,
].join('\n');

if (DRY_RUN) {
  console.log(JSON.stringify({
    ok: true,
    mode: 'dry-run',
    model: MODEL,
    baseUrl: BASE_URL,
    apiKeyEnv: KEY_ENV,
    attempts: ATTEMPTS,
    taskCount: tasks.length,
    systemPromptBytes: Buffer.byteLength(SYSTEM_PROMPT, 'utf8'),
    outDir: join(tmpdir(), 'agentcss-benchmark', MODEL.replace(/[^\w.-]+/g, '_')),
  }, null, 2));
  process.exit(0);
}

const apiKey = process.env[KEY_ENV];
if (!apiKey) {
  console.error(`❌ 请设置环境变量 ${KEY_ENV}（或使用 --dry-run 做无网络自检）。`);
  process.exit(2);
}

/* 🔴 出网必须加密（判据在 benchmark/_guard.mjs，别在这里手抄一份）：
   https 全放；http 只在 localhost / 127.x / [::1] 上放；其余直接退出 2。 */
assertSafeBaseUrl(BASE_URL);


function extractHtml(text) {
  const m = String(text || '').match(/```(?:html)?\s*\n([\s\S]*?)\n```/);
  return m ? m[1] : String(text || '');
}

async function callModel(prompt) {
  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      max_tokens: 4096,
      temperature: 0.7,
    }),
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${shortErr(await res.text())}`);
  const d = await res.json();
  return d.choices?.[0]?.message?.content || '';
}

const safeName = MODEL.replace(/[^\w.-]+/g, '_');
const outDir = join(tmpdir(), 'agentcss-benchmark', safeName);
mkdirSync(outDir, { recursive: true });
mkdirSync(join(ROOT, 'benchmark', 'results'), { recursive: true });

console.log(`=== OpenAI-compatible benchmark: ${MODEL} (${tasks.length} tasks × ${ATTEMPTS} attempts) ===\n`);
const summary = [];
for (const task of tasks) {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const tag = `${task.id}-a${attempt}`;
    process.stdout.write(`  ${tag} … `);
    try {
      const raw = await callModel(`${task.prompt}\n建议使用的组件/资源：${task.libs}`);
      const html = extractHtml(raw);
      const outFile = join(outDir, `${tag}.html`);
      writeFileSync(outFile, html, 'utf8');
      summary.push({ task: task.id, attempt, ok: true, file: outFile, bytes: Buffer.byteLength(html, 'utf8') });
      console.log(`OK (${html.length} chars)`);
    } catch (e) {
      summary.push({ task: task.id, attempt, ok: false, error: e.message });
      console.log(`ERR (${e.message})`);
    }
  }
}

const reportPath = join(ROOT, 'benchmark', 'results', `${safeName}-pages.json`);
writeFileSync(reportPath, JSON.stringify({
  schemaVersion: '2.0.0',
  model: MODEL,
  baseUrl: BASE_URL,
  recordedAt: new Date().toISOString().slice(0, 10),
  attemptsPerTask: ATTEMPTS,
  runs: summary,
}, null, 2) + '\n', 'utf8');
console.log(`\n已写入 ${reportPath}`);
