/* ⚠️ 生成物，勿手改 —— 由 05-audit/gen-pure-esm.py 从 dist/ 生成（不污染 window）。
   改源码后先跑 `npm run dist`，再跑 `python 05-audit/gen-pure-esm.py`。 */
const _host = typeof window !== 'undefined' ? window : globalThis;
const _exports = Object.create(null);
const _scope = new Proxy(_host, {
  get(t, k) {
    if (k in _exports) return _exports[k];
    const v = t[k];
    return typeof v === 'function' && !v.prototype ? v.bind(t) : v;
  },
  set(_t, k, v) { _exports[k] = v; return true; },
  has(t, k) { return (k in _exports) || (k in t); },
});
(function (global) {
'use strict';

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

if (outside) shared.stack.push(rec);
if (!shared.bound) {
shared.bound = true;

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

if (shared.bound && !shared.stack.length) {
document.removeEventListener('click', shared.handler, true);
shared.bound = false;
shared.handler = null;
}
},
};
};

var flEmit = function (el, name, detail) {
if (!el || !el.dispatchEvent) return null;
var type = name.indexOf('fl-') === 0 ? name : 'fl-' + name;
var ev = null;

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

function closest(el, sel) {
if (!el) return null;
if (el.closest) return el.closest(sel);
while (el && el.nodeType === 1) {
if (elMatches(el, sel)) return el;
el = el.parentElement;
}
return null;
}
function elMatches(el, sel) {
var m = sel.match(/^([a-zA-Z][\w-]*)/);
if (m && el.tagName.toLowerCase() !== m[1].toLowerCase()) return false;
var cls = sel.match(/\.([\w-]+)/g);
if (cls) {
for (var i = 0; i < cls.length; i++) {
var c = cls[i].slice(1);
if ((' ' + (el.className || '') + ' ').indexOf(' ' + c + ' ') < 0) return false;
}
}
var id = sel.match(/#([\w-]+)/);
if (id && el.id !== id[1]) return false;
var at = sel.match(/\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]/);
if (at) {
var v = el.getAttribute(at[1]);
if (v === null) return false;
if (at[2] !== undefined && v !== at[2]) return false;
}
return true;
}

var uid = 0;

function create(root, opt) {

var DEFAULT_LABELS = {
suggest: '建议',
input: '输入',
noMatch: function (q) { return '没有匹配「' + q + '」的选项'; },
empty: '暂无可选'
};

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

var L = flLabels(DEFAULT_LABELS, opt && opt.labels);

opt = opt || {};
var input = root.querySelector('[data-combo-input]');
var list = root.querySelector('[data-combo-list]');
var tagBox = root.querySelector('[data-combo-tags]');
if (!input || !list) throw new Error('Combobox: 缺少 [data-combo-input] 或 [data-combo-list]');

var escDismiss = null;
var outDismiss = null;
function dismissEsc() {
if (escDismiss) return;
escDismiss = flDismissable({
escOn: [input],
inside: [root],
outside: false,
when: function () { return true; },
onDismiss: function (ev, reason) {
if (reason === 'outside') { close(); return true; }

if (!list.hidden) { close(); return true; }
if (input.value) { input.value = ''; paintList(); return true; }
return false;
}
});
}
function releaseEsc() {
if (!escDismiss) return;
escDismiss.destroy();
escDismiss = null;
}
function armOutside() {
if (outDismiss) return;
outDismiss = flDismissable({
escOn: [],
inside: [root],
onDismiss: function (ev, reason) { close(); return true; },
});
}
function releaseOutside() {
if (!outDismiss) return;
outDismiss.destroy();
outDismiss = null;
}
dismissEsc();
if (!list.id) list.id = 'combo-list-' + (++uid);

var seq = ++uid;

var ALL = opt.options || [];
var tags = [];
var activeIdx = -1;
var shown = [];

list.setAttribute('role', 'listbox');
list.setAttribute('aria-label', opt.label || L.suggest);
input.setAttribute('role', 'combobox');
input.setAttribute('aria-autocomplete', 'list');
input.setAttribute('aria-expanded', 'false');
input.setAttribute('aria-controls', list.id);
if (!input.id) input.id = 'combo-input-' + seq;
if (!input.getAttribute('aria-label') && !root.querySelector('label[for="' + input.id + '"]')) {
input.setAttribute('aria-label', opt.label || L.input);
}

function esc(s) {
return String(s).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      });
    }
    /**
     * 候选项过滤。
     *
     * 若调用方提供了 `filter`，就用它（自定义匹配逻辑：拼音、模糊、分组…）。
     * 否则退回默认的标签/值子串匹配。
     *
     * ⚠️ 自定义函数必须**同步返回布尔值**。它会被逐项调用，
     *    所以不要在里面做异步过滤。
     */
    function filter(q) {
      q = (q || '').trim().toLowerCase();
      if (!q) return ALL.slice();
      if (typeof opt.filter === 'function') {
        return ALL.filter(function (o) {
          return !!opt.filter(q, o);
        });
      }
      return ALL.filter(function (o) {
        return (o.label || '').toLowerCase().indexOf(q) >= 0 ||
               (o.value || '').toLowerCase().indexOf(q) >= 0;
      });
    }
    function paintList() {
      var q = input.value.trim();
      shown = filter(q).slice(0, 50);
      /* 🔴 重绘即「游标作废」：以前只清 activeIdx、不清 aria-activedescendant
         ⇒ 过滤后它还指着已销毁的 option id，读屏念的是一个不存在的项。 */
      activeIdx = -1;
      input.removeAttribute('aria-activedescendant');
      if (!shown.length) {
        /* @html-sink escaped — 插值只有 q，且过了 esc() */
        list.innerHTML = '<li class="combo__empty" role="presentation">' +
          (q ? L.noMatch(esc(q)) : L.empty) + '</li>';
        return;
      }
      var ql = q.toLowerCase();
      /* @html-sink escaped — label/value 全部过 esc()；list.id / i / picked 是内部量 */
      list.innerHTML = shown.map(function (o, i) {
        var picked = tags.indexOf(o.value) >= 0;
        var label = esc(o.label);
        /* ⭐ 高亮命中片段：让用户知道**为什么**这条匹配 */
        if (ql) {
          var raw = o.label, k = raw.toLowerCase().indexOf(ql);
          if (k >= 0) {
            label = esc(raw.slice(0, k)) + '<mark>' + esc(raw.slice(k, k + q.length)) +
                    '</mark>' + esc(raw.slice(k + q.length));
          }
        }
        /* ⭐ 必须真写出来：`setActive()` 在读它，读屏也需要它*/
        return '<li class="combo__opt" role="option" id="' + list.id + '-o' + i + '"' +
               ' data-value="' + esc(o.value) + '"' +
               ' aria-selected="' + (picked ? 'true' : 'false') + '"' +
               (o.disabled ? ' aria-disabled="true"' : '') + '>' +
               '<span class="combo__opt-text">' + label + '</span></li>';
      }).join('');
    }

    /* ---------- 标签 ---------- */
    function paintTags() {
      if (!tagBox) return;
      /* @html-sink escaped — o.label 与 v 都过 esc() */
      tagBox.innerHTML = tags.map(function (v) {
        var o = ALL.filter(function (x) { return x.value === v; })[0] || { label: v };
        /* ⭐ 删除按钮有 aria-label（否则读屏只念"×"）*/
        return '<span class="combo__tag">' +
               '<span class="combo__tag-text">' + esc(o.label) + '</span>' +
               '<button class="combo__tag-del" type="button" data-del="' + esc(v) + '"' +
               ' aria-label="移除 ' + esc(o.label) + '">×</button></span>';
      }).join('');
      var hidden = root.querySelector('input[type="hidden"]');
      if (hidden) hidden.value = tags.join(',');
      flEmit(root, 'fl-change', { value: tags.slice() });
      if (opt.onChange) opt.onChange(tags.slice());
    }
    function isDisabled(v) {
      for (var i = 0; i < ALL.length; i++) {
        if (ALL[i].value === v) return !!ALL[i].disabled;
      }
      return false;
    }

    /* ⭐ max 的**唯一入口**：点击 / Enter / 公开 add 全走这里。
       以前只在 commitActive 里"加完发现满了才关列表" ⇒ 另外两条路能绕过。 */
    function addTag(v) {
      if (v == null || v === '') return false;
      if (isDisabled(v)) return false;                       /* 禁用项 */
      if (tags.indexOf(v) >= 0) return false;                /* 不重复 */
      if (opt.max && tags.length >= opt.max) return false;    /* 🔴 上限 */
      tags.push(v);
      paintTags();
      return true;
    }
    function removeTag(v) {
      var i = tags.indexOf(v);
      if (i < 0) return false;
      tags.splice(i, 1);
      paintTags();
      return true;
    }

    /* ---------- 游标 ---------- */
    function opts() {
      return [].slice.call(list.querySelectorAll('[role="option"]'));
    }
    function setActive(i, dir) {
      var os = opts();
      if (!os.length) { activeIdx = -1; input.removeAttribute('aria-activedescendant'); return; }
      dir = dir || 1;
      var n = os.length;
      var idx = ((i % n) + n) % n;
      /* 🔴 全禁用时不许落在禁用项上：
         以前跑满 n 次无条件 break，停哪算哪。APG：没有可选项 ⇒ 没有"当前项"。 */
      var found = false;
      for (var k = 0; k < n; k++) {
        if (os[idx].getAttribute('aria-disabled') !== 'true') { found = true; break; }
        idx = ((idx + dir) % n + n) % n;
      }
      if (!found) {
        activeIdx = -1;
        os.forEach(function (o) { o.removeAttribute('data-state'); });
        input.removeAttribute('aria-activedescendant');
        return;
      }
      activeIdx = idx;
      os.forEach(function (o) { o.removeAttribute('data-state'); });
      os[idx].setAttribute('data-state', 'active');
      /* ⭐ 焦点留在 input 上，靠 aria-activedescendant 告知读屏 */
      input.setAttribute('aria-activedescendant', os[idx].id);
      if (os[idx].scrollIntoView) os[idx].scrollIntoView({ block: 'nearest' });
    }
    function open() {
      paintList();
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      /* 列表开着才进「点外部要关」的仲裁（0.x：关着时不许截胡别的浮层） */
      armOutside();
    }
    function close() {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      activeIdx = -1;
      input.removeAttribute('aria-activedescendant');
      /* 关了就出栈、摘 document 监听：所有关闭路径（Esc 一级 / 点外部 /
         选满自动关）都走这里 ⇒ 记录不会残留（见 armOutside 的说明）。 */
      releaseOutside();
    }
    function commitActive() {
      if (activeIdx < 0) return false;
      var o = opts()[activeIdx];
      if (!o) return false;
      var v = o.getAttribute('data-value');
      var ok = addTag(v);
      input.value = '';
      paintList();
      /* 标签满时保持列表开着（还能继续加），否则关掉 */
      if (opt.max && tags.length >= opt.max) close();
      return ok;
    }

    /* ---------- 输入法合成（IME）守卫 ----------
       🔴 本库的目标读者就是中文用户 + 老 WebView：拼音合成期间，keydown
       会把**还没上屏的字母**当"真实按键"上报（部分内核整段只报
       keyCode=229，不给 isComposing）。不拦住的后果：
         · Enter 把当前高亮项（或半截拼音）提交成标签并清空输入
         · ↑↓ 在候选间乱跳、Backspace 删掉刚敲好的标签
       ⇒ compositionstart/end 维护标志；keydown 再兜一层 e.isComposing 与
         keyCode===229（合成收尾的那次 Enter，标志可能已复位但 229 还在）。
       只拦**按键语义**；input 事件照常 —— 合成中的建议列表必须照常刷新。 */
    var composing = false;
    function onCompositionStart() { composing = true; }
    function onCompositionEnd() { composing = false; }

    /* ---------- 键盘（焦点常驻 input）----------
       ⭐ 具名函数：`destroy()` 要按同一个引用摘除，匿名的摘不掉。 */
    function onKeydown(e) {
      /* 合成中 ⇒ 本组件的一切按键语义让路（理由见上） */
      if (composing || e.isComposing || e.keyCode === 229) return;
      var k = e.key;
      /* 🔴 0.27.20（APG combobox 键位表 · 无障碍官 A1 实锤 P0）：Tab 关闭
         建议列表并放行焦点移动——旧实现列表开着、aria-expanded 谎报 true，
         读屏用户拿到一个"假装展开"的输入框。select.js:661 的 close(false)
         同款先例。 */
      if (k === 'Tab') {
        if (!list.hidden) { close(); }
        return;   /* 不拦默认：Tab 的本职是把焦点带走 */
      }

      /* ↑↓ 在建议间移动 */
      if (k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault();
        if (list.hidden) { open(); return; }
        var dir = k === 'ArrowDown' ? 1 : -1;
        var base = activeIdx >= 0 ? activeIdx : (dir > 0 ? -1 : opts().length);
        setActive(base + dir, dir);
        return;
      }
      /* Enter：加当前高亮项；没有高亮则加"输入的文字" */
      if (k === 'Enter') {
        if (list.hidden) return;
        e.preventDefault();
        if (activeIdx >= 0) { commitActive(); return; }
        /* 没有高亮 ⇒ 精确匹配一个 */
        var q = input.value.trim();
        var hit = shown.filter(function (o) {
          return (o.label || '').toLowerCase() === q.toLowerCase() ||
                 (o.value || '').toLowerCase() === q.toLowerCase();
        })[0];
        if (hit) { addTag(hit.value); input.value = ''; paintList(); }
        return;
      }
      /* Esc 已由 dismissable 核接管（见 create 里的 flDismissable）。
         核按onDismiss 的返回值决定要不要 preventDefault/stopPropagation，
         所以三级 Esc（关列表 / 清输入 / 放弃）能正确区分。 */
      /* ② Backspace：空输入时删最后一个标签 */
      if (k === 'Backspace' && !input.value && tags.length) {
        e.preventDefault();
        removeTag(tags[tags.length - 1]);
        return;
      }
      /* 逗号/顿号也算"确认"（中文用户习惯）*/
      if ((k === ',' || k === '，') && input.value.trim()) {
        e.preventDefault();
        var q2 = input.value.trim();
        var h2 = shown.filter(function (o) {
          return (o.label || '').indexOf(q2) >= 0 || (o.value || '').indexOf(q2) >= 0;
        })[0];
        if (h2) { addTag(h2.value); input.value = ''; paintList(); }
        return;
      }
      /* 🔴 0.27.20（APG 文本型 combobox · 无障碍官 A3 实锤）：Home/End 只有
         在**输入为空**时才用作列表导航；有文本时是文本光标键 —— 旧实现
         劫持后光标纹丝不动（实测 value="applex" caret 6→6）。 */
      if (k === 'Home' && !list.hidden && input.value === '') { e.preventDefault(); setActive(0, 1); return; }
      if (k === 'End' && !list.hidden && input.value === '') { e.preventDefault(); setActive(opts().length - 1, -1); return; }
    }

    function onInput() { open(); }
    function onFocus() { open(); }
    function onClick() { open(); }

    /* ---------- 标签删除 ---------- */
    function onTagClick(e) {
      /* 🔴 原来是 `e.target.closest ? closest(...) : null` ⇒ 没有原生 closest
         时直接返回 null，兜底永远跑不到。直接调，它内部自己判。 */
      var b = closest(e.target, '[data-del]');
      if (!b) return;
      removeTag(b.getAttribute('data-del'));
      input.focus();                      /* 删除后焦点回输入框 */
    }

    /* ---------- 点选项 ---------- */
    function onListClick(e) {
      var o = closest(e.target, '[role="option"]');
      if (!o) return;
      addTag(o.getAttribute('data-value'));
      input.value = '';
      paintList();
      input.focus();
    }
    input.addEventListener('keydown', onKeydown);
    /* 🔴 0.27.20（无障碍官 S2 的兜底层）：Tab 分支管键盘路径；鼠标/编程式
       把焦点挪走时由 focusout 兜底——relatedTarget 不在本组件内 ⇒ 关列表。
       setTimeout(0) 等焦点真正落地再判（focusout 时 activeElement 还是旧值）。
       点列表项的场景：option 没有 tabindex（activedescendant 模式）⇒
       relatedTarget 为 null 也会判"在外面"⇒ 会关——但 onListClick 的
       addTag 走 mousedown→click 序列，mousedown 先于 focusout ⇒ 已提交，
       关列表不吞点击（真机顺序，select.js 同款行为）。 */
    input.addEventListener('focusout', function () {
      setTimeout(function () {
        if (!list.hidden &&
            !(root.contains(document.activeElement)) &&
            document.activeElement !== input) {
          close();
        }
      }, 0);
    });
    input.addEventListener('compositionstart', onCompositionStart);
    input.addEventListener('compositionend', onCompositionEnd);
    input.addEventListener('input', onInput);
    input.addEventListener('focus', onFocus);
    input.addEventListener('click', onClick);
    if (tagBox) tagBox.addEventListener('click', onTagClick);
    list.addEventListener('click', onListClick);
    /* 点外部关闭已由 dismissable 核接管（document 捕获阶段判定 + 自动摘除）。 */

    /* 🔴 禁用态同步：CSS 不用 :has()（ES6+ 兼容问题，见 combobox.css 注释）
       ⇒ 由这里根据 input.disabled 给容器加 class。 */
    function syncDisabled() {
      var field = root.querySelector('.combo__field') ||
                  input.parentElement;
      if (!field) return;
      if (input.disabled) field.setAttribute('data-state', 'disabled');
      else field.removeAttribute('data-state');
    }
    input.addEventListener('change', syncDisabled);
    syncDisabled();

    /* ---------- 销毁----------
       以前没有 destroy，而上面注册了 document 级监听 ⇒ 实例没了监听还在。
       ⇒ 具名注册（见上）+ 这里逐个摘除；**幂等**（重复调用不抛）。 */
    var destroyed = false;
    function destroy() {
      if (destroyed) return;
      destroyed = true;
      input.removeEventListener('keydown', onKeydown);
      input.removeEventListener('compositionstart', onCompositionStart);
      input.removeEventListener('compositionend', onCompositionEnd);
      input.removeEventListener('input', onInput);
      input.removeEventListener('focus', onFocus);
      input.removeEventListener('click', onClick);
      input.removeEventListener('change', syncDisabled);
      if (tagBox) tagBox.removeEventListener('click', onTagClick);
   list.removeEventListener('click', onListClick);
      /* 🔴 0.8.8 修一个真 bug（门禁 combobox-inst 当场抓到）：
         收编 dismissable 核时我把 `onDocClick` 的**定义**删了，
         却漏了这里的手动摘除 ⇒ `destroy()` 一调就抛
         「onDocClick is not defined」⇒ 实例销毁路径直接崩。
      ⇒ 正确做法是调**核的** destroy()，它自己会摘 document 监听
         并且把自己从共享栈里移除。
         0.x 起核拆成两份（见 create 顶部的说明）：Esc 常驻份与
         外部点击份都要摘。外部点击份由 close() 统一出栈（它是唯一咽喉 ——
         所有关闭路径都走它），destroy 里再调一次是冗余双保险，
         双保险会让「close() 忘了出栈」这类回归永远测不到
         （beh-reverse 实测：删一份另一份兜住，突变永远抓不到）。 */
      close();
      releaseEsc();
    }

    paintTags();
    return {
      get tags() { return tags.slice(); },
      add: addTag, remove: removeTag,
      setOptions: function (o) { ALL = o || []; paintList(); },
      destroy: destroy,
    };
  }

  global.Combobox = { create: create };
})(_scope);
export const Combobox = _exports.Combobox;
export default Combobox;
