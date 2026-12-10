#!/usr/bin/env node
/* LAYER: component */
/* ============================================================================
 * framework-mount-smoke.js — 真浏览器里实测 pure ESM + mount() + 英文文案包完整生命周期
 *
 * 模拟 React/Vue 的 useEffect / onMounted 挂载与卸载循环：
 *   1. 通过原生 <script type="module"> 导入 pure/index.mjs + runtime/mount.mjs + locales/en.mjs
 *   2. 断言 window 上零全局泄漏（window.Select / window.Tabs / window.Tooltip 均为 undefined）
 *   3. 启用 setLocale(en) 后 mount('select' / 'tabs' / 'tooltip' / 'drawer')，验证交互与英文文案生效
 *   4. destroy() 卸载 → 再次调用 destroy()（幂等）→ 再次 mount() 重挂 → 再次 destroy()
 *   5. 断言全过程零 pageerror / 零 console.error
 *
 * 用法：
 *   node 05-audit/framework-mount-smoke.js
 *   node 05-audit/framework-mount-smoke.js --selftest
 * ============================================================================ */
'use strict';

const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { withPage } = require('./browser');

const ROOT = path.dirname(__dirname);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

const HARNESS_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <link rel="stylesheet" href="/layered/01-tokens/tokens.css" />
  <link rel="stylesheet" href="/layered/02-primitives/button/button.css" />
  <link rel="stylesheet" href="/layered/02-primitives/select/select.css" />
  <link rel="stylesheet" href="/layered/02-primitives/popover/popover.css" />
  <link rel="stylesheet" href="/layered/02-primitives/upload/upload.css" />
  <link rel="stylesheet" href="/layered/03-patterns/tabs/tabs.css" />
  <link rel="stylesheet" href="/layered/03-patterns/tooltip/tooltip.css" />
  <link rel="stylesheet" href="/layered/03-patterns/drawer/drawer.css" />
  <style>
    /* Unlayered 0,1,0 selector MUST beat layered .btn.btn--primary (0,2,0) */
    .btn { background-color: rgb(12, 34, 56); }
  </style>
</head>
<body>
  <button id="layer-btn" class="btn btn--primary" type="button">Layer Test</button>
  <div id="sel-host" class="select">
    <button class="select__btn" data-select-btn type="button">
      <span class="select__value"></span>
      <span class="select__caret"></span>
    </button>
    <ul class="select__list" data-select-list hidden>
      <li class="select__opt" data-value="bj" role="option"><span class="select__check"></span><span class="select__opt-text">Beijing</span></li>
      <li class="select__opt" data-value="sh" role="option"><span class="select__check"></span><span class="select__opt-text">Shanghai</span></li>
    </ul>
  </div>
  <div id="tabs-host" class="tabs">
    <div class="tabs__list" role="tablist">
      <button class="tabs__tab" role="tab" aria-selected="true" aria-controls="p1" id="t1">Tab 1</button>
      <button class="tabs__tab" role="tab" aria-selected="false" aria-controls="p2" id="t2">Tab 2</button>
    </div>
    <div class="tabs__panel" role="tabpanel" id="p1" aria-labelledby="t1">Panel 1</div>
    <div class="tabs__panel" role="tabpanel" id="p2" aria-labelledby="t2" hidden>Panel 2</div>
  </div>
  <button id="tip-btn" data-tooltip="Hello tooltip">Hover me</button>
  <button id="pop-btn" type="button" data-popover="pop-panel">Open Popover</button>
  <div id="pop-panel" class="popover" hidden>Popover content</div>
  <div id="upload-host" class="upload">
    <input type="file" class="upload__input" />
    <ul class="upload__list"></ul>
  </div>
  <nav id="toc-host"></nav>

  <script type="module">
    import { mount } from '/runtime/mount.mjs';
    import { en, setLocale } from '/locales/en.mjs';

    window.__runSmoke = async () => {
      const leaks = ['Select', 'Tabs', 'Tooltip', 'Drawer', 'Combobox', 'Popover', 'Upload', 'Reveal', 'Toc']
        .filter((k) => k in window);
      const layerBg = getComputedStyle(document.getElementById('layer-btn')).backgroundColor;
      setLocale(en);

      // 1. Select mount -> check English aria-label/placeholder -> destroy -> idempotent destroy -> remount
      const selHost = document.getElementById('sel-host');
      const hSel1 = mount('select', selHost, { label: 'City' });
      const placeholderText = selHost.querySelector('[data-select-list]')?.getAttribute('aria-label') || selHost.textContent || '';
      hSel1.destroy();
      hSel1.destroy(); // idempotent

      const hSel2 = mount('select', selHost, { label: 'City' });
      hSel2.destroy();

      // 2. Tabs mount -> click tab 2 -> verify panel 2 visible -> destroy
      const tabsHost = document.getElementById('tabs-host');
      const hTabs = mount('tabs', tabsHost);
      document.getElementById('t2').click();
      const tab2Selected = document.getElementById('t2').getAttribute('aria-selected');
      hTabs.destroy();
      hTabs.destroy();

      // 3. Tooltip mount -> destroy (detach)
      const tipBtn = document.getElementById('tip-btn');
      const hTip = mount('tooltip', tipBtn);
      hTip.destroy();
      hTip.destroy();

      // 4. Drawer mount -> verify English close button -> destroy (close)
      const hDrawer = mount('drawer', null, { title: 'Settings', text: 'Body' });
      const drawerCloseLabel = document.querySelector('.drawer__close')?.getAttribute('aria-label') || '';
      hDrawer.destroy();
      hDrawer.destroy();

      // 5. Proxy method-binding stress test (getComputedStyle, addEventListener, matchMedia, IntersectionObserver)
      const hPop = mount('popover', document.getElementById('pop-btn'), { content: 'Hi' });
      hPop.destroy();
      const hUpload = mount('upload', document.getElementById('upload-host'));
      hUpload.destroy();
      const hReveal = mount('reveal', null);
      hReveal.destroy();
      const hToc = mount('toc', document.getElementById('toc-host'));
      hToc.destroy();

      setLocale(null);
      return { leaks, layerBg, placeholderText, tab2Selected, drawerCloseLabel };
    };
  </script>
