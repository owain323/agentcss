#!/usr/bin/env bash
# release-run.sh — 发布状态探测与回执（**只读**，不发布任何东西）
#
# ============================================================================
# 为什么它存在
# ----------------------------------------------------------------------------
#   release.yml 原来是一条直线：npm publish 成功、`gh release create` 失败
#   ⇒ 重跑时必然撞 403（版本已存在）⇒ 流程永久卡住，只能人工补。
#
#   要能续跑，第一步不是"加个 if"，而是**能问出现在处于哪一步**。
#   这个脚本只回答三个问题，不改任何状态：
#     · registry 上有没有这个版本？
#     · 如果有，它是不是由这个 tag 的这次构建产出的？（provenance 绑定）
#     · GitHub Release 有没有？
#
#   ⚠️ 第二条是关键：只看"版本存在"就跳过发布，等于把**任何**已存在的包
#      当成"我们发的那一个"。错的版本会被当成成功状态，然后继续建 Release。
#
# ============================================================================
# 输出协议
# ----------------------------------------------------------------------------
#   stdout **只有** key=value（供 `>> "$GITHUB_OUTPUT"` 直接消费）：
#       npm=present|absent
#       release=present|absent
#       provenance=ok|absent|mismatch|unreadable
#   人话一律走 stderr —— 混进 stdout 会让 GITHUB_OUTPUT 解析失败。
#
#   退出码：0 状态一致；1 状态不一致（不许当成成功）；2 环境不可用（网络/git）
#
# 用法：
#   bash 05-audit/release-run.sh probe      # 探测；不一致时非 0
#   bash 05-audit/release-run.sh preflight [sha]  # 发版门槛：该提交上必须有全绿的三引擎 dispatch run
#   bash 05-audit/release-run.sh verify     # 收尾回执；任一缺失/不符则非 0
#
# 🔴 0.27.24 发版门槛（preflight）：此前发版只走 fast 档
#    （publish:check = 静态层 + pack-smoke），「发得出去 ≠ 三引擎全绿」——
#    0.27.23 就是在矩阵连红三轮期间照发的（sparkline 320px 溢出是用户可见
#    缺陷）。矩阵建成后（run 44945009886 六 job 全 success）把它接成门槛：
#    **没有该提交上的全绿 dispatch run 就不许发布**。打 tag 前跑一次，
#    release.yml 的发布前守门步也会再验一遍。
#    ⚠️ 那个 run 是 6 个 job（当时 release-qualify 还没加 `if:`）。WP0-C3 之后
#       dispatch 只实跑 5 个（release-qualify 仅在 push 事件运行）—— 历史数字
#       不改写，当前行为见 do_preflight 里的提示。
#
# 🔴 0.28.3 补记（WP0-R9）：「先全绿、后打 tag」这个顺序**走不通**，别再照着试。
#    `release-gate.py` 的 `[10] tag 锚点` 要求 `v<VERSION>` 这个 tag 已存在，
#    而 dispatch 的 `quick` job 也跑 `[10]` ⇒ 打 tag 之前那个 dispatch 必然红，
#    preflight 也就必然拿不到"全绿"。三者构成一个环：
#        [10] 要 tag  →  tag 要等全绿  →  全绿要 dispatch  →  dispatch 要 [10]
#    实测证据（0.28.3）：候选提交上本机 MODE=full 272 道里唯一红的就是 [10]；
#    该提交的 dispatch 里三引擎 + API 契约全绿、只有 quick 因 [10] 红。
#    回看 0.28.2 也一样：那三条 run 的 run_attempt 全是 2（首跑红、重跑才绿）。
#
#    ⇒ 真实可执行的顺序（0.28.3 按此走通，全程未改任何判据）：
#        ① 推送版本提交；确认唯一红的是 [10]（不是别的）
#        ② dispatch 一次：拿三引擎 + API 契约的矩阵证据（quick 会因 [10] 红）
#        ③ 打注解 tag（消息写 source-commit:<40 位>）并**只推这一个 tag**
#        ④ 重跑 dispatch（gh run rerun <id> --failed）：[10] 现在能过 ⇒ 五个 job 全绿
#        ⑤ 重跑 release：preflight 拿到全绿 ⇒ 发布
#    ②③ 之间的失败 run 是**预期成本**，不是事故；判断"能不能发"只看 ④ 的结果。
#    若想彻底去掉这个环，需要给 check-all 加"待发版"通道 —— 那是一条真实的
#    放行口子（bump 了不打 tag 就没人报警），必须单独决策，不在本轮做。
# ============================================================================
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2

