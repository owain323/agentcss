/*
 * vendor.js — 把组件「取走」的标准通道：add / upgrade
 *
 * ============================================================================
 * 🔴 为什么需要（真实消费者的真实事故）
 * ----------------------------------------------------------------------------
 * 不走 npm、直接把文件拷进项目的使用者（内网、微信小程序 WebView、单文件交付）
 * 一直是本库的主要场景之一。但「拷哪些文件」只存在于使用者自己手写的清单里：
 *
 *   · 清单里写了 `nav.css`，漏了 `nav.js` —— 组件「看起来能用其实不能用」；
 *   · 库升级后，拷贝悄悄落后几周，没有任何东西告诉使用者「你的拷贝过期了」；
 *   · 使用者手改过拷贝，下次覆盖时静默丢失。
 *
 * 实测：一个消费方的 34 个文件拷贝与当前库 0/34 一致，另有两个带 JS 的组件只拷了 CSS。
 *
 * ⇒ 这里把「取用」做成命令：
 *   ai add <组件…> --to <目录>   组件 + 它的 JS + 声明的 CSS 依赖 + 基础令牌，原样拷贝
 *   ai upgrade <目录>            对照锁文件，报告哪些过期 / 被改过 / 缺失；--apply 才动手
 *
 * ============================================================================
 * 约束（每条都有门禁，见 05-audit/vendor-gate.js）
 * ----------------------------------------------------------------------------
 *  ① 逐字节拷贝，**保持库内相对路径**（01-tokens/…、02-primitives/…）：
 *     组件 CSS 里的相对引用不会断；使用者的目录结构与库一致，diff 一目了然。
 *  ② 闭包来自契约（ai/components.json 的 css / js / jsAlso），不另抄一份清单。
 *     CSS 依赖读组件 CSS 文件头的「依赖：」行（人写的那一行就是真值，不再复制一份）。
 *  ③ 不覆盖被手改过的文件（锁里的哈希 ≠ 磁盘上的哈希）；要覆盖必须显式 --force。
 *     ③′ 这条对**生成物**（index.css / index.js）同样成立 —— 使用者常会去调
 *         @import 顺序，那也是一次手改，不该被下一次 add 静默抹掉。
 *  ④ 锁文件 `agentcss.lock.json` 记录库版本 + 每个文件的 sha256（含生成物）；
 *     没有它就没有 upgrade。
 *  ⑤ 零依赖，ES5 风格（与 cli.js 一致）。
 */
'use strict';

var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var AI = __dirname;
var ROOT = path.join(AI, '..');

var LOCK_NAME = 'agentcss.lock.json';

/* 基础令牌：几乎所有组件都要。`--with=` 可以追加这些可选件。 */
var BASE = ['01-tokens/tokens.css', '01-tokens/typography.css'];
var EXTRAS = {
  'focus-ring': '01-tokens/focus-ring.css',
  'base-reset': '01-tokens/base.reset.css',
  'scrollbar': '01-tokens/scrollbar.css',
  'page': '01-tokens/page.css',
  'market': '01-tokens/market.css',
  'theme-toggle': '01-tokens/theme-toggle.js',
  'polyfill': '01-tokens/polyfill.js'
};

/* 层叠顺序：令牌 → 原子 → 模式 → 版式 → 资产。同层按 id 排，保证生成物稳定。 */
var TIER_ORDER = { primitive: 1, pattern: 2, recipe: 3, asset: 4 };

/* 生成物：由本工具写出、**使用者也会手改**的那两个文件。
   🔴 2026-12（WP0-R2）：它们原来不在锁里 —— 于是「不覆盖被手改过的文件」
   这条承诺只覆盖组件源文件。实测路径：使用者 `ai add` 生成 index.css →
   自己调整 @import 顺序 → 再 `ai add` 一个新组件 ⇒ 手改被**静默**覆盖。
   与 ③ 同一条纪律，只是对象不同：凡是我们写出去的东西，再写之前都要先问。 */
var GENERATED = ['index.css', 'index.js'];

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function libVersion() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
}

function loadComponents() {
  return JSON.parse(fs.readFileSync(path.join(AI, 'components.json'), 'utf8')).components;
}

function libFile(rel) { return path.join(ROOT, rel); }

/**
 * 读 CSS 文件头的「依赖：a.css + b.css」行 ⇒ 库内相对路径数组（只留真实存在的）。
 * 只看前 40 行：依赖声明约定写在文件头；正文里碰巧出现的「依赖：」不算。
 */