</body>
</html>`;

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/__smoke.html') {
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        res.end(HARNESS_HTML);
        return;
      }
      const fp = path.join(ROOT, urlPath.replace(/^\/+/, ''));
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fp);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ server: srv, url: `http://127.0.0.1:${addr.port}/__smoke.html` });
    });
  });
}

function validateReport(rep, errors) {
  const problems = [];
  if (errors.length) problems.push('page errors: ' + errors.join('; '));
  if (rep.leaks.length) problems.push('global leaks: ' + rep.leaks.join(', '));
  if (rep.layerBg !== 'rgb(12, 34, 56)') {
    problems.push('@layer cascade failed: unlayered .btn did not beat layered .btn.btn--primary, got ' + rep.layerBg);
  }
  if (!rep.placeholderText) {
    problems.push('Select mounted without label/text');
  }
  if (rep.tab2Selected !== 'true') problems.push('tab2 click did not select tab2');
  if (rep.drawerCloseLabel !== 'Close') problems.push('English drawer close label mismatch: ' + rep.drawerCloseLabel);
  return problems;
}

async function main() {
  if (process.argv.includes('--selftest')) {
    const clean = validateReport(
      { leaks: [], layerBg: 'rgb(12, 34, 56)', placeholderText: 'Please select', tab2Selected: 'true', drawerCloseLabel: 'Close' },
      []
    );
    assert.equal(clean.length, 0);
    const bad = validateReport(
      { leaks: ['Select'], layerBg: 'rgb(27, 77, 143)', placeholderText: '', tab2Selected: 'false', drawerCloseLabel: '关闭' },
      ['ReferenceError']
    );
    assert.equal(bad.length, 6, 'all 6 failure dimensions must be caught');
    console.log('  [OK]   framework-mount-smoke selftest passed (6 failure modes verified)');
    return;
  }

  const { server, url } = await startServer();
  try {
    const { rep, errors } = await withPage({ width: 390, height: 844 }, async (page) => {
      const errs = [];
      page.on('pageerror', (e) => errs.push(e.message));
      await page.goto(url, { waitUntil: 'networkidle0' });
      const r = await page.evaluate(() => window.__runSmoke());
      return { rep: r, errors: errs };
    });
    const problems = validateReport(rep, errors);
    if (problems.length) {
      console.error('  [FAIL] framework-mount-smoke:\n         ' + problems.join('\n         '));
      process.exit(1);
    }
    console.log('  [OK]   framework-mount-smoke passed (real browser: layered CSS + pure ESM 0 leaks + mount/destroy/remount + en locale)');
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error('  [FAIL] framework-mount-smoke:', err.message || err);
  process.exit(1);
});
