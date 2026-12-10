#!/usr/bin/env node
/* LAYER: component */
/* ============================================================================
 * framework-mount-smoke.js — 真浏览器里实测 pure ESM + mount() + 英文文案包完整生命周期
 *
 * 模拟 React/Vue 的 useEffect / onMounted 挂载与卸载循环：
 *   1. 通过原生 <script type="module"> 导入 pure/index.mjs + runtime/mount.mjs + locales/en.mjs
 *   2. 断言 window 上零全局泄漏（window.Select / window.Tabs / window.Tooltip 均为 undefined）
 *   3. 启用 setLocale(en) 后 mount()，验证交互与英文文案生效
 *   4. destroy() 卸载 → 再次调用 destroy()（幂等）→ 再次 mount() 重挂 → 再次 destroy()
 *   5. 断言全过程零 pageerror / 零 console.error
 *
 * ============================================================================
 * 🔴 0.29.1 重写：这道门禁以前**根本不会红**
 * ----------------------------------------------------------------------------
 *  原判据只有四条：无 pageerror、无全局泄漏、@layer 生效、文案正确。
 *  它**从没检查 destroy() 到底清了什么** —— 只检查"调用它不抛错"。
 *  于是下面这些情况全部是绿的：
 *
 *    · `Tabs` / `Accordion` **没有 destroy 方法** ⇒ mount 的 teardown 恒空转；
 *    · `Toc.init()` 返回的是**清理函数**，mount 把它当实例丢了 ⇒ window 上
 *      常驻 scroll / resize / hashchange 三个监听；
 *    · `Popover.destroy()` 把用户的**触发器节点从文档里删掉**（anchor 包了它）；
 *    · 顶层 toast 的 live region 建了就永不摘；
 *    · `flDismissable` 的 document 监听在 destroy 之后仍挂着。
 *
 *  实测判据：把这些加起来，`mount→destroy` 一轮之后 `listenerNet` 最多 +6、
 *  `bodyChildNet` +1。这些数字原先一个都没被断言过。
 *
 * ============================================================================
 * 现在断言什么（每个用例三件事，缺一不可）
 * ----------------------------------------------------------------------------
 *  ① 真的绑上了（exercise）—— 挂载后必须有可观测的活动证据：
 *     监听器净增 ≥ N，或宿主/body 真的多出节点。**这一条是防假绿的关键**：
 *     0.29.0 复审时我用一个缺 `.accordion__item` 的夹具测 accordion，
 *     它 early-return 根本没绑，`0 残留` 被我当成"干净"——那是一次假绿。
 *     夹具绑不上，就必须红，不能算过。
 *  ② 卸载真的清了（residue）—— 在**宿主还在文档里**时读数，逐项必须归零：
 *     · document / window / body / documentElement 上的监听净额
 *     · **仍连在文档中的**元素上的监听净额
 *     · 未清的定时器
 *     · body / documentElement 的子节点净额、body 的 class 与 style
 *     判据只认"已脱离文档"的残留为可接受（节点不可达，随节点回收）——
 *     所以读数必须在摘掉夹具**之前**，否则会把自己的拆卸算成清理。
 *  ③ 卸载可重复（remount）—— tabs / accordion 销毁后再 mount，
 *     必须重新绑上**同样数量**的监听：0 说明守卫吐回了已销毁的实例，
 *     >N 说明监听叠了份。这条守着"构造器自己打幂等标记"那处修复。
 *
 * ============================================================================
 * 反向控制（--selftest）
 * ----------------------------------------------------------------------------
 *  `--selftest` 不用合成对象测比较器（0.29.0 就是这么做的，它只能证明
 *  "比较器会报错"，证明不了"量具在量"）。它真的起浏览器，喂**改坏的 mount**：
 *
 *    变异 A：`teardown();` 整行抹掉（所有 destroy 变空转）⇒ 必须红
 *    变异 B：只把 `case 'construct'` 的 teardown 变空转 ⇒ tabs/accordion 必须红，
 *            而 select（create 分支）**必须仍然是绿的** —— 证明报错是按组件分的，
 *            不是一个"反正红了"的全局开关。
 *
 *  两处变异都会先断言"替换确实改动了文本"：正则改不动就当场失败，
 *  否则反向控制会退化成"什么都没变异，然后很自然地绿了"。
 *
 * 用法：
 *   node 05-audit/framework-mount-smoke.js
 *   node 05-audit/framework-mount-smoke.js --selftest
 * ============================================================================ */
