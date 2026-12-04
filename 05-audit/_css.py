#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
_css.py — 给 05-audit 下的 CSS 解析脚本用的**共享扫描器**

============================================================================
🔴 为什么必须单独抽出来
----------------------------------------------------------------------------
写 gen-theme-js.py 时实测踩到：数大括号配平的时候**没有跳过注释和字符串**，
于是 CSS 里一句注释中出现的 `{` 就让块提前结束 ⇒
浅色段只收到 101 个令牌（实为 107 个），`--switch-on` 整个丢失。

这不是理论风险。它当时只表现为一行 [WARN]，
**差点就这么过去了** —— 而它影响的是「暗色令牌差集」的正确性。

⇒ INVARIANT I-11（正则不是解析器）在本库是**用两次事故换来的**：
   ① tokens.css 注释里的中文分号被当成属性值 ⇒ --paper 丢失、暗色不生效
   ② 大括号计数没跳过注释 ⇒ 令牌收集不全

⇒ 所以这里提供的三个函数全部是**逐字符扫描**，
   显式处理：块注释 /* */、单引号串、双引号串。不做任何正则猜测。

============================================================================
提供
----------------------------------------------------------------------------
  scan_blocks(css)            → [(selector_text, body_text)]  扁平块列表
  find_block(css, open_idx)   → (body, 结束下标)
  parse_decls(body)           → [(name, value, note)]
  strip_comments(css)         → (去注释文本, 注释是否配平)
