#!/usr/bin/env node
/* LAYER: static */
/* ============================================================================
 * vendor-gate.js — `ai add` / `ai upgrade`：「取用通道」自己有没有牙
 *
 * 为什么要有它：这条通道存在的理由是「使用者再也不会漏拷文件、再也不会不知道自己过期」。
 * 一条会漏拷、会静默覆盖手改、会在过期时说「一致」的通道，比没有通道更糟——
 * 使用者会因为「用了官方命令」而放下戒心。
 *
 * 判据（每条都配了反向控制）：
 *   ① 对**全部**组件：闭包 ⊇ 契约里的 css / js / jsAlso（JS 永不漏）
 *   ② CSS 头「依赖：」声明的路径必须指向真实存在的库文件
 *   ③ 拷贝逐字节一致、保持库内相对路径；锁文件记录版本与每个文件的 sha256；再跑一次是空操作
 *   ④ upgrade：一致 ⇒ 0；被手改 ⇒ 报 modified（1）；缺文件 ⇒ 报 missing（1）；过期 ⇒ 报 outdated（1）
 *   ⑤ 不静默覆盖：被改过的文件 add 默认拒绝（1），--force 才覆盖；upgrade --apply 同理
 *   ⑥ 用法错误一律退出码 2（未知组件带 did-you-mean、未知 --with、缺 --to）
 *   ⑦ --dry-run 一个字节都不写；布尔开关不吞位置参数
 *   ⑧ index.css / index.js 列全闭包，令牌在最前
 * ============================================================================ */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = path.dirname(__dirname);
const AI = path.join(ROOT, 'ai');
const vendor = require(path.join(AI, 'vendor.js'));
const comps = require(path.join(AI, 'components.json')).components;

let passes = 0, fails = 0;
function expect(cond, name, detail) {
  if (cond) { passes++; console.log('  [OK]   ' + name); }
  else { fails++; console.log('  [FAIL] ' + name + '\n         ' + String(detail || '').split('\n').join('\n         ')); }
}

const TMP = fs.mkdtempSync(path.join(process.env.AGENTCSS_TMP || os.tmpdir(), 'agentcss-vendor-'));
const cli = path.join(AI, 'cli.js');
function run(args) { return spawnSync(process.execPath, [cli].concat(args), { encoding: 'utf8' }); }
function sha(p) { return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); }
function jsonOf(r) { try { return JSON.parse(r.stdout); } catch (e) { return null; } }
let n = 0;
function fresh() { return path.join(TMP, 'd' + (++n)); }