'use strict';

const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { withPage } = require('./browser');

const ROOT = path.dirname(__dirname);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

/* 页面里必须能拿到干净的导入基准；`__MOUNT_URL__` 由服务端按场景替换。 */
const HARNESS_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <link rel="stylesheet" href="/layered/01-tokens/tokens.css" />
  <link rel="stylesheet" href="/layered/02-primitives/button/button.css" />
  <link rel="stylesheet" href="/layered/02-primitives/select/select.css" />
  <link rel="stylesheet" href="/layered/02-primitives/popover/popover.css" />
  <link rel="stylesheet" href="/layered/02-primitives/upload/upload.css" />
  <link rel="stylesheet" href="/layered/03-patterns/tabs/tabs.css" />
  <link rel="stylesheet" href="/layered/03-patterns/tooltip/tooltip.css" />
  <link rel="stylesheet" href="/layered/03-patterns/drawer/drawer.css" />
  <style>
    /* Unlayered 0,1,0 selector MUST beat layered .btn.btn--primary (0,2,0) */
    .btn { background-color: rgb(12, 34, 56); }
  </style>
</head>
<body>
  <button id="layer-btn" class="btn btn--primary" type="button">Layer Test</button>
  <div id="sel-host" class="select">
    <button class="select__btn" data-select-btn type="button">
      <span class="select__value"></span>
      <span class="select__caret"></span>
    </button>
    <ul class="select__list" data-select-list hidden>
      <li class="select__opt" data-value="bj" role="option"><span class="select__check"></span><span class="select__opt-text">Beijing</span></li>
      <li class="select__opt" data-value="sh" role="option"><span class="select__check"></span><span class="select__opt-text">Shanghai</span></li>
    </ul>
  </div>
  <div id="tabs-host" class="tabs">
    <div class="tabs__list" role="tablist">
      <button class="tabs__tab" role="tab" aria-selected="true" aria-controls="p1" id="t1">Tab 1</button>
      <button class="tabs__tab" role="tab" aria-selected="false" aria-controls="p2" id="t2">Tab 2</button>
    </div>
    <div class="tabs__panel" role="tabpanel" id="p1" aria-labelledby="t1">Panel 1</div>
    <div class="tabs__panel" role="tabpanel" id="p2" aria-labelledby="t2" hidden>Panel 2</div>
  </div>
  <button id="tip-btn" data-tooltip="Hello tooltip">Hover me</button>
  <button id="pop-btn" type="button" data-popover="pop-panel">Open Popover</button>
  <div id="pop-panel" class="popover" hidden>Popover content</div>
  <div id="upload-host" class="upload">
    <input type="file" class="upload__input" />
    <ul class="upload__list"></ul>
  </div>
  <nav id="toc-host" class="toc"><a href="#toc-s1">S1</a></nav>
  <h2 id="toc-s1">Section one</h2>

  <script type="module">
    import { mount } from '__MOUNT_URL__';
    import { en, setLocale } from '/locales/en.mjs';
    import * as Pure from '/pure/index.mjs';

    window.__hasPure = typeof Pure.Select === 'object' || typeof Pure.Select === 'function';

    /* ================================================================
     * 量具：登记「谁在哪儿挂了什么」，以便 destroy 之后逐项对账。
     * ----------------------------------------------------------------
     * 🔴 用 WeakMap 记身份，**不往被观测对象上写字段** ——
     *    否则量具自己就制造了残留（而且 window 上写字段会撞上全局泄漏断言）。
     * ================================================================ */
    const state = (() => {
      const tIds = new WeakMap();
      const fIds = new WeakMap();
      let tn = 0, fn = 0;
      const tid = (t) => { if (!tIds.has(t)) tIds.set(t, ++tn); return tIds.get(t); };
      const fid = (f) => {
        if (f && (typeof f === 'function' || typeof f === 'object')) {
          if (!fIds.has(f)) fIds.set(f, ++fn);
          return fIds.get(f);
        }
        return 'prim:' + String(f);
      };

      const reg = new Map();              /* key -> { target, type } */
      const live = new Set();             /* 未清的定时器 id */
      const origAdd = EventTarget.prototype.addEventListener;
      const origRem = EventTarget.prototype.removeEventListener;
      const origSetTimeout = window.setTimeout;
      const origClearTimeout = window.clearTimeout;
      const origSetInterval = window.setInterval;
      const origClearInterval = window.clearInterval;
      let installed = false;

      /* 🔴 替换函数必须是**无 prototype** 的形态（对象字面量里的方法），
         不能写成普通 function 声明。
         原因在 pure/*.mjs 的 Proxy 前言里：
             "return typeof v === 'function' && !v.prototype ? v.bind(t) : v;"
         它靠 !v.prototype 判断"这是原生的、需要一个合法 receiver"。
         普通函数声明**带 prototype** ⇒ 被判成"不需要 bind" ⇒ 调用时
         this 是那个 Proxy ⇒ 原生 addEventListener 的 brand check 失败：
         TypeError: Illegal invocation。
         实测：toc 就是第一个受害者（它用 window.addEventListener），
         而这是**量具的错**，不是库的错 —— 真实页面里 proxy 会正常 bind。
         ⚠️ 顺带记一条真实风险：任何第三方库（Sentry 之类）只要 monkey-patch
            addEventListener，就会因为这个启发式把 pure 组件弄崩。
         这里用对象方法规避：它们没有 prototype。 */
      const patch = {
        addEventListener(type, fn, opt) {
          origAdd.call(this, type, fn, opt);
          if (fn) reg.set(tid(this) + '|' + type + '|' + fid(fn), { target: this, type: type });
        },
        removeEventListener(type, fn, opt) {
          origRem.call(this, type, fn, opt);
          if (fn) reg.delete(tid(this) + '|' + type + '|' + fid(fn));
        },
        setTimeout(f, ms) {
          const id = origSetTimeout.call(window, function () { live.delete('T' + id); try { f.apply(this, arguments); } catch (e) { /* 见页面错误断言 */ } }, ms);
          live.add('T' + id); return id;
        },
        clearTimeout(id) { live.delete('T' + id); return origClearTimeout.call(window, id); },
        setInterval(f, ms) { const id = origSetInterval.call(window, f, ms); live.add('I' + id); return id; },
        clearInterval(id) { live.delete('I' + id); return origClearInterval.call(window, id); },
      };

      function install() {
        if (installed) return;
        installed = true;
        EventTarget.prototype.addEventListener = patch.addEventListener;
        EventTarget.prototype.removeEventListener = patch.removeEventListener;
        window.setTimeout = patch.setTimeout;
        window.clearTimeout = patch.clearTimeout;
        window.setInterval = patch.setInterval;
        window.clearInterval = patch.clearInterval;
      }

      const SHARED = (t) => t === document || t === window || t === document.body || t === document.documentElement;
      const bodyIds = () => Array.prototype.map.call(document.body.children,
        (n) => (n.id || n.tagName) + (n.className && typeof n.className === 'string' ? '.' + n.className.split(' ')[0] : ''));
      const label = (t) => {
        if (t === document) return 'document';
        if (t === window) return 'window';
        if (t === document.body) return 'body';
        if (t === document.documentElement) return 'html';
        if (t && t.nodeType === 1) return (t.isConnected ? 'connected:' : 'detached:') + (t.id || t.className || t.tagName);
        return 'other';
      };

      function snap() {
        let shared = 0, connected = 0, detached = 0;
        const survivors = [];
        reg.forEach((v) => {
          const t = v.target;
          let bucket;
          if (SHARED(t)) { bucket = 'shared'; shared++; }
          else if (t && t.nodeType === 1) {
            if (t.isConnected) { bucket = 'connected'; connected++; } else { bucket = 'detached'; detached++; }
          } else { bucket = 'shared'; shared++; }   /* 非元素的常驻 target 一律按"永远活着"算 */
          if (bucket !== 'detached' && survivors.length < 12) survivors.push(label(t) + ' ' + v.type);
        });
        return {
          shared, connected, detached,
          survivors,
          timers: live.size,
          bodyChildren: document.body.children.length,
          docChildren: document.documentElement.children.length,
          bodyClass: document.body.className,
          bodyStyle: document.body.getAttribute('style') || '',
        };
      }

      return { install, snap, bodyIds };
    })();

    /* ================================================================
     * 夹具：每个组件都用**能让它真绑上**的标记。
     * ⚠️ accordion 必须有 .accordion__item —— 缺了它构造器 early-return，
     *    于是"0 残留"是假绿（0.29.0 复审我正是这么被骗的）。
     * ================================================================ */
    const FIXTURES = {
      select: () => '<div class="select">'
        + '<button class="select__btn" data-select-btn type="button"><span class="select__value"></span><span class="select__caret"></span></button>'
        + '<ul class="select__list" data-select-list hidden>'
        + '<li class="select__opt" data-value="bj" role="option"><span class="select__opt-text">Beijing</span></li></ul></div>',
      tabs: () => '<div class="tabs">'
        + '<div class="tabs__list" role="tablist">'
        + '<button class="tabs__tab" role="tab" aria-selected="true" aria-controls="lp1" id="lt1">A</button>'
        + '<button class="tabs__tab" role="tab" aria-selected="false" aria-controls="lp2" id="lt2">B</button></div>'
        + '<div class="tabs__panel" role="tabpanel" id="lp1" aria-labelledby="lt1">A</div>'
        + '<div class="tabs__panel" role="tabpanel" id="lp2" aria-labelledby="lt2" hidden>B</div></div>',
      tooltip: () => '<button type="button" data-tooltip="Hello tooltip">Hover me</button>',
      popover: () => '<button type="button" data-popover="lp-menu">Pop</button>',
      upload: () => '<div class="upload"><input type="file" class="upload__input" /><ul class="upload__list"></ul></div>',
      toc: () => '<div><nav class="toc"><a href="#lt-s1">S1</a></nav><h2 id="lt-s1">Section</h2></div>',
      accordion: () => '<div class="accordion" data-accordion>'
        + '<div class="accordion__item">'
        + '<h3 class="accordion__heading"><button class="accordion__trigger" aria-expanded="true">'
        + '<span class="accordion__label">A</span><span class="accordion__marker" aria-hidden="true"></span></button></h3>'
        + '<div class="accordion__panel"><div class="accordion__panel-inner"><p>x</p></div></div>'
        + '</div></div>',
      reveal: () => '<div data-reveal>reveal me</div>',
      drawer: () => '',
      'overlay-toast': () => '',
      'overlay-dialog': () => '',
    };

    /* minListeners / minBody：**绑上了的证据**。0 表示该组件本来就不挂监听
       （drawer / overlay-* 用 DOM 节点作证据），此时 minBody 必须 ≥1。 */
    const CASES = [
      { name: 'select', host: true, opts: { label: 'City' }, settle: 30, minListeners: 2, remount: false },
      { name: 'tabs', host: true, settle: 30, minListeners: 3, remount: true },
      { name: 'tooltip', host: true, settle: 30, minListeners: 1 },
      { name: 'popover', host: true, settle: 30, minListeners: 1 },
      { name: 'upload', host: true, settle: 30, minListeners: 1 },
      { name: 'toc', host: true, settle: 60, minListeners: 3 },
      { name: 'accordion', host: true, settle: 30, minListeners: 1, remount: true },
      { name: 'reveal', host: true, settle: 30, minListeners: 0, evidence: 'html-reveal-ready' },
      { name: 'drawer', host: false, opts: { title: 'Settings', text: 'Body' }, settle: 460, minListeners: 0, minBody: 1 },
      { name: 'overlay-toast', host: false, opts: { title: 'T', desc: 'D' }, settle: 340, minListeners: 0, minBody: 1 },
      { name: 'overlay-dialog', host: false, opts: { title: 'T', text: 'D' }, settle: 460, minListeners: 0, minBody: 1 },
    ];

    window.__runSmoke = async () => {
      /* ---- 既有行为断言（保持原样，别退化成只有残留断言） ---- */
      const leaks = ['Select', 'Tabs', 'Tooltip', 'Drawer', 'Combobox', 'Popover', 'Upload', 'Reveal', 'Toc']
        .filter((k) => k in window);
      const layerBg = getComputedStyle(document.getElementById('layer-btn')).backgroundColor;
      setLocale(en);

      const selHost = document.getElementById('sel-host');
      const hSel1 = mount('select', selHost, { label: 'City' });
      const placeholderText = selHost.querySelector('[data-select-list]')?.getAttribute('aria-label') || selHost.textContent || '';
      hSel1.destroy();
      hSel1.destroy();                      /* 幂等 */
      const hSel2 = mount('select', selHost, { label: 'City' });
      hSel2.destroy();

      const tabsHost = document.getElementById('tabs-host');
      const hTabs = mount('tabs', tabsHost);
      document.getElementById('t2').click();
      const tab2Selected = document.getElementById('t2').getAttribute('aria-selected');
      hTabs.destroy();
      hTabs.destroy();

      const hTip = mount('tooltip', document.getElementById('tip-btn'));
      hTip.destroy();

      const hDrawer = mount('drawer', null, { title: 'Settings', text: 'Body' });
      const drawerCloseLabel = document.querySelector('.drawer__close')?.getAttribute('aria-label') || '';
      hDrawer.destroy();

      /* 触发器必须活下来（0.29.1：popover.destroy 曾把用户按钮从文档里删掉） */
      const popBtn = document.getElementById('pop-btn');
      const hPop = mount('popover', popBtn, { content: 'Hi' });
      hPop.destroy();
      const popoverTriggerSurvives = !!document.getElementById('pop-btn') && document.contains(popBtn);

      const hUpload = mount('upload', document.getElementById('upload-host'));
      hUpload.destroy();
      const hReveal = mount('reveal', null);
      hReveal.destroy();
      const hToc = mount('toc', document.getElementById('toc-host'));
      hToc.destroy();

      setLocale(null);

      /* 🔴 先等行为断言那一轮**彻底收尾**（0.29.1）。
         行为断言里开了一个 drawer，它的移除是 setTimeout(remove, 320) 延迟的。
         不等的话，那个定时器会在下面某个用例的读数窗口里开火 ⇒
         该用例凭空多出 bodyNet: -1，而错在被测组件头上是冤枉的。
         实测：正是这一条让 drawer 用例报 body 子节点 净额 -1，
         而我一开始差点把它记成"drawer 的销毁不干净"。 */
      await new Promise((r) => setTimeout(r, 450));

      /* ---- 生命周期对账 ---- */
      state.install();
      const baseline = state.snap();
      const cases = {};

      for (const c of CASES) {
        const box = document.createElement('div');
        box.className = 'lifecycle-box';
        box.innerHTML = FIXTURES[c.name]();
        document.body.appendChild(box);
        const host = c.host ? box.firstElementChild : null;

        const a = state.snap();
        const bodyIdsBefore = state.bodyIds();
        let err = null, mounted = null, firstAdded = 0, remountAdded = null, evidence = null;
        try {
          const h = mount(c.name, host, c.opts);
          mounted = state.snap();
          firstAdded = mounted.shared + mounted.connected - (a.shared + a.connected);
          /* 绑上了的证据：监听净增数，或某个标记属性 */
          if (c.evidence) {
            /* reveal 把标记打在 **documentElement** 上（enable() 里
               root.setAttribute('data-reveal-ready','')，root = <html>），
               不是打在 [data-reveal] 元素上 —— 别去夹具里找。 */
            evidence = c.evidence === 'html-reveal-ready'
              ? document.documentElement.hasAttribute('data-reveal-ready')
              : !!box.querySelector(c.evidence);
          }
          h.destroy();
          h.destroy();                      /* 幂等：第二次必须无害 */

          if (c.remount) {
            const b1 = state.snap();
            const h2 = mount(c.name, host, c.opts);
            const b2 = state.snap();
            remountAdded = b2.shared + b2.connected - (b1.shared + b1.connected);
            h2.destroy();
          }
        } catch (e) { err = String((e && e.stack) || (e && e.message) || e); }

        /* 等延迟清理（drawer 320ms / toast 220ms）跑完 —— **在摘夹具之前** */
        await new Promise((r) => setTimeout(r, c.settle));
        const settled = state.snap();

        cases[c.name] = {
          err,
          /* 🔴 门槛必须跟着报告一起回来。忘了带的话 validateReport 读到 undefined
             ⇒ "listeners >= 0" 恒真 ⇒ ①"真的绑上了吗"这一条**永远绿**，
             等于把防假绿的判据自己拆了。 */
          minListeners: c.minListeners || 0,
          minBody: c.minBody || 0,
          mounted: { listenerNet: mounted ? mounted.shared + mounted.connected - (a.shared + a.connected) : null,
                     bodyNet: mounted ? mounted.bodyChildren - a.bodyChildren : null },
          firstAdded,
          remountAdded,
          evidenceOk: c.evidence ? evidence : null,
          bodyIdsBefore,
          bodyIdsAfter: state.bodyIds(),
          settled: {
            sharedNet: settled.shared - a.shared,
            connectedNet: settled.connected - a.connected,
            timerNet: settled.timers - a.timers,
            bodyNet: settled.bodyChildren - a.bodyChildren,
            docNet: settled.docChildren - a.docChildren,
            bodyClassSame: settled.bodyClass === a.bodyClass,
            bodyStyleSame: settled.bodyStyle === a.bodyStyle,
            survivors: settled.survivors.filter((s) => !s.startsWith('detached:')),
          },
        };

        /* 摘夹具放在**读数之后**：提前摘会把这些监听变成 detached，等于自己放水 */
        box.remove();
      }

      await new Promise((r) => setTimeout(r, 60));
      const finalSnap = state.snap();
      const accumulation = {
        sharedNet: finalSnap.shared - baseline.shared,
        connectedNet: finalSnap.connected - baseline.connected,
        timerNet: finalSnap.timers - baseline.timers,
        bodyNet: finalSnap.bodyChildren - baseline.bodyChildren,
        docNet: finalSnap.docChildren - baseline.docChildren,
        bodyClassSame: finalSnap.bodyClass === baseline.bodyClass,
        bodyStyleSame: finalSnap.bodyStyle === baseline.bodyStyle,
      };

      return { leaks, layerBg, placeholderText, tab2Selected, drawerCloseLabel, popoverTriggerSurvives, cases, accumulation };
    };
  </script>
