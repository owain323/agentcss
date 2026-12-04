#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
a11y.py — 无障碍静态门禁

检查的是**能静态判定**的四类问题，全部对应 WCAG 的明确条款：

  1. 表单控件无可访问名称   WCAG 3.3.2 / 1.3.1 / 4.1.2
  2. <img> 缺 alt          WCAG 1.1.1
  3. <button> 无可读文本   WCAG 4.1.2
  4. <html> 缺 lang        WCAG 3.1.1
  5. 标题层级跳级          WCAG 1.3.1  最佳实践

🔴 这个门禁**查不出**什么（别指望它）：
   - 对比度 → contrast.py
   - 键盘是否真的可达 → 必须真机 Tab
   - focus 是否可见 → states.py + 真机
   - 屏幕阅读器实际播报内容 → 必须真机
   - `<button>` 里只有 `<svg><title>…</title></svg>` 的图标按钮：
     本门禁认 aria-label / 可见文本 / 内部 `<img alt>`，**不认 svg title**
     ⇒ 会报成"没有可读文本"。这类按钮请补 aria-label（那本来也更稳）。
   - **不是完整的 Accessible Name 计算**。本门禁只判"名字的来源在不在"：
     `aria-label` 去空白后非空、`aria-labelledby` 至少指向一个真实存在的 id、
     可见文字不在 `aria-hidden` 子树里。它**不计算**被引用元素的文本内容，
     也不模拟 `role="presentation"` / 伪元素 content / 影子 DOM。
     ⇒ 运行时权威是 `a11y-ax.js`（读真实 AX 树）。两者结论冲突时以它为准。
   🔴🔴 **JS 动态生成的内容扫不到** —— 本门禁只解析静态 HTML。
      实测踩过：states demo 里四个状态的标题是 JS 生成的 <h3>，
      静态扫不到 → 门禁放行；但运行时它们确实造成了 h1 → h3 跳级。
      **组件内部的标题不要用 h1–h6**，用 p + 类名保持视觉，
      这样既不进文档大纲，也不会造成跳级。
   静态检查只能覆盖"文本特征"，运行时行为一律抓不到。

用法：
    python a11y.py demo.html
    python a11y.py --dir <目录>        # 递归扫所有 .html
    python a11y.py <file.html> --strict  # 标题层级等也报（默认报）

