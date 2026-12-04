# -*- coding: utf-8 -*-
"""_canary.py — :8000 身份校验共享库（0.27.21）

105 个 :8000 消费点里只有 ~5 个校验"跑的是不是本仓"——其余裸连。
把 check-all.sh 的 _same_tree/_is_gate_server 抽出来供单跑门禁复用。

用法（在门禁进入判据前调用一次）：
    from _canary import assert_ours
    assert_ours()          # 不通过时 sys.exit(3)——是服务的错，不是判据的错

🔴 为什么 exit 3 不是 1：服务不对 = **观测条件错误** = 判据没跑成，
   不许冒充"产品不合格"（与 check-all.sh:359 的第三态立法对齐）。
"""
import os
import subprocess
import sys

# 🔴 0.27.21：BASE 从环境变量来（_probe.py 独占空闲端口后传下来）；
#    硬编码版本在 CI 上对不上探测实际用的那台服务（同 _canary.js）。
# 🔴 2026-12（WP0-C6）：读取点收敛到 `_base_url` —— 优先级与 JS 侧一字不差。
from _base_url import BASE  # noqa: E402
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _curl(*args):
    """取**原始字节**。

    🔴 2026-12（WP0-C5c）：不许加 `text=True`
      加了它就等于把「字节是否相等」这个判据，交给「本机用什么编码解字节」决定。
      `subprocess` 在 `text=True` 下按 `locale.getpreferredencoding(False)` 解码，
      Windows 中文机器是 **cp936**：UTF-8 的中文字节解成 GBK 会直接抛
      UnicodeDecodeError（实测 position 1849，byte 0xb9），而这个异常被下面的
      `except Exception` 吃掉 ⇒ 返回空串 ⇒ `same_tree()` 判「另一棵树」。
      同一份 index.html、同一台服务，只因为环境变量 PYTHONUTF8 有没有设，
      答案就从 True 变成 False。

      JS 孪生体 `_canary.js` 从一开始就是对的：`encoding: 'buffer'` +
      `Buffer.compare`。所以这不是"新增一个参数"，是把 Python 这份
      **对齐回它的孪生体** —— 两边漂移本身就是 E31。
    """
    try:
        return subprocess.run(
            ['curl', '-s', '--max-time', '3'] + list(args),
            capture_output=True, timeout=10,
            cwd=ROOT).stdout or b''
    except Exception:
        return b''


def same_tree():
    """:8000 的 index.html 与本地 index.html 字节一致（不是看返回码）"""
    idx = os.path.join(ROOT, 'index.html')
    if not os.path.isfile(idx):
        return False
    remote = _curl(BASE + '/index.html')
    with open(idx, 'rb') as f:
        return remote == f.read()


def is_gate_server():
    """:8000 的响应带 X-FL-Gate-Server 身份戳（http-serve.py 签发）

    这里用文本没问题：HTTP 头是 ASCII，不存在"字节 vs 编码"的歧义。
    有歧义的只有正文比对，见 `_curl`。
    """
    try:
        r = subprocess.run(
            ['curl', '-sI', '--max-time', '3', BASE + '/index.html'],
            capture_output=True, text=True, timeout=10, cwd=ROOT)
        return 'x-fl-gate-server' in (r.stdout or '').lower()
    except Exception:
        return False


def is_ours():
    return same_tree() and is_gate_server()


def assert_ours():
    """不通过时 sys.exit(3)——观测条件错误，不是产品不合格。"""
    if is_ours():
        return
    # 🔴 2026-12（WP0-C5c）：先把两个事实各取一次，再分派消息。
    #    原来的写法是 `if not same_tree() / elif not is_gate_server() / else 不可达`，
    #    最后那条 `else` 是**死分支**：走到 else 意味着 same_tree() 与
    #    is_gate_server() 都为真，而那时 is_ours() 早就 return 了。
    #    ⇒ "服务根本没起来"永远被报成"跑的是另一棵树"，把人往错的方向带。
    #    孪生体 _canary.js 的 assertOurs 是用 `!sameTree() && !isGateServer()`
    #    判不可达的 —— 这里对齐它，顺便把重复请求收敛成各一次（JS 那边发了 3 次）。
    same, gate = same_tree(), is_gate_server()
    if not same and not gate:
        print('  [EXIT 3] %s 不可达 —— 是服务的错，不是判据的错' % BASE)
    elif not same:
        print('  [EXIT 3] %s 上跑的是**另一棵树**（index.html 字节与本地不一致）'
              '—— 是服务的错，不是判据的错' % BASE)
    else:
        print('  [EXIT 3] %s 不是门禁服务器（缺 X-FL-Gate-Server 身份戳）'
              '—— 是服务的错，不是判据的错' % BASE)
    print('  ⇒ 先 bash 05-audit/with-server.sh 或 python 05-audit/http-serve.py 8000')
    sys.exit(3)
