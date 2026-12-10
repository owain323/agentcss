#!/usr/bin/env node
/* LAYER: static */
/* ============================================================================
 * lifecycle-gate.js — docs/FRAMEWORKS.md 里「卸载该调哪个」那张表，必须与源码一致
 *
 * 为什么要有：这张表是给框架使用者的**操作指令**。写错一行的后果不是「文档有误」，而是
 * 使用者在卸载时调一个不存在的方法（抛错），或者漏调一个必须调的（document 级监听越挂越多）。
 * 起草这张表时，仅靠 grep 命中 `destroy` 就写错过两处：
 *   · Tabs 的那处 `destroy` 是内联进来的 roving 核，**不是**公开方法；
 *   · Overlay / Drawer 返回的是 `{ el, close }`，没有 destroy。
 * ⇒ 逐行对源码断言，且每类各配一条反向控制。
 *
 * 🔴 0.29.1 的更正（这条很重要，因为它说明**门禁也会跟着错一起变绿**）
 *   起草时"Tabs / Accordion 没有公开 destroy"是**当时为真**的事实，于是 ③ 写成
 *   「断言 Tabs 没有公开 destroy」。后来给这两个组件补上 `destroy()` 之后，
 *   同一条断言就从"守着一致性"变成"守着过期的记忆"——门禁红，而它红得没错：
 *   真的该改的是**文档与判据**，不是把源码退回去。
 *   ⇒ 现在 ①b（说没有的必须真没有）+ ①c（构造形态必须挂在原型上）双向对称，
 *     再加 ⑥（四类分类必须覆盖源码里每一个组件）—— 光有"一致"不够，还要"不漏"。
 *
 * ⚠️ 诚实的边界：这里判的是**源码形状**（有没有公开成员、监听挂在哪），不是运行时行为。
 *    运行时那一半由 `05-audit/framework-mount-smoke.js` 在真浏览器里量（含 tabs/accordion
 *    卸载后监听归零）。两道判据回答的是两个不同问题，谁也替不了谁。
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
  /* ⚠️ 这里原本把引号写成 \x27 \x22，为的是躲开 `gate-verdict-gate.py`
     那个不认正则字面量的状态机剥离器 —— 那条"约定"在 0.29.1 被删掉了：
     剥离器本身修好了（它曾经把带引号正则之后的整份源码吃掉，
     `run-gates-rev` 因此被误判成"不可能退出非 0"）。
     能写普通引号就写普通引号：**绕开量具的洞不是正确做法**，
     而且洞在原地时谁也不知道下一个踩进去的是哪个文件。 */
  const re = /\b(document|window)\.addEventListener\(\s*['"]([\w-]+)['"]/g;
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
  const noDestroy = rowNames('DateRange');
  expect(withDestroy.length >= 12 && noDestroy.length >= 1,
    '表里读到了两组名单（destroy 组 ' + withDestroy.length + ' 个 · 无 destroy 组 ' + noDestroy.join('/') + '）',
    JSON.stringify({ withDestroy, noDestroy }));

  /* ① destroy 组：源码里确有公开 destroy */
  const noPublic = withDestroy.filter((g) => !SRC[g] || !hasDestroy(code(SRC[g])));
  expect(noPublic.length === 0, '① 文档说有 destroy() 的，源码里都有公开的 destroy', noPublic.join(', '));

  /* ①b 无 destroy 组：源码里**确实没有**公开 destroy。
     这一条是 0.29.1 新增的 —— 原来的 ③ 只断言「Tabs 没有公开 destroy」，
     那是起草时的手抄事实；给 Tabs / Accordion 补上 destroy() 之后，
     那条断言就从「守着一致性」变成「守着过期的记忆」，只能反着立。
     现在判的是**两个方向的对称性**：说没有的必须真没有，说有的必须真有。 */
  const phantom = noDestroy.filter((g) => !SRC[g] || hasDestroy(code(SRC[g])));
  expect(phantom.length === 0,
    '①b 文档说「没有 destroy」的，源码里确实没有公开的 destroy', phantom.join(', '));

  /* ①c 构造形态（`new X(el)`）的组件：destroy 必须挂在**自己的原型**上。
     文件里"有一个 `destroy: function`"不算数 —— Tabs 的内联 roving 核里就有这种
     对象成员，`hasDestroy()` 分不开它和公开 API。这正是本文件头写下的那条边界，
     在这里把它变成一条可判的断言，而不是留在注释里。 */
  const constructShaped = ['Tabs', 'Accordion'];
  const notProto = constructShaped.filter((g) => !new RegExp(g + '\\.prototype\\.destroy\\s*=').test(code(SRC[g])));
  expect(notProto.length === 0,
    '①c 构造形态的 ' + constructShaped.join(' / ') + ' 把 destroy 挂在**原型**上（不是内联核的对象成员）',
    notProto.join(', '));

  /* ② destroy 组里挂了 document 级监听的，才是「必须卸」的理由；至少多数要成立，防止表被写成一刀切 */
  const needful = withDestroy.filter((g) => globalListeners(code(SRC[g])).length > 0);
  expect(needful.length >= 5, '② 其中 ' + needful.length + ' 个确实挂了 document/window 级监听（必须卸载的理由成立）',
    '只有 ' + needful.join(','));

  /* ③ 无 destroy 组在 document 上只剩 DOMContentLoaded —— 「随元素回收」这句话的前提 */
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

  /* ⑥ 分类完整性：SRC 里每一个组件都必须被文档的四类之一认领，一个不漏、一个不多。
     🔴 为什么要有这一条
       上面 ①②③ 只对「文档列出来的名字」负责 —— 文档**整行删掉**某个组件，
       所有判据依然全绿（没有任何主张被违反，因为主张消失了）。
       这不是假设：0.29.1 起草时 Tabs / Accordion 正是在两行之间"无人认领"，
       而门禁只报了"源码里没有 destroy"，说不出"这两个名字根本没被分类"。
       ⇒ 判据必须同时看**覆盖**，不能只看**一致**。 */
  const claimed = new Set(withDestroy.concat(noDestroy,
    ['Tooltip', 'Overlay', 'Drawer']));
  const missing = Object.keys(SRC).filter((g) => !claimed.has(g));
  const extra = [...claimed].filter((g) => !SRC[g]);
  expect(missing.length === 0 && extra.length === 0,
    '⑥ 文档四类分类覆盖源码全部 ' + Object.keys(SRC).length + ' 个组件（漏 ' + missing.length + ' / 多 ' + extra.length + '）',
    JSON.stringify({ 未分类: missing, 源码里没有的: extra }));

  /* ⑤ 反向控制：判据函数必须能分得出「有」和「没有」，否则上面全绿没有意义 */
  expect(hasDestroy('X.prototype.destroy = function(){}') && hasDestroy('return { destroy: function () {} }')
      && !hasDestroy('/* destroy */ var a = 1;'.replace(/\/\*[\s\S]*?\*\//g, '')),
    '⑤ 反向控制：hasDestroy 认原型方法与对象成员，不认注释');
  expect(globalListeners("document.addEventListener('click', f)").length === 1
      && globalListeners("document.addEventListener('DOMContentLoaded', f)").length === 0
      && globalListeners("el.addEventListener('click', f)").length === 0,
    '⑤ 反向控制：globalListeners 只数 document/window 上、非 DOMContentLoaded 的监听');
  /* 反向控制 ③：把真的 Tabs 源码里的 destroy 摘掉 —— ①b / ① 的判据必须翻转。
     喂手搓字符串只能证明函数"会返回 false"，证明不了它在**真文件**上是在量。 */
  /* 反向控制 ①b：把 **Accordion** 源码里的原型 destroy 摘掉 —— 判据必须翻转。
     为什么不拿 Tabs 做这件事：Tabs 文件里还有一处内联核的 `destroy: function`
     对象成员，摘掉原型方法后 `hasDestroy()` 仍然为真。**这本身就是一条证据**——
     它说明 `hasDestroy()` 判"有没有某个公开形状"，判不了"是不是公开的那个"，
     所以 ①c 才必须单独存在。反向控制必须挑一个"公开 destroy 是文件里唯一一处"
     的样本，否则它证明不了任何事。 */
  const acc = code(SRC.Accordion);
  /* 收尾是缩进的 `  };`，不是顶格 `};` —— 第一版写成 `\n\};` 摘不掉，控制恒红。 */
  const accStripped = acc.replace(/\n\s*Accordion\.prototype\.destroy\s*=[\s\S]*?\n\s*\};/, '');
  expect(hasDestroy(acc) && !hasDestroy(accStripped) && accStripped.length < acc.length,
    '⑤ 反向控制：摘掉 Accordion 源码里的 destroy，hasDestroy 从 true 翻成 false（证明它在真文件上是在量）');
  /* 反向控制 ⑥：把 Tabs 从两行名单里都拿走 —— 覆盖判据必须报「漏 1」 */
  const claimedMinus = new Set(withDestroy.concat(noDestroy, ['Tooltip', 'Overlay', 'Drawer']));
  claimedMinus.delete('Tabs');
  expect(Object.keys(SRC).filter((g) => !claimedMinus.has(g)).join() === 'Tabs',
    '⑤ 反向控制：把 Tabs 从分类里拿走，⑥ 的覆盖判据会报出它');

  console.log('\n  ' + passes + ' 项通过 · ' + fails + ' 项失败\n');
  process.exit(fails ? 1 : 0);
})();