(function main() {
  console.log('  === vendor 门禁（ai add / ai upgrade）===\n');

  /* ① JS 永不漏：对全部组件，不是抽样 */
  function findLeaks(resolveFn) {
    const out = [];
    comps.forEach((c) => {
      const r = resolveFn([c.id]);
      if (!r.ok) { out.push(c.id + '：解析失败 ' + r.message); return; }
      [c.files.css, c.files.js].concat(c.files.jsAlso || []).filter(Boolean).forEach((f) => {
        if (r.files.indexOf(f) < 0) out.push(c.id + ' 漏了 ' + f);
      });
      vendor.BASE.forEach((f) => { if (r.files.indexOf(f) < 0) out.push(c.id + ' 漏了基础令牌 ' + f); });
    });
    return out;
  }
  const leaks = findLeaks(vendor.resolve);
  expect(leaks.length === 0, '① 全部 ' + comps.length + ' 个组件的闭包 ⊇ 契约里的 css / js / jsAlso + 基础令牌',
    leaks.join('\n'));
  /* 反向控制：把一个「只拷 CSS」的解析器喂给**同一个**判据函数，必须被抓到——
     否则上面那条绿只说明"判据没写错"，不说明"判据会红"。 */
  const cssOnly = (ids) => {
    const r = vendor.resolve(ids);
    return Object.assign({}, r, { files: r.files.filter((f) => !/\.js$/.test(f)) });
  };
  const caught = findLeaks(cssOnly);
  expect(caught.length >= 10 && caught.some((x) => /nav\.js/.test(x)),
    '①′ 反向控制：「只拷 CSS」的解析器被同一判据抓到（' + caught.length + ' 处，含 nav.js）',
    '只抓到 ' + caught.length + ' 处');

  /* ② 头部「依赖：」必须指向真实库文件，且指向的组件 CSS 都登记在契约里 */
  const byCss = {};
  comps.forEach((c) => { byCss[c.files.css] = c.id; });
  const badDeps = [];
  let declared = 0;
  comps.forEach((c) => {
    vendor.cssHeaderDeps(c.files.css).forEach((d) => {
      declared++;
      if (!fs.existsSync(path.join(ROOT, d))) badDeps.push(c.id + ' → ' + d + '（不存在）');
      else if (!/^01-tokens\//.test(d) && !byCss[d]) badDeps.push(c.id + ' → ' + d + '（不是契约里的组件 CSS）');
    });
  });
  expect(badDeps.length === 0 && declared >= 3, '② CSS 头「依赖：」声明 ' + declared + ' 条，全部指向真实库文件',
    badDeps.join('\n') || '只解析到 ' + declared + ' 条依赖（解析器坏了？）');
  expect(vendor.resolve(['nav']).components.indexOf('button') >= 0,
    '②′ nav 的头部声明依赖 button ⇒ 闭包里真的带上了 button');

  /* ③ 拷贝 / 锁 / 幂等 */
  const A = fresh();
  const a1 = run(['add', 'nav', 'form-validation', '--to', A, '--with=focus-ring,theme-toggle', '--json']);
  const j1 = jsonOf(a1);
  expect(a1.status === 0 && j1 && j1.ok, '③ add 成功（退出码 0，单一 JSON）', a1.stdout + a1.stderr);
  const lock = vendor.readLock(A);
  const lockFiles = lock ? Object.keys(lock.files) : [];
  const bytesDiff = lockFiles.filter((f) => !fs.existsSync(path.join(A, f)) || sha(path.join(A, f)) !== sha(path.join(ROOT, f)));
  expect(lock && lock.agentcss === require(path.join(ROOT, 'package.json')).version && lockFiles.length > 6 && bytesDiff.length === 0,
    '③ 逐字节一致、保持库内相对路径，锁里记录版本与每个文件的 sha256',
    JSON.stringify({ lockVersion: lock && lock.agentcss, n: lockFiles.length, diff: bytesDiff }));
  expect(lockFiles.every((f) => lock.files[f] === sha(path.join(ROOT, f))), '③ 锁里的哈希 = 库文件的哈希');
  const a2 = jsonOf(run(['add', 'nav', 'form-validation', '--to', A, '--with=focus-ring,theme-toggle', '--json']));
  expect(a2 && a2.ok && a2.written.length === 0, '③ 再跑一次是空操作（written=0）', JSON.stringify(a2 && a2.written));
  const a3 = jsonOf(run(['add', 'tabs', '--to', A, '--json']));
  const lock3 = vendor.readLock(A);
  expect(a3 && a3.ok && lock3.requested.indexOf('nav') >= 0 && lock3.requested.indexOf('tabs') >= 0,
    '③ 再 add 别的组件是「追加」，不会把已有组件从锁里丢掉', JSON.stringify(lock3 && lock3.requested));

  /* ⑧ index 文件 */
  const idxCss = fs.readFileSync(path.join(A, 'index.css'), 'utf8');
  const idxJs = fs.readFileSync(path.join(A, 'index.js'), 'utf8');
  const cssList = lockFiles.filter((f) => /\.css$/.test(f));
  const jsList = Object.keys(vendor.readLock(A).files).filter((f) => /\.js$/.test(f));
  expect(cssList.every((f) => idxCss.indexOf('@import "./' + f + '";') >= 0)
      && jsList.every((f) => idxJs.indexOf('import "./' + f + '";') >= 0),
    '⑧ index.css / index.js 列全闭包里的每个 css / js');
  expect(idxCss.indexOf('01-tokens/tokens.css') < idxCss.indexOf('02-primitives/button/button.css')
      && idxCss.indexOf('02-primitives/button/button.css') < idxCss.indexOf('03-patterns/nav/nav.css'),
    '⑧ 顺序：令牌 → 原子 → 模式（组件靠后来者覆盖骨架，顺序错了就掉样式）');

  /* ④ upgrade：一致 / 被改 / 缺失 / 过期 */
  const u0 = run(['upgrade', A, '--json']);
  expect(u0.status === 0 && jsonOf(u0).ok, '④ 一致 ⇒ upgrade 退出码 0', u0.stdout + u0.stderr);

  const navCss = path.join(A, '03-patterns/nav/nav.css');
  const navOrig = fs.readFileSync(navCss);
  fs.appendFileSync(navCss, '\n/* 手改 */\n');
  const u1 = run(['upgrade', A, '--json']);
  const u1j = jsonOf(u1);
  expect(u1.status === 1 && u1j && u1j.summary.modified === 1, '④ 手改了拷贝 ⇒ 报 modified、退出码 1',
    u1.stdout + u1.stderr);
  /* ⑤ 不静默覆盖 */
  const u1a = run(['upgrade', A, '--apply', '--json']);
  expect(u1a.status === 1 && /手改/.test(fs.readFileSync(navCss, 'utf8')),
    '⑤ upgrade --apply 遇到被改过的文件：拒绝覆盖（退出码 1，改动还在）', u1a.stdout + u1a.stderr);
  const re = run(['add', 'nav', '--to', A, '--with=focus-ring,theme-toggle', '--json']);
  expect(re.status === 1 && /手改/.test(fs.readFileSync(navCss, 'utf8')) && jsonOf(re).conflicts.length === 1,
    '⑤ add 遇到被改过的文件：拒绝覆盖（退出码 1，列出冲突文件）', re.stdout + re.stderr);
  const forced = run(['add', 'nav', '--to', A, '--with=focus-ring,theme-toggle', '--force', '--json']);
  expect(forced.status === 0 && fs.readFileSync(navCss).equals(navOrig), '⑤ --force 才覆盖，且恢复成库的原样',
    forced.stdout + forced.stderr);

  /* ⑤′ 生成物（index.css / index.js）也在保护范围内（WP0-R2）
   *    这是产品承诺的一半：组件源文件不覆盖、自己生成的文件却静默覆盖，
   *    使用者只会记住"它弄丢了我的改动"。 */
  const idxCssPath = path.join(A, 'index.css');
  const idxJsPath = path.join(A, 'index.js');
  const gen0 = vendor.readLock(A).generated;
  expect(gen0 && gen0['index.css'] === sha(idxCssPath) && gen0['index.js'] === sha(idxJsPath),
    '⑤′ 锁里记录了生成物 index.css / index.js 的 sha256', JSON.stringify(gen0));

  const cssOrig = fs.readFileSync(idxCssPath);
  fs.appendFileSync(idxCssPath, '\n/* 使用者调过的 @import 顺序 */\n');
  const gm1 = run(['upgrade', A, '--json']);
  expect(gm1.status === 1 && jsonOf(gm1) && jsonOf(gm1).summary.generatedModified === 1,
    '⑤′ 手改 index.css ⇒ upgrade 报 generatedModified=1、退出码 1', gm1.stdout + gm1.stderr);
  const gm1a = run(['upgrade', A, '--apply', '--json']);
  expect(gm1a.status === 1 && /@import 顺序/.test(fs.readFileSync(idxCssPath, 'utf8'))
      && vendor.readLock(A).generated['index.css'] === gen0['index.css'],
    '⑤′ 没有 --force ⇒ 拒绝覆盖 index.css，改动还在，锁里的指纹也没被改写成"已覆盖"',
    gm1a.stdout + gm1a.stderr);
  const gm1f = run(['add', 'nav', '--to', A, '--with=focus-ring,theme-toggle', '--force', '--json']);
  expect(gm1f.status === 0 && fs.readFileSync(idxCssPath).equals(cssOrig),
    '⑤′ --force 才覆盖 index.css，且恢复成工具生成的内容', gm1f.stdout + gm1f.stderr);

  fs.appendFileSync(idxJsPath, '\n// 使用者加的导出\n');
  const gm2 = run(['add', 'nav', '--to', A, '--with=focus-ring,theme-toggle', '--json']);
  expect(gm2.status === 1 && jsonOf(gm2) && jsonOf(gm2).conflicts.indexOf('index.js') >= 0
      && /使用者加的导出/.test(fs.readFileSync(idxJsPath, 'utf8')),
    '⑤′ 手改 index.js ⇒ add 默认拒绝覆盖，conflicts 点名 index.js', gm2.stdout + gm2.stderr);
  const gm2f = run(['add', 'nav', '--to', A, '--with=focus-ring,theme-toggle', '--force', '--json']);
  expect(gm2f.status === 0 && !/使用者加的导出/.test(fs.readFileSync(idxJsPath, 'utf8')),
    '⑤′ --force 才覆盖 index.js', gm2f.stdout + gm2f.stderr);

  /* ⑤″ 旧锁（schema 1，没有 generated 段）不许把 0.28.2 的用户误伤 */
  const lkOld = vendor.readLock(A);
  delete lkOld.generated;
  lkOld.schema = 1;
  fs.writeFileSync(path.join(A, vendor.LOCK_NAME), JSON.stringify(lkOld, null, 2));
  const oldAdd = run(['add', 'badge', '--to', A, '--json']);
  expect(oldAdd.status === 0, '⑤″ 旧锁缺 generated 段 ⇒ 用锁里的文件清单重建后仍能追加（不误报冲突）',
    oldAdd.stdout + oldAdd.stderr);
  const lkNew = vendor.readLock(A);
  expect(lkNew.schema === 2 && lkNew.generated && lkNew.generated['index.css'] === sha(path.join(A, 'index.css')),
    '⑤″ 追加后锁升到 schema 2，并补上生成物指纹', JSON.stringify({ s: lkNew.schema, g: lkNew.generated }));

  /* 缺文件：把 nav.js 删掉（这正是「只拷了 CSS」那类事故的形状） */
  fs.rmSync(path.join(A, '03-patterns/nav/nav.js'));
  const u2 = run(['upgrade', A, '--json']);
  expect(u2.status === 1 && jsonOf(u2).summary.missing === 1,
    '④′ 反向控制：删掉 nav.js ⇒ 报 missing、退出码 1（「只有 CSS」会被抓到）', u2.stdout + u2.stderr);
  const u2a = run(['upgrade', A, '--apply', '--json']);
  expect(u2a.status === 0 && fs.existsSync(path.join(A, '03-patterns/nav/nav.js')), '④ --apply 补回缺失的文件（退出码 0）',
    u2a.stdout + u2a.stderr);

  /* 过期：模拟「库在拷贝之后又变了」——把拷贝与锁一起回退到一个旧内容 */
  const tabsCss = path.join(A, '03-patterns/tabs/tabs.css');
  const oldBody = Buffer.from('/* 旧版本 */\n');
  fs.writeFileSync(tabsCss, oldBody);
  const lk = vendor.readLock(A);
  lk.files['03-patterns/tabs/tabs.css'] = crypto.createHash('sha256').update(oldBody).digest('hex');
  fs.writeFileSync(path.join(A, vendor.LOCK_NAME), JSON.stringify(lk, null, 2));
  const u3 = run(['upgrade', A, '--json']);
  expect(u3.status === 1 && jsonOf(u3).summary.outdated === 1,
    '④ 库比拷贝新 ⇒ 报 outdated、退出码 1（拷贝悄悄过期会被说出来）', u3.stdout + u3.stderr);
  const u3a = run(['upgrade', A, '--apply', '--json']);
  expect(u3a.status === 0 && sha(tabsCss) === sha(path.join(ROOT, '03-patterns/tabs/tabs.css')),
    '④ --apply 把过期文件更新到库的当前内容（退出码 0，逐字节一致）', u3a.stdout + u3a.stderr);
  expect(run(['upgrade', A]).status === 0, '④ 更新后再查：一致（退出码 0）');

  /* ⑥ 用法错误 */
  const unk = run(['add', 'navv', '--to', fresh(), '--json']);
  expect(unk.status === 2 && /是不是想要：nav/.test(unk.stdout), '⑥ 未知组件 ⇒ 退出码 2，并带 did-you-mean', unk.stdout + unk.stderr);
  expect(run(['add', 'nav', '--to', fresh(), '--with=nope', '--json']).status === 2, '⑥ 未知 --with ⇒ 退出码 2');
  expect(run(['add', 'nav', '--json']).status === 2, '⑥ 缺 --to ⇒ 退出码 2');
  expect(run(['upgrade', fresh(), '--json']).status === 2, '⑥ 目录里没有锁文件 ⇒ 退出码 2（没有升级依据，不假装一致）');
  expect(run(['add', 'nav', '--to', fresh(), '--bogus']).status === 2, '⑥ 不认识的开关 ⇒ 退出码 2');

  /* ⑦ dry-run 与布尔开关 */
  const D = fresh();
  const dry = run(['add', '--dry-run', 'nav', '--to', D, '--json']);
  const dj = jsonOf(dry);
  expect(dry.status === 0 && dj && dj.dryRun === true && dj.requested.join() === 'nav' && !fs.existsSync(D),
    '⑦ --dry-run 在前也不吞位置参数；一个字节都不写（目录都没建）', dry.stdout + dry.stderr);

  /* ⑥′ 写入边界：--to 里的符号链接不许把文件写到外面（WP0-R6）
   *    --to 是使用者指定的目录，工具没有理由往它之外写一个字节。
   *    没有这一条时，`path.join(dir, rel)` 看起来仍在 dir 里，实际写到了链接指向处。 */
  const E1 = fresh();
  const E2 = fresh();
  fs.mkdirSync(E1, { recursive: true });
  fs.mkdirSync(E2, { recursive: true });
  const outside = E1 + '-outside';
  fs.mkdirSync(outside, { recursive: true });
  let linkMade = true;
  try {
    fs.symlinkSync(outside, path.join(E1, '02-primitives'),
      process.platform === 'win32' ? 'junction' : 'dir');
  } catch (e) { linkMade = false; }
  if (!linkMade) {
    console.log('  [SKIP] ⑥′ 本机不允许建符号链接（需开发者模式/权限），写入边界判据未执行');
  } else {
    const esc = run(['add', 'button', '--to', E1, '--json']);
    expect(esc.status === 2 && !fs.existsSync(path.join(outside, 'button', 'button.css')),
      '⑥′ --to 下 02-primitives 指向外部 ⇒ 退出码 2，外部目录里一个字节都没有',
      esc.stdout + esc.stderr);
    /* 反向控制：同样的命令、换成真实目录必须成功 ——
       证明上面拒绝的原因是**链接**，不是这条命令本来就坏。 */
    const okr = run(['add', 'button', '--to', E2, '--json']);
    expect(okr.status === 0 && fs.existsSync(path.join(E2, '02-primitives/button/button.css')),
      '⑥′ 反向控制：同样命令换成真实目录 ⇒ 成功（拒绝的原因确实是链接）',
      okr.stdout + okr.stderr);
  }

  try { fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 3 }); } catch (e) { /* 交给系统 */ }
  console.log('\n  ' + passes + ' 项通过 · ' + fails + ' 项失败\n');
  process.exit(fails ? 1 : 0);
})();