function cssHeaderDeps(rel) {
  var txt;
  try { txt = fs.readFileSync(libFile(rel), 'utf8'); } catch (e) { return []; }
  var head = txt.split(/\r?\n/).slice(0, 40).join('\n');
  var m = /(?:^|\n)\s*依赖[：:]([^\n]*)/.exec(head);
  if (!m) return [];
  var out = [], re = /\b(0\d-[\w-]+\/(?:[\w-]+\/)?[\w.-]+\.css)\b/g, hit;
  while ((hit = re.exec(m[1]))) {
    if (hit[1] !== rel && out.indexOf(hit[1]) < 0 && fs.existsSync(libFile(hit[1]))) out.push(hit[1]);
  }
  return out;
}

/**
 * 解析闭包。返回 `{ok:true, files:[…有序…], components:[…], with:[…]}`；
 * 未知组件 / 未知 --with 一律 `{ok:false, kind:'usage', message}`——不许静默忽略。
 */
function resolve(ids, opts) {
  opts = opts || {};
  var comps = loadComponents();
  var byId = {}, byCss = {};
  comps.forEach(function (c) { byId[c.id] = c; byCss[c.files.css] = c; });

  var want = [];
  for (var i = 0; i < ids.length; i++) {
    if (!byId[ids[i]]) {
      var near = Object.keys(byId).filter(function (k) {
        return k.indexOf(ids[i]) >= 0 || ids[i].indexOf(k) >= 0;
      });
      return {
        ok: false, kind: 'usage',
        message: '未知组件：' + ids[i] + (near.length ? '（是不是想要：' + near.join(' / ') + '）' : '')
          + '。可用：' + Object.keys(byId).join(' / ')
      };
    }
    if (want.indexOf(ids[i]) < 0) want.push(ids[i]);
  }

  var extras = opts['with'] || [];
  for (var j = 0; j < extras.length; j++) {
    if (!EXTRAS[extras[j]]) {
      return {
        ok: false, kind: 'usage',
        message: '未知的 --with 项：' + extras[j] + '（可用：' + Object.keys(EXTRAS).join(' / ') + '）'
      };
    }
  }

  /* 组件闭包：声明的 CSS 依赖会把别的组件拉进来（nav 依赖 button 等） */
  var queue = want.slice(), seen = {};
  while (queue.length) {
    var id = queue.shift();
    if (seen[id]) continue;
    seen[id] = 1;
    cssHeaderDeps(byId[id].files.css).forEach(function (dep) {
      if (byCss[dep] && !seen[byCss[dep].id]) queue.push(byCss[dep].id);
    });
  }
  var chosen = Object.keys(seen).map(function (k) { return byId[k]; });
  chosen.sort(function (a, b) {
    return (TIER_ORDER[a.tier] - TIER_ORDER[b.tier]) || (a.id < b.id ? -1 : 1);
  });

  var base = opts.base === false ? [] : BASE.slice();
  var files = [];
  function push(f) { if (files.indexOf(f) < 0) files.push(f); }
  base.forEach(push);
  extras.forEach(function (e) { push(EXTRAS[e]); });
  chosen.forEach(function (c) {
    push(c.files.css);
    if (c.files.js) push(c.files.js);
    (c.files.jsAlso || []).forEach(push);
  });

  var missing = files.filter(function (f) { return !fs.existsSync(libFile(f)); });
  if (missing.length) {
    return { ok: false, kind: 'internal', message: '契约声明了、但库里不存在的文件：' + missing.join(', ') };
  }
  return {
    ok: true, files: files,
    components: chosen.map(function (c) { return c.id; }),
    requested: want, 'with': extras.slice(),
    pulledIn: chosen.map(function (c) { return c.id; }).filter(function (x) { return want.indexOf(x) < 0; })
  };
}

function readLock(dir) {
  var p = path.join(dir, LOCK_NAME);
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) {
    var err = new Error(p + ' 不是合法 JSON：' + e.message);
    err.kind = 'usage';
    throw err;
  }
}