REG="https://registry.npmjs.org/"
PKG="agentcss"
VER="$(tr -d '[:space:]' < VERSION)"
TAG="v$VER"

log() { printf '%s\n' "$*" >&2; }

# 0 present / 1 absent / 2 registry 不可达（不能把"网断了"报成"没发布"）
npm_state() {
  if npm view "$PKG@$VER" version --registry="$REG" >/dev/null 2>&1; then
    printf 'present\n'
    return 0
  fi
  if npm view "$PKG" name --registry="$REG" >/dev/null 2>&1; then
    printf 'absent\n'
    return 1
  fi
  printf 'unreadable\n'
  return 2
}

release_state() {
  if ! command -v gh >/dev/null 2>&1; then
    printf 'unreadable\n'
    return 2
  fi
  if gh release view "$TAG" --json tagName >/dev/null 2>&1; then
    printf 'present\n'
    return 0
  fi
  printf 'absent\n'
  return 1
}

# 读 provenance 里的 gitCommit。stdout = 提交（40 位）或空。
#
# 🔴 用 python3 而不是 node（2026-11 修）：
#   这条脚本跑在 bash 门禁里，而 `selftest-all` 会在**任何**装了 python 的
#   机器上跑它。第一版用 `node -e` 解析 JSON —— 本地有 node 时全绿，
#   而 selftest 在没装 node 的环境里一律得到 `provenance=unreadable`
#   （实测：Ubuntu 22.04 裸机、以及本仓 Windows 侧的 WSL）。
#   那不是"包有问题"，是**判据的工具缺失伪装成了结论**。
#   ⇒ 本仓所有门禁都要求 python3，沿用它就没有额外的隐式依赖。
prov_commit_of() {
  local f="$1"
  python3 - "$f" <<'PY' 2>/dev/null
import base64, json, sys
with open(sys.argv[1], encoding='utf-8') as fh:
    j = json.load(fh)
att = j.get('attestations') or []
a = next((x for x in att
          if (x.get('predicateType') or '').endswith('provenance/v1')), None)
if a is None:
    sys.exit(3)
st = json.loads(base64.b64decode(a['bundle']['dsseEnvelope']['payload']))
deps = st['predicate']['buildDefinition'].get('resolvedDependencies') or []
sys.stdout.write(str((deps[0].get('digest') or {}).get('gitCommit') or ''))
PY
}

provenance_state() {
  local tmp code commit tag_commit
  if ! command -v curl >/dev/null 2>&1; then
    printf 'unreadable\n'
    return 2
  fi
  tmp="$(mktemp)"
  code="$(curl -s -o "$tmp" -w '%{http_code}' \
    "https://registry.npmjs.org/-/npm/v1/attestations/$PKG@$VER" || echo 000)"
  if [ "$code" = "404" ]; then
    rm -f "$tmp"
    # 🔴 404 ≠ "不是本工作流发布的"（2026-11-07 打出来的）：
    #   0.27.9 那次回执在 packument 已 present 后立刻查 attestation 拿 404，
    #   脚本据此断言"不是本工作流发布的 ⇒ 发布未完成"，判红。几分钟后同一个
    #   地址返回 200 + slsa/v1 + 同一个 gitCommit。
    #   **attestation 的索引比版本本体更慢**，两条流是分开最终一致的。
    #   ⇒ 这里只如实报"还没可见"，由调用方在预算内继续等。
    log "  provenance: 这个版本的 attestation 还查不到（索引可能滞后于版本本体）"
    printf 'absent\n'
    return 1
  fi
  if [ "$code" != "200" ]; then
    rm -f "$tmp"
    log "  provenance: attestation 接口返回 $code ⇒ 读不到，不能当成通过"
    printf 'unreadable\n'
    return 2
  fi
  commit="$(prov_commit_of "$tmp")"
  rm -f "$tmp"
  if [ -z "$commit" ]; then
    log "  provenance: attestation 里没有 gitCommit"
    printf 'unreadable\n'
    return 2
  fi
  tag_commit="$(git rev-parse --verify "$TAG^{commit}" 2>/dev/null || true)"
  if [ -z "$tag_commit" ]; then
    log "  provenance: 本地没有 $TAG（浅克隆？）⇒ 无法比对"
    printf 'unreadable\n'
    return 2
  fi
  if [ "$(printf '%s' "$commit" | tr 'A-F' 'a-f')" != \
       "$(printf '%s' "$tag_commit" | tr 'A-F' 'a-f')" ]; then
    log "  provenance: 包的 gitCommit=$commit，而 $TAG 指向 $tag_commit"
    log "  ⇒ npm 上这个版本**不是**这个 tag 构建的。不许把它当成已完成状态。"
    printf 'mismatch\n'
    return 1
  fi
  printf 'ok\n'
  return 0
}

