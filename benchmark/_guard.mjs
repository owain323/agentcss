/**
 * benchmark/_guard.mjs — 出网请求的两道机械约束（0.29.1）
 * ============================================================================
 * 🔴 为什么单独一个文件，而不是三个驱动各写一份
 * ----------------------------------------------------------------------------
 *  openai-driver / deepseek-driver / t-driver 都要 `fetch` 并把上游错误体
 *  塞进错误消息。这三份代码是**同一个判据的三个使用点** —— 手抄三遍必然漂：
 *  改一处忘两处，而那两处不会报错，只会继续把密钥写进 results。
 *  本仓对"同一逻辑写 N 份"的态度一直是：真值源一份 + 使用点跟随。
 *
 * 🔴 这两道约束各自防的是什么（都是实测过的路径，不是假想）
 * ----------------------------------------------------------------------------
 *  ① 明文传输
 *     `--base-url=http://…` 会把 `Authorization: Bearer <key>` **明文**发出去。
 *     不报错、不警告，结果看起来和 https 完全一样。
 *     ⇒ 只放行 https 与环回地址（本地 ollama / vllm / 代理是真实用法，
 *        流量不出本机）。其余 http 一律拒绝。
 *
 *  ② 上游错误体原样入档
 *     错误消息会同时打到 stdout **和** 写进 `benchmark/results/*.json`。
 *     而上游错误体可能：
 *       · 回显请求头（含 Authorization）或回显 prompt ⇒ 密钥/提示词落进交付目录；
 *       · 是整页 HTML（几万字）⇒ results 文件被撑成不可读的垃圾。
 *     ⇒ 截断 400 字符 + 抹掉密钥、sk-/pk-/rk- token、Bearer 头、authorization 字段。
 * ============================================================================
 */

/** 抹掉一切"看起来是凭据"的片段。`secret` 是当前这次调用真正用的那个密钥。 */
export function redact(text, secret) {
  let out = String(text == null ? '' : text);
  if (secret) out = out.split(secret).join('***');
  /* 🔴 顺序有讲究：先清整条 `authorization: <scheme> <token>`，
     再清别处零散的 Bearer、再清 sk-/pk-/rk- 形态。
     反过来做会得到 `*** ***`（scheme 和 token 各被一个规则吃掉一半）——
     不泄漏，但日志不可读。 */
  out = out.replace(/(authorization"?\s*[:=]\s*"?)(?:Bearer\s+)?[^\s",}]+/gi, '$1***');
  out = out.replace(/(api[-_]?key"?\s*[:=]\s*"?)[^\s",}]+/gi, '$1***');
  out = out.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***');
  /* ⚠️ `(?:sk|pk|rk)` 是**非捕获**组 ⇒ 替换串里不能写 $1
     （原样输出 "$1-***"，等于没脱敏还多了一坨噪音）。 */
  out = out.replace(/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{8,}/g, '***');
  return out;
}

/** 上游错误体 → 单行、脱敏、限长。用于错误消息（它会进 stdout 与 results）。 */
export function shortErr(text, secret, n = 400) {
  const t = redact(text, secret).replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n) + ` …(+${t.length - n} chars 已截断)` : t;
}

/** 出网地址必须加密：https 全放；http 只放环回。不合格直接退出 2。 */
export function assertSafeBaseUrl(url, label = '--base-url') {
  let u;
  try {
    u = new URL(url);
  } catch (e) {
    console.error(`❌ ${label} 不是合法 URL：${url}`);
    process.exit(2);
  }
  if (u.protocol === 'https:') return u;
  const h = u.hostname.replace(/^\[|\]$/g, '');
  const loopback = h === 'localhost' || h === '::1' || /^127\./.test(h);
  if (u.protocol === 'http:' && loopback) return u;
  console.error('❌ 拒绝在非 https 上发送 API Key：' + url
    + '\n   http:// 会把 `Authorization: Bearer <key>` **明文**发出去（同一网络里谁都能看到）。'
    + '\n   只有 https 或环回地址（localhost / 127.x / [::1]）才允许。');
  process.exit(2);
}
