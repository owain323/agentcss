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

if (!target || !document.contains(target)) target = opt.fallback || null;
if (!target) { saved = null; return false; }
try {
target.focus();
} catch (e) {
saved = null;
return false;
}
var ok = document.activeElement === target;
saved = null;
return ok;
},

target: function () { return saved; },
clear: function () { saved = null; },
};
};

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

'use strict';

var uid = 0;

var LABELS = { region: '组件提示' };

function setLabels(patch) {
if (!patch) return;
for (var k in LABELS) {
if (Object.prototype.hasOwnProperty.call(LABELS, k)
&& patch[k] !== undefined && patch[k] !== null) {
LABELS[k] = patch[k];
}
}
}

var TOUCH_WINDOW_MS = 700;
var lastTouchAt = 0;
if (typeof document !== 'undefined' && document.addEventListener) {
document.addEventListener('touchstart', function () {
lastTouchAt = Date.now();
}, true);
}

function recentTouch() {
return (Date.now() - lastTouchAt) < TOUCH_WINDOW_MS;
}

function ensureLiveRegion() {
var id = 'tooltip-live';
var r = document.getElementById(id);
if (r) return r;
r = document.createElement('div');
r.id = id;
r.setAttribute('role', 'tooltip');

r.setAttribute('aria-live', 'polite');
r.setAttribute('aria-atomic', 'true');

r.setAttribute('aria-label', LABELS.region);
r.style.cssText =
'position:absolute;width:1px;height:1px;padding:0;margin:-1px;'+
'overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0';
document.body.appendChild(r);
return r;
}

var CLS = {
top: 'tooltip--top', bottom: 'tooltip--bottom',
start: 'tooltip--inset-inline-start', end: 'tooltip--inset-inline-end',
};

function resolve(el, place) {
var p = place || 'bottom';
if (p === 'inset-inline-start') p = 'start';
else if (p === 'inset-inline-end') p = 'end';
if (p === 'top' || p === 'bottom' || p === 'start' || p === 'end') return p;
if (p !== 'left' && p !== 'right') return 'bottom';
var rtl = getComputedStyle(el).direction === 'rtl';
if (p === 'left') return rtl ? 'end' : 'start';
return rtl ? 'start' : 'end';
}

