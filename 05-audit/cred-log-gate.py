#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
cred-log-gate.py — 凭据断言只许报键名，不许回显值

============================================================================
🔴 为什么需要它（2026-12 · WP0-R8）
----------------------------------------------------------------------------
`record-baseline.yml` 的两处凭据断言原来长这样：

    leak=$(git config --local --get-regexp 'credential\.|http\..*extraheader' || true)
    echo "::error::checkout 在 .git/config 里留下了凭据：$leak"

`git config --get-regexp` **默认连值一起打印**，而
`http.<url>.extraheader` 的值就是 base64 的 `AUTHORIZATION: …`。
⇒ 一个专门用来发现凭据残留的检查器，在它**真的发现凭据**时，会把那把钥匙
   原样写进 Actions 日志 —— 而日志对仓库协作者可读、且长期留存。

这不是"可能被读到"，是"必然被记录"。所以这条不是风格问题。

⚠️ 本条是**静态读出来的**，本轮没有发生过实际泄漏。修复也不是把判据放宽，
   而是把回显收窄成键名（`--name-only`）—— 键名里的 URL 不是秘密，值是。

============================================================================
判据（每条都配反向控制）
----------------------------------------------------------------------------
  ① 有凭据时：退出码 1，且输出**不含**敏感值（原值 / base64 / AUTHORIZATION）
  ② 有凭据时：输出**必须含键名** —— 否则可能是"什么都没查"也退出 1
  ③ 无凭据时：退出码 0
  ④ 读不了 .git/config 时：退出码 2，**不许**判 0
     （原来的 `|| true` 把"无匹配"和"读不了"混成一种，读不到也叫通过）
  ⑤ `record-baseline.yml` 必须真的调用这个脚本（两处断言），否则它是孤儿
  ⑥ 元反向：把**旧写法**喂给同一份配置，敏感值必须出现
     —— 证明 ① 的"不含"不是恒真

用法：
    python3 05-audit/cred-log-gate.py
    python3 05-audit/cred-log-gate.py --selftest
退出码：0 = 通过；1 = 有判据不满足
============================================================================
"""
import base64
import io
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SCRIPT = os.path.join(HERE, 'assert-no-cred.sh')
WF = os.path.join(ROOT, '.github', 'workflows', 'record-baseline.yml')

# 哨兵：故意长得一眼可辨，且**两个形态都查** —— 原值与被 base64 后的值。
SENTINEL = 'SENTINEL-DO-NOT-ECHO-9f3a1c'
B64 = base64.b64encode(SENTINEL.encode('utf-8')).decode('ascii')
HEADER_VALUE = 'AUTHORIZATION: basic ' + B64
SECRETS = (SENTINEL, B64, 'AUTHORIZATION')

OLD_FORM = """set -uo pipefail
leak=$(git config --local --get-regexp 'credential\\.|http\\..*extraheader' || true)
if [ -n "$leak" ]; then
  echo "::error::有凭据：$leak"
  exit 1
fi
exit 0
"""

# ---------------------------------------------------------------------------
# 0.29.1 补的两条反向控制模板（都是**我亲手写错过的版本**，不是假想）
# ---------------------------------------------------------------------------
#  A. 只判「值的形态」的版本 —— 会漏掉 `url.<base>.insteadOf`：
#     它的秘密在**键名**里，值反而是干净的 `https://github.com/`。
#     实测：我第一版就是只判值，`url.https://ghp_…@git-host/.insteadof`
#     一条都报不出来，而脚本退出 0（假绿）。
OLD_FORM_VALUE_ONLY = """set -uo pipefail
CRED='://[^/@[:space:]]*(:[^/@[:space:]]*@|(ghp_|glpat-)[^/@[:space:]]*@)'
bad=''
while IFS= read -r k; do
  [ -z "$k" ] && continue
  while IFS= read -r v; do
    [ -z "$v" ] && continue
    if printf '%s' "$v" | grep -Eqi -- "$CRED"; then bad="$bad\\n$k"; fi
  done <<<"$(git config --local --get-all "$k" 2>/dev/null)"
