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

var SELECTOR = '[data-reveal]';
var GROUP_SELECTOR = '[data-reveal-children]';
var STAGGER_MS = 40;
var STAGGER_CAP = 6;
var THRESHOLD = 0.15;
var WATCHDOG_MS = 2000;
var RESCAN_MS = 120;
var observer = null;
var watchdog = null;
var mo = null;
var rescanTimer = null;

function each(list, fn) {
for (var i = 0; i < list.length; i++) { fn(list[i], i); }
}

function reduced() {
return !!(global.matchMedia &&
global.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function markDone(el) { el.setAttribute('data-reveal-done', ''); }
function clearDone(el) { el.removeAttribute('data-reveal-done'); }

function prepareGroups() {
var groups = document.querySelectorAll(GROUP_SELECTOR);
each(groups, function (group) {
var dir = group.getAttribute('data-reveal-children') || 'up';
var kids = group.children;
for (var i = 0; i < kids.length; i++) {
var k = kids[i];
if (!k.hasAttribute('data-reveal')) {
k.setAttribute('data-reveal', dir);
}
if (!k.hasAttribute('data-reveal-delay')) {
var step = i < STAGGER_CAP ? i : STAGGER_CAP;
k.style.setProperty('--reveal-delay', (step * STAGGER_MS) + 'ms');
}
}
});
}

function revealAll() {
each(document.querySelectorAll(SELECTOR), markDone);
}

function inViewport(el) {
var vh = global.innerHeight || document.documentElement.clientHeight || 0;
var r = el.getBoundingClientRect();
return r.bottom > 0 && r.top < vh;
}

function watchdogSweep() {
watchdog = null;
each(document.querySelectorAll(SELECTOR), function (el) {
if (el.hasAttribute('data-reveal-done')) { return; }
if (inViewport(el)) { markDone(el); }
});
}

function teardown() {
if (watchdog) { global.clearTimeout(watchdog); watchdog = null; }
if (observer) { observer.disconnect(); observer = null; }
if (mo) { mo.disconnect(); mo = null; }
if (rescanTimer) { global.clearTimeout(rescanTimer); rescanTimer = null; }
each(document.querySelectorAll(SELECTOR), function (el) {
clearDone(el);
});
document.documentElement.removeAttribute('data-reveal-ready');
}

function rescanNow() {
rescanTimer = null;
if (!observer) { return; }
prepareGroups();
each(document.querySelectorAll(SELECTOR), function (el) {
if (!el.hasAttribute('data-reveal-done')) { observer.observe(el); }
});
}

function armRescan() {
if (!('MutationObserver' in global)) { return; }
mo = new global.MutationObserver(function () {
if (!rescanTimer) { rescanTimer = global.setTimeout(rescanNow, RESCAN_MS); }
});
mo.observe(document.documentElement, { childList: true, subtree: true });
}

function enable() {
var root = document.documentElement;
if (observer) { return true; }

prepareGroups();
root.setAttribute('data-reveal-ready', '');

if (!('IntersectionObserver' in global) || reduced()) {
revealAll();
return true;
}

try {
observer = new global.IntersectionObserver(function (entries) {
for (var i = 0; i < entries.length; i++) {
var en = entries[i];
if (en.isIntersecting) {
markDone(en.target);
if (!en.target.hasAttribute('data-reveal-repeat')) {
observer.unobserve(en.target);
}
} else if (en.target.hasAttribute('data-reveal-repeat')) {
clearDone(en.target);
}
}
}, { threshold: THRESHOLD, rootMargin: '0px 0px -8% 0px' });

each(document.querySelectorAll(SELECTOR), function (el) {
observer.observe(el);
});
} catch (e) {
if (observer) {
try { observer.disconnect(); } catch (e2) { observer = null; }
observer = null;
}
revealAll();
return true;
}

if (!watchdog) {
watchdog = global.setTimeout(watchdogSweep, WATCHDOG_MS);
}
armRescan();
return true;
}

function disable() {
teardown();
revealAll();
}

function replay() {
teardown();
return enable();
}

global.Reveal = { enable: enable, disable: disable, replay: replay };

function auto() {
if (document.documentElement.hasAttribute('data-reveal-auto')) {
enable();
}
}

if (typeof document === 'undefined') return;
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', auto, false);
} else {
auto();
}
})(_scope);
export const Reveal = _exports.Reveal;
export default Reveal;