</body>
</html>`;

/* ============================================================================
 * 变异：真的把 mount 改坏。改不动就当场失败（不能悄悄退回"没变异"）
 * ========================================================================== */
function buildMutants() {
  const src = fs.readFileSync(path.join(ROOT, 'runtime', 'mount.mjs'), 'utf8');

  const A = src.replace(/^\s*teardown\(\);\s*$/m, '      /* MUTANT A: teardown() removed */');
  assert.notEqual(A, src, '变异 A 没生效：找不到 `teardown();` 这一行 —— 反向控制会退化成没变异');

  const B = src.replace(
    /(case 'construct':\s*\n\s*instance = new Comp\(el, merged\);\s*\n)(\s*teardown = \(\) => \{[^}]*\};)/,
    '$1        /* MUTANT B */ teardown = () => {};'
  );
  assert.notEqual(B, src, '变异 B 没生效：找不到 construct 分支的 teardown 赋值 —— 反向控制会退化成没变异');

  return { A, B };
}

function startServer(mutants) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/__smoke.html') {
        const q = new URL(req.url, 'http://x');
        const mu = q.searchParams.get('mount') || '/runtime/mount.mjs';
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        res.end(HARNESS_HTML.replace('__MOUNT_URL__', mu));
        return;
      }
      /* 变异副本挂在根下一层，`../pure/index.mjs` 才能解析到 /pure/ */
      if (urlPath === '/__mut-a/mount.mjs' || urlPath === '/__mut-b/mount.mjs') {
        const body = urlPath.includes('mut-a') ? mutants.A : mutants.B;
        res.writeHead(200, { 'Content-Type': MIME['.mjs'] });
        res.end(body);
        return;
      }
      const fp = path.join(ROOT, urlPath.replace(/^\/+/, ''));
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fp);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ server: srv, base: `http://127.0.0.1:${addr.port}` });
    });
  });
}