退出码：0 = 干净；1 = 有 HIGH 级问题
"""

import sys
import os
import re
import glob
from html.parser import HTMLParser

# 严重度
HIGH, LOW = 'HIGH', 'LOW'

# 这些控件必须有可访问名称
FORM_TAGS = ('input', 'select', 'textarea')
# 这些 type 的 input 不需要
SKIP_INPUT_TYPES = ('hidden', 'submit', 'button', 'reset', 'image')
# 这些元素必须有 alt
IMG_TAGS = ('img',)
# 空元素：没有结束标签，不能进 aria-hidden 的标签栈（否则栈永远不弹）
VOID_TAGS = ('area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
             'link', 'meta', 'param', 'source', 'track', 'wbr')


def _btn_msg(fr, dead_refs):
    """button-name 的报错文案。把"为什么没有名字"说清楚 ——
    `aria-labelledby` 指向不存在的 id，与"根本没写"是两种不同的错法。"""
    if dead_refs:
        why = 'aria-labelledby 指向的 id 不存在（%s）' % ' '.join(dead_refs)
    else:
        why = '没有可读文本、也没有 aria-label'
    tail = '' if fr['closed'] else '，且到文件结尾都没闭合'
    return ('<button> %s（WCAG 4.1.2）%s。修法：写可见文字、加 aria-label，'
            '或给内部 <img> 一个 alt' % (why, tail))


class Checker(HTMLParser):
    def __init__(self, collect_only=False):
        HTMLParser.__init__(self, convert_charrefs=True)
        self.collect_only = collect_only   # 第一遍：只收集 label[for]，不报问题
        self.problems = []          # (sev, rule, line, msg)
        self.labels = {}            # for -> True
        self.label_wrapping = 0     # 当前 label 深度
        self.headings = []          # (level, line)
        self.ids = set()
        self._in_label = False
        # 🔴 2026-12（WP0-C5e）：button 用一个**帧**记状态，而不是三个散落的标量。
        #   原来这里是 `_text_depth` / `_btn_text` / `_btn_open` / `_btn_needs_label`
        #    四个字段，其中三个**只写不读**（`_text_depth`、`_btn_text`、
        #    以及 `_stack`）—— 看起来"在处理按钮文本"，实际上没有任何一处
        #    把它们读出来判过。`finish()` 里也从来没有报告过空 button，
        #    而本文件的文档第 10 行写着「3. <button> 无可读文本 WCAG 4.1.2」。
        #    ⇒ 文档说查了、代码没查，比不查更危险（你会以为有人在看）。
        #    帧结构：{'line','named','refs','hidden','closed'}
        #
        # 🔴 2026-12（WP0-R5）：名称判定不能只看"属性在不在"
        #   · `aria-label=" "` 原来是 `bool(" ")` ⇒ True，空白被当成名字；
        #   · `aria-labelledby="missing-id"` 原来只要属性出现就算有名字，
        #     哪怕被引用的节点根本不存在。
        #   两者都会让"空按钮"这条判据**在该红时不红**，而报告照样绿。
        #   ⇒ aria-label 必须 strip 后非空；aria-labelledby 必须至少解析到一个
        #     真实存在的 id。后者要等全文解析完才能判（id 可能在按钮之后），
        #     所以带 refs 的帧**推迟到 finish() 结算**。
        #   ⚠️ 这不等于完整的 Accessible Name 计算：被引用元素的文本内容、
        #     aria-hidden 祖先、role=presentation 等仍不模拟 ——
        #     运行时权威是 a11y-ax.js 读真实 AX 树。本文件只是静态启发式。
        self._btn_stack = []
        self._btn_deferred = []     # 等 finish() 解析 aria-labelledby 的帧
        self._hidden_tags = []      # 进入 aria-hidden="true" 子树的标签名

    # -------------------------------------------------------------- helpers
    def _line(self):
        return self.getpos()[0]

    def _add(self, sev, rule, msg):
        self.problems.append((sev, rule, self._line(), msg))

    @staticmethod
    def _attrs(attrs):
        return {k.lower(): (v if v is not None else '') for k, v in attrs}

    # -------------------------------------------------------------- 标签
    def handle_starttag(self, tag, attrs):
        a = self._attrs(attrs)
        line = self._line()
        # aria-hidden 子树里的文字对辅助技术不可见 ⇒ 不能算可访问名。
        if a.get('aria-hidden', '').lower() == 'true' and tag not in VOID_TAGS:
            self._hidden_tags.append(tag)
        if a.get('id'):
            self.ids.add(a['id'])

        if tag == 'html':
            if not a.get('lang'):
                self._add(HIGH, 'html-lang', '<html> 缺 lang 属性（WCAG 3.1.1）')

        elif tag == 'label':
            if a.get('for'):
                self.labels[a['for'].lower()] = True
            self._in_label = True

        elif tag in FORM_TAGS:
            self._check_form(tag, a)

        elif tag in IMG_TAGS:
            # alt="" 是合法的（装饰图必须显式写空），缺 alt 属性才是错
            if 'alt' not in a:
                self._add(HIGH, 'img-alt',
                          '<img src="%s"> 缺 alt 属性（WCAG 1.1.1）。'
                          '装饰图要显式写 alt=""，不要省略' % a.get('src', '?')[:40])
            # 图标按钮：`<button><img alt="删除"></button>` 的可访问名来自 alt
            if (self._btn_stack and not self._hidden_tags
                    and a.get('alt', '').strip()):
                self._btn_stack[-1]['named'] = True

        elif tag == 'button':
            self._btn_stack.append({
                'line': line,
                # 🔴 必须 strip：`aria-label=" "` 不是名字（WP0-R5）
                'named': bool(a.get('aria-label', '').strip()),
                # 🔴 aria-labelledby 要等全文解析完再解析（id 可能在按钮之后）
                'refs': (a.get('aria-labelledby') or '').split(),
                'hidden': bool(self._hidden_tags),
                'closed': False,
            })

        elif re.match(r'h[1-6]$', tag):
            self.headings.append((int(tag[1]), line))

    def handle_endtag(self, tag):
        if tag == 'label':
            self._in_label = False
        elif tag == 'button':
            # 🔴 2026-12（WP0-C5e）：这里原来把 `_btn_needs_label` 直接清零，
            #    于是"空 button"这个状态在离开标签时被**抹掉**，finish() 再也
            #    看不到它 —— 判据不是"判错了"，是**从来没判过**。
            #    现在改成出栈时结算。
            if self._btn_stack:
                fr = self._btn_stack.pop()
                fr['closed'] = True
                self._settle_btn(fr)
        # aria-hidden 子树出栈（只在标签名对得上时弹，容忍畸形嵌套）
        if self._hidden_tags and self._hidden_tags[-1] == tag:
            self._hidden_tags.pop()

    def handle_data(self, data):
        # button 内的可见文本（含内部 <span> 等）都算可访问名；
        # aria-hidden 子树里的文字不算（它压根不会被念出来）。
        if self._btn_stack and not self._hidden_tags and data.strip():
            self._btn_stack[-1]['named'] = True

    # -------------------------------------------------------- button 结算
    def _settle_btn(self, fr):
        """结算一个 button 帧。带 aria-labelledby 的**推迟**到 finish()。"""
        if fr['named'] or fr['hidden']:
            return
        if fr['refs']:
            self._btn_deferred.append(fr)
            return
        self.problems.append((HIGH, 'button-name', fr['line'], _btn_msg(fr, None)))

    def _settle_deferred(self):
        """finish() 里结算：aria-labelledby 至少指向一个真实存在的 id 才算有名字。"""
        for fr in self._btn_deferred:
            if any(r in self.ids for r in fr['refs']):
                continue
            self.problems.append((HIGH, 'button-name', fr['line'],
                                  _btn_msg(fr, fr['refs'])))
        self._btn_deferred = []

    # -------------------------------------------------------------- 检查
    def _check_form(self, tag, a):
        # 第一遍（collect_only）只收集 label[for]，不做任何检查
        if self.collect_only:
            return
        # 🔴 aria-hidden="true" 的元素对辅助技术完全不可见，
        #    不需要可访问名称，也不该被报（demo 里的反例演示常这么写）。
        if a.get('aria-hidden', '').lower() == 'true':
            return

        itype = a.get('type', '').lower()
        if tag == 'input' and itype in SKIP_INPUT_TYPES:
            return

        # 已包裹在 <label> 里就算有名称
        if self._in_label:
            return

        if a.get('aria-label') or a.get('aria-labelledby'):
            return

        eid = a.get('id')
        if eid and eid.lower() in self.labels:
            return

        extra = ''
        if eid:
            extra = '（有 id="%s" 但没有对应的 <label for="%s">）' % (eid, eid)
        self._add(HIGH, 'form-label',
                  '<%s> 没有可访问名称（WCAG 4.1.2 / 3.3.2）%s '
                  '修法：加 <label for>、包进 <label>、或写 aria-label' % (tag, extra))

    # -------------------------------------------------------------- 收尾
    def finish(self):
        # 未闭合的 <button>：解析到结尾还留在栈里，一样要结算 ——
        # 不能因为"没见到 </button>"就把它放过（截断的 HTML 也是真页面）。
        for fr in self._btn_stack:
            self._settle_btn(fr)
        self._btn_stack = []
        # aria-labelledby 的解析要等全文扫完（id 可能在按钮之后）
        self._settle_deferred()

        # 标题层级
        if self.headings:
            h1 = [l for lvl, l in self.headings if lvl == 1]
            if len(h1) == 0:
                self.problems.append((HIGH, 'heading', self.headings[0][1],
                                      '整页没有一个 <h1>'))
            elif len(h1) > 1:
                self.problems.append((LOW, 'heading', h1[1],
                                      '有 %d 个 <h1>（通常 1 个就够）' % len(h1)))
            prev = 0
            for lvl, line in self.headings:
                if prev and lvl > prev + 1:
                    self.problems.append((LOW, 'heading', line,
                                          '标题从 h%d 跳到 h%d（WCAG 1.3.1）' % (prev, lvl)))
                prev = lvl
        return self.problems


import re  # noqa: E402  已在顶部导入，此行仅为提醒


def check_file(path):
    with open(path, encoding='utf-8', errors='replace') as f:
        src = f.read()

    # 🔴 修正一个真 bug：单遍扫描**假设 label 出现在 input 之前**。
    #    但两种顺序都是合法的 ——
    #      <label for="x">…</label><input id="x">    （label 在前）
    #      <input id="x"><label for="x">…</label>    （input 在前，本库现在用这个）
    #    单遍扫到 input 时 self.labels 还是空的 ⇒ 全部误报"缺可访问名称"。
    #    改两遍：第一遍只收集 label[for]，第二遍才检查。
    try:
        c0 = Checker(collect_only=True)
        c0.feed(src)
    except Exception:
        pass

    c = Checker()
    c.labels = c0.labels
    try:
        c.feed(src)
    except Exception as e:                       # 解析失败也要报，不许静默
        return [(HIGH, 'parse', 0, 'HTML 解析失败：%s' % e)], 0
    return c.finish(), len(c.headings)


def _selftest():
    """反向控制：判据必须在该红时红、该绿时绿。

    🔴 2026-12（WP0-C5e）：为什么这条要有自检
       `<button>` 判据此前的状态是「文档说查了、代码没查」，而**没有任何东西
       会因此变红** —— 一篇 199 个 button 的仓库里放 0 个空按钮，判据错了
       一百次也不会有人发现。判据的错法里，这一种最贵：
       它不是"判错了"，是"从来没判过"，连假绿都算不上，是空转。
      ⇒ 按本仓既有约定接成 `a11y-rev`（同 css-parse-rev / *-rev 系列）。
    """
    import tempfile

    CASES = [
        # (名字, HTML, 期望报 button-name)
        ('空 button',                 '<button></button>', True),
        ('只有空白',                   '<button>   \n </button>', True),
        ('有文字',                     '<button>保存</button>', False),
        ('aria-label',                '<button aria-label="关闭"></button>', False),
        # 🔴 WP0-R5：下面三条原来都**被当成有名字**，这是判据的漏洞
        ('aria-label 只有空格',        '<button aria-label="  "></button>', True),
        ('aria-labelledby 指向不存在的 id',
         '<button aria-labelledby="nope"></button>', True),
        ('只有 aria-hidden 文字',      '<button><span aria-hidden="true">×</span></button>', True),
        # 正例：labelledby 解析得到（id 在按钮**之后**也要能解析）
        ('aria-labelledby 指向真实 id',
         '<button aria-labelledby="x"></button><span id="x">关闭</span>', False),
        ('labelledby 多个 id，命中一个',
         '<button aria-labelledby="nope y"></button><i id="y">关闭</i>', False),
        # 整只按钮 aria-hidden：AT 根本看不到它，不该要求名字
        ('button 本身 aria-hidden',    '<button aria-hidden="true"></button>', False),
        ('文字在 span 里',             '<button><span>保存</span></button>', False),
        ('图标按钮 img alt',           '<button><img src="a.png" alt="删除"></button>', False),
        ('图标按钮 img 空 alt',        '<button><img src="a.png" alt=""></button>', True),
        ('未闭合的空 button',          '<button>', True),
        ('两个：一个空一个有字',        '<button></button><button>好</button>', True),
        # 良性对照：这几种都不该被 button 判据牵连
        ('正常页面（对照）',           '<p>正文</p><button>确定</button>', False),
    ]

    print('  === <button> 可访问名反向控制（WP0-C5e）===')
    bad = 0
    tmp = tempfile.mkdtemp(prefix='a11y-selftest-')

    def scan(body):
        """把一段 HTML 落盘再扫 —— 必须走 check_file 的真实入口，不许直接喂 Checker。"""
        p = os.path.join(tmp, 'case.html')
        with open(p, 'w', encoding='utf-8', newline='\n') as f:
            f.write('<!doctype html><html lang="zh"><head><title>t</title></head>'
                    '<body>%s</body></html>' % body)
        probs, _ = check_file(p)
        return probs

    try:
        for name, body, want in CASES:
            probs = scan(body)
            got = any(rule == 'button-name' for _, rule, _, _ in probs)
            if got == want:
                print('  [OK  ] %-24s %s' % (name, '报' if want else '不报'))
            else:
                bad += 1
                print('  [FAIL] %-24s 期望%s 实得%s' % (name, '报' if want else '不报',
                                                        '报' if got else '不报'))
                for x in probs:
                    print('         %r' % (x,))

        # 元反向：把 handle_endtag 换回"出栈但不结算"的旧行为，空 button 必须变不报。
        # 否则"修好了"只是一句口号 —— 也许这些样本本来就逼不出这个 bug。
        orig = Checker.handle_endtag

        def legacy(self, tag):
            if tag == 'label':
                self._in_label = False
            elif tag == 'button':
                if self._btn_stack:
                    self._btn_stack.pop()      # 旧行为：出栈但**不结算**
        try:
            Checker.handle_endtag = legacy
            leaked = any(rule == 'button-name' for _, rule, _, _ in scan('<button></button>'))
        finally:
            Checker.handle_endtag = orig
        if leaked:
            bad += 1
            print('  [FAIL] 元反向：旧行为下空 button 仍然被报 ⇒ 样本逼不出 bug')
        else:
            print('  [OK  ] 元反向：旧行为下空 button 确实漏报')

        # 元反向 ②：把"名称判定"换回 0.28.2 的写法（属性在就算有名字），
        #   `aria-label=" "` 与死引用必须变**不报** —— 否则新增的那三条样本
        #   逼不出这个 bug，"收紧了"只是一句口号。
        orig_start = Checker.handle_starttag

        def legacy_start(self, tag, attrs):
            orig_start(self, tag, attrs)
            if tag == 'button' and self._btn_stack:
                a = self._attrs(attrs)
                fr = self._btn_stack[-1]
                fr['named'] = bool(a.get('aria-label') or a.get('aria-labelledby'))
                fr['refs'] = []

        try:
            Checker.handle_starttag = legacy_start
            old_says_ok = []
            for name in ('aria-label 只有空格', 'aria-labelledby 指向不存在的 id'):
                body = dict((n, b) for n, b, _ in CASES)[name]
                if not any(rule == 'button-name' for _, rule, _, _ in scan(body)):
                    old_says_ok.append(name)
        finally:
            Checker.handle_starttag = orig_start
        if len(old_says_ok) == 2:
            print('  [OK  ] 元反向：旧名称判定下，空白 aria-label 与死引用都漏报')
        else:
            bad += 1
            print('  [FAIL] 元反向：旧名称判定下只漏报了 %d/2 条 ⇒ 样本逼不出 bug'
                  % len(old_says_ok))
    finally:
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)

    if bad:
        print('  ❌ %d 项不通过' % bad)
        return 1
    print('  ✅ <button> 反向控制全绿（%d 条）' % (len(CASES) + 1))
    return 0


def main():
    if '--selftest' in sys.argv:
        return _selftest()
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args or '--help' in sys.argv:
        print(__doc__)
        return 2

    paths = []
    for a in args:
        if os.path.isdir(a):
            paths.extend(glob.glob(os.path.join(a, '**', '*.html'), recursive=True))
        else:
            paths.append(a)
    paths = [p for p in paths if os.path.isfile(p)]
    if not paths:
        print('没找到 HTML 文件')
        return 2

    root = os.path.commonpath(paths) if len(paths) > 1 else None
    total_high = 0
    for p in paths:
        probs, nh = check_file(p)
        name = os.path.relpath(p, root).replace('\\', '/') if root else os.path.basename(p)
        high = [x for x in probs if x[0] == HIGH]
        low = [x for x in probs if x[0] == LOW]
        total_high += len(high)
        if not probs:
            print('OK   %-44s %d 个标题层级正常' % (name, nh))
            continue
        print('%s %-44s HIGH %d / LOW %d' % ('FAIL' if high else 'WARN', name,
                                             len(high), len(low)))
        for sev, rule, line, msg in probs:
            print('       L%-4d [%-10s] %s' % (line, rule, msg))

    print()
    if total_high:
        print('HIGH 级 %d 项 —— 不许提交' % total_high)
        return 1
    print('无 HIGH 级问题。')
    return 0


if __name__ == '__main__':
    sys.exit(main())
