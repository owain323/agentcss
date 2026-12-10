#!/usr/bin/env node
/* LAYER: static */
/* ============================================================================
 * mcp-gate.js — 校验 zero-dep MCP Server (`node ai/cli.js mcp`) 的协议与错误契约
 *
 * 判据：
 *   1. `initialize` 返回 protocolVersion、serverInfo.name === 'agentcss'、capabilities.tools；
 *   2. `tools/list` 返回全部工具，且每个工具带 description 与合法 inputSchema；
 *   3. `tools/call` 调 `agentcss_components` / `agentcss_pitfalls` 返回合法 JSON 且 isError=false；
 *   4. 非法工具名返回 JSON-RPC -32602；非法参数返回 isError=true + kind=usage；
 *   5. 反向控制（--selftest）：注入非法方法名与非法 JSON，必须分别返回 -32601 与 -32700。
 * ============================================================================ */
'use strict';

const assert = require('assert');
const path = require('path');
const cp = require('child_process');

const ROOT = path.dirname(__dirname);
const CLI = path.join(ROOT, 'ai', 'cli.js');
const mcp = require(path.join(ROOT, 'ai', 'mcp.js'));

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

function selftest() {
  const r1 = mcp.handleMessage({ jsonrpc: '2.0', id: 1, method: 'no/such/method' });
  assert.equal(r1.error.code, -32601, 'unknown method must return -32601');

  const r2 = mcp.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'ghost_tool' } });
  assert.equal(r2.error.code, -32602, 'unknown tool must return -32602');

  const r3 = mcp.handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(r3, null, 'notification without id must return null');

  const badJsonRes = sendBatch(['{not valid json']);
  assert.equal(badJsonRes[0].error.code, -32700, 'invalid JSON must return -32700');

  console.log('  [OK]   mcp-gate selftest passed (-32601 / -32602 / -32700 & notification verified)');
}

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
  ]);

  assert.equal(responses.length, 8, 'expected 8 responses (notification produces none)');

  // 1. initialize
  assert.equal(responses[0].id, 1);
  assert.equal(responses[0].result.serverInfo.name, 'agentcss');
  assert.ok(responses[0].result.capabilities.tools);

  // 2. tools/list
  const tools = responses[1].result.tools;
  assert.ok(tools.length >= 11, 'expected at least 11 MCP tools');
  for (const t of tools) {
    assert.ok(t.name && t.description && t.inputSchema, 'malformed tool descriptor: ' + t.name);
  }

  // 3. agentcss_components
  assert.equal(responses[2].result.isError, false);
  const compPayload = JSON.parse(responses[2].result.content[0].text);
  assert.ok(Array.isArray(compPayload) && compPayload.length >= 40);

  // 4. agentcss_pitfalls
  assert.equal(responses[3].result.isError, false);
  const pitPayload = JSON.parse(responses[3].result.content[0].text);
  assert.ok(pitPayload);

  // 5. missing required arg -> isError=true, kind=usage
  assert.equal(responses[4].result.isError, true);
  const errPayload = JSON.parse(responses[4].result.content[0].text);
  assert.equal(errPayload.error.kind, 'usage');

  // 6. unknown tool -> JSON-RPC -32602
  assert.equal(responses[5].error.code, -32602);

  // 7. agentcss_check on real HTML file returns structured JSON verdict
  const checkPayload = JSON.parse(responses[6].result.content[0].text);
  assert.ok(typeof checkPayload === 'object' && checkPayload !== null, 'agentcss_check must return JSON object');

  // 8. agentcss_components with component='button' returns compact single-component card
  assert.equal(responses[7].result.isError, false);
  const btnCard = JSON.parse(responses[7].result.content[0].text);
  assert.ok(Array.isArray(btnCard) && btnCard.length === 1 && btnCard[0].id === 'button');

  console.log(`  [OK]   mcp-gate passed (${tools.length} tools, stdio JSON-RPC initialize/list/call/single-card/check/error verified)`);
}

main();