/* ============================================================================
 * 判据
 * ========================================================================== */
function validateReport(rep, errors) {
  const problems = [];
  if (errors.length) problems.push('page errors: ' + errors.join('; '));
  if (rep.leaks.length) problems.push('global leaks: ' + rep.leaks.join(', '));
  if (rep.layerBg !== 'rgb(12, 34, 56)') {
    problems.push('@layer cascade failed: unlayered .btn did not beat layered .btn.btn--primary, got ' + rep.layerBg);
  }
  if (!rep.placeholderText) problems.push('Select mounted without label/text');
  if (rep.tab2Selected !== 'true') problems.push('tab2 click did not select tab2');
  if (rep.drawerCloseLabel !== 'Close') problems.push('English drawer close label mismatch: ' + rep.drawerCloseLabel);
  if (rep.popoverTriggerSurvives !== true) {
    problems.push('popover destroy 吃掉了触发器：destroy() 之后 document 里已找不到它（0.29.1 修过的回归）');
  }

  for (const [name, c] of Object.entries(rep.cases)) {
    if (c.err) { problems.push(`case[${name}]: 抛错 ${c.err}`); continue; }

    /* ① 绑上了吗 */
    if (c.mounted.listenerNet === null) { problems.push(`exercise[${name}]: 未读到挂载态快照`); }
    if (c.mounted && c.mounted.listenerNet !== null) {
      const listeners = c.mounted.listenerNet;
      const body = c.mounted.bodyNet;
      const okL = listeners >= (c.minListeners || 0);
      const okB = (c.minBody || 0) > 0 ? body >= c.minBody : true;
      if (!okL || !okB) {
        problems.push(`exercise[${name}]: 夹具没让组件真正绑上（监听 +${listeners}，需 ≥${c.minListeners || 0}；body 子节点 +${body}，需 ≥${c.minBody || 0}）—— 这种情况下"零残留"是假绿`);
      }
    }
    if (c.evidenceOk === false) {
      problems.push(`exercise[${name}]: 挂载后等不到预期的绑定标记（组件 early-return 了，本用例什么也没证明）`);
    }

    /* ② 卸载清干净了吗 */
    const s = c.settled;
    const say = (k, v) => `${k} ${v > 0 ? '+' : ''}${v}${s.survivors.length ? '（残留：' + s.survivors.join(', ') + '）' : ''}`;
    if (s.sharedNet !== 0) problems.push(`residue[${name}]: document/window/body 上 ` + say('监听净额', s.sharedNet));
    if (s.connectedNet !== 0) problems.push(`residue[${name}]: 仍在文档中的节点上 ` + say('监听净额', s.connectedNet));
    if (s.timerNet !== 0) problems.push(`residue[${name}]: 未清的定时器 ` + say('净额', s.timerNet));
    if (s.bodyNet !== 0) problems.push(`residue[${name}]: body 子节点 ` + say('净额', s.bodyNet));
    if (s.docNet !== 0) problems.push(`residue[${name}]: documentElement 子节点 ` + say('净额', s.docNet));
    if (!s.bodyClassSame) problems.push(`residue[${name}]: body 的 class 没复原`);
    if (!s.bodyStyleSame) problems.push(`residue[${name}]: body 的 style 没复原`);

    /* ③ 能重挂吗 */
    if (c.remountAdded !== null && c.remountAdded !== c.firstAdded) {
      problems.push(`remount[${name}]: 销毁后重挂只绑上 ${c.remountAdded} 个监听，首次是 ${c.firstAdded} —— `
        + (c.remountAdded === 0 ? '构造器吐回了已销毁的实例（幂等标记没清）' : '监听叠份了'));
    }
  }

  const a = rep.accumulation;
  if (a.sharedNet !== 0) problems.push(`accumulation: 全部用例跑完，document/window/body 上仍多出 ${a.sharedNet} 个监听`);
  if (a.timerNet !== 0) problems.push(`accumulation: 全部用例跑完，仍有 ${a.timerNet} 个定时器没清`);
  if (a.bodyNet !== 0) problems.push(`accumulation: 全部用例跑完，body 子节点净额 ${a.bodyNet}`);
  if (a.docNet !== 0) problems.push(`accumulation: 全部用例跑完，documentElement 子节点净额 ${a.docNet}`);
  if (!a.bodyClassSame) problems.push('accumulation: body 的 class 没复原');
  if (!a.bodyStyleSame) problems.push('accumulation: body 的 style 没复原');

  return problems;
}

