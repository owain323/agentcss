# -*- coding: utf-8 -*-
"""_base_url.py — 静态服务基址的唯一读取点（Python 侧，与 _base-url.js 同源）

🔴 2026-12（WP0-C6）：见 `_base-url.js` 的说明。这里只强调两条：

  ① **优先级必须与 JS 侧一字不差**：`AGENTCSS_BASE_URL` → `BASE` → 默认。
     两边写反了就会出现"JS 门禁打 8001、Python 门禁打 8000"，
     而且两边都"能跑"，只是看的不是同一台服务 —— 那种红/绿都不算数。

  ② `_probe.py` 挑空闲端口后会把 `BASE` 塞进子进程环境（第 192 行）。
     它是历史写入方，保留；新代码不要再去写 `BASE`，写 `AGENTCSS_BASE_URL`。
"""
import os

BASE = (os.environ.get('AGENTCSS_BASE_URL')
        or os.environ.get('BASE')
        or 'http://127.0.0.1:8000')
