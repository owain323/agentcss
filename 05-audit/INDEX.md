# 05-audit 脚本分类索引

> ⚠️ 生成物，勿手改 —— 由 `05-audit/gen-audit-index.py` 按当前目录内容生成，`--check` 会拦住漂移。

当前共收录 **290** 个脚本（`.py` / `.js` / `.mjs` / `.sh`），按功能分为 6 类：

| 分类 | 说明 | 数量 |
|---|---|---|
| [门禁调度与入口](#runner) | check-all / run-gates / 入口调度脚本 | 4 |
| [构建与代码生成](#build) | dist / esm / docs / prefix / index 等生成器 | 12 |
| [发版、打包与 CI 观测](#release) | release / publish / pack / nightly / baseline | 13 |
| [实验与专题脚本](#experiment) | render-merge / zoom-merge / print-cost 等研究性脚本 | 11 |
| [单测与辅助模块](#test) | unit.test / mini-dom / browser / 私有 `_*.py` 辅助模块 | 20 |
| [静态与浏览器门禁](#gate) | 其余专项验收与反向控制脚本 | 230 |

## 门禁调度与入口 <a id="runner"></a>

check-all / run-gates / 入口调度脚本（共 4 个）。

| 文件 | 简介 |
|---|---|
| `check-all.sh` | check-all.sh — 跑全部门禁，一条命令 |
| `git-hooks.js` | git-hooks.js — `npm run prepare` 的执行体：把 core.hooksPath 指向 .githooks |
| `run-gates.mjs` | run-gates.mjs — Cross-platform Node gate runner for 05-audit/check-all.sh |
| `with-server.sh` | with-server.sh — 起服务器 → 跑命令 → **一定停掉** |

## 构建与代码生成 <a id="build"></a>

dist / esm / docs / prefix / index 等生成器（共 12 个）。

| 文件 | 简介 |
|---|---|
| `build-dist.py` | build-dist.py — 把源码 CD 出 dist/（去注释版 + min 版 + manifest） |
| `build-layered.py` | build-layered.py — 生成可选的 CSS `@layer` 隔离产物（layered/） |
| `bump-version.py` | bump-version.py — 一处改版本，六处同步（0.8.8 新增 · 0.24.2 扩到六处） |
| `gen-ai-contract.py` | gen-ai-contract.py — 生成 ai/components.json 与 ai/tokens.json |
| `gen-audit-index.py` | gen-audit-index.py — 生成并校验 05-audit/INDEX.md 分类索引 |
| `gen-behavior.py` | gen-behavior.py — 微行为核的注入与漂移门禁 |
| `gen-docs.py` | gen-docs.py —— 从真值生成演示索引页与组件文档站 |
| `gen-esm.py` | gen-esm.py — 给 IIFE 形态的行为脚本生成 ESM 入口 |
| `gen-llms.py` | gen-llms.py — 生成 `llms-full.txt`（给 AI 编码代理的一页式参考） |
| `gen-pure-esm.py` | gen-pure-esm.py — 从 dist/ 生成不污染 window 的纯净 ESM 入口（pure/*.mjs） |
| `gen-tokens-tree.py` | gen-tokens-tree.py — 第二种令牌导出：`ai/tokens.tree.json`（M5） |
| `prefix-build.py` | prefix-build.py — 生成带命名空间前缀的 CSS 副本 |

## 发版、打包与 CI 观测 <a id="release"></a>

release / publish / pack / nightly / baseline（共 13 个）。

| 文件 | 简介 |
|---|---|
| `baseline-set-gate.js` | baseline-set-gate.js — 「工作流选项 → CLI 实参」的契约 |
| `baseline-set.py` | baseline-set.py — 把「套别名」翻译成 shot-baseline.py 的实参（全库唯一一份映射） |
| `nightly-observe.py` | nightly-observe.py — 定时运行的观察台账（**只读**，不是门禁） |
| `pack-closure.js` | pack-closure.js — 包内闭包门禁：**消费者真正收到的东西**是否与声明一致 |
| `pack-hygiene-gate.py` | pack-hygiene-gate.py — 站在**装了包的人**那一边看：文档链接 + 文件卫生 |
| `pack-smoke.sh` | pack-smoke.sh — 打包实装冒烟 |
| `publish-guard.py` | publish-guard.py — 对外发布内容审核门禁 |
| `publish-tag-guard.py` | publish-tag-guard.py — `npm publish` 只允许从**与版本号同号的 annotated tag** 发出 |
| `publish.sh` | publish.sh — 发布前诊断（**不发布任何东西**） |
| `release-gate.py` | release-gate.py — 发布契约门禁（检查项 J4/J5/J6） |
| `release-run.sh` | release-run.sh — 发布状态探测与回执（**只读**，不发布任何东西） |
| `shot-baseline.py` | shot-baseline.py — 视觉回归基线（总 G2） |
| `size-baseline.py` | size-baseline.py — 体积基线与回归门禁 |

## 实验与专题脚本 <a id="experiment"></a>

render-merge / zoom-merge / print-cost 等研究性脚本（共 11 个）。

| 文件 | 简介 |
|---|---|
| `demo-claim-gate.js` | demo-claim-gate.js —— 「对错对照块」的断言必须能被机器验 |
| `demo-counterexample-gate.py` | """demo-counterexample-gate.py —— 每个组件都必须有「能看见的」反例。 |
| `engine-probe.js` | engine-probe.js — 单个 CI 作业的**引擎自证** |
| `global-api-probe.js` | global-api-probe.js — 取所有组件全局对象的真实形态（任务 W5） |
| `probe.js` | puppeteer-core 改由 browser.js 统一持有 |
| `render-merge-experiment.js` | G2-06 等价实验：**一次页面加载 → 三次截图**，与现有三趟独立渲染逐字节比对。 |
| `token-parse-probe.js` | token-parse-probe.js — 在**真浏览器**里读令牌的真实计算值 |
| `token-tree-probe.js` | token-tree-probe.js — 用 **Chrome 自己的 CSS 解析器**（CSSOM）读一遍令牌 |
| `webview-probe-check.js` | webview-probe-check.js — 在真浏览器里跑一遍探针页（W10 / W12） |
| `webview-probe-gate.py` | webview-probe-gate.py — 真机能力探针与基线表的**一致性**门禁（W10 / W12） |
| `zoom-merge-experiment.js` | G2-06B / G2-06C：`zoom-reflow` 的「三次加载」合并成「一次加载」是否等价。 |

## 单测与辅助模块 <a id="test"></a>

unit.test / mini-dom / browser / 私有 `_*.py` 辅助模块（共 20 个）。

| 文件 | 简介 |
|---|---|
| `_a11y-reverse-control.js` | puppeteer-core 改由 browser.js 统一持有 |
| `_base-url.js` | _base-url.js — 静态服务基址的**唯一**读取点 |
| `_base_url.py` | """_base_url.py — 静态服务基址的唯一读取点（Python 侧，与 _base-url.js 同源） |
| `_bytes.py` | """按**内容**读字节的统一入口（行尾无关）。 |
| `_canary.js` | _canary.js — :8000 身份校验共享库（0.27.21） |
| `_canary.py` | """_canary.py — :8000 身份校验共享库（0.27.21） |
| `_changelog.py` | """CHANGELOG 版本标题的**唯一解析器**（0.8.9 · 外部审计 P1-3）。 |
| `_common.py` | _common.py — 门禁脚本共享的常量 |
| `_css.py` | _css.py — 给 05-audit 下的 CSS 解析脚本用的**共享扫描器** |
| `_docclaims.py` | _docclaims.py — 核对 tokens.css 注释里的对比度数字是否与实测一致 |
| `_facts.py` | _facts.py — 项目事实的**唯一提取层**（G0-1） |
| `_gateindex.py` | _gateindex.py — check-all.sh 注册表的**唯一**解析器（E31：同一判定写两遍必然漂移） |
| `_npm_pack.py` | _npm_pack.py — `npm pack --dry-run --json` 输出的**唯一**读法。 |
| `_pkg-target.js` | _pkg-target.js — 包目标（package target）语义的**唯一实现** |
| `_probe.js` | 由 05-audit/selftest.py 注入 —— 在真实浏览器里点，取真实结果 |
| `_probe.py` | _probe.py — 探测类门禁的公共helper |
| `behavior-cores.test.mjs` | behavior-cores.test.mjs — 5 个微行为核的单元测试（0.8.7 新增） |
| `browser.js` | browser.js — 全库测试脚本的**唯一**浏览器启动入口 |
| `mini-dom.mjs` | mini-dom.mjs — 行为核单测用的**最小 DOM 桩** |
| `unit.test.mjs` | unit.test.mjs — 纯函数单元测试（ H5） |

## 静态与浏览器门禁 <a id="gate"></a>

其余专项验收与反向控制脚本（共 230 个）。

| 文件 | 简介 |
|---|---|
| `a11y-ax.js` | a11y-ax.js — 可访问性树（Accessibility Tree）转录与回归 |
| `a11y-scan.js` | a11y-scan.js — 用 axe-core 扫每个 demo，报告真实的无障碍违规 |
| `a11y.py` | a11y.py — 无障碍静态门禁 |
| `accent-gate.py` | accent-gate.py — 强调色必须稀缺 |
| `accordion-contract.js` | const _canary = require('./_canary.js'); |
| `admission-gate.py` | admission-gate.py — 新组件准入机械检查（总 G3） |
| `ai-layer-gate.js` | ai-layer-gate.js — 机器可读契约层的门禁 |
| `ai-surface-budget-gate.py` | ai-surface-budget-gate.py — AI 契约面的**字节预算**门禁 |
| `ai-token-desc-gate.py` | ai-token-desc-gate.py — AI 令牌描述的**语义归属**门禁（E294） |
| `alert-check.js` | const _canary = require('./_canary.js'); |
| `analysis-report-check.js` | const _canary = require('./_canary.js'); |
| `api-contract-gate.py` | api-contract-gate.py — 运行时 ↔ 类型 双向契约门禁（任务 W3） |
| `api-contract.js` | api-contract.js — 运行时 API 形状提取（任务 W3） |
| `api-doc-gate.py` | api-doc-gate.py — API 文档与实现的一致性门禁 |
| `api-form-gate.py` | api-form-gate.py — API.md 的「接入形态」必须与实现一致（任务 W5） |
| `app-shell-check.js` | app-shell-check.js — 应用外壳：布局契约 / 窄屏退化 / 两个坑的回归 |
| `assert-no-cred.sh` | assert-no-cred.sh — 断言 .git/config 里没有凭据形态，**且绝不回显值** |
| `assets-catalog-gate.py` | assets-catalog-gate.py — `ai assets` 清单与磁盘/契约的交叉对账 |
| `autoinit-gate.py` | autoinit-gate.py — 「哪些组件会自动初始化」必须三处一致 |
| `badge-check.js` | const _canary = require('./_canary.js'); |
| `behavior-api-gate.js` | behavior-api-gate.js — 行为层的「可编程接口」契约 |
| `behavior-matrix-gate.py` | behavior-matrix-gate.py — 行为覆盖矩阵门禁（M3） |
| `behavior-reverse.sh` | 🔴 0.27.21：本编排器的多个子门走 CDP（仅 Chromium 有实现）。 |
| `bleed-gate.py` | bleed-gate.py — CSS 作用域门禁（防止「改一处、全库变样」） |
| `budget-selftest.py` | budget-selftest.py — 体积预算门禁**自己的**判据 |
| `button-check.js` | const _canary = require('./_canary.js'); |
| `card-check.js` | const _canary = require('./_canary.js'); |
| `cascade-layer-gate.py` | cascade-layer-gate.py — 级联分层（`@layer`）的**就绪**门控 |
| `chart-check.js` | const _canary = require('./_canary.js'); |
| `choice-check.js` | const _canary = require('./_canary.js'); |
| `chrome-discovery-gate.js` | chrome-discovery-gate.js — 浏览器发现必须在「只有 Playwright 装的浏览器」时也成立 |
| `ci-fonts.sh` | ci-fonts.sh — 给 CI 装一套**确定**的字体 |
| `clicktest.js` | clicktest.js — 真实鼠标点击测试（puppeteer-core，不下载浏览器） |
| `combobox-check.js` | const _canary = require('./_canary.js'); |
| `combobox-instance-check.js` | combobox-instance-check.js — Combobox **实例级**契约（回归门禁） |
| `combobox-instance-reverse.py` | combobox-instance-reverse.py — `combobox-instance-check.js` 的**常驻反向控制** |
| `comment-balance.py` | comment-balance.py — 注释配平门禁（ H2 的副产品） |
| `component-contrast.py` | component-contrast.py — 组件里「字 / 底」组合的对比度 |
| `composition-check.js` | const _canary = require('./_canary.js'); |
| `consumer-smoke.js` | consumer-smoke — 「别人下载之后能不能用」的实装验证 |
| `container-query-check.js` | container-query-check.js — 组件按「槽宽」自适应，而不是按「视口宽」 |
| `content-check.js` | const _canary = require('./_canary.js'); |
| `contract-kit.js` | const { launch } = require('./browser.js'); |
| `contrast.py` | contrast.py — WCAG 2.1 对比度检查器（色板唯一真源 = tokens.css） |
| `core-boundary-gate.py` | core-boundary-gate.py — 核心里**不许出现呈现形态语义** |
| `coverage-gate.py` | coverage-gate.py — 覆盖率门禁（ H9） |
| `cred-log-gate.py` | cred-log-gate.py — 凭据断言只许报键名，不许回显值 |
| `css-imports.py` | css-imports.py — demo 页面「用了组件 class 却没引它的 CSS」门禁 |
| `css-independence.py` | """组件之间不许有 CSS @import。 |
| `css-validity-gate.js` | css-validity-gate.js — 「写了但浏览器根本不认」的声明，必须拦住 |
| `dark-contrast.js` | dark-contrast.js — 暗色模式对比度门禁（ H2） |
| `dark-gate.py` | dark-gate.py — 暗色配色的门禁 |
| `data-showcase-check.js` | const _canary = require('./_canary.js'); |
| `date-range-check.js` | const _canary = require('./_canary.js'); |
| `dead-class-gate.py` | dead-class-gate.py — 找出"CSS 定义了但从没人用"的类 |
| `deco-clip-check.js` | const _canary = require('./_canary.js'); |
| `delta-check.js` | delta-check.js — 涨跌方向色：口径要对调、符号要在、组件不许自判 |
| `deprecation-doc-gate.py` | deprecation-doc-gate.py — 弃用政策文档 ↔ 登记册 双向一致 |
| `deprecation-gate.py` | deprecation-gate.py — 废弃治理门禁（M9） |
| `deps.py` | deps.py — 令牌 → 组件的影响图 |
| `detail-page-contract.py` | detail-page-contract.py — detail-page 三个变体必须同构且被视觉覆盖 |
| `dismissable-check.js` | const { launch } = require('./browser.js'); |
| `dist-cost-gate.py` | dist-cost-gate.py —— 「采纳一个组件到底要付多少」必须**能被复算** |
| `dist-js-parity-gate.js` | dist-js-parity-gate.js — dist 的 JS 与源码**语义等价**断言（0.8.9 · 审计 P1-2） |
| `dist-parity-check.js` | dist-parity-check.js —— 证明 dist 与源码"语义同一" |
| `do-dont-gate.py` | """do-dont-gate.py —— 每个组件都要有「反例」章，且反例不许指向不存在的东西。 |
| `doc-facts-gate.py` | doc-facts-gate.py — 文档事实门禁（任务 W4，2026-10-09 加固） |
| `doc-imports.js` | doc-imports.js — 文档里写的 import 路径，必须真的能解析 |
| `docs-site-gate.py` | docs-site-gate.py —— 文档站与根索引页的判据 |
| `drawer-check.js` | const _canary = require('./_canary.js'); |
| `dropdown-check.js` | const _canary = require('./_canary.js'); |
| `emit-check.js` | const { launch } = require('./browser.js'); |
| `engine-gate.js` | engine-gate.js — 浏览器引擎矩阵的**证据**门禁 |
| `entry-resolve.js` | entry-resolve.js — 消费者侧解析冒烟：入口**真的能被 Node 解析到文件** |
| `eol-gate.py` | eol-gate.py — 受版本控制的文本文件必须是 LF（D4 的**防守**，不只是搬运） |
| `error-ref-gate.py` | error-ref-gate.py — 代码里每个 E### 引用必须能在编号释义表里解析 |
| `es5-gate.py` | es5-gate.py — 库代码的语法必须是 ES5 |
| `example-esm-gate.js` | example-esm-gate.js — 接入样板必须真的能跑 |
| `fab-opaque-check.js` | const _canary = require('./_canary.js'); |
| `facts-gate.py` | facts-gate.py — 事实链门禁（G0-1） |
| `finance-example-ties.py` | finance-example-ties.py — 财务示例页的每一个数都必须能被读者自己加出来 |
| `fix-browser-import.py` | fix-browser-import.py — 把所有测试脚本改成走 browser.js（唯一入口） |
| `fix-start-here.py` | fix-start-here.py — 用**实测数据**重建 START-HERE.md 的组件表 |
| `focus-return-check.js` | const { launch } = require('./browser.js'); |
| `focus-ring-check.js` | const _canary = require('./_canary.js'); |
| `forced-colors-check.js` | forced-colors-check.js — Windows 高对比度下，信息还在不在 |
| `form-validation-check.js` | const _canary = require('./_canary.js'); |
| `framework-mount-smoke.js` | framework-mount-smoke.js — 真浏览器里实测 pure ESM + mount() + 英文文案包完整生命周期 |
| `gate-selfcheck-fixtures.py` | gate-selfcheck-fixtures.py — 门禁的反向控制（K9：Test the Tests） |
| `gate-selfcheck.py` | gate-selfcheck.py — 门禁运行器自身的门禁（检查项 J9） |
| `gate-verdict-gate.py` | gate-verdict-gate.py — 「门禁有没有判红路径」（0.8.9 新增） |
| `hardcode-gate.py` | hardcode-gate.py — 组件里不许硬编码颜色 |
| `heading-outline.js` | heading-outline.js —— 标题大纲取证（人工工具，不是门禁） |
| `hover-gate.py` | hover-gate.py — 检查 :hover 是否做了输入方式门控 |
| `html-check-gate.js` | html-check-gate.js — `ai check <page.html>` 这道产物的门禁，自己有没有牙 |
| `http-serve.py` | http-serve.py — 给门禁用的静态服务 |
| `hygiene.py` | hygiene.py — 工程卫生检查 |
| `hype-scan.py` | hype-scan.py — 自我标榜词检测 |
| `i18n-labels-gate.js` | i18n-labels-gate.js — 用户可见文案必须可覆盖（F2 / 0.26.0） |
| `icon-gate.py` | icon-gate.py — 图标规格检查 |
| `icons-anim-check.js` | icons-anim-check.js — 图标动效（CSS 路线）的专属契约（静态判据） |
| `icons-anim-reduced.js` | icons-anim-reduced.js — 图标动效 reduced-motion 真浏览器判据 |
| `icons-check.js` | icons-check.js — 静态图标资产（09-assets/icons）的运行时门禁（0.27.22） |
| `impact-report.py` | impact-report.py — 变更影响分析（Change Impact Analysis） |
| `input-check.js` | const _canary = require('./_canary.js'); |
| `invariant-gate.py` | invariant-gate.py — 守住 Invariant 层的边界，防止它被 Contract / Guidance 污染 |
| `keyboard-nav.js` | keyboard-nav.js — 键盘导航门禁（ N2） |
| `layer-tokens.py` | layer-tokens.py — 把 `tokens.css` 的颜色令牌拆成 L1 原始值 / L2 语义两层（D5） |
| `leak-clean.py` | leak-clean.py — 精确清洗敏感词（安全版） |
| `leak-scan.py` | leak-scan.py — 敏感信息扫描（扫本地工作区里 git 跟踪的文件） |
| `legacy-api-gate.py` | legacy-api-gate.py — 旧环境兼容门禁 |
| `license-gate.py` | license-gate.py — 版权与外部来源检查 |
| `lifecycle-gate.js` | lifecycle-gate.js — docs/FRAMEWORKS.md 里「卸载该调哪个」那张表，必须与源码一致 |
| `list-check.js` | const _canary = require('./_canary.js'); |
| `live-specimen.js` | live-specimen.js — 文档页活标本门禁 |
| `locale-gate.js` | locale-gate.js — 校验 locales/en.mjs 与 locales/en.js 的键集合与类型定义逐项一致 |
| `lockfile-source-gate.py` | lockfile-source-gate.py — `npm ci` 到底从哪台服务器下载依赖 |
| `make-tiersnippet.py` | make-tiersnippet.py — 从 tokens.css 生成精简档 专用令牌文件 |
| `maturity-gate.py` | maturity-gate.py — 组件成熟度阶梯门禁（M8） |
| `mcp-gate.js` | mcp-gate.js — 校验 zero-dep MCP Server (`node ai/cli.js mcp`) 的协议、能力声明 |
| `md-inline-gate.py` | md-inline-gate.py — md-render 生成的单文件页，内联样式必须等于**当前**源文件 |
| `md-links.py` | md-links.py — 文档里出现的**仓库路径必须存在** |
| `md-render.py` | md-render.py — 内容渲染管线（Markdown → 自包含 HTML） |
| `measure-gate.py` | measure-gate.py — 检查行长（measure）是否用了语言感知的令牌 |
| `metric-check.js` | metric-check.js — 指标块：等宽数字、单位分离、缺数不冒充 0 |
| `migrate-to-data-state.py` | migrate-to-data-state.py — 把 `is-*` 状态类迁移到 `data-state`（迁移脚本） |
| `model-viewer-contract.js` | const _canary = require('./_canary.js'); |
| `mojibake-check.py` | mojibake-check.py — 乱码（编码损坏）门禁 |
| `motion-concurrency.js` | motion-concurrency.js — 动效的三条硬判据（真浏览器） |
| `motion.py` | motion.py — 动效门禁 |
| `multi-browser-check.js` | multi-browser-check.js — 多浏览器内核门禁（ H3） |
| `mutation-leak-gate.py` | mutation-leak-gate.py — 变异串泄漏检测（0.8.9 · 从 P0-1 事故反推出来的门禁） |
| `nav-check.js` | const _canary = require('./_canary.js'); |
| `nav-drawer.js` | nav-drawer.js — 导航抽屉的行为门禁（移动端） |
| `network-policy-gate.js` | network-policy-gate.js — `--network-policy=strict` 的判据 |
| `no-data-gate.py` | no-data-gate.py — 无数据态必须是"一等状态"，不是空白 |
| `numeric-gate.py` | numeric-gate.py — 数字排印必须走统一机制 |
| `opener-path-check.js` | opener-path-check.js — 「打开一个浮层」的三条输入路径必须得到同一个结果 |
| `orphan-gate.py` | orphan-gate —— 05-audit/ 里不许有"没人跑"的脚本 |
| `outsider-audit.py` | outsider-audit.py — **外人视角**审查 GitHub 上的仓库 |
| `overlay-check.js` | const _canary = require('./_canary.js'); |
| `overlay-host-check.js` | overlay-host-check.js — 弹层对**宿主页面**的影响（回归门禁） |
| `overlay-host-reverse.py` | from _canary import assert_ours |
| `pack.py` | pack.py — 打一个可以直接用的发布包 |
| `pagination-check.js` | const _canary = require('./_canary.js'); |
| `pattern-behavior-check.js` | pattern-behavior-check.js — 组件级行为闭环（drawer / overlay） |
| `pdf-export-gate.js` | pdf-export-gate.js — 「HTML → PDF」这条路的判据 |
| `perf-gate.js` | puppeteer-core 改由 browser.js 统一持有 |
| `perf-gate.py` | perf-gate.py — 性能预算门禁（ H8） |
| `pkg-name-gate.py` | pkg-name-gate —— 包名一致性门禁 |
| `pkg-resolve-gate.py` | pkg-resolve-gate —— 发布物的**真实解析**门禁 |
| `pngdiff.py` | pngdiff.py — 零依赖的 PNG 解码 / 比对 / 写出 |
| `popover-check.js` | const _canary = require('./_canary.js'); |
| `presentation-gate.py` | presentation-gate.py — 呈现适配层的五条判据**真的会红** |
| `print-content-audit.js` | 内容完整性审计（print-content-audit）— 硬判据 |
| `print-gate.js` | print-gate.js — 打印产物判据（G1-04） |
| `print-pagination-cost.js` | 分页代价标定（print-pagination-cost）— 标定工具，不判红 |
| `print-policy-gate.js` | print-policy-gate — 打印契约的三向核对（契约 / 实现 / 运行时） |
| `progress-check.js` | const _canary = require('./_canary.js'); |
| `proper-noun-scan.py` | proper-noun-scan.py — 驼峰专有名词检测 |
| `prose-gate.py` | prose-gate.py — 页面可见文本的「成品度」判据 |
| `pure-mount-gate.mjs` | pure-mount-gate.mjs — 校验 pure/*.mjs 零全局污染 + runtime/mount.mjs 统一生命周期 |
| `purge-css-selftest.js` | purge-css-selftest.js — 证明「按用到生成」量具（purge-css.js）真的在读 DOM。 |
| `purge-css.js` | purge-css.js — 「按用到生成」出口（审计 P2-1） |
| `refs.py` | refs.py — 引用完整性门禁 |
| `rep-wide-channel.js` | rep-wide-channel.js — 「宽图 / 宽表通道」在**桌面宽度**下真的通吗 |
| `repo-hygiene.py` | repo-hygiene.py — 仓库卫生门禁（零内部想法） |
| `report-check.js` | const _canary = require('./_canary.js'); |
| `responsive-check.js` | responsive-check.js — 响应式门禁（ H4） |
| `reuse-check.py` | reuse-check.py — 复用风险检查 |
| `reveal-contract.js` | reveal-contract.js — reveal 组件的专属判据（静态，不开浏览器） |
| `rewrite-residue-gate.py` | rewrite-residue-gate.py — 抓「批量替换脚本留下的拼接痕迹」 |
| `roving-check.js` | const { launch } = require('./browser.js'); |
| `rtl-check.js` | rtl-check.js — RTL 双向布局门禁（ N1） |
| `rtl-fix.py` | rtl-fix.py — 把物理方向属性批量改成逻辑属性（ I6） |
| `rtl-geometry-gate.js` | rtl-geometry-gate.js — 「逻辑属性定位 + 物理位移」必须成对写 RTL 覆盖 |
| `rtl-render.js` | rtl-render.js — RTL 的真实渲染判据 |
| `run-gates-parity.js` | run-gates-parity.js — 两个运行器必须跑**同一批**门禁 |
| `safe-listen.js` | safe-listen.js —— 起本地服务时避开 Chrome 的禁用端口 |
| `scientific-plot-check.js` | const _canary = require('./_canary.js'); |
| `scrollbar-check.js` | const _canary = require('./_canary.js'); |
| `select-check.js` | const _canary = require('./_canary.js'); |
| `selftest-all.py` | selftest-all.py — 把所有门禁的反向控制**一次性跑一遍** |
| `selftest.py` | selftest.py — 在真实浏览器里点一点，看结果 |
| `separator-check.js` | const _canary = require('./_canary.js'); |
| `serve.py` | serve.py — 一键起本地静态服务器来看 demo |
| `shell-gate.py` | shell-gate.py — 页面骨架门禁（禁止页面重抄骨架） |
| `shot-path.py` | shot-path.py — 截图必须落在**库内**，不许落 Temp |
| `shot-verdict-check.js` | shot-verdict-check.js — ai shot verdict 的**集成反向控制**（真浏览器） |
| `skeleton-check.js` | const _canary = require('./_canary.js'); |
| `skeleton-lever-check.js` | skeleton-lever-check.js — 「一根全局杠杆，真能牵动所有页面」的可证伪检查 |
| `sparkline-contract.js` | const _canary = require('./_canary.js'); |
| `split-tokens.py` | split-tokens.py — 把 `tokens.css` 切成「变量层」与「底座层」，并守住"没有第三类" |
| `states-check.js` | const _canary = require('./_canary.js'); |
| `states.py` | states.py — 状态矩阵门禁 |
| `states_exempt.py` | states_exempt.py — 「本文件不适用哪些状态」的声明机制 |
| `struct-deps.sh` | struct-deps.sh — 改 HTML 结构之前先跑这个 |
| `switch-contract.js` | const _canary = require('./_canary.js'); |
| `switch-geometry.js` | const path = require('path'); |
| `switch.py` | switch.py — 状态切换门禁 |
| `table-check.js` | const _canary = require('./_canary.js'); |
| `tabs-contract.js` | const _canary = require('./_canary.js'); |
| `tag-balance.py` | tag-balance.py — HTML 标签是否配平 |
| `tap-highlight-check.js` | 🔴 0.27.21：-webkit-tap-highlight-color 是 WebKit 专有属性， |
| `tap-target.js` | puppeteer-core 改由 browser.js 统一持有 |
| `terms.py` | terms.py — 敏感词表（单一来源） |
| `theme-css-gate.js` | theme-css-gate.js — 在**真浏览器**里验证：暗色是不是真的不再依赖 JS |
| `theme-scope-gate.js` | theme-scope-gate.js — 真浏览器验证**容器级**主题作用域 |
| `theme-sync.py` | theme-sync.py — 明暗配色的**唯一真值**同步门禁 |
| `tierA-gate.py` | tierA-gate.py — 精简档 单文件的硬约束 |
| `timeline-check.js` | timeline-check.js — 时间轴：几何契约 / 语义契约 / 反向控制 |
| `token-audience-gate.py` | token-audience-gate.py — 令牌受众登记 + 孤儿令牌门禁（M4） |
| `token-parse-gate.py` | token-parse-gate.py — 令牌层的**解析正确性**门禁 |
| `token-resolved-gate.js` | token-resolved-gate.js — 令牌「解析值」门禁：暗色是不是**真的**生效了（总 I-7 补丁） |
| `token-tree-gate.py` | token-tree-gate.py — 第二种令牌导出的正确性门禁（M5） |
| `tooltip-check.js` | const _canary = require('./_canary.js'); |
| `tree-check.js` | const _canary = require('./_canary.js'); |
| `tsc-gate.py` | tsc-gate.py — TypeScript 契约门禁 |
| `typeahead-check.js` | const { launch } = require('./browser.js'); |
| `types-globals-gate.py` | types-globals-gate.py — 源码挂到 window 的全局，类型里必须有（E297） |
| `upload-check.js` | upload-check.js — 文件上传：真值方向、两条入口的校验一致性、强制色边界 |
| `vendor-gate.js` | vendor-gate.js — `ai add` / `ai upgrade`：「取用通道」自己有没有牙 |
| `viewport.py` | viewport.py — 响应式静态门禁（零负载版） |
| `visual-coverage-gate.py` | visual-coverage-gate.py — 受管页面必须真的被视觉门禁覆盖 |
| `visual-stamp-gate.py` | visual-stamp-gate.py — 基线必须录在当前代码上（指纹过期即红） |
| `wiring-check.py` | wiring-check.py — 组件"接线"检查：属性用了，配套的类名 / 脚本有没有？ |
| `workflow-gate.js` | workflow-gate.js — CI 工作流配置的门禁 |
| `xss-sink-gate.py` | xss-sink-gate.py — 每一个 HTML 注入点都必须**说得清它装的是什么** |
| `zero-dep-gate.py` | zero-dep-gate.py — 「零第三方运行时依赖」承诺的机器守护 |
| `zoom-reflow.js` | zoom-reflow.js — 缩放 / 重排 / 焦点被遮挡 |
