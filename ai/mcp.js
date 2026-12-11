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
 *
 * ── 安全姿态（2026-12 复审后固定，改之前先读这段）─────────────────────────
 * 这个进程跑在**别人的**客户端里，它的调用者是远程模型，不是本机用户。
 * 所以每一条能力边界都必须在**这里**收紧，不能指望客户端自觉：
 *
 *   ① 网络：shot / pdf 一律追加 `--network-policy=strict`。
 *      实测过的事故：不加时 policy=null ⇒ 完全不做策略，`agentcss_shot`
 *      可以抓任意 URL（含 127.0.0.1 / 169.254.169.254 / 内网）并把 PNG
 *      写到任意绝对路径 —— 一条 tools/call 就能做到。
 *      本地 file:// 渲染不受影响（strict 对本地目标只挂 blockedPatterns）。
 *   ② 路径：target / file / out / to / dir 默认限定在 **cwd 或 os.tmpdir()**
 *      之内。跨出去需要显式设 `AGENTCSS_MCP_ALLOW_ANY_PATH=1` —— 这是给
 *      "客户端自己知道在干什么"的场景留的出口，默认关闭。
 *   ③ 参数：任何以 `-` 开头的值一律拒收。原因：buildCliArgs 把数组元素
 *      原样推进 argv，`components: ['--to', <别的目录>, 'button']` 会让
 *      CLI 取到**后出现的** --to，声明值与实际值分裂（实测可复现）。
 *   ④ 时间：spawnSync 必带 timeout。本进程是单线程同步派发，一次挂住的
 *      浏览器任务会让 initialize / ping 全部失联，客户端表现为 server 死亡。
 *   ⑤ 能力声明：11 个工具全部带 annotations（readOnlyHint / destructiveHint），
 *      写盘类必须 destructiveHint:true，否则客户端没有结构依据做确认门。
 *   ⑥ 错误文本：上游 JSON.parse 的原文**不回显**（它会带出文件头 ~10 字节）。
 * ============================================================================ */
'use strict';

var fs = require('fs');
var os = require('os');
var path = require('path');
var readline = require('readline');
var cp = require('child_process');

var CLI_PATH = path.join(__dirname, 'cli.js');
var PKG_PATH = path.join(__dirname, '..', 'package.json');

/* 声明支持的协议版本。客户端请求其中之一就回声，否则回我们自己的默认值
   （MCP 规范允许这种降级，客户端据此决定是否继续）。 */
var PROTOCOL_VERSION = '2024-11-05';
var SUPPORTED_PROTOCOLS = ['2024-11-05', '2025-03-26', '2025-06-18'];

/* 单次 CLI 调用的硬上界。取 15 分钟：比 shot(90s)/pdf(60+10s) 的自身超时
   留了足够余量，同时保证一个挂死的调用不会永久占住整个 server。 */
var TOOL_TIMEOUT_MS = 15 * 60 * 1000;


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
        cssPrefix: { type: 'string', description: 'Optional CSS stylesheet prefix (cannot be combined with inline).' },
        inline: { type: 'boolean', description: 'Inline minified agentcss CSS into <style> so the HTML works under any static HTTP server without node_modules.' }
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

/* ── 能力声明（annotations）─────────────────────────────────────────────────
 * 为什么放在这里而不是逐个写进上面的对象里：11 个工具散落在 150 行里，
 * 逐个加等于给"下次新增工具时漏一个"留门。这里用一张表统一摊开 ——
 * 新增工具却忘了登记，`05-audit/mcp-gate.js` 会直接判红（见 ③）。
 *
 * 语义（按 MCP 规范）：
 *   readOnlyHint     true = 不改磁盘
 *   destructiveHint  true = 会写/覆盖磁盘
 *   openWorldHint    true = 可能访问外部网络（shot/pdf 可吃远程 URL）
 */
var ANNOTATIONS = {
  agentcss_components: { title: '列出组件 / 取单个组件契约卡', readOnlyHint: true },
  agentcss_pitfalls:   { title: '查组件的已知失败模式', readOnlyHint: true },
  agentcss_tokens:     { title: '查设计令牌', readOnlyHint: true },
  agentcss_icons:      { title: '搜内置图标', readOnlyHint: true },
  agentcss_check:      { title: '按 agentcss 规则静态检查页面/JSON', readOnlyHint: true },
  agentcss_validate:   { title: '按内置 schema 校验 JSON', readOnlyHint: true },
  agentcss_scaffold:   { title: '生成最小可用的页面骨架', destructiveHint: true },
  agentcss_add:        { title: '把组件 vendor 到目标目录', destructiveHint: true },
  agentcss_upgrade:    { title: '按锁文件检查/应用升级', destructiveHint: true },
  agentcss_shot:       { title: '渲染页面为 PNG 并报溢出/JS 错误', destructiveHint: true, openWorldHint: true },
  agentcss_pdf:        { title: '导出 PDF 并按页数预算校验', destructiveHint: true, openWorldHint: true }
};

