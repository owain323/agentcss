/**
 * agentcss/mount — Unified, idempotent component lifecycle wrapper
 *
 * Bridges all four component invocation styles (`create` / `construct` / `attach` / `direct`)
 * into a single predictable contract for React, Vue, Svelte, and vanilla apps:
 *
 *   const handle = mount('select', el, { label: 'City' });
 *   handle.destroy(); // always safe, always idempotent
 *
 * Also automatically merges labels from `setLocale(en)` when `opts.labels` is not provided.
 */
import * as Pure from '../pure/index.mjs';
import { getLocale } from '../locales/en.mjs';

const LOCALE_KEY = {
  select: 'select',
  combobox: 'combobox',
  'date-range': 'dateRange',
  dropdown: 'dropdown',
  tree: 'tree',
  pagination: 'pagination',
  nav: 'nav',
  upload: 'upload',
  drawer: 'drawer',
  overlay: 'overlay',
  'overlay-dialog': 'overlay',
  'overlay-toast': 'overlay',
};

const REGISTRY = {
  select: { comp: () => Pure.Select, mode: 'create' },
  combobox: { comp: () => Pure.Combobox, mode: 'create' },
  'date-range': { comp: () => Pure.DateRange, mode: 'create' },
  dropdown: { comp: () => Pure.Dropdown, mode: 'create' },
  tree: { comp: () => Pure.Tree, mode: 'create' },
  pagination: { comp: () => Pure.Pagination, mode: 'create' },
  popover: { comp: () => Pure.Popover, mode: 'attach' },
  'form-validation': { comp: () => Pure.FormValidation, mode: 'init' },
  accordion: { comp: () => Pure.Accordion, mode: 'construct' },
  tabs: { comp: () => Pure.Tabs, mode: 'construct' },
  upload: { comp: () => Pure.Upload, mode: 'construct' },
  nav: { comp: () => Pure.Nav, mode: 'attach' },
  tooltip: { comp: () => Pure.Tooltip, mode: 'tooltip' },
  toc: { comp: () => Pure.Toc, mode: 'init-opts' },
  reveal: { comp: () => Pure.Reveal, mode: 'reveal' },
  drawer: { comp: () => Pure.Drawer, mode: 'drawer' },
  'overlay-dialog': { comp: () => Pure.Overlay, mode: 'overlay-dialog' },
  'overlay-toast': { comp: () => Pure.Overlay, mode: 'overlay-toast' },
};

function mergeLocale(name, opts) {
  const key = LOCALE_KEY[name];
  if (!key) return opts;
  const loc = getLocale(key);
  if (!loc) return opts;
  const base = opts && typeof opts === 'object' ? opts : {};
  return { ...base, labels: { ...loc, ...(base.labels || {}) } };
}

/**
 * Mount an agentcss interactive component with a unified `{ instance, destroy }` handle.
 *
 * @param {string} name Component id (e.g. 'select', 'tabs', 'tooltip', 'drawer')
 * @param {HTMLElement|null} el Target root element (ignored for 'drawer' / 'overlay-*' / 'reveal' / 'toc')
 * @param {object} [opts] Component options
 * @returns {{ instance: any, destroy: () => void }}
 */
