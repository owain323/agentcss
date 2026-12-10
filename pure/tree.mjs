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

var flRoving = function (opts) {
var opt = opts || {};
var container = opt.container;
var all = opt.items || function () { return []; };
var movable = opt.movable || all;
var nodeOf = opt.nodeOf || function (x) { return x; };
var axis = opt.axis || 'x';
var loop = opt.loop !== false;
var homeEnd = opt.homeEnd !== false;

var roveTab = opt.tabindex !== false;
var onMove = opt.onMove || function () {};

function rove(target) {
if (!roveTab) return target;
var l = all() || [];
for (var i = 0; i < l.length; i++) {
var n = nodeOf(l[i]);
if (!n || !n.setAttribute) continue;
n.setAttribute('tabindex', n === target ? '0' : '-1');
}
return target;
}

function step(i, d) {
var n = (movable() || []).length;
if (!n) return -1;
if (loop) return ((i + d) % n + n) % n;
var t = i + d;
return (t < 0 || t >= n) ? -1 : t;
}

function indexOfNode(node) {
var l = movable() || [];
for (var i = 0; i < l.length; i++) {
if (nodeOf(l[i]) === node) return i;
}
return -1;
}

function onKey(e) {
var l = movable() || [];
if (!l.length) return;
var i = indexOfNode(e.target);
if (i < 0) return;
var k = e.key;
var c = e.keyCode;
var next = -1;
var reason = 'step';

if (axis === 'y') {
if (k === 'ArrowDown' || c === 40) next = step(i, 1);
else if (k === 'ArrowUp' || c === 38) next = step(i, -1);
} else {
if (k === 'ArrowRight' || c === 39) next = step(i, 1);
else if (k === 'ArrowLeft' || c === 37) next = step(i, -1);
}
if (homeEnd && (k === 'Home' || c === 36)) { next = 0; reason = 'home'; }
else if (homeEnd && (k === 'End' || c === 35)) { next = l.length - 1; reason = 'end'; }

if (next < 0 || next >= l.length) return;

if (e.preventDefault) e.preventDefault();
if (e.stopPropagation) e.stopPropagation();
onMove(next, l[next], reason);
}

if (container) container.addEventListener('keydown', onKey);

return {
rove: rove,
step: step,
indexOf: indexOfNode,
destroy: function () {
if (container) container.removeEventListener('keydown', onKey);
},
};
};

