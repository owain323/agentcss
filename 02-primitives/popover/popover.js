/**
 * popover.js — 气泡卡片的行为
 * ============================================================================
 * ⭐ 与 dialog 的根本区别：**非模态**
 *   dialog  : 背景锁死、focus trap、必须处理完才能继续
 *   popover : 背景**仍可交互**，用户可以"看一眼再关掉"
 *   ⇒ 所以 popover **不**做 focus trap（那会让人出不去），
 *     只做「焦点进入」+「Esc 关闭」+「焦点归还」。
 *
 * 参照：Radix Popover / MUI Popover
 * ============================================================================
 */
(function (global) {
  'use strict';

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

  /* ⭐ 同一时间只开一个 popover —— 两个叠着会让用户不知道该关哪个 */
  var current = null;

  function focusableIn(root) {
    var all = root.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), ' +
      'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    return Array.prototype.filter.call(all, function (el) {
      var cs = global.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      var r = el.getBoundingClientRect();
      return r.width >= 1 && r.height >= 1;
    });
  }

  /**
   * 绑定一个 popover
   * @param {Element} trigger 触发元素
   * @param {object}  opts
   *   - place: 'bottom' | 'top' | 'end' | 'start'（默认 bottom）
   *   - html:  浮层内容 HTML
   *   - onOpen / onClose 回调
   *   - closeOnOutsideClick（默认 true）
   *   - closeOnEsc（默认 true）
   */
  function attach(trigger, opts) {
    opts = opts || {};

    /* ---- 建 DOM ---- */
    var anchor = document.createElement('span');
    anchor.className = 'popover-anchor';
    trigger.parentNode.insertBefore(anchor, trigger);
    anchor.appendChild(trigger);

    var box = document.createElement('div');
    box.className = 'popover popover--' + (opts.place || 'bottom');
    box.setAttribute('data-open', 'false');
    box.setAttribute('inert', '');   /* 初始关闭态即不可聚焦 */
    /* 🔴 关键：popover 用 `dialog` 角色但**不加 aria-modal**
       （加了就是模态，语义就错了）。 */
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', opts.label || '');
    var bodyHtml = sanitizeHtml(opts.html || '', opts.sanitize);
    /* @html-sink raw-html — `opts.html` 是有意的 HTML 入口，调用方负责净化；
       登记在 SECURITY.md「HTML 入口（sink）」。`sanitize` / `setSanitizer` 可挂钩。 */
    box.innerHTML =
      '<span class="popover__arrow" aria-hidden="true"></span>' +
      '<div class="popover__body">' + bodyHtml + '</div>';

    /* 箭头要指向触发元素的中心，而不是浮层的中心 */
    positionArrow(box, trigger);
    anchor.appendChild(box);

    /* 焦点归位走 focus-return 核（01-tokens/behavior/focus-return.js）。
       fallback 给 trigger：万一打开它的那个元素被删了，焦点至少回到触发器，
       而不是掉到 body 上（键盘用户要从页面开头重新 Tab）。 */
    var fr = flFocusReturn({ fallback: trigger });

    function open() {
      if (current && current !== api) current.close();
      fr.save();
      box.setAttribute('data-open', 'true');
      /* 🔴 触发器上的 aria-expanded 必须跟着走（0.x 修）：
         以前只在 attach 时写过一次 'false' ⇒ 打开后读屏仍念"已折叠"。 */
      trigger.setAttribute('aria-expanded', 'true');
      /* 🔴 关闭态必须用 **inert**，不能用 pointer-events ——
       *   实测踩坑：`pointer-events:none` **拦不住 Tab**
       *   （Tab 走的是 tabindex/focusability，不是命中测试）
       *   ⇒ 关闭的浮层里的按钮仍能被 Tab 到，用户焦点会跑到"看不见"的地方。
       *   inert 一次性解决：不可聚焦、不可点击、读屏也不读。 */
      box.removeAttribute('inert');

      /* 🔴 焦点**进入**浮层 —— 键盘用户要能直接操作里面的内容。
       *    ⚠️ 与 dialog 不同：这里**不做 trap**（那会让人出不去）。 */
      var f = focusableIn(box);
      if (f.length) f[0].focus();
      else box.setAttribute('tabindex', '-1'), box.focus();

      current = api;
      /* 先派发事件再调回调 ⇒ 回调抛异常也不连累其它订阅者（核文件头 ⑦）*/
      flEmit(anchor, 'fl-open', null);
      if (opts.onOpen) opts.onOpen();
    }

    function close() {
      if (box.getAttribute('data-open') !== 'true') return;
      box.setAttribute('data-open', 'false');
      /* 🔴 与 open() 对应：Esc / 点外部都经 dismissable 核的 onDismiss 走到这里，
         三条关闭路径一起收口（0.x 修：读屏必须听到"已折叠"） */
      trigger.setAttribute('aria-expanded', 'false');
      /* ⭐ 见 open() 的说明：必须 inert，不能只靠 pointer-events */
      box.setAttribute('inert', '');
      /* ⭐ 焦点归还 —— 否则键盘用户要从页面开头重新 Tab。 */
      fr.restore();
      if (current === api) current = null;
      flEmit(anchor, 'fl-close', null);
      if (opts.onClose) opts.onClose();
    }

    function toggle() {
      if (box.getAttribute('data-open') === 'true') close();
      else open();
    }

    /* ---- 触发器 ---- */
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');
    /* 🔴 handler 存下来（0.29.1）：匿名函数摘不掉 ⇒ destroy 后触发器上
       仍留着一个 click（节点在文档里，不是死重量）。 */
    var onTriggerClick = function (e) {
      /* ⭐ 不要把它交给"外部点击"判定：触发器在浮层**外面**，
         但点它是"切换"不是"关闭"。dismissable 核的 `inside` 含 anchor，
         anchor 又含 trigger ⇒ 已经算作内部；这里 stopPropagation 只是
         顺手阻止更外层的组件（如 dropdown）也收到这次点击。 */
      e.stopPropagation();
      toggle();
    };
    trigger.addEventListener('click', onTriggerClick);

    /* ---- Esc / 点击外部关闭：走 dismissable 核（01-tokens/behavior/dismissable.js）
       —— 手写的两个 Esc 分支与外部点击监听已删除，全库统一到一处。 ---- */
    var dismiss = flDismissable({
      escOn: [trigger, box],
      inside: [box, anchor],   /* anchor 含 trigger ⇒ 点触发器不算"外部" */
      when: function () { return box.getAttribute('data-open') === 'true'; },
      onDismiss: function (e, reason) { close(); },
    });

    /* 🔴 Tab **不做任何处理** —— 这是修正后的行为，别"顺手"加回来。
     *
     *  第一版（错）：在浮层内循环 Tab（最后一个绕回第一个）。
     *  实测焦点序列：近 7 天 → 近 30 天 → 取消 → 应用 → 近 7 天 → …
     *  ⇒ 用户**被困住了**，出不去。
     *
     *  ⭐ 正确做法（Radix Popover 的默认 `trapFocus={false}`）：
     *    popover 是**非模态**的，Tab 应当自然走到页面下一个可聚焦元素。
     *    困住用户是 dialog 的行为，不是 popover 的。
     *    焦点"进入"浮层已经由 open() 里的 focus() 保证了，
     *    不需要用 trap 来维持。
     */

    /* ---- 关闭态的内容不可聚焦 ---- */
    var onBoxTransitionEnd = function () {
      if (box.getAttribute('data-open') === 'false') {
        box.setAttribute('aria-hidden', 'true');
      } else {
        box.removeAttribute('aria-hidden');
      }
    };
    box.addEventListener('transitionend', onBoxTransitionEnd);

    var api = {
      open: open,
      close: close,
      toggle: toggle,
      destroy: function () {
        if (api._destroyed) return;
        api._destroyed = true;
        dismiss.destroy();
        close();
        /* 🔴 触发器上的 click 是我们加的，必须摘（0.29.1）。 */
        trigger.removeEventListener('click', onTriggerClick);
        box.removeEventListener('transitionend', onBoxTransitionEnd);
        /* 🔴 先把触发器搬回原位，再摘 anchor（0.29.1）。
           attach() 干的是 `anchor.appendChild(trigger)` —— 触发器被**移动**进了
           库自己新建的 span 里。原先这里直接 `anchor.remove()`，
           于是触发器跟着 anchor 一起离开文档：
           实测 `mount('popover', el).destroy()` 之后 `document.getElementById('pop-btn')`
           返回 null —— **destroy 把用户的按钮删了**。
           （门禁早就看得见：`bodyChildNet` 恰好 -1，但那时没人解释它。）
           `anchor` 可能已被调用方连根摘走，所以每一步都要判 parentNode。 */
        var home = anchor.parentNode;
        if (home) {
          home.insertBefore(trigger, anchor);
          home.removeChild(anchor);
        } else if (trigger.parentNode === anchor) {
          /* anchor 已脱离文档：至少把触发器从 anchor 里放出来，
             调用方若持有原引用还能自己放回去，而不是被我们吞掉。 */
          anchor.removeChild(trigger);
        }
      },
      el: box,
    };
    return api;
  }

  /* HTML 净化钩子（F6 / 0.26.0）。
     🔴 默认**不改变任何行为**：没传 `sanitize` 也没有 `setSanitizer()` 时，
        `opts.html` 仍然按"调用方已净化"处理（与 0.25.x 一致）。
     ⇒ 想接入 DOMPurify 这类库：
          Popover.setSanitizer(function (html) { return DOMPurify.sanitize(html); });
        或逐次传 `opts.sanitize` 覆盖（逐次优先于模块级）。
     ⚠️ 钩子只处理**字符串入口**；传 Node 的入口本来就绕过了 HTML 解析。 */
  var SANITIZER = null;

  function setSanitizer(fn) {
    SANITIZER = (typeof fn === 'function') ? fn : null;
  }

  function sanitizeHtml(html, perCall) {
    var fn = (typeof perCall === 'function') ? perCall : SANITIZER;
    return fn ? String(fn(String(html))) : String(html);
  }

  /* 箭头对准触发元素中心（浮层可能比触发元素宽） */
  function positionArrow(box, trigger) {
    var arrow = box.querySelector('.popover__arrow');
    if (!arrow) return;
    var place = (box.className.match(/popover--(\w+)/) || [])[1];
    if (place === 'start' || place === 'end') {
      /* 左右方向：箭头固定垂直居中 */
      arrow.style.top = '50%';
      arrow.style.marginTop = '';
      return;
    }
    var br = trigger.getBoundingClientRect();
    var ar = box.getBoundingClientRect();
    var offset = br.left + br.width / 2 - (ar.left + parseFloat(getComputedStyle(box).paddingLeft || 0));
    /* 夹在浮层内，避免箭头跑出圆角外 */
    var max = ar.width - 24;
    arrow.style.marginLeft = Math.max(12, Math.min(offset, max)) + 'px';
  }

  var Popover = {
    attach: function (trigger, opts) {
      return attach(trigger, opts);
    },
    closeAll: function () { if (current) current.close(); },
    get current() { return current; },
  };

  Popover.setSanitizer = setSanitizer;
  global.Popover = Popover;
})(typeof window !== 'undefined' ? window : globalThis);
