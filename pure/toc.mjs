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

function raf(fn) {
return (global.requestAnimationFrame || function (f) {
return global.setTimeout(f, 16);
})(fn);
}

function init(opts) {
opts = opts || {};
var linkSel = opts.links || '.toc a';
var secSel = opts.sections || 'h2[id]';

var linkEls = document.querySelectorAll(linkSel);
var sections = document.querySelectorAll(secSel);
if (!linkEls.length || !sections.length) { return function () {}; }

var map = {};
for (var i = 0; i < linkEls.length; i++) {
var href = linkEls[i].getAttribute('href') || '';
if (href.charAt(0) === '#') { map[href.slice(1)] = linkEls[i]; }
}

function mark(id) {
for (var k in map) {
if (Object.prototype.hasOwnProperty.call(map, k)) {
map[k].removeAttribute('aria-current');
}
}
if (map[id]) { map[id].setAttribute('aria-current', 'true'); }
}

function currentId() {
var y = global.pageYOffset || document.documentElement.scrollTop || 0;

var line = y + 100;
var found = sections[0];
for (var n = 0; n < sections.length; n++) {
var r = sections[n].getBoundingClientRect();
if (r.top + y <= line) { found = sections[n]; } else { break; }
}

var doc = document.documentElement;
if (global.innerHeight + y >= doc.scrollHeight - 2 && sections.length) {
found = sections[sections.length - 1];
}
return found ? found.id : null;
}

var ticking = false;
function update() {
if (ticking) { return; }
ticking = true;
raf(function () {
ticking = false;
var id = currentId();
if (id) { mark(id); }
});
}

global.addEventListener('scroll', update, { passive: true });
global.addEventListener('resize', update);

global.addEventListener('hashchange', update);
update();

return function () {
global.removeEventListener('scroll', update);
global.removeEventListener('resize', update);
global.removeEventListener('hashchange', update);
};
}

global.Toc = { init: init };

})(_scope);
export const Toc = _exports.Toc;
export default Toc;