/** 生成 index.css / index.js（与消费方常见的「@import 汇总 + 副作用 import」同形）。 */
function indexFiles(files) {
  var css = ['/* 由 agentcss ai add / upgrade 生成 —— 不要手改。顺序：令牌 → 原子 → 模式 → 版式 → 资产。 */'];
  var js = ['// 由 agentcss ai add / upgrade 生成 —— 不要手改。',
    '// 这些脚本是组件行为契约的一部分（键盘 / 焦点 / ARIA），不是可选增强：只引 CSS 会得到「看起来能用其实不能用」。'];
  /* 🔴 用数组拼接而不是字面量 'import "./…'：包内闭包门禁（entry-resolve.js）会把源码里
     形如 import "./x" 的字符串当成真实引用去解析，字面量里的 './' 会被判成「文件不存在」。
     这里生成的是**给使用者**的文本，不是本文件自己的 import。 */
  var REL = '.' + '/';
  files.forEach(function (f) {
    if (/\.css$/.test(f)) css.push(['@import "', REL, f, '";'].join(''));
    else if (/\.js$/.test(f)) js.push(['import "', REL, f, '";'].join(''));
  });
  js.push('', 'export {};');
  return { 'index.css': css.join('\n') + '\n', 'index.js': js.join('\n') + '\n' };
}

function writeAtomic(abs, content) {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  var tmp = abs + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, abs);
}

/** 生成物的内容哈希（与锁里的写法一致：对 UTF-8 字节做 sha256）。 */
function generatedHashes(idx) {
  var out = {};
  Object.keys(idx).forEach(function (n) {
    out[n] = sha256(Buffer.from(idx[n], 'utf8'));
  });
  return out;
}

/* ---------------------------------------------------------------- 路径边界 */
/**
 * p 的真实路径；p 不存在时，取**最近的存在祖先**做 realpath 再把剩余段拼回去。
 * （`--to` 指向一个还没建的目录是正常用法，不能因为 realpath 失败就放行。）
 */
function realpathLoose(p) {
  var cur = path.resolve(p);
  var rest = [];
  while (!fs.existsSync(cur)) {
    var parent = path.dirname(cur);
    if (parent === cur) break;
    rest.unshift(path.basename(cur));
    cur = parent;
  }
  var base;
  try { base = fs.realpathSync(cur); } catch (e) { base = cur; }
  return rest.length ? path.join.apply(path, [base].concat(rest)) : base;
}

/** Windows 路径大小写不敏感；比较前统一小写，避免同一目录被判成"在外面"。 */
function norm(p) {
  return process.platform === 'win32' ? p.toLowerCase() : p;
}

/**
 * 🔴 2026-12（WP0-R6）：写入不许逃出 --to 目录。
 * 如果 `--to/02-primitives` 是一个指向 `/etc`（或任意外部位置）的符号链接，
 * `path.join(dir, rel)` 看起来仍在 dir 里，实际写到了外面 —— 而 `--to` 是
 * 使用者指定的目录，工具没有理由往它之外写一个字节。
 * ⇒ 对每个目标文件的**父目录**做真实路径包含性检查（不是字符串前缀）。
 * 返回 { dir, bad:[…] }；bad 非空 ⇒ 调用方必须在写任何字节之前拒绝。
 */
function checkContainment(dir, rels) {
  var realDir = norm(realpathLoose(dir));
  var bad = [];
  rels.forEach(function (rel) {
    var realParent = norm(realpathLoose(path.dirname(path.join(dir, rel))));
    if (realParent !== realDir && realParent.indexOf(realDir + path.sep) !== 0) {
      bad.push(rel + ' → ' + realParent);
    }
  });
  return { dir: realDir, bad: bad };
}

/**
 * 判断每个文件该怎么办。state ∈
 *   new        目标里没有
 *   same       已经逐字节一致
 *   update     目标 = 锁里记录的（没被改过），库里变了 ⇒ 可以安全覆盖
 *   modified   目标 ≠ 锁里记录的（被手改过）或无锁而内容不同 ⇒ 默认不动
 */
function classify(dir, files, lock) {
  return files.map(function (rel) {
    var src = fs.readFileSync(libFile(rel));
    var srcHash = sha256(src);
    var dst = path.join(dir, rel);
    if (!fs.existsSync(dst)) return { path: rel, state: 'new', hash: srcHash };
    var dstHash = sha256(fs.readFileSync(dst));
    if (dstHash === srcHash) return { path: rel, state: 'same', hash: srcHash };
    var locked = lock && lock.files && lock.files[rel];
    if (locked && locked === dstHash) return { path: rel, state: 'update', hash: srcHash };
    return { path: rel, state: 'modified', hash: srcHash };
  });
}

