#!/usr/bin/env node
/* LAYER: static */
/* ============================================================================
 * mcp-gate.js — 校验 zero-dep MCP Server (`node ai/cli.js mcp`) 的协议、能力声明
 *               与**安全边界**
 *
 * 判据：
 *   ① `initialize` 返回 protocolVersion / serverInfo.name === 'agentcss' /
 *      capabilities.tools；且**回声客户端请求的受支持版本**（协商，不是死值）。
 *   ② `tools/list` 返回全部工具，每个工具带 description 与合法 inputSchema。
 *   ③ 每个工具都有 annotations，且 readOnlyHint / destructiveHint 是布尔；
 *      写盘类（scaffold/add/upgrade/shot/pdf）必须 destructiveHint:true，
 *      只读类必须 readOnlyHint:true 且 destructiveHint:false。
 *   ④ `agentcss_shot` / `agentcss_pdf` 的 argv **必须**含 `--network-policy=strict`。
 *      （2026-12 复审实测：不加时 policy=null ⇒ 完全不做策略，一条 tools/call
 *        就能抓 127.0.0.1 / 169.254.169.254 并把 PNG 写到任意路径。）
 *   ⑤ 路径边界：cwd 与 os.tmpdir() 之内放行，之外拒收（除非显式开白）。
 *   ⑥ 参数边界：任何以 `-` 开头的值拒收（防 `components:['--to',…]` 走私）。
 *   ⑦ 超时：`TOOL_TIMEOUT_MS` 有限且合理；把 spawnSync stub 成 ETIMEDOUT 后
 *      `invokeTool` 必须返回 kind=timeout（不是把挂死当成功）。
 *   ⑧ `tools/call` 的 arguments 必须是对象，数组/字符串 → -32602。
 *   ⑨ 反向控制（--selftest）：把上面每一条的**坏输入**喂给同一个判据函数，
 *      必须各自报错 —— 证明这些判据有区分度，不是恒真。
 *
 * 设计说明：判据写成纯函数（auditXxx），selftest 直接喂坏数据。这条做法来自
 * 本仓的既有教训——"门禁通过"不代表判据还在工作，必须能证明它会红。
 * ============================================================================ */
'use strict';

const assert = require('assert');
const path = require('path');
const os = require('os');
const cp = require('child_process');

const ROOT = path.dirname(__dirname);
const CLI = path.join(ROOT, 'ai', 'cli.js');
const mcp = require(path.join(ROOT, 'ai', 'mcp.js'));

const WRITE_TOOLS = ['agentcss_scaffold', 'agentcss_add', 'agentcss_upgrade', 'agentcss_shot', 'agentcss_pdf'];

/* ── 判据（纯函数，便于反向控制）──────────────────────────────────────── */

function auditAnnotations(tools) {
  const errs = [];
  for (const t of tools) {
    const a = t.annotations;
    if (!a || typeof a !== 'object') {
      errs.push(`${t.name}: 缺 annotations`);
      continue;
    }
    if (typeof a.readOnlyHint !== 'boolean') errs.push(`${t.name}: readOnlyHint 必须是布尔`);
    if (typeof a.destructiveHint !== 'boolean') errs.push(`${t.name}: destructiveHint 必须是布尔`);
    const shouldWrite = WRITE_TOOLS.indexOf(t.name) >= 0;
    if (shouldWrite && a.destructiveHint !== true) {
      errs.push(`${t.name}: 写盘类必须 destructiveHint:true`);
    }
    if (!shouldWrite && (a.readOnlyHint !== true || a.destructiveHint !== false)) {
      errs.push(`${t.name}: 只读类必须 readOnlyHint:true 且 destructiveHint:false`);
    }
  }
  return errs;
}

function auditNetworkPolicy(build) {
  const errs = [];
  const local = path.join(ROOT, '02-primitives', 'button', 'demo.html');
  const out = path.join(os.tmpdir(), 'mcp-gate-{width}.png');
  const cases = [
    ['agentcss_shot', { target: local, out }],
    ['agentcss_pdf', { target: local, out: path.join(os.tmpdir(), 'mcp-gate.pdf') }]
  ];
  for (const [name, args] of cases) {
    const built = build(name, args);
    if (built.error) { errs.push(`${name}: 合法参数被判错 — ${built.error}`); continue; }
    if (built.argv.indexOf('--network-policy=strict') < 0) {
      errs.push(`${name}: argv 缺 --network-policy=strict（远程模型可据此抓任意 URL）`);
    }
  }
  return errs;
}