# 仓库可见性：true / false / unknown。
#   用途只有一个 —— 区分「拿不到 attestation」的两种原因：
#   私有仓库（能力缺失，如实降级）与冒名（有 attestation 但指向别处，永远拒绝）。
#   `REPO_PRIVATE` 可注入，供 --selftest 在没有 gh 的环境里验分支（E-selftest）。
repo_private() {
  local v
  if [ -n "${REPO_PRIVATE:-}" ]; then
    printf '%s\n' "$REPO_PRIVATE"
    return 0
  fi
  v="$(gh api "repos/${GITHUB_REPOSITORY:-owain323/agentcss}" --jq .private 2>/dev/null || true)"
  case "$v" in
    true|false) printf '%s\n' "$v" ;;
    *) printf 'unknown\n' ;;
  esac
}

# 矩阵回执：该提交上**最新**的 gate.yml workflow_dispatch run 是否全绿。
#   输出 success / <conclusion> / in_progress / absent / unreadable。
#   ⚠️ 只认 workflow_dispatch：push 事件会跳过 browsers job（三引擎矩阵
#      只有 dispatch 才真跑）。取最新一条——旧的红 run 不算数。
matrix_state() {
  if ! command -v gh >/dev/null 2>&1; then
    printf 'unreadable\n'; return 2
  fi
  local repo api out
  repo="$(gh repo view --json nameWithOwner -q .nameWithOwner 2>/dev/null)" \
    || { printf 'unreadable\n'; return 2; }
  api="repos/$repo/actions/runs?head_sha=$1&event=workflow_dispatch&per_page=20"
  if ! out="$(gh api "$api" 2>/dev/null)"; then
    printf 'unreadable\n'; return 2
  fi
  # 解析用 python3 而不是 node —— 同 prov_commit_of 的理由（selftest 会在
  # 没有 node 的环境跑本脚本，工具缺失不许伪装成结论）。
  printf '%s' "$out" | python3 -c '
import json, sys
d = json.load(sys.stdin)
runs = [r for r in d.get("workflow_runs", []) if r.get("head_sha") == sys.argv[1]]
runs.sort(key=lambda r: r["created_at"])
if not runs:
    print("absent")
else:
    print(runs[-1].get("conclusion") or "in_progress")
' "$1"
}

do_preflight() {
  local sha="${1:-}" m
  if [ -z "$sha" ]; then
    sha="$(git rev-parse HEAD)"
  fi
  m="$(matrix_state "$sha")"
  case "$m" in
    success)
      log "  矩阵=success —— 该提交（${sha:0:12}）上有全绿的 dispatch run，发版门槛通过"
      printf 'matrix=success\n'
      ;;
    absent)
      log "  ⇒ 发版门槛未过：该提交（${sha:0:12}）上没有 gate.yml dispatch run"
      log "    先跑：gh workflow run gate.yml --ref master"
      # 🔴 2026-12（WP0-R7）：dispatch 时 `release-qualify` 按 `if:` 跳过
      #    （它只在 push 事件跑），实际执行的是另外**五个** job。
      #    原文写"六 job success"，与真实工作流不符 —— 照着数会以为少了一个。
      # 🔴 0.28.3（WP0-R9）：这里原来写"等它全绿再打 tag"，是错的 —— 打 tag 之前
      #    那个 dispatch 必然红（[10] 要 tag）。真实顺序见文件头「0.28.3 补记」：
      #    先 dispatch 拿矩阵证据 → 打 tag → 重跑 dispatch → 重跑 release。
      log "    打 tag **之前**这次 dispatch 一定会因 [10] 红（它要 tag 已存在）—— 这是预期"
      log "    正确顺序：dispatch（拿矩阵证据）→ 打 tag 并只推 tag → 重跑 dispatch → 重跑 release"
      log "    ——「发得出去 ≠ 矩阵绿」这个空隙，就是 0.27.23 带伤上线的入口"
      exit 1
      ;;
    unreadable)
      log "  gh / api 不可达 ⇒ 无法出矩阵回执（拒绝判定 ≠ 拒绝发布，环境问题不冒充门槛未过）"
      exit 2
      ;;
    *)
      log "  ⇒ 发版门槛未过：该提交上最新 dispatch run 结论 = $m"
      log "    红的真实原因见该 run 日志；修完重新 dispatch，全绿后再发布"
      exit 1
      ;;
  esac
}