done <<<"$(git config --local --name-only --get-regexp '^(remote\\..*\\.url|url\\..*\\.insteadof)$' 2>/dev/null)"
if [ -n "$bad" ]; then printf '%s\\n' "$bad"; exit 1; fi
exit 0
"""

#  B. 只按键名判 `remote.*.url` 的版本 —— 会在**每个**仓库上恒红：
#     普通 `https://github.com/x/y.git` 也是 `remote.origin.url`。
#     这就是为什么不能把 `remote\\..*url` 直接塞进 A 组那行正则。
NAIVE_KEY_ONLY = """set -uo pipefail
names=$(git config --local --name-only --get-regexp 'credential\\.|http\\..*extraheader|remote\\..*\\.url|url\\..*\\.insteadof' 2>/dev/null) || exit 0
if [ -n "$names" ]; then echo "::error::$names"; exit 1; fi
exit 0
"""


# 🔴 0.29.1：调用方的 git 身份必须清掉，**每个** git 子进程都要清。
#    这道门禁在临时目录里 `git init` 造仓库，靠 `git config --local` 读到的是
#    **那个临时仓库**的配置。但 pre-commit 钩子会导出 `GIT_DIR` /
#    `GIT_INDEX_FILE` / `GIT_WORK_TREE` 一类变量，子进程原样继承 ⇒
#    `git config --local` 全部指向**本仓**，于是"检查"变成了"往真仓库里写"。
#    实测（0.29.1）：一次 commit 钩子把主仓的 remote.origin.url 覆盖成夹具的假地址，
#    并塞进 extraheader / credential.helper / url.<base>.insteadOf 三段。
#    ⇒ 清理必须在一处、被**所有** git 调用共用；只在 run_bash 里清等于没清
#      （造夹具的 make_repo 才是真正写的那一支）。
_GIT_ENV_KEYS = ('GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY',
                 'GIT_COMMON_DIR', 'GIT_NAMESPACE', 'GIT_PREFIX',
                 'GIT_CONFIG', 'GIT_CONFIG_GLOBAL', 'GIT_CONFIG_SYSTEM',
                 'GIT_CONFIG_NOSYSTEM', 'GIT_CONFIG_COUNT')


def _git_env():
    env = dict(os.environ)
    for k in _GIT_ENV_KEYS:
        env.pop(k, None)
    return env


def run_bash(script, ctx, cwd, extra_env=None):
    env = _git_env()
    if extra_env:
        env.update(extra_env)
    p = subprocess.run(['bash', script, ctx], cwd=cwd,
                       capture_output=True, text=True, env=env)
    return p.returncode, (p.stdout or '') + (p.stderr or '')


def judge(rc, out, want_rc):
    """纯函数：返回问题列表。抽出来是为了能拿**坏脚本**喂它，证明它会红。"""
    probs = []
    if rc != want_rc:
        probs.append('退出码 %d，期望 %d' % (rc, want_rc))
    for s in SECRETS:
        if s in out:
            probs.append('输出里出现了敏感值 %r' % s)
    return probs


def make_repo(d, with_cred):
    # ⚠️ 每个 git 调用都必须带 `_git_env()`：不带的话，钩子导出的 `GIT_DIR`
    #    会让这里的 `git init` / `git config --local` 全部落到**调用方仓库**上。
    env = _git_env()
    subprocess.run(['git', 'init', '-q'], cwd=d, check=True, env=env,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if with_cred:
        subprocess.run(['git', 'config', '--local',
                        'http.https://github.com/.extraheader', HEADER_VALUE],
                       cwd=d, check=True, env=env)
        subprocess.run(['git', 'config', '--local',
                        'credential.helper', '!f() { echo password=deadbeef; }; f'],
                       cwd=d, check=True, env=env)
        # 0.29.1：两类"键名无辜、凭据藏在 URL 里"的形态。秘密位置**正好相反**：
        #   remote.<name>.url      → 秘密在**值**里
        #   url.<base>.insteadOf   → 秘密在**键名**里（值恰恰是干净的）
        subprocess.run(['git', 'config', '--local', 'remote.origin.url',
                        'https://user:%s@git-host/repo.git' % SENTINEL],
                       cwd=d, check=True, env=env)
        subprocess.run(['git', 'config', '--local',
                        'url.https://ghp_%s@git-host/.insteadOf' % SENTINEL,
                        'https://github.com/'],
                       cwd=d, check=True, env=env)
    else:
        # 普通 remote 必须**不**被判成凭据 —— 否则新判据会在每个仓库上恒红。
        # 主机名用**不带点号**的 `git-host`：带点的主机名在 leak-scan 的邮箱形态下
        # 会被当成邮箱地址，那是另一道门禁的事，
        # 这里只需要"普通 remote"这个语义，不需要真主机名。
        subprocess.run(['git', 'config', '--local', 'remote.origin.url',
                        'https://git-host/acme/repo.git'], cwd=d, check=True, env=env)
        subprocess.run(['git', 'config', '--local', 'remote.upstream.url',
                        'git@git-host:acme/repo.git'], cwd=d, check=True, env=env)


def main():
    if not os.path.isfile(SCRIPT):
        print('  [FAIL] 找不到 %s' % os.path.relpath(SCRIPT, ROOT))
        return 1
    bad = 0

    with tempfile.TemporaryDirectory(prefix='cred-log-') as T:
        dirty = os.path.join(T, 'dirty')
        clean = os.path.join(T, 'clean')
        nowhere = os.path.join(T, 'nowhere')
        for d in (dirty, clean, nowhere):
            os.makedirs(d)
        make_repo(dirty, True)
        make_repo(clean, False)

        # ① ② 有凭据：退出 1、不含值、含键名
        rc, out = run_bash(SCRIPT, '有凭据的仓库', dirty)
        probs = judge(rc, out, 1)
        if 'extraheader' not in out:
            probs.append('输出里没有键名 —— 无法确认它真的查到了（可能是空跑退出 1）')
        if probs:
            bad += 1
            print('  [FAIL] ① 有凭据：%s' % '；'.join(probs))
        else:
            print('  PASS  ① 有凭据 → 退出 1，只报键名，敏感值未出现')

        # ⑥ URL 形态凭据（0.29.1）：两个键都要报出来，且键名里的 userinfo 必须被抹掉
        if 'remote.origin.url' not in out:
            bad += 1
            print('  [FAIL] ⑥ 没报出 remote.origin.url（凭据在值里的那一类）')
        elif 'insteadof' not in out.lower():
            bad += 1
            print('  [FAIL] ⑥ 没报出 url.<base>.insteadOf（凭据在键名里的那一类）')
        elif '://***@' not in out:
            bad += 1
            print('  [FAIL] ⑥ 键名里的 userinfo 没被抹掉 —— '
                  '"只报键名"在这里自打嘴巴（键名本身装着密钥）')
        else:
            print('  PASS  ⑥ 两类 URL 凭据都报出，且键名里的 userinfo 已抹成 ***')

        # ③ 无凭据：退出 0（clean 仓库里**有**普通 remote，见 make_repo）
        rc, out = run_bash(SCRIPT, '干净的仓库', clean)
        probs = judge(rc, out, 0)
        if '无凭据' not in out:
            probs.append('输出里没有"无凭据"字样')
        # ⑦ 普通 remote 不许被当成凭据（新判据的假阳性守卫）
        if 'remote.' in out or 'insteadof' in out.lower():
            probs.append('普通 remote（https 无凭据 / scp 形态）被误判成凭据')
        if probs:
            bad += 1
            print('  [FAIL] ③⑦ 无凭据：%s' % '；'.join(probs))
        else:
            print('  PASS  ③⑦ 无凭据（含普通 remote） → 退出 0，未被误判')

        # ④ 读不了配置：退出 2，不许判 0
        #    GIT_CEILING_DIRECTORIES 让 git 不再向上找仓库 —— 否则临时目录
        #    若恰好落在某个仓库里，这条会退化成"读到了空配置 ⇒ 0"。
        rc, out = run_bash(SCRIPT, '非仓库目录', nowhere,
                           {'GIT_CEILING_DIRECTORIES': nowhere})
        if rc == 0:
            bad += 1
            print('  [FAIL] ④ 读不了配置却退出 0 —— 没查过不等于干净：%s'
                  % out.strip()[:120])
        elif rc != 2:
            bad += 1
            print('  [FAIL] ④ 读不了配置应退出 2，实得 %d：%s'
                  % (rc, out.strip()[:120]))
        else:
            print('  PASS  ④ 读不了配置 → 退出 2（不冒充通过）')

    # ⑤ workflow 必须真的调用它（两处断言）
    try:
        wf = io.open(WF, encoding='utf-8').read()
    except IOError:
        print('  [FAIL] ⑤ 读不到 %s' % os.path.relpath(WF, ROOT))
        return 1
    # ⚠️ 这里**只做行级过滤，不是 YAML 解析**：剔除以 `#` 开头的行（YAML 注释
    #    与 run: 块内的 shell 注释都算），再判。理由很具体 —— 第一版没剔注释，
    #    于是文件头那句"它用 `git config --get-regexp` 并回显整行"的**说明文字**
    #    把判据判红了。判据不能因为注释提到坏模式就红，否则下次只能删注释。
    #    局限：`cmd  # 注释` 这种行内注释不剔 —— 但那种位置不会出现本判据要
    #    找的东西，写清楚比假装是解析器好。
    code = '\n'.join(ln for ln in wf.splitlines()
                     if not ln.lstrip().startswith('#'))
    n = code.count('assert-no-cred.sh')
    if n < 2:
        bad += 1
        print('  [FAIL] ⑤ record-baseline.yml 只引用了 %d 次脚本（应为 2 处断言）' % n)
    else:
        print('  PASS  ⑤ record-baseline.yml 两处断言都调用同一份脚本（%d 次）' % n)
    if '--get-regexp' in code:
        bad += 1
        print('  [FAIL] ⑤ workflow 的 run: 里仍有内联的 --get-regexp（会回显值）')
    else:
        print('  PASS  ⑤ workflow 的 run: 里没有内联的 --get-regexp')

    print('  判据 %d 条，失败 %d 条' % (7, bad))
    return 1 if bad else 0


def selftest():
    """元反向：旧写法必须被这套判据抓住。"""
    bad = 0
    with tempfile.TemporaryDirectory(prefix='cred-log-rev-') as T:
        dirty = os.path.join(T, 'dirty')
        os.makedirs(dirty)
        make_repo(dirty, True)

        old = os.path.join(T, 'old.sh')
        io.open(old, 'w', encoding='utf-8', newline='\n').write(OLD_FORM)
        rc, out = run_bash(old, '旧写法', dirty)

        # 旧写法的**退出码是对的**（它确实发现了凭据）—— 所以只测退出码的
        # 判据会放过它。这里要证明的是：值确实被回显了，且 judge 抓得住。
        if rc != 1:
            bad += 1
            print('  [FAIL] 旧写法退出码 %d，期望 1 —— 元反向的前提不成立' % rc)
        else:
            print('  PASS  旧写法确实退出 1（说明"只测退出码"会放过它）')

        leaked = [s for s in SECRETS if s in out]
        if not leaked:
            bad += 1
            print('  [FAIL] 旧写法没有回显任何敏感值 —— ① 的"不含"就无法证明有区分度')
        else:
            print('  PASS  旧写法回显了 %d 种敏感形态（%s…）'
                  % (len(leaked), leaked[0][:12]))

        probs = judge(rc, out, 1)
        if not probs:
            bad += 1
            print('  [FAIL] judge 放过了回显值的脚本 —— 判据本身是空的')
        else:
            print('  PASS  judge 抓住了旧写法：%s' % '；'.join(probs)[:100])

        # ---- 元反向 2：只判值的版本必须**漏掉** url.*.insteadOf ----
        # 证明 ⑥ 的"报出 insteadOf"有区分度：真的比只判值多抓了一类。
        vo = os.path.join(T, 'value-only.sh')
        io.open(vo, 'w', encoding='utf-8', newline='\n').write(OLD_FORM_VALUE_ONLY)
        rc2, out2 = run_bash(vo, '只判值', dirty)
        if 'insteadof' in out2.lower():
            bad += 1
            print('  [FAIL] 元反向 2 前提不成立：只判值的版本居然报出了 insteadOf')
        elif rc2 == 0 and 'remote.origin.url' not in out2:
            bad += 1
            print('  [FAIL] 元反向 2 前提不成立：只判值的版本什么都没抓到')
        else:
            print('  PASS  只判值的版本抓到了 remote.origin.url，但**漏掉** '
                  'url.*.insteadOf —— ⑥ 确实多覆盖了一类')

        # ---- 元反向 3：只按键名判的版本必须在**干净**仓库上恒红 ----
        # 证明 ⑦（不许误判普通 remote）有区分度：不能把 remote.*.url 直接塞进键名组。
        clean2 = os.path.join(T, 'clean2')
        os.makedirs(clean2)
        make_repo(clean2, False)
        nk = os.path.join(T, 'key-only.sh')
        io.open(nk, 'w', encoding='utf-8', newline='\n').write(NAIVE_KEY_ONLY)
        rc3, out3 = run_bash(nk, '只按键名', clean2)
        if rc3 != 1:
            bad += 1
            print('  [FAIL] 元反向 3 前提不成立：只按键名的版本在干净仓库上没红'
                  '（无法证明 ⑦ 有必要）')
        else:
            print('  PASS  只按键名的版本在干净仓库上恒红（普通 remote 被误判）'
                  ' —— ⑦ 确实挡住了这条错路')

        # ---- 元反向 4：门禁**不许写穿到调用方的仓库**（0.29.1 真实事故）----
        #    pre-commit 钩子导出 `GIT_DIR`，夹具里的 `git init` / `git config --local`
        #    于是写进了**真仓库**的 .git/config：实测把 remote.origin.url 覆盖成夹具的
        #    假地址，还塞进 extraheader / credential.helper / url.<base>.insteadOf 三段。
        #    一份"只读检查"改动了一个真实仓库的配置 —— 比它要抓的任何凭据残留都严重。
        #    这里造哨兵仓库、导出 GIT_DIR 指向它、跑一遍主流程，断言哨兵 config
        #    **一个字节都没变**。没有这条，同一个事故会安静地再发生一次。
        sentinel = os.path.join(T, 'sentinel')
        os.makedirs(sentinel)
        subprocess.run(['git', 'init', '-q', sentinel], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        subprocess.run(['git', '-C', sentinel, 'config', '--local',
                        'marker.keep', '1'], check=True)
        cfg = os.path.join(sentinel, '.git', 'config')
        before = io.open(cfg, encoding='utf-8').read()
        old_env = os.environ.get('GIT_DIR')
        os.environ['GIT_DIR'] = os.path.join(sentinel, '.git')
        try:
            main()
        finally:
            if old_env is None:
                os.environ.pop('GIT_DIR', None)
            else:
                os.environ['GIT_DIR'] = old_env
        after = io.open(cfg, encoding='utf-8').read()
        if before != after:
            bad += 1
            print('  [FAIL] 元反向 4：导出 GIT_DIR 后门禁**写穿了**调用方仓库的 config'
                  '（哨兵被改动）')
        else:
            print('  PASS  导出 GIT_DIR 指向哨兵仓库后跑主流程，哨兵 config 一字未动'
                  ' —— 没有写穿')

    print('  自检 6 条，失败 %d 条' % bad)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(selftest() if '--selftest' in sys.argv else main())
