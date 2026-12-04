#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
baseline-set.py — 把「套别名」翻译成 shot-baseline.py 的实参（全库唯一一份映射）

============================================================================
🔴 为什么需要它（2026-12 · WP0-R4）
----------------------------------------------------------------------------
`record-baseline.yml` 的 `workflow_dispatch` 对外暴露四个选项：

    all / light / dark / rtl

而 `shot-baseline.py` 的参数契约是：

    --scheme light|dark     主题
    --dir    ltr|rtl        方向（ltr 等价于 light 那套）

YAML 里原来写的是 `else python3 … --update --dir "$DIR"` —— 于是手动选
light / dark 会走成 `--dir light`，被 CLI 拒绝、退出码 2。
也就是说：**这两个入口从来没成功过**，而默认的 all 一直是绿的。
"CI 全绿"在这里什么也没证明 —— 它只证明了默认分支。

⇒ 映射抽到这里，好处有两个：
  ① 工作流不再自己拼参数，只调 `run "$SET"`；
  ② 门禁（`baseline-set-gate.js`）可以对**每一个**选项跑一次
     `shot-baseline.py <args> --list`，用被调用方自己的参数校验来判 ——
     不是"我读了一遍觉得对"，是"它接受了"。

============================================================================
用法
----------------------------------------------------------------------------
  python3 05-audit/baseline-set.py list            # 合法套别，一行一个
  python3 05-audit/baseline-set.py print light     # 只打印实参（门禁用）
  python3 05-audit/baseline-set.py run all         # 真跑（workflow 用）

退出码：0 正常 · 2 未知套别（值域外的一切，不做兜底猜测）
============================================================================
"""
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
SHOT = os.path.join(HERE, 'shot-baseline.py')
SERVE = os.path.join(HERE, 'http-serve.py')
PRINT_GATE = os.path.join(HERE, 'print-gate.js')

# 顺序即 `list` 的输出顺序。空列表 = 一次加载截三套（shot-baseline 的默认行为）。
SETS = [
    ('all', []),
    ('light', ['--scheme', 'light']),
    ('dark', ['--scheme', 'dark']),
    ('rtl', ['--dir', 'rtl']),
]
ARGS = dict(SETS)


def usage():
    sys.stderr.write('用法: python3 05-audit/baseline-set.py list|print|run <套别>\n'
                     '      套别: ' + ' / '.join(n for n, _ in SETS) + '\n')


def resolve(name):
    """值域校验。**不做**任何模糊匹配 —— 非法值一律退出 2。"""
    if name not in ARGS:
        sys.stderr.write("非法基线套别：'%s'（只接受 %s）\n"
                         % (name, ' / '.join(n for n, _ in SETS)))
        sys.exit(2)
    return ARGS[name]


def record(name, args):
    """真跑。all 额外录 print 基线（与视觉基线同次提交）。"""
    subprocess.run([sys.executable, SHOT, '--update'] + args, check=True)
    if name != 'all':
        return
    # 🔴 print 基线按平台分集，文字度量随平台字体而变 —— Linux runner 上必须
    #    与视觉基线一起录，否则 print-gate 会拿 win32 的 run 数比 Linux 的图。
    #    服务用 Popen 跟踪并 terminate（与原来 YAML 里的 SRV=$! / kill 等价）。
    srv = subprocess.Popen([sys.executable, SERVE, '8000'],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        time.sleep(2)
        subprocess.run(['node', PRINT_GATE, '--update'], check=True)
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=10)
        except Exception:
            srv.kill()


def main(argv):
    if not argv:
        usage()
        return 2
    cmd = argv[0]
    if cmd == 'list':
        for n, _ in SETS:
            print(n)
        return 0
    if cmd == 'print':
        if len(argv) < 2:
            usage()
            return 2
        print(' '.join(resolve(argv[1])))
        return 0
    if cmd == 'run':
        if len(argv) < 2:
            usage()
            return 2
        record(argv[1], resolve(argv[1]))
        return 0
    usage()
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
