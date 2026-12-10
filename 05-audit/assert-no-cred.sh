#!/usr/bin/env bash
# assert-no-cred.sh — 断言 .git/config 里没有凭据形态，**且绝不回显值**
#
# ============================================================================
# 🔴 为什么是脚本，不是两段内联 shell（2026-12 · WP0-R8）
# ----------------------------------------------------------------------------
#   record-baseline.yml 里有两处同样的断言（checkout 之后 / push 之后）。
#   内联写两遍的后果不是"多打几个字"，而是**门禁测不到它**：
#   要证明"检查器自己不会漏凭据"，必须把那段代码真的跑起来喂一份带密钥的
#   配置。内联在 YAML 里就只能靠人读一遍 —— 而人读正是这轮要淘汰的做法
#   （同一教训见 WP0-R4：参数映射搬进 baseline-set.py 后门禁才能逐个验）。
#
# 🔴 为什么必须只报键名（这是本脚本存在的第一原因）
# ----------------------------------------------------------------------------
#   `git config --get-regexp` **默认连值一起打印**。而
#   `http.<url>.extraheader` 的值就是 base64 的 `AUTHORIZATION: …` ——
#   也就是说：一个专门用来发现凭据残留的检查器，在它真的发现凭据时，
#   会把那把钥匙原样写进 Actions 日志。而 Actions 日志对仓库协作者可读。
#
#   ⇒ 保护凭据的代码自己漏凭据，比不检查更坏：它把一个"可能被读到"的
#     风险，换成了一个"必然被记录且长期留存"的泄漏。
#   ⇒ `--name-only`：只输出 `http.https://…/.extraheader` 这样的键名。
#     键名里的 URL 不是秘密，值是。要定位问题，键名足够。
#
# 🔴 为什么区分"无匹配"与"读不了"（原来 `|| true` 把两者混成一种）
# ----------------------------------------------------------------------------
#   `|| true` 让任何失败都变成空字符串，于是**读不到 .git/config 也叫通过**。
#   `git config --local` 在非仓库目录里退出 128 —— 那种情况下脚本什么都没查，
#   却打印 OK。这正是本仓反复记录的假绿形态：判据在最该红的时候不红。
#   ⇒ 退出 1（无匹配）= 安全；退出 128 等（读不了）= **不许判通过**，退出 2。
#
# ============================================================================
# 用法
# ----------------------------------------------------------------------------
#   bash 05-audit/assert-no-cred.sh "<上下文说明>"
#
# 退出码：0 干净 · 1 有凭据残留（已只列键名）· 2 读不了配置（不算通过）
# ============================================================================
set -uo pipefail

CTX="${1:-.git/config}"

# ============================================================================
# 两组判据，缺一不可
# ----------------------------------------------------------------------------
#  A. **键名本身就说明问题**：`credential.*`、`http.*.extraheader`
#     —— 这两类键存的就是凭据，值是 base64 的 `AUTHORIZATION: …`。
#
#  B. **键名无辜、值里藏凭据**：`remote.<name>.url`、`url.<base>.insteadOf`
#     —— 这是 0.29.0 复审补上的缺口。原来只查 A，于是
#
#         git config --local remote.origin.url 'https://user:TOKEN@git-host/x/y.git'
#
#     完全查不出来：键名 `remote.origin.url` 里没有任何可疑字样，密钥在值里。
#     而它是最常见的一种凭据残留形态（clone 带 token 的 URL 之后忘了改）。
#
#     ⚠️ 但**不能**只按键名判：`remote.origin.url` 在**每个**仓库里都存在，
#        只按键名判 ⇒ 永远命中 ⇒ 这道断言从"守着"变成"恒红"，等于废掉。
#        所以 B 是「先取键名、再读值、只对值做形态判定」。
#
#     ⚠️ 而且 `url.<base>.insteadOf` 的**键名里就嵌着 URL**：
#         `url.https://TOKEN@git-host/.insteadof`。所以打印键名之前
#        必须把 userinfo 抹掉 —— 否则"只报键名"这条纪律在这里会自打嘴巴。
# ============================================================================

# A 组：键名判定。`--get-regexp` 无匹配时退出 1；无仓库 / 配置损坏等退出其它值。
# 用 `&& rc=0 || rc=$?` 取码，不用 `|| true` —— 见文件头第三段。
names=$(git config --local --name-only --get-regexp 'credential\.|http\..*extraheader' 2>/dev/null) && rc=0 || rc=$?

case "$rc" in
  0) : ;;
  1) names='' ;;
  *)
    echo "::error::$CTX：读不了 .git/config（git 退出码 $rc）—— 没查过不等于干净"
    exit 2
    ;;
esac

# B 组：值里带凭据的 URL。
# 形态判据（ERE，grep -E）：
#   `://<user>:<pass>@`            —— 显式用户名密码
#   `://<token 形态>@`             —— GitHub/GitLab/Slack/AWS/OpenAI 的 token 前缀
# 反例（必须**不**命中，否则恒红）：`https://git-host/x/y.git`、`git@git-host:x/y.git`
CRED_RE='://[^/@[:space:]]*(:[^/@[:space:]]*@|(ghp_|gho_|ghs_|github_pat_|glpat-|xox[baprs]-|sk-|AKIA|x-access-token|oauth2)[^/@[:space:]]*@)'

url_names=$(git config --local --name-only --get-regexp '^(remote\..*\.url|url\..*\.insteadof)$' 2>/dev/null) && rc2=0 || rc2=$?
case "$rc2" in
  0|1) : ;;
  *)
    echo "::error::$CTX：读不了 .git/config 的 remote/url 段（git 退出码 $rc2）—— 没查过不等于干净"
    exit 2
    ;;
esac

suspect=''
if [ -n "${url_names:-}" ]; then
  while IFS= read -r k; do
    [ -z "$k" ] && continue
    # 🔴 值只进变量、**永远不打印**。下面只收集（抹掉 userinfo 的）键名。
    while IFS= read -r v; do
      [ -z "$v" ] && continue
      # ⚠️ 键名与值都要判 —— 这两类的秘密位置**正好相反**：
      #      remote.<name>.url       秘密在**值**里（`https://user:TOKEN@host`）
      #      url.<base>.insteadOf    秘密在**键名**里（`url.https://TOKEN@host/.insteadof`），
      #                              而它的值恰恰是干净的 `https://git-host/`
      #    只判值 ⇒ 漏掉后者；只判键 ⇒ 漏掉前者。实测：只判值时
      #    `url.https://ghp_…@git-host/.insteadof` 一条都报不出来。
      if printf '%s' "$k" | grep -Eqi -- "$CRED_RE" || printf '%s' "$v" | grep -Eqi -- "$CRED_RE"; then
        # 键名里的 userinfo（`url.https://<token>@host/.insteadof`）也要抹掉：
        # 键名不是"值"，但它同样能装着密钥。
        safe_k=$(printf '%s' "$k" | sed -E 's#://[^/@[:space:]]*@#://***@#g')
        suspect="$suspect"$'\n'"$safe_k"
        break
      fi
    done <<<"$(git config --local --get-all "$k" 2>/dev/null)"
  done <<<"$url_names"
fi

all="$names"
if [ -n "$suspect" ]; then
  all="$all$suspect"
fi

if [ -n "$all" ]; then
  echo "::error::$CTX：.git/config 里有凭据配置。下面只列**键名**，不回显值："
  printf '  %s\n' "$all" | sed '/^[[:space:]]*$/d'
  exit 1
fi

echo "OK  $CTX：.git/config 无凭据配置"
