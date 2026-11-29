#!/usr/bin/env node
/* LAYER: static */
/* ============================================================================
 * lifecycle-gate.js — docs/FRAMEWORKS.md 里「卸载该调哪个」那张表，必须与源码一致
 *
 * 为什么要有：这张表是给框架使用者的**操作指令**。写错一行的后果不是「文档有误」，而是
 * 使用者在卸载时调一个不存在的方法（抛错），或者漏调一个必须调的（document 级监听越挂越多）。
 * 起草这张表时，仅靠 grep 命中 `destroy` 就写错过两处：
 *   · Tabs 的 `destroy` 是内联进来的 roving 核，**不是**公开方法；
 *   · Overlay / Drawer 返回的是 `{ el, close }`，没有 destroy。
 * ⇒ 逐行对源码断言，且每类各配一条反向控制。
 *
 * ⚠️ 诚实的边界：这里判的是**源码形状**（有没有公开成员、监听挂在哪），不是运行时行为。
 *    ① 对 destroy 组只能证明「文件里有一个公开形状的 destroy」，分不开它是不是内联核的那个
 *    （Tabs 正是这种情况，所以 Tabs 单列了一条反向断言）。destroy 组每一行起草时都对着
 *    源码行号人工核过一遍实例返回值；以后增删这一组，必须重新核，不能只看这道门禁绿。
 * ============================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.dirname(__dirname);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passes = 0, fails = 0;
function expect(cond, name, detail) {
  if (cond) { passes++; console.log('  [OK]   ' + name); }
  else { fails++; console.log('  [FAIL] ' + name + '\n         ' + String(detail || '')); }
}

const SRC = {
  Select: '02-primitives/select/select.js',
  Combobox: '02-primitives/combobox/combobox.js',
  Dropdown: '03-patterns/dropdown/dropdown.js',
  Tree: '03-patterns/tree/tree.js',
  Popover: '02-primitives/popover/popover.js',
  Pagination: '03-patterns/pagination/pagination.js',
  Nav: '03-patterns/nav/nav.js',
  Upload: '02-primitives/upload/upload.js',
  ShellNav: '04-recipes/app-shell/shell-nav.js',
  FormValidation: '03-patterns/form-validation/form-validation.js',
  Tooltip: '03-patterns/tooltip/tooltip.js',
  Tabs: '03-patterns/tabs/tabs.js',
  Accordion: '03-patterns/accordion/accordion.js',
  DateRange: '02-primitives/date-range/date-range.js',
  Overlay: '03-patterns/overlay/overlay.js',
  Drawer: '03-patterns/drawer/drawer.js'
};

/* 去注释后再判：注释里写「destroy」不算公开成员 */
function code(rel) {
  return read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/* 有公开 destroy：原型方法，或 create/构造返回的对象里的 `destroy:` 成员 */
function hasDestroy(src) {
  return /\.prototype\.destroy\s*=/.test(src) || /\bdestroy\s*:\s*(function|destroy)\b/.test(src);
}
/* document / window 上挂的监听里，除 DOMContentLoaded 之外还有没有别的 */
function globalListeners(src) {
  const out = [];
  /* 引号写成 \x27 \x22：本库的门禁检测器按字符串状态机剥源码，不认正则字面量里的引号 */
  const re = /\b(document|window)\.addEventListener\(\s*[\x27\x22]([\w-]+)[\x27\x22]/g;
  let m;
  while ((m = re.exec(src))) if (m[2] !== 'DOMContentLoaded') out.push(m[1] + ':' + m[2]);
  return out;
}

(function main() {
  console.log('  === lifecycle 门禁（docs/FRAMEWORKS.md 的卸载表）===\n');
  const doc = read('docs/FRAMEWORKS.md');

  /* 文档里的三组名单直接从表里读，不在这里再抄一份 */
  function rowNames(startsWith) {
    const BT = String.fromCharCode(96);   /* 反引号：同上，不写在正则字面量里 */
    const line = doc.split('\n').find((l) => l.indexOf('| ' + BT + startsWith) === 0);
    return line ? (line.split('|')[1].match(/\x60([A-Za-z]+)\x60/g) || []).map((s) => s.split(BT).join('')) : [];
  }
  const withDestroy = rowNames('Select');
  const noDestroy = rowNames('Tabs');
  expect(withDestroy.length >= 8 && noDestroy.join() === 'Tabs,Accordion,DateRange',
    '表里读到了两组名单（destroy 组 ' + withDestroy.length + ' 个 · 无 destroy 组 ' + noDestroy.join('/') + '）',
    JSON.stringify({ withDestroy, noDestroy }));

  /* ① destroy 组：源码里确有公开 destroy */
  const noPublic = withDestroy.filter((g) => !SRC[g] || !hasDestroy(code(SRC[g])));
  expect(noPublic.length === 0, '① 文档说有 destroy() 的，源码里都有公开的 destroy', noPublic.join(', '));

  /* ② destroy 组里挂了 document 级监听的，才是「必须卸」的理由；至少多数要成立，防止表被写成一刀切 */
  const needful = withDestroy.filter((g) => globalListeners(code(SRC[g])).length > 0);
  expect(needful.length >= 5, '② 其中 ' + needful.length + ' 个确实挂了 document/window 级监听（必须卸载的理由成立）',
    '只有 ' + needful.join(','));

  /* ③ 无 destroy 组：Tabs 没有公开的 destroy（内联核那个不算）；全组 document 上只剩 DOMContentLoaded */
  const tabs = code(SRC.Tabs);
  expect(!/Tabs\.prototype\.destroy\s*=/.test(tabs), '③ Tabs 没有公开的 destroy（表里写的是「没有」）');
  const acc = code(SRC.Accordion), dr = code(SRC.DateRange);
  expect(!hasDestroy(acc) && !hasDestroy(dr), '③ Accordion / DateRange 源码里根本没有 destroy');
  const leaky = noDestroy.filter((g) => globalListeners(code(SRC[g])).length > 0);
  expect(leaky.length === 0, '③ 无 destroy 组在 document/window 上只有 DOMContentLoaded（不挂别的监听）⇒ 随元素回收的说法成立',
    leaky.map((g) => g + ' → ' + globalListeners(code(SRC[g])).join(',')).join('\n'));

  /* ④ Tooltip：静态 detach；Overlay / Drawer：返回 { el, close }、没有 destroy */
  expect(/\bdetach\s*[:=]/.test(code(SRC.Tooltip)), '④ Tooltip 有静态 detach');
  const ov = code(SRC.Overlay), dw = code(SRC.Drawer);
  expect(/return \{ el: \w+, close: close \}/.test(ov) && /return \{ el: \w+, close: close \}/.test(dw),
    '④ Overlay / Drawer 的句柄是 { el, close }');
  expect(/global\.Overlay\s*=\s*\{\s*toast: toast, dialog: dialog\s*\}/.test(ov) && /global\.Drawer\s*=\s*\{[^}]*open: open/.test(dw)
      && !/global\.(Overlay|Drawer)\s*=\s*\{[^}]*destroy/.test(ov + dw),
    '④ Overlay / Drawer 全局对象上没有 destroy');

  /* ⑤ 反向控制：判据函数必须能分得出「有」和「没有」，否则上面全绿没有意义 */
  expect(hasDestroy('X.prototype.destroy = function(){}') && hasDestroy('return { destroy: function () {} }')
      && !hasDestroy('/* destroy */ var a = 1;'.replace(/\/\*[\s\S]*?\*\//g, '')),
    '⑤ 反向控制：hasDestroy 认原型方法与对象成员，不认注释');
  expect(globalListeners("document.addEventListener('click', f)").length === 1
      && globalListeners("document.addEventListener('DOMContentLoaded', f)").length === 0
      && globalListeners("el.addEventListener('click', f)").length === 0,
    '⑤ 反向控制：globalListeners 只数 document/window 上、非 DOMContentLoaded 的监听');
  /* 把 Tabs 的 destroy 假装成公开的：判据 ③ 必须能抓到 */
  expect(/Tabs\.prototype\.destroy\s*=/.test(tabs + '\nTabs.prototype.destroy = function () {};'),
    '⑤ 反向控制：给 Tabs 补一个公开 destroy，③ 的判据会命中');

  console.log('\n  ' + passes + ' 项通过 · ' + fails + ' 项失败\n');
  process.exit(fails ? 1 : 0);
})();
