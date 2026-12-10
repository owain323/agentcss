/**
 * agentcss/locales/en — Built-in English labels preset (zero runtime dependencies)
 *
 * Keys match the `*Labels` and `BarText` interfaces in `types/index.d.ts`,
 * verified by `05-audit/locale-gate.js`.
 *
 * Usage:
 *   import { en, setLocale, getLocale } from 'agentcss/locales/en';
 *   Select.create(el, { labels: en.select });
 *   // Or set a global default for `mount()` / custom wrappers:
 *   setLocale(en);
 */

export const en = {
  pagination: {
    nav: 'Pagination',
    prev: 'Previous page',
    next: 'Next page',
    page(page, isCurrent) {
      return isCurrent ? `Page ${page}, current page` : `Page ${page}`;
    },
    status(page, pages) {
      return `Page ${page} of ${pages}`;
    },
    live(page, pages) {
      return `Switched to page ${page} of ${pages}`;
    },
  },
  upload: {
    pending: 'Pending',
    done: 'Uploaded',
    error: 'Upload failed',
    remove(name) {
      return `Remove ${name}`;
    },
    uploading(pct) {
      return `Uploading ${pct}%`;
    },
    countMax(n) {
      return `At most ${n} files allowed`;
    },
    sizeMax(limit) {
      return `File size must not exceed ${limit}`;
    },
    type: 'Unsupported file type',
    folder: 'Folders are not supported',
    none(reason) {
      return `No files added: ${reason}`;
    },
    noDrop: 'Drag and drop is not supported here; please use the file picker',
    noDropShort: 'Drop not supported',
    summary(added, total, rejected) {
      return rejected
        ? `Added ${added} (${rejected} rejected), ${total} total`
        : `Added ${added}, ${total} total`;
    },
    removed(name, rest) {
      return `Removed ${name}, ${rest} remaining`;
    },
  },
  drawer: {
    dialog: 'Drawer',
    close: 'Close',
  },
  overlay: {
    closeToast: 'Close notification',
  },
  select: {
    option: 'Option',
    placeholder: 'Please select',
  },
  combobox: {
    suggest: 'Suggestions',
    input: 'Search or select',
    noMatch(query) {
      return `No matches for "${query}"`;
    },
    empty: 'No options available',
  },
  tree: {
    tree: 'Tree',
  },
  dropdown: {
    menu: 'Menu',
  },
  dateRange: {
    requiredEnd: 'Please select an end date',
    requiredStart: 'Please select a start date',
    order(from, to) {
      return `Start date (${from}) cannot be later than end date (${to})`;
    },
    min(min) {
      return `Date cannot be earlier than ${min}`;
    },
    max(max) {
      return `Date cannot be later than ${max}`;
    },
  },
  nav: {
    open: 'Open navigation menu',
    close: 'Close navigation menu',
  },
  bar: {
    series(index) {
      return `Series ${index + 1}`;
    },
    clipped(n, isStack, max) {
      return isStack
        ? `${n} stacked bars clipped at max ${max}`
        : `${n} bars clipped at max ${max}`;
    },
  },
  modelViewer: {
    load: 'Load 3D model',
    placeholder: '3D model preview',
    hintBefore: 'Drag to rotate',
    hintBetween: '·',
    hintStrong: 'Scroll',
    hintTail: 'to zoom',
    downloading(pct) {
      return `Downloading ${pct}%`;
    },
    noWebGL: 'WebGL is not available in this browser',
  },
};

let _activeLocale = null;

/** Set active default locale bundle (pass null to reset to built-in Chinese defaults). */
export function setLocale(locale) {
  _activeLocale = locale || null;
}

/** Get active locale bundle, or labels for a specific component key (e.g. 'select'). */
export function getLocale(component) {
  if (!_activeLocale) return undefined;
  return component ? _activeLocale[component] : _activeLocale;
}

export default en;
