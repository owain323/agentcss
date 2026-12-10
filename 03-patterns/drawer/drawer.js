/**
 * drawer.js — 抽屉（D2 /
 *
 * 依据：APG Dialog 模式
 *   ① **焦点陷阱**：Tab 在抽屉内循环
 *   ② **Esc 关闭**
 *   ③ ⭐ **关闭后焦点归位**（回到触发它的元素）
 *   ④ 背景 inert（避免读屏"双重朗读"）
 *   ⑤ 锁滚动（背景不该跟着滚）
 *
 * ⚠️ 与 dialog 的差别只是"从哪进来"，契约完全一样。
 *
 * 无依赖 · ES5
 */
(function (global) {
  'use strict';

  /* ==== BEHAVIOR INJECT BEGIN: emit ==== */
  var flEmit = function (el, name, detail) {
    if (!el || !el.dispatchEvent) return null;
    var type = name.indexOf('fl-') === 0 ? name : 'fl-' + name;
    var ev = null;
    /* 老 WebView 没有 CustomEvent 构造函数 ⇒ 兜底走 createEvent（理由见文件头）*/
    if (typeof window.CustomEvent === 'function') {
      try {
        ev = new window.CustomEvent(type, {
          detail: detail || null, bubbles: true, cancelable: false
        });
      } catch (e) { ev = null; }
    }
    if (!ev) {
      try {
        ev = document.createEvent('CustomEvent');
        ev.initCustomEvent(type, true, false, detail || null);
      } catch (e2) { return null; }
    }
    el.dispatchEvent(ev);
    return ev;
  };
  /* ==== BEHAVIOR INJECT END: emit ==== */

  /* ==== BEHAVIOR INJECT BEGIN: focus-return ==== */
  var flFocusReturn = function (opts) {
    var opt = opts || {};
    var saved = null;

    return {
      save: function () {
        var a = document.activeElement;
        saved = (a && a !== document.body && a.focus) ? a : null;
        return saved;
      },

      restore: function () {
        var target = saved;
        /* ⚠️ 见文档 ②：不判 contains 的话，元素被移除后 focus() 不报错
           但焦点不动 ⇒ 用户以为还回去了，其实掉在 body 上。 */
        if (!target || !document.contains(target)) target = opt.fallback || null;
        if (!target) { saved = null; return false; }
        try {
          target.focus();
        } catch (e) {
          saved = null;
          return false;
        }
        var ok = document.activeElement === target;
        saved = null;   /* 见文档 ③ */
        return ok;
      },

      target: function () { return saved; },
      clear: function () { saved = null; },
    };
  };
  /* ==== BEHAVIOR INJECT END: focus-return ==== */

  /* ==== BEHAVIOR INJECT BEGIN: dismissable ==== */
  var flDismissable = function (opts) {
    var opt = opts || {};
    var escOn = opt.escOn || [];
    var inside = opt.inside || [];
    var outside = opt.outside !== false;
    var when = opt.when || function () { return true; };
    var onDismiss = opt.onDismiss || function () {};

    var shared = window.__flDismiss || (window.__flDismiss = { stack: [], bound: false, handler: null });

    function isInside(node) {
      if (!node) return false;
      for (var i = 0; i < inside.length; i++) {
        var el = inside[i];
        if (!el || !el.contains) continue;
        if (el === node || el.contains(node)) return true;
      }
      return false;
    }

    function onKey(e) {
      if (!when()) return;
      var k = e.key;
      if (k !== 'Escape' && k !== 'Esc' && e.keyCode !== 27) return;
      /* 先问 onDismiss，它返回 false 就不干预（分级 Esc，见文件头 ⑤） */
      var closed = onDismiss(e, 'esc');
      if (closed === false) return;
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
    }

    function onDocClick(e) {
      var top = null;
      for (var i = shared.stack.length - 1; i >= 0; i--) {
        if (shared.stack[i].when()) { top = shared.stack[i]; break; }
      }
      if (!top || top.isInside(e.target)) return;
      top.onDismiss(e, 'outside');
    }

    var rec = { when: when, isInside: isInside, onDismiss: onDismiss };

    for (var j = 0; j < escOn.length; j++) {
      if (escOn[j]) escOn[j].addEventListener('keydown', onKey);
    }
    /* 只有"点外部要关"的层才进栈：栈是给 onDocClick 挑最内层用的，
       模态层不该被这条规则选中（见文件头 ④）。
       ⚠️ Esc 不依赖栈（它挂在元素上），所以不进栈不影响 Esc。 */
    if (outside) shared.stack.push(rec);
    if (!shared.bound) {
      shared.bound = true;
      /* 🔴 必须把 handler 记在 shared 上（0.29.1）：
         `onDocClick` 是**每次调 flDismissable 都新建一个闭包**，所以
         "解绑时随便拿一个 onDocClick 来 remove" 是错的 —— 引用不同 ⇒ 静默不摘。
         记在这里，解绑时才拿得到当初真正挂上去的那一个。 */
      shared.handler = onDocClick;
      document.addEventListener('click', onDocClick, true);
    }

    return {
      destroy: function () {
        for (var j = 0; j < escOn.length; j++) {
          if (escOn[j]) escOn[j].removeEventListener('keydown', onKey);
        }
        var k = shared.stack.indexOf(rec);
        if (k >= 0) shared.stack.splice(k, 1);
        /* 🔴 栈空了就把 document 上的监听摘掉（0.29.1）。
           原先只摘栈、不摘监听 ⇒ `destroy()` 全部跑完，document 的**捕获阶段**
           仍永久挂着一个 click 监听（实测：`t1` 之后 net +1，来源 `document click`）。
           它不会随实例数增长（shared.bound 挡住重复注册），但它是"库已无任何
           弹层，却仍在每个点击上拦一道" —— 资源没还，行为也不该留着。
           ⚠️ 退栈后必须同时复位 bound，否则下次再挂弹层时守卫认为"还挂着"，
             于是新栈永远收不到 outside 点击（静默失效，比泄漏更糟）。 */
        if (shared.bound && !shared.stack.length) {
          document.removeEventListener('click', shared.handler, true);
          shared.bound = false;
          shared.handler = null;
        }
      },
    };
  };
  /* ==== BEHAVIOR INJECT END: dismissable ==== */

  var FOCUSABLE = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',');

  var drawerUid = 0;   /* 抽屉元素 id 自增 */

  /* 动作按钮的 variant 白名单 —— 只允许 button.css 里真实存在的类 */
  var BTN_VARIANT = {
    primary: 'btn--primary', danger: 'btn--danger',
    ghost: 'btn--ghost', secondary: 'btn--secondary',
  };
  /* 未知 variant 的兜底必须与 overlay 一致（原先裸 .btn vs .btn--secondary）。
     统一退成裸 .btn（与 toast 的"认不得就不加修饰"一致），每个未知值告警一次
     —— 光退回不吭声等于把作者的笔误吃进肚子里。 */
  var warnedVariant = {};
  function btnClassOf(v) {
    var cls = BTN_VARIANT[v];
    if (!cls && v != null && v !== '' && !warnedVariant[v]) {
      warnedVariant[v] = 1;
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('drawer：未知的动作按钮 variant "' + v +
                     '"（退回无修饰的 .btn；可用值：primary/danger/ghost/secondary）');
      }
    }
    return 'btn' + (cls ? ' ' + cls : '');
  }
  var lockCount = 0, savedScroll = 0;
  /* 滚动条宽度补偿：只记录自己真的改过的（unlock 只回写这些，见 unlockScroll） */
  var sbwChanged = false, sbwSaved = '';

  function lockScroll() {
    if (lockCount === 0) {
      savedScroll = window.pageYOffset || 0;
      /* ⭐ 先量，再锁 —— 锁上之后滚动条就没了，量出来是 0
         （与 overlay.js:86 同一判断）。不补偿的话，Windows 桌面（常驻滚动条）
         开抽屉的瞬间整页横移一次；overlay 有这段，drawer 一直没同步。 */
      var sbw = window.innerWidth - document.documentElement.clientWidth;
      if (sbw > 0) {
        var cur = parseFloat(getComputedStyle(document.body).paddingRight) || 0;
        sbwSaved = document.body.style.paddingRight;
        document.body.style.paddingRight = (cur + sbw) + 'px';
        sbwChanged = true;
      }
      document.body.style.overflow = 'hidden';
    }
    lockCount++;
  }
  function unlockScroll() {
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) {
      document.body.style.overflow = '';
      /* 🔴 只恢复**自己真的改过**的 padding —— 宿主原有的内联值不许动
         （与 overlay.js unlockScroll 同一判断）。 */
      if (sbwChanged) {
        document.body.style.paddingRight = sbwSaved;
        sbwChanged = false;
        sbwSaved = '';
      }
      window.scrollTo(0, savedScroll);
    }
  }
  /* 背景隔离的引用计数栈（E: 嵌套 early-release）。
     🔴 原来只有一个 `inerts` 数组：
          setBackgroundInert(true) 在 inerts 非空时**早退**（第二次打开不记录）
          setBackgroundInert(false) **无条件清空全部**
        ⇒ 外层开 → 内层开（早退）→ 内层关（全解锁）→ 外层还开着，背景已可交互。
        而 README「嵌套用锁计数」那段把这件事说成已解决，实际 lockCount 只管滚动锁。
     同库 overlay.js 早有正确实现（inertAcquire/inertRelease + prev 原态），
     这里改成同一套：**计数 + 记原态**，只有降到 0 才还原。
     ⚠️ aria-hidden 也一起计数：原来内层关闭会顺手撤掉外层还在的 aria-hidden。 */
  var bgRefs = [];

  function bgAcquire(node) {
    for (var i = 0; i < bgRefs.length; i++) {
      if (bgRefs[i].node === node) { bgRefs[i].count++; return; }
    }
    /* 记下打开**之前**的状态：页面可能本来就是 inert / 已经有 aria-hidden
       （宿主自己的锁屏、或另一个弹层）。固定写回 false / 删掉了事都会误伤。 */
    bgRefs.push({
      node: node, count: 1,
      prevInert: node.inert === true,
      prevAria: node.getAttribute('aria-hidden')
    });
    node.inert = true;
    node.setAttribute('aria-hidden', 'true');
  }

  function bgRelease(node) {
    for (var i = 0; i < bgRefs.length; i++) {
      if (bgRefs[i].node !== node) continue;
      var rec = bgRefs[i];
      rec.count--;
      if (rec.count <= 0) {
        node.inert = rec.prevInert === true;
        if (rec.prevAria === null) node.removeAttribute('aria-hidden');
        else node.setAttribute('aria-hidden', rec.prevAria);
        bgRefs.splice(i, 1);
      }
      return;
    }
  }

  /**
   * 背景整体取/还一个引用。
   * @param {boolean} on
   * @param {Array} bucket 关闭时传打开时返回的那个数组 ——
   *        不能重新扫 body：期间可能新增了别人的节点，释放不该碰到它们。
   * @param {Element} ownHost 本次打开的抽屉容器 —— 排除谓词只认它。
   * @returns {Array} on=true 时返回本次 acquire 的节点列表
   */
  function setBackgroundInert(on, bucket, ownHost) {
    if (on) {
      var got = [];
      /* ⚠️ 只把 body 的**直接子元素**设 inert，且只跳过**自己这一层**的容器
         （抽屉本身也在 body 下，不排除自己就是刚打开就 inert）。
         🔴 之前这里排除的是**所有** `data-drawer-host` —— 双抽屉嵌套时，
         后开的那个会把先开的抽屉整个漏掉：两层同时暴露给读屏、背景都能点。
         overlay.js:638 修过的同一类 bug（"只跳过自己这层 backdrop"），
         drawer 没同步。 */
      Array.prototype.forEach.call(document.body.children, function (n) {
        if (n === ownHost) return;
        if (n.tagName === 'SCRIPT' || n.tagName === 'STYLE') return;
        bgAcquire(n);
        got.push(n);
      });
      return got;
    }
    (bucket || []).forEach(function (n) { bgRelease(n); });
    return [];
  }

  /* 方位 ⇒ 类名。两个理由都用完整字面量，不拼 `'drawer--' + place`：
     ① 拼出来的名字源码里 grep 不到，改 CSS 时无法反查谁在用，
        覆盖率门禁也认不出（4 个方位因此长期被记成"只被 README 认领"）。
     ② 它是**白名单**：`{place:'tp'}` 原本会拼出 `drawer--tp`，没有任何 CSS
        命中 ⇒ 抽屉按默认规则贴右侧、**不报错**。现在未知值退回 right。
     `start`/`end` 是逻辑别名，落到同两个类（见 drawer.css「四个方向」）。 */
  var PLACE_CLASS = {
    right:  'drawer--right', end:   'drawer--right',
    left:   'drawer--left',  start: 'drawer--left',
    top:    'drawer--top',
    bottom: 'drawer--bottom'
  };


  /* HTML 净化钩子（F6 / 0.26.0）。
     🔴 默认**不改变任何行为**：没传 `sanitize` 也没有 `setSanitizer()` 时，
        `opt.unsafeHtml` / 兼容期的 `opt.content` 仍按"调用方已净化"处理
        （与 0.25.x 一致）。
     ⇒ 想接入 DOMPurify 这类库：
          Drawer.setSanitizer(function (html) { return DOMPurify.sanitize(html); });
        或逐次传 `opt.sanitize` 覆盖（逐次优先于模块级）。
     ⚠️ 钩子只处理**字符串入口**；传 Node 的入口本来就绕过了 HTML 解析。 */
  var SANITIZER = null;

  /* 弃用告警只在每次会话打一次（0.27.24）：抽屉可能被反复开关，
     每次都 warn 会把控制台刷成噪音，反而没人看。 */
  var WARNED = false;
  function drawerWarn(msg) {
    if (WARNED) return;
    WARNED = true;
    try { console.warn('[agentcss] ' + msg); } catch (e) { /* 无控制台的环境 */ }
  }

  function setSanitizer(fn) {
    SANITIZER = (typeof fn === 'function') ? fn : null;
  }

  function sanitizeHtml(html, perCall) {
    var fn = (typeof perCall === 'function') ? perCall : SANITIZER;
    return fn ? String(fn(String(html))) : String(html);
  }

  /* 读屏文案默认值（F2 / 0.26.0）。不传 `labels` 时行为逐字不变。 */
  var DEFAULT_LABELS = { dialog: '抽屉', close: '关闭' };

  /* ==== BEHAVIOR INJECT BEGIN: labels ==== */
  var flLabels = function (defaults, src) {
    src = src || {};
    var out = {};
    var k;
    for (k in defaults) {
      if (Object.prototype.hasOwnProperty.call(defaults, k)) {
        out[k] = (src[k] === undefined || src[k] === null) ? defaults[k] : src[k];
      }
    }
    return out;
  };
  /* ==== BEHAVIOR INJECT END: labels ==== */
  function open(opt) {
    opt = opt || {};
    var L = flLabels(DEFAULT_LABELS, opt && opt.labels);
    var place = opt.place || 'right';
    var placeCls = PLACE_CLASS[place];
    if (!placeCls) placeCls = PLACE_CLASS.right;

    /* ⭐ 记住"打开那一刻的焦点"—— 关闭时要还回去。
       （必须在插入 DOM **之前**记录，否则会记到新节点上。）
       走 focus-return 核（01-tokens/behavior/focus-return.js）：
       抽屉没有 fallback —— 打开它的元素若被删了，就维持现状不动，
       不假装"还回去了"。 */
    var fr = flFocusReturn({});
    fr.save();

    var host = document.createElement('div');
    host.className = 'drawer-backdrop';
    host.setAttribute('data-drawer-host', '');
    if (opt.label) host.setAttribute('aria-label', opt.label);
    /* 本次打开 acquire 到的背景节点。关闭时按这个列表逐个 release —— 不能
       重新扫 body：期间宿主可能插入了新节点，释放不该碰到它们。 */
    var bgNodes = [];

    var d = document.createElement('aside');
    d.className = 'drawer ' + placeCls;
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    /* 🔴 id 用模块级自增：同一毫秒开两个抽屉，时间戳撞车
       => aria-labelledby 指错对象（同 overlay.js dlgUid）。 */
    if (!d.id) d.id = 'drawer-' + (++drawerUid);
    if (opt.title) d.setAttribute('aria-labelledby', d.id + '-title');
    else d.setAttribute('aria-label', opt.label || L.dialog);
    d.tabIndex = -1;              /* 焦点陷阱的兜底落点 */

    var head = document.createElement('div');
    head.className = 'drawer__head';
    var h = document.createElement('h2');
    h.className = 'drawer__title';
    h.id = d.id + '-title';
    h.textContent = opt.title || '';
    var closeBtn = document.createElement('button');   /* 🔴 不能叫 close：
     下方有 `function close()`，函数声明会**提升并覆盖**同名变量，
     导致上面所有 close.addEventListener 绑在函数上（静默失败）。 */
    closeBtn.className = 'drawer__close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', L.close);
    closeBtn.textContent = '\u00D7';
    head.appendChild(h);
    head.appendChild(closeBtn);

    var body = document.createElement('div');
    body.className = 'drawer__body';
    /* 🔴 0.27.24（外部审计 P0-2）：正文入口收紧为「安全默认 + 显式逃逸」。
       ① `opt.text`       —— textContent，用户输入可直接放（安全默认）；
       ② `opt.unsafeHtml` —— 显式 HTML，走净化钩子（名称自带警告语义）；
       ③ `opt.content`    —— 🔴 弃用（字段名不表意，调用方极易把用户输入
          当纯文本传进来 ⇒ DOM XSS）。兼容期：行为不变（字符串按 HTML 渲染、
          Node 照旧 appendChild），首次开启打一次弃用告警。
       三者同时出现时的优先级：unsafeHtml > content（兼容） > text，
       text 与 unsafeHtml 并存会打告警。 */
    if (typeof opt.unsafeHtml === 'string') {
      if (typeof opt.text === 'string') drawerWarn('{text} 与 {unsafeHtml} 同时出现——按 unsafeHtml 渲染，text 被忽略');
      /* @html-sink raw-html — `opt.unsafeHtml` 是显式的 HTML 入口，调用方负责净化；
         登记在 SECURITY.md「HTML 入口（sink）」。`sanitize` / `setSanitizer` 可挂钩。 */
      body.innerHTML = sanitizeHtml(opt.unsafeHtml, opt.sanitize);
    }
    else if (typeof opt.content === 'string') {
      drawerWarn('Drawer.open({content}) 已弃用：纯文本请改用 {text}，'
        + '确需 HTML 请显式改用 {unsafeHtml}（净化钩子不变）。本次仍按 HTML 渲染。');
      /* @html-sink raw-html — `opt.content` 兼容期的 HTML 入口（已弃用），
         走同一个净化钩子；登记在 SECURITY.md「HTML 入口（sink）」。 */
      body.innerHTML = sanitizeHtml(opt.content, opt.sanitize);
    }
    else if (opt.content) body.appendChild(opt.content);
    else if (typeof opt.text === 'string') body.textContent = opt.text;

    d.appendChild(head);
    d.appendChild(body);

    if (opt.actions && opt.actions.length) {
      var foot = document.createElement('div');
      foot.className = 'drawer__foot';
      opt.actions.forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button';
        /* 🔴 variant 走白名单：拼 `' btn--' + a.variant` 会把任何字符串都
           拼成类名（'tp' => .btn--tp，无 CSS 命中、门禁也认不出谁在用）。
           同 overlay.js 的 TOAST_VARIANT：未知值退回默认按钮。 */
        b.className = btnClassOf(a.variant);
        b.textContent = a.label;
        b.addEventListener('click', function () {
          if (a.onClick) a.onClick(close);
          if (a.keepOpen !== true) close();
        });
        foot.appendChild(b);
      });
      d.appendChild(foot);
    }

    host.appendChild(d);
    document.body.appendChild(host);

    bgNodes = setBackgroundInert(true, null, host);
    lockScroll();
    /* 初始焦点：优先指定项，其次第一个**真的能聚焦**的元素，最后容器本身。
       ------------------------------------------------------------------
       🔴 0.19.0 修：原来写的是 `if (t) t.focus(); else (f[0] || d).focus();`
          —— "找到节点"被当成了"聚焦成功"。可这两件事不等价：

            · 节点存在但 `display: none`（本库真实踩到：app-shell 的侧栏克隆
              继承了窄屏的 `display: none`）⇒ `focus()` **静默无效**
            · 节点存在但 `disabled` / `inert` ⇒ 同样无效

          后果不是"焦点位置不理想"，是**模态框关不掉**：
          焦点留在 `<body>` 上，而 Esc 的监听挂在抽屉元素上，
          事件根本冒泡不过去。键盘用户 Tab 一下也出不去（背景已 inert）。
          鼠标用户点遮罩还能关，所以这个 bug 只在键盘下现形。

       ⇒ 判据改成"焦点**真的到了**"（比对 activeElement），没到就兜底；
         兜底时也跳过隐藏项，否则兜底同样落空。 */
    var f = d.querySelectorAll(FOCUSABLE);
    var landed = false;
    if (opt.initialFocus) {
      var t = d.querySelector(opt.initialFocus);
      if (t) {
        try { t.focus(); } catch (e) { /* 极端情况下 focus 会抛，按没落位处理 */ }
        landed = document.activeElement === t;
      }
    }
    if (!landed) {
      var first = null;
      for (var fi = 0; fi < f.length; fi++) {
        if (f[fi].offsetParent === null) continue;   /* 隐藏项不作为落点 */
        first = f[fi];
        break;
      }
      (first || d).focus();
    }

    /* ① Esc 与「点抽屉之外关闭」走 dismissable 核（0.14.0 收编）。
       0.8.6 曾**拒绝收编**，理由写得很实在：核当时只有"点外部一律关"，
       而 drawer 是模态。现在核有了 `outside` 开关（模态层不进栈），
       收编不再需要改组件的语义 —— 只改接线。
       ⚠️ inside 只放抽屉本体，**不能**把 host（遮罩）也放进去：
          放进去等于声明"点遮罩算内部"，"点遮罩关闭"立刻变成谎话
          （nav 那一格踩过这个坑，见 ai/behaviors.json）。 */
    var dm = flDismissable({
      escOn: [d],
      inside: [d],
      when: function () { return !closed; },
      onDismiss: function () { close(); },
    });

    function onKey(e) {
      if (e.key !== 'Tab') return;
      /* ② 焦点陷阱：Tab / Shift+Tab 在抽屉内循环（Esc 已交给核） */
      var list = [].slice.call(d.querySelectorAll(FOCUSABLE))
        .filter(function (x) { return x.offsetParent !== null; });
      if (!list.length) { e.preventDefault(); d.focus(); return; }
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === d)) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    }

    d.addEventListener('keydown', onKey);
    closeBtn.addEventListener('click', function () { close(); });

    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      d.setAttribute('data-state', 'leaving');
      d.removeEventListener('keydown', onKey);
      /* 核的监听器与栈记录必须一起摘：只摘 Esc 不摘栈的话，
         点外部仍会关到一个已经没了的抽屉（dismissable 门禁 ⑥ 守这条）。 */
      dm.destroy();
      setBackgroundInert(false, bgNodes);
      bgNodes = [];
      unlockScroll();
      /* 动画结束再移除；reduced-motion 下没有 transition ⇒ 兜底定时器 */
      var done = false;
      function remove() {
        if (done) return; done = true;
        d.removeEventListener('transitionend', onTe);
        if (host.parentNode) host.parentNode.removeChild(host);
      }
      /* 🔴 只认抽屉自己的 transitionend —— 子元素（按钮 hover 过渡等）冒泡上来的
         事件会提前触发 remove，抽屉淡出被截断（{once:true} 还会把监听一次耗光）。 */
      function onTe(e) {
        if (e && e.target !== d) return;
        remove();
      }
      d.addEventListener('transitionend', onTe);
      setTimeout(remove, 320);
      /* ⭐ ③ 焦点归位：回到打开抽屉的那个元素（核里已处理
         "元素被移除 / 不可聚焦"两种降级，都不抛错）。 */
      fr.restore();
      /* 抽屉用完即毁 ⇒ 必须在 host 被移出 DOM **之前**派发，否则没人收得到 */
      flEmit(d, 'fl-close', null);
      if (opt.onClose) opt.onClose();
    }

    return { el: d, close: close };
  }

  global.Drawer = { open: open, setSanitizer: setSanitizer };
})(typeof window !== 'undefined' ? window : globalThis);
