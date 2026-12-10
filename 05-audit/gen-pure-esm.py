#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
gen-pure-esm.py — 从 dist/ 生成不污染 window 的纯净 ESM 入口（pure/*.mjs）

与 esm/*.mjs 的区别：
  · esm/*.mjs 为兼容存量用户，仍通过副作用挂到 window.*；
  · pure/*.mjs 直接基于 dist/（已去注释），用隔离 Proxy 接住 `global.<Name> = …`，
    导入后不会在 window / globalThis 上新增任何全局属性，支持按需 tree-shaking。

用法：
  python 05-audit/gen-pure-esm.py            # 生成 pure/*.mjs + pure/index.mjs
  python 05-audit/gen-pure-esm.py --check    # 校验 pure/ 与现算逐字节一致
  python 05-audit/gen-pure-esm.py --selftest # 反向控制：篡改或孤儿必须红
"""
from __future__ import annotations

import io
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')
OUT_DIR = os.path.join(ROOT, 'pure')
SRC_DIRS = ('02-primitives', '03-patterns')

RE_EXPORT = re.compile(r'^[ \t]*global\.([A-Za-z_$][\w$]*)[ \t]*=[^=]', re.M)
RE_IIFE_HEAD = re.compile(r'^\s*\(function\s*\(\s*global\s*\)\s*\{')
RE_IIFE_TAIL = re.compile(r'\}\)\(\s*typeof\s+window\s*!==\s*[\'"]undefined[\'"]\s*\?\s*window\s*:\s*globalThis\s*\);\s*$')

HEADER = (
    '/* ⚠️ 生成物，勿手改 —— 由 05-audit/gen-pure-esm.py 从 dist/ 生成（不污染 window）。\n'
    '   改源码后先跑 `npm run dist`，再跑 `python 05-audit/gen-pure-esm.py`。 */\n'
)

PROXY_PREAMBLE = (
    "const _host = typeof window !== 'undefined' ? window : globalThis;\n"
    "const _exports = Object.create(null);\n"
    "const _scope = new Proxy(_host, {\n"
    "  get(t, k) {\n"
    "    if (k in _exports) return _exports[k];\n"
    "    const v = t[k];\n"
    "    return typeof v === 'function' && !v.prototype ? v.bind(t) : v;\n"
    "  },\n"
    "  set(_t, k, v) { _exports[k] = v; return true; },\n"
    "  has(t, k) { return (k in _exports) || (k in t); },\n"
    "});\n"
)


def kebab(name: str) -> str:
    if name.isupper():
        return name.lower()
    return re.sub(r'(?<!^)(?=[A-Z])', '-', name).lower()


def scan_dist() -> list[tuple[str, str, str]]:
    """返回 [(rel_in_dist, export_name, dist_code), ...]"""
    pairs = []
    for d in SRC_DIRS:
        base = os.path.join(DIST, d)
        for dirpath, _dn, filenames in os.walk(base):
            for fn in sorted(filenames):
                if not fn.endswith('.js'):
                    continue
                ap = os.path.join(dirpath, fn)
                rel = os.path.relpath(ap, DIST).replace('\\', '/')
                code = io.open(ap, encoding='utf-8').read()
                names = RE_EXPORT.findall(code)
                if len(names) != 1:
                    raise SystemExit(f'dist/{rel} 导出名数量异常：{names}')
                pairs.append((rel, names[0], code))
    pairs.sort(key=lambda x: x[0])
    return pairs


def render_module(rel: str, name: str, code: str) -> str:
    if not RE_IIFE_HEAD.search(code) or not RE_IIFE_TAIL.search(code):
        raise SystemExit(f'dist/{rel} 不是标准 IIFE 形态，无法生成 pure ESM')
    rebound = RE_IIFE_TAIL.sub('})(_scope);', code)
    return (
        HEADER
        + PROXY_PREAMBLE
        + rebound.rstrip() + '\n'
        + f'export const {name} = _exports.{name};\n'
        + f'export default {name};\n'
    )


def render_index(pairs: list[tuple[str, str, str]]) -> str:
    lines = [
        HEADER,
        '/* 纯净 ESM 聚合入口（不污染 window，支持 bundler tree-shaking）。 */\n',
    ]
    for _rel, name, _code in pairs:
        mod = kebab(name) + '.mjs'
        lines.append(f"export {{ {name} }} from './{mod}';\n")
    return ''.join(lines)


def expected() -> dict[str, str]:
    pairs = scan_dist()
    out = {}
    for rel, name, code in pairs:
        out[kebab(name) + '.mjs'] = render_module(rel, name, code)
    out['index.mjs'] = render_index(pairs)
    return dict(sorted(out.items()))


def build() -> int:
    exp = expected()
    os.makedirs(OUT_DIR, exist_ok=True)
    for fn, content in exp.items():
        with io.open(os.path.join(OUT_DIR, fn), 'w', encoding='utf-8', newline='') as f:
            f.write(content)
    keep = set(exp.keys())
    for fn in sorted(os.listdir(OUT_DIR)):
        if fn not in keep:
            os.remove(os.path.join(OUT_DIR, fn))
    print(f'  [OK]   已生成 pure/（{len(exp)} 个纯净 ESM 文件）')
    return 0


def verify(exp: dict[str, str], disk: dict[str, str]) -> list[str]:
    bad = []
    for miss in sorted(set(exp) - set(disk)):
        bad.append(f'缺失 pure/{miss}')
    for extra in sorted(set(disk) - set(exp)):
        bad.append(f'孤儿文件 pure/{extra}')
    for fn in sorted(set(exp) & set(disk)):
        if disk[fn] != exp[fn]:
            bad.append(f'内容不一致 pure/{fn}')
    return bad


def check() -> int:
    if not os.path.isdir(OUT_DIR):
        print('  [FAIL] pure/ 不存在，请运行 python 05-audit/gen-pure-esm.py')
        return 1
    exp = expected()
    disk = {
        fn: io.open(os.path.join(OUT_DIR, fn), encoding='utf-8').read()
        for fn in sorted(os.listdir(OUT_DIR))
        if os.path.isfile(os.path.join(OUT_DIR, fn))
    }
    bad = verify(exp, disk)
    if bad:
        print('  [FAIL] pure/ 校验不通过：')
        for b in bad[:20]:
            print('         ' + b)
        return 1
    print(f'  [OK]   pure/ 与 dist/ 现算逐字节一致（{len(exp)} 个文件）')
    return 0


def selftest() -> int:
    exp = expected()
    if verify(exp, dict(exp)):
        print('  [FAIL] selftest: clean pure/ failed')
        return 1
    mut = dict(exp)
    mut['select.mjs'] = mut['select.mjs'] + '\nwindow.Select = Select;\n'
    if not verify(exp, mut):
        print('  [FAIL] selftest: tampered pure/select.mjs not caught')
        return 1
    mut2 = dict(exp)
    mut2['ghost.mjs'] = 'export const Ghost = {};\n'
    if not verify(exp, mut2):
        print('  [FAIL] selftest: orphan pure/ghost.mjs not caught')
        return 1
    print('  [OK]   gen-pure-esm selftest passed (tamper & orphan caught)')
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
