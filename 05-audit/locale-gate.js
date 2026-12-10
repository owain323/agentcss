#!/usr/bin/env node
/* LAYER: static */
/* ============================================================================
 * locale-gate.js — 校验 locales/en.mjs 与 locales/en.js 的键集合与类型定义逐项一致
 *
 * 判据：
 *   1. types/index.d.ts 中所有 `*Labels` 与 `BarText` 接口的每个属性都存在于
 *      locales/en.mjs 与 locales/en.js 中，且字符串/函数形态一致；
 *   2. locales/en.mjs 与 locales/en.js 之间不含多余或缺失的键；
 *   3. 反向控制（--selftest）：删掉一个键或把函数改成字符串 ⇒ 必须判红。
 * ============================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const ROOT = path.dirname(__dirname);
const DTS = path.join(ROOT, 'types', 'index.d.ts');
const EN_MJS = path.join(ROOT, 'locales', 'en.mjs');
const EN_JS = path.join(ROOT, 'locales', 'en.js');

const INTERFACE_MAP = {
  PaginationLabels: 'pagination',
  UploadLabels: 'upload',
  DrawerLabels: 'drawer',
  OverlayLabels: 'overlay',
  SelectLabels: 'select',
  ComboboxLabels: 'combobox',
  TreeLabels: 'tree',
  DropdownLabels: 'dropdown',
  DateRangeLabels: 'dateRange',
  NavLabels: 'nav',
  BarText: 'bar',
  ModelViewerLabels: 'modelViewer',
};

function parseDtsInterfaces(src) {
  const result = {};
  const re = /export interface (\w+)\s*\{([\s\S]*?)\}/g;
  let m;
  while ((m = re.exec(src))) {
    const name = m[1];
    if (!INTERFACE_MAP[name]) continue;
    const key = INTERFACE_MAP[name];
    const props = {};
    for (const line of m[2].split(/\r?\n/)) {
      const s = line.trim();
      if (!s || s.startsWith('//') || s.startsWith('*') || s.startsWith('/*')) continue;
      const fnM = s.match(/^(\w+)\??\s*\(/);
      if (fnM) { props[fnM[1]] = 'function'; continue; }
      const propM = s.match(/^(\w+)\??\s*:/);
      if (propM) { props[propM[1]] = 'string'; }
    }
    result[key] = props;
  }
  return result;
}

/* ============================================================================
 * 🔴 两个 bundle 的**文案值**必须逐项相等（0.29.1 补）
 * ----------------------------------------------------------------------------
 *  原判据只比三件事：键存在、键不许多、`typeof` 一致。
 *  于是下面这种情况是**全绿**的：
 *
 *      locales/en.mjs   select: { placeholder: 'Please select' }
 *      locales/en.js    select: { placeholder: 'Pick one'      }
 *
 *  而这两份东西是**两条真实的通路**：
 *    · ESM 使用者（`mount()` 的 mergeLocale）读 en.mjs；
 *    · `<script>` / UMD 使用者读 en.js。
 *  两份文案不一致 ⇒ 同一版本、同一语言，两种接入方式看到不同的字。
 *  这不会让任何测试变红，也不会报错 —— 教科书式的假绿。
 *
 *  字符串直接比。函数**用一组探针参数实际调用后比返回值**：
 *  不能比 `toString()` —— en.js 是 ES5、en.mjs 是 ES6 箭头，
 *  源码形态天然不同，比源码会把"实现语言差异"误报成"文案漂移"。
 *  探针全部抛错（参数形态不匹配）时才退回源码比较，并**明确报成未比较**，
 *  不假装比过。
 * ========================================================================== */
const VALUE_PROBES = [[3], [3, 9], [0], ['abc'], ['abc', 'def']];

function normSrc(fn) {
  return String(fn).replace(/\s+/g, ' ').trim();
}

function compareValues(a, b, la, lb) {
  const errs = [];
  let compared = 0;
  let uncompared = 0;
  for (const comp of Object.keys(a)) {
    if (!b[comp] || typeof b[comp] !== 'object') continue;
    for (const k of Object.keys(a[comp])) {
      if (!(k in b[comp])) continue;
      const va = a[comp][k];
      const vb = b[comp][k];
      const key = comp + '.' + k;
      if (typeof va === 'string' && typeof vb === 'string') {
        compared++;
        if (va !== vb) errs.push(key + ': ' + la + ' 是 ' + JSON.stringify(va) + '，' + lb + ' 是 ' + JSON.stringify(vb));
        continue;
      }
      if (typeof va === 'function' && typeof vb === 'function') {
        let any = false;
        let bad = null;
        for (const args of VALUE_PROBES) {
          let ra, rb, ea = null, eb = null;
          try { ra = va.apply(null, args); } catch (e) { ea = e; }
          try { rb = vb.apply(null, args); } catch (e) { eb = e; }
          if (ea || eb) {
            /* 一边能调一边不能 ⇒ 本身就是漂移 */
            if (!ea !== !eb) { bad = key + '(' + args.join(',') + '): 一边抛错一边没抛 —— ' + (ea ? la + ' 抛' : lb + ' 抛'); break; }
            continue;
          }
          any = true;
          if (String(ra) !== String(rb)) { bad = key + '(' + args.join(',') + '): ' + la + ' → ' + JSON.stringify(ra) + '，' + lb + ' → ' + JSON.stringify(rb); break; }
        }
        if (bad) { errs.push(bad); compared++; continue; }
        if (any) { compared++; continue; }
        uncompared++;
        if (normSrc(va) !== normSrc(vb)) {
          errs.push(key + ': 探针全部抛错（参数形态不匹配），退回源码比较也**不一致**');
        }
        continue;
      }
    }
  }
  return { errs, compared, uncompared };
}