TOOLS.forEach(function (t) {
  var a = ANNOTATIONS[t.name] || {};
  t.annotations = {
    title: a.title || t.name,
    readOnlyHint: a.readOnlyHint === true,
    destructiveHint: a.destructiveHint === true,
    openWorldHint: a.openWorldHint === true
  };
  /* 只读工具重复调用结果不变，可以安全重试；写盘工具不声明，避免客户端
     误判"重试无害"。 */
  if (a.readOnlyHint === true) t.annotations.idempotentHint = true;
});

/* ── 参数与路径的硬边界 ─────────────────────────────────────────────────────
 * 见文件头 ②③。这两个函数是**统一入口**：所有路径与所有透传值都过它们，
 * 这样新增工具时只要用同一个 helper 就不会漏。
 */
function envAllowsAnyPath() {
  var v = process.env.AGENTCSS_MCP_ALLOW_ANY_PATH;
  return typeof v === 'string' && v !== '' && v !== '0' && v.toLowerCase() !== 'false';
}

function within(p, root) {
  var rel = path.relative(root, p);
  return rel === '' || (rel.slice(0, 2) !== '..' && !path.isAbsolute(rel));
}

/** 路径边界：默认只允许 cwd 与 os.tmpdir() 之内。返回 null 表示通过。 */
function checkPathScope(label, value) {
  if (envAllowsAnyPath()) return null;
  var p = path.resolve(String(value));
  if (within(p, process.cwd()) || within(p, os.tmpdir())) return null;
  return label + ' 指向工作目录与系统临时目录之外：' + p
    + '（确需跨目录请设 AGENTCSS_MCP_ALLOW_ANY_PATH=1）';
}

/** 值边界：拒收以 `-` 开头的值，杜绝"值被当成下一个 flag"。 */
function checkNoFlagLike(label, value) {
  if (typeof value === 'string' && /^-/.test(value)) {
    return label + ' 不许以 - 开头（会被 CLI 当成参数）：' + JSON.stringify(value);
  }
  return null;
}

function checkValues(label, values) {
  for (var i = 0; i < values.length; i++) {
    var bad = checkNoFlagLike(label, values[i]);
    if (bad) return bad;
  }
  return null;
}

/* 每个工具里"值是路径"的字段 / "值是普通字符串"的字段。分成两张表是因为
   前者还要过目录边界，后者只过 flag 形态。 */
var PATH_ARGS = {
  agentcss_scaffold: ['out'],
  agentcss_check: ['target'],
  agentcss_validate: ['file'],
  agentcss_add: ['to'],
  agentcss_upgrade: ['dir'],
  agentcss_shot: ['target', 'out'],
  agentcss_pdf: ['target', 'out']
};
var TEXT_ARGS = {
  agentcss_components: ['component', 'maturity'],
  agentcss_pitfalls: ['component', 'scope', 'tag'],
  agentcss_tokens: ['set'],
  agentcss_icons: ['query', 'group'],
  agentcss_scaffold: ['recipe', 'cssPrefix'],
  agentcss_check: ['recipe', 'profile', 'medium'],
  agentcss_validate: ['schema'],
  agentcss_add: ['components'],
  agentcss_shot: ['width'],
  agentcss_pdf: ['paper', 'margin']
};