do_probe() {
  local n r p rc
  n="$(npm_state)"; rc=$?
  if [ "$rc" = "2" ]; then
    log "  registry 不可达（不是'没发布'）⇒ 拒绝判定"
    exit 2
  fi
  r="$(release_state)"; rc=$?
  if [ "$rc" = "2" ]; then
    log "  gh 不可用或未认证 ⇒ 拒绝判定（设 GH_TOKEN）"
    exit 2
  fi
  p="unknown"
  if [ "$n" = "present" ]; then
    p="$(provenance_state)"; rc=$?
    if [ "$rc" != "0" ]; then
      # 🔴 2026-11-22（仓库转私有）：私有仓库拿不到 attestation 是 npm 的
      #   官方已知限制（"Provenance generation is not supported for private
      #   repositories"），**不是身份不符**。两者必须分开判：
      #   · mismatch（有 attestation 但 gitCommit 指向别处）= 冒名，永远拒绝；
      #   · absent 且仓库私有 = 能力缺失，如实降级并写明，否则私有期间每次
      #     重跑都卡在这里，人就会开始绕过整条流水线。
      if [ "$p" = "absent" ] && [ "$(repo_private)" = "true" ]; then
        log "  provenance: 仓库为私有 ⇒ npm 不生成 attestation（官方已知限制），按「无签名」继续"
      else
        printf 'npm=%s\nrelease=%s\nprovenance=%s\n' "$n" "$r" "$p"
        exit 1
      fi
    fi
  fi
  printf 'npm=%s\nrelease=%s\nprovenance=%s\n' "$n" "$r" "$p"
}

