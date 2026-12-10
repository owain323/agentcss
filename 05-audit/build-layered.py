#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
build-layered.py — 生成可选的 CSS `@layer` 隔离产物（layered/）

目的：
  让接入 Tailwind / Bootstrap / 存量业务样式的现代项目可以通过
  `import 'agentcss/layered/tokens.css'`、`import 'agentcss/layered/primitives/button/button.css'`
  将 agentcss 规则放入具名级联层：
    @layer agentcss.tokens, agentcss.base, agentcss.components;
  宿主未分层样式自然胜过库样式，无需 `!important`。
  默认 `dist/` 产物与源码一个字节都不变（老旧 WebView 零影响）。

用法：
  python 05-audit/build-layered.py            # 重建 layered/
  python 05-audit/build-layered.py --check    # 校验 layered/ 与 dist/ 现算逐字节一致且去壳等价
  python 05-audit/build-layered.py --selftest # 反向控制：篡改产物或删层包裹必须判红
"""
from __future__ import annotations

import io
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')
OUT_DIR = os.path.join(ROOT, 'layered')

LAYER_ORDER = '@layer agentcss.tokens,agentcss.base,agentcss.components;'
BASE_FILES = {'base.reset.css', 'typography.css', 'page.css'}


def layer_for(rel_in_dist: str) -> str:
    """rel_in_dist 形如 01-tokens/tokens.css 或 02-primitives/button/button.css"""
    parts = rel_in_dist.replace('\\', '/').split('/')
    top = parts[0]
    fn = parts[-1]
    if top == '01-tokens':
        return 'agentcss.base' if fn in BASE_FILES else 'agentcss.tokens'
    return 'agentcss.components'


def wrap_css(css: str, layer_name: str) -> str:
    """将 minified CSS 包进具名 @layer，保留前置 @charset / @import 在层外。"""
    s = css.strip()
    prefix = []
    while True:
        m = re.match(r'^(@(?:charset|import)\b[^;]*;)\s*', s)
        if not m:
            break
        prefix.append(m.group(1))
        s = s[m.end():]
    head = ''.join(prefix)
    return f'{head}{LAYER_ORDER}@layer {layer_name}{{{s}}}\n'


def unwrap_css(layered_css: str) -> tuple[str, str]:
    """反向解包：返回 (layer_name, inner_css)，供等价性校验使用。"""
    s = layered_css.strip()
    m = re.search(
        re.escape(LAYER_ORDER) + r'@layer\s+([a-zA-Z0-9._-]+)\{([\s\S]*)\}$',
        s,
    )
    if not m:
        return '', ''
    return m.group(1), m.group(2)


def expected() -> dict[str, str]:
    """返回 { layered 相对路径: 预期内容 }（含顶层短别名 tokens.css 等）。"""
    out: dict[str, str] = {}
    for dirpath, _dn, filenames in os.walk(DIST):
        for fn in sorted(filenames):
            if not fn.endswith('.css'):
                continue
            ap = os.path.join(dirpath, fn)
            rel_dist = os.path.relpath(ap, DIST).replace('\\', '/')
            css = io.open(ap, encoding='utf-8').read()
            lname = layer_for(rel_dist)
            wrapped = wrap_css(css, lname)
            out[rel_dist] = wrapped
    return dict(sorted(out.items()))


def build() -> int:
    exp = expected()
    os.makedirs(OUT_DIR, exist_ok=True)
    for rel, content in exp.items():
        ap = os.path.join(OUT_DIR, rel)
        os.makedirs(os.path.dirname(ap), exist_ok=True)
        with io.open(ap, 'w', encoding='utf-8', newline='') as f:
            f.write(content)
    # 清理孤儿文件
    keep = set(exp.keys())
    removed = 0
    for dirpath, _dn, filenames in os.walk(OUT_DIR):
        for fn in filenames:
            ap = os.path.join(dirpath, fn)
            rel = os.path.relpath(ap, OUT_DIR).replace('\\', '/')
            if rel not in keep:
                os.remove(ap)
                removed += 1
    print(f'  [OK]   已生成 layered/（{len(exp)} 个 CSS 文件，清理孤儿 {removed} 个）')
    return 0


def verify(exp: dict[str, str], disk_map: dict[str, str]) -> list[str]:
    bad = []
    exp_keys = set(exp.keys())
    disk_keys = set(disk_map.keys())
    for miss in sorted(exp_keys - disk_keys):
        bad.append(f'缺失 layered/{miss}')
    for extra in sorted(disk_keys - exp_keys):
        bad.append(f'孤儿文件 layered/{extra}')
    for rel in sorted(exp_keys & disk_keys):
        if disk_map[rel] != exp[rel]:
            bad.append(f'内容不一致 layered/{rel}')
            continue
        lname, inner = unwrap_css(disk_map[rel])
        if lname != layer_for(rel):
            bad.append(f'层名错误 layered/{rel}（期望 {layer_for(rel)}，实际 {lname!r}）')
        dist_raw = io.open(os.path.join(DIST, rel), encoding='utf-8').read().strip()
        if inner != dist_raw:
            bad.append(f'去层后与 dist/{rel} 不等价')
    return bad


def check() -> int:
    if not os.path.isdir(OUT_DIR):
        print('  [FAIL] layered/ 不存在，请先运行 python 05-audit/build-layered.py')
        return 1
    exp = expected()
    disk: dict[str, str] = {}
    for dirpath, _dn, filenames in os.walk(OUT_DIR):
        for fn in filenames:
            ap = os.path.join(dirpath, fn)
            rel = os.path.relpath(ap, OUT_DIR).replace('\\', '/')
            disk[rel] = io.open(ap, encoding='utf-8').read()
    bad = verify(exp, disk)
    if bad:
        print('  [FAIL] layered/ 校验不通过：')
        for b in bad[:20]:
            print('         ' + b)
        return 1
    print(f'  [OK]   layered/ 与 dist/ 逐字节等价（{len(exp)} 个 CSS 文件，@layer 包装无漂移）')
    return 0


def selftest() -> int:
    exp = expected()
    if not exp:
        print('  [FAIL] selftest: dist/ 中未找到任何 CSS')
        return 1
    first_key = next(iter(exp))
    # 正例
    if verify(exp, dict(exp)):
        print('  [FAIL] selftest: 干净副本竟然判红')
        return 1
    # 反例 1：篡改单个文件字节
    mut1 = dict(exp)
    mut1[first_key] = mut1[first_key] + '/* tampered */'
    if not verify(exp, mut1):
        print('  [FAIL] selftest: 篡改 layered 文件未被抓到')
        return 1
    # 反例 2：删掉 @layer 包裹
    mut2 = dict(exp)
    mut2[first_key] = '.btn{color:red}'
    if not verify(exp, mut2):
        print('  [FAIL] selftest: 缺失 @layer 包裹未被抓到')
        return 1
    # 反例 3：孤儿文件
    mut3 = dict(exp)
    mut3['02-primitives/ghost.css'] = '@layer agentcss.components{}'
    if not verify(exp, mut3):
        print('  [FAIL] selftest: 孤儿文件未被抓到')
        return 1
    print('  [OK]   build-layered selftest passed (tamper / missing-@layer / orphan all rejected)')
    return 0


def main() -> int:
    args = sys.argv[1:]
    if '--selftest' in args:
        return selftest()
    if '--check' in args:
        return check()
    return build()


if __name__ == '__main__':
    sys.exit(main())
