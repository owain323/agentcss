#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
gen-audit-index.py — 生成并校验 05-audit/INDEX.md 分类索引

目的：05-audit/ 下有近 300 个脚本，在不搬动文件（避免破坏 CI 与历史引用）的前提下，
由脚本按功能自动分类生成 05-audit/INDEX.md，并用 `--check` 防止新增脚本漏登记。

用法：
  python 05-audit/gen-audit-index.py            # 生成 05-audit/INDEX.md
  python 05-audit/gen-audit-index.py --check    # 校验磁盘上的 INDEX.md 与现算一致
  python 05-audit/gen-audit-index.py --selftest # 反向控制：删掉一项必须判红
"""
from __future__ import annotations

import io
import os
import re
import sys

AUDIT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_FILE = os.path.join(AUDIT_DIR, 'INDEX.md')
SCRIPT_EXTS = ('.py', '.js', '.mjs', '.sh')

CATEGORIES = [
    ('runner', '门禁调度与入口', 'check-all / run-gates / 入口调度脚本'),
    ('build', '构建与代码生成', 'dist / esm / docs / prefix / index 等生成器'),
    ('release', '发版、打包与 CI 观测', 'release / publish / pack / nightly / baseline'),
    ('experiment', '实验与专题脚本', 'render-merge / zoom-merge / print-cost 等研究性脚本'),
    ('test', '单测与辅助模块', 'unit.test / mini-dom / browser / 私有 `_*.py` 辅助模块'),
    ('gate', '静态与浏览器门禁', '其余专项验收与反向控制脚本'),
]


def classify(filename: str) -> str:
    low = filename.lower()
    if low in ('check-all.sh', 'run-gates.mjs', 'with-server.sh', 'git-hooks.js'):
        return 'runner'
    if low.startswith('_') or '.test.' in low or low in ('mini-dom.mjs', 'browser.js'):
        return 'test'
    if any(k in low for k in ('build-', 'gen-', 'prefix-build', 'bump-version')):
        return 'build'
    if any(k in low for k in ('release', 'publish', 'pack-', 'nightly', 'baseline', 'size-')):
        return 'release'
    if any(k in low for k in ('experiment', 'probe', 'demo-', 'audit-')):
        return 'experiment'
    return 'gate'


def first_summary(filepath: str) -> str:
    try:
        lines = io.open(filepath, encoding='utf-8', errors='replace').read().splitlines()[:20]
    except OSError:
        return ''
    for line in lines:
        s = line.strip()
        if not s or s.startswith('#!') or s.startswith('-*-') or 'coding:' in s:
            continue
        if s in ('"""', "'''", 'r"""', '/*', '/**', '*/', '===', '---'):
            continue
        if set(s) <= set('=-*/# '):
            continue
        if 'LAYER:' in s or s == "'use strict';" or s.startswith('from __future__'):
            continue
        s = re.sub(r'^(?:#|//|/\*|\*)\s*', '', s).strip()
        s = re.sub(r'\*/$', '', s).strip()
        if len(s) >= 4:
            return s[:88] + ('…' if len(s) > 88 else '')
    return ''


def collect() -> dict[str, list[tuple[str, str]]]:
    buckets: dict[str, list[tuple[str, str]]] = {k: [] for k, _, _ in CATEGORIES}
    for fn in sorted(os.listdir(AUDIT_DIR)):
        p = os.path.join(AUDIT_DIR, fn)
        if not os.path.isfile(p):
            continue
        if not fn.endswith(SCRIPT_EXTS):
            continue
        cat = classify(fn)
        buckets[cat].append((fn, first_summary(p)))
    return buckets


def render() -> str:
    buckets = collect()
    total = sum(len(v) for v in buckets.values())
    lines = [
        '# 05-audit 脚本分类索引',
        '',
        '> ⚠️ 生成物，勿手改 —— 由 `05-audit/gen-audit-index.py` 按当前目录内容生成，`--check` 会拦住漂移。',
        '',
        f'当前共收录 **{total}** 个脚本（`.py` / `.js` / `.mjs` / `.sh`），按功能分为 {len(CATEGORIES)} 类：',
        '',
        '| 分类 | 说明 | 数量 |',
        '|---|---|---|',
    ]
    for key, title, desc in CATEGORIES:
        lines.append(f'| [{title}](#{key}) | {desc} | {len(buckets[key])} |')
    lines.append('')
    for key, title, desc in CATEGORIES:
        lines.append(f'## {title} <a id="{key}"></a>')
        lines.append('')
        lines.append(f'{desc}（共 {len(buckets[key])} 个）。')
        lines.append('')
        lines.append('| 文件 | 简介 |')
        lines.append('|---|---|')
        for fn, summary in buckets[key]:
            safe = summary.replace('|', '\\|')
            lines.append(f'| `{fn}` | {safe} |')
        lines.append('')
    return '\n'.join(lines)


def check_text(disk_text: str, expected_text: str) -> bool:
    return disk_text.replace('\r\n', '\n') == expected_text.replace('\r\n', '\n')


def selftest() -> int:
    expected = render()
    if not check_text(expected, expected):
        print('  [FAIL] selftest: identical text failed check')
        return 1
    mutated = expected.replace('`gen-audit-index.py`', '`gen-audit-index-removed.py`', 1)
    if check_text(mutated, expected):
        print('  [FAIL] selftest: mutated index was not detected')
        return 1
    print('  [OK]   gen-audit-index selftest passed (reverse-control mutation detected)')
    return 0


def main() -> int:
    args = sys.argv[1:]
    if '--selftest' in args:
        return selftest()
    expected = render()
    if '--check' in args:
        if not os.path.isfile(OUT_FILE):
            print('  [FAIL] 05-audit/INDEX.md 不存在，请运行 python 05-audit/gen-audit-index.py')
            return 1
        disk = io.open(OUT_FILE, encoding='utf-8').read()
        if not check_text(disk, expected):
            print('  [FAIL] 05-audit/INDEX.md 已漂移，请运行 python 05-audit/gen-audit-index.py 重新生成')
            return 1
        print('  [OK]   05-audit/INDEX.md 与当前脚本清单一致')
        return 0
    with io.open(OUT_FILE, 'w', encoding='utf-8', newline='\n') as f:
        f.write(expected)
    print('  [OK]   已生成 05-audit/INDEX.md')
    return 0


if __name__ == '__main__':
    sys.exit(main())
