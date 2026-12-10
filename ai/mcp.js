#!/usr/bin/env node
/* ============================================================================
 * ai/mcp.js — Zero-dependency stdio MCP (Model Context Protocol) Server
 *
 * Exposes the deterministic agentcss CLI contract as standard MCP tools over
 * newline-delimited JSON-RPC 2.0 on stdin/stdout (no external SDK required).
 *
 * Every tool delegates to `ai/cli.js --json` so validation, enum checks,
 * exit codes (0..6), and error kinds stay a single source of truth.
 *
 * Launch:
 *   npx agentcss mcp
 *   node ai/cli.js mcp
 * ============================================================================ */
'use strict';

var fs = require('fs');
var path = require('path');
var readline = require('readline');
var cp = require('child_process');

var CLI_PATH = path.join(__dirname, 'cli.js');
var PKG_PATH = path.join(__dirname, '..', 'package.json');
var PROTOCOL_VERSION = '2024-11-05';

function getVersion() {
  try {
    return JSON.parse(fs.readFileSync(PKG_PATH, 'utf8')).version || '0.0.0';
  } catch (e) {
    return '0.0.0';
  }
}

var TOOLS = [
  {
    name: 'agentcss_components',
    description: 'List agentcss components or query a single component contract card (root class, slots, variants, states, ARIA, printPolicy).',
    inputSchema: {
      type: 'object',
      properties: {
        component: { type: 'string', description: 'Single component id (e.g. button, select, table) for a compact contract card.' },
        maturity: { type: 'string', enum: ['alpha', 'beta', 'stable'], description: 'Filter by maturity level.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'agentcss_pitfalls',
    description: 'Query known failure modes and pitfalls for a component or scope.',
    inputSchema: {
      type: 'object',
      properties: {
        component: { type: 'string', description: 'Component id (e.g. button, select, combobox).' },
        scope: { type: 'string', enum: ['component', 'layout', 'process', 'writing'] },
        tag: { type: 'string', description: 'Filter by pitfall tag.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'agentcss_tokens',
    description: 'Query design tokens (colors, spacing, typography, dark mode).',
    inputSchema: {
      type: 'object',
      properties: {
        set: { type: 'string', enum: ['light', 'dark'], description: 'Token theme set.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'agentcss_icons',
    description: 'Search built-in icons by query or group.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search term.' },
        group: { type: 'string', description: 'Icon group id.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'agentcss_scaffold',
    description: 'Generate a minimal passing HTML page shell for a recipe layout (pass recipe="list" to list recipes).',
    inputSchema: {
      type: 'object',
      required: ['recipe'],
      properties: {
        recipe: { type: 'string', description: 'Recipe name (e.g. report/finance) or "list".' },
        out: { type: 'string', description: 'Output HTML file path (required unless recipe="list").' },
        cssPrefix: { type: 'string', description: 'Optional CSS class prefix.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'agentcss_check',
    description: 'Statically check an HTML page or JSON document against agentcss rules (classes, stylesheets, a11y, recipe obligations, paper printPolicy).',
    inputSchema: {
      type: 'object',
      required: ['target'],
      properties: {
        target: { type: 'string', description: 'Path to .html or .json file.' },
        recipe: { type: 'string', description: 'Optional recipe name for HTML checks.' },
        profile: { type: 'string', enum: ['creative', 'standard', 'strict'] },
        medium: { type: 'string', enum: ['screen', 'paper'] },
        strict: { type: 'boolean' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'agentcss_validate',
    description: 'Validate a JSON file against a built-in agentcss schema.',
    inputSchema: {
      type: 'object',
      required: ['file', 'schema'],
      properties: {
        file: { type: 'string', description: 'Path to JSON file.' },
        schema: {
          type: 'string',
          enum: ['contract', 'components', 'tokens', 'tokensAudience', 'tokensTree', 'deprecations', 'patch', 'behaviors']
        }
      },
      additionalProperties: false
    }
  },
  {
    name: 'agentcss_add',
    description: 'Vendor selected components (CSS + paired JS + dependencies + lockfile) into a target directory.',
    inputSchema: {
      type: 'object',
      required: ['components', 'to'],
      properties: {
        components: { type: 'array', items: { type: 'string' }, description: 'Component ids to copy.' },
        to: { type: 'string', description: 'Destination directory path.' },
        dryRun: { type: 'boolean' },
        force: { type: 'boolean' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'agentcss_upgrade',
    description: 'Check or apply upgrades for a vendored agentcss directory against its agentcss.lock.json.',
    inputSchema: {
      type: 'object',
      required: ['dir'],
      properties: {
        dir: { type: 'string', description: 'Vendored directory containing agentcss.lock.json.' },
        apply: { type: 'boolean', description: 'Write updates to disk (default false: check-only).' },
        force: { type: 'boolean', description: 'Overwrite locally modified files.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'agentcss_shot',
    description: 'Render an HTML page or URL at exact viewport widths to PNG and report horizontal overflow or JS errors.',
    inputSchema: {
      type: 'object',
      required: ['target', 'out'],
      properties: {
        target: { type: 'string', description: 'HTML file path or URL.' },
        out: { type: 'string', description: 'Output PNG path template (e.g. shot-{width}.png).' },
        width: { type: 'string', description: 'Comma-separated viewport widths (e.g. "390,1440").' },
        full: { type: 'boolean' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'agentcss_pdf',
    description: 'Export an HTML page or URL to PDF with paper size, margins, and page budget enforcement.',
    inputSchema: {
      type: 'object',
      required: ['target', 'out'],
      properties: {
        target: { type: 'string', description: 'HTML file path or URL.' },
        out: { type: 'string', description: 'Output PDF file path.' },
        paper: { type: 'string', enum: ['a4', 'letter', 'a5', 'a3', 'legal'] },
        margin: { type: 'string' },
        maxPages: { type: 'integer' }
      },
      additionalProperties: false
    }
  }
];

function buildCliArgs(toolName, args) {
  var a = args || {};
  var argv = [];
  switch (toolName) {
    case 'agentcss_components':
      argv.push('components');
      if (a.component) argv.push('--component=' + a.component);
      if (a.maturity) argv.push('--maturity=' + a.maturity);
      break;
    case 'agentcss_pitfalls':
      argv.push('pitfalls');
      if (a.component) argv.push('--component=' + a.component);
      if (a.scope) argv.push('--scope=' + a.scope);
      if (a.tag) argv.push('--tag=' + a.tag);
      break;
    case 'agentcss_tokens':
      argv.push('tokens');
      if (a.set) argv.push('--set=' + a.set);
      break;
    case 'agentcss_icons':
      argv.push('icons');
      if (a.query) argv.push(String(a.query));
      if (a.group) argv.push('--group=' + a.group);
      break;
    case 'agentcss_scaffold':
      if (!a.recipe) return { error: 'missing required argument: recipe' };
      argv.push('scaffold', String(a.recipe));
      if (a.out) argv.push('--out', String(a.out));
      if (a.cssPrefix) argv.push('--css-prefix=' + a.cssPrefix);
      break;
    case 'agentcss_check':
      if (!a.target) return { error: 'missing required argument: target' };
      argv.push('check', String(a.target));
      if (a.recipe) argv.push('--recipe=' + a.recipe);
      if (a.profile) argv.push('--profile=' + a.profile);
      if (a.medium) argv.push('--medium=' + a.medium);
      if (a.strict) argv.push('--strict');
      break;
    case 'agentcss_validate':
      if (!a.file || !a.schema) return { error: 'missing required arguments: file and schema' };
      argv.push('validate', String(a.file), '--schema=' + a.schema);
      break;
    case 'agentcss_add':
      if (!Array.isArray(a.components) || !a.components.length || !a.to) {
        return { error: 'missing required arguments: components (non-empty array) and to' };
      }
      argv.push('add');
      for (var i = 0; i < a.components.length; i++) argv.push(String(a.components[i]));
      argv.push('--to', String(a.to));
      if (a.dryRun) argv.push('--dry-run');
      if (a.force) argv.push('--force');
      break;
    case 'agentcss_upgrade':
      if (!a.dir) return { error: 'missing required argument: dir' };
      argv.push('upgrade', String(a.dir));
      if (a.apply) argv.push('--apply');
      if (a.force) argv.push('--force');
      break;
    case 'agentcss_shot':
      if (!a.target || !a.out) return { error: 'missing required arguments: target and out' };
      argv.push('shot', String(a.target), '--out', String(a.out));
      if (a.width) argv.push('--width=' + a.width);
      if (a.full) argv.push('--full');
      break;
    case 'agentcss_pdf':
      if (!a.target || !a.out) return { error: 'missing required arguments: target and out' };
      argv.push('pdf', String(a.target), '--out', String(a.out));
      if (a.paper) argv.push('--paper=' + a.paper);
      if (a.margin) argv.push('--margin=' + a.margin);
      if (a.maxPages !== undefined) argv.push('--max-pages=' + a.maxPages);
      break;
    default:
      return { unknown: true, error: 'unknown tool: ' + toolName };
  }
  argv.push('--json');
  return { argv: argv };
}

function invokeTool(toolName, args) {
  var built = buildCliArgs(toolName, args);
  if (built.error) {
    return {
      isError: true,
      content: [{ type: 'text', text: JSON.stringify({ ok: false, error: { kind: 'usage', message: built.error } }) }]
    };
  }
  var res = cp.spawnSync(process.execPath, [CLI_PATH].concat(built.argv), {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024
  });
  var text = (res.stdout || '').trim() || (res.stderr || '').trim();
  if (!text) {
    text = JSON.stringify({ ok: false, error: { kind: 'internal', message: 'empty output from CLI (exit ' + res.status + ')' } });
  }
  return {
    isError: res.status !== 0,
    content: [{ type: 'text', text: text }]
  };
}

function handleMessage(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
    return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } };
  }
  var id = msg.id;
  var method = msg.method;
  var params = msg.params || {};

  // Notifications have no id and expect no response
  if (id === undefined) {
    return null;
  }

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id: id,
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: 'agentcss', version: getVersion() }
      }
    };
  }
  if (method === 'ping') {
    return { jsonrpc: '2.0', id: id, result: {} };
  }
  if (method === 'tools/list') {
    return { jsonrpc: '2.0', id: id, result: { tools: TOOLS } };
  }
  if (method === 'tools/call') {
    if (!params || typeof params.name !== 'string') {
      return { jsonrpc: '2.0', id: id, error: { code: -32602, message: 'Missing tool name' } };
    }
    var found = false;
    for (var i = 0; i < TOOLS.length; i++) {
      if (TOOLS[i].name === params.name) { found = true; break; }
    }
    if (!found) {
      return { jsonrpc: '2.0', id: id, error: { code: -32602, message: 'Unknown tool: ' + params.name } };
    }
    return { jsonrpc: '2.0', id: id, result: invokeTool(params.name, params.arguments || {}) };
  }
  return { jsonrpc: '2.0', id: id, error: { code: -32601, message: 'Method not found: ' + method } };
}

function start() {
  var rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', function (line) {
    var trimmed = line.trim();
    if (!trimmed) return;
    var parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (e) {
      process.stdout.write(JSON.stringify({
        jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: ' + e.message }
      }) + '\n');
      return;
    }
    var resp = handleMessage(parsed);
    if (resp !== null) {
      process.stdout.write(JSON.stringify(resp) + '\n');
    }
  });
}

if (require.main === module) start();
module.exports = { start: start, handleMessage: handleMessage, TOOLS: TOOLS, buildCliArgs: buildCliArgs };