============================================================================
"""


def _scan(css, start, stop):
    """生成器：产出 (kind, text) —— kind ∈ {'code','comment','string'}。"""
    i, n = start, min(stop, len(css))
    buf = []
    kind = 'code'

    def flush():
        if buf:
            yield (kind, ''.join(buf))
            buf[:] = []

    while i < n:
        if kind == 'code':
            if css[i:i + 2] == '/*':
                yield from flush()
                end = css.find('*/', i + 2)
                if end < 0 or end >= n:
                    yield ('comment', css[i:n])
                    return
                yield ('comment', css[i:end + 2])
                i = end + 2
                continue
            if css[i] in '"\'':
                yield from flush()
                q = css[i]
                j = i + 1
                while j < n:
                    if css[j] == '\\':
                        j += 2
                        continue
                    if css[j] == q:
                        j += 1
                        break
                    j += 1
                yield ('string', css[i:j])
                i = j
                continue
            buf.append(css[i])
            i += 1
            continue
        # （本函数只在 kind='code' 时被调用外层，这里兜底）
        buf.append(css[i])
        i += 1
    yield from flush()


def find_block(css, open_idx):
    """
    open_idx 指向 '{'。返回 (块内容原文, '}' 之后的下标)。
    ⚠️ 括号计数**跳过注释与字符串** —— 否则注释里的 `{` 会让块提前结束。
    """
    assert css[open_idx] == '{', 'find_block 需要指向 {'
    depth, i, n = 0, open_idx, len(css)
    start = open_idx + 1
    while i < n:
        c = css[i]
        if c == '/' and css[i:i + 2] == '/*':
            end = css.find('*/', i + 2)
            i = n if end < 0 else end + 2
            continue
        if c in '"\'':
            q = c
            j = i + 1
            while j < n:
                if css[j] == '\\':
                    j += 2
                    continue
                if css[j] == q:
                    j += 1
                    break
                j += 1
            i = j
            continue
        if c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return css[start:i], i + 1
        i += 1
    return css[start:n], n


def parse_decls(body):
    """
    解析 `name: value;` 声明。返回 [(name, value, 前导注释)]。
    ⚠️ 真正跳过注释与字符串 —— 注释里的中文分号不会被当成属性值。
    """
    out, i, n = [], 0, len(body)
    pending_note = ''
    while i < n:
        c = body[i]
        if c == '/' and body[i:i + 2] == '/*':
            end = body.find('*/', i + 2)
            if end < 0:
                break
            pending_note = body[i + 2:end].strip()
            i = end + 2
            continue
        if c == '/' and body[i:i + 2] == '//':
            end = body.find('\n', i)
            i = n if end < 0 else end + 1
            continue
        if c in '"\'':
            q = c
            j = i + 1
            while j < n:
                if body[j] == '\\':
                    j += 2
                    continue
                if body[j] == q:
                    j += 1
                    break
                j += 1
            i = j
            continue
        if c in ' \t\r\n':
            i += 1
            continue
        # 声明：读到 ':' 再读到 ';'（在块末尾也接受无分号）
        colon = body.find(':', i)
        if colon < 0:
            break
        name = body[i:colon].strip()
        if not name or not (name[0].isalpha() or name[0] == '-' or name[0] == '_'):
            i = colon + 1
            continue
        # 值：从 colon 后扫到 ';'，跳过字符串与注释。
        # 🔴 必须**逐段拼接**而不是最后做 body[a:b] 切片：
        #    切片会把值里面夹的注释一起带出来 ——
        #    实测 `--sans` 的值变成了 "/* 拉丁 */\n -apple-system, ..."，
        #    其中含**真实换行** ⇒ 写进 JS 单引号字符串里直接 SyntaxError。
        j = colon + 1
        val_end = None
        seg = []
        while j < n:
            if body[j] == '/' and body[j:j + 2] == '/*':
                end = body.find('*/', j + 2)
                seg.append(' ')
                j = n if end < 0 else end + 2
                continue
            if body[j] in '"\'':
                q = body[j]
                k = j + 1
                while k < n:
                    if body[k] == '\\':
                        k += 2
                        continue
                    if body[k] == q:
                        k += 1
                        break
                    k += 1
                seg.append(body[j:k])
                j = k
                continue
            if body[j] == ';':
                val_end = j
                break
            if body[j] == '{':
                # 嵌套块（如 @supports 内的声明）⇒ 跳过
                _, after = find_block(body, j)
                j = after
                continue
            seg.append(body[j])
            j += 1
        if val_end is None:
            val_end = n
        value = ' '.join(''.join(seg).split()).strip()
        out.append((name, value, pending_note))
        pending_note = ''
        i = val_end + 1
    return out


def strip_comments(css):
    """去掉块注释（保留字符串内容）。返回 (文本, 注释是否配平)。"""
    out, i, n, balanced = [], 0, len(css), True
    while i < n:
        if css[i] == '/' and css[i:i + 2] == '/*':
            end = css.find('*/', i + 2)
            if end < 0:
                balanced = False
                break
            out.append(' ')
            i = end + 2
            continue
        if css[i] in '"\'':
            q = css[i]
            j = i + 1
            while j < n:
                if css[j] == '\\':
                    j += 2
                    continue
                if css[j] == q:
                    j += 1
                    break
                j += 1
            out.append(css[i:j])
            i = j
            continue
        out.append(css[i])
        i += 1
    return ''.join(out), balanced


# ---------------------------------------------------------------------------
# 令牌取值：`var()` 解析（D5 的地基 · 全库唯一一份）
# ---------------------------------------------------------------------------
# 🔴 为什么必须收敛成一份（E31：同一个判断不写第二遍）
#   `contrast.py` / `dark-gate.py` / `cmp-contrast.py` 各自写了一遍
#   「从 CSS 里抠 `--x: #hex`」。三份实现只要有一份漏了某种写法（三色 hex、
#   `rgb()`、`var()` 引用），对比度就会**悄悄**少算几对，而报告照样有数字。
#
#   而 D5（令牌分两层）之后，语义令牌会写成 `--paper: var(--raw-paper)` ——
#   三份旧实现全部只认 hex，会直接把 30 个色令牌读成"不存在"。
#
#   ⇒ 解析 `var()` 这一步**本来就是必须写的**，所以写在这里、只写一次。
import re as _re

# 🔴 分隔符是 `;` **或** `}` —— CSS 允许最后一条声明不带分号，
#   只认 `;` 会静默漏掉每个块的最后一条（实测：
#   `--a:var(--b); --b:var(--a)}` 只读到 --a，
#   于是『循环引用』那个反向控制根本没被触发）。
_RE_DECL = _re.compile(r'(--[a-z0-9-]+)\s*:\s*([^;}]+)', _re.I)
_RE_VAR = _re.compile(r'^var\(\s*(--[a-z0-9-]+)\s*(?:,\s*(.*))?\)$', _re.I)


def declared_tokens(css):
    """→ {name: value}（**原样值**，后出现的覆盖先出现的）。

    只做词法，不做语义：值可能是 `#hex`、`rgb(...)`、`var(--x)`、`12px`。
    """
    out = {}
    for m in _RE_DECL.finditer(strip_comments(css)[0]):
        out[m.group(1).strip()] = m.group(2).strip()
    return out


def resolve_vars(tokens, _depth=0):
    """把 `var(--x)` 引用解析成最终值，返回新 dict（不修改入参）。

    🔴 三个必须做对的地方：
      ① **循环引用**（`--a: var(--b); --b: var(--a)`）必须**报错**，
         不能靠递归深度兜底 —— 那样只会得到一个莫名的 RecursionError。
      ② **未定义的引用**：`var(--nope)` 有 fallback 就用 fallback，
         没有就**保留原样**（不静默变成空串 —— 空串会让下游算出错误的对比度）。
      ③ 值里带多个 var 的（`var(--a) var(--b)`）目前**不解析**，
         保持原样并让调用方自己判断 —— 本库的令牌值是单值，
         真出现多值时应该显式加进来，而不是让解析器猜。
    """
    if _depth > 20:
        raise ValueError('var() 解析超过 20 层，可能是循环引用：%r'
                         % (list(tokens)[:5],))

    def one(name, seen):
        raw = tokens[name]
        m = _RE_VAR.match(raw.strip())
        if not m:
            return raw
        ref, fallback = m.group(1), m.group(2)
        if ref in seen:
            raise ValueError('var() 循环引用：%s' % ' → '.join(list(seen) + [ref]))
        if ref in tokens:
            return one(ref, seen + (ref,))
        if fallback is not None:
            return fallback.strip()
        return raw          # 未定义且无 fallback ⇒ 保留原样，不制造空值

    return {k: one(k, (k,)) for k in tokens}


def _blank(chunk):
    """等长空白（保留换行）—— 遮蔽后偏移量与行号都不变。"""
    return ''.join('\n' if c == '\n' else ' ' for c in chunk)


def _mask(css, mask_strings):
    """遮蔽注释（可选：连字符串一起）的**唯一**实现。

    🔴 2026-12（WP0-R3）：为什么必须合成一份
      原来只有 `mask_comments`（只遮注释）。`strip_media` 拿它遮蔽后再正则找
      结构性 `{`，于是字符串里的 `{` / `/*` 照样参与定位 —— 实测两条：
        · `content: "@media print {"` ⇒ 把字符串里的 `{` 当规则起点，
          `find_block` 从那里数括号，一路吃到文件结尾（删掉 59 字节真实 CSS）；
        · `content: "/*"` ⇒ 被当成注释起点，遮蔽到 EOF，
          后面**真的** `@media print` 块反而删不掉（0 字节被删）——
          纸面墨阶重新混进屏幕对比度计算，正是这个函数存在的理由被抹掉。
      ⇒ 词法状态只能有一份。这里做成一个扫描器 + 两个开关，
        不让"遮蔽注释"和"遮蔽字符串"各写一遍（E31 同源病）。
    """
    out = []
    i, n = 0, len(css)
    while i < n:
        if css.startswith('/*', i):
            j = css.find('*/', i + 2)
            j = n if j < 0 else j + 2
            out.append(_blank(css[i:j]))
            i = j
            continue
        c = css[i]
        if c in '"\'':
            q = c
            j = i + 1
            while j < n:
                if css[j] == '\\':
                    j += 2
                    continue
                if css[j] == q:
                    j += 1
                    break
                j += 1
            j = min(j, n)
            out.append(_blank(css[i:j]) if mask_strings else css[i:j])
            i = j
            continue
        # 普通代码段：一路走到下一个 `/*` 或下一个引号为止
        j = css.find('/*', i)
        j = n if j < 0 else j
        for q in ('"', "'"):
            k = css.find(q, i)
            if 0 <= k < j:
                j = k
        out.append(css[i:j])
        i = j
    return ''.join(out)


def mask_comments(css):
    """把注释替换成**等长空白**（保留换行），偏移量与原文完全一致；字符串原样保留。

    🔴 为什么不能用 `strip_comments` 代替
      `strip_comments` 会**删掉**注释 ⇒ 之后拿到的一切下标都对不上原文，
      写回文件时会错位。而这个函数的用途恰恰是「在原文里定位」：

          masked = mask_comments(css)
          i = RE.search(masked).start()      # 这个下标在 css 里同样有效

    🔴 为什么需要在注释遮蔽后再匹配 @media
      实测：`tokens.css` 里有一段注释**举着** `@media … prefers-color-scheme: dark`
      当例子（讲为什么不用 `light-dark()`）。直接搜会先命中注释里那段，
      再靠 `[^{]*` 一路吃到真实的 `{` —— 看着"能用"，其实是**偶然对齐**：
      只要注释里在它之前出现任何 `{`（比如贴一段示例 CSS），
      整个定位就会静默偏移到错误位置，而门禁照样给出结论。

    ⚠️ 本函数**不**遮蔽字符串（字符串是数据，有些消费方要读它的值）。
       要定位结构性字符（`{` `}` `@media`）请用 `mask_noncode`。
    """
    return _mask(css, False)


def mask_noncode(css):
    """遮蔽注释**与字符串**，只留结构性代码；偏移量/行号不变。

    给"按结构定位"的判据用：在它上面找到的 `{` 一定是真结构括号，
    不会是字符串里的字符（见 `_mask` 里的两条实测事故）。
    """
    return _mask(css, True)


def strip_media(css, keyword='print'):
    """删掉 `@media … keyword … { … }` 整块（按花括号配平，不按位置切分）。

    🔴 为什么需要它（2026-11）
    `tokens.css` 末尾多了一段 `@media print` 的纸面墨阶：`--text-secondary`
    在纸上压到 `#1f2328`、`--success` 压到 `#1c4526`。而 `contrast.py` 与
    `dark-gate.py` 的切分方式是「浅色取 `@media prefers-color-scheme: dark`
    之前、暗色取之后」—— 暗色那半截**包含了 print 段**，于是把纸面值当成
    暗色令牌，再和暗色的纸底 (#14171A) 比 ⇒ 报出一串 1.33:1 / 1.78:1 的假红。

    屏幕判据只该看屏幕值。纸面值由 `print-gate`（读真实 PDF）管 ——
    两套判据各管一个介质，混在一起两边都不准。

    🔴 2026-12（WP0-C5b）：切块不许自己数花括号
    这里原来从 `{` 起自己 `depth += 1 / -= 1`，既不看注释也不看字符串，实测两处：
      - `content: "}"` ⇒ depth 提前归零，块尾残留 ` }`（多删）
      - 注释里举一段 `@media print { 废弃 }` 当例子 ⇒ 被当成真块，
        连注释正文一起删掉，得到 `'/*  */'`（毁数据，且不报错）
    而这个文件里两样工具都是现成的：`find_block` 早就实现了跳过注释与字符串的
    配平，`mask_comments` 的文档更是在讲「注释里举 @media 当例子会静默偏移」。
    一个函数各写一遍更差的版本 —— 这就是 E31 同源病：同一份逻辑写两遍，
    迟早打架，而且打架时**不抛异常**，只是悄悄少删/多删，门禁照样给结论。
    ⇒ 定位走 mask_comments（等长遮蔽，下标与原文一致），切块走 find_block。

    🔴 2026-12（WP0-R3）：遮蔽必须**连字符串一起**
    只遮注释时，字符串里的 `{` 仍然是"可见"的结构字符 —— 实测：
      · `content: "@media print {"` ⇒ 定位到字符串里的 `{`，find_block 从那里
        数括号（它不知道引号在它之前就打开了），一路吃到 EOF，删掉 59 字节；
      · `content: "/*"` ⇒ mask_comments 把它当注释起点，遮蔽到 EOF，
        后面真的 `@media print` 反而删不掉（纸面值混进屏幕对比度）。
    ⇒ 定位改用 `mask_noncode`（注释 + 字符串一起遮蔽）。
      find_block 仍然吃原文 —— 它自带字符串/注释跳过，且起点现在是**真**结构括号。
    """
    masked = mask_noncode(css)
    pat = _re.compile(r'@media[^{]*\b' + _re.escape(keyword) + r'\b[^{]*\{')
    out, i = [], 0
    while True:
        m = pat.search(masked, i)
        if not m:
            out.append(css[i:])
            break
        out.append(css[i:m.start()])
        # m.end() - 1 是那个 `{`。mask_comments 只把注释字符换成等长空格、
        # 偏移量不变，且真 `{` 不会被遮蔽 ⇒ 该下标在 css 上同样指向这个 `{`。
        # find_block 保证返回的下标严格大于 `{` 的下标，循环不会原地打转。
        _, i = find_block(css, m.end() - 1)
    return ''.join(out)


# ===========================================================================
# 自检（--selftest）
# ===========================================================================
# 🔴 2026-12（WP0-C5b）：为什么这条要变成**永久**自检，而不是一次性脚本
#   这个 bug 的表现是「多删了 10225 字节真实 CSS」，而它**不抛异常、
#   不打印、退出码 0** —— 三个消费方（contrast / dark-gate / make-tiersnippet）
#   照常给出结论。一次性验证脚本跑完就没了，下次谁再手写一遍配平，
#   症状会和这次一模一样，而且同样安静。
#   ⇒ 按本仓既有约定（解析型模块一律带 --selftest，由 check-all.sh 接成
#     *-rev 一步）把它钉住。四类样本齐全：正例 / 反例 / 边界 / 第三态。
def _selftest():
    import sys

    CASES = [
        # ── 正例：该删的必须删干净 ────────────────────────────────
        ('P1 单个 print 块',
         '@media print { .a { color: red } }\n.b { color: blue }',
         '\n.b { color: blue }', 'print'),
        ('P2 介质限定词（and）',
         '@media screen and print { .a { color: red } }\n.b { x: 1 }',
         '\n.b { x: 1 }', 'print'),
        ('P3 多个块全删',
         '@media print{.a{x:1}}\nmid\n@media print { .b { y: 2 } }\nend',
         '\nmid\n\nend', 'print'),
        ('P4 块内嵌套 @supports',
         '@media print { @supports (color: red) { .a { color: red } } }\n.b { x: 1 }',
         '\n.b { x: 1 }', 'print'),
        ('P5 字符串里的 }（本条修的就是它）',
         '@media print { .a::after { content: "}" } }\n.b { color: blue }',
         '\n.b { color: blue }', 'print'),
        ('P6 注释里的假 @media（本条修的就是它）',
         '/* @media print { 废弃 } */\n@media print { .a { color: red } }\n.b { b: 2 }',
         '/* @media print { 废弃 } */\n\n.b { b: 2 }', 'print'),
        ('P7 注释里的 @media 把散文里的 print 串到真块（真实 tokens.css 的坑）',
         '/* 讲 `@media (prefers-color-scheme: dark)` 时提到 print */\n'
         '@media print { .a { x: 1 } }\n.b { y: 2 }',
         '/* 讲 `@media (prefers-color-scheme: dark)` 时提到 print */\n\n.b { y: 2 }',
         'print'),
        # ── P8/P9：字符串状态（WP0-R3 修的就是这两条）──────────────────
        ('P8 字符串里含**完整的** @media print { —— 不许当规则起点',
         '.a::before { content: "@media print {"; }\n'
         '@media print { .b { x: 1 } }\n.c { y: 2 }',
         '.a::before { content: "@media print {"; }\n\n.c { y: 2 }', 'print'),
        ('P9 字符串里含 /* —— 不许把后面的真 @media 遮蔽掉',
         '.a::before { content: "/*"; }\n'
         '@media print { .b { x: 1 } }\n.c { y: 2 }',
         '.a::before { content: "/*"; }\n\n.c { y: 2 }', 'print'),
        ('P10 字符串里同时有 { 和 }（括号配平不许被字符串带偏）',
         '@media print { .a::before { content: "}{" } }\n.b { x: 1 }',
         '\n.b { x: 1 }', 'print'),

        # ── 反例：不该动的一个字节都不许动 ────────────────────────
        ('N1 无 @media ⇒ 原样',
         '.a { color: red }\n.b { color: blue }',
         '.a { color: red }\n.b { color: blue }', 'print'),
        ('N2 别的介质不许删',
         '@media (min-width: 600px) { .a { x: 1 } }\n.b { y: 2 }',
         '@media (min-width: 600px) { .a { x: 1 } }\n.b { y: 2 }', 'print'),
        ('N3 @media printx 不许被 print 命中',
         '@media printx { .a { x: 1 } }\n.b { y: 2 }',
         '@media printx { .a { x: 1 } }\n.b { y: 2 }', 'print'),
        ('N4 声明值里的 "print" 不许触发删除',
         '@media screen { .a { content: "print" } }\n.b { y: 2 }',
         '@media screen { .a { content: "print" } }\n.b { y: 2 }', 'print'),
        ('N5 keyword=dark ⇒ print 块要留着',
         '@media print { .a { x: 1 } }\n@media (prefers-color-scheme: dark) { .b { y: 2 } }',
         '@media print { .a { x: 1 } }\n', 'dark'),

        # ── 边界 / 第三态：畸形输入不许崩、不许吞掉后半截 ─────────
        ('E1 未闭合块 ⇒ 吃到结尾，不崩',
         '@media print { .a { x: 1 }', '', 'print'),
        ('E2 空字符串', '', '', 'print'),
        ('E3 只有注释', '/* 只有注释 */', '/* 只有注释 */', 'print'),
        ('E4 注释里含未配平 { 不许让定位偏移',
         '@media print { /* 示例 { */ .a { x: 1 } }\n.b { y: 2 }',
         '\n.b { y: 2 }', 'print'),
        # ── E6：未闭合字符串（第三态）──────────────────────────────
        # 语法上已经非法。行为与 find_block 的第三态一致：视为吃到结尾。
        # 钉住它不是为了"这是对的"，是为了**下次改词法时能看见自己改了什么**。
        ('E6 未闭合字符串 ⇒ 视为吃到结尾，不崩、不造字节',
         '@media print { .a { content: "x } }\n.b { y: 2 }',
         '', 'print'),
    ]

    print('  === strip_media 反向控制（WP0-C5b / R3）===')
    checks, bad = 0, 0
    for name, src, want, kw in CASES:
        checks += 1
        got = strip_media(src, kw)
        ok = got == want
        if not ok:
            bad += 1
            print('  [FAIL] %s' % name)
            print('         输入: %r' % src)
            print('         实得: %r' % got)
            print('         期望: %r' % want)
        else:
            print('  [OK  ] %s' % name)

    # 幂等性：对已经处理过的文本再跑一次，必须逐字节相同。
    # 不幂等意味着「删一半」，而删一半在门禁里看起来和删干净一模一样。
    checks += 1
    once = strip_media('@media print { .a { x: 1 } }\n.b { y: 2 }', 'print')
    if strip_media(once, 'print') != once:
        bad += 1
        print('  [FAIL] E5 幂等（跑两次 ≠ 跑一次）')
    else:
        print('  [OK  ] E5 幂等（跑两次 == 跑一次）')

    # 反向控制的**元**控制：把实现换回修复前的版本，对应样本**必须变红**。
    # 否则说明那些样本根本逼不出这个 bug，「修好了」只是一句口号。
    def _legacy_v1(css, keyword='print'):
        """0.28.2 之前：正则定位 + 自己数括号（不看注释、不看字符串）。"""
        out, i = [], 0
        pat = _re.compile(r'@media[^{]*\b' + _re.escape(keyword) + r'\b[^{]*\{')
        while True:
            m = pat.search(css, i)
            if not m:
                out.append(css[i:])
                break
            out.append(css[i:m.start()])
            j, depth = m.end(), 1
            while j < len(css) and depth:
                if css[j] == '{':
                    depth += 1
                elif css[j] == '}':
                    depth -= 1
                j += 1
            i = j
        return ''.join(out)

    def _old_mask_comments(css):
        """0.28.2 的 mask_comments：只找 `/*`，不认字符串。

        ⚠️ 必须**照抄**旧实现，不能调用现在的 mask_comments ——
           本次重构顺手让它也会跳过字符串了（字符串里的 `/*` 不再是注释起点），
           拿新版去冒充旧版，元反向就成了自己测自己。
        """
        out, i, n = [], 0, len(css)
        while i < n:
            if css.startswith('/*', i):
                j = css.find('*/', i + 2)
                j = n if j < 0 else j + 2
                out.append(_blank(css[i:j]))
                i = j
            else:
                j = css.find('/*', i)
                j = n if j < 0 else j
                out.append(css[i:j])
                i = j
        return ''.join(out)

    def _legacy_v2(css, keyword='print'):
        """0.28.2：mask_comments（只遮注释）+ find_block —— 本次修的就是它。"""
        masked = _old_mask_comments(css)
        pat = _re.compile(r'@media[^{]*\b' + _re.escape(keyword) + r'\b[^{]*\{')
        out, i = [], 0
        while True:
            m = pat.search(masked, i)
            if not m:
                out.append(css[i:])
                break
            out.append(css[i:m.start()])
            _, i = find_block(css, m.end() - 1)
        return ''.join(out)

    def _meta(label, impl, prefixes):
        nonlocal checks, bad
        for name, src, want, kw in CASES:
            if not name.startswith(prefixes):
                continue
            checks += 1
            if impl(src, kw) == want:
                bad += 1
                print('  [FAIL] 元反向（%s）：%s 在旧实现下居然也过 ⇒ 样本逼不出 bug'
                      % (label, name))
            else:
                print('  [OK  ] 元反向（%s）：%s 在旧实现下确实红' % (label, name))

    _meta('v1 不遮注释', _legacy_v1, ('P5', 'P6', 'P7'))
    _meta('v2 只遮注释', _legacy_v2, ('P8', 'P9'))

    if bad:
        print('  ❌ %d 项不通过' % bad)
        return 1
    print('  ✅ strip_media 反向控制全绿（%d 条）' % checks)
    return 0


if __name__ == '__main__':
    import sys as _sys
    if '--selftest' in _sys.argv:
        _sys.exit(_selftest())
    _sys.stderr.write('用法: python _css.py --selftest\n')
    _sys.exit(2)