/**
 * 生成物（index.css / index.js）该怎么办。语义与 classify 相同，但基准不同：
 * 它们不在库里，是**算出来**的，所以「可以安全覆盖」的判据是
 * `锁里记的哈希 == 磁盘上的哈希`。
 *
 * 🔴 旧锁（schema 1，没有 generated 段）怎么办
 *   直接判 modified 会让 0.28.2 的用户在**什么都没改**的情况下撞冲突 ——
 *   那也是一种假红。所以用「锁里那份文件清单重建一遍」来判断：
 *     · 重建结果 == 磁盘 ⇒ 它确实是我们上次写的那份，允许更新；
 *     · 重建不出来 / 对不上 ⇒ 保守判 modified，要求 --force。
 *   对 `add` 写出的锁这是逐字节精确的（锁的键序就是当时的写入顺序）；
 *   对 `upgrade --apply` 写出的锁，新增文件会排在末尾，重建可能对不上 ⇒
 *   落到保守一侧。宁可多问一句，不可静默覆盖。
 */
function classifyGenerated(dir, idx, lock) {
  var known = (lock && lock.generated) || null;
  var rebuilt = null;
  if (!known && lock && lock.files) {
    try {
      rebuilt = generatedHashes(indexFiles(Object.keys(lock.files)));
    } catch (e) { rebuilt = null; }
  }
  return Object.keys(idx).map(function (name) {
    var dst = path.join(dir, name);
    var nextHash = sha256(Buffer.from(idx[name], 'utf8'));
    if (!fs.existsSync(dst)) return { path: name, state: 'new', hash: nextHash };
    var dstHash = sha256(fs.readFileSync(dst));
    if (dstHash === nextHash) return { path: name, state: 'same', hash: nextHash };
    if (known && known[name] === dstHash) return { path: name, state: 'update', hash: nextHash };
    if (rebuilt && rebuilt[name] === dstHash) return { path: name, state: 'update', hash: nextHash };
    return { path: name, state: 'modified', hash: nextHash };
  });
}

/**
 * add：解析 → 判定 → （非 dry-run 且无冲突或 --force）写入 + 锁 + index。
 * 返回结构化结果；退出码由 CLI 层决定。
 */