function validateBundle(schema, bundle, label) {
  const errs = [];
  for (const [comp, props] of Object.entries(schema)) {
    const obj = bundle[comp];
    if (!obj || typeof obj !== 'object') {
      errs.push(`${label}: missing section "${comp}"`);
      continue;
    }
    for (const [k, kind] of Object.entries(props)) {
      if (!(k in obj)) {
        errs.push(`${label}.${comp}: missing key "${k}"`);
      } else if (typeof obj[k] !== kind) {
        errs.push(`${label}.${comp}.${k}: expected ${kind}, got ${typeof obj[k]}`);
      }
    }
    for (const k of Object.keys(obj)) {
      if (!(k in props)) {
        errs.push(`${label}.${comp}: unknown extra key "${k}"`);
      }
    }
  }
  for (const comp of Object.keys(bundle)) {
    if (!(comp in schema)) errs.push(`${label}: unknown extra section "${comp}"`);
  }
  return errs;
}

async function loadBundles() {
  const mjsMod = await import(pathToFileURL(EN_MJS).href);
  const sandbox = { window: {} };
  sandbox.globalThis = sandbox.window;
  vm.runInNewContext(fs.readFileSync(EN_JS, 'utf8'), sandbox);
  return { mjs: mjsMod.en, js: sandbox.window.AgentCSSLocale.en, mjsMod };
}

async function main() {
  const schema = parseDtsInterfaces(fs.readFileSync(DTS, 'utf8'));
  const { mjs, js, mjsMod } = await loadBundles();

  if (process.argv.includes('--selftest')) {
    const cleanErrs = validateBundle(schema, mjs, 'en.mjs');
    if (cleanErrs.length) {
      console.error('  [FAIL] selftest: clean bundle failed:', cleanErrs);
      process.exit(1);
    }
    // Mutation 1: delete a key
    const mut1 = { ...mjs, select: { option: mjs.select.option } };
    if (validateBundle(schema, mut1, 'mut1').length === 0) {
      console.error('  [FAIL] selftest: missing key was not caught');
      process.exit(1);
    }
    // Mutation 2: change function to string
    const mut2 = { ...mjs, pagination: { ...mjs.pagination, page: 'Page' } };
    if (validateBundle(schema, mut2, 'mut2').length === 0) {
      console.error('  [FAIL] selftest: function->string mismatch was not caught');
      process.exit(1);
    }
    // Mutation 3: 只改**值**、键与类型都不动 ⇒ 必须判红（0.29.1）
    const mut3 = { ...mjs, select: { ...mjs.select, placeholder: 'Pick one' } };
    const c3 = compareValues(mjs, mut3, 'en.mjs', 'mutated');
    if (c3.errs.length === 0) {
      console.error('  [FAIL] selftest: 值漂移（键和类型都没变、只有文案不同）没有被抓到');
      process.exit(1);
    }
    // Mutation 4: 函数返回值漂移 ⇒ 必须判红
    const mut4 = { ...mjs, pagination: { ...mjs.pagination, page: (n) => 'Page ' + n + '!' } };
    const c4 = compareValues(mjs, mut4, 'en.mjs', 'mutated');
    if (c4.errs.length === 0) {
      console.error('  [FAIL] selftest: 函数返回值漂移没有被抓到');
      process.exit(1);
    }
    // 正控：两份完全相同的 bundle 必须零问题（防"一律报错"）
    if (compareValues(mjs, { ...mjs }, 'a', 'b').errs.length !== 0) {
      console.error('  [FAIL] selftest: 相同 bundle 被误报');
      process.exit(1);
    }
    console.log('  [OK]   locale-gate selftest passed (missing key / 类型 / **值漂移** / 函数返回值漂移 各自被报出，正控零误报)');
    process.exit(0);
  }

  const errs = [
    ...validateBundle(schema, mjs, 'locales/en.mjs'),
    ...validateBundle(schema, js, 'locales/en.js'),
  ];
  /* 两个 bundle 的**值**必须一致 —— 这是 ESM 与 UMD 两条真实通路的对齐 */
  const cmp = compareValues(mjs, js, 'en.mjs', 'en.js');
  errs.push(...cmp.errs);
  // Verify setLocale / getLocale round-trip
  mjsMod.setLocale(mjs);
  if (mjsMod.getLocale('select') !== mjs.select) {
    errs.push('locales/en.mjs: setLocale/getLocale round-trip failed');
  }
  mjsMod.setLocale(null);
  if (mjsMod.getLocale('select') !== undefined) {
    errs.push('locales/en.mjs: setLocale(null) did not reset');
  }

  if (errs.length) {
    console.error('  [FAIL] locale-gate:');
    for (const e of errs) console.error('         ' + e);
    process.exit(1);
  }
  const totalKeys = Object.values(schema).reduce((a, o) => a + Object.keys(o).length, 0);
  console.log(`  [OK]   locale-gate passed (${Object.keys(schema).length} sections, ${totalKeys} keys synced across types / en.mjs / en.js；${cmp.compared} 项值逐项相等` +
    (cmp.uncompared ? `，${cmp.uncompared} 项函数只能比源码（探针参数不匹配）` : '') + ')');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