async function runScenario(base, mountUrl) {
  return withPage({ width: 390, height: 844 }, async (page) => {
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`${base}/__smoke.html?mount=${encodeURIComponent(mountUrl)}`, { waitUntil: 'networkidle0' });
    const r = await page.evaluate(() => window.__runSmoke());
    return { rep: r, errors: errs };
  });
}

/* ============================================================================
 * --selftest：反向控制
 * ========================================================================== */
async function selftest(base) {
  let checked = 0;

  /* 正控：干净源码必须零问题（否则"红"没有意义 —— 一个恒红的门禁证明不了区分度） */
  {
    const { rep, errors } = await runScenario(base, '/runtime/mount.mjs');
    const problems = validateReport(rep, errors);
    assert.equal(problems.length, 0,
      '正控失败：未变异的 mount 也报问题 —— 判据太严或库真有问题\n         ' + problems.join('\n         '));
    checked++;
  }

  /* 变异 A：抹掉 `teardown();` ⇒ 所有 destroy 空转 ⇒ 必须报出多处残留 */
  {
    const { rep, errors } = await runScenario(base, '/__mut-a/mount.mjs');
    const problems = validateReport(rep, errors);
    const residues = problems.filter((p) => p.startsWith('residue['));
    assert.ok(residues.length > 0,
      '变异 A 未报红：抹掉 teardown() 之后门禁仍然绿 —— 这道门禁没有在量 destroy');
    const named = new Set(residues.map((p) => p.slice(8, p.indexOf(']'))));
    for (const must of ['select', 'tabs', 'popover', 'drawer', 'overlay-toast']) {
      assert.ok(named.has(must), `变异 A 没抓出 ${must} 的残留（抓到的：${[...named].join(', ')}）`);
    }
    checked++;
  }

  /* 变异 B：只抹 construct 分支 ⇒ tabs / accordion 必须红，select（create 分支）必须绿。
     这一条证明报错是**按组件**分的，不是一个"反正红了"的全局开关。 */
  {
    const { rep, errors } = await runScenario(base, '/__mut-b/mount.mjs');
    const problems = validateReport(rep, errors);
    const named = new Set(problems.filter((p) => p.startsWith('residue['))
      .map((p) => p.slice(8, p.indexOf(']'))));
    assert.ok(named.has('tabs'), `变异 B 没抓出 tabs（抓到：${[...named].join(', ') || '无'}）`);
    assert.ok(named.has('accordion'), `变异 B 没抓出 accordion（抓到：${[...named].join(', ') || '无'}）`);
    assert.ok(!named.has('select'),
      '变异 B 不该波及 select（它是 create 分支）：判据把"某处坏了"扩大成了"处处坏了"');
    checked++;
  }

  /* 比较器自检：手工构造一条残留，必须被抓出来 —— 防"断言写了但字段名打错" */
  {
    const fake = {
      leaks: [], layerBg: 'rgb(12, 34, 56)', placeholderText: 'x', tab2Selected: 'true',
      drawerCloseLabel: 'Close', popoverTriggerSurvives: true,
      cases: {
        fake: {
          err: null, firstAdded: 1, remountAdded: 1, evidence: true,
          mounted: { listenerNet: 1, bodyNet: 0 },
          settled: { sharedNet: 1, connectedNet: 0, timerNet: 0, bodyNet: 0, docNet: 0,
                     bodyClassSame: true, bodyStyleSame: true, survivors: ['document click'] },
        },
      },
      accumulation: { sharedNet: 0, connectedNet: 0, timerNet: 0, bodyNet: 0, docNet: 0,
                      bodyClassSame: true, bodyStyleSame: true },
    };
    const p = validateReport(fake, []);
    assert.ok(p.some((x) => x.startsWith('residue[fake]')), '比较器没抓出手工构造的残留');
    fake.cases.fake.settled.sharedNet = 0;
    assert.equal(validateReport(fake, []).length, 0, '比较器对干净报告误报');
    checked++;
  }

  console.log(`  [OK]   framework-mount-smoke selftest passed (${checked} reverse controls: 正控 0 问题 / 变异 A 抹 teardown → 5 组件红 / 变异 B 只抹 construct → tabs+accordion 红而 select 绿 / 比较器自检)`);
}

async function main() {
  const mutants = buildMutants();
  const { server, base } = await startServer(mutants);
  try {
    if (process.argv.includes('--selftest')) {
      await selftest(base);
      return;
    }
    const { rep, errors } = await runScenario(base, '/runtime/mount.mjs');
    if (process.argv.includes('--dump')) {
      console.log(JSON.stringify({ rep, errors }, null, 2));
      return;
    }
    const problems = validateReport(rep, errors);
    if (problems.length) {
      console.error('  [FAIL] framework-mount-smoke:\n         ' + problems.join('\n         '));
      process.exit(1);
    }
    const n = Object.keys(rep.cases).length;
    console.log(`  [OK]   framework-mount-smoke passed (real browser: layered CSS + pure ESM 0 leaks + en locale + ${n} 个组件的 mount→destroy 残留对账全零)`);
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error('  [FAIL] framework-mount-smoke:', err.message || err);
  process.exit(1);
});
