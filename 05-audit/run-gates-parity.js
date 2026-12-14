#!/usr/bin/env node
/* LAYER: static */
/* ============================================================================
 * run-gates-parity.js — 两个运行器必须跑**同一批**门禁
 *
 * 背景（2026-12 复审 P1）：
 *   `run-gates.mjs` 自称"single source of truth: parses check-all.sh"，但它是
 *   **第二份实现**——用正则+自写分词器重新推导门禁清单。实测它漏掉
 *   `for g in …; do run "$g" …; done` 两处循环注册的 16 道（a11y / viewport /
 *   states / refs / motion / switch / dark-gate / hardcode-gate / …），
 *   而且退出码仍是 0 ⇒ Windows 开发者拿到的"通过"比 Linux CI 弱一截且不自知。
 *
 * 判据（双向）：
 *   ① `bash 05-audit/check-all.sh --list-names` 的 run|report 集合
 *      与 `node 05-audit/run-gates.mjs --full --list --json` 的 selected 集合
 *      **必须相等**（只在一边出现的名字全部列出来）。
 *   ② 两边数量必须相等（集合相等已含此义，单独报出来便于读日志）。
 *   ③ `run-gates` 不得有 unparsed（解析不了的 run 行 = 少跑）。
 *   ④ 反向控制（--selftest）：把两个合成清单各改一个名字，
 *      比对函数必须同时报出"只在 A"和"只在 B"——证明它不是恒真。
 *
 * 为什么值得单独一道：这条缺口被发现前，两道运行器的差集**没有人量过**。
 * 一次性把差集变成门禁，比"记得两边都改"可靠。
 * ============================================================================ */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');

const ROOT = path.dirname(__dirname);
const CHECK_ALL = path.join(ROOT, '05-audit', 'check-all.sh');
const RUNNER = path.join(ROOT, '05-audit', 'run-gates.mjs');

function detectBash() {
  const cands = ['bash'];
  if (process.platform === 'win32') {
    cands.push('C:\\Program Files\\Git\\bin\\bash.exe', 'C:\\Program Files\\Git\\usr\\bin\\bash.exe');
  }
  for (const c of cands) {
    if (path.isAbsolute(c) && !fs.existsSync(c)) continue;
    const r = cp.spawnSync(c, ['--version'], { encoding: 'utf8', windowsHide: true });
    if (r.status === 0) return c;
  }
  return null;
}

/** 纯函数：返回双向差集。selftest 直接喂合成数据。 */
function diff(aNames, bNames) {
  const a = new Set(aNames);
  const b = new Set(bNames);
  const onlyA = [...a].filter((n) => !b.has(n)).sort();
  const onlyB = [...b].filter((n) => !a.has(n)).sort();
  const dupA = aNames.filter((n, i) => aNames.indexOf(n) !== i);
  const dupB = bNames.filter((n, i) => bNames.indexOf(n) !== i);
  return { onlyA, onlyB, dupA: [...new Set(dupA)], dupB: [...new Set(dupB)] };
}

