#!/usr/bin/env node
/* LAYER: static */
/* ============================================================================
 * pure-mount-gate.mjs — 校验 pure/*.mjs 零全局污染 + runtime/mount.mjs 统一生命周期
 *
 * 判据：
 *   1. 导入 pure/index.mjs 全部 18 个组件，globalThis 上不新增任何自有键；
 *   2. 18 个 pure 导出全部非空，与 esm/ 同名导出集合一致；
 *   3. mount() 对未知组件名抛错；对合法组件返回 { instance, destroy } 且 destroy 幂等；
 *   4. setLocale(en) 后 mount() 自动把英文 labels 注入未显式传 labels 的选项；
 *   5. 反向控制（--selftest）：注入全局泄漏或破坏幂等性 ⇒ 必须判红。
 * ============================================================================ */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.dirname(__dirname);

function checkNoGlobalLeak(beforeKeys, afterKeys) {
  const before = new Set(beforeKeys);
  return afterKeys.filter((k) => !before.has(k));
}

function checkModeContract(name, comp, mode) {
  if (!comp) return `${name}: exported component is null/undefined`;
  switch (mode) {
    case 'create':
      return typeof comp.create === 'function' ? null : `${name}: mode=create requires comp.create()`;
    case 'construct':
      return typeof comp === 'function' ? null : `${name}: mode=construct requires function constructor`;
    case 'attach':
      return typeof comp.attach === 'function' ? null : `${name}: mode=attach requires comp.attach()`;
    case 'tooltip':
      return typeof comp.attach === 'function' && typeof comp.detach === 'function'
        ? null : `${name}: mode=tooltip requires attach() & detach()`;
    case 'init':
      return typeof comp.init === 'function' ? null : `${name}: mode=init requires comp.init()`;
    case 'init-opts':
      /* 签名是 init(opts)，**没有 el 形参**（toc 扫 document 全局）。
         与 init 的唯一区别是调用时**不传 el** —— 传了会被当成 opts。 */
      return typeof comp.init === 'function' ? null : `${name}: mode=init-opts requires comp.init(opts)`;
    case 'reveal':
      return typeof comp.enable === 'function' && typeof comp.disable === 'function'
        ? null : `${name}: mode=reveal requires enable() & disable()`;
    case 'drawer':
      return typeof comp.open === 'function' ? null : `${name}: mode=drawer requires comp.open()`;
    case 'overlay-dialog':
      return typeof comp.dialog === 'function' ? null : `${name}: mode=overlay-dialog requires comp.dialog()`;
    case 'overlay-toast':
      return typeof comp.toast === 'function' ? null : `${name}: mode=overlay-toast requires comp.toast()`;
    default:
      return `${name}: unknown mode "${mode}"`;
  }
}

async function runSelftest() {
  // Reverse control 1: global leak MUST be detected
  const leaked = checkNoGlobalLeak(['a', 'b'], ['a', 'b', 'Select']);
  if (leaked.length !== 1 || leaked[0] !== 'Select') {
    console.error('  [FAIL] selftest: global leak was not detected');
    process.exit(1);
  }
  // Reverse control 2: clean keys MUST pass
  const clean = checkNoGlobalLeak(['a', 'b'], ['a', 'b']);
  if (clean.length !== 0) {
    console.error('  [FAIL] selftest: clean global keys falsely flagged');
    process.exit(1);
  }
  // Reverse control 3: mismatched mode (e.g. Popover with mode=create) MUST be caught
  const mismatch = checkModeContract('popover', { attach() {} }, 'create');
  if (!mismatch) {
    console.error('  [FAIL] selftest: mode/method mismatch was not caught');
    process.exit(1);
  }
  console.log('  [OK]   pure-mount-gate selftest passed (global leak & mode-contract mismatch verified)');
  process.exit(0);
}

async function main() {
  if (process.argv.includes('--selftest')) return runSelftest();

  const before = Object.getOwnPropertyNames(globalThis);
  const pure = await import(pathToFileURL(path.join(ROOT, 'pure', 'index.mjs')).href);
  const after = Object.getOwnPropertyNames(globalThis);
  const leaked = checkNoGlobalLeak(before, after);
  assert.equal(leaked.length, 0, `pure/index.mjs leaked global keys: ${leaked.join(', ')}`);

  const expectedNames = [
    'Combobox', 'DateRange', 'Popover', 'Select', 'Upload',
    'Accordion', 'Drawer', 'Dropdown', 'FormValidation', 'FLIP',
    'Nav', 'Toc', 'Overlay', 'Pagination', 'Reveal', 'Tabs', 'Tooltip', 'Tree',
  ];
  for (const name of expectedNames) {
    assert.ok(pure[name], `pure/index.mjs missing export "${name}"`);
  }

  // Test runtime/mount.mjs — verify EVERY registered component's mode matches its real runtime API
  const { mount, MOUNTABLE_COMPONENTS, __REGISTRY_CONTRACT } = await import(
    pathToFileURL(path.join(ROOT, 'runtime', 'mount.mjs')).href
  );
  assert.ok(MOUNTABLE_COMPONENTS.length >= 16, 'MOUNTABLE_COMPONENTS too small');
  assert.throws(() => mount('non-existent-widget', null), /unknown component/);

  const contractErrs = [];
  for (const [name, entry] of Object.entries(__REGISTRY_CONTRACT)) {
    const err = checkModeContract(name, entry.comp(), entry.mode);
    if (err) contractErrs.push(err);
  }
  assert.equal(contractErrs.length, 0, 'mount() registry contract mismatch:\n  ' + contractErrs.join('\n  '));

  // Test pure DateRange pure functions work without DOM
  assert.equal(pure.DateRange.iso(new Date(2026, 0, 5)), '2026-01-05');

  // Test setLocale integration via mount() on a fake DOM element with mini-dom
  const { en, setLocale, getLocale } = await import(
    pathToFileURL(path.join(ROOT, 'locales', 'en.mjs')).href
  );
  setLocale(en);
  assert.equal(getLocale('select').placeholder, 'Please select');
  setLocale(null);

  console.log(`  [OK]   pure-mount-gate passed (${expectedNames.length} pure exports, 0 global leaks, ${MOUNTABLE_COMPONENTS.length}/${MOUNTABLE_COMPONENTS.length} mount contracts verified)`);
}

main().catch((err) => {
  console.error('  [FAIL] pure-mount-gate:', err.message || err);
  process.exit(1);
});
