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
  popover: { comp: () => Pure.Popover, mode: 'create' },
  'form-validation': { comp: () => Pure.FormValidation, mode: 'attach-or-create' },
  accordion: { comp: () => Pure.Accordion, mode: 'construct' },
  tabs: { comp: () => Pure.Tabs, mode: 'construct' },
  upload: { comp: () => Pure.Upload, mode: 'construct' },
  nav: { comp: () => Pure.Nav, mode: 'attach' },
  tooltip: { comp: () => Pure.Tooltip, mode: 'tooltip' },
  toc: { comp: () => Pure.Toc, mode: 'attach-or-create' },
  reveal: { comp: () => Pure.Reveal, mode: 'attach-or-create' },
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
 * @param {HTMLElement|null} el Target root element (ignored for 'drawer' / 'overlay-*')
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
    case 'tooltip':
      instance = Comp.attach(el, merged);
      teardown = () => {
        if (instance && typeof instance.destroy === 'function') instance.destroy();
        else if (typeof Comp.detach === 'function') Comp.detach(el);
      };
      break;
    case 'attach-or-create':
      if (typeof Comp.create === 'function') instance = Comp.create(el, merged);
      else if (typeof Comp.attach === 'function') instance = Comp.attach(el, merged);
      else if (typeof Comp.init === 'function') instance = Comp.init(el, merged);
      else if (typeof Comp === 'function') instance = new Comp(el, merged);
      teardown = () => {
        if (instance && typeof instance.destroy === 'function') instance.destroy();
        else if (typeof Comp.detach === 'function') Comp.detach(el);
      };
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
export default mount;
