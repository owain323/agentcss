#!/usr/bin/env node
/* LAYER: static */
/* ============================================================================
 * baseline-set-gate.js — 「工作流选项 → CLI 实参」的契约
 *
 * 为什么要有它（2026-12 · WP0-R4）
 * ----------------------------------------------------------------------------
 * `record-baseline.yml` 对外暴露 all / light / dark / rtl 四个选项，
 * 而 shot-baseline.py 的参数契约是 `--scheme light|dark` / `--dir ltr|rtl`。
 * 原来 YAML 里写 `else … --update --dir "$DIR"` ⇒ 手动选 light / dark
 * **必然退出码 2**。默认走 all，所以 CI 一直是绿的。
 *
 * ⇒ 「CI 绿」在这里只证明了默认分支。这条门禁补的就是这个缺口：
 *   对**每一个**选项，把映射出来的实参喂回 shot-baseline.py 的 `--list`，
 *   由**被调用方自己的参数校验**判 —— 不是"我读了一遍觉得对"。
 *
 * 判据（每条都配反向控制）
 *   ① list 给出 4 个套别
 *   ② 每个套别 print 出的实参，shot-baseline.py 必须接受（--list 退出 0）
 *   ③ 值域外的套别 ⇒ 退出码 2（服务端 allowlist，不只靠 UI 的 type: choice）
 *   ④ 工作流声明的 options 与脚本的套别**双向一致**（少一个多一个都红）
 *   ⑤ 工作流不许绕过脚本直接拼 shot-baseline 参数
 * ============================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.dirname(__dirname);
const PY = process.env.PY || 'python';
const SCRIPT = path.join(ROOT, '05-audit', 'baseline-set.py');
const SHOT = path.join(ROOT, '05-audit', 'shot-baseline.py');
const WF = path.join(ROOT, '.github', 'workflows', 'record-baseline.yml');

let passes = 0;
let fails = 0;
function expect(cond, name, detail) {
  if (cond) { passes++; console.log('  [OK]   ' + name); }
  else {
    fails++;
    console.log('  [FAIL] ' + name + '\n         '
      + String(detail || '').split('\n').join('\n         '));
  }
}

function py(args) {
  return spawnSync(PY, [SCRIPT].concat(args), { cwd: ROOT, encoding: 'utf8' });
}
function shot(args) {
  return spawnSync(PY, [SHOT].concat(args), { cwd: ROOT, encoding: 'utf8' });
}

/** 纯函数：options 里有哪些是脚本不认识的（便于用突变体验证判据会红）。 */
function unmapped(options, sets) {
  return options.filter((o) => sets.indexOf(o) < 0);
}
/** 纯函数：脚本有、但工作流没暴露的套别。 */
function unexposed(options, sets) {
  return sets.filter((s) => options.indexOf(s) < 0);
}

function main() {
  console.log('  === 基线录制选项契约（选项 → CLI 实参）===\n');

  const l = py(['list']);
  const sets = l.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  expect(l.status === 0 && sets.length === 4,
    '① baseline-set.py list 给出 4 个套别：' + sets.join(' / '),
    'status=' + l.status + '\n' + l.stdout + l.stderr);

  /* ② 每个套别都要被**被调用方**接受 —— 这是本条门禁的核心 */
  sets.forEach((name) => {
    const p = py(['print', name]);
    const raw = p.stdout.trim();
    const args = raw ? raw.split(/\s+/) : [];
    const r = shot(args.concat(['--list']));
    expect(p.status === 0 && r.status === 0,
      '② ' + name + ' ⇒ shot-baseline.py ' + (args.join(' ') || '(默认三套)') + ' --list 退出 0',
      'print=' + p.status + ' shot=' + r.status + '\n' + r.stdout + r.stderr);
  });

  /* ③ 服务端 allowlist：API 调用方可以绕过 UI 直接提交 inputs */
  const bad = py(['print', 'sepia']);
  expect(bad.status === 2 && /非法基线套别/.test(bad.stderr),
    '③ 值域外的套别（sepia）⇒ 退出码 2，不做兜底猜测',
    'status=' + bad.status + '\n' + bad.stdout + bad.stderr);

  /* ④ 元反向：0.28.2 的映射（--dir light）必须被同一条测试判红。
     少了这一条，上面的 ② 只是"我看了一遍觉得对"，逼不出那个 bug。 */
  const old = shot(['--dir', 'light', '--list']);
  expect(old.status === 2,
    '④ 元反向：旧映射 `--dir light` 确实退出 2 ⇒ ② 的样本能逼出这个 bug',
    'status=' + old.status + '\n' + old.stdout + old.stderr);

  /* ⑤ 工作流声明的 options 与脚本的套别双向一致 */
  const doc = require('yaml').parse(fs.readFileSync(WF, 'utf8'));
  const on = doc.on || doc[true] || {};
  const inputs = ((on.workflow_dispatch || {}).inputs) || {};
  const options = ((inputs.dir || {}).options) || [];
  expect(unmapped(options, sets).length === 0 && unexposed(options, sets).length === 0,
    '⑤ 工作流的 options 与脚本套别双向一致（' + options.join(' / ') + '）',
    '工作流有但脚本不认：' + unmapped(options, sets).join(', ')
      + '；脚本有但工作流没暴露：' + unexposed(options, sets).join(', '));

  /* ⑤′ 反向控制：给 options 多塞一个值，同一个判据函数必须抓到 */
  const mutant = options.concat(['sepia']);
  expect(unmapped(mutant, sets).join() === 'sepia',
    '⑤′ 反向控制：options 多一个 sepia ⇒ 判据必须点名它',
    'unmapped=' + JSON.stringify(unmapped(mutant, sets)));

  /* ⑥ 工作流不许绕过脚本自己拼参数（那正是这次 bug 的形状） */
  const runs = ((doc.jobs || {}).record || {}).steps || [];
  const blob = runs.map((s) => (s && s.run) || '').join('\n');
  expect(/baseline-set\.py run/.test(blob),
    '⑥ 工作流通过 baseline-set.py run 录制（映射只有一份）',
    blob.slice(0, 300));
  expect(!/shot-baseline\.py/.test(blob),
    '⑥ 工作流不再直接拼 shot-baseline 的参数（那正是 --dir light 的来源）',
    blob.slice(0, 300));

  console.log('\n  ' + passes + ' 项通过 · ' + fails + ' 项失败\n');
  process.exit(fails ? 1 : 0);
}

main();