function attach(el, text, place) {
if (!el || !text) return;

if (el.tooltipInstance) {

el.tooltipInstance.reensureLive();
return;
}

var fr = flFocusReturn({ fallback: el });

var pos = resolve(el, place);
var id = 'tt' + (++uid);
var tip = document.createElement('div');
tip.id = id;
tip.className = 'tooltip ' + CLS[pos];
tip.setAttribute('role', 'tooltip');
tip.textContent = text;

var live = ensureLiveRegion();

function reensureLive() { live = ensureLiveRegion(); }

var owned = { hover: false, focus: false, click: false };
var open = false;

function holding() { return owned.hover || owned.focus || owned.click; }

function show() {

fr.save();

tip.style.visibility = 'hidden';
tip.style.display = 'block';
if (!tip.parentNode) document.body.appendChild(tip);

if (!layoutTip()) {
tip.style.visibility = '';
return;
}
bindReposition();
tip.style.visibility = '';
tip.setAttribute('data-state', 'open');
live.textContent = text;
}

function layoutTip() {

var anchorGone = !el || !(el.isConnected || document.contains(el));
if (anchorGone || !tip.parentNode) { hide(); return false; }
var b = el.getBoundingClientRect();
var t = tip.getBoundingClientRect();
var vw = document.documentElement.clientWidth;
var vh = document.documentElement.clientHeight;
var sy = window.pageYOffset || 0;
var sx = window.pageXOffset || 0;
var M = 8;
var p = pos;
var rtl = getComputedStyle(el).direction === 'rtl';

tip.style.direction = rtl ? 'rtl' : '';

if (p === 'top' && b.top - t.height < M && b.bottom + t.height <= vh - M) p = 'bottom';
if (p === 'bottom' && b.bottom + t.height > vh - M && b.top - t.height >= M) p = 'top';

var top, left;
if (p === 'top' || p === 'bottom') {
left = b.left + b.width / 2 - t.width / 2;
top = (p === 'top') ? b.top - t.height : b.bottom;

top = Math.max(M, Math.min(top, vh - t.height - M));
} else {

left = (p === 'start')
? (rtl ? b.right : b.left - t.width)
: (rtl ? b.left - t.width : b.right);
top = b.top + b.height / 2 - t.height / 2;

var startOverflow = rtl ? (b.right + t.width > vw - M)
: (b.left - t.width < M);
var startFits     = rtl ? (b.right + t.width <= vw - M)
: (b.left - t.width >= M);
var endOverflow   = rtl ? (b.left - t.width < M)
: (b.right + t.width > vw - M);
var endFits       = rtl ? (b.left - t.width >= M)
: (b.right + t.width <= vw - M);
if (p === 'start' && startOverflow && endFits) p = 'end';
if (p === 'end' && endOverflow && startFits) p = 'start';
left = (p === 'start')
? (rtl ? b.right : b.left - t.width)
: (rtl ? b.left - t.width : b.right);
top = Math.max(M, Math.min(top, vh - t.height - M));
}

left = Math.max(M, Math.min(left, Math.max(M, vw - t.width - M)));

syncPlacementCls(p);
tip.style.top = (top + sy) + 'px';
tip.style.left = (left + sx) + 'px';
return true;
}

var repositionQueued = false;

function syncPlacementCls(p) {
var parts = tip.className.split(/\s+/);
var keep = [];
for (var i = 0; i < parts.length; i++) {
var c = parts[i];
if (!c || c === 'tooltip') continue;
var isPlacement = false;
for (var k in CLS) {
if (CLS[k] === c) { isPlacement = true; break; }
}
if (!isPlacement) keep.push(c);
}
keep.push('tooltip', CLS[p]);
var next = keep.join(' ');
if (next !== tip.className) tip.className = next;
}
function scheduleReposition() {
if (!open || repositionQueued) return;
repositionQueued = true;
var raf = (typeof window.requestAnimationFrame === 'function')
? window.requestAnimationFrame.bind(window)
: function (fn) { setTimeout(fn, 80); };
raf(function () {
repositionQueued = false;
if (open) layoutTip();
});
}
function bindReposition() {
window.addEventListener('scroll', scheduleReposition, true);
window.addEventListener('resize', scheduleReposition);
}
function unbindReposition() {
window.removeEventListener('scroll', scheduleReposition, true);
window.removeEventListener('resize', scheduleReposition);
}

function hide() {
open = false;
owned.hover = owned.focus = owned.click = false;
unbindReposition();
tip.removeAttribute('data-state');
live.textContent = '';
}

function acquire(reason) {
owned[reason] = true;
if (open) return;
open = true;
show();
}

function release(reason) {
owned[reason] = false;
if (open && !holding()) hide();
}

function onFocus() { acquire('focus'); }

function onBlur() {
release('focus');
release('click');
}

function onMouseEnter() {
if (recentTouch()) return;
acquire('hover');
}
function onMouseLeave() {

if (hoverGrace) { global.clearTimeout(hoverGrace); }
hoverGrace = global.setTimeout(function () {
hoverGrace = null;
release('hover');
}, 80);
}
var hoverGrace = null;
function tipEnter() {
if (hoverGrace) { global.clearTimeout(hoverGrace); hoverGrace = null; }
if (!owned.hover) acquire('hover');
}
function tipLeave() {
if (hoverGrace) { global.clearTimeout(hoverGrace); }
hoverGrace = global.setTimeout(function () {
hoverGrace = null;
release('hover');
}, 80);
}

function onClick(e) {
e.stopPropagation();
if (owned.click) { hide(); return; }
owned.click = true;
if (open) return;
acquire('click');
}

el.addEventListener('focus', onFocus);
el.addEventListener('blur', onBlur);
el.addEventListener('mouseenter', onMouseEnter);
el.addEventListener('mouseleave', onMouseLeave);
el.addEventListener('click', onClick);

tip.addEventListener('mouseenter', tipEnter);
tip.addEventListener('mouseleave', tipLeave);

var dismiss = flDismissable({

escOn: [document],
inside: [el, tip],
when: function () { return open; },
onDismiss: function (ev, reason) {
hide();

if (reason === 'esc' && fr.target()) fr.restore();
}
});

var prevDescribed = el.getAttribute('aria-describedby');
el.setAttribute('aria-describedby', prevDescribed ? (prevDescribed + ' ' + id) : id);
var hadDataTooltip = el.hasAttribute('data-tooltip');
el.setAttribute('data-tooltip', text);

function destroy() {
el.removeEventListener('focus', onFocus);
el.removeEventListener('blur', onBlur);
el.removeEventListener('mouseenter', onMouseEnter);
el.removeEventListener('mouseleave', onMouseLeave);
el.removeEventListener('click', onClick);
unbindReposition();
dismiss.destroy();
if (prevDescribed) el.setAttribute('aria-describedby', prevDescribed);
else el.removeAttribute('aria-describedby');
if (!hadDataTooltip) el.removeAttribute('data-tooltip');
if (tip.parentNode) tip.parentNode.removeChild(tip);
if (live.textContent === text) live.textContent = '';
open = false;
owned.hover = owned.focus = owned.click = false;
}

el.tooltipInstance = { el: el, tip: tip, text: text, destroy: destroy, reensureLive: reensureLive };
}

function detach(el) {
if (!el || !el.tooltipInstance) return;
var inst = el.tooltipInstance;
if (inst && inst.destroy) inst.destroy();
try {
delete el.tooltipInstance;
} catch (e) {
el.tooltipInstance = null;
}
}

global.Tooltip = { attach: attach, detach: detach, setLabels: setLabels };
})(_scope);
export const Tooltip = _exports.Tooltip;
export default Tooltip;