do_verify() {
  local n r p rc c i=0 step="${WAIT_STEP:-10}" tries="${WAIT_TRIES:-42}" private_no_prov=0
  # 🔴 先等 registry 索引（2026-11 加 · v0.24.2 现场打出来的）
  #   npm publish 返回 0 之后，**版本端点还要几十秒才可见**。
  #   回执在 publish 之后立刻跑，于是拿到 npm=absent ⇒ 报"发布未完成"。
  #   实际是发布成功、回执错判 —— 一次**假红**，而且出现在最不该出错的地方。
  #   ⇒ 只在"absent"上等（present 立刻返回；unreadable 说明网络/接口有问题，
  #      等下去也不会变，直接判环境不可用）。
  #   🔴 预算 170s → 420s（2026-11-05 实测打出来的）：
  #     0.26.0 那次 publish 在 08:15:34 返回成功，registry 直到 08:18:40 才索引到
  #     —— 用了 186 秒，而当时的上界是 17×10=170 秒。回执在 08:18:38 放弃，
  #     比真相早两秒，于是"包已经发出去、回执写 absent"。重跑一次要 14 分钟，
  #     而且会让人误以为要重新发布（同版本发不了）。
  #     ⇒ 上界必须**明显大于**观测到的最大值，不能贴着它设。
  #     420 秒 = 6×观测值：索引慢是**常态**（npm 自己就说最终一致），
  #     而这里的代价只是"多等一会儿"，误判的代价是"回执说谎"。
  #   ⚠️ 用"尝试次数"而不是"累计秒数"做上界：`WAIT_STEP=0` 时（自检用）
  #      累计秒数永远不涨 ⇒ 死循环。这种写法在自检里才会暴露。
  while [ "$i" -lt "$tries" ]; do
    n="$(npm_state)" || true
    [ "$n" = "unreadable" ] && break
    p="unknown"
    if [ "$n" = "present" ]; then
      p="$(provenance_state)" || true
      # mismatch 是**真身份不符**（有 attestation，但 gitCommit 指向别的提交），
      # 等下去不会变；unreadable 是读不到，等下去也不会变。这两种立刻收手。
      [ "$p" = "mismatch" ] && break
      [ "$p" = "unreadable" ] && break
      # 🔴 私有仓库：absent 是**能力缺失**不是身份不符，等下去也不会变。
      #    立刻收手并记账，由下面统一打印降级说明（见 repo_private 注释）。
      if [ "$p" = "absent" ] && [ "$(repo_private)" = "true" ]; then
        private_no_prov=1
        break
      fi
    fi
    # 只有"两个都成立"才停：版本可见 ≠ 已发布完成（E396）
    [ "$n" = "present" ] && [ "$p" = "ok" ] && break
    i=$((i + 1))
    [ "$i" -ge "$tries" ] && break
    if [ "$n" = "present" ]; then
      log "  attestation 还没索引到 $PKG@$VER（第 $i 次等待 / 上限 ${tries} 次，"\
"每 ${step}s，共 $((tries * step))s）—— 版本已可见，provenance 是另一条索引流，继续等"
    else
      log "  registry 还没索引到 $PKG@$VER（第 $i 次等待 / 上限 ${tries} 次，"\
"每 ${step}s，共 $((tries * step))s）—— npm 发布是最终一致的，继续等"
    fi
    sleep "$step"
  done
  if [ "$n" = "unreadable" ]; then
    log "  registry 不可达 ⇒ 无法出回执"
    exit 2
  fi
  # 放弃时要写清"等了多久"以及**卡在哪一半** —— 否则读日志的人分不清
  # "版本没发出去"和"版本发了但 attestation 没跟上"，处置完全不同。
  if [ "$n" = "absent" ]; then
    log "  ⇒ 等满 $((i * step))s 仍未索引到 $PKG@$VER（不是没发布，是还没可见）"
  elif [ "$p" != "ok" ] && [ "$p" != "mismatch" ] && [ "$p" != "unreadable" ]; then
    log "  ⇒ 等满 $((i * step))s，版本已可见但 attestation 始终没出现（provenance=$p）"
  fi
  r="$(release_state)"; rc=$?
  [ "$rc" = "2" ] && { log "  gh 不可用 ⇒ 无法出回执"; exit 2; }
  c="$(git rev-parse --short=12 "$TAG^{commit}" 2>/dev/null || echo '?')"
  # 回执必须自带"是哪一版、哪个 tag、哪个提交、三态各是什么"——
  # 只写"成功"两个字，事后无法判断它验的是不是同一个东西。
  printf 'tag=%s  version=%s  commit=%s  npm=%s  provenance=%s  release=%s\n' \
    "$TAG" "$VER" "$c" "$n" "$p" "$r"
  if [ "$private_no_prov" = "1" ]; then
    log "  ⚠️ 仓库为私有 ⇒ 本次发布**没有** npm attestation（npm 官方已知限制："
    log "     'Provenance generation is not supported for private repositories'）。"
    log "     npm 与 Release 两者成立；provenance 按「缺失」如实记录，不冒充 ok。"
    log "     仓库恢复公开后，本判据自动回到严格模式（三者必须同时成立）。"
  fi
  if [ "$n" != "present" ] || [ "$r" != "present" ] \
     || { [ "$p" != "ok" ] && [ "$private_no_prov" != "1" ]; }; then
    log "  ⇒ 发布未完成或身份不符（npm/provenance/release 三者必须同时成立）"
    exit 1
  fi
}

