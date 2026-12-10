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
  return { mjs: mjsMod.en, js: sandbox.window.AgentCSSLocales.en, mjsMod };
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
    console.log('  [OK]   locale-gate selftest passed (missing key & type mismatch caught)');
    process.exit(0);
  }

  const errs = [
    ...validateBundle(schema, mjs, 'locales/en.mjs'),
    ...validateBundle(schema, js, 'locales/en.js'),
  ];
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
  console.log(`  [OK]   locale-gate passed (${Object.keys(schema).length} sections, ${totalKeys} keys synced across types / en.mjs / en.js)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