function authoritativeNames() {
  const bash = detectBash();
  if (!bash) throw new Error('找不到 bash —— 无法取得权威清单');
  const r = cp.spawnSync(bash, [CHECK_ALL, '--list-names'], {
    cwd: ROOT, encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024,
    /* 🔴 0.29.4 修正（判据把两个**档位**当成同一件事比）：
     *   本文件对 run-gates 固定传 `--full`（拿全集），却让 check-all.sh 按**当前
     *   MODE** 注册 —— 在 CI 的 fast 档下，组件层全被 `_should_skip` 登记成 skip，
     *   `--list-names` 于是只吐 static 的 154 道，而 run-gates 吐 289 道。
     *   ⇒ 差分恒定 135 条，判据必红，且红的原因与被测代码毫无关系。
     *   实测（run 49314243245）：`权威 check-all.sh：154 道 · run-gates.mjs：289 道`。
     *   判据本意是「同一批门禁在两边都注册过」，那就必须**同一档位**取清单。
     *   ⚠️ 不要改成让 run-gates 跟随当前档位：那样 fast 下只比 static，
     *      组件层的缺口会重新变成没人量的差集 —— 正是这道门禁要防的东西。
     */
    env: { ...process.env, MODE: 'full' }
  });
  if (r.status !== 0) {
    throw new Error('check-all.sh --list-names 退出 ' + r.status + '：' + ((r.stderr || '').trim().slice(0, 300)));
  }
  const names = [];
  for (const line of (r.stdout || '').split(/\r?\n/)) {
    if (!line.startsWith('GATE\t')) continue;
    const parts = line.split('\t');
    const kind = parts[1];
    const name = parts[2];
    if (!name) continue;
    if (kind === 'run' || kind === 'report') names.push(name);
  }
  return names;
}

function runnerNames() {
  const r = cp.spawnSync(process.execPath, [RUNNER, '--full', '--list', '--json'], {
    cwd: ROOT, encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024
  });
  let payload;
  try { payload = JSON.parse((r.stdout || '').trim()); } catch (e) {
    throw new Error('run-gates --list 没有输出可解析的 JSON（退出 ' + r.status + '）');
  }
  return { names: (payload.selected || []).map((g) => g.name), unparsed: payload.unparsed || [] };
}

function selftest() {
  const a = ['alpha', 'beta', 'gamma'];
  const b = ['alpha', 'beta', 'delta'];
  const d = diff(a, b);
  let n = 0;
  if (d.onlyA.join(',') !== 'gamma') { console.error('  [FAIL] selftest: 未报出只在 A 的名字'); process.exit(1); }
  if (d.onlyB.join(',') !== 'delta') { console.error('  [FAIL] selftest: 未报出只在 B 的名字'); process.exit(1); }
  n += 2;
  if (diff(['x', 'x'], ['x']).dupA.length !== 1) { console.error('  [FAIL] selftest: 未报出重复注册'); process.exit(1); }
  n += 1;
  if (diff(a, a).onlyA.length !== 0 || diff(a, a).onlyB.length !== 0) {
    console.error('  [FAIL] selftest: 相等清单被判成不等'); process.exit(1);
  }
  console.log(`  [OK]   run-gates-parity selftest passed (${n} 条差异样本各自被报出)`);
}

function main() {
  if (process.argv.includes('--selftest')) return selftest();

  const auth = authoritativeNames();
  const { names: runner, unparsed } = runnerNames();

  let bad = 0;
  if (unparsed.length > 0) {
    bad++;
    console.error(`  [FAIL] run-gates 有 ${unparsed.length} 条无法静态展开（等于少跑）：`);
    for (const u of unparsed) console.error('    · ' + u);
  }
  const d = diff(auth, runner);
  if (d.onlyA.length || d.onlyB.length || d.dupA.length || d.dupB.length) {
    bad++;
    console.error('  [FAIL] 两个运行器的门禁集合不一致：');
    console.error(`    权威 check-all.sh：${auth.length} 道 · run-gates.mjs：${runner.length} 道`);
    if (d.onlyA.length) console.error('    只在 check-all.sh 里（Windows 会漏跑）：' + d.onlyA.join(', '));
    if (d.onlyB.length) console.error('    只在 run-gates.mjs 里（Linux CI 没跑）：' + d.onlyB.join(', '));
    if (d.dupA.length) console.error('    check-all.sh 重复注册：' + d.dupA.join(', '));
    if (d.dupB.length) console.error('    run-gates.mjs 重复解析：' + d.dupB.join(', '));
  }

  if (bad) return 1;
  console.log(`  [OK]   run-gates-parity passed（两个运行器都是 ${auth.length} 道，集合逐名相等）`);
  return 0;
}

process.exit(main());