function isUrl(v) { return /^[a-z][a-z0-9+.-]*:\/\//i.test(v); }

function validateArgs(toolName, a) {
  var i, k, v, bad;
  var paths = PATH_ARGS[toolName] || [];
  for (i = 0; i < paths.length; i++) {
    k = paths[i];
    v = a[k];
    if (typeof v !== 'string' || !v) continue;
    bad = checkNoFlagLike(k, v);
    if (bad) return bad;
    if (isUrl(v)) continue;              /* URL 由网络策略管，不是文件路径 */
    bad = checkPathScope(k, v);
    if (bad) return bad;
  }
  var texts = TEXT_ARGS[toolName] || [];
  for (i = 0; i < texts.length; i++) {
    k = texts[i];
    v = a[k];
    if (Array.isArray(v)) { bad = checkValues(k, v); if (bad) return bad; }
    else if (typeof v === 'string' && v) { bad = checkNoFlagLike(k, v); if (bad) return bad; }
  }
  return null;
}

function buildCliArgs(toolName, args) {
  var a = args || {};
  var misuse = validateArgs(toolName, a);
  if (misuse) return { error: misuse };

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
      if (a.inline) argv.push('--inline');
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
      /* ① 网络：不追加这一条就等于**完全不做策略**（policy=null ⇒ 不注入
         blockedURLs、不加 chromeArgs），一条 tools/call 就能让远程模型抓
         环回/内网 URL。别动这行。 */
      argv.push('--network-policy=strict');
      break;
    case 'agentcss_pdf':
      if (!a.target || !a.out) return { error: 'missing required arguments: target and out' };
      argv.push('pdf', String(a.target), '--out', String(a.out));
      if (a.paper) argv.push('--paper=' + a.paper);
      if (a.margin) argv.push('--margin=' + a.margin);
      if (a.maxPages !== undefined) argv.push('--max-pages=' + a.maxPages);
      argv.push('--network-policy=strict');   /* 同上，理由一字不差 */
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
    maxBuffer: 16 * 1024 * 1024,
    /* ④ 没有它就等于把 server 的生命交给了被调用方：本进程单线程同步派发，
       一次挂住的渲染会让后续 initialize / ping 全部得不到响应。 */
    timeout: TOOL_TIMEOUT_MS,
    killSignal: 'SIGKILL'
  });

  if (res.error && res.error.code === 'ETIMEDOUT') {
    return {
      isError: true,
      content: [{ type: 'text', text: JSON.stringify({
        ok: false,
        error: {
          kind: 'timeout',
          message: toolName + ' 超过 ' + (TOOL_TIMEOUT_MS / 1000) + 's 未返回，已终止子进程'
        }
      }) }]
    };
  }
  if (res.error) {
    return {
      isError: true,
      content: [{ type: 'text', text: JSON.stringify({
        ok: false,
        error: { kind: 'internal', message: '无法启动 CLI：' + (res.error.code || res.error.message) }
      }) }]
    };
  }

  var outText = (res.stdout || '').trim();
  var errText = (res.stderr || '').trim();
  var text = outText || errText;
  if (!text) {
    text = JSON.stringify({ ok: false, error: { kind: 'internal', message: 'empty output from CLI (exit ' + res.status + ')' } });
  }
  var content = [{ type: 'text', text: text }];
  /* 兜底：只要 stdout 和 stderr 同时非空，就把 stderr 作为第二条 content 回传，
     防止未来任何子命令往 stderr 打的警告在 MCP 通道被静默吞掉。 */
  if (outText && errText) {
    content.push({
      type: 'text',
      text: JSON.stringify({ warnings: [{ kind: 'cli-stderr', message: errText }] })
    });
  }
  return {
    isError: res.status !== 0,
    content: content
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
    /* 回声客户端请求的版本（若我们支持）。原来无条件回死值，
       客户端拿到的和自己请求的不一致时会认为协商失败。 */
    var asked = params && params.protocolVersion;
    var agreed = SUPPORTED_PROTOCOLS.indexOf(asked) >= 0 ? asked : PROTOCOL_VERSION;
    return {
      jsonrpc: '2.0',
      id: id,
      result: {
        protocolVersion: agreed,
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
    var fnArgs = params.arguments;
    if (fnArgs !== undefined && (fnArgs === null || typeof fnArgs !== 'object' || Array.isArray(fnArgs))) {
      return { jsonrpc: '2.0', id: id, error: { code: -32602, message: 'arguments must be an object' } };
    }
    var found = false;
    for (var i = 0; i < TOOLS.length; i++) {
      if (TOOLS[i].name === params.name) { found = true; break; }
    }
    if (!found) {
      return { jsonrpc: '2.0', id: id, error: { code: -32602, message: 'Unknown tool: ' + params.name } };
    }
    return { jsonrpc: '2.0', id: id, result: invokeTool(params.name, fnArgs || {}) };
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
module.exports = {
  start: start,
  handleMessage: handleMessage,
  TOOLS: TOOLS,
  buildCliArgs: buildCliArgs,
  /* 下面四个只给门禁用：05-audit/mcp-gate.js 要能直接验「超时真的被判成 timeout」
     与「路径边界真的拦得住」，而不是去 grep 源码里有没有 timeout 字样的字符串。 */
  invokeTool: invokeTool,
  validateArgs: validateArgs,
  TOOL_TIMEOUT_MS: TOOL_TIMEOUT_MS,
  SUPPORTED_PROTOCOLS: SUPPORTED_PROTOCOLS,
  ANNOTATIONS: ANNOTATIONS
};
