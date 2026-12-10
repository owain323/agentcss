/* agentcss/locales/en.js — Classic <script> English labels preset (ES5-safe) */
(function (global) {
  'use strict';

  var en = {
    pagination: {
      nav: 'Pagination',
      prev: 'Previous page',
      next: 'Next page',
      page: function (page, isCurrent) {
        return isCurrent ? 'Page ' + page + ', current page' : 'Page ' + page;
      },
      status: function (page, pages) {
        return 'Page ' + page + ' of ' + pages;
      },
      live: function (page, pages) {
        return 'Switched to page ' + page + ' of ' + pages;
      }
    },
    upload: {
      pending: 'Pending',
      done: 'Uploaded',
      error: 'Upload failed',
      remove: function (name) { return 'Remove ' + name; },
      uploading: function (pct) { return 'Uploading ' + pct + '%'; },
      countMax: function (n) { return 'At most ' + n + ' files allowed'; },
      sizeMax: function (limit) { return 'File size must not exceed ' + limit; },
      type: 'Unsupported file type',
      folder: 'Folders are not supported',
      none: function (reason) { return 'No files added: ' + reason; },
      noDrop: 'Drag and drop is not supported here; please use the file picker',
      noDropShort: 'Drop not supported',
      summary: function (added, total, rejected) {
        return rejected
          ? 'Added ' + added + ' (' + rejected + ' rejected), ' + total + ' total'
          : 'Added ' + added + ', ' + total + ' total';
      },
      removed: function (name, rest) { return 'Removed ' + name + ', ' + rest + ' remaining'; }
    },
    drawer: { dialog: 'Drawer', close: 'Close' },
    overlay: { closeToast: 'Close notification' },
    select: { option: 'Option', placeholder: 'Please select' },
    combobox: {
      suggest: 'Suggestions',
      input: 'Search or select',
      noMatch: function (query) { return 'No matches for "' + query + '"'; },
      empty: 'No options available'
    },
    tree: { tree: 'Tree' },
    dropdown: { menu: 'Menu' },
    dateRange: {
      requiredEnd: 'Please select an end date',
      requiredStart: 'Please select a start date',
      order: function (from, to) { return 'Start date (' + from + ') cannot be later than end date (' + to + ')'; },
      min: function (min) { return 'Date cannot be earlier than ' + min; },
      max: function (max) { return 'Date cannot be later than ' + max; }
    },
    nav: { open: 'Open navigation menu', close: 'Close navigation menu' },
    bar: {
      series: function (index) { return 'Series ' + (index + 1); },
      clipped: function (n, isStack, max) {
        return isStack
          ? n + ' stacked bars clipped at max ' + max
          : n + ' bars clipped at max ' + max;
      }
    },
    modelViewer: {
      load: 'Load 3D model',
      placeholder: '3D model preview',
      hintBefore: 'Drag to rotate',
      hintBetween: '·',
      hintStrong: 'Scroll',
      hintTail: 'to zoom',
      downloading: function (pct) { return 'Downloading ' + pct + '%'; },
      noWebGL: 'WebGL is not available in this browser'
    }
  };

  var active = null;
  global.AgentCSSLocales = global.AgentCSSLocales || {};
  global.AgentCSSLocales.en = en;
  global.AgentCSSLocale = {
    set: function (loc) { active = loc || null; },
    get: function (comp) { return !active ? undefined : (comp ? active[comp] : active); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