export function mount(name, el, opts) {
  const entry = REGISTRY[name];
  if (!entry) {
    throw new Error(`agentcss/mount: unknown component "${name}". Available: ${Object.keys(REGISTRY).join(', ')}`);
  }
  const Comp = entry.comp();
  const merged = mergeLocale(name, opts);
  let instance = null;
  let teardown = () => {};

  switch (entry.mode) {
    case 'create':
      instance = Comp.create(el, merged);
      teardown = () => { if (instance && typeof instance.destroy === 'function') instance.destroy(); };
      break;
    case 'construct':
      instance = new Comp(el, merged);
      teardown = () => { if (instance && typeof instance.destroy === 'function') instance.destroy(); };
      break;
    case 'attach':
      instance = Comp.attach(el, merged);
      teardown = () => { if (instance && typeof instance.destroy === 'function') instance.destroy(); };
      break;
    case 'tooltip': {
      /* 🔴 `Tooltip.attach(el, text, place)` 的第二个形参是**文案字符串**，
         不是 opts 包（0.29.1 修）。原实现直传 `mergeLocale(...)` 的结果：
           · `mount('tooltip', el)`            ⇒ text 是 undefined ⇒ attach 直接 return，
                                                 **什么都没挂上**，而 destroy 也不报错；
           · `mount('tooltip', el, {text:'x'})` ⇒ text 是一个对象 ⇒
                                                 `tip.textContent = '[object Object]'`。
         两种都是静默的。这里把三种写法统一收口。
         ⚠️ fallback 到 `data-tooltip` 是必要的：tooltip.js 没有自动初始化，
            那个属性**由 attach 自己写入**，所以声明式用法只能靠 mount 读它。 */
      const t = (typeof merged === 'string')
        ? merged
        : (merged && typeof merged === 'object' && merged.text != null ? merged.text
          : (el && el.getAttribute ? el.getAttribute('data-tooltip') : null));
      const place = (merged && typeof merged === 'object') ? merged.place : null;
      instance = Comp.attach(el, t, place);
      teardown = () => {
        if (instance && typeof instance.destroy === 'function') instance.destroy();
        else if (typeof Comp.detach === 'function') Comp.detach(el);
      };
      break;
    }
    case 'init':
      instance = Comp.init(el, merged);
      /* 🔴 `init` 核有两种返回形态（0.29.1）：
         ① 带 destroy 的实例 —— FormValidation.init(form, opts) 就是这种；
         ② **清理函数本身** —— Toc.init(opts) 返回的是
            `function () { removeEventListener × 3 }`。
         原判据只认 ①（`typeof instance.destroy === 'function'`）⇒ 对 ② 恒假
         ⇒ teardown 空转，而 Toc 挂的是 **window** 上的 scroll / resize /
         hashchange 三个监听：`mount('toc').destroy()` 之后永久留存。
         （实测：`listenerNet` 在 window 上 +3，且不随实例销毁回落。） */
      teardown = () => {
        if (typeof instance === 'function') instance();
        else if (instance && typeof instance.destroy === 'function') instance.destroy();
      };
      break;
    case 'init-opts':
      /* 🔴 只收 opts、**没有 el 形参**的核（0.29.1）：
         `Toc.init(opts)` 扫的是 document 全局（`opts.links` / `opts.sections`），
         根本没有"根元素"概念。原实现走 `Comp.init(el, merged)`，
         把 el 塞进了 opts 位 ⇒ 调用方传的 `{ links, sections }` 被**整包丢弃**，
         而且静默（默认选择器恰好也有命中，所以"看起来是好的"）。
         ⚠️ 这类核不要试图把 el 塞进 opts.root —— 它不认这个字段，
            塞进去只是把"静默忽略"换个地方发生。 */
      instance = Comp.init(merged || {});
      teardown = () => {
        if (typeof instance === 'function') instance();
        else if (instance && typeof instance.destroy === 'function') instance.destroy();
      };
      break;
    case 'reveal':
      instance = Comp.enable(merged);
      teardown = () => { if (typeof Comp.disable === 'function') Comp.disable(); };
      break;
    case 'drawer':
      instance = Comp.open(merged);
      teardown = () => { if (instance && typeof instance.close === 'function') instance.close(); };
      break;
    case 'overlay-dialog':
      instance = Comp.dialog(merged);
      teardown = () => { if (instance && typeof instance.close === 'function') instance.close(); };
      break;
    case 'overlay-toast':
      instance = Comp.toast(merged);
      teardown = () => { if (instance && typeof instance.close === 'function') instance.close(); };
      break;
  }

  let disposed = false;
  return {
    instance,
    destroy() {
      if (disposed) return;
      disposed = true;
      teardown();
    },
  };
}

export const MOUNTABLE_COMPONENTS = Object.freeze(Object.keys(REGISTRY));
export const __REGISTRY_CONTRACT = Object.freeze(
  Object.fromEntries(Object.entries(REGISTRY).map(([k, v]) => [k, { comp: v.comp, mode: v.mode }]))
);
export default mount;