function add(ids, opts) {
  opts = opts || {};
  var dir = path.resolve(opts.to);
  var lock = readLock(dir);

  /* 合并：再次 add 是「追加」，不是「替换」——否则第二次 add 会把第一次的组件从锁里丢掉 */
  var allIds = ids.slice();
  var allWith = (opts['with'] || []).slice();
  if (lock) {
    (lock.components || []).forEach(function (c) { if (allIds.indexOf(c) < 0) allIds.push(c); });
    (lock.requested || []).forEach(function (c) { if (allIds.indexOf(c) < 0) allIds.push(c); });
    (lock['with'] || []).forEach(function (w) { if (allWith.indexOf(w) < 0) allWith.push(w); });
  }
  var r = resolve(allIds, { 'with': allWith, base: opts.base });
  if (!r.ok) return r;
  /* 「requested」只记用户明确要的；闭包拉进来的写进 pulledIn，upgrade 时重算 */
  var requested = ids.slice();
  if (lock) (lock.requested || []).forEach(function (c) { if (requested.indexOf(c) < 0) requested.push(c); });

  var plan = classify(dir, r.files, lock);
  /* 🔴 2026-12（WP0-R2）：生成物也进**预检**，而且必须在写任何字节之前判完。
     先写组件文件、最后才发现 index 不能覆盖，会留下"一半新一半旧 + 锁还是旧的"
     这种没人能解释的状态。 */
  var idx = opts.noIndex ? null : indexFiles(r.files);
  var gplan = idx ? classifyGenerated(dir, idx, lock) : [];
  /* 🔴 写入边界：目标里若有指向外部的符号链接，一个字节都不许写（WP0-R6） */
  var guard = checkContainment(dir, r.files.concat(idx ? Object.keys(idx) : []));
  if (guard.bad.length) {
    return {
      ok: false, kind: 'usage',
      message: '目标目录里有指向外部的符号链接，拒绝写入（工具不往 --to 之外写文件）：'
        + guard.bad.join('；') + '。请把链接换成真实目录，或换一个 --to。'
    };
  }
  var conflicts = plan.filter(function (p) { return p.state === 'modified'; })
    .concat(gplan.filter(function (p) { return p.state === 'modified'; }));
  var blocked = conflicts.length > 0 && !opts.force;
  var res = {
    ok: !blocked, to: dir, version: libVersion(),
    requested: requested, components: r.components, pulledIn: r.pulledIn, 'with': r['with'],
    files: plan, generated: gplan,
    conflicts: conflicts.map(function (c) { return c.path; }),
    dryRun: !!opts.dryRun, written: [], wroteIndex: false
  };
  if (blocked) {
    var fileNames = plan.filter(function (p) { return p.state === 'modified'; })
      .map(function (p) { return p.path; });
    var genNames = gplan.filter(function (p) { return p.state === 'modified'; })
      .map(function (p) { return p.path; });
    var parts = [];
    if (fileNames.length) {
      parts.push(fileNames.length + ' 个文件与锁里记录的内容不同（被改过，或目标里已有别的版本）：'
        + fileNames.join(', '));
    }
    if (genNames.length) {
      parts.push(genNames.length + ' 个生成物被改过：' + genNames.join(', ')
        + '（它们由本工具生成，但你可能调过顺序 —— 一样不会静默覆盖）');
    }
    res.kind = 'conflict';
    res.message = parts.join('；') + '。不覆盖。确认要丢掉改动请加 --force。';
    return res;
  }
  if (opts.dryRun) return res;

  plan.forEach(function (p) {
    if (p.state === 'same') return;
    writeAtomic(path.join(dir, p.path), fs.readFileSync(libFile(p.path)));
    res.written.push(p.path);
  });
  if (idx) {
    gplan.forEach(function (g) {
      if (g.state === 'same') return;
      writeAtomic(path.join(dir, g.path), idx[g.path]);
      res.written.push(g.path);
    });
    res.wroteIndex = true;
  }
  var newLock = {
    /* schema 2：新增 generated 段（生成物的 sha256）。
       旧锁（1）读得动 —— 缺这个段时 classifyGenerated 会走重建路径。 */
    schema: 2, agentcss: libVersion(),
    requested: requested, components: r.components, 'with': r['with'],
    files: {}, generated: {}
  };
  r.files.forEach(function (rel) { newLock.files[rel] = sha256(fs.readFileSync(libFile(rel))); });
  if (idx) {
    var gh = generatedHashes(idx);
    Object.keys(gh).forEach(function (n) { newLock.generated[n] = gh[n]; });
  } else if (lock && lock.generated) {
    newLock.generated = lock.generated;     // --no-index：没重写就不改记录
  }
  /* 锁最后写：index 写失败时不会留下一份"声称生成物是新的"的锁。 */
  writeAtomic(path.join(dir, LOCK_NAME), JSON.stringify(newLock, null, 2) + '\n');
  return res;
}

/**
 * upgrade：对照锁，报告 / 应用。
 *   current / outdated / modified / missing / new-required / removed-upstream
 */