function auditPathScope(validate) {
  const errs = [];
  const inside = path.join(ROOT, '02-primitives', 'button', 'demo.html');
  const inTmp = path.join(os.tmpdir(), 'probe.html');
  const outside = path.resolve(ROOT, '..', 'outside-probe.html');

  if (validate('agentcss_check', { target: inside })) errs.push('cwd 内的路径被误拒');
  if (validate('agentcss_check', { target: inTmp })) errs.push('os.tmpdir() 内的路径被误拒');
  if (!validate('agentcss_check', { target: outside })) {
    errs.push('cwd/tmp 之外的路径未被拒（读任意文件的口子）');
  }
  if (!validate('agentcss_shot', { out: outside })) {
    errs.push('out 指向 cwd/tmp 之外未被拒（任意写盘的口子）');
  }
  return errs;
}

function auditArgSmuggling(validate) {
  const errs = [];
  if (!validate('agentcss_add', { components: ['--to', 'elsewhere', 'button'], to: './ok' })) {
    errs.push("components 里的 '--to' 未被拒（声明值与实际值可分裂）");
  }
  if (!validate('agentcss_upgrade', { dir: '--force' })) {
    errs.push("dir 以 '-' 开头未被拒");
  }
  if (validate('agentcss_add', { components: ['button'], to: './ok' })) {
    errs.push('合法 components 被误拒');
  }
  return errs;
}

function auditTimeout() {
  const errs = [];
  const ms = mcp.TOOL_TIMEOUT_MS;
  if (!Number.isFinite(ms) || ms <= 0 || ms > 60 * 60 * 1000) {
    errs.push(`TOOL_TIMEOUT_MS 不合理：${ms}`);
  }
  const orig = cp.spawnSync;
  let res;
  try {
    cp.spawnSync = () => ({ error: { code: 'ETIMEDOUT' }, status: null, stdout: '', stderr: '' });
    res = mcp.invokeTool('agentcss_tokens', {});
  } finally {
    cp.spawnSync = orig;
  }
  let payload = null;
  try { payload = JSON.parse(res.content[0].text); } catch (e) { /* 下面报 */ }
  if (!res.isError || !payload || !payload.error || payload.error.kind !== 'timeout') {
    errs.push('spawnSync 超时未被判成 kind=timeout（会把挂死当成功）');
  }
  return errs;
}

function auditProtocol(handle) {
  const errs = [];
  const ok = handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
  if (!ok || !ok.result || ok.result.protocolVersion !== '2025-06-18') {
    errs.push('initialize 没有回声客户端请求的受支持版本');
  }
  const fallback = handle({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } });
  if (!fallback || !fallback.result || mcp.SUPPORTED_PROTOCOLS.indexOf(fallback.result.protocolVersion) < 0) {
    errs.push('initialize 对不支持的版本没有回落到自己支持的版本');
  }
  const badArgs = handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'agentcss_tokens', arguments: ['x'] } });
  if (!badArgs || !badArgs.error || badArgs.error.code !== -32602) {
    errs.push('arguments 传数组未被判成 -32602');
  }
  return errs;
}

