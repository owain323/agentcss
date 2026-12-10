#!/usr/bin/env node
/* LAYER: static */
/* ============================================================================
 * run-gates.mjs — Cross-platform Node gate runner for 05-audit/check-all.sh
 *
 * Single source of truth: parses 05-audit/check-all.sh for:
 *   - _precommit_has() list
 *   - every `run "name" ...` and `run_report "name" ...` entry
 *
 * Why:
 *   Windows developers often do not have POSIX `bash` or `python3` in PATH
 *   (or `python3` resolves to the Windows Store stub). This runner detects a
 *   working Python 3 and Git Bash automatically, runs static/pre-commit gates
 *   directly via Node child_process, and explicitly marks missing-tool gates
 *   as SKIP (exit 3) rather than silently passing.
 *
 * Usage:
 *   node 05-audit/run-gates.mjs [--pre-commit|--fast|--component|--full]
 *                               [--only=name1,name2] [--list] [--json]
 *                               [--selftest]
 * ============================================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.dirname(__dirname);
const CHECK_ALL = path.join(__dirname, 'check-all.sh');

function detectPython() {
  const candidates = [];
  if (process.env.PY) candidates.push(process.env.PY);
  candidates.push('python', 'python3');
  for (const cmd of candidates) {
    const res = spawnSync(cmd, ['--version'], { encoding: 'utf8', windowsHide: true });
    if (res.status === 0) {
      const out = (res.stdout || '') + (res.stderr || '');
      if (/Python 3\./i.test(out)) return cmd;
    }
  }
  return null;
}

function detectBash() {
  const candidates = ['bash'];
  if (process.platform === 'win32') {
    candidates.push(
      'C:\\Program Files\\Git\\bin\\bash.exe',
      'C:\\Program Files\\Git\\usr\\bin\\bash.exe'
    );
  }
  for (const cmd of candidates) {
    if (path.isAbsolute(cmd) && !fs.existsSync(cmd)) continue;
    const res = spawnSync(cmd, ['--version'], { encoding: 'utf8', windowsHide: true });
    if (res.status === 0) return cmd;
  }
  return null;
}

function parseCheckAll(src) {
  const precommit = new Set();
  const pm = src.match(/_precommit_has\(\)\s*\{[\s\S]*?case\s+"\$1"\s+in\s+([^\n)]+)\)/);
  if (pm) {
    for (const name of pm[1].trim().split('|')) {
      if (name) precommit.add(name.trim());
    }
  }

  const gates = [];
  const unparsed = [];            /* 名字无法静态展开的 run 行 —— 必须嚷出来 */
  const lines = src.split(/\r?\n/);
  const runRe = /^\s*(?:(\w+=\S+)\s+)*run(?:_report)?\s+"([^"]+)"\s+(.*)$/;
  /* 🔴 2026-12（复审 P1）：check-all.sh 里有两处
   *      for g in states refs a11y …; do run "$g" $PY "05-audit/$g.py" …; done
   *    原实现 `if (name.includes('$')) continue;` 把这两族**整批静默丢掉**
   *    （真实 287 道，这里只解析到 271），而且退出码仍是 0。
   *    后果：Windows 的 gate:win / gate:win:fast 少跑 a11y / viewport / states /
   *    dark-gate / hardcode-gate 等 16 道，报告却是"通过"。
   *    ⇒ 现在：能静态展开的循环按词展开成具体门禁；展不开的进 unparsed，
   *      由 main() 判 NOJUDGE（退出 3），绝不再"跳过 + 绿"。
   */
  const forRe = /^\s*for\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+([^;]+?)\s*;?\s*do\b/;
  const doneRe = /^\s*done\s*$/;
  const loops = [];               /* 栈：[{ name, words, resolvable }] */

  const subst = (text, binding) =>
    text.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g, (all, a, b) => {
      const k = a || b;
      return Object.prototype.hasOwnProperty.call(binding, k) ? binding[k] : all;
    });

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || /^\s*#/.test(line)) continue;

    const fm = trimmed.match(forRe);
    if (fm) {
      const words = fm[2].trim().split(/\s+/).filter(Boolean);
      /* 词表里出现 $ 或反引号 ⇒ 无法离线求值（例如 for g in $LIST） */
      const resolvable = words.length > 0 && words.every((w) => !/[$`]/.test(w));
      loops.push({ name: fm[1], words, resolvable });
      continue;
    }
    if (doneRe.test(trimmed)) { if (loops.length) loops.pop(); continue; }
    if (trimmed === 'do') continue;

    const m = line.match(runRe);
    if (!m) continue;
    let rest = m[3].trim();
    // Handle line continuations with trailing backslash
    while (rest.endsWith('\\') && i + 1 < lines.length) {
      rest = rest.slice(0, -1).trim() + ' ' + lines[++i].trim();
    }

    /* 展开当前所在的所有可解析循环；只要有一层展不开，就把整批记为 unparsed */
    let combos = [{}];
    let resolvable = true;
    for (const l of loops) {
      if (!l.resolvable) { resolvable = false; break; }
      const next = [];
      for (const b of combos) {
        for (const w of l.words) next.push(Object.assign({}, b, { [l.name]: w }));
      }
      combos = next;
    }
    if (!resolvable) {
      unparsed.push(m[2] + '  (在无法静态展开的 for 循环里)');
      continue;
    }

    for (const binding of combos) {
      const name = subst(m[2], binding);
      if (/\$/.test(name)) { unparsed.push(name); continue; }
      const expanded = subst(rest, binding);

      // Strip trailing inline shell comments not inside quotes
      const tokens = tokenizeShell(expanded);
      if (tokens.length === 0) continue;

      let layer = null;
      const cleanTokens = [];
      for (const t of tokens) {
        if (t === '@component') { layer = 'component'; continue; }
        if (t === '@static') { layer = 'static'; continue; }
        if (t === '@serial') { continue; }
        cleanTokens.push(t);
      }
      if (!layer) {
        const joined = cleanTokens.join(' ');
        if (/(node|puppeteer|playwright|with-server)/.test(joined)) {
          layer = 'component';
        } else {
          layer = detectScriptLayer(cleanTokens);
        }
      }
      gates.push({ name, layer, tokens: cleanTokens, raw: expanded });
    }
  }
  return { precommit, gates, unparsed };
}

function tokenizeShell(str) {
  const out = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (quote) {
      if (c === quote) { quote = null; }
      else if (c === '\\' && quote === '"' && i + 1 < str.length) { cur += str[++i]; }
      else cur += c;
      continue;
    }
    if (c === '#' && cur === '') break;
    if (c === '"' || c === "'") { quote = c; continue; }
    if (/\s/.test(c)) {
      if (cur !== '') { out.push(cur); cur = ''; }
      continue;
    }
    cur += c;
  }
  if (cur !== '') out.push(cur);
  return out;
}

function detectScriptLayer(tokens) {
  for (const tok of tokens) {
    if (/\.(py|js|mjs|sh)$/.test(tok)) {
      const fp = path.join(ROOT, tok);
      if (fs.existsSync(fp)) {
        const head = fs.readFileSync(fp, 'utf8').split(/\r?\n/).slice(0, 40).join('\n');
        if (/^#\s*LAYER:\s*component/m.test(head) || /\/\*\s*LAYER:\s*component/m.test(head)) {
          return 'component';
        }
      }
    }
  }
  return 'static';
}

function buildChildEnv(envTools) {
  const env = { ...process.env, PY: envTools.python || 'python', PYTHONIOENCODING: 'utf-8' };
  if (envTools.bash && path.isAbsolute(envTools.bash)) {
    const bashDir = path.dirname(envTools.bash);
    const sep = path.delimiter;
    const curPath = env.PATH || env.Path || '';
    if (!curPath.toLowerCase().includes(bashDir.toLowerCase())) {
      env.PATH = curPath ? `${curPath}${sep}${bashDir}` : bashDir;
    }
  }
  return env;
}

function runGate(gate, envTools) {
  const t0 = Date.now();
  const toks = gate.tokens.slice();
  if (toks.length === 0) {
    return { name: gate.name, status: 'SKIP', reason: 'empty command', ms: 0 };
  }
  const childEnv = buildChildEnv(envTools);

  // Complex shell expressions (pipes, subshells, &&) -> delegate to bash
  const needsShell = gate.raw.includes('&&') || gate.raw.includes('|') || gate.raw.includes('$(');
  if (needsShell) {
    if (!envTools.bash) {
      return { name: gate.name, status: 'NOJUDGE', reason: 'missing bash', ms: 0 };
    }
    const cmd = gate.raw.replace(/\$PY\b/g, `"${envTools.python || 'python'}"`);
    const r = spawnSync(envTools.bash, ['-c', cmd], {
      cwd: ROOT, env: childEnv, encoding: 'utf8', windowsHide: true
    });
    return {
      name: gate.name,
      status: r.status === 0 ? 'PASS' : r.status === 3 ? 'NOJUDGE' : 'FAIL',
      code: r.status,
      ms: Date.now() - t0,
      output: ((r.stdout || '') + (r.stderr || '')).trim()
    };
  }

  let exe = toks[0];
  const args = toks.slice(1);
  if (exe === '$PY' || exe === 'python3' || exe === 'python') {
    if (!envTools.python) {
      return { name: gate.name, status: 'NOJUDGE', reason: 'missing python3', ms: 0 };
    }
    exe = envTools.python;
  } else if (exe === 'bash') {
    if (!envTools.bash) {
      return { name: gate.name, status: 'NOJUDGE', reason: 'missing bash', ms: 0 };
    }
    exe = envTools.bash;
  } else if (exe === 'node') {
    exe = process.execPath;
  }

  const r = spawnSync(exe, args, {
    cwd: ROOT,
    env: childEnv,
    encoding: 'utf8',
    windowsHide: true
  });
  const status = r.error ? 'NOJUDGE' : (r.status === 0 ? 'PASS' : r.status === 3 ? 'NOJUDGE' : 'FAIL');
  return {
    name: gate.name,
    status,
    code: r.status,
    reason: r.error ? r.error.message : undefined,
    ms: Date.now() - t0,
    output: ((r.stdout || '') + (r.stderr || '')).trim()
  };
}

function selftest() {
  const src = fs.readFileSync(CHECK_ALL, 'utf8');
  const { precommit, gates, unparsed } = parseCheckAll(src);
  if (precommit.size < 5) {
    console.error('  [FAIL] selftest: failed to parse _precommit_has from check-all.sh');
    process.exit(1);
  }
  /* 有展不开的循环 ⇒ 直接红。这是本次修的核心：静默少跑 16 道比红更坏。 */
  if (unparsed.length > 0) {
    console.error('  [FAIL] selftest: ' + unparsed.length + ' 条 run 无法静态展开：\n    ' + unparsed.join('\n    '));
    process.exit(1);
  }
  if (gates.length < 270) {
    console.error(`  [FAIL] selftest: parsed only ${gates.length} gates from check-all.sh`);
    process.exit(1);
  }
  /* 循环展开的自检：合成一段 for g in a b; do run "$g" …; done，
     必须解析出 2 条具体门禁（a / b），这样"展开逻辑坏掉"不会只靠真脚本兜底。 */
  const synth = parseCheckAll('for g in alpha beta; do\n  run "$g" node 05-audit/_docclaims.py\n done\n');
  const names = synth.gates.map((g) => g.name).sort().join(',');
  if (names !== 'alpha,beta') {
    console.error(`  [FAIL] selftest: 循环展开失效（得到 ${JSON.stringify(names)}，应为 "alpha,beta"）`);
    process.exit(1);
  }
  const badSynth = parseCheckAll('for g in $LIST; do\n  run "$g" node x.js\n done\n');
  if (badSynth.unparsed.length !== 1) {
    console.error('  [FAIL] selftest: 无法静态展开的循环没有被登记为 unparsed');
    process.exit(1);
  }
  // Reverse control: synthetic failing gate MUST produce FAIL, not PASS
  const failRes = runGate({
    name: '__synthetic_fail__',
    layer: 'static',
    tokens: ['node', '-e', 'process.exit(1)'],
    raw: 'node -e "process.exit(1)"'
  }, { python: detectPython(), bash: detectBash() });
  if (failRes.status !== 'FAIL') {
    console.error('  [FAIL] selftest: synthetic failing gate did not report FAIL');
    process.exit(1);
  }
  // Reverse control: missing tool MUST produce NOJUDGE, not PASS
  const skipRes = runGate({
    name: '__synthetic_missing_py__',
    layer: 'static',
    tokens: ['$PY', '-c', 'pass'],
    raw: '$PY -c pass'
  }, { python: null, bash: null });
  if (skipRes.status !== 'NOJUDGE') {
    console.error('  [FAIL] selftest: missing python did not report NOJUDGE');
    process.exit(1);
  }
  console.log(`  [OK]   run-gates selftest passed (parsed ${gates.length} gates, ${precommit.size} pre-commit; reverse-control FAIL & NOJUDGE verified)`);
  process.exit(0);
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--selftest')) return selftest();

  let mode = 'precommit';
  let asJson = false;
  let listOnly = false;
  let only = null;
  for (const a of args) {
    if (a === '--pre-commit') mode = 'precommit';
    else if (a === '--fast') mode = 'fast';
    else if (a === '--component') mode = 'component';
    else if (a === '--full') mode = 'full';
    else if (a === '--json') asJson = true;
    else if (a === '--list') listOnly = true;
    else if (a.startsWith('--only=')) only = new Set(a.slice(7).split(',').filter(Boolean));
  }

  const src = fs.readFileSync(CHECK_ALL, 'utf8');
  const { precommit, gates, unparsed } = parseCheckAll(src);
  const envTools = { python: detectPython(), bash: detectBash() };

  const selected = [];
  const skipped = [];
  for (const g of gates) {
    if (only) {
      if (only.has(g.name)) selected.push(g);
      else skipped.push({ name: g.name, reason: 'filtered by --only' });
      continue;
    }
    if (mode === 'precommit') {
      if (precommit.has(g.name)) selected.push(g);
      else skipped.push({ name: g.name, reason: 'not in pre-commit' });
    } else if (mode === 'fast') {
      if (g.layer === 'static') selected.push(g);
      else skipped.push({ name: g.name, reason: 'component layer' });
    } else if (mode === 'component') {
      if (g.layer === 'component') selected.push(g);
      else skipped.push({ name: g.name, reason: 'static layer' });
    } else {
      selected.push(g);
    }
  }

  if (listOnly) {
    const payload = {
      mode,
      total: gates.length,
      selected: selected.map(g => ({ name: g.name, layer: g.layer })),
      skipped: skipped.length,
      unparsed
    };
    if (asJson) console.log(JSON.stringify(payload, null, 2));
    else console.log(`mode=${mode} selected=${selected.length}/${gates.length}`);
    /* 展不开的循环在这里也不许静默：清单不完整就等于清单是错的。 */
    process.exit(unparsed.length > 0 ? 3 : 0);
  }

  if (unparsed.length > 0) {
    console.error(`  [NOJUDGE] ${unparsed.length} 条 run 无法静态展开 —— 它们**没有**被跑：`);
    for (const u of unparsed) console.error('    · ' + u);
    console.error('  ⇒ 修 check-all.sh 的写法（改成显式 run 行），或让 run-gates 支持这种循环。');
  }

  if (!asJson) {
    console.log(`  run-gates (mode=${mode}) · node ${process.version} · python=${envTools.python || 'MISSING'} · bash=${envTools.bash ? 'OK' : 'MISSING'}`);
    console.log(`  selected ${selected.length} / ${gates.length} gates (skipped ${skipped.length})\n`);
  }

  const results = [];
  let fails = 0;
  let nojudges = 0;
  for (const g of selected) {
    const r = runGate(g, envTools);
    results.push(r);
    if (r.status === 'FAIL') fails++;
    if (r.status === 'NOJUDGE') nojudges++;
    if (!asJson) {
      const pad = g.name.padEnd(22, ' ');
      const sec = (r.ms / 1000).toFixed(1) + 's';
      console.log(`  ${pad} ${r.status.padEnd(7, ' ')} ${sec}${r.reason ? ' (' + r.reason + ')' : ''}`);
      if (r.status === 'FAIL' && r.output) {
        const preview = r.output.split(/\r?\n/).slice(0, 12).map(l => '    | ' + l).join('\n');
        console.log(preview);
      }
    }
  }

  const exitCode = fails > 0 ? 1 : (nojudges > 0 || unparsed.length > 0) ? 3 : 0;
  if (asJson) {
    console.log(JSON.stringify({
      ok: exitCode === 0,
      mode,
      env: { node: process.version, python: envTools.python, bash: Boolean(envTools.bash) },
      summary: { total: gates.length, ran: selected.length, skipped: skipped.length, failed: fails, nojudge: nojudges },
      results: results.map(({ name, status, ms, reason }) => ({ name, status, ms, reason }))
    }, null, 2));
  } else {
    console.log(`\n  summary: ran=${selected.length}, pass=${selected.length - fails - nojudges}, fail=${fails}, nojudge=${nojudges}, skipped=${skipped.length}`);
  }
  process.exit(exitCode);
}

main();