# ============================================================================
# 反向测试（不联网、不发布任何东西）
# ----------------------------------------------------------------------------
# 夹具之间只差一个变量；其中「provenance 指向本 tag」与「指向别的提交」
# 唯一的差别就是 attestation 里的 gitCommit —— 若判据退化成
# "版本存在就算已完成"，后者会通过，而它正是最危险的那种假绿。
# ============================================================================
selftest() {
  local tmp sha body_ok body_bad out rc bad=0 total=0

  tmp="$(mktemp -d)"
  mkdir -p "$tmp/05-audit" "$tmp/bin"
  cp "$0" "$tmp/05-audit/release-run.sh"
  printf '0.24.2\n' > "$tmp/VERSION"
  ( cd "$tmp" || exit 2
    git init -q
    git config user.email 'rt@example.invalid'
    git config user.name 'rt'
    git add -A
    git commit -qm base
    git tag -a v0.24.2 -m 'selftest' ) >/dev/null 2>&1
  sha="$( cd "$tmp" && git rev-parse HEAD )"

  cat > "$tmp/bin/npm" <<'SH'
#!/usr/bin/env bash
# STUB_NPM: present / absent / unreachable / flaky
#   flaky = 第一次说"没有"，之后说"有" —— 模拟 registry 索引延迟
case "${2:-}" in
  agentcss@*)
    case "${STUB_NPM:-absent}" in
      present) exit 0 ;;
      flaky)
        # 🔴 没给 STUB_FLIP 就**报错**，不许退回 `/nonexistent` 那种哨兵：
        #    哨兵在非 root 的 Linux 上写不进去 ⇒ 永远不翻转 ⇒ 用例静默失败。
        #    CI 实测就是这么红的（本地 Windows 与 WSL-as-root 恰好可写）。
        if [ -z "${STUB_FLIP:-}" ]; then
          echo 'selftest 桩：flaky 需要 STUB_FLIP' >&2
          exit 9
        fi
        if [ -f "$STUB_FLIP" ]; then exit 0; fi
        : > "$STUB_FLIP"
        exit 1 ;;
      *) exit 1 ;;
    esac ;;
  agentcss)   [ "${STUB_NPM:-absent}" = unreachable ] && exit 1 || exit 0 ;;
  *) exit 0 ;;
esac
SH
  cat > "$tmp/bin/gh" <<'SH'
#!/usr/bin/env bash
[ "${STUB_GH:-absent}" = present ] && exit 0 || exit 1
SH
  cat > "$tmp/bin/curl" <<'SH'
#!/usr/bin/env bash
# STUB_CODE / STUB_BODY 是"当前"应答；给了 STUB_CURL_FLIP 就变成
# "第一次 404、之后 200"——模拟 attestation 索引滞后于版本本体（E396 现场）。
prev=""
for a in "$@"; do
  if [ "$prev" = "-o" ]; then
    if [ -n "${STUB_CURL_FLIP:-}" ] && [ -f "$STUB_CURL_FLIP" ]; then
      printf '%s' "${STUB_BODY_LATE:-}" > "$a"
    else
      printf '%s' "${STUB_BODY:-}" > "$a"
    fi
  fi
  prev="$a"
done
if [ -n "${STUB_CURL_FLIP:-}" ]; then
  if [ -f "$STUB_CURL_FLIP" ]; then printf '%s' "${STUB_CODE_LATE:-200}"
  else : > "$STUB_CURL_FLIP" 2>/dev/null || true; printf '%s' "${STUB_CODE:-200}"
  fi
else
  printf '%s' "${STUB_CODE:-200}"