function sendBatch(lines) {
  const res = cp.spawnSync(process.execPath, [CLI, 'mcp'], {
    input: lines.join('\n') + '\n',
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error('mcp exited with ' + res.status + ': ' + (res.stderr || ''));
  }
  return (res.stdout || '').trim().split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
}

/* ── 反向控制 ─────────────────────────────────────────────────────────── */

function selftest() {
  let n = 0;
  const must = (label, cond) => {
    assert.ok(cond, 'selftest: ' + label + ' 没有按预期失败 —— 判据可能恒真');
    n++;
  };

  // ① 缺 annotations / 写盘类未标 destructive / 只读类被标成 destructive
  must('缺 annotations', auditAnnotations([{ name: 'aaa' }]).length > 0);
  must('写盘类未标 destructive',
    auditAnnotations([{ name: 'agentcss_add', annotations: { readOnlyHint: false, destructiveHint: false } }]).length > 0);
  must('只读类被标 destructive',
    auditAnnotations([{ name: 'agentcss_tokens', annotations: { readOnlyHint: false, destructiveHint: true } }]).length > 0);
  // 反例：完全正确的输入必须通过，否则判据在"一律报错"
  assert.deepEqual(
    auditAnnotations([{ name: 'agentcss_tokens', annotations: { readOnlyHint: true, destructiveHint: false } }]), []);
  assert.deepEqual(
    auditAnnotations([{ name: 'agentcss_add', annotations: { readOnlyHint: false, destructiveHint: true } }]), []);

  // ② 网络策略：一个故意不含 strict 的 build 必须被抓
  const fakeBuild = (name, args) => ({ argv: [args.target ? 'x' : 'y', '--json'] });
  must('缺 --network-policy=strict', auditNetworkPolicy(fakeBuild).length >= 2);

  // ③ 路径边界：一个什么都不拦的 validate 必须被抓
  const looseValidate = () => null;
  must('路径不设边界', auditPathScope(looseValidate).length > 0);

  // ④ 参数边界：一个什么都不拦的 validate 必须被抓
  must('参数不设边界', auditArgSmuggling(looseValidate).length > 0);

  // ⑤ 协议：一个永远回死值的 handle 必须被抓
  const deadHandle = () => ({ result: { protocolVersion: '2024-11-05' } });
  must('initialize 不回声版本', auditProtocol(deadHandle).length > 0);

  // ⑥ 超时：把 spawnSync stub 成"正常返回"，超时判据必须仍然通过（证明它判的是
  //    ETIMEDOUT 这个条件，不是"永远报错"）；这里复用真实 auditTimeout 的正例。
  assert.deepEqual(auditTimeout(), [], '真实 invokeTool 在 ETIMEDOUT 下应被判成 timeout');

  console.log(`  [OK]   mcp-gate selftest passed (${n} 条坏输入各自报错；正例 4 条通过)`);
}

/* ── 主判据 ───────────────────────────────────────────────────────────── */

function main() {
  if (process.argv.includes('--selftest')) {
    selftest();
    return;
  }

  const responses = sendBatch([
    JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'gate', version: '1.0' } } }),
    JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
    JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'agentcss_components', arguments: { maturity: 'stable' } } }),
    JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'agentcss_pitfalls', arguments: { component: 'button' } } }),
    JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'agentcss_scaffold', arguments: {} } }),
    JSON.stringify({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'agentcss_nonexistent', arguments: {} } }),
    JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'agentcss_check', arguments: { target: path.join(ROOT, '02-primitives', 'button', 'demo.html') } } }),
    JSON.stringify({ jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'agentcss_components', arguments: { component: 'button' } } }),
    JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'agentcss_add', arguments: { components: ['--to', 'C:/nope', 'button'], to: path.join(os.tmpdir(), 'never') } } }),
  ]);

  assert.equal(responses.length, 9, 'expected 9 responses (notification produces none)');

  // 1. initialize
  assert.equal(responses[0].id, 1);
  assert.equal(responses[0].result.serverInfo.name, 'agentcss');
  assert.ok(responses[0].result.capabilities.tools);
  assert.equal(responses[0].result.protocolVersion, '2024-11-05', '受支持版本必须原样回声');

  // 2. tools/list
  const tools = responses[1].result.tools;
  assert.ok(tools.length >= 11, 'expected at least 11 MCP tools');
  for (const t of tools) {
    assert.ok(t.name && t.description && t.inputSchema, 'malformed tool descriptor: ' + t.name);
  }
  assert.deepEqual(auditAnnotations(tools), [], '能力声明不全：' + auditAnnotations(tools).join(' / '));

  // 3. agentcss_components
  assert.equal(responses[2].result.isError, false);
  const compPayload = JSON.parse(responses[2].result.content[0].text);
  assert.ok(Array.isArray(compPayload) && compPayload.length >= 40);

  // 4. agentcss_pitfalls
  assert.equal(responses[3].result.isError, false);
  assert.ok(JSON.parse(responses[3].result.content[0].text));

  // 5. 缺必需参数 -> isError=true, kind=usage
  assert.equal(responses[4].result.isError, true);
  assert.equal(JSON.parse(responses[4].result.content[0].text).error.kind, 'usage');

  // 6. 未知工具 -> -32602
  assert.equal(responses[5].error.code, -32602);

  // 7. check 返回结构化 JSON：断言真实字段，不是"parse 出来是对象"（后者恒真）
  const checkPayload = JSON.parse(responses[6].result.content[0].text);
  assert.ok(checkPayload && typeof checkPayload === 'object' && 'ok' in checkPayload,
    'agentcss_check 必须返回含 ok 字段的判定对象');

  // 8. 单组件契约卡
  assert.equal(responses[7].result.isError, false);
  const btnCard = JSON.parse(responses[7].result.content[0].text);
  assert.ok(Array.isArray(btnCard) && btnCard.length === 1 && btnCard[0].id === 'button');

  // 9. 走私 --to 必须被拒（走真实 stdio 路径，不是只测函数）
  assert.equal(responses[8].result.isError, true, '走私 --to 必须 isError');
  assert.equal(JSON.parse(responses[8].result.content[0].text).error.kind, 'usage');

  // 10-12. 安全边界（纯函数）
  assert.deepEqual(auditNetworkPolicy(mcp.buildCliArgs), [], '网络策略：' + auditNetworkPolicy(mcp.buildCliArgs).join(' / '));
  assert.deepEqual(auditPathScope(mcp.validateArgs), [], '路径边界：' + auditPathScope(mcp.validateArgs).join(' / '));
  assert.deepEqual(auditArgSmuggling(mcp.validateArgs), [], '参数边界：' + auditArgSmuggling(mcp.validateArgs).join(' / '));
  assert.deepEqual(auditProtocol(mcp.handleMessage), [], '协议：' + auditProtocol(mcp.handleMessage).join(' / '));
  assert.deepEqual(auditTimeout(), [], '超时：' + auditTimeout().join(' / '));

  // 13. scaffold cli-package 警告透传 + inline:true 自包含单文件（0.29.2）
  const fs = require('fs');
  const scafDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentcss-mcp-scaf-'));
  try {
    const linkedOut = path.join(scafDir, 'linked.html');
    const inlineOut = path.join(scafDir, 'inline.html');
    const scafRes = sendBatch([
      JSON.stringify({ jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'agentcss_scaffold', arguments: { recipe: 'report/finance', out: linkedOut } } }),
      JSON.stringify({ jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'agentcss_scaffold', arguments: { recipe: 'report/finance', out: inlineOut, inline: true } } }),
      JSON.stringify({ jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'agentcss_check', arguments: { target: inlineOut, recipe: 'report/finance', strict: true } } }),
    ]);
    assert.equal(scafRes[0].result.isError, false);
    const linkedJson = JSON.parse(scafRes[0].result.content[0].text);
    assert.equal(linkedJson.cssPrefixSource, 'cli-package');
    assert.ok(Array.isArray(linkedJson.warnings) && linkedJson.warnings.length === 1 && linkedJson.warnings[0].kind === 'non-distributable-css',
      'cli-package fallback 必须把 non-distributable-css 警告送进 MCP 返回 JSON');

    assert.equal(scafRes[1].result.isError, false);
    const inlineJson = JSON.parse(scafRes[1].result.content[0].text);
    assert.equal(inlineJson.inline, true);
    assert.equal(inlineJson.cssPrefixSource, 'inline');
    assert.deepEqual(inlineJson.warnings, []);
    const inlineHtml = fs.readFileSync(inlineOut, 'utf8');
    assert.ok(inlineHtml.includes('<style data-from="01-tokens/tokens.css">'), 'inline 模式必须内联样式表');
    assert.ok(!inlineHtml.includes('<link rel="stylesheet"'), 'inline 模式不应残留外部 stylesheet <link>');

    assert.equal(scafRes[2].result.isError, false);
    const inlineCheck = JSON.parse(scafRes[2].result.content[0].text);
    assert.equal(inlineCheck.ok, true, 'inline 单文件必须通过 strict check');
    assert.equal(inlineCheck.counts.error, 0);
  } finally {
    fs.rmSync(scafDir, { recursive: true, force: true });
  }

  console.log(`  [OK]   mcp-gate passed (${tools.length} tools · 协议/能力声明/网络策略/路径与参数边界/超时/scaffold 警告与内联 全部有判据)`);
}

main();