var flTypeahead = function (opts) {
var opt = opts || {};
var items = opt.items || function () { return []; };
var textOf = opt.textOf || function (x) { return String((x && x.textContent) || ''); };
var usable = opt.usable || function () { return true; };
var timeout = opt.timeout || 500;
var onHit = opt.onHit || function () {};
var buf = '';
var timer = null;
var last = -1;

function stop() {
if (timer) { clearTimeout(timer); timer = null; }
}

function repeated(s) {
if (s.length < 2) return false;
for (var i = 1; i < s.length; i++) {
if (s.charAt(i) !== s.charAt(0)) return false;
}
return true;
}

function find(needle) {
var l = items() || [];
var n = l.length;
if (!n) return -1;
for (var k = 0; k < n; k++) {
var i = (last + 1 + k) % n;
if (!usable(l[i])) continue;
if (textOf(l[i]).toLowerCase().indexOf(needle) === 0) return i;
}
return -1;
}

function type(ch) {
if (!ch) return -1;
buf += String(ch).toLowerCase();
stop();
timer = setTimeout(clear, timeout);
var needle = repeated(buf) ? buf.charAt(0) : buf;
var i = find(needle);
if (i >= 0) {
last = i;
onHit(i, (items() || [])[i], buf);
}
return i;
}

function clear() {
buf = '';
stop();
}

return {
type: type,
clear: clear,
buffer: function () { return buf; },

setLast: function (i) {
if (typeof i === 'number' && i >= -1 && i < (items() || []).length) {
last = i;
}
},
destroy: function () { stop(); },
};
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
tree: '树形视图'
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

var origHTML = root.innerHTML;
var applied = { cls: false, role: false, label: false };
root.classList.add('tree'); applied.cls = true;
if (!root.getAttribute('role')) {
root.setAttribute('role', 'tree'); applied.role = true;
}
if (!root.getAttribute('aria-label') && !root.getAttribute('aria-labelledby')) {
root.setAttribute('aria-label', opt.label || L.tree); applied.label = true;
}

var items = [];
Array.prototype.forEach.call(root.querySelectorAll('li'), function (li) {
if (li.className.indexOf('tree__item') < 0) {
li.className = (li.className ? li.className + ' ' : '') + 'tree__item';
}
li.setAttribute('role', 'treeitem');
var kids = li.querySelector(':scope > ul');
if (kids) {

if (!kids.getAttribute('role')) kids.setAttribute('role', 'group');
li.setAttribute('aria-expanded', kids.hidden ? 'false' : 'true');
}
var node = li.querySelector(':scope > .tree__node') || li.firstElementChild;
if (node) {
node.setAttribute('role', 'none');

if (!node.querySelector('.tree__marker')) {
var m = document.createElement('span');
m.className = 'tree__marker';
m.setAttribute('aria-hidden', 'true');
node.insertBefore(m, node.firstChild);
}
}

li.setAttribute('tabindex', '-1');
if (!li.hasAttribute('aria-selected')) li.setAttribute('aria-selected', 'false');
items.push({ li: li, node: node, ul: kids });
});

var cur = -1;
function visible() {
return items.filter(function (it) {
return it.li && it.li.offsetParent !== null;
});
}

function focusAt(i) {
var list = visible();
if (!list.length) return;
if (i < 0) i = list.length - 1;
if (i >= list.length) i = 0;
roving.rove(list[i].li);
list[i].li.focus();
cur = i;
}
function current() {
var list = visible();
return cur >= 0 && cur < list.length ? list[cur] : null;
}

var roving = flRoving({
container: root,
items: function () { return items; },
movable: function () { return visible(); },
nodeOf: function (it) { return it.li; },
axis: 'y',
onMove: function (i) { focusAt(i); },
});

var typeahead = flTypeahead({
items: function () { return visible(); },
textOf: function (it) { return String((it && it.node && it.node.textContent) || '').trim(); },
onHit: function (i) { focusAt(i); },
});
function setExpanded(it, open) {
if (!it.ul) return;
it.li.setAttribute('aria-expanded', open ? 'true' : 'false');
it.ul.hidden = !open;
}

function onRootFocusin(e) {

var itemEl = closest(e.target, '[role="treeitem"]');
if (!itemEl) return;
var list = visible();
for (var i = 0; i < list.length; i++) {
if (list[i].li === itemEl) {
cur = i;

typeahead.setLast(i);
break;
}
}
}
root.addEventListener('focusin', onRootFocusin);

function onRootKeydown(e) {
var k = e.key;
var it = current();
if (!it) return;

if (k === 'ArrowRight') {
e.preventDefault();
if (it.ul && it.li.getAttribute('aria-expanded') === 'false') {
setExpanded(it, true);
} else if (it.ul) {
focusAt(cur + 1);
}
return;
}
if (k === 'ArrowLeft') {
e.preventDefault();
if (it.ul && it.li.getAttribute('aria-expanded') === 'true') {
setExpanded(it, false);
} else {

var vis = visible();
for (var i = cur - 1; i >= 0; i--) {
if (vis[i].li.contains(it.li)) { focusAt(i); return; }
}
}
return;
}

if (k === '*') {
e.preventDefault();
var lvl = levelOf(it);
visible().forEach(function (x) {
if (x.ul && levelOf(x) === lvl) setExpanded(x, true);
});
return;
}

if (k === 'Enter') {
e.preventDefault();
if (it.ul) setExpanded(it, it.li.getAttribute('aria-expanded') !== 'true');
if (opt.onActivate) opt.onActivate(it);
return;
}
if (k === ' ' || k === 'Spacebar') {
e.preventDefault();
select(it);
return;
}

if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey &&
k !== ' ') {
e.preventDefault();
typeahead.type(k);
}
}
root.addEventListener('keydown', onRootKeydown);

function select(it) {

items.forEach(function (x) { x.li.setAttribute('aria-selected', 'false'); });
it.li.setAttribute('aria-selected', 'true');
flEmit(root, 'fl-select', { value: it.node.getAttribute('data-value') ||
it.node.textContent.replace(/^\s+|\s+$/g, ''),
item: it });
if (opt.onSelect) opt.onSelect(it);
}

function onRootClick(e) {

var node = closest(e.target, '.tree__node');
if (!node || !root.contains(node)) return;
var list = visible();
for (var i = 0; i < list.length; i++) {
if (list[i].node === node) { focusAt(i); break; }
}
var it = current();
if (it) {

if (closest(e.target, '.tree__marker') && it.ul) {
setExpanded(it, it.li.getAttribute('aria-expanded') !== 'true');
} else {
select(it);
}
}
}
root.addEventListener('click', onRootClick);

var firstVisible = visible()[0];
if (firstVisible) roving.rove(firstVisible.node);

return {
focusAt: focusAt,
get selected() { return current(); },
destroy: function () {
roving.destroy();
typeahead.destroy();
root.removeEventListener('focusin', onRootFocusin);
root.removeEventListener('keydown', onRootKeydown);
root.removeEventListener('click', onRootClick);

root.innerHTML = origHTML;
if (applied.cls) root.classList.remove('tree');
if (applied.role) root.removeAttribute('role');
if (applied.label) root.removeAttribute('aria-label');
},
};
}

function levelOf(it) {
var n = 0, p = it.li.parentElement;
while (p && p !== document.body) {
if (p.getAttribute && p.getAttribute('role') === 'treeitem') n++;
p = p.parentElement;
}
return n;
}

global.Tree = { create: create };
})(_scope);
export const Tree = _exports.Tree;
export default Tree;
