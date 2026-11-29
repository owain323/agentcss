const _canary = require('./_canary.js');
if (process.env.FL_SKIP_CANARY !== '1') { try { _canary.assertOurs(); } catch (e) { /* :8000 不存在时门禁会自己报观测错误 */ } }
const kit = require('./contract-kit.js');
const fs = require('fs');
const path = require('path');
// ⭐ 库根用 __dirname 推导，不写死绝对路径（否则会泄漏本地目录结构）
const REPO = path.resolve(__dirname, '..');

/**
 * alert-check.js — 页内提示条契约
 *
 * ⭐ alert 是**纯展示**组件（不可点、不可聚焦；里面的 button 归 button 的契约管）
 *   ⇒ 通用契约里的「焦点环」「命中区」不适用，显式豁免并写明理由。
 *
 * 专属判据全部围绕这个组件**最容易做坏的四件事**：
 *   ① 只靠颜色区分语义（WCAG 1.4.1）  ② 页面加载时就在的 alert 带了 live 角色（载入时被连续打断）
 *   ③ 用了物理方向属性（RTL 下色条还在左边）  ④ 假装可点（:hover / cursor）
 *
 * ⚠️ demo 里的反例块（.box.bad / .cmp__bad）是**故意摆错**的标本，
 *    判据只看**正例**，不然门禁会被自己的反例打红。
 */
(async () => {
  const CSS = REPO + '/02-primitives/alert/alert.css';
  const css = kit.stripComments(fs.readFileSync(CSS, 'utf8'));

  const r = await kit.check({
    name: 'alert',
    url: 'http://127.0.0.1:8000/02-primitives/alert/demo.html',
    dir: REPO + '/02-primitives/alert',
    primary: '.alert',
    interactive: '.alert--none, .alert[role="button"], .alert[tabindex]',
    skipFocusRing: true,
    note: 'alert 是纯展示提示条，不可聚焦（专属判据里有"不可聚焦"一条兜着）',

    extra: {
      '不可聚焦（纯展示）': async (p) => p.evaluate(() => {
        const all = [...document.querySelectorAll('.alert')];
        if (!all.length) return { ok: false, note: 'demo 里没有 .alert' };
        const f = all.filter((e) => e.hasAttribute('tabindex') || e.hasAttribute('contenteditable'));
        return { ok: f.length === 0, note: all.length + ' 条，' + f.length + ' 条可聚焦' };
      }),

      '四种语义齐全': async (p) => p.evaluate(() => {
        const need = ['info', 'success', 'warning', 'danger'];
        const have = need.filter((k) => document.querySelector('.alert--' + k));
        return { ok: have.length === need.length, note: have.join(' ') + (have.length < 4 ? '（缺：' + need.filter((k) => have.indexOf(k) < 0).join(' ') + '）' : '') };
      }),

      /* ① 语义不能只靠颜色：正例里每条 alert 都要有标题文字 + 字形，且字形 aria-hidden（它是装饰，
         不然读屏会念「i」「叉」） */
      '正例：标题文字 + 字形都在，字形 aria-hidden': async (p) => p.evaluate(() => {
        const inBad = (e) => !!e.closest('.box.bad, .cmp__bad');
        const good = [...document.querySelectorAll('.alert')].filter((e) => !inBad(e));
        const probs = [];
        good.forEach((e, i) => {
          const t = e.querySelector('.alert__title');
          const ic = e.querySelector('.alert__icon');
          if (!t || !(t.textContent || '').trim()) probs.push('#' + (i + 1) + ' 无标题文字');
          if (!ic || !(ic.textContent || '').trim()) probs.push('#' + (i + 1) + ' 无字形');
          else if (ic.getAttribute('aria-hidden') !== 'true') probs.push('#' + (i + 1) + ' 字形没有 aria-hidden');
        });
        return { ok: good.length >= 4 && probs.length === 0,
                 note: good.length + ' 条正例' + (probs.length ? '；🔴 ' + probs.join('，') : '') };
      }),

      /* ① 四种语义的字形互不相同 —— 不然 warning 和 danger 在色觉障碍下仍然分不出 */
      '四种语义的字形互不相同': async (p) => p.evaluate(() => {
        const g = {};
        ['info', 'success', 'warning', 'danger'].forEach((k) => {
          const e = document.querySelector('.alert--' + k + ' .alert__icon');
          g[k] = e ? (e.textContent || '').trim() : '';
        });
        const vals = Object.keys(g).map((k) => g[k]);
        const uniq = new Set(vals);
        return { ok: vals.every(Boolean) && uniq.size === 4, note: JSON.stringify(g) };
      }),

      /* ② 页面加载时就在的 alert 不带 live 角色（反例块除外） */
      '静态 alert 不带 live 角色': async (p) => p.evaluate(() => {
        const inBad = (e) => !!e.closest('.box.bad, .cmp__bad');
        const live = [...document.querySelectorAll('.alert[role="alert"], .alert[role="status"], .alert[aria-live]')]
          .filter((e) => !inBad(e));
        return { ok: live.length === 0, note: live.length + ' 条正例带了 live 角色' };
      }),

      /* ③ RTL：CSS 里不许出现物理方向属性（色条 / 间距换边靠逻辑属性） */
      'CSS 没有物理方向属性（RTL 安全）': async () => {
        const bad = css.match(/\b(margin|padding|border)-(left|right)\b|\b(left|right)\s*:|text-align\s*:\s*(left|right)/g) || [];
        return { ok: bad.length === 0, note: bad.length ? '🔴 ' + bad.slice(0, 3).join(' | ') : '全部用 inline-start/end' };
      },

      /* ④ 不可点 ⇒ 不许有 :hover / cursor / transition（暗示"能点"） */
      '没有 :hover / cursor / transition（它不可点）': async () => {
        const rules = css.match(/[^{}]*:hover[^{}]*\{[^}]*\}/g) || [];
        const cur = css.match(/\bcursor\s*:/g) || [];
        const tr = css.match(/\btransition\s*:/g) || [];
        return { ok: !rules.length && !cur.length && !tr.length,
                 note: ':hover ' + rules.length + ' · cursor ' + cur.length + ' · transition ' + tr.length };
      },

      /* 不自带关闭按钮（README「不做什么」）：demo 正例里不该有 .alert__close / 关闭语义的 button */
      '没有关闭按钮（能关的提示归 toast/dialog）': async (p) => p.evaluate(() => {
        const inBad = (e) => !!e.closest('.box.bad, .cmp__bad');
        const x = [...document.querySelectorAll('.alert [class*="close"], .alert [aria-label*="关闭"], .alert [aria-label*="close" i]')]
          .filter((e) => !inBad(e));
        return { ok: x.length === 0, note: x.length + ' 个关闭控件' };
      }),

      /* 说明文字不撑破容器：窄屏下长词会换行，不产生横向溢出 */
      '长词不撑破容器': async (p) => p.evaluate(() => {
        const host = document.createElement('div');
        host.style.cssText = 'width:200px;position:absolute;left:0;top:0;';
        host.innerHTML = '<div class="alert alert--info"><span class="alert__icon" aria-hidden="true">i</span>'
          + '<div class="alert__body"><p class="alert__title">t</p>'
          + '<p class="alert__desc">' + 'x'.repeat(120) + '</p></div></div>';
        document.body.appendChild(host);
        const a = host.firstChild;
        const over = a.scrollWidth - a.clientWidth;
        host.remove();
        return { ok: over <= 1, note: '200px 宽容器里溢出 ' + over + 'px' };
      }),
    },
  });
  process.exit(kit.report(r));
})();
