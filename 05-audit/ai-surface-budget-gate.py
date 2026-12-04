#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
ai-surface-budget-gate.py — AI 契约面的**字节预算**门禁

为什么要有它（与 docs/BUDGET.md 的 CSS 预算同一类事故）
------------------------------------------------------------
  CSS 有 172KB 天花板，AI 契约面却**没有上限**：
  llms.txt + llms-full.txt + ai/components.json + ai/START-HERE.md
  是一个 agent 要吞的全部机器面 —— 加组件时它悄悄涨，挤的是
  上下文预算有限的模型。涨到 200KB 的那天，没人会发现。
  ⇒ 数字放 ai-surface-budget.json（**被约束的人手里不握数字**，
     与 BUDGET.md 的治理结构一致），本门禁只读它。

判定
----
  实测四个文件的字节数之和 ≤ budgetBytes ⇒ PASS
  超出 ⇒ FAIL，报：谁涨了（与上次基线对比的增量排序）、
  两条出路（精简 / 带理由调预算 —— bumpLog 是看得见的账）。

自检
----
  --selftest：注入假文件清单跑 evaluate() 纯函数——
  超预算必须红、未超必须绿、恰好等于必须绿（边界）。
"""
import json
import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_ROOT = os.path.dirname(_HERE)
BUDGET = os.path.join(_HERE, 'ai-surface-budget.json')


def load_budget():
    with open(BUDGET, encoding='utf-8') as f:
        return json.load(f)


def evaluate(sizes, cap):
    """纯函数：{path: bytes} 与上限 → (ok, 超预算时的分账, 总量)。供 main 与 --selftest 共用。

    🔴 2026-12（WP0-C5g）：`overs` 原来是 `overs = []` 初始化后**从未填充**，
       原样返回空列表；紧跟着还有一句 `if total > cap: pass  # 交给调用方出账`。
       而 main() 里另有一段 `sorted(sizes, key=-sizes[k])` 自己重新排了一遍 ——
       所以**报表看起来是对的**，谁也没发现这个返回值是死的。
       一个"永远返回空列表"的字段，和一个永远返回 true 的函数没有区别：
       谁要是信它，就会得到"没有文件超预算"的结论。

       现在它有明确定义：超预算时 = 按字节数**降序**的 (rel, bytes) 列表，
       未超时 = 空列表。这样"超没超"和"谁占得多"由同一处产出，
       main() 不再自己排第二遍（E31：同一判定写两遍，迟早漂移）。

       ⚠️ 原文 docstring 写的是"与上次基线对比的增量排序"——
       账本里根本没有 per-file 基线（只有总上限 + bumpLog），算不出增量。
       那个词已经删掉：写着会让人以为有。
    """
    total = sum(sizes.values())
    overs = []
    if total > cap:
        overs = sorted(sizes.items(), key=lambda kv: -kv[1])
    return (total <= cap, overs, total)


def measure(root, files):
    sizes = {}
    for rel in files:
        p = os.path.join(root, rel)
        sizes[rel] = os.path.getsize(p) if os.path.isfile(p) else -1
    return sizes


def main():
    if '--selftest' in sys.argv:
        return selftest()

    b = load_budget()
    cap = int(b['budgetBytes'])
    sizes = measure(_ROOT, b['files'])
    missing = [k for k, v in sizes.items() if v < 0]
    if missing:
        print('  [FAIL] 契约面文件不存在：%s' % ', '.join(missing))
        return 1
    total = sum(sizes.values())
    ok, overs, total = evaluate(sizes, cap)
    if not ok:
        print('  [FAIL] AI 契约面 %d 字节 > 预算 %d 字节（超出 %d）' % (total, cap, total - cap))
        print('  两条出路：① 精简契约文案（components.json 的说明字段是大头）；')
        print('           ② 确要扩面，改 ai-surface-budget.json 的 budgetBytes 并在 bumpLog 记一行带理由的账。')
        # 分账直接用 evaluate() 的产出，不在这里另排一遍
        for k, n in overs:
            print('       %8d  %s' % (n, k))
        return 1
    print('  [OK  ] AI 契约面 %d / %d 字节（余量 %d）' % (total, cap, cap - total))
    return 0


def selftest():
    """反向控制：evaluate() 的三态边界 + 治理文件的结构完整性。"""
    bad = 0
    cap = 1000
    ok_case = {'a.txt': 600, 'b.txt': 400}
    over_case = {'a.txt': 900, 'b.txt': 400}
    edge_case = {'a.txt': 1000}
    r1 = evaluate(ok_case, cap)
    r2 = evaluate(over_case, cap)
    r3 = evaluate(edge_case, cap)
    if not r1[0]:
        print('  [FAIL] 自检：未超预算的红（600+400=1000 == cap 应绿）')
        bad += 1
    if r2[0]:
        print('  [FAIL] 自检：超预算的绿（900+400 > cap 必须红）')
        bad += 1
    if not r3[0]:
        print('  [FAIL] 自检：恰好等于上限必须绿（≤）')
        bad += 1
    # 🔴 2026-12（WP0-C5g）：`overs` 必须真的被填过。
    #    只断言 ok 的布尔值不够 —— 那个字段曾经"永远返回空列表"，
    #    而三条边界用例全绿：因为没人问过它。
    if r1[1]:
        print('  [FAIL] 自检：未超预算时 overs 必须为空，实得 %r' % (r1[1],))
        bad += 1
    if r3[1]:
        print('  [FAIL] 自检：恰好等于上限时 overs 必须为空，实得 %r' % (r3[1],))
        bad += 1
    if not r2[1]:
        print('  [FAIL] 自检：超预算时 overs 不许为空（这就是原来的死字段）')
        bad += 1
    else:
        got = [n for _, n in r2[1]]
        if got != sorted(got, reverse=True):
            print('  [FAIL] 自检：overs 必须按字节数降序，实得 %r' % (got,))
            bad += 1
        if len(r2[1]) != len(over_case):
            print('  [FAIL] 自检：overs 必须覆盖全部文件（%d != %d）'
                  % (len(r2[1]), len(over_case)))
            bad += 1
        if sum(got) != r2[2]:
            print('  [FAIL] 自检：overs 各项之和必须等于总量（%d != %d）'
                  % (sum(got), r2[2]))
            bad += 1
    b = load_budget()
    if 'bumpLog' not in b or not b['bumpLog']:
        print('  [FAIL] 自检：bumpLog 缺失 —— 调预算必须留看得见的账')
        bad += 1
    print('  [OK  ] ai-surface-budget 自检（三态边界 + overs 分账 + bumpLog 结构）' if not bad
          else '  [FAIL] 自检 %d 项' % bad)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