fi
SH
  chmod +x "$tmp/bin/npm" "$tmp/bin/gh" "$tmp/bin/curl"

  # 造一份"看起来像真的" attestation。同样用 python3 —— 夹具依赖 node
  # 会让自检在没装 node 的机器上以 `provenance=unreadable` 集体失败，
  # 而那看起来像"包有问题"，实际只是夹具造不出来。
  body_of() {
    python3 - "$1" <<'PY'
import base64, json, sys
st = {'predicate': {'buildDefinition': {
    'resolvedDependencies': [{'digest': {'gitCommit': sys.argv[1]}}]}}}
out = {'attestations': [{
    'predicateType': 'https://slsa.dev/provenance/v1',
    'bundle': {'dsseEnvelope': {
        'payload': base64.b64encode(
            json.dumps(st).encode('utf-8')).decode('ascii')}},
}]}
sys.stdout.write(json.dumps(out))
PY
  }
  body_ok="$(body_of "$sha")"
  body_bad="$(body_of "1111111111111111111111111111111111111111")"

  probe_stub() {
    STUB_NPM="$1" STUB_GH="$2" STUB_CODE="$3" STUB_BODY="$4" \
      PATH="$tmp/bin:$PATH" bash "$tmp/05-audit/release-run.sh" probe 2>/dev/null
  }
  # 🔴 WAIT_STEP / WAIT_TRIES / STUB_FLIP 三个都必须显式传：
  #   · 不传步长 ⇒ 走默认 42×10s，flaky 那一例要跑 420 秒（自检会慢到不可接受）；
  #   · 不传 STUB_FLIP ⇒ 桩退回哨兵 `/nonexistent`，而**非 root 的 Linux**
  #     写不进去 ⇒ flip 永远不翻转 ⇒ "等到 present"那条必然失败。
  #     Windows 与 WSL-as-root 恰好可写，所以本地全绿、CI 红 ——
  #     夹具依赖了运行身份的权限，比判据写错更难查。
  #   ⇒ 现在桩也会在缺 STUB_FLIP 时**直接报错**，不再静默退化。
  # ⚠️ 这里**合并 stderr**（`2>&1`）：回执的结论行在 stdout，但"为什么是这个结论"
  #    在 stderr（重试了几次、哪一步不可达）。只留 stdout 就没法断言"它到底等没等"。
  verify_stub() {
    WAIT_STEP=0 WAIT_TRIES=5 \
      STUB_NPM="$1" STUB_GH="$2" STUB_CODE="$3" STUB_BODY="$4" \
      STUB_FLIP="$tmp/flip" \
      STUB_CURL_FLIP="${STUB_CURL_FLIP:-}" \
      STUB_CODE_LATE="${STUB_CODE_LATE:-}" \
      STUB_BODY_LATE="${STUB_BODY_LATE:-}" \
      PATH="$tmp/bin:$PATH" bash "$tmp/05-audit/release-run.sh" verify 2>&1
  }

  chk() {
    local ok=1
    total=$((total + 1))
    [ "$2" = "$3" ] || ok=0
    case "$4" in *"$5"*) ;; *) ok=0 ;; esac
    if [ "$ok" = "1" ]; then
      printf '  OK  %-52s\n' "$1"
    else
      printf '  X   %-52s rc=%s 期望=%s 输出=%s\n' "$1" "$3" "$2" "$4"
      bad=$((bad + 1))
    fi
  }

  # 「不许出现」也是一条判据：unreadable 时**不该**去重试，
  # 否则"网断了"会被 42×10s 拖成七分钟，最后还是同一个结论。
  chk_not() {
    local ok=1
    total=$((total + 1))
    [ "$2" = "$3" ] || ok=0
    case "$4" in *"$5"*) ok=0 ;; esac
    if [ "$ok" = "1" ]; then
      printf '  OK  %-52s\n' "$1"
    else
      printf '  X   %-52s rc=%s 期望=%s 输出=%s\n' "$1" "$3" "$2" "$4"
      bad=$((bad + 1))
    fi
  }

  out="$(probe_stub absent absent 200 '')"; rc=$?
  chk 'npm 不存在 ⇒ 待发布' 0 "$rc" "$out" 'npm=absent'

  out="$(probe_stub present absent 200 "$body_ok")"; rc=$?
  chk '已发布且 provenance 指向本 tag ⇒ 可跳过' 0 "$rc" "$out" 'provenance=ok'

  out="$(probe_stub present absent 200 "$body_bad")"; rc=$?
  chk '已发布但 provenance 指向别的提交 ⇒ 拒绝' 1 "$rc" "$out" 'provenance=mismatch'

  out="$(probe_stub present absent 404 '')"; rc=$?
  chk '已发布但无 attestation ⇒ 拒绝' 1 "$rc" "$out" 'provenance=absent'

  # 🔴 2026-11-22（仓库转私有）：absent 的**两种**成因必须分开判。
  #   私有仓库 + 无 attestation = 能力缺失（npm 官方限制）⇒ 放行；
  #   私有仓库 + attestation 指向别处 = 冒名 ⇒ 仍然拒绝（下面第二条）。
  out="$(REPO_PRIVATE=true probe_stub present absent 404 '')"; rc=$?
  chk '私有仓库 + 无 attestation ⇒ 放行（如实降级）' 0 "$rc" "$out" 'provenance=absent'

  out="$(REPO_PRIVATE=true probe_stub present absent 200 "$body_bad")"; rc=$?
  chk '私有仓库 + attestation 指向别处 ⇒ 仍拒绝（降级不豁免冒名）' 1 "$rc" "$out" 'provenance=mismatch'

  out="$(probe_stub unreachable absent 200 '')"; rc=$?
  chk 'registry 不可达 ⇒ 不判成 absent' 2 "$rc" "$out" ''

  out="$(verify_stub present absent 200 "$body_ok")"; rc=$?
  chk '回执：Release 缺失 ⇒ 非 0' 1 "$rc" "$out" 'release=absent'

  out="$(verify_stub present present 200 "$body_ok")"; rc=$?
  chk '回执：三者齐备 ⇒ 0 且带提交号' 0 "$rc" "$out" 'commit='

  # 私有仓库：回执按「npm + Release 成立、provenance 如实缺记」放行，
  #   但必须**打印降级说明**——不打印就等于静默把"没签名"当成"签好了"。
  out="$(REPO_PRIVATE=true verify_stub present present 404 '')"; rc=$?
  chk '回执：私有仓库无 attestation ⇒ 0 且写明已知限制' 0 "$rc" "$out" '已知限制'

  out="$(REPO_PRIVATE=true verify_stub present present 200 "$body_bad")"; rc=$?
  chk '回执：私有仓库 + 指向别处 ⇒ 仍拒绝' 1 "$rc" "$out" 'mismatch'

  # 🔴 v0.24.2 现场：publish 成功，回执立刻查 → npm=absent → 报"未完成"。
  #   这里造一个"第一次说没有、第二次说有"的 registry，断言回执会等。
  rm -f "$tmp/flip"
  out="$(verify_stub flaky present 200 "$body_ok")"; rc=$?
  chk '回执：registry 索引延迟 ⇒ 等到 present 再判' 0 "$rc" "$out" 'npm=present'

  # ④ 真的没发出去：等满次数之后必须判失败，而且要说清"absent"，不是"超时"
  out="$(verify_stub absent present 200 "$body_ok")"; rc=$?
  chk '回执：npm 始终缺席 ⇒ 判失败且写明 absent' 1 "$rc" "$out" 'npm=absent'

  # ⑤ 包在、Release 在，但 attestation 指向**别的提交** ⇒ 身份不符，必须拒绝。
  #    若判据退化成"版本存在就算完成"，这一条会绿 —— 它是最危险的假绿。
  out="$(verify_stub present present 200 "$body_bad")"; rc=$?
  chk '回执：provenance 指向别的提交 ⇒ 拒绝' 1 "$rc" "$out" 'provenance=mismatch'

  # ⑤′ 🔴 E396 现场（0.27.9，2026-11-07）：版本本体已 present，attestation
  #    端点还 404。旧判据在这里**立刻判红**并断言"不是本工作流发布的"，
  #    几分钟后同一地址返回 200 + 同一个 gitCommit —— 一次假红。
  #    夹具：attestation 第一次 404，之后 200 ⇒ 必须等到 ok 才判 0。
  command rm -f "$tmp/cflip"
  out="$(STUB_CURL_FLIP="$tmp/cflip" STUB_CODE_LATE=200 STUB_BODY_LATE="$body_ok" \
    verify_stub present present 404 '')"; rc=$?
  chk '回执：attestation 索引滞后 ⇒ 等到 ok 再判' 0 "$rc" "$out" 'provenance=ok'

  # ⑤″ 一直缺席（真的没有 attestation）⇒ 等满后仍须判失败，且要写明
  #     "版本已可见、卡在 attestation"，不能与"版本没发出去"混为一谈。
  out="$(verify_stub present present 404 '')"; rc=$?
  chk '回执：attestation 始终缺席 ⇒ 判失败且点明卡在哪' 1 "$rc" "$out" 'attestation 始终没出现'

  # ⑥ registry 不可达：判 2（环境不可用），且**一次都不重试** ——
  #    "网断了"等下去不会变，重试只会把 3 分钟浪费在同一个结论上。
  out="$(verify_stub unreachable present 200 '')"; rc=$?
  chk '回执：registry 不可达 ⇒ rc=2' 2 "$rc" "$out" 'registry 不可达'
  # ⚠️ 断言串必须与日志**逐字对应**：日志文案一改，这条反向控制就会永远为真
  #    （"输出里没有'第 1 次重试'" ⇒ 因为它现在叫"第 1 次等待"）。
  #    2026-11-05 改文案时同步改了这里；两处要一起动。
  chk_not '回执：不可达时不重试（不等索引延迟）' 2 "$rc" "$out" '第 1 次等待'

  # 🔴 E292：`command rm` 跳过平台注入的 rm 包装（它把删除改成送回收站）。
  command rm -rf "$tmp"
  if [ "$bad" = "0" ]; then
    log "  release-run 反向测试：$total/$total 通过"
  else
    log "  release-run 反向测试：$bad/$total 条未通过"
  fi
  return "$bad"
}

case "${1:-}" in
  probe)  do_probe ;;
  preflight) do_preflight "${2:-}" ;;
  verify) do_verify ;;
  --selftest) selftest; exit $? ;;
  *)
    log "用法: bash 05-audit/release-run.sh probe|preflight|verify|--selftest"
    exit 2
    ;;
esac