function upgrade(dirArg, opts) {
  opts = opts || {};
  var dir = path.resolve(dirArg);
  var lock = readLock(dir);
  if (!lock) {
    return { ok: false, kind: 'usage', message: '找不到 ' + path.join(dir, LOCK_NAME) + '——这个目录不是用 `ai add` 建的，没有升级依据。先 `ai add <组件> --to ' + dirArg + '`。' };
  }
  var r = resolve(lock.requested || lock.components || [], { 'with': lock['with'] || [] });
  if (!r.ok) {
    return { ok: false, kind: r.kind === 'usage' ? 'usage' : r.kind, message: '锁里的内容在当前库里解析不了：' + r.message };
  }
  var states = [];
  var wanted = {};
  r.files.forEach(function (rel) { wanted[rel] = 1; });

  r.files.forEach(function (rel) {
    var dst = path.join(dir, rel);
    var libHash = sha256(fs.readFileSync(libFile(rel)));
    var locked = lock.files && lock.files[rel];
    if (!locked) { states.push({ path: rel, state: 'new-required' }); return; }
    if (!fs.existsSync(dst)) { states.push({ path: rel, state: 'missing' }); return; }
    var dstHash = sha256(fs.readFileSync(dst));
    if (dstHash !== locked) { states.push({ path: rel, state: dstHash === libHash ? 'current' : 'modified' }); return; }
    states.push({ path: rel, state: libHash === locked ? 'current' : 'outdated' });
  });
  Object.keys(lock.files || {}).forEach(function (rel) {
    if (!wanted[rel]) states.push({ path: rel, state: 'removed-upstream' });
  });

  function count(s) { return states.filter(function (x) { return x.state === s; }).length; }
  var idx = opts.noIndex ? null : indexFiles(r.files);
  /* 与 add 同一条边界（WP0-R6）：--apply 也不许写到 --to 之外 */
  var guard = checkContainment(dir, r.files.concat(idx ? Object.keys(idx) : []));
  if (guard.bad.length) {
    return {
      ok: false, kind: 'usage',
      message: '目标目录里有指向外部的符号链接，拒绝写入（工具不往 --to 之外写文件）：'
        + guard.bad.join('；') + '。请把链接换成真实目录，或换一个 --to。'
    };
  }
  var gstates = idx ? classifyGenerated(dir, idx, lock) : [];
  var summary = {
    current: count('current'), outdated: count('outdated'), modified: count('modified'),
    missing: count('missing'), newRequired: count('new-required'), removedUpstream: count('removed-upstream'),
    generatedModified: gstates.filter(function (g) { return g.state === 'modified'; }).length
  };
  var stale = summary.outdated + summary.missing + summary.newRequired;
  var res = {
    ok: stale === 0 && summary.modified === 0 && summary.generatedModified === 0,
    dir: dir, lockVersion: lock.agentcss, libVersion: libVersion(),
    components: r.components, files: states, generated: gstates,
    summary: summary, applied: [], skipped: []
  };
  if (!opts.apply) {
    if (!res.ok) res.kind = 'stale';
    return res;
  }

  var force = !!opts.force;
  var lockFiles = {};
  Object.keys(lock.files || {}).forEach(function (k) { if (wanted[k]) lockFiles[k] = lock.files[k]; });
  states.forEach(function (s) {
    if (s.state === 'outdated' || s.state === 'missing' || s.state === 'new-required') {
      writeAtomic(path.join(dir, s.path), fs.readFileSync(libFile(s.path)));
      lockFiles[s.path] = sha256(fs.readFileSync(libFile(s.path)));
      res.applied.push(s.path);
    } else if (s.state === 'modified') {
      if (force) {
        writeAtomic(path.join(dir, s.path), fs.readFileSync(libFile(s.path)));
        lockFiles[s.path] = sha256(fs.readFileSync(libFile(s.path)));
        res.applied.push(s.path);
      } else res.skipped.push(s.path);
    } else if (s.state === 'current') {
      lockFiles[s.path] = sha256(fs.readFileSync(libFile(s.path)));
    }
  });
  /* 生成物与组件文件同一套规则（WP0-R2）：被改过就跳过，--force 才覆盖。
     只记录**真的写下去 / 本来就一致**的哈希 —— 跳过的那个保持旧值，
     否则下次它会看起来"没被改过"，保护就失效了。 */
  var lockGenerated = {};
  if (idx) {
    gstates.forEach(function (g) {
      if (g.state === 'same') { lockGenerated[g.path] = g.hash; return; }
      if (g.state === 'modified' && !force) {
        res.skipped.push(g.path);
        /* 🔴 保留**旧**指纹，不能删。删了下次就没有参照物，只能走重建路径；
           保留着，下一次仍然会判出"它被改过" —— 保护是持续的，不是一次性的。 */
        if (lock.generated && lock.generated[g.path]) {
          lockGenerated[g.path] = lock.generated[g.path];
        }
        return;
      }
      writeAtomic(path.join(dir, g.path), idx[g.path]);
      lockGenerated[g.path] = g.hash;
      res.applied.push(g.path);
    });
  } else if (lock.generated) {
    lockGenerated = lock.generated;
  }
  var newLock = {
    schema: 2, agentcss: res.skipped.length ? lock.agentcss : libVersion(),
    requested: lock.requested || r.components, components: r.components, 'with': lock['with'] || [],
    files: lockFiles, generated: lockGenerated
  };
  /* 锁最后写：index 写失败时不会留下一份"声称生成物是新的"的锁。 */
  writeAtomic(path.join(dir, LOCK_NAME), JSON.stringify(newLock, null, 2) + '\n');
  res.ok = res.skipped.length === 0;
  if (!res.ok) {
    res.kind = 'conflict';
    res.message = res.skipped.length + ' 个文件被改过，没有覆盖：' + res.skipped.join(', ') + '。确认要丢掉改动请加 --force。';
  }
  return res;
}

module.exports = {
  add: add, upgrade: upgrade, resolve: resolve, cssHeaderDeps: cssHeaderDeps,
  indexFiles: indexFiles, readLock: readLock,
  BASE: BASE, EXTRAS: EXTRAS, LOCK_NAME: LOCK_NAME
};
