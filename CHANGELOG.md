# Changelog

本文件记录本库每个版本的变化。格式遵循
[Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。

## 版本号约定

本库的版本按**语义化版本**（`主.次.修`）：

- **主版本**：令牌或定义**不兼容**变更（下游必须改代码）
- **次版本**：新增组件 / 新增能力（下游不改代码也能升级）
- **修订号**：修 bug、修文案（下游无需任何改动）

> **关于条目里的 `E123` 这类编号**：它是代码注释里的缺陷编号，释义在源码仓的
> `docs/ERRORS-INDEX.md`（不随包分发）。从 0.27.0 起，本文件只描述
> **改了什么、影响谁**，不再引用编号。

## [Unreleased]

## [0.29.3] - 2026-12-13

### Fixed — 对齐 Linux 视觉基线戳、补齐中英文 README 与 0.29 类型正反例

- **对齐 Linux 视觉基线戳（修复 `0.29.2` 在 Linux CI 上 `visual-stamp` 过期阻塞发布）**：合并 `baseline/linux-49009352187` 录制的新 Linux 三套基线戳，使 `_baseline-linux*` 与 `_baseline-win32*` 共享同一渲染指纹 `fb2680f8788fc24b`。
- **中英文 README 补齐 0.29 接入说明**：`README.md` 与 `README.zh-CN.md` 补充 `agentcss/layered/*`、`agentcss/pure`、`agentcss/mount`、`agentcss/locales/en` 与 `npx agentcss mcp` 配置片段。
- **扩展 TypeScript 契约测试**：`type-tests/positive.ts` 补齐 `Accordion.destroy()`、`Tabs.destroy()` 以及 `agentcss/pure` / `agentcss/mount` / `agentcss/locales/en` 正例；`type-tests/negative.ts` 与 `05-audit/tsc-gate.py` 补齐 `mount('not-a-component', root)` 反例断言。
- **修正两道门禁自身的判据（不影响发布物）**：`pkg-name` 原要求 `paths` 键与 import 说明符**恰好等于**裸包名，把 `exports` 里公开存在的子路径（`agentcss/pure`、`agentcss/mount`、`agentcss/locales/en`——正是用户真会写的 import）判成"另一个包名"，共 10 处误报；现放宽为「裸包名或其子路径」，并保留「必须存在裸包名映射」这条锚，反向控制新增 3 个变异体。`run-gates-parity` 原用当前 `MODE` 取权威清单、却用 `--full` 取对侧清单，在 `fast` 档下恒定差 135 条（154 vs 289）、与被测代码无关地必红；现给权威侧钉住 `MODE=full`。

---

## [0.29.2] - 2026-12-11

### Fixed — `scaffold` 与 `pitfalls` 警告进入 JSON/MCP，新增 `--inline` 自包含模式

- **`scaffold` 的 `cli-package` 降级警告现在会进入 `--json` 与 MCP 返回**：此前在没有 `node_modules/agentcss` 的目录中生成页面时，`⚠️` 提示只写在非 JSON 文本输出里，导致 CLI `--json` 与远程 MCP 模型只看到 `ok: true` + 未解释的 `cssPrefixSource: "cli-package"`，静态服务预览时 5 个样式表全部 404。现在 `--json` 与 `agentcss_scaffold` 统一返回结构化 `warnings: [{ kind: "non-distributable-css", cssPrefixSource, message }]`。
- **新增 `scaffold --inline`（MCP `agentcss_scaffold` 同步暴露 `inline: true`）**：直接将 `dist/` 压缩版 5 份样式表内联进 `<style data-from="…">`，生成的单文件在 `file://` 与任意静态 HTTP 预览服务下均零 404，且通过 `ai check --strict`；与 `--css-prefix` 互斥（同时传报退出码 2）。
- **`pitfalls --json` 缺文件警告结构化回传 + MCP `stderr` 兜底不丢**：当某份 `ai/pitfalls*.json` 不可读时，警告同步写入 JSON 的 `warnings` 字段；同时 [ai/mcp.js](ai/mcp.js) 在 `stdout` 与 `stderr` 同时非空时追加一条 `content` 文本块承载 `cli-stderr` 警告，防止未来任何子命令的 `stderr` 警告在 MCP 通道静默丢失。
- **类型与文档校准**：`types/index.d.ts` 为 `TabsInstance` / `AccordionInstance` 补齐 `destroy(): void;` 声明（对齐 0.29.1 运行时实现）；`docs/ARCHITECTURE.md` 门禁总数同步为 289。

---

## [0.29.1] - 2026-12-11

> **编号说明**：本节改动在源码注释里按修订号递增记为 **0.29.1**。
> 若最终决定并入 0.29.0 重打标签，必须把源码注释里的 `0.29.1` 一并改成 `0.29.0`
> —— 注释与本节对不上，比不做更糟（本仓已经吃过一次"注释给出走不通的顺序"的亏）。

### Fixed — `mount()` / `destroy()` 的生命周期原本并不成立

这一批不是文档问题，是**库的真缺陷**，而且全都不报错：`destroy()` 返回 `undefined`，
调用方看起来一切正常，只是东西没被清掉。

- **`Tabs` / `Accordion` 没有 `destroy()`**：两者的实例方法表里都没有它，于是
  `mount('tabs' | 'accordion', el).destroy()` 走的是 `typeof instance.destroy === 'function'`
  的假分支 ⇒ teardown 空转。实测：`tabs` 每 mount 一次在 `tabs__list`（**仍在文档里**的节点）
  上留下 keydown×2 + click×1；`accordion` 留下 click×1。它们从未被摘，所以不是"延迟清理"，
  是永久残留。补上 `destroy()` 后两处归零。
- **`Popover.destroy()` 会把调用方的触发器从文档里删掉**：`attach()` 为了定位箭头，把
  触发器**移动**进了自己新建的 `.popover-anchor`；`destroy()` 却直接 `anchor.remove()`。
  实测：`destroy()` 之后 `document.getElementById('popBtn')` 返回 `null` —— 按钮没了。
  现在先拆 anchor 再把触发器放回原位。
- **`Toc` 的三个 window 监听永不摘除**：`Toc.init()` 返回的是**清理函数**
  （`function () { removeEventListener × 3 }`），而 `mount` 的 `init` 分支只认
  `instance.destroy` ⇒ 函数上没有这个属性 ⇒ teardown 空转。实测 window 上常驻
  `scroll` / `resize` / `hashchange`。`init` 分支现在兼容函数返回。
- **`mount('toc', el, opts)` 会把 `opts` 整包丢弃**：`Toc.init(opts)` 没有 `el` 形参，
  原实现把 `el` 塞进 opts 位 ⇒ 调用方传的 `{ links, sections }` 静默失效
  （默认选择器恰好有命中，所以"看起来是好的"）。新增 `init-opts` 模式。
- **`mount('tooltip', el)` 什么都没挂上**：`Tooltip.attach(el, text, place)` 的第二个形参是
  **文案字符串**，而 `mount` 直传 opts 包 ⇒ `mount('tooltip', el)` 得到 `undefined` 直接
  return；`mount('tooltip', el, { text })` 得到对象 ⇒ 气泡显示 `[object Object]`。现在统一收口。
- **toast 的 live region 建了永不摘**：`document.body.appendChild(region)` 一次之后没有任何
  代码移除它 ⇒ `mount('overlay-toast').destroy()` 之后 body 上永久多一个空的
  `.toast-region`。末条 toast 退场时一起摘（下次调用会自动补回来）。
- **`flDismissable` 的 document 监听在 destroy 之后仍挂着**：核的 `shared.bound` 一旦置真
  就永不复位，`destroy()` 只从栈里摘记录、不摘监听。于是"库已经没有任何弹层了，却仍在
  每个点击的捕获阶段拦一道"。现在栈空即摘、并复位 `bound`（不复位会让**下一次**挂弹层
  收不到 outside 点击 —— 那比泄漏更糟）。
- **构造器自己打幂等标记**：`Tabs` / `Accordion` 的"同一 root 只允许一个实例"守卫原先只在
  自动初始化里成立（`init()` 在构造**之后**赋值），`new Tabs(el)` / `mount('tabs', el)`
  这条路上守卫恒为假。既然注释写的是"只允许一个实例"，就由构造函数自己兑现。

### Fixed — 门禁自己不成立（假绿，比红更贵）

- **`fw-mount` 从不检查 `destroy()` 到底清了什么**：原判据只有"无 pageerror / 无全局泄漏 /
  `@layer` 生效 / 文案正确"四条，**"调用不抛错"被当成了"清理成功"**。上面那一整批缺陷
  因此全是绿的。重写后每个用例判三件事：①**真的绑上了**（挂载后监听净增 ≥ N 或真多出节点，
  防"夹具没绑上 ⇒ 零残留 ⇒ 假绿"）；②卸载后 document/window/body/仍在文档中的节点上的监听、
  未清定时器、body/documentElement 子节点、body 的 class 与 style 逐项归零；③销毁后重挂
  能绑上**同样数量**的监听。读数一律在**摘掉夹具之前**取（提前摘会把自己拆卸算成清理）。
- **`fw-mount-rev` 的反向控制是空的**：它把**手搓的报告对象**喂给比较器 —— 能证明"比较器会报错"，
  证明不了"量具在量"。现在起真浏览器、把 `runtime/mount.mjs` 的 `teardown()` 抹掉再跑同一套量具：
  变异 A（抹整行）必须让 5 个组件变红；变异 B（只抹 `case 'construct'`）必须让 tabs/accordion 红
  而 select 保持绿 —— 后者证明报错是**按组件**分的，不是一个"反正红了"的全局开关。
  两处变异都会先断言"替换确实改动了文本"，改不动就当场失败（否则反向控制会退化成"什么都没变异，
  然后很自然地绿了"）。因为要真起浏览器，`fw-mount-rev` 的层级从 `@static` 改为 `@component`。
- **`locale-gate` 只比键与 `typeof`、不比文案值**：`en.mjs` 与 `en.js` 是**两条真实通路**
  （ESM 使用者读前者，`<script>` 使用者读后者），两份文案可以不同而双双全绿。现在逐项比字符串，
  函数则用一组探针参数**实际调用后比返回值**（不比 `toString()`：ES5 与 ES6 源码形态天然不同）。
- **`assert-no-cred.sh` 查不出 URL 形态的凭据**：原判据只有 `credential.*` 与 `http.*.extraheader`，
  于是 `remote.origin.url = https://user:TOKEN@host/repo.git` 完全查不出来 —— 那是"clone 带 token 的
  URL 后忘了改"这种最常见的残留。新增 `remote.*.url`（秘密在**值**里）与 `url.*.insteadOf`
  （秘密在**键名**里，值反而是干净的）两类，且**不能只按键名判**：`remote.origin.url` 在每个仓库
  都存在，只按键名会恒红。打印键名前一律抹掉 userinfo。
- **`check-all.sh --list-names` 数不出正确条数**：`| wc -l` 得到 295，真实门禁是 289，差的 6 行是横幅
  与空行。设计上写了"横幅不参与解析"，所以 parity 没被骗，但任何用 `wc -l` 数门禁的人会被骗。
  现在清单走 fd3、其余输出走 stderr，`| wc -l` 就是 289。
- **`_common.scannable_files` 的兜底视野多一个文件**：`git worktree` 里的 `.git` 是**文件**
  （含一条本机绝对路径），而 `walk_filtered` 只剪**目录**。于是兜底视野 1216、git 视野 1215，
  差的正是 `.git` —— 内容门禁去读它会读到绝对路径。现在兜底也过 `is_artifact`，两侧都是 1215。
- **`proper-noun-scan.py` 白名单漏了 `PureSelect`**：0.29.0 打 tag 的那个提交因此过不了自己的门禁
  （扫描器把消费端示例里的导入别名当成项目私有命名）。这是"工具的那个已知问题"必须被证伪的反例。
- **`gate-verdict-gate.py` 的剥源码器把「正则字面量」当字符串**：它只看 `"` `'` `` ` `` 三种起点，
  于是 `/^\s*run\s+"([^"]+)"\s+(.*)$/` 这一行里的 `"` 被当成**字符串开头**，
  一路吃到下一处 `"` —— 实测把 `run-gates.mjs` 从 **15502 字符剥成 3093 字符**，
  `process.exit` 残留 **0 次**。后果不是漏一道，而是三道一起错：`run-gates-rev` 被判成
  「不可能失败」（它其实会 `exit 1`），于是 `gate-verdict` 红在一道**有牙**的门禁上。
  现在状态机按前一个有意义 token 区分「正则起点」与「除号」，并新增自检 ⑩⑪ 用**真的坏输入**
  盯住它（反引号写在正则里 ⇒ 旧剥离器会把整份夹具吃成 `const q = /""`）。
  顺带删掉 `lifecycle-gate.js` 里那条"把引号写成 `\x27 \x22` 躲开检测器"的约定 ——
  **绕开量具的洞不是正确做法**，洞在原地时谁也不知道下一个踩进去的是哪个文件。
- **`lifecycle-gate.js` 的判据绑在过期事实上**：起草时「Tabs / Accordion 没有公开 destroy」为真，
  于是它断言"Tabs 没有公开 destroy"。补上 `destroy()` 之后同一条断言从"守一致性"变成
  "守过期的记忆"，红得没错 —— 该改的是文档与判据。现在 `①b`（说没有的必须真没有）与
  `①c`（构造形态的 destroy 必须挂在**原型**上，不能是内联核的对象成员）双向对称，
  并新增 `⑥` 覆盖判据：文档四类分类必须认领源码里**每一个**组件，漏一个也红
  （只判"一致"不判"覆盖"时，整行删掉某个组件反而全绿）。
- **`facts` / `FRAMEWORKS` 里「全部 21 个组件 / 约 199 KB」两个数都是错的**：真值 **18 / 188.9 KB**
  （`pure/index.mjs` + 18 个依赖 = 19 文件 / 193395 B）。错因是这两个数**手抄**。
  现在 `mount` 能挂几个组件由 `runtime/mount.mjs` 的 `REGISTRY` **现算**（`_facts._mountable_count`，
  两个独立计数交叉核对，不等就抛错），体积不再写进正文，统一指向生成物 `dist/COSTS.md`。
  `CHANGELOG` 的 `个组件` 出现 84 次，所以声明形态**锚在这句话的后续词上** ——
  用通用形态登记会把 83 处历史数字判成"写错了"。

### 账本 / 基线（重录都带证据，不是"盖过去"）

- **`size-baseline` 重录**：gzip 426.1 → **434.8 KB**（+2.03%，总量允许 21.3 KB）、
  原始 1069.9 → **1087.5 KB**。8 个单文件超 1 KB 门限，逐文件拆开看增量构成：
  `popover` raw +2876（代码 781 / 注释 2095）、`tabs` +2641（644 / 1997）、
  `overlay` +2130（402 / 1728）、其余 5 个统一 +1287（264 / 1023 —— 同一段 `flDismissable`
  的核被内联进 5 个组件）。**代码增量就是修复本体，注释增量是"为什么这么做"**，
  后者不进 `dist/`（构建时剥注释）。
- **视觉基线重录**：三套基线录于 `74d50bb`，此后两个提交已让渲染指纹过期
  （`a659209` → `fb2680f`）。按门禁要求重录前先证明"没有盖掉视觉变化"：
  重录前后 **116 / 116 张逐字节相同**（浅色 50 / 暗色 50 / RTL 16），
  `_stamp.json` 是唯一变化的文件。
- **`START-HERE.md` 组件表重建**（42 个组件）：表里的"必需 KB"是源码 gzip 实测值，
  随本轮 JS 增长自动重算，不是手抄。
- **`dist/COSTS.md` 重算**：`tokens` 源码版 gzip 24.8 → **25.0 KB**（该文件由脚本生成，
  数字必须能被同一脚本复算）。

### Fixed — MCP Server 的能力边界（调用者是远程模型，不是本机用户）

- `agentcss_shot` / `agentcss_pdf` 现在**恒加** `--network-policy=strict`（原来默认 `off`：
  一个远程模型可以借此抓内网/环回地址并把响应落盘）。
- 文件路径默认限定在工作目录与系统临时目录（`AGENTCSS_MCP_ALLOW_ANY_PATH=1` 可显式放开），
  参数不允许以 `-` 开头（原来可以借 `--out=...`、`--to=...` 走私 CLI 开关）。
- 每个工具声明 `title` / `readOnlyHint` / `destructiveHint` / `openWorldHint`；每次调用有超时
  上限；`initialize` 回声客户端受支持的协议版本（而不是硬写一个）。
- 错误文本不再回显文件片段（原来 `readJSON` 失败会把文件内容前若干字符贴进错误消息）。

### Changed

- **benchmark 三个驱动统一到 `benchmark/_guard.mjs`**：出网强制 https（http 只在环回上放行，
  否则 `Authorization: Bearer <key>` 会明文发出），上游错误体截断 400 字并抹掉密钥/Bearer/
  `authorization` 字段（原来整包原样进 `summary.error`，会被打印并写进 results JSON）。
- `llms.txt` 删掉与实测相反的 "no network" 说法，改为如实描述 MCP Server 自己强制的边界。

## [0.29.0] - 2026-12-10

### Added — 现代前端接入、零依赖 MCP Server 与跨平台工程体验

- **可选 `@layer` 隔离导出（`agentcss/layered/*`）**：新增 `05-audit/build-layered.py` 从 `dist/` 生成 `layered/` 产物，统一包裹在 `@layer agentcss.tokens, agentcss.base, agentcss.components;` 中，接入 Tailwind / Bootstrap 等宿主样式时不再需要 `!important` 覆盖；默认 `dist/` 与源码保持逐字节不变（老旧 WebView 零影响）。配套 `layered` / `layered-rev` 门禁。
- **纯净 ESM 入口（`agentcss/pure/*`）**：新增 `05-audit/gen-pure-esm.py` 直接基于去注释的 `dist/` 生成 `pure/*.mjs` 与 `pure/index.mjs`，通过隔离 Proxy 承接导出，导入后不在 `window` / `globalThis` 上新增任何全局键，并支持按需 tree-shaking；原 `agentcss/esm/*` 入口保持不变。配套 `pure-esm` / `pure-esm-rev` 门禁。
- **统一生命周期包装（`agentcss/mount`）**：新增 `runtime/mount.mjs`（含 `runtime/mount.d.ts`），将 `create` / `construct` / `attach` / `init` / `reveal` / `open` 等接入形态统一为 `mount(name, el, opts) → { instance, destroy }`，其中 `destroy()` 保证幂等，并自动合并通过 `setLocale()` 设置的全局文案。配套 `pure-mount` / `pure-mount-rev` 与真浏览器实测门禁 `fw-mount` / `fw-mount-rev`。
  三条边界必须知道（否则会踩坑）：
  - **整包，不是按需**：`mount` 从 `pure/index.mjs` 取组件，会把 `mount()` 支持的全部 18 个组件一起带进构建产物（只想要 `select` 就用 `agentcss/pure/select`，1 个模块；逐模块体积见 `dist/COSTS.md`）。
  - **同一 `root` 只允许一个实例，且不可嵌套**：组件构造器在 `root` 上打 `xxxInstance` 标记，重复 `mount` 会拿回同一个实例（不会叠加监听）；已挂载的元素上再挂同组件不会生效。
  - **`instance` 可能是 `undefined`**：`drawer` / `overlay-*` / `reveal` / `toc` 这几类没有"实例对象"概念，`instance` 是 `null` 或清理函数；**只依赖 `destroy()`**，不要读 `instance` 的字段。`tooltip` 的第二个参数是**文案字符串**（`mount('tooltip', el, '提示文字')`），不是 opts 包。
- **内置英文文案包（`agentcss/locales/en`）**：新增 `locales/en.mjs`、`locales/en.js` 与 `locales/en.d.ts`，提供覆盖全部 12 个组件文案段的英文 `en` 预设及 `setLocale` / `getLocale`；默认行为仍为中文，不传参逐字不变。配套 `locale` / `locale-rev` 门禁验证与类型定义逐键同步。
- **零依赖 stdio MCP Server（`npx agentcss mcp`）**：新增 `ai/mcp.js`，基于 Node 标准库实现 JSON-RPC 2.0 stdio MCP 服务，将 `components` / `pitfalls` / `tokens` / `icons` / `scaffold` / `check` / `validate` / `add` / `upgrade` / `shot` / `pdf` 暴露为标准 MCP Tools（11 个），直接复用 `ai/cli.js --json` 内核与 0–6 退出码语义，Cursor / Claude Code / Antigravity 即插即用。配套 `mcp` / `mcp-rev` 门禁。
- **跨平台 Node 门禁调度器与审计索引**：新增 `05-audit/run-gates.mjs`（`npm run gate:win` / `npm run gate:win:fast`）直接解析 `check-all.sh` 并在 Windows 原生运行，缺依赖时明确标为 `NOJUDGE`（退出码 3）；新增 `05-audit/gen-audit-index.py` 自动生成 `05-audit/INDEX.md` 分类索引。
- **通用 OpenAI 兼容 Benchmark 驱动**：新增 `benchmark/openai-driver.mjs`（支持 `--model` / `--base-url` / `--api-key-env` / `--attempts` / `--dry-run`，使用 `os.tmpdir()` 跨平台）。**这是开发期内部工具，不随 npm 包分发**（`package.json` 的 `files` 不含 `benchmark/`）——用它是维护者自己评模型的手段，不是使用者需要的能力。同目录 DeepSeek 驱动同理。

### Fixed — 文档与类型注释漂移校准

- 校准 `docs/ARCHITECTURE.md` 的基础件与资产数量（primitives 17→18、assets 4→5）、`types/index.d.ts` 中关于组件 `destroy()` 能力的过时注释，以及 `benchmark/README.md` 与当前多记录状态冲突的旧说明；`docs/FRAMEWORKS.md` 补充 `agentcss/mount`、`agentcss/pure/*`、`agentcss/layered/*` 与 `agentcss/locales/en` 接入方式及真浏览器实测说明。

### Docs — 发版顺序的记录订正（注释曾给出一个走不通的顺序）

- `05-audit/release-run.sh` 原来写「等 dispatch 全绿再打 tag」。这句是错的：
  `release-gate` 的 `[10] tag 锚点` 要求 tag 已存在，而 dispatch 的 `quick`
  job 也跑 `[10]` ⇒ **打 tag 之前那次 dispatch 必然红**，preflight 永远拿不到
  全绿。真实可执行的顺序已写进文件头 —— dispatch 拿矩阵证据 → 打 tag →
  重跑 dispatch → 重跑 release；0.28.3 按此走通，全程未改任何判据。
  彻底去掉这个环需要给 `check-all` 加「待发版」通道，而那是真实的放行口子
  （bump 了不打 tag 就没人报警），需单独决策，本轮不做。

---

## [0.28.3] - 2026-12-04

### Fixed — 复审发现的 6 处「判据在该红时不红」

- **`ai add` / `ai upgrade` 会静默覆盖你改过的 `index.css` / `index.js`**：
  锁文件（schema 2）现在也记录生成物的 sha256；被改过就默认拒绝，`--force` 才覆盖。
  旧锁（schema 1）用「锁里的文件清单重建」判断，不会让 0.28.2 的用户误撞冲突。
- **`strip_media` 不识别字符串**：`content: "@media print {"` 会让它删掉文件后半截
  （实测 59 字节）；`content: "/*"` 会让真正的 `@media print` 删不掉（纸面墨阶重新
  混进屏幕对比度）。现在注释与字符串一起遮蔽 —— 104 个真实 CSS 上新旧输出逐字节相同。
- **`a11y` 把空白 `aria-label` 与死引用当成名字**：`aria-label=" "` 与
  `aria-labelledby="不存在的id"` 不再算可访问名；`aria-hidden` 子树里的文字也不算。
  仍然不是完整的 Accessible Name 计算 —— 运行时权威是 AX 树。
- **`record-baseline` 的 light / dark 选项必然失败**：`--dir` 只接受 ltr/rtl，
  这两个手动入口一直退出码 2（默认走 all，所以 CI 一直绿）。映射收敛到
  `05-audit/baseline-set.py`，并新增门禁对每个选项跑一次 `--list` 验参数契约。
- **`leak-scan` 把 shell 的变量展开判成未替换占位符**：占位符判据不再对代码文件
  （.js / .ts / .sh / .yml …）生效，散文与模板照旧 —— 正例仍然必须红。
- **`ai add --to` 里的符号链接能把文件写到目录之外**：现在对每个目标父目录做
  realpath 包含性检查，命中即拒绝（退出码 2）。

### Changed — 基线戳不再记 `sets`（只写不读，且会自相矛盾）

- `10-review/shots/_baseline-*/_stamp.json` 去掉 `sets` 字段。它记的是
  「本次录制覆盖了哪几套」，而戳是**按目录**存的：`--scheme light` 只重写
  `_baseline-linux` 那一份，于是同一批基线里三份戳对同一件事给出两种说法
  （实测 run 47301384668：light 那份说 `["light"]`，同刻未改动的 dark / rtl
  仍说 `["light","rtl","dark"]`）。全仓没有任何地方读它 —— 唯一读戳的
  `visual-stamp-gate.py` 只看 `fingerprint` / `head`。只写不读、还会自相矛盾
  ⇒ 删掉。某目录装的是哪一套，看目录名即可（`-dark` / `-rtl` / 无后缀=light）。
- `fingerprint` / `pages` / `head` 三个字段一字未动，像素与判据都不受影响。

### Security — CI 凭据不再落盘

- `record-baseline` 的 checkout 加 `persist-credentials: false`，工作流级权限降到
  `contents: read`（write 只给那一个 job）；写权限 token 只在推送步以 env 出现，
  用临时 `credential.helper`，用完立刻拆除并**断言** `.git/config` 已清空。
- **那个「断言」自己也曾是泄漏点**：它用 `git config --get-regexp` 并回显整行，
  而 `http.<url>.extraheader` 的值就是 base64 的 `AUTHORIZATION: …` —— 于是
  「发现凭据」这个动作会把凭据写进 Actions 日志，而日志对仓库协作者可读、
  长期留存。现在只输出**键名**（`--name-only`），键名里的 URL 不是秘密。
  同时修掉一个假绿：原来的 `|| true` 把「无匹配」与「读不了配置」混成一种，
  非仓库目录里什么都没查也打印 OK；现在后者退出 2。
  断言收敛到 `05-audit/assert-no-cred.sh` 一份，新增 `cred-log` 门禁（含 `-rev`）：
  造一份带哨兵的 `.git/config` **真跑一遍**，断言输出里不含该值，再用旧写法
  做反向控制证明这条判据有区分度。（静态发现，本轮没有实际发生过泄漏。）

---

## [0.28.2] - 2026-12-04

> ⚠️ **版本策略例外（已记账）**：按本文件的约定，新增组件 / 新增能力属于**次版本**，
> 而 0.28.2 同时带了 `alert`、`ai add` / `ai upgrade`、框架接入文档。
> 已经发布，不回滚、不改写历史；**下一次带新能力的发布用 0.29.0**，
> 不再把这条约定模糊掉。

### Added — `alert`（页内提示条）

- **新组件 `02-primitives/alert`**：承载「读者不看会做错事、又要留在页面上」的信息
  （此前每个使用者各画一条彩色横幅，四种颜色、四套间距）。四种语义（info / success / warning / danger），
  **淡底 + 字形 + 标题**，不只靠颜色（WCAG 1.4.1）：四种字形互不相同（i · ✓ · ! · ×），标题一定存在。
  字形用语义色直接画在淡底上，不衬实心色块（白字压饱和色，暗色下会掉到 2.72:1）。
  对比度实测全部 ≥ 4.5（真实用法里最低 4.82 · danger 浅色）。
- **不做**：关闭按钮（能关的归 toast / dialog）、自带 ARIA live（页面加载时就在的 alert 不该被念出来，
  动态插入的由使用者按场景加 `role`）、sticky / fixed、**侧边竖条**——本库的政策是不做竖条
  （`admission` 门禁的「竖条」判据），起草时加过一根，被这道门禁当场拦下，已删。
- 专属门禁 `alert-check.js`（9 条专属判据，含「CSS 没有物理方向属性」「没有 :hover / cursor / transition」
  「静态 alert 不带 live 角色」）；三条变异验证（注入 `margin-left` / `:hover` / `cursor`）都会红。
- 登记点：meta · printPolicy（keep-together）· a11y 树快照 · 视觉基线（浅 / 暗 / RTL，RTL 命中收录规则 b）·
  打印标本 · 体积基线 · 文档站 · START-HERE 组件表。
- **体积预算：走了第 1 次授予**（`05-audit/budget.json` 的 `grants[]` 已记账）。储备在 0.28.1 时已被既有增长用尽
  （总量比工作上限只低约 1.3 KB），所以新增任何一个组件都会越线，不是 alert 一家吃光的；
  授予后总量 153.5 KB / 工作上限 163.5 KB / 天花板 172.0 KB（还剩约 18.5 KB ≈ 7 个中等组件）。**三次授予用完后只能删。**
- ⚠️ **Linux 视觉基线已录**（`record-baseline` run 47276795669，含此前缺失的 `02-primitives_alert`，三套 50/50/16 与 win32 对齐）；
  **Linux 打印基线同一次捕获也录了，复核后才接收**：差异只有两组 run 数（`root-index` 1546→1611、
  `guide-index` 2119→2192），其余 8 个采样页一字未动，页数一个没变。同一提交在 win32 上是
  734→750 / 1077→1097 —— 方向与页面完全一致、幅度随平台字体粒度不同，对应 `alert` 加进 index 的那一条
  （可见 69 字）。分组快照（`pagination` 退出「横向溢出」、`alert` 进入「必然分页」）与 win32 在 `ab79409`
  记的逐项相同；该快照只作记录，判据（⑥⑦）读的是当次实测，不从基线读。

### Fixed — `tooltip` 的 Hoverable 判据不再依赖 CI 延迟

- 旧写法 `mouseleave` → `sleep(40ms)` → CDP 往返 → `mouse.move`（又一次往返），把往返延迟也算进了产品 80ms 宽限，
  慢 runner 上气泡**按设计**收起，nightly 假红（2026-11-25）。现在 `mouseleave` 与进入气泡的 `mouseenter`
  在同一个 JS 任务里同步派发；另加「离开的同一刻气泡仍开」与「触发器与气泡间隙 ≤ 2px」两条断言。
  变异验证：把 `onMouseLeave` 改回同步收（旧实现）⇒ 门禁红。

### Changed — 口径与记录

- README 的「不是 UI kit —— 不做 calendar / upload」与事实矛盾（`upload` 是 stable 组件、`date-range` 也在）。
  改为「不是大而全的 UI kit」，并如实列出边界：无完整日历、无富文本、无虚拟滚动数据表格、图表只有三种，
  `upload` 是有意做小的表单级控件。
- `docs/CI-COMPONENT-TRIAGE.md` 新增 11-24 ~ 11-29 夜间红因台账。视觉尺寸漂移一条在 2026-12 复盘后**已定性**：
  不是字体包版本漂移（基线录制与 4 次夜间共 5 个 run，镜像 / 字体包版本 / fc-list 条数完全相同），
  而是**基线那一次捕获偏高** —— 6288 在基线一侧、6266 在后续 4 次夜间一侧，现在共 6 次独立捕获一致为 6266。
  仍未定性的是「那一次为什么偏高」：没有当时的浏览器版本与会话条件，不猜。
- `CONTRIBUTING.md` 增加「在 Windows 上跑门禁」两个环境坑（精简版 bash 缺 coreutils；GBK 控制台下 `icon-check` / `tsc`
  抛编码错误，红的是环境不是代码）。
### Added — 取用通道：`ai add` / `ai upgrade`

- **`ai add <组件…> --to <目录>`**：不走 npm 的使用者此前只能手写文件清单，实测一个消费方的
  34 个文件拷贝与当前库 0/34 一致，另有两个带 JS 的组件只拷了 CSS（「看起来能用其实不能用」）。
  现在一条命令拷出：组件 CSS + 配对 JS（含 `jsAlso`）+ CSS 头声明的依赖（如 nav → button）+
  基础令牌；逐字节拷贝、保持库内相对路径；写 `agentcss.lock.json`（库版本 + 每个文件 sha256）；
  同时生成 `index.css` / `index.js`（令牌 → 原子 → 模式的顺序）。再次 `add` 是追加不是替换。
- **`ai upgrade <目录>`**：对照锁报告 一致 / 过期 / 被改过 / 缺失 / 新增必需 / 库里已移除，
  任何不一致退出码 1；`--apply` 才写入。**被手改的文件默认不覆盖**（`--force` 才覆盖）。
- 新门禁 `vendor`：闭包对全部 41 个组件 ⊇ 契约里的 css / js / jsAlso；「只拷 CSS」的解析器被同一判据抓到。

### Added — 框架接入文档与卸载表

- 新增 `docs/FRAMEWORKS.md`：自动初始化只扫首屏 DOM，框架里一律手动实例化；
  「卸载该调哪个」一张表。起草时仅靠 grep 就写错过两处（`Tabs` 的 `destroy` 是内联的 roving 核、
  `Overlay` / `Drawer` 返回 `{ el, close }`），所以新门禁 `lifecycle` 逐行对源码断言。
  **示例代码片段没有在真实 React / Vue 项目里跑过**，文档里如实标注。

### Fixed — agent 的第一次闭环不再在自己给的壳上失败

- **`ai scaffold` 的默认样式表前缀由页面落点推算**（逐级向上找 `node_modules/agentcss`，
  子目录里用相对路径；找不到则指向正在运行的这份库并如实标注来源）。此前写死
  `node_modules/agentcss`，页面不在装了包的目录时，壳提示的下一步 `ai check` 立刻
  `sheet-unreadable`、`ai shot` 渲染出无样式页面。
- **`ai check <page.html>`：手写页引 `node_modules/agentcss/…` 读不到时回退按本库判类名**，
  并留一条 `info` 说明（只回退这一种明确指向本包的写法）。
- **拼写判据按长度收紧，并新增「库不覆盖」提示。** 实测 `.link`→`.list`、`.stack`→`.spark`
  被当 error 级拼写错误，把 agent 的修复引向错的一边。现在 ≤4 字符不判拼写、5–7 字符差 1、
  ≥8 字符差 2；库明确不覆盖的概念（头像、步骤条、分段控件……）报 `class-uncovered`
  并给替代做法，由门禁断言「表里的概念库里确实没有」。

### Fixed — 审计门禁的「静默失效」（WP0）

这一批全是**同一个病**：判据存在、文档说查了、平时输出 OK，但它看的不是它声称在看的对象。
每一条都不抛异常、不打印、退出码 0 —— 红会有人来修，假绿不会。

- **`_common.is_artifact` 由子串匹配改为路径段匹配。** 原来 `any(a in p …)` 让 `.gitignore`
  因为含 `.git` 被当成 git 目录**整个跳过**；`my-node_modules-backup/` 同理。跳过 = 没扫 = 假绿。
  改后新纳入 11 个一直被跳过的文件（`.gitignore`、`.gitattributes`、`.githooks/*`、4 个 workflow）。
- **`_css.strip_media` 不再自己数花括号**，改为复用同文件既有的 `find_block`（跳过注释与字符串），
  定位走 `mask_comments`。旧实现在真实 `tokens.css` 上多删 **10225 字节**令牌声明
  （从注释里那句 `` `@media (prefers-color-scheme: dark)` `` 起匹配，`[^{]*` 跨过整段散文），
  三个消费方（contrast / dark-gate / make-tiersnippet）一直在被啃过的令牌表上算结论。
- **`_canary.same_tree` 改按原始字节比对。** 旧写法 `text=True` + `encode('utf-8')` 让结论取决于
  本机编码：Windows 中文机器解 GBK 抛 `UnicodeDecodeError`、异常被吞 ⇒ 报「跑的是另一棵树」。
  同时修掉 `assert_ours` 里那条**永远走不到**的「不可达」分支（所以服务没起来时一直报错方向）。
- **`_facts._gen_scan_files` 改用传进来的 `root`。** 原来用 `__file__` 推真仓根 ⇒
  `check_claims(tmp, …)` 在临时树上跑时，声明从 tmp 读、扫描面却是真仓。`facts-gate` 的 S5
  自检因此**一直是碰巧通过**（样本文件名恰好与真仓同名）。
- **`a11y.py` 的 `<button> 无可读文本` 终于真的被判了。** 文档第 10 行写着 WCAG 4.1.2，
  而 `_btn_needs_label` / `_btn_text` / `_text_depth` 三处状态只写不读，`finish()` 从不报告。
  这不是假绿，是**空转**。现在认 aria-label / 可见文本 / 内部 `<img alt>` 三个来源。
- **`ai-layer-gate` 的 ①′ 反向控制改为真调生产校验器。** 旧版自己重写了一遍白名单检查来测自己，
  且只查顶层键（生产函数是递归的）。元验证：把生产函数换成"永远通过"，旧 ①′ 照样报绿。
- **`ai-surface-budget-gate.evaluate` 的 `overs` 不再是死字段。** 原来初始化后从未填充、
  原样返回空列表，而 `main()` 另排一遍把报表做得"看起来对"。现在它有定义（降序分账）并被自检覆盖。
- **`a11y-ax.stableTranscript` 的稳定键补上 `states`、去掉从来不存在的 `nodeId`。**
  旧键对勾选/展开状态完全无感 ⇒ `--update` 可能把**中间态**录成基线，之后每次真跑都红。

新增两道反向控制门禁（`css-parse-rev` / `a11y-rev`），并把「元反向」写进自检：
把实现换回修复前的版本，对应样本**必须变红** —— 否则"修好了"只是一句口号。

### Changed — CI 治理（WP0）

- **`ws` 8.22.0 → 8.23.1**，消除 GHSA-37g9-w4hg-h9qr（DoS）；`npm audit` 从 1 high 降到 0。
- **CI 运行时统一到 Node 22**（quick / contract / browsers 三处原为 20）。本地是 22、CI 跑 20
  等于两套运行时，同一份代码可能一边绿一边红，且红的原因看起来像代码问题。
  `package.json` 的 `engines` 仍是 `>=18`（不提高对消费者的要求），**18/20 不在 CI 覆盖内**是已知缺口。
- **`record-baseline` 的 `inputs.dir` 不再拼进 shell 源码**：`type: choice` 锁值域（UI 层）
  + `env:` 传参（shell 层），两层都要 —— 只做第一层，API 调用方仍可绕过。
  `workflow-gate.js` 增加第 ⑥ 条静态判据扫这类写法（先剥 shell 注释再判，否则说明文字会被判红）。
- **`gate.yml` 消除双派发**：`release-qualify` 加 `if: github.event_name == 'push'`，
  收回多余的 `actions: write`，删掉「基线过期自动重录」步骤；三处 checkout 补
  `persist-credentials: false`（默认会把 `GITHUB_TOKEN` 留在 `.git/config`，之后跑的脚本都能读到）。
- **静态服务基址收敛到一处**，统一为 `AGENTCSS_BASE_URL`（回退 `BASE`，再回退本机默认）。
  此前同一条默认值在 10 个文件里各写一遍，android-bench 更是常量、连环境变量都改不动。

### Changed — Linux 视觉基线重录（含此前缺失的 alert 页）

- 旧 Linux 基线缺 `02-primitives_alert.png`，而「截了但没有基线」在 `shot-baseline` 里是**判红**的
  ⇒ Linux 视觉门禁自 alert 组件加入起一直红着，只是本机（win32 套）看不见。
  已按 `record-baseline` 重录：三套 50 / 50 / 16 与 win32 对齐。
- 尺寸漂移的定性见 `docs/CI-COMPONENT-TRIAGE.md`（11-28/11-29 那一格）：**不是字体包版本漂移**
  （5 次 run 的字体版本完全相同，早已排除），而是**基线那一次捕获本身是离群值** ——
  现在共 6 次独立捕获一致为 6266，只有基线那一次是 6288。

---

## [0.28.1] - 2026-11-23

### Changed — 分发面不再描述「维护者内部事务」

- **措辞中性化**：更新日志、组件文档、示例页、安全策略与门禁注释里，
  凡是描述「我们内部怎么做事」的说法（登记在哪个本子、谁批的、下一轮怎么排）
  都改成读者能懂的技术表述。**只改措辞，不改事实** —— 每条仍然说清改了什么、
  影响谁，历史条目仍然对应它发布时的真实内容。
- **三处顺带修掉的**：随包的第三方许可清单里「本台账」改成「本清单」
  （它本来就是一份清单）；财务示例不再指向一份不随包分发的错误簿；
  CI 分诊记录里一处审批口吻的措辞改成「一次判定」。

### Security — 新增「维护者事务」判据

- **判据落在流程名词上，不判「内部」这个词。** 全仓 192 处「内部」里，
  绝大多数是技术义（后面跟 padding / 状态 / 元素 / 函数 / 工具错误），
  裸判这个词只会让门禁被学会忽略 —— `pack-hygiene-gate` 的头注释早就
  记过同一结论。因此只收两类：一是「内部」加流程名词的组合（记在哪个
  本子、下一轮怎么排、谁批的），二是几个**在 UI 库里绝无技术义**的裸词。
  判据源码用拼接写法，自己也不含这些词。
- **第一版写宽了的证据留着**：把裸「台账」放进词表时，财务示例与第三方
  许可清单当场假红 —— 台账在财务与审计语境里是正常业务词。自检里因此
  常驻一条业务义反例（`资产台账`）：谁再把裸词加回去，它立刻变红。
- 判据自检 29 条（新增 6 条，3 正 3 反），`leak-scan` 与 `outsider-audit`
  共用 `terms.maintainer_trace_pat()` 一份实现。

---

## [0.28.0] - 2026-11-23

### Security — 分发面的身份判据

- **身份判据从「字面量黑名单」改成「形状判据」。** 旧设计有两处结构性缺陷：
  ① 合法路径白名单里写着 `<盘符>:/Users`，而任何机主名都以它开头 ——
  一条白名单把所有用户目录一起放过了；② 真实用户名只从一份不随仓库分发的
  词表读，干净克隆 / CI 上判据退化成永不匹配，输出与「扫过且干净」一模一样。
  现在新增四类**不依赖词表**的形状判据：用户目录（任意盘符，占位名除外）、
  Windows 默认计算机名、邮箱地址（RFC 2606 保留域除外）、UNC 共享路径。
  `is_install_path()` 只把 `<盘符>:/Program Files` 与 `<盘符>:/Windows`
  视为「任何人机器一致」，其余具体路径一律算身份。
- **发布链新增一道身份闸**：`prepublishOnly` 里私有词表缺席（0 条）即拒绝
  发布，并给出补法。形状判据不受影响，但「某个代号算不算禁词」只有词表
  知道 —— 发布是离开本机的那一步，缺一类判据就不许发。自检含两个方向
  的反向控制（缺席 ⇒ 红 / 已加载 ⇒ 放行）。
- **浏览器发现不再写死盘符**。`ai/pdf.js` 与工具链原来把 `Program Files`
  下的 Chrome / Edge 路径写成 `C:` 盘字面量：既漏掉装在其他盘上的机器，
  也把开发机的目录布局带进了分发物。现在按 `ProgramFiles` /
  `ProgramFiles(x86)` / `LOCALAPPDATA` 拼，环境变量被清空时枚举盘符兜底。
  对外文档里的示例路径改为占位符。

### Fixed — 工具误判与静默（`ai shot` / `ai diff`）

- **`ai shot` 不再把"抽屉收起态"当成真溢出。** 触发场景是本库自己的
  `examples/finance-report`：390 宽下旧判据报「发现 40 处必须处理的问题
  （fail）」，而那一页的 `scrollWidth` 就是 390 —— 页面根本没有横向滚动。
  那 40 处的第一条是导航抽屉 `.nav__list`，它的布局位置在视口内，是
  `translateX(100%)` 把它整体推出画布的（`03-patterns/nav` 在 ≤48rem 的
  既定做法）。现在新增 `off-canvas` 分型：**布局位置在视口内、渲染后整体
  离开视口** ⇒ warn，不判失败；露出一半的变换元素仍按真溢出判 fail。
  判定用 offset 链（布局）对比 `getBoundingClientRect()`（渲染后），不靠类名猜。
- **同一行的文案不再自相矛盾。** 旧输出无论真假都写「页面宽 390 > 视口 390」；
  现在按 `pageOverflow` 分两种写法，并把「真溢出 / 设计内」分开报数
  （`前 40 项：真溢出 0 / 设计内 40`）。`⚠️` 只在没有真溢出时使用。
- **`ai diff` 认两种文档格式。** 旧实现只认 `nodes.__root`，而 `ai check`
  校验的契约文档用根级 `root` 数组 —— 一份刚被 check 通过的文档，换序后
  diff 出「0 变化」，「仅移动」这一类对真实文档格式**永不触发**。现在两种
  都认，并把「根级换序」正确归入 moved 而不是「内容变更 `__root`」。
  （顺带删掉写了却从未调用的 `parentOf()` 死代码。）
- **`ai diff` 不再把"读不懂"报成"没变化"。** 传入 `{blocks:[…]}` 这类非本文档
  结构的 JSON 时，旧版按空文档兜底、输出「新增 0 / 删除 0 / 内容变更 0」并
  退出 0。现在形状不对直接拒绝（退出码 2）并指出是哪个文件。
- 覆盖：浏览器侧判定夹具新增第五张 `off-canvas.html`（真抽屉结构，
  断言 warn + `off-canvas`，同时 `true-overflow` 夹具必须仍 fail）；
  `ai-layer-gate` 新增 ⑥⁷ 直接调用导出的 `computeDiff()` 验四类分型，
  含「去掉 root 支持即红」的判别力验证。

- **`clicktest` 的勾选对比判据等到颜色稳定再量。** webkit 上
  `background-color` 的过渡比 chromium 慢：点击后 140ms 量到的是起始帧，
  于是「最终态正确」被误判成「白底白勾 1.00:1」（CI run 45129517040 的
  webkit 连续两次报同一项，而它自己的 +1s 复测底色已是 `rgb(27,77,143)`）。
  现在 140ms 之后轮询到背景色连续两次采样相同为止（上限 600ms）；
  超时也照量 —— 真同色不会被「多等一会儿」掩盖。

### Changed — 工程卫生（不影响包内容与 API）

- **CI 里 23 处 `uses:` 全部钉到提交 SHA**（行尾注真实版本号）。浮动 tag
  （`@v4`）不是版本锁定，是信任委托：发布者随时能把 tag 挪到新提交，而
  `release.yml` 的下一步就是持有 NPM_TOKEN 的 `npm publish`。钉 SHA 之后，
  换 action 版本必须显式改一个提交号，改不动就是没换。
- **`pages` 工作流按仓库可见性如实跳过**。仓库转私有后 GitHub Pages 不可用
  （私有仓库开 Pages 需要付费计划），`configure-pages` 因此每次 push 必红
  （实测 run 45051077201：`Get Pages site failed … 404`）。现在私有期间这个
  job 是「跳过」而不是「失败」——红了没人看的 CI 比没有 CI 更糟；仓库转回
  公开当天自动恢复，不用改代码。
- **`npm publish` 增一道来源判据**：`prepublishOnly` 先跑
  `publish-tag-guard.py`，HEAD 上没有与 `package.json` 同号的 **annotated**
  tag 就拒绝发布。手工发布仍然可能（token 在谁手里就是谁的），但"发出去了却
  在仓库里查无此提交"这条路在仓库内被堵住。
- 新增 `.nvmrc`（22），把开发环境与发布通道的 Node 大版本对齐。

### Changed — 分发包与文档

- **npm 包内容收敛**：`docs/` 下三类面向维护者的材料（取舍记录、引擎差异
  处置、缺陷编号释义）不再随包分发；`files` 白名单逐项排除，`pack-hygiene-gate`
  ⑥ 的具名清单守着这份名单（自检遍历清单，每加一份都必须当场被证明有牙）。
- **`docs/ROADMAP-DECISIONS.md` 移出公开树**：它是逐条取舍的规划记录，不是
  使用者文档。内容留档在不入库的 `internal/`，源码仓与文档站不再提供。
- **`docs/CI-COMPONENT-TRIAGE.md` 改写为「三引擎差异与处置」**：只留结论与
  判据，去掉逐轮排障过程。
- **`docs/ERRORS-INDEX.md` 改为「缺陷编号释义」**：它本来就是给 `E###` 引用
  做解析的，措辞不该让人以为背后有一份不给看的文件。
- **源码与文档统一为对外口径**：删除对读者不可解析的任务编号（`WO-xx`，
  61 个文件），以及只对维护者自身有意义的表述。
- **真机报告目录改名为 `10-review/android/bench35/`**（原按日期命名）。
- **注释里的轻率自述改为事实叙述**（九处）：把「我随手挑的」「我凭感觉定的」
  这类写法改成「第一版随手挑的」「初版凭感觉定的」。结论与判据不变，
  读者不需要认识写注释的人也能读懂。
- **不再指名工作目录**：打包白名单的说明从列目录名改为描述规则。

### Security

- 0.27.24 及更早的 npm 包内含面向维护者的文档；本版起不再分发。npm 不会
  自动更新已安装的副本，重新安装即可。

## [0.27.24] - 2026-11-22

> 安全补丁版：堵住两条**实测可复现**的攻击面（外部审计 P0-1 / P0-2），
> 并把一份维护者记录移出 npm 包。无新增组件、无接口删除。

### Security — 修复

- 🔴 **`ai pdf` / `ai shot` 的 SSRF 绕过（P0-1）**。旧实现只对**初始 URL**
  做 DNS 固定：页面内的重定向、iframe、子资源域名不受约束；且
  `responseViolation()` 对「公网域名解析到 `127.0.0.1`」默认放行（当年为兼容
  本地代理）。构造一个 A 记录指向 `127.0.0.1` 的公网域名（如
  `rebind.evil.com`），即可把本机回环服务的响应渲染进最终 PDF。现在：

  - 默认**拒绝**任何公网域名连到 `127.0.0.0/8` / `::1`；本地代理场景必须显式
    加 `--allow-loopback-proxy`（默认关闭）。
  - 用 CDP `Fetch.enable(requestStage: "Request")` 在**请求发出前**拦主文档、
    重定向、iframe 与子资源，逐域名解析并校验**全部** A/AAAA 记录。
  - `isPrivateHost()` 补齐 IPv6 过渡段：IPv4-compatible `::7f00:1`、
    NAT64 `64:ff9b::/96`、6to4 `2002::/16`、Teredo `2001::/32`。
  - `ai shot` 接入与 `ai pdf` 同一套 `--network-policy=off|strict`。

  **升级注意**：用 `--network-policy=strict` 且**确实依赖本机代理**的流程，
  需要补 `--allow-loopback-proxy` 才继续可用。这是有意的——默认安全，
  豁免要写出来。

- 🔴 **`Drawer.open()` 的默认 XSS 面（P0-2）**。`opt.content` 字段名不表意，
  调用方极易把用户输入直接传进来，且默认按 HTML 解析。现在：

  | 入参 | 行为 | 用在哪 |
  |---|---|---|
  | `opt.text` | `textContent` 写入 —— **安全默认** | 用户输入、任何不可信字符串 |
  | `opt.unsafeHtml` | 走 HTML 解析（名称自带警告语义） | 富文本，需接净化钩子 |
  | `opt.content` | 兼容保留，**每次会话告警一次**，已标弃用 | 存量代码 |

  优先级 `unsafeHtml` > `content` > `text`；`text` 与 `unsafeHtml` 并存会告警。
  要净化，仍用 `opt.sanitize` / `Drawer.setSanitizer(fn)`（保持不变）。

### Changed — 包面与发布链路

- **`docs/ROADMAP-DECISIONS.md` 不再随 npm 包分发**。它是维护者的取舍记录，
  不是给使用者的文档，此前随 `docs/` 目录进了包。
  给使用者的技术文档（架构 / 无障碍 / 打印 / AI 契约 / 稳定性 / 本地化）
  一份没动。`pack-hygiene-gate` 新增第 ⑥ 条判据，用**具名清单**守住这类
  材料不再进包，并配反向控制与元反向（清空清单后同一份文件不再红）。

- **发布链路适配「仓库私有」**：npm 官方明确「私有仓库不生成 provenance」。
  旧流水线把回执判成「npm + provenance + Release 三者必须同时成立」，在仓库
  转私有后会**每次必红**、重跑还会被 probe 拒绝 —— 那不是质量，是把人逼去
  绕过流水线。现在按仓库可见性**自动切换**：
  - 公开：仍然 `--provenance` 签名发布，回执三者齐全（一行没松）；
  - 私有：如实降级为「无 attestation」，回执**打印**这条已知限制，
    并把 `provenance=absent` 写进回执 —— 不冒充 `ok`。
  - 两种情况都**不豁免** `mismatch`（有 attestation 但 `gitCommit` 指向别的
    提交 = 冒名，永远拒绝）。反向测试 14 → 18 条。

---

## [0.27.23] - 2026-11-22

> 三域推 A 的收口版：跨引擎红片收敛到全部挂证据的待诊断项 + **两个真产品
> 缺陷修复**（抽屉焦点陷阱 WebKit 失效 / 图标资产运行时层从零建成）。
> 全部先在本地 `FL_ENGINE=<引擎> MODE=component` 复现再修。

### Fixed — 产品缺陷
- 🔴 **抽屉焦点陷阱在 WebKit 上失效**：旧陷阱只在首/尾边界拦截，中间依赖
  原生 Tab 恰好留在抽屉内——WebKit 在 tabindex=-1 容器 + inert 正文
  环境下把 BODY 当下一站，第一次 Tab 焦点就逃出抽屉。改显式全循环，
  三引擎行为一致（nav-drawer 门禁三引擎绿）。

### Added — 图标资产运行时层（从零建成）
- demo 页（35 图标 ×2 消费方式：img alt / inline 注入）+ a11y 约定节
  + manifest 表（.table 壳）
- `icons-check` 门禁：磁盘完整性 / viewBox·stroke·线宽三统一 /
  demo 注入 / 可访问名约定 / 颜色继承，selftest 8 夹具反向控制
- 进 a11y-ax 快照清单、视觉基线清单、check-all 注册（icons + icons-rev），
  生成器挂同步门禁（make-tiersnippet 先例）

### Fixed — 跨引擎判据（第三批 shim 根因 + 引擎差异）
- browser.js shimPage.setViewport **保留已加载文档**（换 context 新页前
  重导航当前 URL）——先 goto 再 setViewport(mobile) 的门禁在 firefox/webkit
  拿到 about:blank ⇒ analysis-report / report / clicktest / responsive
  全部「缺元素/NaN/截断误报」的共同根因，实测五门转绿
- shimPage 补 `emulateMediaType` 映射——consumer 打印态判据 firefox 转绿
- 多参 evaluate 包单对象 ×5 文件（firefox/webkit 被 Playwright 拒收）
- scrollbar-check：Firefox headless 对 scrollbar-width computed 恒报 none
  （inline thin 同页对照实证）⇒ firefox 下降级为 CSSOM 核对（理由入断言）
- responsive-check：截断判据跳过 display:inline（Firefox 对 nowrap inline
  span 恒报溢出，1440 桌面宽也报 20 个「截断」全是误报）
- css-validity：引擎已知缺口表（firefox orphans/widows、webkit
  scrollbar-color / overscroll-behavior）→ WARN 注理由
- a11y-ax：原生 date 控件旋钮名（浏览器 chrome 字符串）转录归一

### Added — 判据确定性与可诊断性
- browser.js 两 launch 分支钉 locale=zh-CN（原生 date 控件旋钮名跟浏览器
  UI locale 走，不钉则快照跨机器必漂）
- skel-lever 溢出顺带报最宽三元素（sparkline 6px 三轮无元素名，本版
  nightly 已自指认 pre.code）
- print-gate render 等 document.images 完成（未加载图片的 alt 灰色替代
  是对比度假红与 run 数漂移的根因）
- clicktest hover 失败时带中心命中元素诊断

### Fixed — 发布链与判据域
- print 基线**平台分集**（print-baseline-<platform>.json 双平台落地，
  record-baseline 工作流一并录制）——print 域在 Linux CI 从显式跳过变
  真跑真比
- print ⑦ media 代表收口（icons demo 进 print 样本）+ 其打印设计
  （装饰网格 omit，print-policy 先例）
- print-adv 对抗等值断言按录制平台校准（Linux 第三态）
- record-baseline 提交步带上 print 基线文件（首跑漏 add 白录的教训）
- demo-claim data-bad 阈值跨引擎校准（chromium mono 校准的 250 → 分界 200，
  配对断言 good ≤200 / bad >200 两引擎成立）
- workflow-gate 抓到 record-baseline.yml 的裸脚本名引用（我引入的回归，
  当轮修复）

---

## [0.27.22] - 2026-11-20

> 0.27.21 发布当天的补丁版：跨引擎收敛（firefox/webkit/chromium-Linux 的
> 组件层红片）+ 两枚产品缺陷修复 + 发布链观测条件补齐。全部先在本地
> `FL_ENGINE=<引擎> MODE=component` 复现再修，无一阈值放宽。

### Fixed — 产品缺陷（用户可见）
- 🔴 **抽屉焦点陷阱在 WebKit 上失效**：旧陷阱只在首/尾边界拦截，中间依赖
  「原生 Tab 恰好留在抽屉内」——WebKit 在 tabindex=-1 容器 + inert 正文
  环境下把 BODY 当下一站，第一次 Tab 焦点就逃出抽屉（iOS/WebKit 用户受影响；
  chromium/firefox 掩蔽了缺陷）。改显式全循环，三引擎行为一致。
  （nav-drawer 门禁 webkit 实测抓出，逃逸去向插桩定案。）
- model-viewer demo 两张裸表在 320px 视口横向溢出 5px（WCAG 1.4.10，
  Linux 字体度量触发）→ 套 .table 滚动壳 + 补 table.css 引用。
- 修 `<head>` 里被浏览器渲染成可见文本块的裸注释（页高 2251→2196）。

### Fixed — 跨引擎判据（firefox/webkit 上假红 → 三引擎全绿）
- browser.js shimPage.setViewport 保留已加载文档（换 context 新页前重导航
  当前 URL）——此前先 goto 再 setViewport(mobile) 的门禁在 firefox/webkit
  拿到 about:blank ⇒ analysis-report / report / clicktest 全部
  「缺元素 / NaN」的共同根因，实测三门转绿。
- shimPage 补 `emulateMediaType` 映射——consumer 打印态判据 firefox 转绿。
- 多参 evaluate 包单对象（firefox/webkit 被 Playwright 拒收、chromium
  掩蔽）：motion-concurrency / tap-target / dist-parity / zoom-reflow /
  skeleton-lever。
- scrollbar-check：Firefox headless 对 scrollbar-width 的 computed 恒报
  none（inline thin 也算 none，CSS.supports=true 同页对照）⇒ firefox 下降级
  为 CSSOM 规则存在性核对，理由入断言文本。
- responsive-check：截断判据跳过 display:inline 元素（Firefox 对 nowrap
  inline span 恒报溢出，1440 桌面宽也报 20 个 table__unit「截断」全是误报）。
- css-validity：引擎已知缺口表（firefox 的 orphans/widows、webkit 的
  scrollbar-color / overscroll-behavior(-x)）→ WARN 注理由不阻断。

### Fixed — 测试环境确定性
- browser.js 两个 launch 分支钉 `locale: zh-CN`——原生 date 控件内部旋钮
  的可访问名跟浏览器 UI locale 走（zh「年 年」/ en「Month Month」），
  不钉则 a11y 快照跨机器必漂。

### Fixed — 判据能力边界显式化（E153 第三态）
- CDP 仅 Chromium 有实现 ⇒ a11y-ax / forced-colors / upload / app-shell /
  timeline / delta / tree / model-viewer / pdf-export 十门入口
  requireChromium 守卫；behavior-reverse.sh 编排器最外层守卫。
- print-gate 基线带 platform 字段（run 数按录制平台绑定——win32 录 984、
  Linux 跑 1033 的假红），平台不匹配时第三态 SKIP。
- accent-gate executablePath 硬编码本机 Windows Chrome 路径 → 改走
  browser.js 浏览器发现（与全库 39 个脚本同源）。
- selftest.py find_chrome 与 browser.js 发现同源（CI Linux 永远 None 的
  环境类假红）。

### Fixed — 发布链
- `_canary.js/_canary.py` BASE 读环境变量（硬编码 :8000 与探测服务的
  空闲端口错位 ⇒ api-contract 在 CI 必红的真凶，`_probe` 可诊断性
  一击命中）。
- release.yml / quick / release-qualify 显式装 Chromium（不再依赖 runner
  镜像预装）；release-qualify 补 fetch-depth/fetch-tags。
- `_probe` 探测失败时吐出子进程真实输出（排障不再黑洞）。

### Security
- 🔴 0.27.21 的一处提交曾包含一枚明文 DeepSeek API key；本版已从工作树中
  移除。该 key 随后已在服务端吊销，历史提交中的副本不再可用。

---

## [0.27.21] - 2026-11-20

> 本轮 27 项改动，全部走「改代码或加判据」，
> 没有一条阈值被放宽。本轮另抓出并修复了三枚「看起来在工作」的门禁
> （deps 豁免死代码 / overlay-host-reverse 缺 import / release-gate 三态尾贴错函数）
> 与一起 key 泄漏事故（见 Security）。

### Fixed — 事实链与数字漂移
- facts-gate 排除清单按**相对路径**匹配（旧代码拿文件名比对，7 个历史文件的
  22 处当时值全被误判未登记声称）；guide/accessibility.html 登记进 CLAIMS；
  a11y 扫描对象 40/38 → 真实 44（demo.html 与朗读快照实数）。
- 英文 README「All 40 currently pass」是门禁盲区里的真漂移 → 41，并新增
  `currently` 句式判据，这句从此可抓漂移。
- CSS 硬编码对比度快照清零：`/* 6.26 AA */` 实测 5.07/4.82、`/* 3.56 达标 */`
  实测 3.19/3.42——注释在说谎，7 处替换为「无障碍门禁实算」机制引用。

### Added — CI 覆盖
- 127 道组件层门禁首次进 CI（nightly 三引擎矩阵）——此前 CI 手挑 10 个文件，
  其中 2 个名字根本不存在、`[ -f ]` 静默跳过。首跑红按三类处置协议分类
  （README「CI 覆盖」一节），**红是真实状态，不为绿改判据**。
- `python3 -m http.server` 退场（listen backlog 5 的立法同源），服务由
  check-all 自起（身份戳 + 足量 backlog）；visual-stamp 补 @serial。

### Fixed — npm 包可用性
- 包内 `npm test` 从 ENOENT 变为可用：单元测试子集（unit.test /
  behavior-cores.test / mini-dom.mjs）以**真文件原地**进 files 白名单，
  不复制不出第二份；实测空目录安装 71/71 全绿。门禁体系仍只随源码仓分发。

### Fixed — 元门禁
- gate-selfcheck 四判据重写：①可达性改「最后 exit 词元 + 裸顶层 exit 截断」
  双腿（旧实现被函数内缩进 exit 覆盖，把 198 条正常注册误判永不执行）；
  ②重名检测解析单源到 _gateindex.py；③set -u 判据**有了牙**（旧实现只打印
  不进 bad）——修完发现旧报告的 8 条全是扫描器误报；--selftest 六夹具。
- selftest-all 候选扩到 .sh/.mjs：bash case 分支实现 --selftest 的
  release-run.sh 立刻被捞进视野。
- 顺藤摸出三枚假活门禁：deps.py 的 fallback 豁免是**双重死代码**
  （缺 import io 被 except Exception 吞 + 豁免集合带杠/无杠永不相交）、
  overlay-host-reverse.py 缺 import io（整个变异反向控制从未跑过）、
  release-gate 三态尾贴进了 _selftest（NameError，main 始终无条件 return 0）。

### Added — 缺陷编号索引
- docs/ERRORS-INDEX.md（93 条：编号 / 一句话 / CHANGELOG 首提版本 / 关联判据）
  + error-ref-gate.py：代码里每个 E### 必须可解析（306 处引用 / 90 编号），
  编号边界与 terms.INTERNAL_ID_RE 同课。

### Fixed — 设计系统七条
- pagination 选中项 `box-shadow: var(--lift-sm)` 是非法值（位移令牌被当
  阴影用，整条声明被静默丢弃）→ --shadow-1。
- 阴影三级制：--shadow-3 给最顶层页面级 chrome（dialog/toast/drawer），
  锚定浮层留二级；圆角阶梯补 --r-2xs，6 处字面值归队；--z-popover 60 与
  注释「低于 dialog」相反 → 25；overlay 双根类（rootClassAlso 声明 dialog）；
  select 补 aria-invalid 钩子与强制色 Highlight；--r-full/--r-pill 双轨
  → 别名单源；--lh-normal 未定义被引 3 处 → 定义 1.5 并让 14 处硬编码
  1.5 的组件采纳；demo 教错令牌名（--font-mono/--sp-9/--border-subtle/
  --radius-*）归位。三基线（token-resolved / shot / size）按流程重录。

### Fixed — 发布链（0.27.21 首推实测）
- api-contract 在 CI 上必红的真凶：_canary.js/_canary.py 把 BASE 硬编码
  :8000，而探测服务独占空闲端口——canary 敲的端口上没有探测那台服务。
  改读 BASE 环境变量（共享库各一行）；_probe 探测失败时吐出子进程真实
  输出（排障不再黑洞）；release.yml / quick / release-qualify 显式装
  Chromium（不再依赖 runner 镜像预装）。

### Security
- 🔴 一份临时交接文档曾把一枚 DeepSeek API key 明文提交并推上公开仓；
  本版已从工作树中移除该文档。该 key 随后已在服务端吊销（历史提交中的
  副本不再可用），无需使用者操作。

---

## [0.27.20] - 2026-11-19

> 第六轮：四方向**对标外部参照物**评审（APG/Radix、Tailwind/shadcn、
> Chrome/npm 顶包、llmstxt.org），四维各 7.5/10——分数挂实测证据
> （APG 键位逐个数出 43/53≈81%、冷启动 15 分钟实走、发布链 L2 逐字节）。
> 13 项 P0 问题全清。

### Fixed — 无障碍（对标 APG/Radix）

- **Tree 选中状态对读屏不可见**（P0）：roving tabindex 与 aria-selected
  写在 role=none 的节点上，AX 树里聚焦节点是 generic、选中后
  selected=true 的节点数为 **0**。语义归位：焦点/selected 全部移到
  li[role=treeitem]；初始全量 aria-selected=false；焦点环跟随；
  tree-check 断言跟进 + 新增 AX 证据判据（selected 恰好 1 个且
  role=treeitem）。
- **Combobox Tab 关不掉且 aria-expanded 谎报**（P0）：Tab 离开后列表
  仍开、expanded 残留 true。加 Tab 分支（放行焦点移动）+ focusout
  兜底（relatedTarget 判定 + setTimeout(0) 等焦点落地）。
- **Tooltip 违反 WCAG 1.4.13 Dismissible**：hover 态（焦点在 body）
  按 Esc 收不掉——Esc 只挂在触发元素上。改挂 document（when: open
  gate）。**Hoverable**：气泡 pointer-events:none 使指针结构性进不去
  ——开着时 auto、关着时维持 none（隐藏层不挡点击的语义保留）+
  80ms 跨界宽限。tooltip-check 新增 1.4.13 两条实测判据。
- **Dropdown 缺 APG"↑ 开菜单聚焦末项"**（select.js 同款先例）。
- **Combobox 劫持 Home/End 抢文本光标**：输入非空时放行光标行为
  （APG 文本型 combobox 口径），空输入才作列表导航。

### Fixed — 文档与 DX（对标 Tailwind/shadcn）

- **check 的拼写自纠闭环**（DX 官实测：4 处拼错只报 1 行、ok=true
  提前终止 → 便宜模型带病发布）：新增 class-typo（error 级）——
  与已定义类编辑距离 ≤2 时给 did-you-mean（最接近类 + 定义文件）、
  全部出现行号聚合进一条 finding、升级进 verdict 判红。
- check 的 class-unknown 也列出全部出现行号（不再只报首行）。

### Fixed — 工程与发布（对标 Chrome/npm 顶包）

- **Release 正文模板守卫**（0.27.19 的 Release 正文是 TODO 模板原文
  54 字符——工作流只校验非空）：release.yml 拒绝 TODO 模板；
  release-gate workflow_problems 三条新判据（npm@latest 浮动版本红 /
  persist-credentials 缺失红 / 模板守卫缺失红）；0.27.19 的
  CHANGELOG 节与 GitHub Release 正文补真实账。
- **README 安装路径 404**：15 个 Release 全部零 asset 而 README 教
  releases/download 路径——release.yml 现在上传 registry 同源 tarball。
- **发布资格前移**（6/8 次发布首跑失败的根治）：gate.yml 新增
  release-qualify job（master push 上跑与 release.yml 逐行同源的
  Linux 发布前序列）；RELEASE-PROCESS §6 增补"发布前门禁红"分支、
  §7.2.1 补登 6 次失败记录、§3 增补 npm deprecate 止血剧本（含凭据
  通道限制与演练要求）。
- **CI 最小权限**：gate.yml 加 permissions: contents:read；
  release/gate 的 checkout 一律 persist-credentials:false；
  npm CLI 钉 11.5.1（签名链上不跑浮动版本）。

### Fixed — AI 契约（对标 llmstxt.org/生态）

- **verdict → pitfalls 交叉引用**：shot-verdict 的 reason 带 ref 字段
  （true-overflow→table-overflow-wrapper 等 5 条映射）——便宜模型拿到
  的是"下一步抄什么"而不是一句判语；ai-layer ⑥⁶ 判据守映射不断链
  （首版实现抓错 REF_MAP 的键——键是判定码不是药方 id，自检教训入档）。
- **llms.txt 规范资源层**：零 markdown 链接（llmstxt.org 违规）→
  Docs 节改为真链接清单（llms-full/components.json/AGENTS.md）。
- **计数漂移清账**：package.json description 的组件数改由 bump-version
  从 components.json 现算生成（40→41 曾无人管）；ARCHITECTURE.md 4 处、
  ai/START-HERE "十四个子命令"、docs/ACCESSIBILITY.md demo 页数全部对齐。
- **ai-surface 预算口径自洽**：$whyCap 从"全部机器面"改为"发现层"
  （llms.txt 指挥按需读的 JSON 不在此账——原措辞给作者"面没涨"假信号）。

---

## [0.27.19] - 2026-11-19

### Added

- **icons-anim 资产组件**（第五轮 · 三方向独立评审后执行）：`09-assets/icons-anim/` ——
  给静态图标加**纯 CSS** 四模式动效（draw/breathe/popin/spin）。几何零改动
  （icon-gate 守 sha256+body）、reduced-motion 全灭（真浏览器三向判据：
  8 动画 ⇄ 0 动画 ⇄ 摘类归零）、fail-open（动画缺位图标完整可见）。
  SMIL 批次（icon-forge 交付）不进本库这一决定的落实：SMIL 不受 reduced-motion
  与全局灭活控制。两道新门禁：icons-anim-check（5 判据+变异自检）、
  icons-anim-reduced（真浏览器）。
- **`ai icon-check`**：icon-gate.py（唯一真源）的 CLI 包装 + `ai icons`
  查询端冒烟（清单查得到的图标才叫交付完成）；icon-gate 新增**锁值三方
  判据**（manifest.count = icons 数组 = svg 文件数）。

### Changed

- **安卓真机回归**（0.27.17/18 全部悬空改动上真机）：bench35 run-gate 26/26
  全绿（-full 深度版）；bench28 原生 Chrome 69.0.3497.100 old-engine 5/5；
  **鉴别力探针**（old-engine --inject-error）：注入 console.error ⇒ 判据
  精确捕获并 FAIL——Runtime.enable 修复在 2018 年内核上被证明活着。
  报告归档 `10-review/android/bench35/`（原按日期命名的目录已迁移，见 Unreleased）。
- **MODE=full 预算校准**：300→900（实测 6 轮 675-874s，--timing Top10 入档）；
  实训一条：跑全量不得开着安卓模拟器（perf-gate 首屏被 CPU 争用推成假红）。

### Docs

- `docs/ROADMAP-DECISIONS.md`：剩余项终态四卡（maturity ladder / CHANGELOG
  打包 / ESM 1.0 / 冻结项），每项带"为什么机器关不了"的显式声明。

---

## [0.27.18] - 2026-11-19

> 第四轮：三个子系统（打印/PDF、09-资产层、"看"的闭环）三路并行严审，
> 30+ 条实锤全部修复。评分基线：print 7/10、资产层 6.5/10、视觉闭环 6/10。

### Fixed — "看"的闭环（出口断裂与恒真通道）

- **`ai shot` 的判定结论是死代码**：人类输出读 `r.verdict.summary`，而 summary
  挂在结果**顶层**——上线以来这行从未输出过（真浏览器实测两次均无）。
  改读顶层字段，`FAIL/WARN/OK 判定：` 行真的出现了。
- **verdict=fail 退出码 0**：渲染成功就 exit 0，坏页面在 CI 里照常放行
  （实测 true-overflow 夹具 EXIT=0），与 EXIT 表"1 = 判定不通过"的承诺冲突。
  现在 fail ⇒ 退出码 1（warn 仍 0——verdict 语义是"设计内滚动不判失败"）；
  html-check 新增判据把契约钉死（fail ⇒ 1 + 判定行可见）。
- **old-engine"零 JS 错误"结构性恒真**：裸 CDP 从未发送 `Runtime.enable`，
  报错事件不会送达——0.27.17 加的 console.error 监听挂在死通道上。
  补 enable。真机鉴别力验证仍需台子（本轮无设备，诚实入档）。
- **shot.js 默认等待从未生效**：`if (o.wait)` 对 undefined 跳过，
  DEFAULT_WAIT=800 从未起作用，元数据却上报 800。修为真实等待。
- **计数上限不诚实**：溢出采集 40 处封顶，200 处溢出的页面只报"40 处"；
  新增 overflowCapped 标记，输出"40+（已达采集上限）"。
- **两条失败路径无 verdict**：非 PNG / 探针异常只回 code，现在统一带
  capture-incomplete 判定（采集没跑成不许留下判定缺口）。
- **summarize 只列实际分型**：旧文案"2 处问题：真溢出 / JS 报错 / 采集不完整"
  是全类别菜单——明明只有真溢出，读起来像三类都有。
- **视觉指纹盲区**：css_fingerprint 不含 examples/ 与 esm/（.mjs 也不算）——
  改这两处渲染产物不重录基线戳照样"新鲜"。已纳入。
- **暗色/RTL 未验证静默清零**：shot-baseline 把非浅色套"截了没基线"清零，
  新页面不录基线 visual 照绿。现在按各套预期集合如实报告并**判红**。
- **gate-verdict selftest 两处假**：前一对写入是死代码（立即被覆盖），
  "exit(0) 不许误报"负向子方向从未被测——现在一个夹具同喂两种形状；
  selftest 在 GBK 管道下必崩（②③没跑）——reconfigure UTF-8 兜底。

### Fixed — 09-资产层（被架空的门禁与三本账）

- **chart-check 的静态规则整体空跑**：ROOT 常量写的是模板占位符的字面量
  （REPO 字样加模板插值符，从未被替换——连描述这个 bug 的文字都触发了占位符判据）——裁剪/标注/量程三铁律走进 `if (!css) continue`，
  文件头写的"不许只看文本"恰好被自己违反。focus-ring-check 同患同修。
  复活后真规则全过（8 处 outline:none 全有替代样式）。
- **model-viewer 五故障降级契约是死代码**：legacy()（正常/模型 404/引擎 404/
  loader 404/控制器 404）定义后从未被调用，文件头声称的降级契约无门禁。
  接进 main() 计入总账——实测五用例全过（对照 + 四故障）。
- **assets-catalog selftest 恒真假牙**：在判据跑完之后才"删一条数一数"，
  判据本体有没有牙从未被测。判据抽成纯函数 judge()，坏数据**真喂回**：
  基准绿 + 抹条目 ① 红 + 清描述 ⑤ 红。
- **icon-gate 错账**：汇总写 len(files)（含豁免示意图）报"36 个通过"，
  实际图标 35 个。改按图标数。
- **图标溯源在库复核**：sha256 记的是上游原文件哈希（离线不可重算），
  但 manifest.body 与入仓 SVG **两边都有**几何——新增逐条一致性判据
  （顺带纠正文件名映射：文件 = name 字段，source 是上游原名）。
- **cmdIcons 使用引导教不存在的文件**：打印 `coins.svg`/`piggy-bank.svg`，
  磁盘上是 `revenue.svg`/`profit.svg`（name 才是文件名）。修正 + 重复
  参数按 enumFlag 纪律吵（给两次就 die，不静默取末值）；ai-layer 新增
  ⑥⁵ 判据块钉住参数契约（分组推导/未知吵/空值吵/重复吵/查询唯一定位）。
- **体积账本不含 09-assets**：940KB vendor+glb 与资产组件 js/css 完全在
  账外。纳入（vendor 仍有排除规则，glb/svg 不在扩展名内）。
- **许可登记虚指**：license-gate 注释称协议清单登记在 `06-vendor/` 下——
  目录从未存在。补 `09-assets/model-viewer/vendor/THIRD-PARTY-NOTICES.md`
  实登记（three.js r128 / GLTFLoader / OrbitControls，MIT）。
- **09-README 残留旧立场**："本库不提供图标文件，也不设图标目录"与
  35 个入库图标自相矛盾——改为如实描述两个来源。

### Fixed — 打印/PDF（静默丢字实锤）

- **reveal 打印丢字**（本轮最重的一条）：引擎接管后未进视口的
  `[data-reveal]` 在纸上 opacity:0——页数正常、对比度合格、内容少 27%
  （真浏览器实测 runs -27%）。修三层：reveal.css 补 `@media print`
  兜底（与"无 JS 不白屏"同一哲学）；reveal 契约从 `printPolicy: []`
  改为真实 `expand`（probe 页补标本——无 JS 手打 data-reveal-ready，
  隐藏态纯靠 CSS，打印规则必须真把它抬起来）；**print-policy-gate L3
  与 print-content-audit 补 opacity 维度**——旧断言只量
  display/visibility/position/限高，"透明上纸"结构性不可见。
- **对抗夹具补两面**（⑦ fixed 每页重复 / ⑧ 屏上透明）：
  ⑦ 实测 fixed 横幅逐页重复（run 数多于对照），Chromium 行为变了会红；
  ⑧ 揭示更危险的真相——**PDF 层对 opacity:0 是盲的**：透明文本的 run
  照常进文本层（幽灵文本），页数/run 数/对比度三样全绿，纸上就是没有
  这个字。只有运行时 computed-style 审计能抓——这条盲区现在钉成断言。
- **PRINT.md 四处文档 rot**：开篇"所有规则都在 tokens.css"（实际 9 处）、
  §8.4 底色"保留"（实现是 printBackground:false）、"判据 12 条"（实际 14）、
  E1–E20（已有 E21/E22）；print-long 两条结论如实标注"历史实测、无守卫"。

### Fixed — icon-forge 动画批次（WorkBuddy 交付物，工程侧审查后重建）

- **undefined 属性污染**：manifest 根上没有 linecap/linejoin，解构得
  undefined 被模板写进产物——140 SVG + 35 TSX 全中。显式缺省 round。
- **stroke 硬编码 #1f2430**：140/140 破坏 currentColor 主题继承。改 currentColor。
- **规格对齐**：width=1em + role="img" + aria-label 全量补齐。
- **popin 静默失效**：keySplines 控制点 1.56 越界（SMIL 要求 [0,1]），
  Chromium 整条拒绝该动画；且 scale 锚定原点、居中需改几何（违反铁律）。
  改"浮入"（fade + 上升 2px，样条全在域内）。
- **draw 永久隐形**：基础属性 dashoffset=100 = fail-closed，SMIL 缺位时
  图标永久消失（违反"动画不是可见性的来源"不变量）。改 fail-open。
- **reduced-motion 限制入档**：SMIL 不受 CSS 媒体查询与全局灭活控制——
  agentcss 侧因此**不收 SMIL 批次**（动效走 CSS 路线，reduced-motion
  自动生效），SMIL 批次留在 icon-forge 供其他消费方。

---

## [0.27.17] - 2026-11-18

### Fixed

- **tooltip RTL 翻转谓词按 LTR 几何写死**：start/end 的水平翻转判据读的是
  LTR 的 `left < M`，RTL 下真实溢出永不翻转、无关情形反而误翻转。
  溢出/可容纳判据改为跟随方向计算（RTL 的 start 在锚点右侧 ⇒ 判右缘越界）。
- **tooltip 箭头在 RTL 下背向锚点**：方位类全是逻辑属性（inset-inline-*），
  渲染成哪条物理边跟随**气泡自己**的 direction——气泡挂在 body 下继承
  LTR，RTL 锚点的箭头永远画在错的物理边。定位时把锚点的 direction 写给
  气泡。判据 ⑥ 同步改为"箭头物理边跟随几何 + 气泡在期望的一侧"
  （旧期望表在给箭头背向锚点的 bug 背书），并新增 ⑦b RTL 翻转判据
  （真浏览器：翻类 / 气泡贴锚点 / 箭头有色边）。
- **tooltip 锚点守卫两处**：`document.contains` 对 shadow 树内节点恒 false
  ⇒ shadow DOM 用法下 hover/focus 每次误判"锚点已移除"，改 isConnected
  （老 WebView 退回 contains）；show() 中途触发守卫时后半段会把刚关掉的
  气泡"复活"（重挂监听 + data-state=open）⇒ layoutTip 返回存活与否，
  show 见假即停。类名重写改为只替换自有产权类（外部追加的类保留、
  无变更不写属性）。
- **reveal 动态插入死锁**：enable() 只观察调用时刻存在的元素，之后才进
  DOM 的 `[data-reveal]`（SPA 渲染/列表注入）永远停在 opacity:0。
  观察路径加 MutationObserver 去抖复扫（120ms 合并批量插入，observe
  对已观察目标是规范 no-op，无需记账）；缺 MutationObserver 的老 WebView
  静默跳过。reveal-contract 新增「动态插入有兜底」判据（12→13 条）。
- **nav destroy 回滚越界写入**：init 给列表补的 `tabindex="-1"`、缺遮罩时
  自动建的 `.nav__scrim`，destroy 时全部回收（作者自己写的属性不动），
  destroy 后 root 回到"只是一段普通标记"。nav-drawer 加合成 DOM
  全生命周期判据。
- **`ai icons --group` 是死开关**：分组校验读 manifest 根上不存在的
  `groups` 键 ⇒ 任何值都报"未知分组（可用：）"退出 2，而帮助文本还在教。
  分组清单改为从图标条目推导（manifest 是唯一真值，根 schema 不动）。
  参数解析认领两段式 `--query x` 的值（旧实现把 `--group finance` 的值
  当查询词吃掉）；`--query=` 空串从静默全量改为响亮报错。
- **shot-verdict 自检诚实化**：原"M1~M5 变异探针"并没有把任何规则关掉
  再跑（M1≡③、M3≡② 同参重复），如实改叫对照断言、每条只断言独有性质；
  page-overflow 规则此前自检零覆盖，补用例；计数动态汇报（不再写死
  "8 项"）。四夹具 `body{{...}}` 双花括号死规则修复；container-scroll
  夹具的 max-width:390 在 390 视口永不生效（机制与注释不符），改
  width:100%；集成检查的截图产物落系统临时目录（旧路径静默越过仓库根）。
- **安卓台健壮性**：old-engine 裸 CDP 加超时 / onclose / 关闭即醒
  （旧实现标签页关闭后 await 永久悬挂，run-gate 跟着挂）、console.error
  计入"零 JS 错误"、自带 adb reverse、无设备响亮退出；ime ③
  dispatchKeyEvent 抛错从"静默跳过"改记红；a11y ④ AX 树证据从"DOM 兜底
  近乎恒真"改硬判据；dvh 结果落盘从文档占位符字面量改环境变量路径；
  ANDROID_SERIAL 指向不可用设备时响亮报错（不再照用死 serial）；
  connectPage 命中先重载（上轮残留状态不再造成假红）；run-all 删死导入。
  CDP 建连后无自动重连作为已知限制入档（失败响亮、跨套件可恢复）。
- **CHANGELOG 补账**：0.27.13/15/16 三节是空 TODO、另有一段发版时忘了
  改名的 Unreleased——按提交实况重建（本节也属于补账）。

---

## [0.27.16] - 2026-11-18

### Added

- **图标资产入仓**（`09-assets/icons/`，35 个 Lucide 官方 SVG + manifest）：
  manifest 逐枚带 sha256，溯源到 lucide-static v1.73.0（ISC）；SVG 统一
  后处理（width/height=1em、role="img" + 中文 aria-label，路径几何原样）。
  随包新增 `ai icons` 子命令（按 name / label / keywords / group 四字段查询）。
  图标是纯 SVG 资产，门禁按此适配：coverage-gate 纯资产目录豁免、
  pack-smoke 豁免其 manifest.json、ai-layer-gate 登记 icons 用例、
  START-HERE 补条目说明。
- 配套：DeepSeek Harness 插件新增第 5 个工具 `agentcss_shot`（透传
  `agentcss shot` 的 verdict；插件仓独立维护，不在本包内）。

---

## [0.27.15] - 2026-11-18

### Added

- **ai shot 判定引擎**（`ai/shot-verdict.js`，纯函数零依赖）：溢出/报错数据
  之上固化判定语义——JS 报错→fail、真溢出→fail、设计内滚动→warn、
  采集不完整→fail（判定不可信时不许假 pass）——多宽度聚合取最差档。
  动机：让模型自己读 40 行溢出数据 = 回到"随模型能力自由发挥"；
  verdict 让 agent 直接行动。探针（ai/shot.js）按滚动祖先分类溢出元素
  并接线 verdict。
- **集成反向控制**（`05-audit/shot-verdict-check.js` + 四夹具页）：
  clean / true-overflow / container-scroll / js-error 真跑 shoot()
  断言 verdict——注入缺陷必红、还原必绿；判定规则的离线对照断言
  在 `ai/shot-verdict.js --selftest`。

---

## [0.27.14] - 2026-11-17

### Fixed

- **tooltip 锚点被移出 DOM 时的"飞走"**：SPA 卸载/路由切换后仍开着的气泡，
  layoutTip() 会把全零 rect 钳制到视口左上角。锚点没了提示就没有意义
  ⇒ 整体收掉（与 focus-return 核同款 contains 判据）。

---

## [0.27.13] - 2026-11-16

### Fixed

- **tooltip 锚点被移出 DOM 时的"飞走"**：SPA 卸载/路由切换后仍开着的气泡，
  layoutTip() 会把全零 rect 钳制到视口左上角。锚点没了提示就没有意义
  ⇒ 整体收掉（与 focus-return 核同款 contains 判据）。

### Added

- **tooltip 视口翻转 + 钳制 + 滚动/缩放重定位**：靠近视口边缘时气泡自动翻到
  放得下的一侧（箭头类名跟着换，不指反）、水平垂直钳制在视口内（留 8px 边距）、
  开着期间 scroll/resize 实时重贴（捕获捕获嵌套滚动容器，rAF 节流，hide 摘监听）。
  原先这是 README 如实列出的两条限制（不翻转/不重定位）——现在从"债"变成"已实现"，
  剩余限制只有手写兄弟结构无 JS 一条。翻转判据进 tooltip-check（真浏览器量
  ::after 有色边），桌面上靠右缘放不下翻到左侧、箭头仍指向锚点，全部转绿。
- **老引擎实证台进仓**（`05-audit/android-bench/old-engine.mjs`）：bench28
  （API28 镜像自带 Chrome 69，2018 引擎）+ 裸 CDP（Node 原生 WebSocket 绕过
  Playwright 对旧协议的不兼容——connectOverCDP 发旧引擎不认识的
  Browser.setDownloadBehavior 会断连）。实测 5/5：渲染 / 零 JS 错误 /
  真触摸开 / 再点关。"老 WebView 可用"从宣传语变成机器验证过的事实。
- **keyboard-nav ①②③ 全部升级为红线**：焦点顺序改文档绝对坐标（视口相对
  坐标被逐个 focus() 的滚动扭曲）、sticky/fixed 祖先链豁免（链接自己常是
  static，sticky 在容器上）落地后 14 页 213 元素全归零，达到文件头预留的
  「达标后升级 fail」条件。

## [0.27.12] - 2026-11-16

> 来源：发版后继续推进的四件事——安卓真机门禁入仓、AI 工作流的"最小够用上下文"、
> 键盘顺序判据升级、包内容微调。每一条都配了判据或反向控制。

### Added

- **安卓真机行为门禁入仓**（`05-audit/android-bench/`，26 项命名判据）：真·安卓 Chromium 上跑
  三套契约——真触摸序列（tooltip 700ms 抑制窗、一次点按开/再点关、点外部/Esc/blur 关闭、
  所有权集合）、真 IME 合成（combobox 三层守卫：229 / 标志层 / isComposing，建议列表照常刷新）、
  真无障碍树（select 朗读「字段名+当前值」、tooltip live region）。桌面 Playwright 覆盖不到的
  **事件层事实**，现在有台子、有脚本、有 report.json。有台子的机器发版前跑
  `bash 05-audit/android-bench/run-gate.sh`（无台子自动 SKIP，退出码 2）；CI 不受影响。
  判据清单与台子搭建见 05-audit/android-bench/README.md；发布冻结点补记见 docs/RELEASE-PROCESS.md §4.2。
- **单组件契约卡**：`ai components --json --component=<id>` —— 便宜模型一次只用一两个组件，
  不该吞整份 components.json（60KB+）才能拿到一张卡。未知 id 报错并列出全部可用 id
  （与 enumFlag 同一哲学：拼错参数读成"库里没有"比报错危险）。llms.txt 已补用法行。
- **AI 契约面字节预算**（`ai-surface-budget-gate.py` + `ai-surface-budget.json`）：
  llms.txt + llms-full.txt + components.json + ai/START-HERE.md 是 agent 要吞的全部机器面，
  此前无上限——加组件时悄悄涨，挤占便宜模型的可用上下文。首设 100 KiB 上限
  （实测 91,393 字节，余量 11%），数字放 JSON（被约束的人手里不握数字）、
  调预算走 bumpLog 留账，配三态边界自检。已注册进 check-all 静态层。

### Changed

- **npm 包移出根级 `index.html`**（9KB 的 demo 索引）：README 里的「Save this as
  `index.html`」指的是**使用者自己**要建的文件，不是包里这份；包里那份是文档站
  生成器的产物，文档站与 GitHub 上都有。description 改为中英双语（npm 搜索的
  英文关键词此前完全命中不了）。
- **keyboard-nav ③ 升级为红线**：焦点顺序比对改用**文档绝对坐标**（原视口相对
  坐标被逐个 focus() 的滚动扭曲，量出假倒挂——实测 top=-2286 的"跳序"全是
  测量伪影）+ sticky/fixed **祖先链豁免**（侧栏/回顶链接的视觉位置设计上与
  DOM 顺序解耦，内容在前侧栏在后 = 移动优先的推荐顺序）。豁免后全页归零，
  达到文件头预留的「达标后升级 fail」条件。① ② 仍为报告模式。

## [0.27.11] - 2026-11-14

> 来源：一次独立评审（行为 JS 实测 + 工具链审读 + 真浏览器复现）。
> 每一条都有能红的判据：单测（unit/behavior-cores 新增 13 条）、组件门禁
> （tooltip-check 新增 5 条并修活 1 条假绿）、突变自检（roving 正则跟上双轨判定）。

### Fixed — 行为 JS

- **polyfill 类选择器永不匹配**：closest 补丁里 `!x.indexOf(...) > -1`
  因运算符优先级恒真 ⇒ 没有原生 closest 的老 WebView 上所有按类匹配的路径
  静默失效。改为显式 `=== -1`；SVG 元素（className 非字符串）退回
  `getAttribute('class')`。配 4 条沙箱单测。
- **combobox 截胡外部点击仲裁**：create() 时挂了一份常驻 `when(){return true}`
  的 dismissable 记录，比它先创建的 select / popover 点外部关不掉。
  现在 Esc 份 `outside:false` 常驻（三级 Esc 原样保留），外部点击份随列表
  开/关进出栈。配 6 条 mini-dom 回归测试。
- **combobox 拼音合成期按键劫持**：合成中的 Enter 会把半截拼音提交成标签并清空
  输入、↑↓ 乱跳。compositionstart/end + isComposing + keyCode 229 三层守卫，
  合成期间按键语义让路（建议列表照常刷新）。
- **popover 的 aria-expanded 永远是 false**：open()/close() 现在同步更新，
  Esc / 点外部一并覆盖。
- **select 补上 APG 角色模型**：触发按钮补 `role="combobox"`（aria-activedescendant
  只被复合部件支持）；按钮文案不再吞词中空格（"A 股主板"），typeahead 匹配口径
  单独保留；↑↓/Home/End/Enter/Space 增加 keyCode 双轨（老 WebView 无 e.key）。
- **date-range 真值三连**：input+change 双发按值去重；`valid` 在没有错误槽时
  恒真（改读最近一次校验结果）；「本季度/上月」等快捷区间改为使用时取当前日期。
- **upload 进度按下标寻址错位**：上传中途移除文件会把进度写到另一行的行上。
  改按文件身份（id 映射）寻址，`setProgress` 新增接受 File 对象（数字入口兼容）；
  系统取消拖拽（dragend / 离窗 dragleave）时拖放高亮兜底复位。
- **tooltip 悬停生效**：`attach()` 的气泡挂在 body 上，CSS 的相邻兄弟 hover
  规则永远打不中，JS 又没有任何 mouse 监听 ⇒ hover 一直是死的。现在由
  mouseenter/mouseleave 驱动；触屏合成 mouse 事件被 touchstart 后 700ms 抑制窗
  挡住，触屏仍只走 click / focus。
- **tooltip 第一次点击不再"闪一下就没"**：原先真指针/触屏的点击 = focus 先弹出
  + click 无条件翻转关闭。现在 click 只翻转自己开的气泡 —— 一次点击必是开，
  再点才是关；Esc / 点外部 / blur 照旧能关。
- **tooltip 新增 `Tooltip.detach(el)`，修 attach 泄漏**：原先每 attach 一个元素
  就向共享 `__flDismiss` 栈压入记录且永不销毁。detach 摘净监听、栈记录、
  aria-describedby 与气泡节点；attach 幂等（同元素重复调用不再双注册）。
- **drawer 双开隔离失效**：背景隔离排除的是**所有** `data-drawer-host`，
  双抽屉嵌套时两层同时暴露给读屏。改为只跳过自己这一层（overlay.js 同款修复），
  引用计数保证任意关闭顺序都正确还原。
- **drawer 开抽屉整页横移**：滚动锁无滚动条宽度补偿（overlay 有、drawer 没同步）。
  补上先量后锁 + padding 补偿；transitionend 只认抽屉自己的（子元素冒泡不再截断淡出）。
- **toast 进度条跑到区域左下角**：`.toast` 不是定位元素，`__timer` 的 absolute
  相对 `.toast-region` 定位。补 `position: relative`。
- **tree 的 destroy 不再没收内容**：原来直接清空 root 的全部子节点，销毁即永久
  删除使用者的树标记。现在恢复打开前的原样（快照回写），root 级三份监听一并摘除；
  嵌套 `ul` 自动补 `role="group"`（APG 层级语义，作者已写的不覆盖）。
- **弹层 id 时间戳撞车**：overlay / drawer / dropdown 的生成节点 id 用
  `Date.now()` / `getTime()` —— 同一毫秒批量开两个弹层（自动化测试、框架批量渲染）
  时 aria-labelledby / aria-describedby 指到同一个 id。改模块级自增序号。
- **动作按钮 variant 走白名单**：drawer 原样拼接 `' btn--' + variant`，任何字符串
  都能拼出无 CSS 命中的类名；overlay 的三元链让 ghost 永远到不了。两个组件统一
  白名单（primary / danger / ghost / secondary，未知值退回默认），类型同步
  （`DialogAction.kind` → `variant` —— runtime 与 demo 两处一致读的都是 variant）。
- **typeahead 锚点随焦点同步**（APG Tree View）：核加 `setLast(i)` 同步口；
  原来锚点只在打字命中时更新 ⇒ 方向键挪走后再打字，搜索从旧位置绕回旧节点。
- **toc scrollspy 改文档绝对坐标**：`offsetTop` 相对 offsetParent —— 节标题祖先
  一带 positioning（sticky 头、relative 容器）高亮就错节。改
  `getBoundingClientRect + 滚动偏移`，对定位环境免疫。
- **nav 抽屉兜底焦点生效**：无路可落时聚焦列表本身，但页面写的 `<ul>` 天生
  不可聚焦 ⇒ focus() 静默无效。初始化时给列表补 `tabindex="-1"`
  （只开编程聚焦，不进 Tab 序）。
- **pagination 触屏 hover 粘滞**：一条未门控的 `:hover` 与下方
  `@media (hover: hover)` 里的同规则并存 —— 删除裸写的那条，只留门控块。
- **content 外链 ↗ 提示覆盖段落内链接**：`.prose > a[target=_blank]` 改后代
  选择器（正文链接几乎都在 `<p>` 里，直接子选择器一条都匹配不上）。
- **npm 包排除开发脚本**：`04-recipes/detail-page/verify-skeleton.py` 不再随包
  分发（页内的 `full/partial/null.html` 是文档登记的数据完整度示例，保留）。

### Fixed — 契约与文档

- **精简档 tierA 的"暗色"是白底黑字**：`make-tiersnippet.py` 解析暗色段时
  没剥掉文件末尾的 `@media print` 纸面墨阶块 ⇒ paper/surface 全 `#fff`、
  text 全 `#000`（与 dark-gate.py / contrast.py 同一类事故，唯独这里漏改）。
  修生成器 + 重新生成；新增金丝雀判据（浅暗两段 paper/surface/text-primary
  相同即拒绝生成）与 `--selftest`（合成 fixture 证明 print 尾块不再污染）。
- **types 与运行时双向对齐**：删掉 6 个幻影字段（`SelectOptions.options` /
  `SelectOptions.disabled` / `DateRangeOptions.label` / `.editable` / `.disabled` /
  `AccordionOptions.duration` —— runtime 从不读取，全部走废弃登记册 retroactive
  补登）；`Popover.attach` 补返回句柄、`current` 改为句柄类型；补上 runtime 真实
  存在的 `Select.values/destroy`、`Upload.add` 布尔返回与 `destroy`；
  Accordion 选项改为真实的 `onChange(trigger, open)`。
- **form-validation 行为层正式发布**：校验时机 / 错误汇总 / 焦点管理此前只活在
  demo 的 90 行内联脚本里。现发布为 `form-validation.js`（自动初始化
  `[data-validate-form]`，规则用 `FormValidation.rule()` 注册，汇总条 DOM API
  构建不走 innerHTML）；demo 改为消费正式文件。契约（behaviors 矩阵 / 探针表 /
  事实链 / START-HERE）四处同步登记。
- **tooltip 契约文档对齐真实行为**：默认方位实为 `bottom`（文档误写 top）；
  方位几何表原先与 CSS 相反；`inset-inline-start/end` 被 `resolve()` 接受为别名；
  删掉什么都不做的 `ensureStyle()`；门禁修掉假绿的 Esc 判据（死选择器）并新增
  悬停 / 单击开 / 点外部 / detach 五条红可证判据。
- **ARCHITECTURE 不再断言"全部稳定可用"**：成熟度是逐组件事实，以
  ai/components.json 为准。

### Changed

- **npm 包移出根级 `index.html`**（9KB 的 demo 索引）：README 里的「Save this as
  `index.html`」指的是**使用者自己**要建的文件，不是包里这份；包里那份是文档站
  生成器的产物，文档站与 GitHub 上都有。description 改为中英双语（npm 搜索的
  英文关键词此前完全命中不了）。
- **keyboard-nav ③ 升级为红线**：焦点顺序比对改用**文档绝对坐标**（原视口相对
  坐标被逐个 focus() 的滚动扭曲，量出假倒挂）+ sticky/fixed **祖先链豁免**
  （侧栏/回顶链接的视觉位置设计上与 DOM 顺序解耦）。豁免后全页归零，
  达到文件头预留的「达标后升级 fail」条件。① ② 仍为报告模式。

### Added

- **安卓真机行为门禁入仓**（`05-audit/android-bench/`，26 项命名判据）：真·安卓 Chromium 上跑
  三套契约——真触摸序列（tooltip 700ms 抑制窗、一次点按开/再点关、点外部/Esc/blur 关闭、
  所有权集合）、真 IME 合成（combobox 三层守卫：229 / 标志层 / isComposing，建议列表照常刷新）、
  真无障碍树（select 朗读「字段名+当前值」、tooltip live region）。桌面 Playwright 覆盖不到的
  **事件层事实**，现在有台子、有脚本、有 report.json。有台子的机器发版前跑
  `bash 05-audit/android-bench/run-gate.sh`（无台子自动 SKIP，退出码 2）；CI 不受影响。
  判据清单与台子搭建见 05-audit/android-bench/README.md；发布冻结点补记见 docs/RELEASE-PROCESS.md §4.2。
- **单组件契约卡**：`ai components --json --component=<id>` —— 便宜模型一次只用一两个组件，
  不该吞整份 components.json（60KB+）才能拿到一张卡。未知 id 报错并列出全部可用 id
  （与 enumFlag 同一哲学：拼错参数读成"库里没有"比报错危险）。llms.txt 已补用法行。
- **AI 契约面字节预算**（`ai-surface-budget-gate.py` + `ai-surface-budget.json`）：
  llms.txt + llms-full.txt + components.json + ai/START-HERE.md 是 agent 要吞的全部机器面，
  此前无上限——加组件时悄悄涨，挤占便宜模型的可用上下文。首设 100 KiB 上限
  （实测 91,393 字节，余量 11%），数字放 JSON（被约束的人手里不握数字）、
  调预算走 bumpLog 留账，配三态边界自检。已注册进 check-all 静态层。

### Fixed — MODE=full（组件层）首跑暴露的 5 项

> fast 档跳过的组件层在完整档首跑暴露一批问题，逐项清零后 253 道全绿。

- **select 触发按钮无可访问名**：`role="combobox"` 在 ARIA 1.2 里不支持
  name-from-content —— 可见文字读屏不作数（axe `button-name` critical）。
  paint() 现同步写 `aria-label`（与可见值同串，无覆盖冲突）。朗读序列从
  「组名」变为「当前值」，快照按指引核实更新。
- **form-validation 成功分支页面直接导航走**：正式文件只在失败分支
  preventDefault ⇒ 全部填对提交时，成功提示闪现即逝（clicktest 实测抓到）。
  改为首行无条件拦截（demo 原脚本同款），真提交由使用者在自己的监听里处理。
- **tooltip live region 被外部摘除后播报通道丢失**：幂等 attach 的守卫
  连"重建播报节点"也一并拦掉 ⇒ 实例攥着游离节点，念不出声且无报错。
  新增 `reensureLive()`（幂等路径调用，ensureLiveRegion 自带复用判断）。
- **combobox destroy 的冗余双保险让反向控制失牙**：destroy 与 close() 各调
  一次 releaseOutside() ⇒ 突变删掉任何一份都被另一份兜住，泄漏回归测不到。
  destroy 收敛为单一咽喉（close() 出栈），反向突变瞄准咽喉后 8/8 变异体
  全部有鉴别力；门禁新增「开着时销毁必须弹出共享栈记录」探针
  （document click 监听是全库共享一个，量栈深度不量监听个数）。
- **三个突变夹具跟上代码形状**：roving 的 Home/End（双轨判定）、combobox 的
  destroy（拆核后形状）、proper-noun 白名单（DialogAction/FormValidation/
  FakeElement 均技术词）。a11y-ax 两处朗读漂移核实为预期修复后更新。

### Fixed — 合并前复核轮（0.27.11）

> 交付前由合并方独立复核：逐条读 diff + 真浏览器复现 + 跨解释器复跑两档门禁。
> 三条是**行为缺陷**，两条是**判据自身的缺陷**（它们把缺陷记成了契约），
> 其余是契约/文档与实现不一致。

- **tooltip 的所有权必须是集合，不是单值**：`openBy` 只有一个位置，
  hover 一进来就把 click / focus 那份顶掉。真鼠标实测两个必然错的序列：
  ① click 钉住 → 鼠标移入再移出 ⇒ 钉子丢了（气泡自己关掉）；
  ② focus 还在 → 鼠标移入再移出 ⇒ 气泡消失，而焦点从未移开
  （违反 WCAG 1.4.13「焦点未移开应持续可见」）。
  改为 `{hover, focus, click}` 三份独立所有权：任一持有即显示、全部释放才收；
  blur 收掉 focus 与 click（与 demo 第 5 节的措辞一致），指针仍在时 hover 继续持有。
  tooltip-check 新增判据「钉住与聚焦不被 hover 顶掉」，反向突变（release 改回
  "任一释放即关"）当场变红。
- **select 的可访问名把字段名挤掉了**：上一版为过 axe 直接写 `aria-label = 当前值`
  ⇒ 朗读从 `button "投资主体"` 变成 `combobox "A 股主板"`，读屏只听得懂"选了什么"、
  听不懂"这是哪一项"。改为 APG 的写法 `aria-labelledby="字段名id 值id"`
  （作者已写 aria-labelledby 的接在后面；没有 label 才退回 aria-label）。
  朗读快照变为 `combobox "投资主体 A 股主板"`。
- **`dist-fresh` 绑在压缩器实现上**：同一份字节，zlib 1.3.1 给 3383 B、
  zlib-ng 给 3384 B，而 manifest 的 gzip 数字是**逐字节比对**的 ⇒
  换个解释器就红，且红的方向是错的（喊"dist 旧了"，真相只是压缩器不同），
  会训练人"重建一下让它绿"，顺手把真过期也抹平。manifest schema 升到 1.0.1：
  gzip 数字降级为报表值（`[INFO]` 打印），可比内容（sourceSha256 / bytes / 路径）
  一个字段不少；新增 `toolchain`（python + zlib 版本）做溯源。
  自检加一条"只改 gzip 必须仍绿、改非 gzip 字段必须立刻红"。
  实测 3.13 与 3.14 两个解释器跑 `--check` 现在都是绿的。
- **typeahead 的锚点只接了 1/3**：`setLast` 的口在核里、tree 接了，
  **select / dropdown 没接** ⇒ 游标被 ↑↓ 挪走后，打字仍从"上一次命中项"往后找。
  select 在 `setActive`、dropdown 在 `focusAt`（各自唯一的游标咽喉）同步锚点。
  select-check 新增判据「锚点跟着游标走」（现场造 Apple/Banana/Apricot 三项表：
  锚点对了落在 Apricot，没同步会绕回 Apple —— demo 的选项集测不出这条）。
  ⚠️ dropdown 的 ⑦b 原断言"连按两次 c 停在 Cut"**记录的正是缺陷行为**
  （bug 版首按原地不动、二按才到 Cut），已改为逐步断言：第一下必须到 Cut、
  第二下绕回 Copy。核的 `clear()` 不重置 last 属文件头 ④b 的既定设计，未动。
- **form-validation 补 `destroy()`**：监听原先是匿名函数直接挂的，装得上、摘不下
  （SPA 换页后旧 DOM 不释放），与 select / combobox / drawer 的契约不一致。
  改为登记式挂载，destroy 逐条摘除并解除 `form.fvInstance` 绑定；新增判据
  「destroy 前拦、后不拦，字段 blur 也不再留痕」（突变验证有牙）。
  另外 `data-validate` 写错名字（如 `"emial"`）以前**完全无声**：字段永远绿、
  提交永远过。行为不变（仍不挡提交），但每个未登记的名字 `console.warn` 一次。
- **未知 variant 的兜底两个组件不一致**：drawer 退成裸 `.btn`、overlay 退成
  `.btn--secondary` —— 同一张白名单、同一句注释，外观却不同。统一退成裸 `.btn`
  （与 toast 的"认不得就不加修饰"一致），并对每个未知值告警一次。
- **nav 静态导航不再被注入 `tabindex="-1"`**：那段属性只为"抽屉没有可聚焦项时的
  兜底焦点"服务；没有 toggle 的静态导航没有 open()，凭空改作者的 DOM 属于越界。
- **契约文件与类型声明的格式/笔误**：`ai/behaviors.json` 8 处缩进断裂
  （4 处顶格、4 处多缩进，JSON 合法但格式坏）、`ai/deprecations.json` 补末尾换行；
  `types/index.d.ts` 的 `data-dr_preset` → `data-dr-preset`（运行时是连字符），
  并改正它旁边那句误导性说明（presets 是"只渲染列出的项"，不是"DOM 里没有就忽略"）；
  `FormValidationApi.init()` 的返回类型补上 `destroy()`。

---

> **两处基线重录，边界都写清楚**：
> · `size-baseline`：变的**只有本轮改过的那 7 个文件**（其余 65 个数字一字未动），
>   gzip 合计 366,949 → 369,684 B（+0.75%；总预算 ±5%，绝对 +16 KB）。
>   其中 3 个文件单文件涨幅超 5%，是因为它们本身只有 3.8–10.6 KB
>   （5% ≈ 190–530 B），而脚本里另有"单文件涨 1 KB 才拦"的绝对门槛 ——
>   两条判据对小文件互相矛盾，按后者（绝对增量）重录。
> · 视觉基线：109 张（47 浅 / 47 暗 / 15 RTL）。**只改代码那一轮 PNG 零变化**；
>   改 tooltip demo 文案那一轮变了 2 张（高 +107px，就是新增的两行字）；
>   版本号进文档站后再录一次，PNG 仍为同一组。

## [0.27.10] - 2026-11-08

> 两份独立的外部审计（AI 工具链 / CSS 与交付卫生 / 行为 JS / 主理人复核）
> 报了一批"违反自己定的标准"的问题。这一版逐条复核后修复：**属实的修，
> 误判的留证据不改**。每一条都配了能红的判据。

### Fixed — 安全

- **补丁 API 的原型污染**（`ai/patch.js`）：`update` 的 `id="__proto__"` 会让
  `work.nodes['__proto__']` 取到 `Object.prototype`，绕过"节点不存在"守卫后
  直接写进原型链 —— 一次 `apply` 就能污染整个进程。现在：保留名
  （`__proto__` / `constructor` / `prototype`，覆盖 `id` / `parent` /
  `node.id` / `set` / `unset` 五个入口）明确拒绝 + 无原型对象承载。
- **`ai/validate.js` 的原型链查找**：`k in data` 与 `props[k] !== undefined`
  在字段名撞上 `Object.prototype`（`toString` 等）时给出错误答案，缺字段检查
  被静默跳过。改用 `hasOwnProperty`。
- **`model-viewer` 的 URL 查询参数可注入任意脚本**：`?three=` / `?gltf=` /
  `?orbit=` 原样进 `<script src>` ⇒ 构造链接 + 点一次"加载"即在本站源执行
  任意 JS。现在覆盖值只接受**同源相对路径**（拒绝 scheme / 协议相对 /
  反斜杠 / 控制字符），绝对 URL 退回默认值。`SECURITY.md` 的 sink 表补记这一面。

### Fixed — 行为

- **drawer 嵌套时的背景隔离**：`setBackgroundInert` 无引用计数 ⇒ 内层关闭会
  解除外层的 `inert`，外层还开着背景却能交互。改成与 `overlay` 同构的
  引用计数 + **记原态**（`aria-hidden` 原值也一并还原）。
  `drawer/README.md` 里那句"背景 inert 用 lockCount 计数管理"是**错的**
  （`lockCount` 只管滚动锁），已改为如实描述。
- **`closest` 死兜底**（`dropdown` / `select` / `tree` 共 4 处）：
  `e.target.closest ? closest(...) : null` 让本地兜底永远跑不到 ——
  没有原生 `closest` 的旧 WebView 里，鼠标点菜单项/选项/树节点全部失效，
  点树箭头还退化成"选中"。helper 自带原生/兜底判断，直接调即可。
- **`date-range`**：`errBox` 是可选节点，但 `errBox.id = id` 没守卫 ⇒
  缺错误槽 + 只填一端日期 = TypeError 把正常输入路径炸掉。
- **`upload`**：change 路径忽略 `writeFiles` 返回值 —— 老 Safari 上没有
  `DataTransfer` 构造器时写回失败，界面显示"已拒收"但文件仍会被提交。
  现在与 drop 路径一致：写不回去就明说不可用。
- **`pagination`**：焦点在 `document.body`（页面默认态）时方向键 / Home /
  End 被翻页吞掉并 `preventDefault` ⇒ 整页滚动键失效。现在只在本组件内响应。

### Fixed — 几何 / RTL

- **`switch`**：逻辑定位（`inset-inline-start`）+ 物理位移（`translateX(+行程)`）
  ⇒ RTL 下滑块滑出轨道。行程变量 `--sw-travel` 落实成真变量（此前只写在注释里），
  RTL 下取负。
- **`nav`**：抽屉 `inset-inline-end: 0` + 收起 `translateX(100%)` ⇒ RTL 下
  抽屉从视口外**移进**视口盖住内容。补 RTL 覆盖。
- 新增门禁 `05-audit/rtl-geometry-gate.js`：量真实几何（等过渡结束再读），
  覆盖 switch 行程方向与 nav 收/开位置。像素基线只偶然覆盖到 nav，
  switch 完全没覆盖 —— 这类错不报错、不溢出、不触发行为契约。

### Fixed — 文档与数字

- **`tokens` 的 gzip 起步价三处三值**：英文 README 2.6 KB、中文 2.1 KB、
  `COSTS.md` 3.1 KB（只有它对，实测 3144 B）。现在两个 README 都写 3.1 KB，
  并且 **`dist-cost-gate.py` 会去读这两句话**：数字一漂就红。
- **README 的"两种构建"表是假的**：实测 49 个 dist CSS 全是单行压缩版，
  `.min.css` 从 0.9.0 起就不存在了。改成如实的三种形态（CSS 压缩 /
  JS 只剥注释 / 源码树留注释）。
- **`llms.txt`**：`behaviors.json` 是**四个**核（没有 scroll lock）；
  "其余子命令都是只读"对 `pdf` 与 `patch -o` 不成立。

### Added

- `ai-layer-gate.js` ⑨¹–⑨⁸：原型污染（patch 两处 + validate 一处）、
  `pitfalls --scope/--tag` 拼错必须 exit 2、`--version`、`--json` 取值严格、
  `shot` 两条失败路径形状一致。
- `pattern-behavior-check.js` D1–D4：嵌套抽屉的 inert 引用计数与原态还原。
- `rtl-geometry-gate.js`：如上。
- `dist-cost-gate.py` 新增"README 里的 tokens 数字必须与实算一致"。

### 复核后**未改**的（审计误判或不属于本库范围）

- 审计报"`shot` 缺 `--src`"—— `shot` 本来就不接受 `--src`（用位置参数），
  报"不认识开关"是对的。
- 审计报"`benchmark/models/` 只有参考解法"—— 这是既定事实，门禁一直如实
  标 `UNVERIFIED`，不是缺陷。

## [0.27.9] - 2026-11-07

### Fixed

- **`--network-policy=strict` 在开了系统代理的机器上会拒绝所有公网渲染。**
  实测本机 `127.0.0.1:7897` 代理下，Chrome 把域名交给代理，
  `Network.responseReceived.remoteIPAddress` 一律是 `127.0.0.1`，响应层把它
  判成"内网访问"；同一原因下 `--host-resolver-rules` 也不生效（DNS 由代理做）。
  现在响应层对「环回 IP + 公网域名 URL」放行，对非环回私网 IP 与环回 URL
  仍拒绝；导出结果新增 `networkPolicyDegraded` 字段，代理环境如实为 `true`，
  不假装三层防护满血。`docs/PRINT.md` §8.5.1 明写降级边界。
- `network-policy` 门禁补 3 条代理分界判据（不误伤 / 仍拦 / 非环回私网）
  与 1 条降级字段接线判据。真实公网页面端到端复测：`strict` 与 `off`
  导出均为 57144 字节，`degraded=true`。

---

## [0.27.8] - 2026-11-07

### Added

- **可选 `--network-policy=strict`**：渲染远程页面时，导航前解析域名并要求
  全部 A/AAAA 为公网，把公网 IPv4 用 Chrome 的 `--host-resolver-rules` 固定住；
  浏览器侧用 `Network.setBlockedURLs` 拦私网字面量；渲染期间复核请求、
  重定向两端与真实远端 IP，发现越界就不产出 PDF（结论 `network-policy`，
  旧文件不变）。默认 `off`，不传时行为与从前逐字一致。
- 新增 `network-policy` 门禁：私网 / 等价 IP 表驱动、可注入 resolver 的
  DNS rebinding 五分支、内存变异探针、渲染路径接线检查。
- `pdf-export` 新增 E23–E25：新策略零回归、远程环回被拒且旧 PDF 不变、
  非法值判 `usage`。

### Fixed

- **`bump-version.py` 发版时漏刷新三个衍生文件**：它改了
  `docs/ACCESSIBILITY.md` 的声明版本，却不重生成 `guide/` 46 页、
  `llms-full.txt` 与 `facts.json`，CI 的 pages / gate 因此各红一轮。
  现在 bump 自己跑三个生成器并现算复验。
- **`bump-version.py` 自检失败仍 `exit 0`**：它调用 `release-gate.py` 只打印
  FAIL。现在把退出码传出来；同时给 `release-gate.py` 加
  `--allow-missing-tag`，只豁免「tag 尚未打」这一种预期中间态，
  浅克隆 / 轻量 ref / source-commit 不符 / 未被远端包含等真问题照常判红，
  并配 7 条反向控制。打完 tag 仍须再跑一次不带开关的版本。

---

## [0.27.7] - 2026-11-07

### Fixed

- **PDF 导出判定失败时不再改写已有的旧 PDF。** 此前「超出页数预算」和「页树两套读法不一致」
  两个判定发生在最终路径被替换之后：命令返回失败，旧 PDF 却已经换成了新产物。
  现在文件头、页树一致性、页数预算全部在暂存文件上判完，通过后才原子替换；
  任何失败都让旧文件逐字节不变，完整的新 PDF 另存到同目录隐藏诊断文件，
  路径写在报错里，也在 `--json` 的 `artifact` 字段里。
- **影响使用者的变化**：`--max-pages` 触发失败后，输出路径不再是可直接取用的那份
  新产物（它保持原样）；要拿完整产物请读 `artifact`。

---

## [0.27.6] - 2026-11-07

### Changed

- **发布链路回到 OIDC，`latest` 重新带上 provenance 签名。**
  0.27.5 是在仓库改名之后发的：npm 上的 trusted publisher 当时还绑在旧仓库名上，
  OIDC 不匹配 ⇒ 只能用个人 token 手工 `npm publish`。那样发出去的包**没有
  provenance**：`dist.attestations` 为空，谁发布的、从哪个提交构建的都无法验证。
  现在 trusted publisher 已指向新仓库与 `release.yml`，本版由 GitHub Actions
  用 OIDC 现换短期凭证发布，签名里带 `gitCommit`。

- **本版除版本号与本文外无代码变更。** 组件、令牌、类名、导出全部与 0.27.5 相同。

### 影响谁

- **装包的人**：代码无变化，多一份可验证的构建来源。`npm audit signatures`
  可以核对「这个包确实是从该仓库的那个提交构建的」。
- **发版的人**：不再需要本地 `npm publish`，也不需要长期 token —— 打 tag 即可。
  代价是 npm 上那条 trusted publisher 必须与新仓库名、工作流文件名严格一致，
  改任一项都要同步（改仓库名时踩过，见 0.27.5）。

---

---

## [0.27.5] - 2026-11-06

### Changed

- **仓库与 npm 包名统一为 `agentcss`。** 此前 GitHub 仓库叫 `frontend-lib`、
  npm 包叫 `agentcss` —— 同一个东西两个名字。这个分离的代价已经真实发生过：
  文档里教人 `npm install frontend-lib`，装到的是别人 2017 年的包。
  这次把仓库迁到与包同名的新地址，包名与仓库名从此一致。
  **旧仓库原样保留为只读快照** —— GitHub 的仓库改名不会重定向 Pages，
  所以没有用"改名"而是"新建仓库 + 保留旧仓"：旧站点地址、旧版本包里指向
  旧 Pages 的链接，都还能打开。
  站点根路径由 `/frontend-lib/` 改为 `/agentcss/`（影响 `404.html` 与所有
  演示页里的绝对路径）。

### Fixed

- **`pkg-name-gate` 在包名与仓库名相同时会静默跳过判据 C。**
  它原来的写法是"仅当仓库名 ≠ 包名时才检查「把仓库名当包名」"。
  名称统一后这个条件恒假 ⇒ 判据 C 整段空转：门禁还是绿的，但什么都没查。
  这比报错更危险。改成两条来源合并：旧名 `frontend-lib` 硬编码进
  `LEGACY_NAMES`（永久禁入 —— npm 上那个名字仍是第三方的包），
  仓库名推导保留（将来若再分叉仍然生效）。

### 影响谁

- **装包的人：零影响。** 包名、入口、类名、令牌名一个都没动。
- **引用仓库地址的地方**：旧仓库地址会 301 到新仓库；
  Pages 旧地址不重定向，但旧仓库还在，旧站点仍可访问。
- **站点根路径**：从 `/frontend-lib/` 改成 `/agentcss/`。自己写死过绝对
  路径的下游页面需要跟着改。

---

---

## [0.27.4] - 2026-11-06

### Fixed

- **`.rep__fig` 里的图没有宽度约束，纸面上会溢出页面。**
  实体打样第 5 版实测：1920 px 的界面截图放进 `.rep__fig`，屏幕上只是撑开滚动条，
  纸上按原始像素铺开、占了近半张 A4，把相邻那张图挤没。
  根因不是打印：`.prose img` 早有 `max-width` / `height` / `display` 三条，
  `.rep__fig` 漏了 ⇒ 同一份库里"正文里的图"和"图表里的图"是两套行为。
  补在基础层（不是 `@media print`），屏幕与纸面同一条规则。

- **表格图容器允许断页后，表题留在上一页、表跳到下一页。**
  `.rep__fig--table` 的 `break-inside: auto` 解决的是"整块 avoid 会把放得下的表推走"，
  但它把表题也放了出来 —— 读者先看到"表 1 · …"，翻过去才有表，比整块跳页更糟。
  补 `.rep__fig--table > .rep__cap--table { break-after: avoid }`：
  `break-inside` 管的是"自己内部别断"，`break-after` 才管"我和后面那块别分开"。

### 影响谁

- **屏幕：只有会用 `.rep__fig` 放位图的页面变**（图被容器约束，不再撑破）。
  109 张视觉基线逐字节未变 —— 现有演示页没有这种用法。
- **纸面：同上，外加表题不再与表分离。**

---

---

## [0.27.3] - 2026-11-06

### Changed

- **打印墨阶：三级灰压到纸上能打实，页面背景归零。**
  起因是实体打印打样 —— 屏幕上层次分明的浅灰，纸上像"缺墨"。
  机制：600dpi 激光是二值设备，`#606770` 要留 9% 白点才能凑出那个灰度，
  白点落在 9pt 汉字的横画里就成了针孔；`#e2e5e9` 的表格线覆盖率只有 23%，
  打出来是虚线。判据的**量级也设错了**：原来的门槛 4.5:1 是屏幕标准，
  `#606770` 以 5.33:1 一路绿灯。

  改动在 `tokens.css` 的 `@media print`，只动令牌不动组件：

  | 令牌 | 屏幕 | 纸面 |
  |---|---|---|
  | `--paper` / `--surface*` | `#f6f7f8` 等 | `#fff` |
  | `--text-primary` | `#15181c` | `#000` |
  | `--text-secondary` | `#4f555e` | `#1f2328` |
  | `--text-tertiary` | `#606770` | `#33383f` |
  | `--border-decor` / `-str` | `#e2e5e9` / `#c8cdd4` | `#8f959d` / `#5f646c` |
  | `--danger` / `--warning` / `--success` / `--info` | 5.4–6.4:1 | 10:1 以上 |
  | `--dir-up` / `--dir-down` | `#c0392b` / `#2f6b3a` | `#7d1c11` / `#1c4526` |

  三档灰在纸上**都是纯黑**，层级改由字号/字重/位置承担。

- **`ai pdf` 不再打印背景。** `printBackground` 从 `true` 改成 `false`。
  原来设 `true` 是为了"保住文字色不被 Chromium 改写"，但那个观察不适用于
  CDP 直调（实测三个文字色一个都没被改）。代价是 `.page` 的 `#f6f7f8`
  跟着上纸：正文区铺一层 7.4% 网点，整页纯白像素只占 24.7%，改后 95.7%。
  ⚠️ 靠底纹表达的元素（代码块、提示框）在纸上会变成纯文字 —— 这是有意的。

- **图表在纸面改靠线型区分，不靠颜色。** `09-assets` 五个分类色的相对亮度
  是 0.075 / 0.143 / 0.114 / 0.127 / 0.103，黑白之后灰度是
  29 / 45 / 38 / 41 / 35 —— 全挤在 16 级内，纸上分不出。
  `scientific-plot` 的打印样式改为：五条线同色（`#15181c`）、
  实线/长虚/点线/点划/长点区分，误差带只留第一条，图例色块改成同款线型框。

- **图框改成 hairline（`--rule-hair`），不再用 `--border-decor`。**
  第一轮打样后拿到纸：图框"几乎不可见"。不是颜色浅，是**覆盖率**——
  0.5pt 的线在 600dpi 下只有 4 个点厚，52% 覆盖意味着每 2 个点留 1 个白点，
  打出来是半色调虚边。线条没有"笔画内部"可以藏白点，比文字更早崩。

  ⇒ 新增令牌 `--rule-hair`（纸面恒定 `#000`，100% 覆盖），
  `report.css` 的 `@media print` 给 `.rep__fig` 里的图加
  `outline: 0.5pt solid var(--rule-hair)`。用 `outline` 不用 `border`：
  border 会撑大盒子，100% 宽的图会溢出正文栏。

- **`--accent` 也压到 `#000`。** 这是"对比度过关、纸面不对"的第二种情形：
  `#1b4d8f` 是 8.4:1，过得了 7:1 的门槛，判据不会报它；但相对亮度 0.075、
  纸面覆盖率 96%，黑白输出后**比正文还浅**，"强调"反而比正文弱。
  打样里三条迷你趋势图就是蓝的，纸上成了三道浅灰。

- **三级文字令牌统一成 `#000`。** 原来留了 `#000` / `#1f2328` / `#33383f`，
  三个的纸面覆盖率都是 100%，7.4pt 下肉眼零差异 —— 留着只会让人以为还能再调深。
  纸上不分级，就是不分级。

- **满配样张重做**（`05-audit/fixtures/print-quality/`）。第一版有两处错：
  ① 图框用夹具自造的 `#b6bcc4` + 0.5pt，绕过了库，所以"纸上看到的就是库的输出"不成立；
  ② 两张图一个 320×200 一个 1280×800，变量不止一个。
  现在夹具只用库的 `.rep__fig` / `.rep__cap`；两张图是**同一设计**的 2x / 4x
  （640×400 @214dpi / 1280×800 @428dpi），都有框、都能读，只差锐度。

### Added

- **`print-gate` 的对比度门槛 4.5 → 7。** 依据：印刷排版学给印刷品的下限是
  Michelson 对比度 0.7（≈7:1），WCAG 2.2 SC 1.4.6 对打印件同样建议 7:1。
  配合上面的墨阶，受管页面的最低值从 5.44:1 提到 **8.38:1**。

- **位图分辨率判据（警告级）。** 从 PDF 产物算"像素宽 ÷ 纸上英寸"，
  低于 300 dpi 报警，`--strict` 下判失败。实测满配样张里 320×200 的截图
  打在 65mm 上是 **125 dpi**，放到 93mm 上只有 **87 dpi**。存量素材是 1x 的，换图不是改 CSS 能解决的，
  所以先做成"不再无人知晓"。

- **`05-audit/fixtures/print-quality/`：一份满配样张。**
  三线表 + 矢量折线（含误差带、网格）+ 迷你趋势图 + 两张位图，
  四类"上纸会变样"的东西同页。既是人工验的样本，也是判据的活标本。

- **`docs/PRINT.md` 新增第五节「纸面墨阶」**：覆盖率换算、令牌对照、
  黑白降级、位图 dpi、怎么自己验、已知局限（实体打样、彩色打印、
  语义色的非颜色编码都没有覆盖）。

### 影响谁

- **屏幕：零变化。** 所有改动都在 `@media print` 或导出参数里，
  视觉基线 109 张截图逐字节未变。
- **打印：全部变。** 更深、更白、更少网点。页数不变。

---

## [0.27.2] - 2026-11-06

### Added

- **`package.json` 多了 `companions` 字段：明确声明「本项目自己的兄弟仓库」。**
  起因很具体：README 想链到只做适配、不含组件的插件包
  [`dsh-plugin-agentcss`](https://github.com/owain323/dsh-plugin-agentcss)，
  而仓库自检里的「自有域名」判据只放过本仓地址 ⇒ 一条正常外链被判成泄漏。
  放开的方式是**逐个声明**，不是放宽判据：声明的地址放行，同一账号下
  **没声明**的仓库照旧红，裸名字（没有 `https://`）等于没声明。
  这三条边界各自有正反例，跑 `leak-scan --selftest` 能看到。
  与使用者无关 —— 不含任何运行时改动，所以按修订号发。

### Changed

- 两份 README 的「文档」区补了一条：`ai/` 是给自动化用的命令行入口
  （`ai components` / `ai scaffold` / `ai check` / `ai pdf` / `ai shot`），
  并给出上面那个适配包的位置。
- `CONTRIBUTING.md` 新增一节「想在文档里链到兄弟仓库：先声明 `companions`」，
  写清三条边界（只认 `https://` 地址 / 声明一个放一个 / 豁免的是地址，不是账号名）。

---

## [0.27.1] - 2026-11-06

### Added

- **`ai pdf` 有了就绪契约：`--wait-ms`（0–60000，默认 800）与
  `--ready-selector=<CSS>`。** 导出顺序固定为：页面 `load` → `document.fonts.ready`
  → 可选可见元素 → 额外等待 → 固定动画终态 → `Page.printToPDF`。
  选择器在打印媒体下必须可见且有尺寸 —— 只存在但 `display:none` 不算就绪。
  整个导出默认 60 秒总预算，超时是明确失败（退出码 4），不是"等一下大概就好了"。

### Fixed

- **PDF 导出不再把旧文件当成本次成功。** 导出改走共享零依赖 CDP 管道
  （`ai/cdp.js`，截图与 PDF 共用）。浏览器只写暂存产物，先验 `%PDF-` 文件头与页树，
  再原子替换最终文件；浏览器失败、超时、非法参数或暂存产物无效时，已有 PDF
  逐字节保留，结论明确为失败。未捕获 JS 异常随 `jsErrors` 返回。
  超页数预算仍是另一种结果：保留完整的新 PDF 并返回 `over-budget`，绝不静默截断。
- **纸张不再吞下淡入面板或单独多出空白尾页。** Tabs 在 print 媒体下取消动画／过渡
  并让 `opacity` 落到 1；`.page` 在 print 媒体下去掉屏幕最小高度与末尾内边距。
  真实金融长文由 8 页（两页空白）修为 7 页，且每页都有文字。新增延迟内容、旧文件哈希
  保护、有界超时与真实长文逐页内容、崩溃结论形状与临时文件清理判据（E14–E20）。
- **修正 AI 入口文档漂移。** 暗色查询统一为 `--set=dark`；区分 `check` 的 HTML/JSON
  输入与 `diff` 的 JSON 输入；零模型 Benchmark 记录明确为 `3 / UNVERIFIED`。

## [0.27.0] - 2026-11-06

### Added

- **`ai check <page.html>` —— 校验产物，而不只是计划。**
  此前 `ai check` 只吃 `doc.json`（节点类型、组件档位），管不到"写出来的那一页"。
  新增 16 条判据，查的都是**不会报错、只会静默失效**的东西：
  类名库里没有 / 类名库里有但这页没引到定义它的样式表（指名到文件）/
  引的样式表一个都读不到 / `<img>` 缺 `alt` / 表没有可访问名称 /
  `th` 缺 `scope` / id 重复 / 标题跳级 / 表单控件没有可读名称 /
  `target="_blank"` 缺 `rel="noopener"` / 缺 `lang`、`charset`、`viewport`。
  纯静态：不联网、不启动浏览器。按扩展名分派，`check x.json` 的行为不变。
- **`ai shot <page.html> --out shot-{width}.png` —— 出 PNG。**
  用 Chrome 的调试管道（不开端口、不打包浏览器）把视口**设成**要的宽度，
  再截图。为什么不用 `--window-size`：Windows 上窗口有最小宽度，
  `--window-size=390` 实际按 500px 排版、只按 390 裁一刀 —— 图是好的，
  内容不对，且不报错。输出里同时给出横向溢出（指名元素）、内容高度与 JS 报错。
  同一台机器、同样参数两次逐字节一致（门禁验的就是这条）。
- **`ai scaffold <版式> --out page.html` —— 三个最小壳**（`report/finance`、
  `report/technical`、`report/magazine`）：只给正确的骨架与必有件的位置，
  不含内容。三个壳都由门禁跑一遍 `ai check --recipe=<自己>`。
- **`ai/recipes.json`** —— 版式"必有件"的机器可读事实：能从标记判定的写进
  `requires`（少一件就报错），判不了的写进 `unchecked`（只打印，不判过）。
- **`prose-gate`** —— 检查页面的**可见文本**：未渲染的 `**加粗**` / 反引号 / `](链接)`、
  整页括号不配平（通常是把 `（…）` 切断），以及生成器是否切在语义边界上。
  自带反向控制：四类注入必须全部抓到，注释与代码块里的同样字符不许误报。
- **诊断可分辨**：`npm pack` 失败时 `pack-closure` 会打印 npm/node 版本、cwd、
  stdout/stderr 尾，并区分"产品失败（package.json 坏了）"与"清单没拿到（无法判定）"；
  `check-all.sh` 在 `node` 不在 PATH 时一次性说明并整体退出 `3`，
  而不是让 5 道 python 门禁各抛一个 `WinError 2` 堆栈。

### Changed

- **退出码统一成一套，并且可以按码分支。** 以前同一个 `--profile` 写错，
  `pdf` 给 2、其它子命令给 1；而 `1` 同时表示"页面有错"和"工具崩了"。
  现在全 CLI 一张表：

  | 码 | 含义 |
  |---|---|
  | 0 | 通过 |
  | **1** | **判定不通过**（页面/文档确实有错 —— 是结论，不是工具坏了） |
  | **2** | 用法错误（开关名、取值、重复、空值） |
  | 3 | 环境不具备（没有浏览器 / 没有 node） |
  | 4 | 渲染失败 |
  | 5 | 超出预算（产物完整） |
  | 6 | 工具内部错误 |

  失败的 JSON 也统一成**一种形状**：`{"ok":false,"command","error":{"kind","message"}}`
  （`pdf` 以前发的是顶层 `code`/`message`，调用方得写两个分支）。
- **枚举开关的非法值一律报错，不再退化成"空结果"。** 以前：

  ```
  ai tokens --set=not-a-theme --json      → stdout 是字面量 undefined，退出码 0
  ai tree   --set=not-a-theme --json      → 同上
  ai components --maturity=not-a-level    → []，退出码 0
  ```

  对 Agent 这不是"没输出"，而是**错误的控制流**：它会把拼错的参数读成
  "这个库没有 beta 组件"，然后据此写结论。现在非法值 / 空值 / 同一个开关给两次
  / 开关后面吞掉另一个开关，全部 `2` 退出，并在 message 里列出合法取值。
  合法取值**从数据现算**（`profiles.json` 的 `allowedMaturity`、`tokens.json` 的
  `sets`、`tokens.tree.json` 的 `meta.categories`、`recipes.json` 的版式），
  不在这里另抄一份。
- **与本命令无关的开关不再被静默忽略。** `ai components --set=dark` 以前退出码 0、
  什么都不说 —— 调用方会以为"按 dark 过滤过了"。现在每个子命令声明自己认识的开关
  （`ai/cli.js` 的 `FLAGS` 表），不认识的给 `2`。
- **`ai check <page.html> --profile` / `--medium` 明确报错**：这两个开关只对
  `doc.json` 有效。以前静默忽略 ⇒ 调用方以为"按 strict 档查过了"。

### Fixed

- **Schema 校验器实现了 `uniqueItems` 与 `not`。** 这两个关键字一直挂在
  "已实现"白名单里却没有实现：`validate({type:'array',uniqueItems:true},[1,1])`
  返回 `ok:true`，`validate({type:'number',not:{const:1}},1)` 同样。
  白名单只保证"允许出现"，不保证"真的校验" —— 现在逐个关键字都有正/负契约用例，
  新加关键字却不写用例，门禁直接红。
- **能力预扫从 4 份 schema 扩到全部 8 份。** 以前只扫 contract/components/tokens/patch，
  `behaviors` / `deprecations` / `tokensAudience` / `tokensTree` 从来没被扫过 ——
  它们里面出现未知关键字也不会有人知道。扩上去当场撞出一个真 bug：
  `patternProperties` 的**键是正则**，被当成关键字检查，于是
  `tokensAudience` 报"用了没实现的关键字"（schema 本身完全合法）。
- **生成器不再按字符硬切句子。** 首页摘要以前是 `purpose[:56]`，于是
  `delta` 结尾是「会计正负是 ta」、`timeline` 是「颜色在」，首页还因此括号不配平。
  现在按语义边界切（句末标点 > 分句边界 > 硬切 + 省略号），并且括号必须配平。
  `aria-label` 里的小节名走同一条规则 —— 读屏会把它逐字念出来。
- **可见文本里不再有未渲染的 Markdown。** 修了 5 处：
  `timeline` / `drawer` / `app-shell` 的 `**加粗**`，`responsive-demo` 与
  `report` 页里的反引号代码；另有 `guide/app-shell.html` 的一个孤立 `**`
  （源头是 `04-recipes/app-shell/README.md` 里一处没闭合的加粗）。
- **`md-render.py` 产出的表格补 `scope="col"` 与可访问名称**
  （取最近一节的小节标题作 `aria-label`）。此前每一份从 Markdown 出来的页面
  都缺这两件 —— GFM 的表格语法里没有它们可写，而缺了不会报错，
  只会让读屏用户听到一串没有表头的数字。
- `04-recipes/longform/content.html` 随之重生成（差 4 行，纯属性）。

## [0.26.0] - 2026-11-04

这一版有两类改动：**修外部审计确认的缺陷**，以及**新增三个公开能力**
（文案覆盖、HTML 净化钩子、toast 上限）。升级不需要改代码 ——
新增能力都有默认值，且默认值与 0.25.6 行为一致。

### Added

- **文案本地化**：`labels` 可以覆盖用户可见 / 读屏会念到的文案。
  逐实例入口 `Overlay.toast({ labels })`、`Drawer.open({ labels })`、
  `Pagination.create(node, { labels })`、`new Upload(root, { labels })`、
  `Select/Combobox/Dropdown/Tree/DateRange.create(root, { labels })`；
  属性自动初始化的 `Tooltip` / `ModelViewer` 用模块级 `setLabels()`。
  **不传时输出与 0.25.6 逐字相同**。`bar.draw` 的文案覆盖叫 `text`
  （它的 `labels` 早就是 X 轴标签这个数据参数）。清单与已知剩余项见 `docs/L10N.md`。
- **HTML 净化钩子**：`Popover.setSanitizer(fn)` / `Drawer.setSanitizer(fn)`，
  也可逐次传 `sanitize`。默认**不改变行为**（仍按"调用方已净化"处理）——
  静默自动净化会让既有页面里的 `<b>` / `<svg>` 突然消失。边界见 `SECURITY.md`。
- **toast 同屏上限**：`Overlay.toast({ maxVisible })`，默认 4，`0` = 不限。
  超出时摘掉**最旧的**一条（此前无上限，20 条并发提示会把屏幕铺满）。
- `types/index.d.ts`：新增上列文案类型与 `ToastOptions` / `DialogOptions` /
  `PopoverOptions` / `DrawerOpenOptions` / `UploadOptions` / `DropdownOptions` /
  `NavOptions`；把 `ModelViewer` 从"构造函数"改正为 `{ update, refresh, setLabels }`
  （按旧声明写 `new window.ModelViewer(el)` 会在运行时抛 TypeError）。

### Fixed

- `longform` 配方页：`.prose > img` 是**直接子代**选择器，而 Markdown 渲染出的图片
  在 `<p>` 里 ⇒ `max-width:100%` 从未生效，600px 宽的图在 375px 视口横向溢出
  246px、320px 溢出 301px。改为后代选择器（`> a` 在 0.9 踩过同一个坑，这次同一个坑换了标签）。
- 可滚动的 `.table` / `.table-wrap` / `<pre>` / 图框在窄屏下**键盘进不去**
  （WCAG 2.1.1）。补 `tabindex="0"` + `role="region"` + 「内容名（可横向滚动）」为名的
  可访问名；图类用 `aria-labelledby` 指向 `<figcaption>`，不手写第二份文案。
- 浏览器自动发现：Playwright 1.6x 的缓存目录名（`chrome-headless-shell-win64/` 等）
  与代码里的候选**一个都不匹配**，此前靠系统 Chrome 兜底才跑得通。改为按可执行文件名
  有界递归 + 读 `chromium.executablePath()`，并补 `%LOCALAPPDATA%` 路径。
- 三处判据把"文本里出现过的字样"当成"当前生效的现状"：`contrast.py` 把注释里的旧色值
  当真值、把 `@media dark` 块之后的浅色定义卷进暗色范围；`wiring-check.py` 把
  `<style>` 里的 CSS 选择器当接线；`delta-check.js` 把 `<pre>` 里的用法示例当成
  页面真的用了 `data-market`。三处都改成只看**会渲染 / 会执行**的结构。

### Changed

- 开发依赖 `puppeteer-core` 23 → 25（`npm audit` 从 9 high 到 0），CI 增加
  `npm audit --omit=dev --audit-level=high`。
- 根导出补显式 `import` 条件；README 讲清"运行时是 ESM、`engines>=18` 只代表语法可用，
  `require()` 需要 Node ≥ 22.12"。

### 新增 / 加强的门禁

- `i18n-labels`：静态禁止「中文字面量直接进 `aria-label` / `textContent` / `el()` 文本位」，
  并在真浏览器里传 `labels` 断言 DOM 真的变了、不传时仍是中文。
- `md-inline-gate`：`md-render.py` 生成的单文件产物会把 `tokens.css` / `content.css`
  整份内联成第二份副本，此前没有任何门禁守着它漂移（实测已落后 586 字符）。
- `chrome-discovery-gate`：七种 Playwright 目录布局 × 两个入口 + 空目录不回落 + 旧写法元反向。
- `a11y-scan` 增加 320px 的 `scrollable-region-focusable` 补扫 —— 一上线就抓出
  `content` / `longform` / `analysis-report` / `scientific-plot` 四页真实违规。
- `zoom-reflow` 的页面清单改为从文件系统枚举 `04-recipes/**/*.html`（43 → 49 页）——
  上面那个 `.prose` 缺陷就活在不属于任何组件的配方页里。
- `gen-behavior` 的扫描范围补上 `09-assets`：`bar` 的注入块否则是空的，
  `flLabels is not defined` 只在浏览器门禁才炸。

### 关于外部审计报告里的三条

F8（demo 对比度）、F10（model-viewer 小溢出）、F12（缺 SemVer/废弃政策）经复核
**不成立**：`.bad-err` / `.btn--naive` 都在 `.cmp__bad` 豁免容器内；本机 320px
实测溢出 0；`STABILITY.md` / `DEPRECATIONS.md` / `deprecation-gate` 早已存在。
没有为"关闭报告项"去改这三处。

---

## [0.25.6] - 2026-11-04

这一版**没有改组件、令牌、CSS 或运行时 JS**。改的是「装到手里的包可不可信」：
文档链接、依赖来源、包里不该有的临时文件，以及几道"报告通过却什么都没检查"
的发布门禁。从 `0.25.5` 升级不需要改代码。

### Security

- 依赖锁文件里有一处 `yaml` 仍指向第三方镜像 `registry.npmmirror.com`，
  而 `npm ci` 按 `resolved` 直取，会绕开仓库钉住的官方源。已改回
  `registry.npmjs.org`，并核对官方 tarball 的 sha512 与锁文件 `integrity` 一致。
  新增 `lockfile-source-gate`：每个 `resolved` 的 host 都要在白名单里，
  镜像源、缺 integrity、非 https 都会红。
- `package.json` 的 `files` 排除项补上临时文件后缀与门禁探针名。
  之前反向控制留在源码目录里的 `.bak` 备份会被目录级白名单一起收进包；
  实测加排除前探针进包、加后不进。
- HTML 注入点的盘点门禁原本只扫五个目录，现在扫描面由 `files` 白名单推导，
  新增目录自动纳入；已复核 `esm/`、`adapters/` 里没有注入点。
  两处把 `src` / `value` 拼进 `innerHTML` 的组件改成 DOM 节点组装。

### Fixed

- 包内四份文档（README、README.zh-CN、SUPPORT、docs/LAYER-BASELINE）里
  有八个相对链接指向仓库文件，而这些文件不在发布包里 —— 装了包的人点开就是死链。
  改为指向公开仓库的同一份文件；新增包视角链接门禁，用
  `npm pack --dry-run --json` 的真实清单逐条验，不再只从仓库视角看。
- 打印门禁在并发下偶发误报：活标本 iframe 的样式表已挂上、框高却还是初始值，
  打印版面被裁掉一半，判据把环境抖动报成内容回归。现在要求文档、样式、字体
  都就绪且**框高装得下内容**，并在切到打印媒体后重新判定。
- 文档事实门禁抓到 `CONTRIBUTING.md` 写死了门禁条数；改为让条数只由门禁实算。
  `package.json` 里三条 scripts 缩进错乱，以及 README 里几处历史措辞，一并修正。
- `release-gate` 曾把新加的通配排除判成「指向不存在的东西」；
  现在字面排除继续查存在，glob 排除只分类、不按当前有没有文件判。
- 一条写盘的反向控制漏标 `@serial`，与 `dist-fresh` 并发时报出「孤儿产物」。
  已补标记，并把那个临时探针也挡在包外。

### Changed · 门禁自证（不进 npm 包）

这些是仓库里的门禁与维护记录，装包的人拿不到，但决定了「全绿」值不值得信：

- `doc-imports.js` 原来读**仓库**的文档、却在**消费者**侧解析，验错了对象；
  而且一份文档都没扫到、或抽出来的全是占位符时照样通过。改为读已安装包里的
  文档，补零视野守卫、显式承诺清单与显式豁免（`CHANGELOG.md` 里记着历史坏路径，
  不能当成给读者照抄的入口）、未登记文档自动报红，并补了反向控制。
  实测：往包内 README 注入一条坏路径，旧判据绿、新判据红。
- `entry-resolve.js` 在 `exports` 不产生任何说明符时打印 `0/0` 却返回通过，
  还输出「两套条件都能解析到真实文件」这句假结论。现在零输入即红，
  并补了覆盖传递闭包、import 条件、通配展开的反向控制。
- `pack-smoke.sh` 把门禁输出用 `tail` 截成两行，扫描规模那行看不见了；
  现在保留统计行，看到 0 就能怀疑。
- 仓库内的路线图与待办清单里几处仍写着「尚未发版 / 待远端验证」的活跃状态，
  按真值更正，历史段落只加注记、不改写。

上述每一项都跑了正向、反向控制与真实发布包验证；发布前全量门禁 0 FAIL。
新增的失误与纠正规则登记在仓库内的缺陷记录（不随包分发）。

---

## [0.25.5] - 2026-11-04

### 新增：`tokens.core.css`（只有变量）与 `base.reset.css`（只有底座）

`tokens.css` 一直同时干两件事：定义变量，以及**改整个宿主文档**的三条规则
（全局 `:focus-visible`、`a/button/label…` 的 `-webkit-tap-highlight-color`、
`prefers-reduced-motion` 里对 `*` 的 `!important`）。README 的最小示例却把这套组合
描述成"零副作用"——嵌进已有站点的人会发现宿主的焦点环与点按反馈被换掉了，
而看不出是哪一行。

冻结期不能改 `tokens.css` 的语义，所以只做加法：

| 新入口 | 含什么 | 改宿主吗 |
|---|---|---|
| `agentcss/tokens.core.css` | 只有变量（含暗色、按语言的字体与字距） | 不会 |
| `agentcss/base.reset.css` | 只有那三条 | 会 |
| `agentcss/tokens.css` | 旧路，一个字节没动 | 会（同上） |

两个新文件是**生成物**（`05-audit/split-tokens.py` 从 `tokens.css` 切出来），
`token-split` 门禁逐字节比对 —— 同一事实不留第二份手写来源（I-7）。

**计算样式实测**（light / dark 各一次，同一页面只换引入文件）：

| | `--paper` | 焦点环 | 点按高亮 |
|---|---|---|---|
| core | `#f6f7f8` / `#14171A` | `auto 1px`（浏览器默认） | 保留 `0.18` |
| tokens.css | `#f6f7f8` / `#14171A` | `solid 2px`（库的） | 被关掉 `0` |

判据 5 条 + 反向控制 4 条。核心一条：**每条顶层规则必须归入 core / reset / library**，
归不了类就红 —— 将来有人往 `tokens.css` 加第四条全局规则，会被逼着做一次显式决定。

过程中自己踩的两个坑，都写进了判据：
- 按选择器前缀归类 ⇒ 暗色令牌在 `@media screen and (prefers-color-scheme: dark)` 里，
  被判成"库自己的东西"，core 里没有暗色；**计算样式实测 dark 下仍返回 `#f6f7f8`**。
  改成递归判"块里是不是只有自定义属性"。
- `_inner()` 在原文里找第一个 `{`，而块首注释里就有 `{`（举例 `.wrap { max-width }`）
  ⇒ 切到注释中间，后面全错。索引必须从遮蔽层取。

### 新增：每个 HTML 注入点都要说得清装的是什么（`xss-sink-gate`）

全库 21 处 `.innerHTML` / `.insertAdjacentHTML`，此前没有任何机制阻止第 22 处悄悄进来，
`SECURITY.md` 只写了 `combobox` 一处、并称"没有门禁守着"。现在分四类
（清空 12 / 已转义 3 / 内部量 4 / 有意入口 2），非"赋空串"的必须在紧邻上一行写
`/* @html-sink <kind> — <理由> */`。

两处**真缺陷**已修：
- `model-viewer` 把 `src` 的文件名拼进 `innerHTML`。文件名可以是
  `<img src=x onerror=…>`。改成 `textContent` 组装。载荷实测：注入串只以
  `&lt;img` 出现，`injectedImg=false`、`flag=false`。
- `date-range` 把 `<input>` 的 `value` 拼进 `innerHTML`，而 `type=date` 在
  Chromium 97 旧内核会回退成文本输入 ⇒ `value` 可为任意串。改成节点组装（摘要文本不变，
  组件契约门禁仍断言「区间 2026-01-01 → 2026-01-31（31 天）」）。

`raw-html` 两处（`popover` 的 `opts.html`、`drawer` 的 `opt.content`）登记在
`SECURITY.md` 的「HTML 入口」，与代码**双向**核对（陈旧登记也红）。

**这道门禁证明不了什么**：它不证明 `esc()` 的实现对，也不覆盖全部数据流。
它证明的是"新增未声明的注入点必须显式改标记或改文档"。

### 修正：文档里三处正在说谎的地方

- `CONVENTIONS.md` 写「`!important` 现有 10 处（无障碍 9 + `[hidden]` 1）」，
  门禁实测 **13 处**：多出来的 2 处是 `@media print` —— 文档连**类别**都没列。
  按文档去审计的人会把这两处正当的写成"说不清为什么要赢"。改成类别表 + 「要数字跑门禁」。
- `README` 说「`components.json` 里标 `beta` 的那几个组件」，实际 **40/40 stable**。
  改成讲清四条机械判据，并写明 `stable` 量的是机制完备度、不是"久经生产"。
- `README` 安装段还留着「发布成功之后这一行才会换上」的历史段落（上一句已写已发布）；
  源码复制那段编号从 ② 改 ③。

### 体积账本：去掉重复计数，不放宽上限

`tokens.core.css` / `base.reset.css` 是 `tokens.css` 的切片，消费者只下载其中一个。
三个文件一起计入会把同一批声明算三遍 ⇒ `perf-gate` 排除这两个**已知切片**并在输出里
打印说明；`ceiling` / `granted` 一个都没动。

### 验证

- 快速层 **120 道 / 0 FAIL**；打包冒烟（含消费者侧文档路径解析）通过。
- 视觉基线重录，但 **109 张 PNG 逐字节未变**，只有 `_stamp.json` 更新。
- 反向控制：`xss-sink` 12 条、`token-split` 4 条，每条都证明"该红时真的红"。

---

## [0.25.4] - 2026-11-03

**修订版：把「类型里看不见的那 8 个全局」补上，并让这件事以后有人管。
不改组件行为、不改类名、不改令牌值。**

### 修复：8 个挂在 `window` 上的对象没有类型（E297）

源码里有 **24 个** `window.X =` / `global.X =`，`types/index.d.ts` 只声明了 **16 个**：

| 缺的 | 后果 |
|---|---|
| `Theme` / `Chart` / `ChartAdapter` / `ModelViewer` | TS 项目里 `window.Theme.set('dark')` 直接报"属性不存在" |
| `Bar` / `ScientificPlot` / `ShellNav` | 同上（审计报告没点到这三个） |
| `Upload` | 最刺眼：`esm/upload.mjs` **存在**，运行时能 import，类型里却看不见 |

用户遇到这种情况只有两条路：`(window as any)` 或 `@ts-expect-error` —— **两条都绕开了类型系统**，
而这个库最反对的就是绕过契约。

修法：把 8 个对象的真实形状补进 `FrontendLibGlobal`（形状是逐个读源码确认的，
不是照抄 README）；只有 `Upload` 加了具名导出 `export declare const Upload`，
因为只有它在 `esm/` 里有包装模块。声明一个运行时取不到的具名导出，
正是本库最反对的「幻觉 API」。

### 更正：一句替门禁吹牛的注释

`types/index.d.ts` 里原来写着「behavior-api 门禁核对源码 / esm 入口 / **本文件声明**
三者集合相等」。核实：`behavior-api-gate.js` 里**一次都没出现** `index.d.ts`，
它只比源码与 `esm/`。`check-all.sh` 里对同一道门禁的描述也有同样的问题。

⇒ 两处都改成实话，并补上真正做这件事的门禁（下一条）。
**注释替门禁承诺了它没做的事，比没有门禁更危险** —— 你会以为有人在看。

### 新增门禁：类型与运行时必须对齐

`05-audit/types-globals-gate.py`，三条判据：

1. 源码里每个 `window.X =` / `global.X =`（排除 `==` / `===`）都必须在
   `FrontendLibGlobal` 里有声明；
2. 反过来，每条声明都必须能在源码里找到赋值 ⇒ 防「幻觉类型」；
3. 每个 `export declare const X` 必须有 `esm/<kebab>.mjs` ⇒ 防「幻觉导出」。

反向控制五项：新增一个没声明的全局 / 删掉 `Theme` 的声明 / 声明一个源码里没有的成员 /
声明一个没有 esm 的具名导出 / 真实仓库必须全绿。

### 修复：`--schema=behaviors` 不可用（E298）

`ai/behaviors.schema.json` 一直都在，`ai/cli.js` 的 `SCHEMAS` 映射里却没有 `behaviors`
⇒ `node ai/cli.js validate ai/behaviors.json --schema=behaviors` 报「未知 schema」。

后果是这份契约**没有任何工具能校验**：`behaviors.json` 是稳定性承诺里的微行为矩阵，
写错了只能靠人看。补一行映射即可，已验证能通过也能报错。

---

## [0.25.3] - 2026-11-03

**修订版：修掉四个「照着文档写会直接失败」的入口问题，并补上三层规范里缺失的那一层。
不改组件行为、不改类名、不改任何令牌值。**

### 修复：文档承诺的导入路径与实际不符（4 处）

| 症状 | 根因 | 影响 |
|---|---|---|
| `import 'agentcss/esm/accordion.mjs'` → 解析到 `accordion.mjs.mjs` | `"./esm/*": "./esm/*.mjs"` 把扩展名又拼了第二次 | 按 API.md 接入的打包项目直接构建失败 |
| `import { Select } from 'agentcss'` → `ERR_UNKNOWN_FILE_EXTENSION .html` | `exports["."]` 指向 `index.html` | 类型层承诺了根导入，运行时却把 HTML 当模块 |
| `import 'agentcss/ai/components.json'` → `ERR_PACKAGE_PATH_NOT_EXPORTED` | 没有 `./ai/*` 导出 | 想通过包名读契约的工具只能猜文件系统路径 |
| `import 'agentcss/01-tokens/tokens.css'`（README 教的"可读版"） | 该入口不存在，可读版在 `agentcss/src/...` | 读者复制即失败 |

**修法**：`exports["."]` 改指 `./esm/index.mjs`；补 `./esm/*.mjs` 与 `./ai/*`；
README 的可读版入口改成 `agentcss/src/01-tokens/tokens.css`。

### 新增门禁：文档里的 import 路径必须真能解析

`05-audit/doc-imports.js`，接进 `pack-smoke`。它把 6 份对外文档里出现的每个
`agentcss/...` 字面路径，拿到消费者环境里真解析一次（只解析、不执行）。

**为什么以前没抓到**：`entry-resolve` 判的是「**exports 声明的**入口」——
它遍历 `package.json` 的 key、用包内文件套通配符；`pack-closure` 只判"文件在不在"；
`node --check` 只判语法。三者的共同点是：**"读文档的那一方"从来没有被测过**。
这道门禁上线当天就抓出了上表最后一行（报告里没有的第 4 处）。

### 更正：聚合 ESM 入口不会摇树

0.25.2 之前 API.md 写「Vite/Rollup 会按需摇树」，**这是错的**。
`esm/*.mjs` 的形式是「副作用导入 + 把全局对象 re-export」，模块体本身就有副作用，
打包器无法判断哪个导出没被用到。`sideEffects` 里 `**/*.js` / `**/*.mjs`
是**按事实写的、是对的** —— 错的是那句文档。

实测（esbuild）：`import { Select } from 'agentcss/esm'` 产物 **190 KB**，
`import { Select } from 'agentcss/esm/select'` 只有 **20.8 KB**（约 9 倍）。
文档已改成「要体积就逐个 `agentcss/esm/<组件>`」。

### 补齐：三层规范缺失的第三层

`docs/INVARIANT.md` 与 `docs/AI-CONTRACT.md` 一直把 `docs/GUIDANCE.md` 当作
"建议层"来引用，但那份文件在 0.11.4 被整份移出公开面（含凭证类内容），
公开面于是只剩两层。现在补一份**只含可公开部分**的 `docs/GUIDANCE.md`，
并在文首写明边界：凭证、账号二次因子、未定档的计划一律不进公开面。

### 新增：可公开的教训集

`docs/LESSONS.md` —— 从错误登记里挑出 10 条可复用规则
（判据的错法 / 删除与清理 / 发布语义），脱敏后公开。
README 里「想知道我们踩过哪些坑」的指向，从那份不公开的文件改到这里。

### 修复：9 处指向不存在文件的引用

仓库内的缺陷记录（不入库）、`docs/ROADMAP.md`、`docs/GUIDANCE.md` 被
README / CONTRIBUTING / 05-audit/README 引用，但文件不存在。
现在全部改指向真实文件，或去掉编号（那些编号对读者没有意义）。

### 修复：AI 契约里的令牌描述**认错了令牌**（E294）

这是本库最值钱的差异化（机器可读契约）里最难察觉的一类错。

`parse_block` 只有一个 `pending_note`：`--a: 1; /* A 的说明 */` 里的注释被
**下一个**声明吃掉。而 `tokens.css` 里有 **101 条尾注释** ⇒ 最多 100 个令牌的
描述整体错位一位。生成的 JSON 里因此出现了：

| 令牌 | 原来的 `$description` | 那是谁的 |
|---|---|---|
| `--scrollbar-radius`（5px） | `hover 更深一档 · 4.06:1` | `--scrollbar-thumb-hov` 的 |
| `--scrollbar-thumb-hov` | `中性**冷**灰（非品牌色…）` | `--scrollbar-thumb` 的 |
| `--paper` | `-------- 基底`（分隔线） | 没有人，是分组标题 |
| `--text-on-solid` | `🔴 新增（ H9 期间由暗色门禁逼出来）：` | 半句话，正文在后面几行 |

**这比缺描述更糟**：机器读者拿到的是一段**真实存在、但属于别人**的话 ——
缺失时它会去查，错挂时它会照做。

修法（三条都是机械规则）：
1. 同一行 `;` 之后的注释归**前一个**声明（尾注释），换行之后的才是前导注释；
2. 块首是分隔线 ⇒ 那是分组注释：紧随的一行是组名，丢掉；正文只有**提到本令牌名**
   才归本令牌，否则不算它的描述（`--text-primary` 的块讲的是"三档够用"，不是它）；
3. 前导 + 尾注释都收，去重后拼接，超过 400 字按整句截断。

顺带修掉暗色段的同类错：`@media` 里的 `:root…{` **选择器上方**挂着解释选择器的
注释（「⚠️ `:not([data-theme="light"])` 让强制亮压过系统暗色」），旧实现解析整个
media 体 ⇒ 它成了块内第一个声明的描述（实测 `dark/--paper` 拿到的就是这句）。
现在只解析 `:root` 内层块。

结果：147 个令牌里 **99 个有准确描述**（原 95 个，其中 19 个是分隔线）；
其余 48 个确实没有注释，就**不写这个字段**，而不是塞一句别人的话。

### 新增门禁：令牌描述必须认对令牌

`05-audit/ai-token-desc-gate.py`，五条判据：① 无分隔线 ② 不写空串
③ 不以冒号结尾／不是纯符号 ④ ≤ 400 字 ⑤ **归属** ——
每条描述必须能在**本令牌自己的相邻注释**里找到出处。

**为什么 `ai-contract --check` 抓不到**：它保证「JSON 与生成器一致」，
生成器错了它也全绿。这正是 0.25.2 的实际状态。

**它自己的反向控制也翻过一次车**：第一版判据⑤ 在 0.25.2 的数据上**一条都抓不到**，
因为"上一行的尾注释"被它当成"下一行的前导注释"—— 和它要抓的 bug 是同一种形状。
修掉后同一份历史数据报出 **74 条**（19 分隔线 + 50 错位 + 5 半句话）。
之后才加进 `check-all.sh`：判据必须先证明自己会红。

### 修复：发布前门禁的动效采样在慢机器上误红（E295）

0.25.3 第一次发版就栽在这里：`selftest-all` 判「基准不通过，自检无意义」，
而 `motion-concurrency.js` 正是基准那一条 —— 于是**整条发布流程被挡下**，
npm 上什么都没发出去。

根因不是判据错，是**采样方式**：过渡只有 180ms，旧实现「切状态 → 等 2 帧 →
`getAnimations()` 取一次快照」。2 核 runner 被 6 路门禁抢 CPU 时，两次 rAF
之间就跨过了整个过渡 ⇒ 读到空数组 ⇒ 判「没有动画」。

对照：0.25.2 那次 `selftest-all` **90 秒通过**；这次 **131 秒红**。差别只是机器更慢。

修法（**不放宽任何阈值**）：
- 改成**窗口内求并集**：挂 `transitionrun` / `animationstart` 监听 + 240ms 轮询，
  只要窗口里出现过动画就算数；
- 切换前 `void el.offsetWidth` 强制一次样式结算 —— 否则同一帧里的
  `remove` + `set` 会被浏览器合并成"没变化"，一条动画都不产生（这个坑是修的时候
  自己踩出来的，第一版把判据① 从"偶发红"改成了"稳定红"）。

反向控制仍是「注入 `*{transition:none}` ⇒ 判据① 必须红」，仍然通过。
连跑 5 次稳定。

### 修复：打印门禁量的是「iframe 起没起来」（E296）

同一轮里 `print` 也红了一次：`guide-button/light` 报 `pages=4`（基线 8）、
`runs=1679`（基线 2321）—— 版面少了一半，但页面本身一个字节没改。

根因：44 个 `guide/*.html` 每个都嵌了 `<iframe loading="lazy" src="…/demo.html">`，
**打印产物包含 iframe 的内容**。并发 6 路时那个 iframe 可能整页没开始加载，
版面就腰斩了 —— 而 `loadStyled()` 当时的两个信号（CSS 请求失败、顶层 `<link>`
全没挂上）**都看不见 iframe**：顶层文档的样式表好得很。

加第三个信号：强制 `loading=eager`、触发未开始的加载，然后等每个 frame
`readyState==='complete'` **且挂上至少一张带 href 的样式表**。
不是放宽判据 —— 真内容缺失时页数照样对不上，只是不再把"iframe 没起来"
算成"库改坏了"。

反向控制：正常 iframe → 不误伤（`bad=0`）；404 的 iframe → 变红（`bad=1`）。
稳定性：4 路 CPU 抢占下连跑仍是 8 页 / 2321 runs。

---

## [0.25.2] - 2026-11-03

**修订版：把覆盖率门禁里 41 个「只被 README 认领」的类全部变成真的渲染。
量它们的过程本身成了一次体检 —— 查出 4 个静默缺陷（两个方位摆错、分隔线高度 0、
说明落在标签右侧），外加 3 条判据在误报。不改类名、不改令牌、不改 API。**

### 清零：41 个未渲染类 → 0

`css-coverage-baseline.json` 的棘轮从 41 条降到 **0**（`unrendered: []`）。
三类分开处理，不是一把梭往 demo 里塞空 div：

| 类型 | 数量 | 做法 |
|---|---|---|
| JS 拼接生成、**其实一直在渲染** | 10 | `tooltip--top/bottom/inset-inline-*`、`drawer--left/right/top/bottom`、`toast--success/warning` |
| 纯 CSS、demo 里一次没用过 | 30 | 逐个补真实用例（徽标/卡片/表格/抽屉/提示…） |
| README 里的兼容别名 | 1 | `rep__lede`：加判据要求它与 `rep__standfirst` 计算样式**逐项相同** |

第一类是判据自己的盲区：`'tooltip--' + CLS[pos]` 这种拼串在源码里 grep 不到
`tooltip--inset-inline-start`，于是"渲染了但没人认领"。修法不是放宽判据，
而是**改成完整字面量映射**（`{ top: 'tooltip--top', … }`）——顺带把
`toast({variant:'warn'})`（拼出不存在的类 ⇒ 警示条渲染成白条）也收成了白名单，
`{place:'tp'}`（拼出 `drawer--tp` ⇒ 静默贴右）现在退回默认值。

### 修复：四个「渲染出来才发现」的缺陷

| 缺陷 | 实测症状 | 修法 |
|---|---|---|
| 抽屉的左右/上下**根本不动** | 1280×800 下四个方位量矩形：`--left` 的 left=860（该 0）、`--bottom` 的 top=0（该 380）。两个方向摆错，控制台干净、契约全绿 | 容器只留主轴对齐，落位交给各方向的 `margin-inline-end:auto` / `align-self`。四个方位补了逐条判据 |
| 菜单分隔线**高度 0** | 只写 `data-dd-sep` 不写类名时，量到的高度是 0px，两组菜单项直接贴着，像漏了一条线 | 由 JS 补 `.dd__sep`（和它早就在做的 `dd__item` 同一个理由：组件级类名不该要求使用者手抄） |
| `.choice__hint` 落在标签**右侧** | README 写"标签下方"，实际是第三个 flex item，被 `flex:1` 的 label 挤到最右边 | `.choice` 加 `flex-wrap`，hint 独占一行并缩进到与文字左对齐（20px 勾选框 + 8px gap） |
| `.drange--disabled` **只管一半** | 文档写"整体禁用"，CSS 只把预设与清除置灰；日期输入照样能改 | 文档改成"视觉禁用"，demo 补正确组合（类负责观感、原生 `disabled` 负责行为），并说明只做一半的后果 |

### 修复：三条判据在**误报**（比漏报更伤信任）

- **form-validation「错误文案具体」**：原来扫的是"所有 `aria-describedby` 指向的文本"，
  于是帮助文字与"校验中"提示也被当错误文案审；判据里还有一条
  `t.length <= 最长含糊词长度 + 2`（=9）—— 等于"凡是 ≤9 字都算含糊"，与内容无关。
  实测把一个 8 字的正常提示判成"太含糊"。现在只审 `.field__error` / `role=alert`
  / `aria-invalid` 指向的文案，且只判"太短（<4 字）"与"只由含糊词构成（≤6 字）"。
  反向控制：把文案换成「输入有误」⇒ 立刻转红。
- **report「宽通道」**：参照物取成了 `.rep__sec`（列容器，544px），而行长只施加在
  内容块上（420px）⇒ "宽通道"永远看着没打开。改成探针式：同一篇正文里插一个块，
  先量（被行长压住）、加类再量（放开），两个值必须拉开。
  顺带记下：`--wide` 只在 **finance** 版有意义（magazine 的 42em 比列还宽）。
- **coverage-gate 的"未渲染"口径**：它不是"没渲染"，是"文本里没提到"。
  文档里补了一句，免得后人把绿当成"视觉回归看得到它"。

### 新增判据（10 条）

| 契约 | 新增 |
|---|---|
| `drawer-check` | 四个方位各量一次"矩形贴哪条边"（此前只测 `right`） |
| `tabs-contract` | 纵向变体：`flex-direction:column`、面板在右侧、`↓`/`↑` 真的切换（此前纵向只有 CSS，没有判据） |
| `report-check` | `rep__lede` 与主名计算样式逐项相同；宽通道探针（with/without 两次测量） |

### 视觉基线

16 页有变化（浅色 16 / 暗色 16 / RTL 8，都是新增区块），`--update` 重录后
**109 / 109 张逐字节一致**；Linux 基线同批在 CI 上重录（`release.yml` 的
`shoot_baseline`）。`size-baseline` 重录：drawer.css +34.5%（1.5 KB 全是注释 ——
这段"两个方位摆错"的现场记录值得留着）、drawer.js +8.5%、choice.css +5.3%，
其余 65 个文件不变。

---

## [0.25.1] - 2026-11-03

**修订版：修 `agentcss pdf` 在「长文档」上的一处误判 —— 50 页的文档会被报
「无法判定预算」（退出码 4），哪怕预算够、文件也没坏。不改类名、不改令牌、不改 API。**

### 修复：长文档的页树根 `Count` 被读成了叶节点的数

`agentcss pdf <page> --max-pages=N` 会交叉核对两个页数：`/Type /Page` 对象数
与页树根的 `/Count`。两者不一致时**拒绝判定预算**（这是对的 —— 预算判错的代价是
"多印 40 页纸，而工具说通过"）。

问题出在"页树根"的读法：旧实现取的是**文件里第一个** `/Count`。
而 Chromium 的页树是**分层**的，实测一份 50 页产物里有 8 个 `/Count`：

```
8, 8, 8, 8, 8, 8, 2, 50      ← 只有最后一个是根
```

第一个是叶节点的 8。于是"页对象 50"和"页树 8"打架，工具据此报
`unreadable` —— **一份完全正常的 50 页文档被读法错误挡在门外**，
使用者会以为是自己的 PDF 坏了。

现在顺引用走：`/Type /Catalog` → 它的 `/Pages N 0 R` → 对象 N 的 `/Count`。
对象内键序不保证，所以两侧各开一个窗口找；解析不到时返回 `null`
（= 不做交叉核对），**不退回"第一个匹配"** —— 宁可少一道核对，
也不能拿一个错数字去否决用户的文件。

反向控制：把旧读法放回去，同一份样本立刻读成 8，两条端到端断言同时转红。

### 新增：打印门禁的六个对抗夹具（12 条断言）

此前的反向控制喂的是**合成数字**，证明不了"判据拿到真实极端页面还认得出来"。
新增 `05-audit/fixtures/print-adversarial/`（生成器 `_gen.py`，改规模只改常量）：

| 面 | 断言 |
|---|---|
| 50 页 | 页数正好 50（多一页 = 尾部空页）；文本流与页数**逐个**对上 |
| 一行表 | 整表落在 1 页（`thead` 被重复到第二页会变 2 页） |
| 200 列 | 判出横向溢出；配一份压进纸面的对照，证明不是"见大表就红" |
| 嵌套浮层 | 打印态下两层遮罩都落回正常流、不铺底色，正文与两层弹窗的字都在 |
| 近空白页 | 一个字符也算字；首屏无字、**三页文档中间一页无字**都必须报出来 |
| 单块超一页 | 与"同内容可拆分"的对照组比 run 数，少了就是静默丢字 |

12 条都做过变异验证：拆掉 `overlay.css` 的 `@media print` ⇒ ④ 转红；
夹具从 50 页改成 51 页 ⇒ ① 转红；夹具目录改名 ⇒ 报"缺 10/10 个"并退出非 0
（缺测不许算过）。

### 修复：`pagesWithoutText` 的计数会被二进制噪声抵掉

⑫ 算的是 `无字页 = 页数 − 文本流数`，而"文本流"只要求流里出现 `BT` 两个字节 ——
字体 / cmap / ICC 的二进制里会**偶然**出现它。实测同一批夹具 10 个里有 6 个多计
（50 页数出 51 个流、1 页数出 2 个）。而差是**没有位置信息**的：
多出来的那一个流，正好抵掉一张真没字的纸 ⇒ ⑫ 报 0，安静地通过。

现在要求同一流里同时有 `BT`（开始文本）+ `Tf`（选字体）+ `Tj`/`TJ`（真的写出来）。
实测 10 个夹具逐个精确。副作用是真实页面的 run 数各少了 1–3 个
（`recipe-report` 1071→1070、`type-wide-table` 1526→1523、`type-form` 578→576、
`type-grid-media` 517→516，页数一个没变）—— 那些 run 是二进制里的假算子，
基线按新口径重录。

---

## [0.25.0] - 2026-11-03

**次版本：新增一个子命令（`agentcss pdf`）+ 新增契约字段（`printPolicy` / `pageBudget`）
+ 修一处打印行为（模态遮罩）。不改类名、不改令牌、不改既有 JS 的调用方式 ——
下游不改代码即可升级；不打印的话，`@media print` 之外一个字节都没变。**

### 修复：`coverage-gate` 的 CSS 覆盖率从"写在注释里"变成"真的算"

docstring 承诺了「每个组件 CSS 里的 class，是否至少被一个契约或 demo 引用到」，
但代码里**没有任何提取 CSS class 的逻辑** —— 实际只判"有没有 demo、契约里提没提路径"。
现在实装成四条机械判据，全部 100% 硬门禁：

| 判据 | 含义 | 现状 |
|---|---|---|
| **孤儿类** | CSS 里定义了，demo / 组件 JS / 契约 / README 四处都没提 | 0（原有 25 个，全部补文档或删规则） |
| **幻影类** | README 写到、全库却没有这个类 | 0（3 个历史警告性提及显式豁免） |
| **未渲染类** | 只被 README 认领，demo / JS / 契约一次没碰 | 41 / 472（棘轮钉住，不得变多） |
| **跨组件同名主体** | 同一类名被两个组件声明为规则主体 | 5 条，全部登记在 `css-ownership.json` |

⚠️ 三处**判据口径**是踩过坑才定下来的，写在这里免得后人改回去：

- **剥注释、`url(...)`、字符串**再取类名。否则 `data:image/svg+xml,...http://www.w3.org/`
  能读出 `.org` / `.w3` 这种假类名（实测 2 处）。
- **"定义"用全部选择器，"占用类名"只用规则主体。** `.switch--lg .switch__track` 这种
  修饰符没有自己的规则，只看主体会把它误判成"CSS 里不存在"（实测多报 12 条幻影）；
  反过来 `.list__actions .btn` 是 list 在上下文里覆盖 button，不是 list 占用了 `.btn`
  （按"任意出现"判重名会多报 9 条噪音）。
- **幻影要排除交叉引用**：form-validation 的 README 写 `.field`（那是 input 的）。
  判据改成"别处也没有才算幻影"，并且**存在于本组件 JS 里也算真实存在**
  （`.accordion--many` 是纯行为开关，一行样式都没有）。

反向控制 5 条（孤儿 / 幻影 / 未登记重名 / 登记过期 / 水位上涨）全部在
`--selftest` 里，另在真仓库上逐条注入验证过会红。

### 修复：三处样式缺陷（都是上面这把尺子量出来的）

| 缺陷 | 实测症状 | 修法 |
|---|---|---|
| `.field__error` 的"该不该显示"取决于 CSS 加载顺序 | input.css 先 → `display:none` ✅；form-validation.css 先 → `display:flex`，**首屏把全部错误提示挂出来** | 把默认隐藏抬成 `.field .field__error`（0,2,0），顺序不再是变量。错误元素必须在 `.field` 内（结构契约本来就如此） |
| `states.css` 里的骨架屏动画**无视** `prefers-reduced-motion` | 该文件自带一份完整的 `.skeleton` 实现，`:after` 的 `animation` 无条件生效；而 states 的 demo 没引 skeleton.css ⇒ 减少动态效果的用户照样看到闪烁 | 包进 `@media (prefers-reduced-motion: no-preference)` + 补 `reduce` 档 |
| `.select` 同名不同义（choice vs select） | choice 的是**原生 `<select>` 外壳**（`inline-flex`+`align-items:center`），select 的是**自定义下拉根**（`inline-block`+`min-width:12rem`）。实测两序结果不同：先 choice 后 select 时原生外壳丢垂直居中 | **未改**（改名是破坏性变更）。登记在 `css-ownership.json`，0.26.0 处理 |

另：`.skeleton*` 两份实现已分叉（底色令牌、高度、变体集合、reduced-motion 全不同），
同样登记待去重。

### 文档：25 个类从"代码里有、文档里没有"变成能查到

它们都是真实公开 API，只是从没写进 README —— 照着旧文档用的人根本不知道有这些能力。
补齐的包括 `.card__footer`、`.choice__hint`、`.select__control--auto`、
`.field__input--textarea`、`.accordion--flush` / `.accordion__hint` / `cols-*` / `.acc-table`、
`.task-list-item`、`.drawer--left` / `--top` / `--bottom`、
`.field--checking` / `.field__checking-hint`、`.list__note`、`.skeleton--avatar`、
`.tooltip--bottom` / `--inset-inline-start` / `--inset-inline-end`、
`.rep__lede`、`.cell--na`、`.table--compact`。

顺带修掉 **BEM 简写**：drawer 的 `--left` / overlay 的 `--warning` 这类写法
没法直接抄进 `class=""`，一律改成完整类名。

### 新增：`05-audit/css-ownership.json` 与 `05-audit/css-coverage-baseline.json`

前者登记跨组件同名类的归属与理由（`kind: split` = 有意拆分，`kind: conflict` = 真冲突待改），
**登记过期也判失败**（现实中不再重名就必须删掉，白条不许腐烂）。
后者是"文档有、demo 没渲染"的水位，只能降不能升，`--record` 显式重录。

### 修复：外部审计查出的交互缺陷（select / overlay）

对一个公开版本做外部抽查后，逐条复现并修掉。**都是行为修正，不改类名、不改 API 形状**
（只新增：`select.values`、`select.destroy()`）。

**select**

| 缺陷 | 实测症状 | 修法 |
|---|---|---|
| 按钮上挂了**两个** `keydown` | 按一次 `↓` 走**两格**；关闭态按 `Enter` 打开后立刻被第二个处理器提交关闭；多选 `Enter` 选上又取消 | 合并成一个处理器，`Enter` 在关闭态只负责打开 |
| 多选只有一个字符串状态 | `aria-multiselectable="true"` 是**谎报**；点第二项会把第一项顶掉 | 内部改成数组，`aria-selected`、按钮文本、提交值三处同源 |
| 空选项列表 | 初始化抛 `Cannot read properties of undefined (reading 'querySelector')` | `optText(null)` 返回空串，绘制/取值全部兜底 |
| 没有 `destroy()` | 动态移除组件后，`document` 上的 dismissable 监听与 typeahead 缓冲全留着 | 对外暴露 `destroy()`，摘 keydown/click/dismissable/typeahead 并删掉自己补的 hidden |
| 表单集成半截 | 根里没有 `hidden` 时不建；改值不发原生事件 | 没 hidden 就按 `name` → `data-name` → 根 `id` 兜底自建；每次变值在根上派发原生 `change` |
| 多选提交 | 一个 `hidden` 只能带一个值 | **一个值一个同名 `input[type=hidden]`**（`name="sector"` × N） |

同时把「一次按键只走一格 / 关闭态 Enter 只打开 / 多选 Enter 只切一次 / 空列表不抛 /
destroy 后不再响应 / 无 hidden 自建并派发 change」写成**精确断言**。
旧断言只判"序列有变化"，所以「一次走两格」能从门禁底下过去。

**overlay**

| 缺陷 | 实测症状 | 修法 |
|---|---|---|
| `inert` 释放固定写 `false` | 页面原本 `inert` 的区域，开关一次弹层就被**误解锁** | 引用计数条目里记 `prev`，降为 0 时还原原值 |
| 嵌套时跳过所有 `.dialog-backdrop` | 开 A 再开 B，A 既没 `inert` 也没 `aria-hidden` ⇒ **两个 dialog 同时暴露给读屏** | 只跳过自己这一层，别的弹层照常隔离 |
| 背景只快照一次 | 弹层开着时插入 `body` 的节点（toast / portal / 埋点 iframe）不受隔离 | `MutationObserver` 盯 `body` 直接子节点；backdrop 被外部摘掉时**自愈回收**（防幽灵观察器锁死后续焦点） |
| `focusIsMine` 是死变量 | 关外层时会把焦点从内层抢走 | 真的用它把关：不是我的焦点就不还原 |

### 修复：探针把「端口有人应答」当成「服务是我们的」

发布工作流在 CI 上报过一句很吓人的话：

```
🔴 ai/components.json 声明了浏览器里不存在的 global：（16 个全部"探不到"）
```

16 个组件同时消失，显然不是实现坏了。根因在量具：`_probe.py` 复用静态服务的
判据是「8000 端口有人应答」，而 8000 上可能跑着**别的目录**的服务 ⇒ 每个 demo
页 404 ⇒ 探针把"页面没加载"记成"全局不存在"。

本地可复现（在 8000 起一个服务别的目录的 `http.server`，输出一模一样），
修法是三条：canary 验身份（`/01-tokens/tokens.css` 200 且够大）、
不复用就换空闲端口自己起、地址通过 `BASE` 传给探测脚本。
另加一条判据：**全部 absent ⇒ 报"没有取证"**，不许把量具问题说成实现问题。

### 新增：`agentcss pdf` —— 真的把页面导出成 PDF（零依赖）

在这之前，本库能证明"按 Ctrl+P 印出来是合格的"，但**产不出一份文件**。
这两件事之间差一个 `@page`，而 `@page` 属于导出方、不属于组件库 ——
库一旦声明它，使用者的边距控制会静默失效（实测同一页面 943 → 978 runs）。

```bash
npx agentcss pdf report.html --out report.pdf --paper=a4 --margin="18mm 15mm" --max-pages=8
```

| 参数 | 默认 | 说明 |
|---|---|---|
| `--paper` | `a4` | `a4` / `letter` / `a5` / `a3` / `legal` |
| `--margin` | `18mm 15mm` | CSS 简写（`18mm` / `"18mm 15mm"` / 四段） |
| `--max-pages` | 无 | 页数上限。**没有全局默认值**：页数取决于内容，猜一个数字比不给更坏 |
| `--chrome` | 自动探测 | 也可用 `AGENTCSS_CHROME` / `CHROME_PATH` |

**零运行时依赖**：用使用者已装好的 Chrome / Chromium / Edge（`--print-to-pdf`）。
为了 5% 的导出需求让 95% 的人多装 300 MB 浏览器，是这条承诺唯一实质的内容。
找不到浏览器 ⇒ 退出码 3 + 一句人话，不静默降级成空文件。

超预算 ⇒ **退出码 5**，产物保留，并给出三条出路（拆文档 / 进附录 / 截断）。
`truncate` **故意不实现**：一个会替你悄悄删掉后半份报告的工具，比报错停下更危险。

⚠️ 一条必须知道的差异：导出产物**包含底色**（headless 打印的默认），
浏览器打印对话框默认**不勾**"背景图形"。所以同一页面在"导出"与"Ctrl+P"下，
彩色块上的观感不同 —— 这不是 bug，是两个产品。

### 新增：`--medium=screen|paper` 与 `pageBudget`

`ai check` 多了一根**与档位正交**的轴（`strict+paper` 与 `creative+paper` 都必须合法，
所以不做成第四个 profile）：

```bash
npx agentcss ai check doc.json --medium=paper
```

`screen`（默认）下行为完全不变 —— 95% 的人不该为打印付注意力。
`paper` 下追加三条义务：必须声明 `pageBudget`（错）、
不允许 `pagination:"server"` 的组件（错，纸上只有当前一页而文件看起来完整）、
用了 `printPolicy:"omit"` 的组件给提示（那部分不会印，作者得知道）。

`contract.schema.json` 新增可选字段 `pageBudget`（正整数，无默认值）。

### 新增：`05-audit/pdf-export-gate.js` —— 导出路径的 15 条断言

`print-gate` 判的是 **CDP `page.pdf()`**（我们自己的渲染），
使用者走的是 **Chrome 命令行 `--print-to-pdf`**（另一条路）——
`@page` 来源与底色默认都不同，所以前者全绿推不出后者能用。

```
E1 真产出 / E2 确定性 / E3 纸幅 / E4 预算以内 / E5 预算超限 / E6 打印规则到产物
E7 边距生效 / E8 无浏览器 / E8′ 零候选 / E9 参数校验 / E9″ 报错回显原始输入
E10 默认输出 / E11 产物过分析器 / E12 定位一致
```

反向控制实测：把 `@page` 注入那行注释掉 ⇒ E3 报 `a4=612×792pt`（回落成 Letter）、
E7 报 `10mm=2 页 / 60mm=2 页`；把 `tokens.css` 里 `.tabs__panel[hidden]` 那条删掉 ⇒
E6 报 `runs on=4 off=4`。全部约 11s，不需要静态服务（走 file://）。

### 新增：`print-gate` 判据 ⑬ —— 页数预算写在源码里

③ 是"和上次比有没有变"，⑬ 是"和该有的页数比"。两者缺一不可：
CSS 改动让 7 页变 13 页，跑一次 `--update` 之后 ③ 就绿了，
而 ⑬ 不会 —— 预算**不经 `--update` 重录**（写进基线就等于把证据洗掉）。
预算 = 基线页数 × 1.4（实测分页通胀断崖是 +92%，1.4 倍抓得住）。

### 新增：打印契约 `printPolicy`（机器可读，进 `ai/components.json`）

打印行为此前只存在于 `tokens.css` 的一个 `@media print` 块里，没有任何东西
能回答三个问题：契约写的实现了吗、CSS 里每条隐藏都声明了吗、声明了真的生效吗。

现在每个组件在 `ai/components.json` 里有一条 `printPolicy`，`policy` 是
**有限枚举**，每个值对应一组能在浏览器里量的断言：

| policy | 含义 | 断言 |
|---|---|---|
| `omit` | 内容不上纸 | 打印态 `display: none` |
| `expand` | 放开屏幕上的限制（隐藏 / 收起 / 限高 / 固定定位） | `display≠none`、`visibility≠hidden`、`position≠fixed`、`max-height:none`、`overflow` 不裁、有文字时高度 > 0 |
| `reveal` | 只在纸上出现 | 屏幕 `display:none` 且打印态不是 `none` |
| `keep-together` | 不跨页切断 | `break-inside: avoid` |
| `allow-break` | 退出 `keep-together` | `break-inside: auto` |

- 规则 31 条：库级 7（`printDefaults`）+ 组件 24（16 个组件）。
- `printPolicy: []` 是明确值「原样保留」；**缺字段才算漏**（门禁红）。
- 新增 `pagination`（`none` / `client` / `server`）。`server` 与 `expand`
  不能同时成立：服务端分页只有当前一页，展开它 = 印出一页却看起来完整。
  今天没有组件声明 `server`，这条规则处于守夜状态，由反向控制证明它能开火。
- 生成器（`gen-ai-contract.py`）在**写出契约之前**校验枚举、选择器形状、
  `why` 不能是空话、同一选择器不许被认领两次。

`ai/components.json` 53.2 KB → 61.1 KB（+7.8 KB）。

### 新增：`05-audit/print-policy-gate.js` —— 契约 / 实现 / 运行时三向核对

四条腿，各抓一类失效：

| 腿 | 它问什么 | 实测抓到过什么 |
|---|---|---|
| L0 归属 | 选择器在库里真的存在吗 | `.overlay`（见下） |
| L1 声明→实现 | 契约里的规则在 print 块里有相符声明吗 | 故意删一条即红 |
| L2 实现→声明 | 每条会丢内容的声明都有规则认领吗 | 塞一条裸 `display:none` 即红 |
| L3 声明→生效 | 真浏览器 print 媒体下真的生效吗 | 自己刚写的规则被同特异性盖掉（E258） |

**反向控制 7 条（覆盖四条腿），全绿**，其中两条是历史事故的逐字复刻：
E254（去掉 `.tabs ` 前缀让组件 CSS 盖掉它）、E255（只删 `visibility: visible`，
display 与高度全对、一个字不印）。全量门禁从 223 → 225 道。

### 修复：屏幕上开着 dialog 时打印，整页 40% 黑

`tokens.css` 的隐藏清单里有 `.overlay`，而**全库没有任何 CSS 定义过这个类**
（`grep -rn '\.overlay' --include=*.css` 只命中 tokens 自己那一行）。
真正的遮罩叫 `.dialog-backdrop`，它不在清单里，于是照印：computed 是
`position: fixed; inset: 0; background: rgba(21,24,28,.4)`。

现在**不隐藏遮罩，而是拉回正常流**（`position: static` / 无 padding / 无底色；
`.dialog` 取消 100vh 限高）。隐藏会让 `.dialog`（它是遮罩的子节点）里的字
一起消失 —— 那正是本轮在修的静默截断，不能自己再造一个。

规则写在 `03-patterns/overlay/overlay.css`，**不能**写进 `tokens.css`：
tokens 先加载、同特异性，会被 `position: fixed` 盖掉（写完当场被 L3 抓到）。

### 修复：`03-patterns/overlay/README.md` 的三行假类名

`.overlay`、`.toast__icon`、`.dialog__body` 三个类在库里都不存在
（真实名字分别是 `.dialog-backdrop`、不存在、`.dialog__desc`）。
照着写的人会得到「样式没生效，但也不报错」。

### 新增：内容完整性审计转**硬判据**（`print-content-audit`）

之前它只报告不判红，理由是「先出清单 → 写进 printPolicy → 再转硬判据」。
printPolicy 落地之后这一步做了，而且**没有引入白名单**：

| 判据 | 条件 |
|---|---|
| ① 契约违约 | 命中 `expand` 的字，打印仍不印 ⇒ 红 |
| ② 静默消失 | 屏幕可见 → 纸上消失，且无 `omit` 声明 ⇒ 红 |
| ③ 不算 | 屏幕也看不见 ⇒ 交互状态 / 未触发的空态 / a11y 反例 |

判据① 咬的是「藏起它的**正是**契约承诺要展开的那个元素」—— 所以
`tabs` 的未选中面板（屏幕上也隐藏）照样能抓到，而那正是少印 68% 的那一次。
实测：13 页采样集 / 47 页全站都是 0 违约；把 `tokens.css` 里那条
`.tabs .tabs__panel[hidden]` 临时删掉，`pattern-tabs` 立刻红出 **7 条契约违约
/ 84 字**，并逐条指出是哪个 `#panel` 把字藏起来了。

反向控制 14 条：判定表 + 真 DOM 扫描 + 一个 `data:` 页走完整管线，
同时抓出 `silent` 与 `contract`。

### 新增：消费者实装冒烟（`consumer-smoke`）

`pack-smoke.sh` 判的全是**结构**：包里有那些文件、exports 解析得出来、JS 语法对。
结构对 ≠ 能用。新加的第 8 步真开一次浏览器，六条判据：

```
C1 零 404     页面引的每个包内文件都在
C2 样式生效   --accent 解析得出、.btn 背景不是透明
C3 行为生效   tabs.js 自动初始化，点第二个 tab 真的切过去
C4 打印生效   打印态未选中面板被展开（引了 tokens.css 才成立）
C5 契约可查   npx agentcss ai components --json → 40 个组件、40 条 printPolicy
C6 A 档在包   04-recipes/tierA-tokens.css 在包里
C7 导出可用   npx agentcss pdf 在装好的包上产出一份真 PDF（1 页 / 注入 @page）
```

反向控制 4 条（少一个文件 / 不引 tokens 各自都必须红）。C7 是「下载之后能不能用」
最后一块拼图：它跑的是 `node_modules/agentcss/ai/pdf.js`，不是仓库里的那份。全量门禁里也跑它
（自己 pack 一遍），`pack-smoke.sh` 则复用已经装好的目录 —— 判据只有一份。

### 修复：文档里最靠前的那条命令不能用

`AGENTS.md` / `llms.txt` / `docs/STABILITY.md` / `docs/VERIFY-RELEASE.md` 与
CLI 自己的帮助都教 `npx agentcss ai components --json`，而分发器只认
`components` ⇒ 照抄第一条命令得到「未知子命令：ai」。

现在 `ai` 是可选的**前缀别名**，两种写法都通；帮助里也写明了这一点。
这是消费者视角最贵的一类错误：文档第一条就打脸，后面写得再准也读不到。

### 体积

`overlay.css` 5.1 → 5.4 KB（+969 B，其中约 600 B 是注释）。
全量 raw +1,331 B / gzip +504 B（+0.16%）。按惯例重录基线，数字在这里写明。

### 屏幕零影响

109 张截图**逐字节一致**（47 浅色 + 47 暗色 + 15 RTL）。只有 3 个
`_stamp.json` 变了 —— 因为渲染指纹含 CSS 全集，改了 CSS 就必然要重录戳。
`print-gate` 的 18 份 PDF 页数与 run 数**与改动前完全相同**（没有任何采样页
开着 dialog，这正好是「无对话时改动是惰性的」那条控制）。

---

## [0.24.2] - 2026-11-01

**纯修订版：没有 CSS / JS / 类名 / 令牌的变更，下游不需要改任何代码。**
改的是「发布出来的东西对不对」和「检查它们的手段对不对」。

### 修复：`0.24.1` 的 npm 包里残留了旧数字

`agentcss@0.24.1` 的 `llms-full.txt` 第 13 行写 `39 components`，
同一文件第 24 行写 `Components (40)`；而站点上同路径文件已是 40。
两个渠道同版本号、两份内容（sha256 不同）——
原因是修复只重建了站点用的生成物，没有重新发版。

这一版由当前源码重新生成后发布，两份内容一致。
**不追溯修改历史版本**：`0.24.1` 在 registry 上保持原样，
因为"已发布的版本不可变"比"历史看起来整齐"更重要。

### 修复：`dist-fresh` 看不见产物改动

`build-dist.py --check` 原先只比「源 sha 与 manifest 记录是否一致」。
实测：给 `dist/01-tokens/tokens.css` 加一段注释、再把 `--sp-4` 的值改掉，
`--check` 仍然打印 OK —— 而文档里写着「不要手改 dist，dist-fresh 会红」，
等于一道不存在的保护。

现在 `--check` 有两段判据：源 sha 一致 **且** 产物字节 == 生成器现算字节
（干跑一遍、逐文件比、不写盘）。手改产物会报出从第几个字节开始不一样。
发布路径同样受益：`npm run publish:check` 里就包含这道。

### 修复：`md-render --check` 的表格判据比措辞窄

文档写「表格必须是 `<table>`（不能是 div 模拟的）」，
实现只有一句 `<div ... class="...table`。
用 `class="grid"`、`role="table"`、或让 `<tr>` 跑出 `<table>` —— 三种都抓不到。

现在拆成三条可独立关闭的规则（表格子元素越界 / ARIA 角色模拟 / class 含独立词 table），
措辞同步收窄到"三种已知形态"，并写明"这是不是表格本身不可判定"。
新增 `--selftest` 13 条，含三条元反向（关掉对应规则必须变绿）。

### 发布治理

- `docs/VERIFY-RELEASE.md`：怎么核验一个版本 —— npm `gitHead`、
  attestation `subject` 与 registry `integrity` 的对应关系、Pages deployment 的 `sha`，
  以及 L0–L3 证据分级（明确 L2「全量文件完整性」目前不存在）。
- `docs/RELEASE-PROCESS.md`：生成链八个生成器的顺序、冻结点覆盖范围、
  npm 链与站点链两条独立状态机、六种失败组合的恢复动作。
- tag 从这一版起必须写成 `git tag -a vX.Y.Z -m "source-commit: <40 位>"`
  ——`release-gate` 会验证它等于 tag 实际指向的提交，且该提交被远端分支包含。
  `0.24.1` 及更早的 tag 没有该字段，走兼容判据。
- 发布工作流先 `probe` 再发布：npm / GitHub Release 各自按已存在与否门控，
  已存在的 npm 版本必须核 `provenance.gitCommit` 与 tag 指向一致，不一致判失败。
  `dist` 的两道语义比对**无条件**执行，不与 npm 是否已存在共用跳过条件。

---

## [0.24.1] - 2026-10-31

### `page.css` 补上 `<pre>` 的兜底（实测出来的，不是推演）

在 `.page` 环境里放一条 220 字符的长行，实测三种写法：

| 写法 | 结果 |
|---|---|
| 裸 `<pre>` | `doc=2048 / vw=375` ❌ 撑破 |
| `<pre class="code">`（没有 guide.css 时） | `doc=2211 / vw=375` ❌ 撑破 |
| `<div class="prose"><pre>`（没有 content.css 时） | `doc=2048 / vw=375` ❌ 撑破 |

三种都是 `overflow-x: visible` + `white-space: pre` ⇒ 长行顶到页面上，整页横向滚。

现有 84 个页面之所以没红，是因为每个 `<pre>` 恰好都另有来源
（`.prose > pre` 在 content.css、`pre.code` 在 guide.css）—— **那是巧合，不是契约**。
使用者照 `page.css` 写一页文档、贴一段长代码就会踩到。

修法只有两行，关键是选择器：

```css
:where(.page) pre { overflow-x: auto; }
```

`:where()` 把特异性压到 `0,0,1`（只算 `pre`），任何带类的规则都能盖掉它 ——
`.prose > pre` 与 `pre.code` 都是 `0,1,1`，稳赢。
写成 `.page pre`（同权重）则会变成"胜负取决于加载顺序"的随时会翻的脸。

只写 `overflow-x`，**不写** padding / background / font：那些是"代码块长什么样"，
属于 content.css / guide.css 的决定；这里只管"它不许撑破页面"。
实测确认：`.prose > pre` 的 `padding 16.3px` / 灰底 / `3px` 竖条 / 12px mono 一点没变，
裸 `<pre>` 也没有因此获得任何"代码块外观"。

### 图标态的品牌补上悬停提示

rail 下品牌只剩一个 20px 图形，鼠标用户没有别的线索知道它是什么
⇒ `demo` 的 `.shell__brand` 加 `title="金标准 · 财务台"`。

⚠️ 它只负责悬停提示。名字仍然来自 `.shell__brand-text` —— `title` 会**兜出**名字，
但 `H2` 判的是"文字是否被 `display: none` 掉"，不靠 `title` 兜，所以这条改动
不会掩盖"把 brand-text 改成 display:none"的破坏。

### 工程卫生：38 个页面写成了 `<body class="page page">`

`class` 里同一个类写了两遍。浏览器匹配一次，渲染无差异，但它是手误的化石，
而且会让人怀疑"是不是有两套 page 类"。

全库排查：**没有任何生成器产生它**（`gen-docs.py` 里是 `class="page"`），
也没有 CSS 选择器依赖双类（`.page.page` 零命中）、没有 JS 读 `className` 精确值
—— 是纯手写遗留。38 个文件各 1 处，已全部改回 `class="page"`。

### 版本同步

这一版三处改动都**不改渲染**（`overflow-x` 对已有页面本就是 `auto`；
`title` 不渲染；重复类名去掉后匹配结果不变），只改内容哈希。
所以两平台视觉基线重录后应当逐字节不变 —— 变的只有 `_stamp.json` 里的指纹。

---

## [0.24.0] - 2026-10-31

### 图标态：把"文档说的"和"示例做的"合回一份

`app-shell` 的 `.shell--rail` 一直有两套说法：

- `README` 用整节说明「名字必须来自可见文字 `.shell__link-label`，**不要**用 `aria-label`」，
  理由是名字只有一个来源，且抽屉里那份克隆离开 `.shell--rail` 作用域后能自动把文字补回来；
- 而 `demo.html` 的图标态实例**写的正是 `aria-label`**，`title` 也没有，可见文字压根没写。

门禁 46 条全绿，因为 `F12/F13/F14` 验的是内存里的 `railFixture()` ——
**fixture 是契约写法，demo 是相反写法**，判据只读前者。这不是某一条判据写错了，
而是判据落错了地方：使用者不会去读 fixture，他们照 demo 抄。

这一版补上三件事：

1. **demo 改用契约写法**：三个图标链接补上 `<span class="shell__link-label">`，
   去掉 `aria-label`（`title` 保留，它只负责鼠标提示）。
2. **图标态的品牌分两段**（新槽位 `.shell__brand-mark` / `.shell__brand-text`）。
   4.5rem 放不下品牌名，但"整个品牌 `display: none`"等于没有品牌；
   两段结构下只留标记，品牌名与 `.shell__link-label` 同一套手法视觉隐藏，
   仍在可访问树里，宽屏回来时字还在。标记用 `currentColor` 画 ——
   强制色下会被换成 `CanvasText`，`<img>` 里的颜色则不受影响。
3. **图标态的分组不用 `.shell__side-label`**：72px 放不下「数据 / 校验」这种词，
   折行会把图标挤散。改让两个 `.shell__side-group` 相邻，
   `+` 那条规则本来就为"无标签分组"准备了分隔线与间距。
   CSS 保留一条 `display: none` 兜底（防折行），但门禁判的是**demo 里不许出现**它 ——
   兜底是给使用者的，不是给范本的。

### 新增判据 `H1/H2/H3`（落在 demo 的真实 DOM 上）

| 判据 | 判什么 | 改了会怎样 |
|---|---|---|
| `H1` | 每条 rail 链接都含 `.shell__link-label`，且**浏览器算出的可访问名**等于那段文字 | 删掉 label ⇒ 红 |
| `H2` | 带品牌的 rail 实例必须是「标记 + 文字」两段，文字 1×1 且 `display !== none` | 退回纯文本品牌 ⇒ 红 |
| `H3` | rail 实例里不许出现 `.shell__side-label`（比 CSS 的容错更严） | 塞回一个 ⇒ 红 |

三条都是"存在性断言"，不需要反向控制；已逐条做过破坏验证（删 label / 拆品牌 / 塞标签），
每次都在跑完后从备份还原，并复跑确认回到全绿。

### 顺带：`perf-gate` 的两个洞（都在同一轮里被发现）

1. **单次测量把调度抖动当回归。** 夜里全量门禁报 `form-validation 首屏 303ms > 300`，
   而同一台机器连测三次是 `121 / 125 / 124` —— 门槛 300、稳态 125，余量 2.4 倍，
   却被一次抖动顶红。改成**首次超阈值时补测两次取中位数**；门槛与余量一个字没动，
   真回归会让三次全超（已用 `MAX_DOM_MS=60` 验证：三次数值 `108/132/139`，中位数照样红）。
2. **`goto` 不会因 404 抛错。** 原来的写法是 `catch { continue; }` ——
   于是"页面打不开"既不算通过也不算失败，在报告里直接消失（清单少一行，没人会数）。
   一开始只补了 `catch` 分支，拿一条不存在的路径去破坏，门禁照样报"全部在基线内" ——
   因为 **HTTP 状态码不是 JS 异常**，404 页也能读出 3ms 的 timing。
   ⇒ 补 `resp.status()` 判据（非 2xx/3xx 即失败），同一条破坏现在报
   `❌ 打不开（HTTP 404）`。

### 顺带：重建的生成物与文档

- `START-HERE.md` 组件表、`10-review/a11y-tree/app-shell.txt` 朗读快照、
  `size-baseline.json`、`dist/COSTS.md`：随本次改动重录（前两项是结构变了，
  后两项是体积变了）。a11y 快照的 diff 只有一行：rail 里新增的品牌链接
  `link "金标准 · 财务台"` —— 正好证明 `.shell__brand-text` 虽然 1×1，
  名字仍在可访问树里。
- `README.zh-CN.md` / `docs/BUDGET.md` 里写死的「467.2 KB 里 318.4 KB」改成
  「约七成是注释」，具体数指向 `dist/COSTS.md`（那份由 `dist-cost-gate.py`
  每次现算并当场比对）。加一个组件就漂的数字，不该写在文档里。
- 视觉基线：Linux 三套仍停在 `3eb9923`（强制色修复之前），本轮在 CI 上重录；
  Windows 三套随本次 HTML/CSS 改动一并重录。像素 diff 里 `switch.png` 的 3.7% 块差
  就是那次强制色修复（滑块加了边框才显形）—— **旧基线 vs 已验收的修复**，不是新缺陷。
- `ai/pitfalls.json` 加 `fixture-demo-split-truth`：这个失败模式的通用形态。

## [0.23.0] - 2026-10-31

### 预算治理：换掉「谁能改这个数字」

体积上限原本是 `perf-gate.py` 里的一个手写常量 `MAX_ALL_CSS`，半年里被改过六次：
`120 → 124 → 125 → 132 → 139 → 142 → 143 KB`。每次都在注释里写一段「这次为什么合理」，
每次理由都成立。

**问题不在任何一次改动，而在结构**：被约束的人手里握着那个数字。
于是「加组件」和「改上限」永远是同一个动作的两步，而下一次必然重演；
更糟的是上限抬到「随手加什么都装得下」的那天，这道预算就再也不会失败 ——
它还在跑、还在打 `OK`，但已经不再约束任何东西。

换成一本账（`05-audit/budget.json`）+ 五层判据：

| 层 | 判据 | 拦的是什么 | 触发时 |
|---|---|---|---|
| L1 | 单文件 ≤ 24 KB | 一个文件变成怪物 | 拆文件 |
| L2 | 单组件 ≤ 10 KB | 一个组件变成子框架 | 拆组件 |
| L3 | 总量 ≤ 授予 + 储备 10 KB | 常规增长 | **不用管** |
| L4 | 总量 ≤ 天花板 172 KB | 产品承诺 | 删，或走 ADR |
| L5 | 总量 ≥ 授予 − 死区 2 KB | 降下来没人收线 | `--ratchet` |

L3 与 L5 是一对：**L3 让正常更新免费，L5 让免费额度不会自己长大**。
只有两条同时在场，「不用动数字」才不等于「没有预算」。

**172 KB 是夹出来的，不是拍的**：路线图还剩 8~12 个候选组件，实测每个组件生效 CSS
中位数 2.4 KB（`delta` 1.5 / `metric` 1.5 / `app-shell` 2.4 / `shell-nav` 0.9 / `upload` 4.2）
⇒ 172 − 146 = 26 KB ≈ 11 个中等组件 —— **这个数就是按「把剩下的做完也不用再开会」定的**。
低于 160 会撞线（退回老毛病），高于 172 则对应 >28 KB gzip，与「小而全、可整包引入」的定位冲突。

`MAX_ALL_CSS` 与它那 20 行「为什么又调大了」的注释一起删除。
规则写在 `docs/BUDGET.md`（含 ADR 表格、三种动作、以及「不允许的理由」清单）。

### 判据自己的判据（这一版最容易被忽略的一节）

五个分支里，**日常只会触发一个**。天花板永远不会红（除非已经晚了），
储备不会红（除非用光），棘轮只在删代码后才该红 —— 于是「写反不等号」可以绿着跑一百次。

- `perf-gate.py --selftest`：8 条合成数字验分支**顺序**（越过天花板不能被「储备用尽」抢先），
  外加一条字节码接线检查（有人把比较内联回 `main()` 时它红）。
- `budget-selftest.py`（15 条，新门禁）：用 `FL_BUDGET` 指向**临时账本**，
  端到端跑真实的 `perf-gate.py` —— 退出码、失败文案、`--grant` / `--ratchet` 写盘、
  账本缺失、以及「跑完真账本 sha 未变」。
- 变异探针：把五个分支逐一改成恒假、让 `main()` 绕过 `verdict`、去掉授予次数上限
  ⇒ **5/5 全部被 `budget-selftest.py` 判红**，每次源码逐字节还原（sha 核对）。

### 冻结声明：`docs/STABILITY.md`

「别动了」有两种翻译，后果相反：不再修（下游一年后不敢升级）／不再**破坏**（修复继续到货）。
这份文件选第二种，并把「冻结」写成一组**可被机器检查**的承诺：令牌名、类名、JS 成员、
CLI 子命令与 `--json` 形状、契约字段、文件路径 —— 每条都指着一个正在跑的门禁；
再写清**没冻的**（选择器写法、注释、demo、文档、内部实现）、版本语义（迁移窗口 ≥ 一个次版本）、
解冻的三个条件，以及**覆盖不到的地方**（事件名没有运行时探针、`data-*` 只是人写的承诺、
视觉基线只覆盖我们自己拍的页面）。

### timeline（第 40 个组件）

被旧预算挡住的那一个：草稿 681 B，而旧模型只剩 419 B 余量。新模型下它只吃掉
储备 1.8 KB，**没有碰任何数字** —— 这正是新预算存在的意义。

几何契约（三条线必须交于一点）：**圆心 / 连接线中心 / 首行行盒中心**。
三者由同一组量派生（`--tl-dot` / `--tl-axis`），改圆点直径时它们一起走。
连接线从**自己的圆心**画到下一个的圆心（不是 `inset-block: 0` —— 那样第一条上方
会多出一小截悬空的线，看起来像「上面还有事件没加载」）。
「最新一条」用**尺寸 + 字重**两条非颜色线索，不用颜色。

`timeline-check.js` 13 条（A 语义 / B 几何 / C 反向 + D 强制色），含三条反向控制：
只把线挪 2px ⇒ 线心与圆心分离；去掉 `:not(:last-child)` ⇒ 末条长出线；
时间行高改 1.1 ⇒ 圆心不再对首行中心。另有一条**正向**派生检查：
改 `--tl-axis` 后圆点与线必须一起平移（证明它们同源，不是各写一遍）。

组件故意不给状态配色（已披露 / 待披露交给 `badge`）：颜色在强制色、色盲、打印
三种情况下会同时失效，而状态文字不会。

### 回归

- 全量门禁 **220 道**（218 + 新增 `budget-self` 与 `timeline` 两道）
- 组件 40（stable 40）· demo 页 43 · 契约 40
- 体积 **144.45 / 172 KB**（储备用了 1.8 / 10 KB；单文件最大仍是 `tokens.css` 14.5 KB）
- `timeline.css` 生效 1803 B（原始 7286 B，75% 是注释）

---

## [0.22.1] - 2026-10-31

### 强制色第 7 类缺陷：侧栏「当前项」变成五项全带竖线

0.20.0 给 `app-shell` 的强制色块写的是：

```css
.shell__link { border-inline-start: 3px solid transparent; }   /* 以为"免费预留" */
.shell__link[aria-current="page"] { border-inline-start-color: CanvasText; }
```

实拍（CDP + `forced-colors: active`）读到的不是这样：**五项全都长出 3px 左竖线**。
原因是强制色会把透明边框解析成实线 —— 链接上是 `LinkText`（实测 `rgb(0,0,159)`），
当前项是 `CanvasText`（`rgb(0,0,0)`）。等于当前项与其它项**只差一个色相**，
正是本库在别处一直反对的"只靠颜色"。

修法：不预留边框（零位移），当前项改用两条**非颜色**线索 —— 字重 700 +
行首一个系统色圆点（`content: ""` + `background: CanvasText`，绝对定位不参与布局）。

⚠️ 第一版圆点写成 `content: "•"`，实测**可访问名被污染**成「圆点 总览」
（CSS 生成内容会计入链接名）。改成空内容 + 系统色背景后，名字回到「总览」。
`Select` 层用系统色是安全的：进度条的 `Highlight` 就是这么活的，
真正会被替换掉的是**作者色**，不是系统色关键字。

### 门禁

`forced-colors-check.js` 新增 7 条（28 → 35）：

- **A7** 只有当前项带非颜色标记（字重 ≥700 + 圆点画出且非透明），其它项两者皆无
- **A7b** 所有项左竖线为 0（守住"透明边框预留"这条回归路径）
- **A7c** 圆点不进可访问名（问浏览器要 `accessibility.snapshot` 的名字，不数 DOM）
- **A8** 拖放区 `dragover` 与 idle 的差别不止颜色：强制色下两者边框色**完全相同**
  （都是 CanvasText），只有线型 dashed → solid 在替读者回答"现在能松手吗"
- **C7 / C7b / C8** 反向：剥掉 media 块 ⇒ 圆点消失；把**旧写法注回去** ⇒ 三项全都
  长出 3px 竖线；剥掉 `border-style: solid` ⇒ 拖放区两态重新同线型

这几条与 0.17.0 的 A1–A6 不同：那些判据问"图形还在不在"，
A7 问的是**两个状态之间的差别还在不在** —— 只测"当前项有标记"会全绿，
因为五项都有。

### 体积

`app-shell.css` +174 B（剥注释口径），全库 **142.7 / 143 KB**，没有抬上限。

---

## [0.22.0] - 2026-10-31

### 翻车点按「读者是谁」拆成两份文件

0.21.0 的 `ai/pitfalls.json` 混装了三类东西：组件缺陷、版式问题、交付过程。
在只收 UI 相关条目时这是对的，但它漏掉的恰好是**写出来给人看的那一类**
（演示要证明什么、引证要不要回源、页面进公众号会不会被剥成空白）。

新增 `ai/pitfalls-writing.json`，12 条，`scope` 恒为 `writing`、`components` 恒为空：

| 文件 | scope | 挂组件 | 谁会被它绊到 |
|---|---|---|---|
| `pitfalls.json` | component / layout / process | 是（`components`） | 写页面的人 |
| `pitfalls-writing.json` | writing | 否 | 写文案、做演示、发页面的人 |

**为什么不合成一份**：`agentcss ai components --json` 会把每条坑挂到组件上。
写作类没有组件可挂，混进去之后 `pitfalls: []` 就不再等于「这个组件没有坑」——
它还得表达「这条根本不属于组件」。字段一旦要同时表达两件事，读的人就分不清了。

CLI 侧：

- `ai pitfalls` 合并两份，JSON 多一个 `files` 字段（**覆盖面**：只加载了一份时，
  `count` 小不代表这类没有坑）
- `--scope=writing` 直接可用；`components --json` 仍然只挂核心文件里的条目
- 读不到某一份时往 stderr 写 `[WARN] … 本次未提供`，**不静默跳过** ——
  静默会让 `--scope=writing` 返回 0 条，而 0 条读起来是「这类没有翻车点」

### MCP：把「不做」写成可复查的决定，而不是一句口头结论

`ai/START-HERE.md` 新增 §7：三条理由（只读查询 / 第二份真值 / 多一个要信任的常驻进程）、
**什么条件下该重新考虑**（跑不了子进程、需要跨调用状态），以及真要做时的形状
（给 `cli.js` 套 stdio 适配，不在 server 里重新实现筛选 —— 那些判据在 CLI 里有门禁守）。

`llms.txt` 加一行"No MCP server"，免得 agent 去找一个不存在的东西。

### 门禁

`ai-layer-gate.js` 新增 ⑦ 系列 7 条（27 → 34）：

- 两份文件字段齐全、写作类不挂组件、跨文件 id 不重复
- CLI 合并条数 = 两份之和；`files` 里两份都在（少一份 = 静默丢了一半）
- `--scope=writing` 只返回写作类
- `components --json` 里挂着的 id 必须全部来自核心文件（写作类越界会点名）

反向控制：给写作条目挂一个 `components: ['table']` 并把两条 id 改成一样
⇒ ⑦′ / ⑦″ / ⑦⁶ 三条精确变红（34 → 31）；还原后回到 34/0。
另做一次人工反向控制：把 `pitfalls-writing.json` 移走 ⇒ stderr 出现
`[WARN] 读不到 ai/pitfalls-writing.json`，JSON 里 `files` 只剩一份、`writing count=0`。

`llms-full.txt` 由生成器合并两份（`Writing / publishing (12)` 一节），
仍是逐字节受 `docs-site-gate [11]` 守。

---

## [0.21.0] - 2026-10-31

### 发现层：让外面的 AI 找得到这个库

差异化的卖点是"机器可读契约"，但在此之前**没有任何自动发现入口**：
没有 `llms.txt`、没有 `AGENTS.md`，`ai/components.json` 是一份密封的文件 ——
不知道它存在的人不会去读，知道的模型也只能靠猜类名。

新增三份文件，各管一件事：

| 文件 | 谁写 | 作用 |
|---|---|---|
| `llms.txt`（2.2 KB / ≈550 token） | 手写 | 定位声明 + `npx agentcss ai …` 用法 + 五条硬规矩 |
| `llms-full.txt`（10.2 KB / ≈2.5k token） | **生成**（`05-audit/gen-llms.py`） | 一页看全 39 个组件（根类名 / tier / 成熟度 / 体积 / 用途 / 翻车点）+ 令牌 + 行为核 |
| `AGENTS.md`（7 行） | 手写 | 契约在哪、怎么查、怎么验 |

**为什么不把 52 KB 的 `components.json` 塞进 `llms-full.txt`**：
约 13k token，比整份文档大五倍，而其中 slots / variants / aria 这些字段
在"选组件"阶段用不上。`llms-full.txt` 只内联**决策需要**的字段，
其余用一条命令代替：`npx agentcss ai components --json`。

三份文件都进 `package.json` 的 `files`（`npm pack --dry-run` 可验）。

### CLI：`--json` 覆盖全部 11 个子命令

审计起点是"只有 components / tokens 支持 `--json`"，实测**7/10 支持**，
缺的是 `validate`（完全没有）与 `patch`（只在没写 `-o` 时裸打文档）。
`diff` 有，但四个命令各写一份 `flag('json') === true` 判定 —— 形状不统一。

现在：

- 11 个子命令（含新增 `pitfalls`）全部接受 `--json`
- 判定收敛到一个 `isJson()`（`--json=false` 不再被当成真）
- **失败也是 JSON**：`{ok:false, command, error:{kind,message}}` + 非 0 退出
  （旧版失败只有 stderr 一行中文，调用方拿到的是"空 stdout + 退出码 1"）
- `patch --json` 恒输出 `{ok, applied, deterministic, out, doc}`

判据在 `ai-layer-gate.js` ⑥′/⑥″：逐个子命令跑一遍，`JSON.parse(stdout)`；
再把参数改错，要求输出 `ok:false`。反向控制：把 `isJson()` 改成恒 `false`，
两条必红（实测 27 → 25）。

### 已知翻车点：`ai/pitfalls.json` + 挂到组件上

从累计 41 条的教训库整理出 **19 条**可复用的失效模式，按 `scope` 分三类
（component / layout / process），能对上组件的写进 `components`。

- `npx agentcss ai pitfalls --json --component=table`
- `npx agentcss ai components --json` 里每个组件多一个 `pitfalls: [{id,title}]`（**空数组也写**，形状恒定）
- 组件名拼错会**吵**：列出全部可用 id，而不是静默返回 0 条

⚠️ 教训库原文含项目名与日期，**不直接搬运**：入库版本逐条改写，
只保留失效模式与改法。原文 41 条不是 134 条 —— 以实际文件为准。

### 门禁

- `docs-site-gate` 新增 [11]：`llms-full.txt` 必须与现算逐字节一致；
  `llms.txt` 声明的组件数必须等于契约（实测把它改成 38 ⇒ 红）；
  `AGENTS.md` ≤10 行且必须指向 `ai/components.json`。
- 门禁总数不变（218）：新判据挂在既有两道门上，没有新增脚本。

### 语言

`llms.txt` / `AGENTS.md` 用**英文**，与 `README.md` 一致（英文在门口、中文在深处）；
JSON 的键与 CLI 开关本来就是英文。组件文档仍是中文，且在 `llms.txt` 里写明。

---

## [0.20.0] - 2026-10-31

### `.shell--rail` 接抽屉：图标在桌面，文字在抽屉

0.19.0 把 `shell-nav.js` 接上了，但图标态（`.shell--rail`）没验过。
一验就发现：**抽屉里只剩一排图标**。原因不在脚本 ——
脚本克隆的是侧栏节点，而侧栏里**本来就没有文字**（第 4 节的示范是 `aria-label` + 纯 SVG）。

真正的修法不是"在克隆时补文字"（那要第二份标记，或者让 JS 认识你的数据结构），
而是**文字从一开始就留在 DOM 里，只做视觉隐藏**：

```html
<a class="shell__link" href="#" title="总览">
  <svg … aria-hidden="true">…</svg>
  <span class="shell__link-label">总览</span>
</a>
```

抽屉把克隆挂到 `<body>` 下 ⇒ 克隆**离开了 `.shell--rail` 的作用域**
⇒ 隐藏规则不再命中 ⇒ 抽屉里自动变成「图标 + 文字」。没有第二份标记，也没有 JS 分支。

| 写法 | rail 里 | 可访问名 | 抽屉里 |
|---|---|---|---|
| 删掉文字 + `aria-label` | 图标 | 有（第二份真值） | **只有图标** |
| `display: none` | 图标 | **没有**（"链接、链接、链接"） | 有字（克隆不受影响，但 rail 已经废了） |
| `.shell__link-label` + 视觉隐藏 | 图标 | 有（来自可见文字） | **图标 + 文字** |

⚠️ `title` 只是鼠标提示。它还会**兜出**一个可访问名 —— 所以门禁 fixture 里故意不写
`title`，否则"把标签改成 `display:none`"这种破坏会被它盖住，判据看着还是绿的。

### 门禁 `app-shell-check.js` +5 条（F12–F14 / G0d / G4）

```
F12 rail：文字 1×1、不是 display:none，可访问名仍是「总览」
F13 rail：图标仍在 44px 命中区里居中（文字没参与布局）
F14 抽屉：克隆离开 .shell--rail 后文字自动回来（链接宽 312、标签 28×24）
G4  反向：把视觉隐藏改成 display:none ⇒ 字还在 DOM 里，可访问名变成空
G0d 前提：G4 的替换真的改到了文件
```

可访问名不是数 DOM 里的字，是问浏览器：`Accessibility.getPartialAXTree` 返回的
`name.value`。**`display:none` 的文字照样有 `textContent`** —— G4 证的正是这个差别，
也是"为什么不许图省事换成 `display:none`"的唯一硬证据。

### 仓库卫生：私有代号清单移出公开树

`05-audit` 里有两处写着代号：`outsider-audit.py` 是**明文**正则，
`publish-guard.py` 是字符串拼接。拼接只骗机器 —— 人读一眼就能拼回来，
而这两个文件随公开仓库发给每个人。同一类问题还有 `terms.USER_RE`：
它把本机用户名的前三字符写死在源码里。

现在：

- 词表统一走 `terms`（原来 outsider-audit 自己抄了一份，与 leak-scan 口径不同）
- 真实代号与用户名模式移出公开树
  （`.gitignore` 里，也不在 npm `files` 里 ⇒ 不进包）
- 读不到时**不假装扫过**：`terms.private_status()` 由三道扫描器打印
  「私有词表未加载 ⇒ 本次未覆盖」
- 公开源码只留一个假代号给自检夹具（`terms.DEMO_TERMS`），不指向任何真实项目
- **工具目录不再整目录豁免**：`05-audit/` 以前被两道扫描一起跳过
  （"工具必须含它检测的词"），代号正好躺在那个盲区里。现在按类别豁免 ——
  通用词（场景 / 流程 / 协作称谓）放过，**身份类照抓**
  （真实代号 / 用户名 / 本机绝对路径，见 `terms.identity_hits`）
- 顺带清掉工具注释里的 5 处本机绝对路径（盘符、临时目录）

**改动前后的同一份远端快照**（`19e8623`，那时还没推）：

| | 结论 |
|---|---|
| 改之前 | ✅ 零泄漏 |
| 改之后 | 🔴 代号 5 处 / 2 个文件 · 绝对路径 5 处 / 3 个文件 |

差的这 10 处全在 `05-audit/` 里 —— 也就是说，**旧的"零泄漏"是靠不看那里得到的**。
本地注入反向验证：往仓库里放一个真实代号 ⇒ 报「代号 1 处」，删掉即清零；
夹具 12 / 12（新增两条：工具目录里的代号必须抓到、工具目录里的场景词不许误报）。

⚠️ 历史提交里仍有旧版本。清历史要重写全部 SHA 并强推，会让已发布版本的
provenance 指向不存在的提交 —— 这一步留给发布者决定，本版**没有**自动执行。

### 回归

- `app-shell-check` 46 条全绿（本次 +5）
- axe 0 违规（34 条规则通过，含新一节的 3 个链接）- 可访问树快照：新增 1 个标题 + 3 个**有名字**的链接（"总览 / 实体 / 勾稽校验"）
- 视觉基线 45 / 46 页像素一致；`app-shell` 页高度 5027 → 5853（多了一节，有意）
- CSS 142.5 / 143 KB（本次只加了隐藏规则，**没有**再抬预算）

### 文档

- `app-shell` 的「图标态」从一句"必须有 aria-label 或 title"改成可执行的
  `.shell__link-label` 契约，并写清为什么不能用 `aria-label` 顶替。
- `README.zh-CN.md` 的注释占比 67% → 68%（459.0 KB 原始里 312.1 KB）——
  源码又长了一轮，数字跟着实测走。
- `ai/START-HERE.md` **保持中文**，顶部加了一段英文指引（英文读者走 `README.md`，
  契约走语言中立的 `ai/components.json`）。理由与边界写进 `CONTRIBUTING.md`
  的「语言」一节：它指向的文档全是中文，单翻这一页只会把人送到中文墙前。

---

## [0.19.0] - 2026-10-31

### 新文件 · `04-recipes/app-shell/shell-nav.js` —— 补上 0.18.0 留下的那个缺口

0.18.0 的 app-shell 文档写着"要抽屉就把 `.shell__side` 搬进 drawer 实例"。
那句话把一个六十行的活儿丢给了使用者：建按钮、克隆列表、断点判断、宽屏复位、
缺依赖时别装死。每个项目抄一遍，抄出来的版本各有各的漏 ——
这正是当年 `nav.js` 被做出来的同一个理由，所以这次做成一层。

| | 做法 | 为什么 |
|---|---|---|
| 复用谁 | `03-patterns/drawer` | Esc / 焦点陷阱 / 焦点归位 / 背景 `inert` / 锁滚动五件事全在它那儿 |
| 不复用谁 | `03-patterns/nav` | 它的列表**常驻在文档里**（桌面就是那条横排导航），抽屉与列表是同一节点；而这里的侧栏在窄屏是 `display: none`，需要"另建一份"。生命周期相反（常驻 vs 即用即毁） |
| 断点 | 不写在 JS 里 | 判据是"菜单按钮还在不在"（`offsetParent === null`）。写死 47.99rem 的话，CSS 改一个值 JS 就静默错位 |
| 缺依赖 | 拒绝初始化 + warn | 宁可没有按钮，也不要一个点了没反应的按钮 —— 窄屏下用户会反复点，然后认为整页坏了 |

### 修 `drawer.js` 一个"模态关不掉"的真缺陷

```js
if (t) t.focus(); else (f[0] || d).focus();      // 旧
```

"找到节点"被当成了"聚焦成功"。可节点存在 ≠ 能聚焦：`display: none`、`disabled`、
`inert` 都会让 `focus()` **静默无效**。

后果不是"焦点位置不理想"，是**关不掉**：焦点留在 `<body>` 上，
而 Esc 的监听挂在抽屉元素上 —— 事件冒泡不过去。背景此时已 `inert`，
Tab 也无处可去。**鼠标用户点遮罩能关，所以这个 bug 只在键盘下现形。**

现在判据改成"焦点**真的到了**"（比对 `document.activeElement`），没到就兜底；
兜底时也跳过隐藏项。这个缺陷是写 shell-nav 时撞出来的 ——
克隆来的侧栏继承了窄屏的 `display: none`，于是 `initialFocus` 命中一个看不见的链接。

### 同一个根因的第二个面：克隆会继承"隐藏"那条规则

`.shell__side` 在 ≤47.99rem 是 `display: none`，克隆出来的节点带着同一个类，
于是在抽屉里**也是隐藏的** —— 抽屉能打开、遮罩在、关闭按钮在，内容是空的。
加 `.shell__side--drawer` 修饰类，用 0,2,0 压过 0,1,0 那条，
不靠源码顺序也不靠 `!important`。

### 分类纠正：它是「必需」，不是「可选增强」

我第一版把它写成"可选增强"（"宽屏没有它一切照旧"）。那条理由只对桌面成立：
CSS 在窄屏无条件收走侧栏，没有这层脚本就是**一个入口都没有**。
START-HERE 的分类判据（aria 计数 11 ≥ 5）与我的初判相反，而判据是对的 ——
它数的是"这层为实现契约动了多少东西"。两个问题不等价，我当初混了。

顺带修 `.shell__topbar-end` 被压扁：窄屏上它会被标题挤到一半宽，
里面的文字折成两行，顶栏从 56px 长到 76px（`flex: none` 让标题先截断）。

### 门禁 `app-shell-check.js` +19 条（F / G 组）

```
F1 宽屏：opt-in 后按钮已注入（顶栏首位 / aria-haspopup / 名字取自 data-shell-nav），但不可见
F2 窄屏：按钮出现且热区 44×44，侧栏已收走
F3 点开：role=dialog + aria-modal + 有名字
F4 抽屉里是侧栏的**可见**克隆   ← 0.19.0 的真缺陷就在这条上
F5 克隆保留 aria-current
F6 克隆里没有与文档重复的 id
F7 初始焦点落在「当前页」，背景 inert + 已锁滚动
F8 Esc ⇒ 焦点回按钮、锁滚动与 inert 复位
F9 点链接先关抽屉
F10 开着抽屉拉宽 ⇒ 自动关
F11 缺 drawer.js ⇒ 不注入按钮 + 点名警告
G1/G3/G2 剥掉对应规则/监听 ⇒ 上面三条各自变红
```

三条反向控制都用**改文本 + 重渲染**，不是改运行时状态：
判据要证的是"这段代码有用"，不是"我能把它掰弯"。
每条前面还有一条 G0「替换真的改到了文件吗」—— 否则整套反向控制可能是空转。

### 文档纠错

`app-shell` 有三处写着"`drawer` 含 … 变宽自关"。**它没有** ——
"变宽自关"是 `03-patterns/nav` 的能力（`nav.js` 契约 ③）。
`drawer.js` 里连 `matchMedia` 都没有。三处已改；宽屏复位的责任现在明确由
`shell-nav.js` 自己承担（它也确实实现了，F10 守着）。

### 回归

- `app-shell-check.js` 20 → 39 条，全绿
- `drawer-check.js` / `nav-drawer.js`（44 条）全绿 —— 改 `drawer.js` 后复跑
- axe：**0 类违规**（42 页）；`landmark-unique` 是 demo 页六个外壳重名，已改名
- 可访问树 42 页 0 失败 · RTL 40 页 0 失败 · 视觉基线 46 页
- `gen-behavior.py` 扫描范围扩到 `04-recipes`（否则注入块会变成没人校验的死文本）
- 门禁总数 218（沿用同一道文件，未新增）

## [0.18.0] - 2026-10-31

新增两个组件：`upload`（表单控件最后一块）与 `app-shell`（工具型页面骨架）。

### 新组件 · app-shell（应用外壳）—— 两个"开发者的屏幕上绿、用户的屏幕上红"的坑

本库已有的四个 recipe 都是**内容型**版式（读 / 查 / 写 / 比），
缺的是**工具型**：左边一列常驻导航、上面一条工具栏、右边是主区。
每个后台项目都在手写它，而每一版都会踩同样的两个坑：

| 坑 | 桌面上的样子 | 用户看到的样子 |
|---|---|---|
| 主区少 `min-width: 0` | 1280px 屏幕一切正常 | 数据表多两列就**整页横滚**，侧栏顶栏一起被推走 |
| 高度用 `100vh` | **永远看不出来** | 手机地址栏展开时底部被裁一截，而且不出现滚动条 |
| 侧栏 `position: fixed` | 视觉上完全一样 | RTL 下侧栏跑到右边、主区仍在右边留白 |

所以门禁必须在"塞宽内容 / 缩到 375px / 打开强制色"的条件下量，量默认状态什么都测不出。

#### 布局决策

- **侧栏 `sticky` + `align-self: start`**，不是 `fixed`（留在 grid 流里，RTL 自动正确）
- **底色铺在 `.shell` 上，主区盖回纸色** —— 侧栏是 `sticky`，高度只到内容为止，
  底色画在它身上会出现"侧栏背景只到一半"
- **分界线画在 `.shell__main` 的 `border-inline-start` 上**，同理：它通高，侧栏不通高
- **窄屏把侧栏整列收走，不做抽屉** —— 抽屉已有 `03-patterns/drawer`
  （Esc / 焦点归位 / 背景锁 / 变宽自关），再实现一遍就是两份焦点行为

#### 门禁 `05-audit/app-shell-check.js`（20 条）

A 结构 / B 布局契约 / C 窄屏退化 / D 强制色 / E 反向控制。

E 组三条是这个组件最值钱的部分，它把"两个保险"拆开验：

```
E1   只去掉 .shell__scroll 的 overflow  ⇒ 页面横滚（B1b 红），主区宽度不变（B1 仍绿）
E1b  轨道换成 `1fr`（去掉 minmax）        ⇒ min-width: 0 单独兜住，主区仍不被撑破
E1c  再把 min-width 也去掉                ⇒ 主区从 1040 被撑到 1318（B1 红）
```

`minmax(0, 1fr)` 与 `min-width: 0` 是**两层**保险，各自独立生效 —— E1b/E1c
证明的不是"代码现在是绿的"，是"少了任何一层都会坏"。

#### 三个自己踩的坑

1. **契约是半截的。** 第一版只写了"宽内容要在自己的 overflow 容器里滚"，
   却没给那个容器。门禁 C2 在 375px 视口下量到 `docScrollWidth: 748` ——
   于是补了 `.shell__scroll`，并且它还缺 `tabindex="0"` + `role="region"`
   （axe 报 `scrollable-region-focusable`：鼠标能拖，键盘滚不动）。
2. **顶栏被页面骨架的 `.page h2` 撑高了 43px。**
   `.shell__title` 是 (0,1,0)，`.page h2` 是 (0,1,1) ⇒ 标题的 margin 赢。
   顶栏从 56px 变成 99px，而截图里只像"留白多了点"。
   修法是选择器加 `.shell__topbar` 前缀，不是 `!important`。
3. **反例被右栏的底色盖住了。** 反例的"撑破"是横向溢出，但 `.cmp__pane` 没有
   `overflow: hidden` 时，溢出部分会被**后渲染的右栏背景**盖住 —— 看起来两栏一样。
   给反例栏加 `position: relative; z-index: 1` 才让"越界"可见。

#### 回归

- axe：**0 类违规 / 1117 条规则通过**（42 页）
- RTL：40 页 0 失败
- 可访问树：42 页转录，0 失败
- 视觉基线：46 页（新增 1 页）

### 新组件 · upload（文件上传）—— 补齐表单控件最后一块

37 个组件里，表单控件有 input / select / combobox / choice / switch，
**唯独没有"选文件"**。于是每个项目自己糊一个 `<input type=file>`：
长得和全站不一样，而拖放、多文件、失败原因全缺。

#### 两层形态（同一条 CSS 的升级路径，不是两个组件）

| 形态 | 需要 JS | 得到什么 |
|---|---|---|
| `.upload` | **不需要** | 原生 `<input type=file>` + `::file-selector-button` 美化；原生文件名回显、表单提交、`accept` 过滤全走浏览器 |
| `.upload--drop` | 需要 | 加一层拖放区 + 文件列表 + 大小/类型/数量校验 + 移除 |

保留基础形态不是"顺手多做一层"：拖放区一旦是唯一入口，**JS 没加载就等于没有上传功能**，
而且用户看不到自己选了什么（原生文件名回显被视觉隐藏吃掉）。

#### 三条硬约定（都写进了 README 与门禁）

1. **`input.files` 是唯一真值，列表是镜像。** 拖放不是"第二条通道"，
   它把文件塞进 `input.files` 再重画。代价是再次选择/拖入会**替换**列表
   （与原生 `<input multiple>` 一致）；收益是 `<form>` 序列化、`FormData`、
   原生校验全都不用重写，也就不会出现"列表里有、提交时丢了"。
2. **校验只有一份实现**（`_validate`），拖放与原生选择都调它。
   写成两遍不会"难看"，会**漂移** —— 某天给拖放加了大小限制忘了给原生选择加，
   结果同一页面上拖进去的被拒、点选进去的通过。这种 bug 只有用户会碰到。
3. **`DataTransfer` 不存在时明确拒绝。** 老 Safari（< 14.1）没有构造器 ⇒
   `input.files` 不可写。此时照样渲染列表、照样派发事件，用户会看到"文件进去了"，
   点提交却什么都没有，**且不报错**。本组件提示"当前浏览器不支持拖放"并**不接收**。

#### 门禁 `05-audit/upload-check.js`（23 条，四组）

- **A 结构**：基础形态可见、增强形态是 1px 视觉隐藏（**不是** `display:none`）、
  仍在 Tab 序列、dropzone 是 `<label for>`、播报区不在 `<ul>` 内、空列表不占位
- **B 行为**：真值方向、镜像一致、超限/类型/数量三种拒绝都不进 `files`、
  删除后索引不错位、**两条入口对同一文件给出同样结论**、
  `DataTransfer` 缺失时不假成功、进度按需插入
- **C 强制色**：边框仍在且与背景不同色、`currentColor` 图标没变白
- **D 反向控制**三条：`display:none` / 只清空 `files` 不动 DOM / 去掉 `border`

#### 三个自己踩的坑

1. **`<label aria-hidden="true">` 会让 input 失去可访问名。**
   第一版给 dropzone 加了 `aria-hidden`（理由是"名字由 `.field__label` 提供"），
   axe 在对比块里直接报 `label` **critical** —— 那里没有 `.field__label`。
   改成让 label 自己说话：读屏会念两遍（啰嗦），但**任何用法都不会没有名字**。
   干净的写法要求使用者不漏写 label，而没有任何门禁拦得住这件事。
2. **空的进度槽会占一整行。** `.upload__progress` 显式跨满整行，
   常驻的话 grid 就多一条隐式轨道 ⇒ "待上传"的项比"被拒"的项高 12px。
   改成**按需插入**（`setProgress` 时现建）。
3. **`min-height: 50px` 抹平行高，是个假象。** 本库的 `box-sizing: border-box`
   挂在 `.page *` 上、是选配（组件库不改宿主盒模型）——
   同一句 min-height 在有骨架的页面里算出 50，在没有骨架的页面里算出 68。
   改成给缺失的那一格补一个同尺寸的 `::after` 占位，两种盒模型下都是 50。

#### 回归

- axe：**0 类违规 / 1083 条规则通过**（40 页）
- RTL：40 页 0 失败（含新页面）
- 命中区：`.upload__remove` 32×32 ——**仅 AA**，有意为之（列表项只隔 4px，
  44px 会溢出到相邻项的可行点区域上）。已登记进 `tap-target.js`，
  让它**被量出来**而不是藏在"没登记所以没被测"里。
- 视觉基线：45 页（新增 1 页）
- 门禁总数 216 → 217

## [0.17.0] - 2026-10-31

### 能力 · 强制色模式（Windows 高对比度）：从"3 个 CSS 有 media 块"到"逐页验证 + 门禁"

**起因**：`docs/ACCESSIBILITY.md` 里一直挂着一条缺口 ——「强制色板只覆盖 6 个 CSS，
未逐组件验证」。这句话是诚实的，但它同时意味着一件事：**其余 34 个 CSS
在高对比度下是什么样，没人知道**。

用 CDP 的 `Emulation.setEmulatedMedia` 把 `forced-colors` 打开逐页实拍，
结果不是"样式略糙"，是**信息直接消失**：

| 组件 | 强制色下实际发生的事 |
|---|---|
| progress（线形） | 735×6 **整块空白**，轨道与填充同色，进度归零 |
| progress（环形） | `conic-gradient` 被整条移除，只剩一个漂着的 `72%` |
| switch | 滑块**完全消失**（白底 + 阴影被丢弃 + 无边框），开关只剩空心胶囊，**开与关看不出区别**；修好滑块后还发现禁用态与可用关态**完全一样** |
| table 排序箭头 | `mask` 还在，但 `background-color: currentColor` 被换成 Canvas ⇒ **白底白箭头** |
| input 错误图标 | 同上，叹号圆标变白 |
| skeleton | 整块变白 —— 看起来像"加载完了，内容为空" |
| choice 单选圆点 / indeterminate 横线 | 同上模式，圆点与横线消失（**checkbox 的勾反而没事**，因为它用 `border` 画） |

这些问题在正常截图里一个都看不见，在 axe / 对比度检查里也**全绿**：
强制色不是"对比度不够"，是"颜色被换掉之后语义丢失"。所以它必须单独一道门禁。

### 加了什么

- **`05-audit/forced-colors-check.js`**（新）—— 三组判据：
  - **A 规则层**（fixture + 真实 CSS）：6 类缺陷逐条断言"前景 ≠ 背景"
  - **B 页面层**：同样的模式扫过 37 个真实 demo，防止"修完这几个，别处还有同款"
    （B3 就是这么抓出 `choice` 的 —— 我原本没打算改它）
  - **C 反向控制**：把修复剥掉再跑一遍，**必须变红** —— 否则 A 组的绿只证明
    "代码现在是绿的"，不证明判据有牙
- 已接进 `check-all.sh`（浏览器门禁段，紧随 `container-query`）。

### 改了什么（6 个 CSS）

- `progress.css`：轨道加 `outline: 1px solid transparent`；填充条
  `@media (forced-colors: active) { background: Highlight }`；环形补 2px 轮廓
- `switch.css`：滑块 `border: 0` → `1px solid transparent`；开态轨道用 `Highlight`；
  禁用态三处用 `GrayText`；顺手修掉一条**从未生效过**的
  `border-color: var(--accent)`（border 为 0 时它是死代码，加了边框才突然显形）
- `table.css` / `input.css`：mask 图标的 `background-color` 在强制色下改 `CanvasText`
- `skeleton.css`：填充改 `GrayText`（系统语义正是"占位/非正文"）
- `choice.css`：radio 圆点与 indeterminate 横线改 `CanvasText`

### 三条实测规律（省得下个人再试一遍）

1. `border: 1px solid transparent` 与 `outline: Npx solid transparent`
   在强制色下**自动变 CanvasText 实线** ⇒ 边界预留不需要 media query。
   但 `box-shadow: 0 0 0 1px transparent` **无效** —— 阴影整个被丢弃。
2. **用 `background-color` 画"前景图形"必死，用 `border`/`color` 画则活。**
   强制色按属性换色：背景换背景色、前景换前景色。把图形画在背景属性上，
   等于把它声明成了背景。
3. **不能把 `rgb(0,0,0)` 当成 Canvas。** 黑既可能是亮色主题的 CanvasText，
   也可能是暗色主题的 Canvas —— 同一个 RGB 在两种主题下含义相反。
   判据只能问"这个图形和它所在的那块底，颜色一样吗"。

### 两个判据自身的坑（都已修，记在这里）

- **切媒体特性 ≠ 样式已重算完**：`.switch__track` 有
  `transition: background var(--dur-fast)`，切到 `forced-colors` 后读它拿到的是
  **过渡起点**（纯白），等 250ms 才是终态。而 progress / table / choice 没有
  对 `background` 做过渡 ⇒ 立刻就对，于是同一个门禁里"有的过有的不过"。
  修法是 `document.getAnimations().forEach(a => a.finish())` 把动画推到终态，
  不是加 sleep。（和 0.16.1 那次「`networkidle0` ≠ JS 就绪」是同一类错误。）
- **模拟色板与真机不是同一套**：`GrayText` 在 Chromium 模拟里解析成
  `rgb(96,0,0)` 深红，真实 Windows 高对比度主题下是灰。所以本文档与门禁
  都不写具体 RGB，只判"是否等于背景"。

### 视觉基线

Windows 三套（light / dark / RTL）已重录。像素比对结果：**43/44 页零差异**，
只有 `switch` 有 112 个像素（0.0133%）变化，集中在滑块圆角的抗锯齿边缘；
`switch-geometry` 复验滑块仍是 20×20、上下间隙对称 ⇒ 尺寸未变。
Linux 三套由 CI 的 `shoot_baseline` 重录。

### 顺带修掉一个"环境假装成代码"的假红

全量 4 路并发跑完，`tap-target` 与 `rtl-render` 同时红，而且数字都像代码缺陷：

```
ios 验证页 单选/复选  79×22  ❌（单独跑 360×44 ✅）
analysis-report 希伯来语膨胀溢出 1464px（单独跑 0）
```

归因错了两次（先怀疑 CSS，再怀疑"并发下量得早"），最后靠
**把脚本退回 git 原版、只换环境**才查清：8000 上跑的是
`05-audit/serve.py` —— **单线程** HTTPServer（给"看 demo"用的），
而门禁该用 `http-serve.py`（256 backlog + 守护线程）。
4 路浏览器并发拉 CSS/字体时单线程排队 ⇒ **样式还没落地就被量**。

`check-all.sh` 的 canary 当时只比对 `index.html` 的**字节**：
它验"是不是同一棵树"，不验"这服务撑不撑得住并发" ⇒ 同一棵树 + 单线程服务器，
canary 愉快放行。

- `http-serve.py`：每个响应加 `X-FL-Gate-Server: threaded-256` 身份戳
- `check-all.sh`：canary 升级为**字节一致 + 身份戳**两条都要；
  缺戳时直接说"很可能是 serve.py，会假红"，而不是笼统报错
- `tap-target` / `rtl-render`：顺手补了 `document.fonts.ready` + 两个动画帧
  （换文本后确实要重等字体，是真稳健性）—— 但注释写明**这不是那次假红的解释**，
  不冒领功劳

全量复跑：**216 道 · 0 失败**（1 道 SKIP 是 `benchmark-records`，真实模型记录 0 份，
与本次无关）。

## [0.16.1] - 2026-10-31

### 判据 · `a11y-ax` 在并发下量到过"组件还没初始化完"的树

全量门禁 4 路并发时，`a11y-ax` 红了一次，而单独跑永远绿：

```
- combobox "关注板块" [hasPopup=listbox]
+ textbox  "关注板块"
```

`goto(waitUntil: 'networkidle0')` 只保证**网络静了**，不保证组件的 JS 已经改完 DOM。
combobox 的 `role`/`aria-haspopup` 是脚本后期设上去的 ⇒ 加载慢半拍时，
量到的是初始化前的 `textbox`。

**危险的方向不是红，是绿**：如果那一次恰好是 `--update`，基线就会录下
"初始化前"的树 —— 之后每次真跑都红，而人会以为是组件坏了。

修法：转录改成**稳定采样** —— 连续两次逐字节相同才算数，最多 6 次；
仍不一致 ⇒ 判失败、**不录基线**，并打印"这页 AX 树不稳定"。

⚠️ 本机**无法复现**那次并发 flake（单跑 40 页 × 多次全绿）。所以这里不宣称"已修复"，
只宣称"不会再静默地量到一份错的"：
- 静态页 ⇒ 正常返回树（不误杀）；
- 每 25ms 翻转一次 role 的页 ⇒ 6 次采样内永不一致 ⇒ 返回 null（拒绝取证）。
两条都用夹具验过（夹具不入库，是探针）。

## [0.16.0] - 2026-10-31

### 布局 · 断点看**槽宽**，不看视口（`[data-cq]` + `@container`）

全库 44 个 CSS 文件里 `@container` 曾经是 **0 处**，所有断点都是 `@media`。
有一类布局因此是错的，而且**在库自己的 demo 里永远测不出来**：

- 1440px 页面上，右侧 320px 栏里放 `.card--row` ⇒ 视口断点不触发 ⇒
  卡片保持横排：160px 图 + 160px 文字，标题折三行；
- 同一个页面上，报告被放进 700px 阅读栏 ⇒ 视口 ≥1024 ⇒ 硬排 `1fr + 15rem`，
  正文每行七八个字。

这是**参考系错了**：视口宽度不等于组件所在槽位的宽度。

做法是显式标记 + 两个方向都写：

```html
<aside class="rail" data-cq>          <!-- 这一层就是组件眼里的"窗口" -->
  <div class="card card--row">…</div>
</aside>
```

- `[data-cq] { container-type: inline-size }` 放在 **`tokens.css`**（唯一必须引入的文件），
  不是 `page.css` —— 否则"只拿一个组件"的页面会拿到一份永不生效的 `@container`；
- **不自动给组件加 `container-type`**：它会带上 `contain: layout`，
  让元素成为 `position: fixed` 后代的包含块 ⇒ 抽屉/全屏浮层会被关进那个盒子；
- **没有 `data-cq` 时整条不生效**（实测：没有容器祖先时 `@container` **不会**退回视口），
  未标记页面的渲染与 0.15.0 完全一致；
- **两个方向都写**：`@container (max-width)` 只能"变窄"，撤销不了一条已生效的
  `@media`（不匹配不会撤销任何规则），所以"标记过的槽以槽为准"还得写 `min-width` 那条。

判据 `container-query-check.js` 10 条，覆盖 card 与 report 的
「槽窄 / 槽宽 / 未标记 / 视口回退 / 容器盖过视口」五种情形，外加一条
**降级证明**：把 `@container` 整块从 CSS 文本里剥掉再跑 —— 布局必须不再按槽切换、
且不塌（`cardH>0`、图片仍 160px）。老引擎（Chromium 97）看到的就是剥掉后的那一份。

### 判据 · 文档事实漏了两种写法，英文 README 因此落后两个版本

`doc-facts` 只认中文句式「共 N 个（stable A / beta B）」与「N 个组件」，
而英文 README 写的是 `**35** components (31 stable / 4 beta)`：

| | 文档 | 实际 |
|---|---|---|
| 组件数 | 35（31 stable / 4 beta） | **37（37 stable / 0 beta）** |
| primitives 条数 | 13 | **15** |
| 表里缺的行 | — | `metric`、`delta` |

两个版本（0.14.0、0.15.0）里它每轮都通过，因为门禁**读不到那种写法**。
现在补两条判据：英文的 `N components (X stable / Y beta)`（两种语序都认）、
分档标题 `### primitives (N)`；自检各加一条反向用例，另加一条正向基线
（写对了必须绿）。**"清单里少了什么"比"数字错"更难发现** —— 所以分档条数也进了门禁。

### 更正 · 上一轮盘点里把 `@layer` 排成 P1，是错的

`docs/CONVENTIONS.md` 第七节与 `docs/LAYER-BASELINE.md` 早有结论：7 行真机实测里
Android 14 · 百度浏览器（Chromium 97）**缺 `@layer`**，而 `@layer { … }` 不支持时是
**整块丢弃** ⇒ 那一层样式直接消失。切层在这个库里不是改进，是会让部分浏览器变白屏。教训是：**"0 处"只说明现状，不说明原因；有门禁守着的"没有"，
几乎都是决定。**

### 体积

分两个口径写，因为这两个数差 **16 倍**，只看一个会得出相反结论：

| 口径 | 变化 |
|---|---|
| **发布载荷**（`dist/*.css` gzip） | card **+35 B** · report **+51 B** · tokens **+36 B**（合计 **+122 B**） |
| **源码**（含注释，`size-baseline` 量的就是这个） | 全库 gzip 259.7 → 261.5 KB（**+0.71%**）；card +16.9%、report +17.4% |

差异全在注释：`dist/` 剥注释，源码保留 —— 而"为什么两个方向都要写"这件事
必须留在源码里，否则下一个人会删掉一半。基线按显式重录记下（`--record`）。

## [0.15.0] - 2026-10-31

### 行为 · dropdown 的「打字跳项」收编 typeahead 核（**最后一个 beta 升 stable**）

`ai/behaviors.json` 里最后一条真缺口是 `dropdown` 的 `typeahead:gap`：
APG Menu 把"按字符跳到名字以它开头的项"列为 `(Optional)`，本库确实没做。
这一轮补上，走 `typeahead` 核（不新写一份）。

接线时补了两件核不管的事：

- **打开/关闭都清缓冲**：上次关菜单前打了一半的前缀不该留到下次；
- **匹配前剥掉开头的装饰符号**：带勾选的项文本是「✓ 按日期」，
  不剥的话打「按」永远匹配不到。这和 table 列头把 `↕` 念出来是同一类问题 ——
  装饰符号混进了"名字"里。

⚠️ 一个必须写明的限制：**中文标签打不出来**。IME 组字时 `keydown` 给的是
`Process` / `Unidentified`，拿不到字符。所以这条能力天然只对拉丁字母标签有效 ——
这也是 APG 把它标成 Optional 的现实原因。判据因此用一张**英文夹具**测
（只换标签、跑的是同一份 `Dropdown.create`），demo 的中文菜单不受影响。

判据 6 条，每条各有独立突变体（删分支 / 去掉同字母特判 / 不累积前缀 /
不剥装饰符号 / 没找到就跳首项 —— 每次只有对应的那条红）：

| 判据 | 断言 | 只被哪个突变体打红 |
|---|---|---|
| ⑦ 首字母 | 打 `p` ⇒ Paste | 删掉打字分支 |
| ⑦b 同字母循环 | `c` `c` ⇒ Copy → Cut | 去掉 `repeated()` 特判 |
| ⑦c 前缀累积 | `s` `e` ⇒ Select all | 把 `buf +=` 改成 `buf =` |
| ⑦d 不匹配不动 | 打 `z` 焦点不变 | `return -1` 改成 `return 0` |
| ⑦e 关闭态 | 关着打字不开菜单 | 删掉打字分支 |
| ⑦f 装饰符号 | 打 `c` 命中「✓ Copy」 | 去掉剥符号那一步 |

### 判据 · 全库 stable 之后，ladder 怎么才算没瞎

37 个组件全 stable，`maturity-gate` ③（"不得全落同一档"）按时报红。
门禁自己写了两条路：加严判据，或显式声明台阶退役。这轮走了**第三条**，
因为前两条都不诚实：为了"留几个 beta"而加严是拿数据凑判据，直接删掉 ③ 又是放走量具。

⇒ ③ 改成：全库 stable 时先做**正向控制** —— 给一个真实组件临时塞一条合成债务，
重算必须降成 beta；撤掉必须回到 stable。通过了才放行，并在输出里说明
"阶梯退而不休"。**分支里唯一的证据就是"判据仍然会红"**，不是一个允许全绿的开关。

反向控制也跟着换了：原来的突变体是"把矩阵洗白"（全改成 core）——
全库达标后这已经是**合法状态**，突变消失了。改成"**把判据改松**"
（让 `recompute` 忽略债务、一律返回 stable）⇒ 正向控制抓得到 ⇒ ③ 红，且只红这一条。

### 体积

`dropdown.js` 多背一份 typeahead 核（gzip **6.4 → 7.6 KB / +18.9%**）。
全库 gzip 258.5 → 259.7 KB（**+0.46%**）。基线按显式重录记下（`size-baseline.py --record`）。


### 行为 · drawer / overlay 的「关得掉」收编进核（beta → stable）

`ai/behaviors.json` 里这两格写着 `manual` 已经很久了，理由也很诚实：0.8.6 评估过，
但核当时只有"点外部一律关"，而这两个都是**模态** —— 收编等于给它们引入错误行为。
于是 Esc 各留一份手写实现，I-14 的病留在原地。

这次补的是核缺的那一半：`outside: false`（模态层**不进栈**）。
不进栈的后果写进了核文件头：模态层不再参与"点外部关最内层"的仲裁 ——
它压根不该被这条规则选中；Esc 走元素监听器，与栈无关。

- `drawer`：删掉手写的 Esc 分支与 `if (e.target === host) close()`；
  `inside` 只放抽屉本体，遮罩**不在** inside 里（放进去就等于声明"点遮罩算内部"）。
- `overlay`：删掉手写的 Esc 分支；点遮罩关闭仍是它自己的语义
  （带 `danger` / `closeOnBackdrop` 两个前置条件），没并进核。

判据跟着补，且都不是"改完再看一眼"：

- `dismissable-check` ⑧ 模态点外部不关、⑧b Esc 仍关得掉（两半分开断 ——
  只断"不关"的话，把关闭路径整条删掉也能过）、⑨ 模态不进栈（模态里开菜单，
  点外面只关菜单）。自检突变从 3 个加到 **5 个**，新增的两个专打 `outside`。
- `drawer-check` ⑧ 点抽屉内部不关、⑨ 点遮罩关闭。
- `overlay-check` ⑤c `body` 上的外部点击不关模态。
- 反向实验：把遮罩写进 drawer 的 `inside` ⇒ ⑨ 红；把 overlay 的 `outside` 改回
  `true` ⇒ ⑤c 红。

成熟度：**stable 36 / beta 1**（原 33 / 4），`strict` 档位下不可用的组件从 4 个降到 1 个
（只剩 `dropdown` 的 `typeahead:gap`）。`budget.manual` 棘轮从 2 收到 **0**。

### 判据 · accordion 那格 `roving:gap` 是**写错了**，不是没做

同一轮里核对 APG 原文才发现：`ai/behaviors.json` 里 accordion 的 roving 写着
"APG 把方向键列为**可选**增强，本库未实现" —— 这句话不成立。APG Accordion 的
Keyboard Interaction 只有 `Enter`/`Space`、`Tab`、`Shift+Tab` 三项，
**没有**方向键 / Home / End，也没有"可选"字样（w3.org 原文，2026-10-30 取）。

而组件 README 第 68 行早就写了同一个结论，还多给了一条更硬的理由：
移动端的方向键就是**页面滚动键**，抢过来会直接和滚动打架。
⇒ 矩阵没跟上组件自己的文档，让 accordion 白背了一个 beta。

改成 `n/a`（附核对日期与链接），不是"为了升 stable 而改判据"——同一轮里
`dropdown` 的 `typeahead:gap` **保留**：APG Menu 明确把"按字符跳项"列为
`(Optional)`，本库确实没做。两格按同一条标准判：矩阵记的是**规范要求什么**，
不是我们想不想做。

**体积代价**：两个组件各多背一份核 ⇒ gzip 总体积 **+0.49%**（257.2 → 258.5 KB），
`drawer.js` 单文件 gzip 3.4 → 4.5 KB（+32.7%）。这是「注入而非运行时依赖」的既定代价，
`size-baseline` 已按显式重录记下。顺带把注入块里 429 字节的长注释挪回核文件头
（8 个使用点都背一份），把原本 +1.53% 压回 +0.49%。

### 判据 · 「打开」的三条输入路径现在有一张矩阵

起因不是新 bug，是**判据的覆盖面**：`dropdown` 的菜单开了、焦点留在按钮上，
而当时 212 道门禁全绿 —— 因为那条判据只按了 `↓`。读屏在浏览模式按 Enter，
浏览器把它变成**一次点击**，走的是另一条分支。

新增 `05-audit/opener-path-check.js`：`dropdown` / `select` / `popover` / `overlay` /
`drawer` 五个"点一下就开"的组件 × 三条路径（键盘 / 鼠标点击 / 读屏合成点击），
每格断言「打开 + 焦点到位」，并额外判**三条路径结果必须一致**——不一致本身就是缺陷，
哪怕每种结果单独看都能自圆其说。

「焦点到位」按组件各自的合法形态断：菜单 / 对话框 / 气泡是**焦点移进弹层**；
select-only combobox 是**焦点留在按钮 + `aria-activedescendant` 指向选中项**。
后者是这一轮实测出来的：拿"DOM 焦点必须进列表"去要求它，会把自己判成缺陷。

`--selftest` 用一张故意写坏的夹具证明它分得清三条路：只监听 `keydown` 的实现在
键盘上绿、在另两条上红；只监听 `pointerdown` 的只在鼠标上绿；开得了但不动焦点的
三条全红，且**"没打开"与"打开了没移焦"分开判**。

结论：五个组件 15 格全绿 —— 这一类没有新缺陷，变的是判据，不是实现。

### 文档 · select 的「焦点落在选中项」说清了是哪一种焦点

原文只写"落在选中项（不是第一项，也不是按钮）"。实际实现是
`aria-activedescendant` 指过去、DOM 焦点留在按钮上 —— 这是 APG 对
select-only combobox 的合法形态，但按字面拿 `document.activeElement` 去核对会判成缺陷。
已补一段说明「活动项 ≠ DOM 焦点」，并指出判据是按哪一种断的。

### 文档 · 无障碍人工测试补上「标题层级」这一格

九个页面的 `H` 键逐级跳从"未执行"变成实测结论：NVDA 念出的 **107/107 条**级别与页面
结构逐条一致，九页走到底都念「往下没有标题」。证据是读屏交给语音合成器的原文，不是
人耳旁听 —— 与第一轮同样的口径。

同一轮把机器侧的结构扫描从 9 页扩到**全站 96 页 / 887 个标题**：每页恰好一个 `h1`、
跳级 0 处、空名 0 个，层级只到 3 级（`h1×96 · h2×581 · h3×210`），DOM 里的标题数与
无障碍树里的 heading 节点数逐页相等。

三条 axe 规则（`heading-order` / `page-has-heading-one` / `empty-heading`）各做了一次
破坏实验，确认真的会红；外加一条反向对照（合法的 `h3 → h4` 仍然全绿），
证明它们不是"见到 `h4` 就报"。实验表在
[docs/A11Y-MANUAL-PROTOCOL.md](docs/A11Y-MANUAL-PROTOCOL.md)。

### 文档 · 协议页补了三个实操坑，都是这一轮踩出来的

1. 读屏按 **URL** 记忆浏览光标，复用同一个 URL 会从上次的位置继续 ⇒ 看起来像"本页没有标题"。
2. 加载后按 `↑` **不一定**读到 `h1`（有时落在导语段落上）⇒ 用 `H` 再 `SHIFT+H` 取。
3. 末端那句「往下没有标题」是**证据**不是失败。

### 更正 · 一句话当时没有证据

协议页原来写"九个页面都跑过 Tab 遍历……标题层级本轮没做"。前半句没错，但
"**从页面顶部**按 Tab 走一遍"里的"从页面顶部"没有证据：脚本里那行 `CTRL+HOME` 走的是
一个不支持 `HOME` 的按键通道，一直返回 `rc=1`，等于空操作。
Tab 遍历本身走焦点顺序、不依赖浏览光标，所以结论不受影响；这句话已改成它真正证明的东西。

## [0.13.2] - 2026-10-30

### 修复 · 下拉菜单打开时，焦点没有交给第一项

读屏用户在浏览模式下按 Enter，NVDA 会把这次按键变成**一次点击**。而原先只有键盘
分支里会聚焦首项，click 分支只负责打开 ⇒ 菜单开了、焦点还留在按钮上，菜单项
永远进不去。真机实测（NVDA + Edge）：修复前焦点元素是那个按钮，修复后落在第一项。

修法是把聚焦收进 `open()`，两条路径共用。

### 修复 · 表格列头把排序符号念了出来

列头按钮的可访问名里混着 `↕`，读屏念成「公司 · ↕ · 按钮」。
来源是 `.table__sort::after { content: "↕" }` —— Chromium 把伪元素文本算进了
可访问名。改为 `content: ""` + `mask` 图像画箭头：仍是 ↕ / ↑ / ↓ 三种形状、颜色走
`currentColor`，**标记结构不用改**（外部集成方无需动 HTML）。

尺寸不是零差异：箭头 5×12 → 4×10 px（393 视口实测），墨量反而更足（3.7 → 4.9），
垂直居中也更准；但它的盒子宽了 2px，同一表内右对齐各列最多右移 6px。

🔴 2026-10-30 更正：这条原本写着「不要改用 `content: "↕" / ""` —— Firefox 不支持」。
**那句是错的**：三个引擎实测都接受该语法，也都把 ↕ 从可访问名里去掉了。
真正的理由是**老引擎**——该语法要 Chromium 108 / Firefox 128 / Safari 17.4，
不认的引擎会丢掉整条声明、箭头彻底消失，而支持矩阵里有 Chromium 97（Android 百度浏览器）。
实测矩阵见 [docs/A11Y-MANUAL-PROTOCOL.md](docs/A11Y-MANUAL-PROTOCOL.md)。

### 判据 · 两处都补了能抓住它的检查

- `dropdown-check` 新增「点击打开也聚焦首项」。原来只测 `↓` 这条键盘路径，
  所以上面那个缺陷在 111 道门禁全绿的情况下一直存在（用改前的代码做过对照：
  `↓` 绿、`↑↓` 绿、点击红）。
- `table-check` 的排序判据改为读 `mask` 的自定义属性；把降序箭头改成升序形状的
  破坏实验能当场判红，说明它仍在看结果而不是结构。

### 文档 · 无障碍人工测试协议补上实测结果

九个页面跑了一轮 NVDA 朗读（证据是读屏交给语音合成器的原文，不是人耳旁听），
结果表从「全部未执行」变成实测结论；`H` 键标题层级与 macOS VoiceOver 仍为空白，
表里如实写着「未执行」。

---

## [0.13.1] - 2026-10-30

**补录 Linux 三套视觉基线。0.13.0 的 tag 因这处过期未通过发布门禁，包没有发出去
—— npm 上不存在 0.13.0。本版本内容 = 0.13.0 + 基线对齐。**

0.12.1 改了 `04-recipes/table/demo.html`（新增第 6 节两栏对照，页面高度
`4540` → `5653`），当时只重录了 Windows 的三套基线。Linux 三套仍指向旧代码，
而**基线与指纹戳是按平台分集的** —— 本机的 `visual-stamp` 只核本平台，
于是「212 道全绿」在这件事上的保证范围**仅限 Windows**，Linux 那三套要到
CI 上才暴露。

重录后逐张核对：三套各**只有** `04-recipes_table.png` 变化（418 KB → 556 KB），
其余 `43 / 43 / 14` 张**逐字节相同**。这同时证明渲染环境没有漂移，
变化只来自表格页新增的那一节。

`CONTRIBUTING.md` 补了基线纪律：改 demo 的**结构**（页面高度会变）⇒
所有已有平台的基线都要重录，不只本机；Linux 那套走
Actions → release → Run workflow → 勾 `shoot_baseline`，
**不要**在本机 `--record`（那录的是 Windows 的渲染，等于污染基准）。

## [0.13.0] - 2026-10-30

**门禁体系从「两态」变成「三态」，并补上四道真能红的门禁。
`SKIP` 从此是一个独立的、不计入通过了的结果 —— 在此之前，
「我没跑」只能靠 `return 0` 表达，于是它被显示成 PASS。**

组件 CSS 产物本轮只动了一处注释，所以对**使用者**而言这是个空版本；
真正的变化在「你怎么知道它是对的」这条链上。

### 新增能力

- **`node ai/cli.js assets`** —— 列出**全部**可复用资产（49 项），
  不再只覆盖「有独立 CSS 的组件目录」。此前 `longform`（单文件长文示例页）、
  `data-showcase`、`echarts-adapter`、`01-tokens/page.css`（页面骨架）、
  `01-tokens/behavior/`（三个共享微行为核）对机器不可见 ——
  而 AI 不知道有 `page.css` 就会自己写布局，不知道有 `behavior/` 就会重写
  「Esc 关闭 + 焦点归还」。清单**从目录扫描生成**，不维护第二份手工列表。
- **`benchmark/REAL-PAGE-TASKS.md`** —— P01–P10 十个页面级生成任务，
  每个给出「需求 → 必须用到的库能力 → 自动判据 → 参考结果」，配 A/B 对照协议、
  记录格式与统计口径。定位是**效果验证**，与既有的 T01–T10（契约层）分开报告。
- **`benchmark/score-page.js`** —— 对**任意** HTML 打分的 5 条静态判据。
  既有的 `a11y-ax` / `responsive-check` / `zoom-reflow` 页面清单是内置页常量，
  指不到新生成的文件 ⇒ 不能拿它们给生成页打分，这是另写一个的原因。
  库类覆盖率阈值 `0.6` 是拿参考页实测 `0.696` 校准的，反向控制 3 条全绿。

### 修掉的真缺陷

- **门禁跑完不退出（必然死锁）**　`check-all.sh` 的主等待是裸 `wait`，
  而它会等**本 shell 起的全部子进程** —— 包括脚本自己启动的静态服务，
  那个服务永不退出 ⇒ 208 道跑完后进程无限挂起，只能人工 kill。
  实测复现：`sleep 30 & wait` 超时 `124`；加 `disown` 后 **0.076 秒**返回。
  ⇒ 起服务后 `disown`。
- **临时目录只增不减（21.2 GB）**　`FL_TMPDIR` 只 `mkdir -p`、从不清理；
  更隐蔽的是第 565 行的 `trap ... EXIT` **覆盖**了第 171 行的清理 trap
  （bash 的 trap 是替换，不是追加）⇒ 浏览器 profile 一个都删不掉。
  ⇒ 合并成唯一出口，并且只清理本脚本自己设的默认目录（用户显式指定的不碰）。
  清理时另揪出 8 个孤儿 headless 浏览器仍占着 profile 目录。
- **两道门禁把「没跑」说成「通过」**　`engine-gate` 在可用引擎 < 2 时 `return 0`；
  `benchmark --check-records` 把参考解法数成「模型记录」。两者都被汇总显示为 PASS。
  ⇒ `check-all.sh` 引入第三态 **`rc=3` = 未判定**，单独计数；
  有未判定项时**不再打印「已执行的全部通过」**这种容易被读成全绿的措辞。
  （没用 `2`：已有 9 道门禁用 `exit(2)` 表示「参数错 / 前置不满足」，
  把 2 定义成跳过会把这些真错误静默吞掉。）
- **资产发现的三处遗漏**（详见上节「新增能力」的 `ai assets` 条目）。

### 新增门禁（4 道，均带反向控制）

| 门禁 | 它守什么 | 反向控制 |
|---|---|---|
| `assets-catalog` | 磁盘目录 / 契约 / CLI 三方对账 | 注入空目录 ⇒ 红；`_` 前缀目录 ⇒ 不算资产 |
| `zero-dep` | 「零第三方运行时依赖」这条对外承诺 | 往 `dependencies` 注入 `lodash` ⇒ 红 |
| `pattern-behavior` | **组件有没有真的接上行为核**（13 条） | 关掉遮罩关闭 / 不归还焦点 ⇒ 红 |
| `benchmark-score` | 评分器自身的判据合成 | 3 条破坏样本 ⇒ 红 |

`zero-dep` 值得单说：README 第一句就是「零依赖」，而此前**没有任何门禁读
`dependencies`**。注入 `lodash` 后 `doc-facts` / `dist:check` / `npm test`
**三道全部 RC=0** —— 核心承诺被违反时全库不会发现。

`pattern-behavior` 与既有的 `dismissable-check` / `focus-return-check` 分工不同：
后者测**核本身**（把核注入空白页直接调），前者测**接线**（通过组件真实 API
开一个抽屉，验焦点是否进入、Esc 是否只关最内层、点遮罩是否符合该组件自己的语义）。

### 文档对齐

- `CONTRIBUTING.md`：补「全量为什么**不**在 CI 上跑」的完整理由与责任边界；
  补 `rc=3` 三态表；补「失败时先读本地门禁日志」。
- `docs/A11Y-MANUAL-PROTOCOL.md`：结果表补 `accordion` / `drawer` / `dropdown`
  三行 —— 三个 beta 组件此前一个都不在表内，而「beta 升 stable」的判据之一
  就是行为零欠账，人工读屏是唯一的用户侧证据。**状态仍写「未执行」**：
  加行不等于做过。

### 未改（诚实登记）

- **真实模型跑批仍是 0 条**。`benchmark --check-records` 现在会显示 **SKIP**，
  这不是故障，是它在说「还没有真实记录」。转述时不要把它说成通过。
- **人工读屏仍未执行**：需要一台装读屏软件的机器与人耳，已在协议里标 `NOT_TESTED`。
- 一处**等价突变体**：`overlay.js` 里删除 `stopPropagation` 抓不到红。实测
  `outer.contains(inner) === false`（两个 backdrop 是兄弟节点），拦不拦行为一样。
  保留该行（未来若改成真嵌套就必需），但注释已改为说明**真实机制**，
  而不是原先那句把假设写成事实的「不拦会一次关两层」。

## [0.12.1] - 2026-10-29

**把 `table` 与 `delta` 接上：市场涨跌以 `delta` 嵌进单元格，
表格不再需要第四组颜色类；顺带修掉「零值被印成正号」。**

这是 0.12.0 留下的那条自认缺口（`table/README.md` 原话：「目前**没有解**」）。
解法不是当初列的两个候选（加 `num--up/down` 或 `data-polarity`），而是第三条：
**方向是独立语义，所以它继续待在独立原子里，表格只负责对齐。**

### 修掉的真缺陷

- **E145 · 零值被印成正号**　`format: 'signed-percent'` 的正号由类名触发，
  而旧实现判的是 `v < 0` ⇒ `v === 0` 掉进 else 得到 `num--pos`，渲染成「**+0.0%**」——
  一个没变化的数被念成"涨了"。四舍五入处同样复现：`0.0004` 在 1 位精度下也印成「+0.0%」。
  ⇒ 改成「先算打印值，再按它定符号」，与 `delta--flat` 同一个契约。
  （**不是门禁发现的** —— 门禁只验它写了判据的东西。这条是有人顺着 demo 源码
  读下来才看见的，记在这里提醒自己：判据的边界就是视野的边界。）

### 本轮流程上踩的坑

- **E146**　新判据 F7 的豁免条件第一版用 `or` 连接「版本号」与「过去时语汇」，
  结果 `docs/ACCESSIBILITY.md` 表格行里的 WCAG 编号「**4.1.2**」被当成版本号
  ⇒ 整行豁免 ⇒ **判据对它自己最该管的那一行完全失效**。破坏实验才发现。
- **E147**　同一份文档的「适用版本 `0.11.9`」与「38 个 demo 页」跨了三个版本没人改。
  这类数字只有加了 F7/F8 才第一次被机器看见。
- **E148**　我在本文件初稿里写了一条**没发生过的缺陷**（"table demo 写了 `data-market`
  却没引 `market.css`"）。核对 `git show HEAD:` 发现改前那个 demo 里 `data-market`
  出现 **0 次** —— 是我把"我要新增的东西"误记成"原来就有的漏洞"。已删。

### 新增

- `04-recipes/table/demo.html` 第 6 节：**同一张表里的两种方向语义**。
  两块数据逐字相同，只有外层 `data-market` 不同 —— 会计列一个字不变，市场列整体翻转。
  零值那一行两边都不带符号。
- `table-check.js` 三条判据（该门禁的专属判据 14 → 17 条）：
  - ⑫ 符号与打印值同号（**且要求页面上真的存在零值样本**，删掉零值行不能算通过）
  - ⑬ 市场涨跌用 `delta` + `table.css` 不许出现 `num--up/down` + intl 只翻市场列
  - ⑭ 393px 下单元格内的 `delta` 不溢出（量几何，不看声明）
  三次破坏实验确认判别力：退回旧符号逻辑 ⇒ ⑫ 红；给 `table.css` 加 `num--up` ⇒ ⑬ 红；
  把 intl 块改成 cn ⇒ ⑬ 红。
- `doc-facts-gate` 新增 F7：文档里的「全部 N 个 demo 页」必须等于磁盘份数。
  它第一次跑就抓到 `CONTRIBUTING.md` 的旧数字，也抓到本门禁自己的一处设计错误
  （拿 WCAG 编号「4.1.2」当版本号 ⇒ 整行被豁免 ⇒ 判据对目标文件完全失效）。
- `doc-facts-gate` 新增 F8：「无障碍声明适用版本」必须等于 `VERSION`。

### 文档对齐

- `docs/ACCESSIBILITY.md`：适用版本 `0.11.9` → `0.12.1`；
  覆盖数 38 → **40**（a11y-ax）/ 39（axe）/ 40（zoom-reflow）——
  三个工具各自口径不同，原先把它们写成同一个 38 是错的。
- `04-recipes/table/README.md`：「未来没有解」改写为解法与取舍，并补零值规则。

### 未改（诚实登记）

- `axe` 的 991 条规则通过数、`zoom-reflow` 的 3 条 AA 硬项结果都是上一轮实测值，
  本版没有重跑这两个工具（只重跑了 `a11y-ax`）。数字沿用，但**不声称本轮复核过**。

---

## [0.12.0] - 2026-10-29

**新增两个组件：`delta`（变化量）与 `metric`（指标块）。这是「数值展示层」的第一批。**

起因是一条量出来的空白：拿「做一张 A 股财报分析页」当尺子逐段量现有 35 个组件，
**KPI 数字行那一整段是空的** —— 全库没有 `metric` / `statistic` / `kpi`，
`.stat__*` 只是 `table--stats` 预设下的统计单元格（标准误、p 值）。

更具体的一处：`table` 的 `num--pos` / `num--neg` 是**会计约定**（正 = 绿、负数即红字），
而 A 股涨跌幅是**市场约定**（涨 = 红）。两者塞进同一列会打架 ——
这条此前登记在 `04-recipes/table/README.md` 的「已知未统一」里，列了两个候选解法
（给 `table` 加 `num--up/down`，或加 `data-polarity`），**都说明没解**。

这一版走第三条路：涨跌不该由 `table` 的颜色类承担，而该由一个**独立原子**承担。
`delta` 自带市场语义、自带符号，放进任何单元格都不会被 `num--pos/neg` 命中；
`table` 一行不用改，会计约定保持不动。

### ① 方向色独立成令牌：`--dir-up` / `--dir-down`

不复用 `--danger` / `--success`。这两组读起来都是红绿，但它们是两件事：

| 令牌 | 语义 | 例子 |
|---|---|---|
| `--danger` / `--success` | **评价**（错了 / 成了） | 已停牌、审计失败 |
| `--dir-up` / `--dir-down` | **事实**（涨了 / 跌了） | 同比 +12.4% |

一句就够说明为什么不能共用：「研发费用同比 +38%」是**涨**，但那是成本失控。
用 `--danger` 渲染它，颜色说着“错了”，语义说着“涨了”，读者收到矛盾信号。

当前取值与 `--danger`/`--success` 相同（这是巧，不是同一件事），但允许将来单独调
—— 金融终端普遍用比 `--danger` 更饱和的红。

实测对比度（`contrast.py`，四组底各算一遍）：
浅色红 4.89–5.44 / 绿 5.75–5.96；暗色红 5.60–6.15 / 绿 6.01–6.60，全部 AA。

### ② 口径可整体切换：`[data-market="intl"]`

默认 A 股（红涨绿跌）。给任意祖先加 `data-market="intl"` 切成国际口径。
实现与暗色同构：`--dir-up` 永远表示“涨”，切换只改**令牌的指向**，
组件 CSS 里没有任何分支 —— 两栏 HTML 逐字相同，只差那个属性。

交换规则放在**独立可选文件** `01-tokens/market.css`：引它才有国际口径，
不引就永远是 A 股口径、`data-market` 被完全忽略。核心令牌不放条件规则
（原因见下面 E137 —— 那会让五六个工具静默读错）。

### ③ `metric`：缺数是一等状态

`metric--null` + 值写 `—`（U+2014）+ 脚下说明原因。三条禁止都进了判据：
不填 0（`0.00` 是“现金流为零”这个具体结论）、不留空、不用 `opacity` 压淡
（`--text-tertiary` 的 5.33:1 已是地板）。

单位独立成槽位（`metric__unit`），不拼进值字符串 —— 与 `table__unit` 同一理由。

### 过程中踩到并修掉的五个真缺陷

- **E134**：我在 `:root { }` 里写了一个 `[data-market]` 规则块。`theme-sync.py`
  按「声明序列」解析这个块，遇到嵌套规则把选择器切碎，生成了一段
  `where([data-market="intl"]) { … }` —— 无效 CSS，且第二条声明丢失。
  CSS 的 `:root` 只能装声明。（`theme-sync` 本身没坏，是我喂了它不认识的形状。）
- **E135**：口径交换写成了 `:where([data-market="intl"])`，想把特异性压到 0。
  **实测完全不生效** —— `:where()` 是 0，`:root` 是 (0,1,0)，两者都匹配 `<html>`，
  `:root` 赢。压得越低越抢不过。改成 `:root[data-market="intl"]`，并**挪到两个主题
  属性段之后**（它们由 `theme-sync` 生成，会连 L2 一起重声明，同权重下靠顺序定胜负）。
- **E136**：`delta-check` 的「红涨」判据第一版写的是 `up === --danger`。
  这是**假判据**：把整个色板对调（danger 改成绿）之后它照样绿，因为两边一起变了。
  「红涨」说的是颜色本身，只能判**色相**（红区 ≤20° 或 ≥345°，绿区 90–165°）。
- **E137**：口径交换规则最初写在 `tokens.css` 末尾，直接污染了工具链。
  `05-audit/_css.py` 的 `declared_tokens()` 是**纯词法**的 —— 遍历所有 `--x: y;`，
  后者覆盖前者，**不看选择器**。于是它把「条件性交换」当成默认值叠上去：
  `contrast.py` 报告里「暗色 涨」显示成绿色，`token-tree-gate` 报「浏览器解析到了
  `--dir-down`，导出里没有」，`gen-ai-contract --check` 报看似随机的错位 ——
  而浏览器里的值一直是对的。**门禁冤枉代码比漏判更难查。**
  修法：交换规则移到独立可选文件 `01-tokens/market.css`，`tokens.css` 只留说明注释。
- **E138**：E137 的修法又带出一个新缺陷 —— 把规则挪到 `market.css` 之后，
  `delta` 的 demo **没跟着引新文件**，那一栏「国际口径」静默显示成 A 股配色：
  页面在说谎，而所有门禁都是绿的（CSS 不报错，`data-market` 属性也照样存在，
  只是没东西接它）。修法：demo 补引用，并给 `delta-check` 加判据 ⑧ ——
  用了 `data-market` 的页面必须引 `market.css` 且排在 `tokens.css` 之后，
  92 个页面全扫描（破坏实验确认删掉引用会红）。

### 全量门禁又抓出六个（E139–E144）

本地单项验证绿了不等于全量绿 —— 这一轮全量门禁（208 项）第二次跑才发现：

- **E139**：`tierA-tokens.css`（精简档）漂了两轮没人管。文件本身有 `--check`，
  但它**连 `--dir-*` 都没有**（用户写 `var(--dir-up)` 会拿到未定义令牌），
  文档里「浅色 102 + 暗色 33」也停在旧值。⇒ 重抽文件 + `doc-facts-gate` 加 F6，
  把「浅色 N + 暗色 M」变成可核对的判据。
- **E140**：两个新门禁起名 `dir-gate` / `metric-gate`，而成熟度探测器要求
  文件名含 `check`/`contract`/`geometry` ⇒ 「有没有专属门禁」判 False，
  两个组件被判成 `alpha`。⇒ 改名 `delta-check.js` / `metric-check.js`，
  重新生成契约（**stable 33 / beta 4**）。
- **E141**：脚本删块加注释时漏了 `*/`，`tokens.css` 后半段（含字体栈）
  被整段注释吞掉；而**视觉基线是在那之后录的**。⇒ 补闭合、先跑语法级判据再录基线。
- **E142**：库里早有 `.num` / `.num-lg`（`typography.css`），我又在两个组件里
  各写了一遍 `font-variant-numeric`。⇒ 不是加豁免，而是**删掉**：
  两个原子都用 `--mono`，等宽字族天然对齐，那条声明是无效动作。
- **E143**：`metric` 的值写了 `white-space: nowrap`，单位是它的子元素 ⇒
  RTL 下阿语膨胀后顶破视口 212px。⇒ 值改 flex + `overflow-wrap: anywhere`，
  单位 `min-width: 0`。
- **E144**：精简档生成器的头注释里写着协作用语，
  随包发布 ⇒ `leak-scan` 报「过程痕迹」。⇒ 改生成器文案（产物注释只写给使用者看）。



`delta` 的 `+` / `−` 由 CSS `::before` 生成，所以它们**不在** `textContent` 里。
实测（Chromium + CDP 可访问性树）：元素的可访问名字只有 `3.21%`，**不含符号**；
但符号作为**独立的 StaticText 节点**存在，读屏会按顺序念「加」「3.21%」。

也就是说「符号对读屏可用」是成立的 —— 但成立在一个很容易被改坏的机制上：
换成空串、换成背景图、或让伪元素 `visibility: hidden`，视觉上可能仍有符号，
可访问性树里就没了，而颜色对读屏毫无意义。

⇒ `delta-check` 加了判据 ⑦：直接数十字树里的 `+` / `−` 节点。
破坏实验（给 `::before` 加 `visibility: hidden`）确认它会红。

### 门禁 204 → 208

新增 `dir-color` / `dir-color-rev` / `metric` / `metric-rev`。
两道主门禁都要起浏览器，自检不需要（纯判据）。
三个新组件页全部纳入视觉基线（明/暗/RTL 各三张）与无障碍树快照（38 → 40 页）。

CSS 体积预算 125 → **132 KB**（剥注释后口径）：两个新组件 + `market.css` 的
真实规则合计 +2.1 KB（127.1 KB 实测）。**这是有意增长，不是放宽**——
涨的是规则，不是注释；单文件上限仍是 24 KB（最大 `tokens.css` 14.4 KB）。

### 已知边界

- `delta` 的方向**不由数值推断**（没有 JS）。类名写错就颜色错且不报错 ——
  这是有意的：本库不带运行时，读数值意味着把格式化逻辑也拉进来。
- `metric` 不做数值格式化（千分位、小数位、单位换算归数据侧）。
- 真机读屏（NVDA / VoiceOver）仍是 0 条记录，`docs/A11Y-MANUAL-PROTOCOL.md` 表格还是空的。

---

## [0.11.16] - 2026-10-29

**这一版没有新组件，补的是两处「说了但没做到」。**

上一轮自评扣分最重的两条是：**没有对外弃用政策**（版本稳定性）
和**无障碍树只验了 11 页**。两条都属于"文档里写得像有，实际上没有"的类型 ——
比明说没做更坏，因为读者会按"有"的前提做决策。

### ① 弃用政策：从「一句话承诺」变成「四类名字、双向门禁」

此前 `ai/deprecations.json` 已经存在，但只覆盖**令牌名和类名**。
于是「删掉 `Select.open()`」「把 `fl-select` 改名」这两件事
**不在任何门禁的视野里** —— 而它们比删类名更容易伤到下游：
类名删了样式塌了，看得见；方法删了是运行时 `undefined is not a function`，
往往在用户点击之后才炸；事件名改了则**完全静默**，订阅方只是再也不被调用。

现在 `kind` 四类，各自的取法都是静态可复算的（本门禁跑在 `MODE=fast` 层，
不能为了一份名单去起浏览器）：

| 类型 | 从哪来 | 抓得到 |
|---|---|---|
| `token` | `ai/tokens.json` | 删令牌、改名 |
| `class` | `ai/components.json` | 删根类 / 变体 / 槽位 |
| `api` | 源码里的 `global.X =`（大写开头）+ `types/index.d.ts` 的成员 | 删全局、删成员、删参数对象字段 |
| `event` | `flEmit(el, 'fl-…')` 的字面量 | 改事件名 |

实测（先红后修，不是"看着应该能抓"）：

| 破坏方式 | 结果 |
|---|---|
| 把 `fl-nav-open` 改成 `fl-nav-opened` | 🔴 `fl-nav-open：基线里有、现在没了` |
| 把 `TocApi.init` 改名 | 🔴 `TocApi.init：基线里有、现在没了` |

过程中自己踩了两个洞：

- **E131**：扩了 `KINDS`，但汇总行还写死 `cur_by['token'] | cur_by['class']`
  ⇒ ⑦（未登记的移除）只对前两类算差集，新加的两类删了也不报。
  门禁跑得更多、看着更忙，覆盖面反而更窄。修法：汇总一律遍历 `KINDS`，
  且**每一类都要有自己的突变样本**（只打第一类证明不了后面接上了）。
- **E132**：成员解析正则少一个 `re.M` ⇒ `^` 只匹配 body 开头，
  而 `^\s+` 会吃掉前导换行，正好命中第一个成员，`AccordionInstance` 只收到 `root`。

对外文档新建 **`docs/DEPRECATIONS.md`**，并与登记册**双向**比对
（新门禁 `deprecation-doc-gate`）：

- 登记册有、文档没写 ⇒ **漏告知**（读者以为它不会消失）
- 文档写了、登记册没有 ⇒ **假承诺**（承诺了一个我们不会兑现的日期）
- 版本号写错、替代写错、把已移除的名字写进"迁窗中"表 ⇒ 各自有独立判据

顺带纠正了 `API.md` 里两句**说错的话**：原文写「只在**大版本**移除」
「弃用项先加警告并保留一个完整版本周期」—— 而本库在 `0.7.x → 0.8.0`
就删过名字（`state--delayed`），且组件脚本从不打印运行时警告。
把话说满比说清更伤人，已改成与登记册一致的四条。

### ② 无障碍树：11 页 → 全部 38 页，跑出 12 张无名表格

`a11y-ax.js` 之前只转录 11 个「交互语义各不相同」的代表页。
这个理由经不起一句追问：**没被转录的 27 页，凭什么认为它们没问题？**
答案是没有依据 —— 判据只对被转录的页面生效。

扩到全量后，第一次跑就红了 **12 条 `AX-1`，全部是同一类**：

```text
🔴 pagination      AX-1 [table] 可交互角色没有 accessible name
🔴 report          AX-1 [table] …（2 张）
🔴 echarts-adapter AX-1 [table] …（5 张）
🔴 model-viewer    AX-1 [table] …（2 张）
🔴 composition     AX-1 [table] …
🔴 popover         AX-1 [table] …
```

这些是 demo 页里的**数据表**，紧跟在一个可见标题后面 —— 视觉用户读得到上下文，
读屏用户读到的是"表格，没有名字"。修法给每张表加 `aria-label`，
文字取自它上方那个标题（**不用** `<caption>`：可见 caption 会改变像素，
而三套视觉基线要重录，那属于另一件事，不该混在无障碍修复里）。

同时补了一条**覆盖完整性判据**：手写的页面清单必须**等于**磁盘上的全部
`demo.html`。漏页（新增了 demo 忘了加清单）与幽灵页（清单里的文件不存在）
都会直接红 —— 手写清单是「哪些页面要查」的第二份表述，两份必然漂移，
这正是 `a11y-scan.js` 在 0.8.9 栽过的同一个坑。判据自己也做了反向控制
（删一页 / 加幽灵页 / 重复登记，三种都必须红）。

### ③ 门禁 203 → 204

新增 `deprec-doc`，排在 `deprecation` 之后，仍在静态层内（不需要浏览器）。
静态层本机约 3 分钟。

### 已知边界

- `api` 这一类里，只有 `api-contract-gate` 覆盖的组件是**实测**过
  d.ts ↔ 运行时一致的；其余组件的成员**仅有声明**。
  ⇒ 本判据保证「删声明之前必须登记」，不保证「运行时一定还有它」。
- `data-*` 属性名、`detail` 字段、令牌默认值、CSS 变量默认值
  **不在**基线里。这是"没做"，不是"量不了"，已在 `docs/DEPRECATIONS.md`
  第四节逐条列出。
- a11y 的人工部分仍然为零：真机读屏（NVDA / VoiceOver）一条记录都没有。
  协议在 `docs/A11Y-MANUAL-PROTOCOL.md`，表格还是空的。

---

## [0.11.15] - 2026-10-29

**「在真实项目里能不能用」这件事，现在有证据了。**

前几版把验证工程做到了很高的水准：174 道门禁、可证伪的反例断言、变异探针。
但有一类问题它一直抓不到 —— **这些检查全是对自家 demo 页做的**。
一个 React / Next.js 项目把库装进去会怎样，仓库里没有任何东西回答过。

这一版补的是那一半。查的时候发现三个**不会报错**的坑，每个都足以让
接入者在第一步就放弃。

### ① SSR 里 `import` 就崩（16/16 全崩）

16 个行为脚本的收尾都是 `(function (global) { … })(window)`。
在浏览器里没问题，在 Node / Next.js / Nuxt / Astro 里：

```text
ReferenceError: window is not defined
    at Object.<anonymous> (03-patterns/accordion/accordion.js:485:3)
```

实测记录（修之前，逐个 `require`）：

| 脚本 | 崩在 |
|---|---|
| 11 个 `… })(window)` | IIFE 调用处 |
| `accordion` | 顶层 `typeof window.requestAnimationFrame`（会**先解引用** window） |
| `nav` / `tabs` / `pagination` / `reveal` | 顶层 `document.readyState` |

修法：IIFE 收尾统一为
`})(typeof window !== 'undefined' ? window : globalThis);`，
顶层 `document` 访问前加 `if (typeof document === 'undefined') return;`。
现在 16/16 在 Node 里 `require` 成功，且 `globalThis.X` 拿到真 API。

### ② 重复初始化会「点了没反应」（静默双触发）

`init()` 没有幂等守卫。被调用两次时（SPA 路由切换、HMR、重复引入脚本）：

- 旧实例的 click 监听**还挂在 root 上**（它的闭包还活着）
- 新实例又挂一份 ⇒ 一次点击 toggle **两次** ⇒ 展开又收起

肉眼看到的是「按钮点了没反应」，控制台干干净净。

修法两条：`init()` 跳过已初始化的节点；构造器 `if (root.accordionInstance) return root.accordionInstance;`
（返回对象覆盖 `this` 是 JS 合法行为）。`tabs` 同样处理。

### ③ 有 `.d.ts`，却没有模块入口

`types/index.d.ts` 声明了 `export declare const Select …`，
而 `package.json` 的 `exports` 里**没有任何路径指向 JS 模块** ——
`.` 指向 `index.html`，组件只能靠 `<script src>` 挂全局。
类型在说谎：`import { Select } from 'agentcss'` 编译通过、运行时 undefined。

修法：

- 新增 `esm/`（**生成物**，17 个 `.mjs`：16 个组件 + `index.mjs`），
  由 `05-audit/gen-esm.py` 从源码的 `global.X = …` 机械生成。
  内容是「导入副作用 + 把 global 上的对象 re-export」，
  **不复制实现** —— 门禁会断言 `esm` 导出与 `window.X` 是同一个对象。
- `package.json` 新增 `"./esm"` 与 `"./esm/*"`，`files` 加 `esm/`。
- `types/index.d.ts` 从 5 个组件补到 **16 个**（新增 Accordion / Tabs / Nav /
  Pagination / Drawer / Overlay / Tooltip / Popover / Toc / Reveal / FLIP），
  每条都对照过源码的真实赋值与原型方法名；收不窄的参数写 `object` 并注明，
  不给假签名。
- `sideEffects` 从 `["*.css", "*.js"]` 改为 `["**/*.css", "**/*.js", "**/*.mjs"]`。
  **这是个真实的打包坑**：只匹配根目录的 glob 会让 bundler 把
  `02-primitives/**/*.js` 当作无副作用模块 tree-shake 掉 —— 行为静默消失。

### ④ 接入样板真的能跑了

`examples/react-vite/README.md` 曾写着「这是 T-01 的交付物：证明这个库能被
真实项目用上」，但那个目录里只有 `index.html` + `README.md` ——
没有 `package.json`、没有构建、从没被执行过。**声称的证明不是证明。**

新增 `examples/esm-native/`：原生 `<script type="module">`，零依赖零构建，
由 `05-audit/example-esm-gate.js` 真打开、真点击、真量 computed style。
不用 Vite 是因为装依赖的样板在别人机器上会因网络/版本差异跑不起来，
「证明」就退化成「我机器上曾经证明过」。

### ⑤ 门禁从 20 分钟降到 5–7 分钟（同一套判据）

`check-all.sh` 改为「先入队、后并发执行、按序打印」：

- 默认 4 路并发（`--parallel=N` 可调，`--serial` 回到逐条）。
- 输出**顺序不变**：每条门禁的输出落到临时文件，全部跑完按注册顺序打印。
  并发最容易毁掉「日志还能不能读」，而失败诊断是门禁存在的一半理由。
- 会临时改工作区文件的门禁标 `@serial` 独占跑（`selftest-all` / `mutation-leak` /
  `beh-reverse` / `pack-smoke` 等 9 条）。不标就互相污染 —— 实测出现过
  「6 个自检弄脏工作区」的假红。
- 实测：4 道最重的（zoom-reflow / rtl-render / beh-reverse / demo-claim）
  串行 354s → 并发 142s，全部返回 0。
- 全量实测：**203 道串行等价 1422 秒（23.7 分钟）→ 实际 9 分钟**，202 PASS
  （唯一红的是 `release`，它要求先有 tag）。最慢的五道：`dark-cont` 142s、
  `responsive` 140s、`zoom-reflow` 122s、`rtl-render` 89s、`visual-dark` 83s。

### 门禁 197 → 203

| 新增 | 判据 |
|---|---|
| `esm-gen` / `esm-gen-rev` | `esm/` 与源码的 `global.X =` 一一对应（生成物不漂移） |
| `behavior-api` / `-rev` | A 无 DOM 加载 · B 重复构造返回同一实例且单击只切换一次 · C ESM 覆盖 |
| `example-esm` / `-rev` | 样板页真能被浏览器打开、import 成功、行为与样式都生效 |

另外两处判据升级：

- `wiring` 现在认识 ESM：`import … from '../../esm/x.mjs'` 算作「引用了行为脚本」。
  之前它只会看 `<script src>`，一个正确使用 ESM 的页面会被判「用了标记但没引脚本」
  （自检加了 ⑥/⑥b 两条反向控制）。
- `tsc-gate` 反例新增 4 条（无参 toggle / 字符串喂 pagesOf / attach 返回值当句柄 /
  Nav 的静态 open），断言从 8 条增至 12 条。

### 已知边界（如实写下来）

- `esm/` 只覆盖 `02-primitives` 与 `03-patterns` 的行为脚本。
  `09-assets` 的绘图脚本（Chart / Bar / ScientificPlot）与
  `01-tokens/theme-toggle.js` 仍是 script 形态 —— 它们一个文件挂多个全局，
  与「一文件一 API」的生成规则不同，硬套会生成名字打架的入口。
- `Pagination.create()` 的实例成员未在类型层收窄（源码只挂了内部状态），
  需要时读 `03-patterns/pagination/README.md`。
- 真机读屏（NVDA / VoiceOver）仍需人工执行，`docs/A11Y-MANUAL-PROTOCOL.md` 的表格仍是空的。

## [0.11.14] - 2026-10-29

**「键盘到不了」这句话，现在能量了。**

0.11.13 结束时，10 个页面仍是单栏反例。其中 5 页的登记里写着一句诚实话：
「两块都可量，但这一页仍是单栏结构，升级成 cmp 要重排整页 —— 本轮没做，
已知欠账」。这一版把那 5 页还掉了，并且在做的时候发现：**那句话有一半不准**
—— 那些"可量"的差别是「按 Tab 能不能停上去」，而当时的指标表里
根本没有能量它的东西。剩下的只有高度、宽度、字号这些代理量，
拿来判"键盘到不了"是**间接**的（高度 0 暗示焦点没了，但那只是暗示）。

### 新指标 `focus`

`data-bad="input|focus|=0"` —— 数的是**真的能 Tab 到**的元素个数。
实现是「`focus()` 成功 **且** `tabIndex >= 0`」，两个信号缺一不可，
两种错都实测到了：

| 元素 | tabIndex | 聚焦得成 | Tab 到得了 |
|---|---|---|---|
| `a[href]` | 0 | ✅ | ✅ |
| `a`（没有 href） | 0 | ❌ | ❌ ← tabIndex 会撒谎 |
| `input[disabled]` | 0 | ❌ | ❌ ← tabIndex 会撒谎 |
| `div[tabindex="-1"]` | -1 | ✅ | ❌ ← 能聚焦 ≠ 能 Tab 到 |

第二条是这一版第一次跑就踩到的：只判 `tabIndex >= 0`，把没有 href 的 `<a>`
算成可聚焦（自检当场红了）；只判 `focus()`，把 roving tabindex 里
`-1` 的那几项算成能 Tab 到（tabs 的正例量出 3，应该是 1）。
两条都留在自检里，各占一条用例。

### 7 个块从单栏改成成对

| 页面 | 反例栏 | 正例栏 | 量的 |
|---|---|---|---|
| `choice` | `display:none` 的 input | `opacity:0` + 绝对定位 | `focus` 0 vs 1 |
| `separator` | `div` + border-top | `<hr>` | `hr` 个数 0 vs 1 |
| `switch` | `div role="switch"` | 原生 checkbox | `input` 个数 0 vs 1 |
| `accordion` | `div` 当 trigger | heading 包 button | `button` 个数 0 vs 1 |
| `accordion` | `max-height:0` | `hidden` | 链接 `focus` 1 vs 0 |
| `tabs` | `div role="tab"` | `button role="tab"` | `focus` 0 vs 2 |
| `tabs` | 三个 `tabindex="0"` | roving（只有一个 0） | `focus` 3 vs 1 |

### 已知冲突：可点的徽标过不了自己的命中区门禁

`badge` 本来也要改成成对（`div` 装可点 vs `a` 装可点），做到一半被
`badge` 组件门禁拦住了：

```
FAIL ③ 命中区全部 ≥44px：A.badge badge--inf 视觉 54×24 命中 54×24
```

这不是演示写错 —— **是组件自身的矛盾**：README 说「要能点就用 button/a，
样式照抄 `.badge`」，而徽标本体只有 24px 高，换上正确元素之后
命中区就不达标（WCAG 2.5.5 要 44px）。也就是说，
**本库目前没有任何一种写法能同时满足「可点的徽标」和「44px 命中区」**。

这一版**没有**用内联样式把演示撑到 44px 蒙过门禁 —— 那是拿样式骗判据。
徽标照旧是单栏，块上写明"配不成对的原因不是量不了，是组件还没解决"。
真要修得动 `.badge--clickable` 的垂直内边距（或干脆在文档里禁止可点徽标），
那是破坏性视觉变更，单独一版做。

### 判据改成**按块**登记（原来按页）

单栏块的理由从页面注释 `<!-- demo-claim:skip -->` 搬到块上
`data-claim-skip="理由"`。原因不是审美，是这一版恰好会造出"混合页"：

```
separator：一块改成了 cmp（hr vs div），另一块（对比度）改不了
switch   ：一块改成了 cmp（div vs 原生），另一块（label）改不了
```

按页判的话，只要加**一个** `cmp` 块，同页剩下的单栏反例就全部"洗白"了 ——
门禁不看了，也不需要理由。所以先把这个洞堵上再改内容，否则改完就是假绿。
页面级注释现在会**报错**，不忽略：两套机制并存比没有机制更坏。

顺带：写了 `data-prose`（连标本都摆不出来）的块，不再要求写
`data-claim-skip` —— 一条声明只覆盖一个问题，别让人把同一句话说两遍。

### 覆盖

- 对照块 **24 → 31**（30 页），每块两栏互斥且各自成立
- 单栏块登记 **9 个**（逐块，理由是"视觉上必然相同"或"差别是时序/措辞/对比度"）
- `data-prose` 声明 3 个（不变）
- `demo-claim` 自检 **32 → 48 条**（29 必须红 + 19 必须绿）

判据**证不了**的那些也没藏着：`switch` 的「label 被藏掉」两栏视觉必然相同，
差别只在无障碍树里 —— 那一块登记为"写不出互斥断言"，证据指向
`10-review/a11y-tree/switch.txt`，不是"看着差不多就算了"。

## [0.11.13] - 2026-10-29

**先得有东西可看，才谈得上「两栏不一样」。**

0.11.12 让 24 个对照块各写了一条可证伪的数字断言。但那套判据有个前提：
块里得有标本。发布后把全部 34 个 demo 页扫了一遍 —— **13 个反例块里
一个标本都没有**，只有 `<p class="small">` 在**描述**一个反例。

最刺眼的一处：`02-primitives/separator` 的标题写着
「反例：用 div + border-bottom 代替 hr」，块里只有一段话说
"`<div class="line">` 对读屏什么都没有"—— **那个 div 根本没被渲染**。
读者在这一屏里学不到任何看得见的东西。`switch` / `accordion` / `tabs`
各两处、`badge`、`sparkline`、`form-validation` 同形。

`demo-counterexample-gate.py` 对它们全绿：它判的是"块在、没被藏、
块后有标题"，一段纯文字全都满足。这是比"反例不成立"更早一层的漏洞 ——
**没有反例**。

### 新增的两条判据（`05-audit/demo-claim-gate.js`，同一道门禁）

1. **反例块里必须有标本** —— 真渲染出来的控件或内容。判据看标签语义：
   原生控件/绘图元素算；`h3 p code pre strong` 这些"天生是字"的标签，
   带**非排版类**时才算（`p.rep-p` 是内容本身，`p.small` 是描述它的文字）。
   摆不出来的写在块上：`data-prose="为什么摆不出来"`（理由 ≥8 字，
   逐条打印，可以被反驳）。
2. **单栏页必须逐页登记** —— 只有 `box bad`、没有 `cmp` 的页，页内要写
   `<!-- demo-claim:skip 理由 -->`。以前只在末尾打一行"10 页未覆盖"，
   现在每页的理由都打出来，并且**要求区分"量不了"和"可量但没做"**。
   既有 `cmp` 又写 `skip` 也算矛盾，同样红。

自检从 10 条加打到 32 条（21 条必须红 + 11 条必须绿）。

### 判据本身走过的两条错路

- 第一版按「类名是否定义在组件样式里」判标本 → `sparkline.css` 里
  `.row > .sparkline` 这种后代选择器把排版类收进了类名表（假绿）；
  而 `separator` 那个 `<div class="line">` 的类定义在 **demo 自己的
  `<style>`** 里，真标本被判成没标本（假红）。
- 第二版按「有没有边框/底色」判 → `tooltip`（`div.tt-field`）、
  `tree`（`div.tree__node`）、`report`（`<p class="rep-p">`）三处
  **纯文字构成的真标本**被冤枉。这一库有大量反例的差别就在字号、
  字重、行高、颜色上，这些东西不产生边框。

### 补上的 10 处标本（另有 3 块实在摆不出来，写了 `data-prose`）

`separator` ×2（真渲染 `<hr>` 与 `div` 分隔线）、`switch` ×2（假开关与
丢了 label 的开关）、`accordion` ×2（div trigger、`max-height:0` 里仍可
Tab 的链接）、`tabs` ×2（div 当 tab、三个 `tabindex="0"`）、`badge` ×1
（长得一样但 Tab 不到的 div）、`overlay` ×1（一条「文件已删除」的真 toast）。

### 登记的 10 页（不假装解决）

- **可量但本轮没做（5 页）**：`choice` / `separator` / `switch` /
  `accordion` / `tabs` —— 差别用 `count` / `h` 就能写成互斥断言
  （`<hr>` 个数 0 vs 1、`input` 个数 0 vs 1…），缺的是把页面重排成 `cmp`。
  **这是欠账，不是边界**，理由里原话写着。
- **量不了（5 页）**：`badge`（对比度与焦点可达性，`demo-claim` 没有这两个
  指标）、`form-validation`（时序与措辞）、`overlay`（运行时焦点落点）、
  `echarts-adapter`（没有图表实例可摆）、`sparkline`（读屏输出与
  `reduced-motion`）。

### 契约变化（一处，如实记录）

`ai/components.json` 里 `switch` 的 `aria.attrs` 从 `[]` 变成 `["checked"]`。
原因是新加的反例真的写了 `aria-checked`（那一块讲的就是"手写这个属性"），
而抽取器只取 `aria-` 后面的名字（与 `expanded` 同约定）。原生
`<input role="switch">` 并不需要它 —— 这条是**反例带进契约**的。
选择保留并写在这里，而不是悄悄让它躺在 diff 里。

### 门禁

条数不变（197 道，本轮没有新增门禁文件，只是同一道门禁多了两条判据）。

两处**门禁自身**的改动：

- `a11y-ax` 从 10 页扩到 **11 页**，新增 `accordion`（`button + expanded +
  受控 region` 这一组关系，与 `tablist` 的 `selected/controls` 不同源；
  而 `accordion-contract.js` 查的是"属性写得对不对"，查不到"读屏实际念出什么"）。
  加进去之后顺带证实：`max-height:0` 那块里被裁掉的 `<a>` **仍在无障碍树里**
  （快照里是 `link "里面的这个链接，Tab 也仍然进得去"`），反例不是嘴上说的。
- 三页的朗读序列快照更新（`switch` / `tabs` / `overlay`）—— 都是因为新增了
  真标本：假开关现在会被念成 `switch "开启动价推送"`，假 tablist 会被念成
  `tablist "基本信息 高级设置"`，`「文件已删除」` 那条 toast 会被念成
  `status [live=polite atomic=true]`。三处都逐条核过，不是照单全收。

### 自己踩的坑

- **E119/E120**：判"有没有标本"的两条错路（类名定义表 / 边框底色），
  两头都有误判实例，都留在代码注释里。
- **E121**：自检结论把"必须绿"的用例算进了"反向控制"总数 —— 数字对、
  措辞撒谎。
- **E122**：反例把 `aria-checked` 带进了对外契约（见上一节）。
- **E123**：给反例的 `div` 顺手补了 `aria-expanded`，`axe` 报
  `aria-allowed-attr` —— 反例里写"正确答案"会让反例变成半成品正例。

## [0.11.12] - 2026-10-29

**反例从「看得见」走到「量得出」**。0.11.11 把 24 个对照块摆了出来，
但那只证明了「块在」—— 块里那两栏到底有没有差别，没人验过。
这一版让每栏写一条数字断言：门禁量它，并且要求两栏的断言**互斥**。

### 抓到的真问题：三处「块在、标题对、反例不成立」

- `03-patterns/nav` —— 反例栏那条长标题**根本没换行**。`.toc__link` 自带
  `white-space: nowrap`，长标题只是被 `overflow: hidden` 裁掉了，而标题写着
  「允许换行」。量出来两栏高度都是 28.4px，谁也看不出区别。
- `03-patterns/list` —— 同一形态：`.list__title` 自带 `text-overflow: ellipsis`，
  两栏一模一样，多的那个类名不改变任何结果。
- `02-primitives/dropdown` —— 上一版就踩过：反例写了 `display: flex`，
  恰好绕开了 `<li>` 的真实 24px 坑。

前两处已改成「两栏用同一句长文本，反例真的折行、正例真的省略」。
第三处的教训：反例的坏必须来自**量过的**坑。

### 新增

- **`05-audit/demo-claim-gate.js`**：每个 `.cmp` 块的两栏各写一条
  `data-bad` / `data-good`（格式 `选择器|指标|断言`，例 `li.dd-bug|h|<=24`），
  判三件事：① 两栏都写了 ② 各自成立 ③ 两条断言**互斥**。
  ③ 是这套判据的关键 —— `>=24` 与 `>=44` 也能双双成立，那什么也证明不了；
  互斥成立，才等于用机器证明了「这两栏不可能是同一个东西」。
  指标 10 个：`count` / `h` / `w` / `lines` / `fs` / `uniq` / `glyphs` /
  `hidden` / `gh` / `gw`（后两个量 hover 前后的尺寸变化）。
  自检 10 条反向控制 + 1 条正例（含"少一栏也必须红"两个方向）；
  在真实仓库做过反向验证：把 nav 的修复撤回去，
  门禁立刻报「`a.toc__link` 的 lines 量得 1，断言是 >=2」。
- 24 个对照块全部写上断言，**24 / 24** 成立。
- 两块的演示容器宽度钉死（`.cmp .ls-demo` 300px、`.cmp .ar-g` 360px）：
  它们演示的是「折行」「列被撑开」这类**由宽度决定**的现象，
  不钉住的话 1440px 下 `list` 的反例根本不折行、`analysis-report` 的正例列宽
  会随视口变宽。现在 393 / 734 / 900 / 1440 四个宽度下量出来的数字一致。

### 修

- **门禁的临时端口会撞上 Chrome 的禁用端口。** 上一版全量跑到 195/196，
  唯一红的是 `token-resolved`：`net::ERR_UNSAFE_PORT at 127.0.0.1:3659`。
  5 道门禁都用 `listen(0)` 让系统随便给端口，而浏览器有一张
  `kRestrictedPorts` 表（3659 / 4045 / 6000 / 6665–6669 / 10080…）一律拒连 ——
  端口随机 ⇒ 约 1/1000 概率"与你无关地红"，而且这种红看着像环境抖动，
  最容易被重跑一次糊过去。现在统一走 `05-audit/safe-listen.js`
  的 `safeListen()`：撞到就重绑，并带 3 条自检（重试分支平时跑不到，
  不主动验一次等于没写）。
- `demo-counterexample-gate.py` 的可见性判据原来对**整个标签**做
  `\bhidden\b` 子串匹配。新加的 `data-bad=".rv-card|hidden|=1"`（断言指标名
  就叫 hidden）直接把它触发，`reveal` 被误判成「反例块被藏起来了」——
  判据认的是**词**，不是**属性**。改成按属性判，并补一条自检：
  断言里带 hidden 字样必须放行。
- 门禁总数 194 → **197**（`demo-claim` + 自检 + `port-safe`）。

### 已知未覆盖（写在这里，不假装覆盖了）

- 10 页仍是 `box bad` 单栏反例，没有成对结构可量 —— 门禁会把条数打出来。
- 反例**该不该**算错、`cmp__why` 里的文案说得准不准，机器判不了；
  这道门禁判的是「演示物确实在、且两栏真的不同」，不是审美判断。
- 真机读屏（NVDA / VoiceOver）仍未执行。

---

## [0.11.11] - 2026-10-29

**反例从"写着"走到"看得见"**。0.11.10 让 33 个组件都写清了「什么时候不该用」，
但那 196 条只存在于 README 的文字里 —— 读者得自己在脑子里把"错的样子"还原出来，
还原不出来的那部分就等于没写。这一版把反例摆进示例页：**带 demo 的 32 个组件里，
24 个现在是左右并排的「错写法 / 本库写法」**，每块底下跟一句为什么。
改之前这个数字是 **10 / 32**（数出来的是 22 个页面缺可见反例）。

### Added

- **22 个组件页新增可见对照块**，覆盖 `02-primitives` 6 个、`03-patterns` 10 个、
  `04-recipes` 5 个，另有 `choice` 的旧反例块补上了标题（没有标题，读者不知道那块在演示什么）。
  现在带 demo 的 32 个组件里，**24 个是并排两栏**（`02-primitives` 9 / `03-patterns` 10 /
  `04-recipes` 5），**8 个沿用既有的 `.box.bad`**（badge / choice / separator / switch /
  accordion / form-validation / overlay / tabs）。每一块的理由都能指回本库的具体位置：
  `button.css` 的一条注释、`combobox.js` 的一个分支、某道门禁守的一条规则
  —— 没有一条是"看起来不专业"这种正确但学不到东西的话。
- `05-audit/demo-counterexample-gate.py` —— 判「反例能不能被看见」。它和 0.11.10 的
  `do-dont-gate.py` 守的是两层：那边判**写没写**（README 里有没有章节、条目够不够、
  有没有编造标识符），这边判**看不看得见**（demo 里有没有反例块、有没有被 `hidden` 藏起来、
  块后面有没有标题说明它在演示什么）。7 条自检，5 条必须红。
  它的组件名单不另写一份，`importlib` 读 `coverage-gate.py` 的 `LAYOUT_PAGES`
  —— 同一个事实写在两处，早晚有一天两处不一样。

### Changed

- **`.cmp` 收编进 `01-tokens/page.css`**（此前 `button` / `card` / `input` 三页各写一遍）。
  判据是"语义相同才收"：那三页的栅格意图一致（`1.55fr 1fr`）、gap 与断点却三种写法，
  是同一个东西的无意分叉；而 `.row` 15 页 14 种写法**不收** —— 那些是语义不同的东西
  （工具条 / 按钮排 / 元信息行）。不收的理由写在 `page.css` 的注释里，免得下一个人再问一遍。
- 对照块断点定在 **640px 而不是 720px**：文档页里的活标本 iframe 实测只有 734px 宽，
  720 的断点等于"再窄一点就叠成单栏"，而叠成单栏，"并排"这件事本身就不存在了。
- **栅格改用 `minmax(0, 1fr)`**：第一版照旧三页抄了 `1fr`，结果 4 个页面在 320px /
  834px / RTL 阿拉伯语膨胀后横向溢出 81–155px。`1fr` 的下限是 `auto`（内容最小宽度），
  一栏里有不换行的长串就顶破整页 —— 这条恰恰是 `04-recipes/analysis-report` 那一页
  正在教别人的东西。
- `a11y-scan.js` 扫描期间跳过 `.cmp__bad`。漏掉这一条的后果不是"少报一个错"，
  而是**故意写坏的那一栏会把整页判红** —— 于是没人再敢写反例。
  正例栏不隐藏：它示范的就是"该怎么写"，必须能正常操作；反例栏里可交互的元素
  加了 `tabindex="-1"`（`aria-hidden` 只移出无障碍树，**不移出 Tab 序列**）。

### 跟着改的门禁（判据本身有问题，不是演示块有问题）

- `pagination` 的 ⑤/⑨ 从"全页取样"收紧到 `[data-pagination]`：判「每个页码都有
  aria-label」「槽位数 ≤7」时，那两块**静态**页码条（12 个 vs 6 个槽位）被当成了被测对象
  —— 而它们正是拿来演示这两个数字的。
- `states-check` 的「空状态给出下一步」：排除反例区，并顺手把"只看第一个空状态"
  改成"看全部"（原来页面里第二个空状态没出口也照样过关，那才是这条判据的真漏洞）。
- `refs` 的报错行原来只给 `demo.html` —— 库里 6 个同名文件，认不出是哪一个。
  根因是 `commonpath` 在参数含仓库根的 `index.html` 时返回空串、被当成假值，
  于是"显示父目录"那段代码**从来没生效过**。

### 性能

- CSS 合计预算 124 → **125 KB**（实测 +0.83 KB，剥注释后）。
  这次上调**没有"规定动作"级别的理由**，就是一次功能采购，所以 `perf-gate.py`
  里写明了：下次撞线先删等量未引用规则，再来改这个数字。

### 已知未解（写在这里，不假装解决了）

- **同一页能看到两套相反的涨跌配色**：`04-recipes/table` 用会计约定（正绿负红），
  `03-patterns/list` 用 A 股约定（涨红跌绿）。这一版**没有改** —— 改颜色语义是破坏性变更，
  得单独一版做迁移说明。现状如实记在 `04-recipes/table/README.md` 里。
- **真机读屏（NVDA / VoiceOver）仍未执行**。自动化能证明"每个控件有可访问名"，
  证明不了"念出来听得懂" —— 后者只能人听。这一项在 `docs/ACCESSIBILITY.md` 里就是那么写的。

---

## [0.11.10] - 2026-10-29

### Added

- **每个组件现在都写清了「什么时候不该用」**。此前 33 个组件里只有 11 个有反例章，
  其余只写"✅ 这么用"—— 一份只写正例的文档，读者学不到边界。新增 20 章、112 条
  （全库现有 195 条），每条的依据都能在本库源码里指到具体位置：
  `button.css` 的一条注释、`combobox.js` 的一个分支、某道门禁守的一条规则。
- `05-audit/do-dont-gate.py` —— 反例章的门禁。它**不判"理由对不对"**（那是判断题），
  只判两件机器能抓的事：章节在、条目够；以及**反例里提到的本库标识符必须真实存在**
  （修饰符类名 / CSS 变量 / 文件路径）。编造的反例恰恰会在这里露馅：一个人可以凭想象
  写出流畅的理由，但写不出一个真实存在的类名。9 条自检，其中 5 条必须红。

### Changed

- 章节标题按**语义**识别，不按字面：`## 反例` / `## 两个反例` / `## 反模式` /
  `## 何时**不该**用` 都算。要求统一标题的后果，是让人为了过门禁去改文案。
- 已有章节里 6 条"只有结论、没有理由"的条目补全了理由
  （`overlay` 的「见上」「混乱」「廉价感」、`states` 的「死路」、`card` 的「游戏感」）。
- `progress` 新增的四条并入原有的「何时不该用」，没有另开一章 ——
  同一个意思写两遍，读者会在两处看到两套说法。

## [0.11.9] - 2026-10-29

**把「我们说做到的」和「能证明做到的」对齐**。这一版没有新组件，改的全是
「话」与「证据」之间的落差 —— 每一处落差在改了之后都能被一条命令复现。

### Added

- **无障碍一致性声明**（`docs/ACCESSIBILITY.md` 重写）。此前这一页写的是
  「我们验了什么」，读者真正要的是「你按哪一版标准、哪几条达标、哪几条不达标」。
  现在是 **51 行 WCAG 2.2 AA 逐条声明**（✅ 27 · ◐ 7 · ✗ 0 · — 10），
  四态各有定义：✅ 有自动化判据守着、◐ 部分达成（附缺口）、
  ✗ 未达成（本版为 0）、— 不适用（附不适用的理由）。
  每一行都给出可复现的命令或判据名 —— 没有证据的行不许写 ✅。
- **真机读屏协议**（`docs/A11Y-MANUAL-PROTOCOL.md`）：20 分钟、两条路径
  （NVDA + Chrome / VoiceOver + Safari）、6 个页面 × 5 件事。结果表**全部写着
  「未执行」** —— 这一页记录的是边界，不是进度。自动化能给的是可访问性树，
  给不了「读屏器念出来到底顺不顺」，而后者才是用户的实际体验。
- **组件文档内嵌可直接操作的示例**（35 页）。此前每页只有 2–4 个链接指向
  `demo.html`：想知道按钮长什么样，得跳出去。现在是 same-origin iframe 活标本 ——
  自动撑高（多档采样，不靠猜高度）、跟随明暗主题、脚本可交互；
  `file://` 打开时退化为固定高度可滚动（跨源拿不到内部高度，这是浏览器的规矩，
  不是没做）。
- **无障碍树快照判据**（`a11y-ax`）：10 个页面、575 行朗读序列，逐行 diff；
  同时硬判 WCAG 4.1.2 —— 每个可交互控件必须有非空 accessible name。
  这是声明里「名称/角色/值」那一行唯一的证据来源。
- **缩放 / 重排 / 焦点遮挡判据**（`zoom-reflow`）：38 页，覆盖 1.4.4 文本 200%、
  1.4.10 320px 重排、2.4.11 焦点不被吸顶栏遮挡。
- **RTL 渲染判据**（`rtl-render`）：37 页。判三件事 —— RTL 下页面不横滚、
  把正文换成阿拉伯语 / 希伯来语并膨胀到 1.3 倍仍不横滚、方向性字形真的镜像
  （收起箭头 ▶→◀ 必须翻；展开箭头 ▼ 与叶子标记 · **必须不翻**）。
- **RTL 视觉基线** 13 页（`--dir rtl`）：覆盖「镜像错了但不溢出不改字形」这一类
  自动化看不见的坏法（抽屉从错误的一侧滑入、栅格左右互换、上/下一页顺序反了）。
- **CI 字体安装脚本**（`05-audit/ci-fonts.sh`）：ubuntu runner 默认没有 CJK /
  阿拉伯 / 希伯来字体，不装的话视觉基线会录成一堆方框 —— 而"方框"也是有像素的，
  比对会"通过"，直到真回归也看不出来。脚本装完还会点名验一遍三类字体各至少一条。
- **失败时上传视觉证据**（两个工作流）：`_current-*` 与 `_diff-*` 打成 artifact。
  没有它，CI 上的 `FAIL … 7.6%` 只能靠猜 —— 本机看不到那台机器的渲染结果。

### Fixed

- **按钮在 200% 字号下被裁字**。`overflow: hidden` 会把 flex/grid 项的自动最小尺寸
  变成 0，而它当初要防的重叠已由 grid 叠放解决。改为 `min-width: max-content`。
- **`tree` 演示第 2 例「默认全部收起」实际是全部展开**。收起逻辑查
  `role="treeitem"`，而那个 `role` 正是 `Tree.create()` 之后才补上的 ——
  判据跑在它之前，条件恒假。改为查 `.tree__item` 类名。
- **`tree` 的折叠箭头在 RTL 下不镜像**。全库此前**没有任何一条 `[dir="rtl"]` 规则**：
  逻辑属性只翻「框」，翻不了「字形」，而 ▶ 是文字符号不是边框画出来的三角。
- **视觉回归不再依赖 Pillow**。缺 Pillow 时那道门禁此前直接跳过，而本仓库自己的
  规矩是「跳过不是通过」。比对改为零依赖 PNG 解码（zlib + 5 种行过滤），
  并与 Pillow 做过逐字节交叉验证（393×1744 的基线图，解码结果完全相同）。
- **`404.html` 的站点根路径被判据当成了文件系统路径**。`/frontend-lib/01-tokens/*.css`
  是 Pages 的站点根写法（404 页会在任意层级被服务，只能写绝对路径），
  而判据把它交给 `os.path.join` —— 前导 `/` 会让 `join` 丢掉前面的参数，
  于是变成 `/frontend-lib/...`。开发机的仓库目录名**正好**与站点根同名，
  Windows 就把它解析到真实文件上，**本地永远绿**；换到 Linux 立刻红 3 处。
  改为显式的站点根映射。教训不是"路径写错了"，是**环境顺手掩盖了判据缺陷**。
- **`SUPPORT.md` 指向一个不入库的文件**。原文写「证据文件：`10-review/engine-evidence.json`」，
  而那一行在 `.gitignore` 里（生成物、每台机器不同）⇒ 读者点开是 404，
  npm 包里也没有。改为指向**生成它的脚本**，并说明产物本就不该入库。
  本机能过只是因为磁盘上恰好留着上次生成的产物。
- **门禁失败时的诊断会给出错误结论**。跑批器原来用
  `grep '^\s*\[' | head -6` 显示失败输出：`head -6` 把 13 节的 release 门禁
  截成 `[1]`…`[6]`，**看起来像前六节全挂了**（实际挂的是第 10 节）；
  `grep` 只认节标题，把 `· 文件 原因` 这种明细行全丢掉 ——
  `wiring` 报了 3 处、日志里一处都看不见。改为原样回显失败门禁的完整输出
  （超过 160 行才截断，且保留末尾 40 行 —— 崩溃栈在那里）。
- **视觉基线改为按平台分集**（`_baseline-<平台>[-dark|-rtl]`）。本库不含
  `@font-face`，字体走系统栈，同一份 HTML 换到另一个系统整页像素差 7~11% ——
  与回归无关。基线目录名现在带平台，各平台各存一套；某平台没有基线集时
  门禁**直接判红**并说明去哪弄，而不是拿另一台机器的渲染当标准。

### Changed

- **发版改为 tag 触发**（`.github/workflows/release.yml`）：`v*` tag → 校验
  tag 与版本一致 → 跑发布前门禁 → `npm publish --provenance` → 从 CHANGELOG
  对应小节建 Release（小节为空则拒绝）。`--provenance` 让 npm 给包签上
  「这确实由这个仓库、这条工作流构建」，本地手工发版发不出这个签名。
- `CONTRIBUTING.md` 的环境依赖改成两份实话：Node + Chromium（行为与渲染类判据）、
  Pillow（仅交叉验证用，不再是运行时依赖）。
- 发版工作流多了两条实话：发布前**先装 CI 字体**（基线锚在字体上），
  以及 `workflow_dispatch` 只用于**补录某平台基线**、不会顺手发版。


## [0.11.8] - 2026-10-29

**补上文档站最大的真空**：令牌用法、焦点环、动效时长、暗色切换、逻辑属性这些
「不属于任何组件」的规则，此前**没有任何页面承载**。症状不是少一页，是搜
「减少动效」「逻辑属性」「强制暗」全站 0 命中 —— 用户问的是意思，而站里没有
承载那个意思的地方。

### Added

- **全局约定页**（`docs/CONVENTIONS.md` → `guide/conventions.html`）。十节：
  令牌三层（raw / 语义 / 组件私有，附实测对比度）、间距与圆角与层级的台阶、
  焦点环（2px + 2px、为什么只用 `:focus-visible`、深底内白环）、动效三档时长
  与"减少动效"的三条策略（位移关 / 真实进度留 / 颜色可缩短）、暗色三态与两个
  选择器坑、逻辑属性与绝对定位写法、为什么**不用** `@layer`、`!important`
  必须可分类、对比度与 44px 触控线、覆盖策略（改令牌而不是改组件），
  末尾一张「每条规则由哪道判据挡住」的对应表。
- **无障碍页**（`docs/ACCESSIBILITY.md` → `guide/accessibility.html`）：
  目标等级、**验过的范围与手段**（含反向控制与实算对比度）、
  **六条已知缺口**（无真机读屏记录、RTL 只有静态检查、强制色板只覆盖一部分、
  Android 系统 WebView 未验、无 VPAT、9 处「待人工」未结论）、自测命令。
- **概念页这一页型**：生成器此前只认组件目录（`ai/components.json` 的 35 个），
  跨组件的规则没有地方放。现在 `CONCEPT_PAGES` 是一等公民：进索引（排在最前）、
  进搜索键表、有自己的目录与上下篇。
- **`md-links` 门禁 + 反向控制**：文档里的路径必须落地。

### Fixed

- **9 处文档指着不存在的文件**。`README.zh-CN.md` / `docs/INVARIANT.md` /
  `ai/START-HERE.md` / `CONTRIBUTING.md` 一共 9 处指向 `docs/GUIDANCE.md`、
  `docs/BENCHMARK.md`、`docs/ROADMAP.md`、`docs/RELEASING.md` —— 那四份在 0.11.4
  被**故意**移出公开面（含凭证类内容），
  公开面于是留下一排悬空指针。现在全部改指向真实存在的文件
  （`docs/CONVENTIONS.md`、`CONTRIBUTING.md`、`API.md`、`CHANGELOG.md`）。
- 为什么一直没人发现：文档里的路径有**两种写法** —— markdown 链接与行内代码，
  而既有判据都在看别的东西（pack-closure 判包内 HTML 引用、docs-site 判生成后的
  页面链接）。`md-links.py` 两种都判，并对 CHANGELOG 显式豁免（那是历史，
  改它等于篡改版本记录）。
- 搜索探针从 14 条加到 17 条：新增的三条（减少动效 / 逻辑属性 / 强制暗）
  在加页面之前**确实是红的**，先红后绿才算判据有效。

## [0.11.7] - 2026-10-29

**交付物零变化，改的是"我们怎么验自己"**：外网泄漏审查此前**一个文件都没读到**
却打印「✅ 零泄漏」，现在必须读到 100% 才下结论；同时把"哪些文件属于门禁工具"
这条判据合并成一处，本地与外网两个扫描器口径不再分叉。

### Fixed

- **外网审查的空跑**：`outsider-audit.py` 只走 `raw.githubusercontent.com` 一条通道，
  这条在本机被断连时每个文件都抛异常并被静默吞掉 —— 报告写「扫了 0 个文本文件」
  却接着打「✅ 零泄漏」。现在读取量必须等于分母：读到 0 个退出码即 2，
  差一个都算"未取证"并列路径。附 `--selftest`（5 组数字，专验「0 个文件必须红」），
  已进日常门禁（离线、~0ms）。
- **读取方式**：改成一次取整库快照（zipball，1 次请求 / 同一个 commit 的完整树 /
  顶层目录名自带 sha）。逐文件抓一个文件一次请求，匿名配额 60 次/小时 ⇒
  几百个文件的仓库必然 403；而且中途有人推代码就会拼出"半新旧混合体"。
  覆盖率由此从"不确定"变成 334/334，耗时从数分钟降到 4 秒。
- **同一判据两套口径**：「这是门禁工具自己的文件」原本 `leak-scan` 按目录豁免、
  `outsider-audit` 按文件名豁免，于是同一个仓库本地报干净、外网报 43 处。
  判据合并到 `terms.is_tool_file()`，两边都调它；豁免数量现在写进报告
  （「需扫 334 个，不计入分母 308 个（baseline 2，binary 91，tool 215）」）——
  "少扫了 215 个"与"扫了全部"必须一眼可分。
- **删掉两处永远不会执行的豁免分支**（`leak-scan` 里 `rel.startswith('05-audit/')`
  的两处 `continue`：循环开头已经跳过整个目录）。它们不只是废码 ——
  读起来像"门禁目录也被扫了"，正是上面那次误判的成因。

## [0.11.6] - 2026-10-29

**文档站不再"静默丢内容"**：README 里写着的代码块，页面上必须一块不少；
搜索从「只认结构词」改成「也认正文里的人话」，22 个真实问法命中率 10/22 → 21/22。

### Added

- **404 页**。GitHub Pages 此前给的是裸页。新页用站内绝对路径引样式
  （前缀从 `homepage` 推），所以在任何错路径下都能正常渲染 —— 这一点
  必须用它才能验证：`python -m http.server` 只会返回默认 404 页。
- **内容守恒判据**（`docs-site-gate` [9]）：README 的代码块 / 表格 /
  小标题数量，必须等于页面上的 `<pre>` / `<table>` / `<h2|h3>` 数量。
  两套独立算法交叉验证，31/33 页口径一致、2 页对不上，抓的正是真缺陷。
- **搜索回归探针**（`docs-site-gate` [8b]）：14 个用户真会问的词
  （焦点环 / 禁用 / 错误态 / 空状态 / 对比度 / 暗色 / 打印 / 弹层 /
  阴影 / 圆角 / 读屏 / 键盘 / 分页 / 抽屉）必须都能搜到。
- **`css-independence.py`**：41 个 CSS 文件零跨组件 `@import` ——
  把「拷一个文件就能用」从口号变成被判据守住的承诺。
  注入验证过一次：给 badge.css 追加 `@import` ⇒ 精确报出第 143 行。

### Fixed

- **列表项 / 引用块里的代码块**。此前块级解析只在行首认围栏，
  于是 `report` 的 README 里有一段两行代码**整块消失**（页面上不留空位），
  `input` 的开头示例降级成一片行内代码色文字。现在容器内按"代码段 /
  文本段"切开，代码段出 `<pre>`，折行仍走中英判断（不塞满空格）。
- **搜索搜「禁用」「焦点环」「错误态」返回 0 项**。键表此前只有类名、
  属性、标题 —— 覆盖的是"结构词"，而人搜的是"意思"。正文词收进键表后
  22 个真实问法命中 21（剩下「减少动效」是全局约定，不属于任何组件）。
  索引页 128KB / gzip 49KB，单次搜索 0.7–1.4ms，逐键收窄。

### 撤掉的一个改动

一度给每个组件页加了「还需要」列表，从 `demo.html` 的引用清单推断依赖。
查下去发现 `drawer` 自带 `drawer__close`（不需要 button.css）、
`skeleton` 的 demo 引了 button.css 却一个 `btn` 都没用 ——
demo 里混着演示脚手架，照它出提示等于给 17 个组件发假指引。
撤掉，改成验证过的结论：CSS 之间零依赖。

---

## [0.11.5] - 2026-10-29

**文档站的两个"看着能用、实际不能用"**：搜索框给的示例词在全仓库不存在；
每个页面都吃一个 `/favicon.ico` 404。两处都不会报错，只会让人对站点失去信心。

### Added

- 索引页的搜索键加进**组件 CSS 里真有的类名**（`btn--ghost`、
  `badge--solid-danger` 这类）。找"这个类名是哪个组件的"是最常用的搜法，
  而契约里的 `slots` 回答不了它 —— badge 的 `slots` 是空数组，
  照它建索引等于把数据缺口变成搜索缺口。
- 站点图标（内联 `data:image/svg+xml`，不落文件）：此前没有
  `<link rel="icon">`，浏览器会去要 `/favicon.ico`，线上实测每页一个 404。

### Fixed

- 搜索框的占位示例写的是 `badge--dot` —— 这个类名**全仓库不存在**
  （badge 只有 `--solid-danger` / `--solid-success` 这些）。用户照抄搜 0 项。
  现在改成 `btn--ghost`，并加了一道判据：占位示例里的每个词都必须在键表里
  至少命中 1 项，否则判红（带反向控制：能搜到的示例不许误判）。

---

## [0.11.4] - 2026-10-29

**使用者能摸到的改动只有一处**：`bar.draw` 的报错文案不再指向一个装包的人打不开的文档。
其余是把交付面收紧一档 —— 随包文件从 274 降到 268，文档第一次有了可搜索的索引。

### Added

- **组件文档站** `guide/`：35 个组件各一页，外加一个可搜索的索引。
  真值只有两处 —— `ai/components.json`（有哪些组件、什么档、成熟度）与
  各组件的 `README.md`（内容）。页面里的示例链接、源文件链接都解析到仓库里
  **真实存在**的路径，不是凭命名规则猜的。
- **根 `index.html` 改为生成物**。此前它是手写的，于是 `reveal` /
  `analysis-report` / `detail-page` / `longform` / `data-showcase` /
  `scientific-plot` 六个页面**早就存在、索引里一个都没有**，而门禁全绿 ——
  没有任何一道判据问过「索引覆盖了几页」。
- 索引页末尾列出**只在本站有、不随包发布**的三个页面（iOS 真机验证、
  组合页、React + Vite 示例）。它们此前只能靠知道路径才打得开。
- `05-audit/gen-docs.py`（生成器）与 `05-audit/docs-site-gate.py`（判据：
  产物是否为现算、每页链接能否落地、`lang` / 单一 `h1` / `main` / skip link /
  无重复 id、不引任何外部资源）。
- GitHub Pages 的构建作业在打包前先核一遍「入库的产物是不是现算的」。

### Fixed

- `bar.draw` 的错误消息、`bar.css` / `bar.js` / `echarts-adapter.js` /
  `model-viewer.css` 的若干注释里写着**并不对外的文档编号**
  （形如「NN 规范 · 第 N 条铁律」）。那些文件随包发给每一个使用者，
  而那份文档不在仓库里 —— 读者只会看到一个打不开的引用。
  全部改成自洽表述，规则本身留在原处。
- 索引页漏页（同上）。
- **文档站的页面框改回只有骨架一份**。第一版为了"顶栏整幅贴边"，
  在文档站样式里把 `page.css` 给的页面框清零、另写了一套内边距 ——
  结果改 `--sp-6` 时 35 个文档页一个都不动（页面照样写着 `class="page"`，
  渲染出来也看不出差别）。现在页面框归骨架，顶栏放进框内。
- 索引页的搜索键从 `data-k` 属性挪进 `<script type="application/json">`：
  放在属性里会被读屏念出来，也会被"按结构扫 HTML"的判据当成真在用那些属性。
- 索引页指向整页示例的两个链接带反斜杠（`data-showcase\demo.html`）：
  浏览器会把 `\` 当 `/` 兜住，但任何链接检查都会判它跑出仓库。

### Changed

- `package.json` 的 `homepage` 指向文档站：npm 页面上的「Homepage」
  现在直接到能读的文档，而不是仓库首页。
- 随 `files` 白名单出去的维护记录（错误复盘 66 条、待办结论、路线图、
  发版操作说明、对标分析）全部移出仓库。它们解释的是「怎么做到的」，
  不是「怎么用它」，而其中发版操作那一份还写着账号的安全配置。

<!-- 0.11.4 的实测口径：`npm pack --dry-run` 268 个文件；
     `guide/` 37 页（35 组件 + 索引 + 样式），链接检查 0 死链。 -->

---

## [0.11.3] - 2026-10-28

**只改文档，不改任何代码。** 上一个版本打包进去的 README 安装段写着
「registry 上没有可安装版本」——装下来的人第一眼就读到一句与事实相反的话。
这一版把这句话改成事实。

### Fixed

- `README.md`「安装」段：改为 `npm install agentcss`（真实可用），
  并把 GitHub Release 附件、`github:` 两条路径列为备选而非唯一。

## [0.11.2] - 2026-10-28

### Added · `03-patterns/nav/nav.js` —— 抽屉的行为层（2026-10-28）

`nav.css` 早就定义了抽屉的三个状态（`list`/`scrim` 的 `data-state`、
`toggle` 的 `aria-expanded`），却从没说**谁来切**。于是 demo 抄一份、示例页再抄一份
——两个副本各有各的漏。现在这一层在库里，430 行（含三个共用核），
`data-nav` 自动初始化，复用 `emit` / `focus-return` / `dismissable` 三块核。

抽出来的时候抓到了**旧 demo 里那个从没被发现的 bug**：

> 旧代码把 `aria-hidden="true"` 打在了 body 的**每个子元素**上，跳过的是
> list / scrim / toggle 三个元素。但 `<header class="nav">` 是 list 的**祖先**，
> 不在跳过名单里 ⇒ 整块 header 被 aria-hidden 包住，**抽屉自己也跟着对读屏消失**。

它"看起来完全正常"：截图正常、像素比对正常、Tab 也正常。只有用读屏打开菜单才会发现
里面一个字都读不出来。新实现的判据是「跳过**包含**导航自身的节点」。

另外两条与旧实现不同的地方：
- **断点不写数字**：判据是"汉堡按钮还在不在"（`offsetParent !== null`），
  不是 `innerWidth > 768`。CSS 改一个断点值，写死数字的 JS 会静默错位。
- **遮罩不算"内部"**：写进 `inside` 的话，点遮罩不会关闭（实测过一次），
  而那正是遮罩唯一的存在理由。

### Added · 宽图 / 宽表通道 `.rep__fig--wide` / `.rep__wide`（2026-10-28）

`04-recipes/report/README.md` 从 0.8.x 就写着「大图请放进正文流（`figure.rep__fig--wide`）」，
但那条规则**从来没有生效过**：

```css
.rep__body { max-width: var(--rep-measure); }   /* ← 父容器被压住 */
.rep--magazine .rep__fig--wide { max-width: none; }  /* ← 子元素再宽也越不过它 */
```

实测：金融版正文列 30em@14px = 420px，1800 宽的折线图被压到 420px，
图里 12px 的刻度字缩成 6px（`3×6` 像素）。示例页最初的"解决办法"是把
`--rep-measure` 改成 50em —— 那等于**用"整页正文放宽"换"图能画宽"**，
读者要在数字和文字之间来回看，行长一宽这件事就变累了。

现在的做法是把行长**从列容器移到内容块**上（这也是 `tokens.css` 里 `h1/p` 的既有写法）：

```css
.rep__body { max-width: none; }
.rep__body p, .rep__body .rep__fig, .rep__body .table, … { max-width: var(--rep-measure); }
.rep__body .rep__fig--wide, .rep__body .rep__wide { max-width: none; }
```

⚠️ 两个坑：
1. 宽通道规则必须写成 `.rep__body .rep__wide`（0,2,0）。写成裸类（0,1,0）会被
   上面那条 0,2,0 压住 —— **加了 class 却没有效果**，比没有这个 class 更难查。
   实测过一次（图量出来还是 420px）。
2. 只把 `max-width` 施加在 **font-size = 基准**的块上：`30em` 里的 em 跟着元素自身
   字号走，套到 `h2`（1.5rem）上会静默变成 720px。

三个 profile 共用同一个开关。既有 demo 的视觉基线**逐页比对为零漂移**
（393 宽下正文列本来就等于容器宽，这个功能只在桌面宽度有区别）。

### Added · 两道浏览器门禁（177 道）

- **`nav-drawer.js`** —— 44 条判据 × 两个页面：初始化、三个状态、锁滚动、
  背景 inert、连续 8 次 Tab 的焦点陷阱、Esc 后焦点归位、点遮罩、变宽自关、
  JS 报错。`kbd` 那条是"只报告"，抓不到"抽屉开了但读屏读不到"这种硬伤。
- **`rep-wide-channel.js`** —— 13 条判据，**在 1440 宽度下量数字**。
  为什么必须单独一道：视觉基线只拍 393 宽（`VIEWPORT = (393, 852)`），
  而宽通道**只在桌面宽度才有区别** ⇒ 它的回归没有任何门禁看得见。
  ⚠️ 第一版判据写错了两条（「正文比列窄 40px」「图内文字宽 > 18px」），
  在 report demo 和单字符刻度上假红 —— 判据错，不是实现错，已改正并记进文件头。

### Fixed · 门禁注册表的"一个组件只有一个 JS"假设（2026-10-28）

`nav` 有了第二个 JS 之后，`fix-start-here.py` 的分类校验**静默失效**了：
它取"目录里唯一的 .js"，两个文件时退化成 `n_js=0, js_name=None`，
于是表格显示「—」、校验第一行 `continue` —— 校验脚本报"全部通过"，
而事实是它什么都没查。这比它要防的 bug 更隐蔽。

- `fix-start-here.py`：rows 带出目录里**所有** .js，分类表按**文件**核对
  （漏登记 / 陈旧登记 / 必需与可选判据各查一遍）。
  nav 现在显示成 `必需 430 (nav.js) · 可选 111 (toc.js，自动生成目录)`。
- `gen-ai-contract.py`：新增 `files.jsAlso`。否则第二个文件在 AI 契约里
  **彻底消失** —— 而 AI 消费者读的就是这份契约，看不见等于不存在。

### Fixed · 四道门禁的"量具错"（2026-10-28）

`nav.js` 落地后有四道门禁报红，**没有一道是实现坏了**——全是量具的假设太窄。
这一类必须分开记，因为"改实现去迎合量具"和"改量具去描述实现"看起来都像在修 bug。

| 门禁 | 报的是什么 | 真相 |
|---|---|---|
| `behavior-matrix` | 4 种行为 × `nav` 没登记 | **实现没登记**，这次是真账（补 core / core / n/a / n/a） |
| `autoinit` | 「表里出现了库里没有的全局 `Toc`」 | 契约只记 `global` 一个字段 ⇒ 第二个全局在量具眼里不存在 |
| `api-form` | 「声明了浏览器里不存在的 global：`Nav`」 | 探针表 `TARGETS` 是硬编码的，新全局没人查 |
| `api-form` | 「`Nav` 文档写了实现没有的成员」 | 判据只在 `construct` 时才并入 `protoMethods` |
| `report` | 「三套 profile 的行长没拉开档次（null em）」 | 行长搬到了内容块上，判据还在读列容器 `max-width: none` |

四处修法：

1. **契约补 `globalAlso`**（`gen-ai-contract.py`）：同目录的第二个 JS 若导出另一个
   全局，一并记进契约。`Toc` 从"库里没有"变回"库里有，只是不自动初始化"。
   ⇒ 修法**不是**把 `Toc` 从那张表里删掉——那是拿真实信息换绿灯。
2. **探针表漏登记单独报**（`api-form-gate.py`）：新增 `probe_targets()` 从探针源码
   读真表，把"探针没登记"和"页面里探不到"分成两种红、两句提示。
   混在一句话里，人就会去改错地方（而"改错地方"的结果正好是删契约）。
3. **`attach` / `create` 形态也算原型方法**（`api-form-gate.py`）：一个实例能调的
   方法都在原型上，与它是怎么被创建出来的无关。旧判据让所有"文档提到实例方法"的
   attach 组件必然假红。
4. **成功消息里不许硬编码数量**（`behavior-matrix-gate.py`）：原先打印
   「OK 18 个组件」，实际 21 个——「数字对不上」和「数字对得上」在终端里长得一样。
5. **行长判据改读正文块**（`report-check.js`）：它读 `.rep__body` 的
   `max-width`，而那个容器现在是 `none`（行长搬到内容块上了）⇒ 换算出来是
   `null em`。改成读 `.rep__body p`，容器只作兜底。实测三档变成
   `42em > 34em > 30em`，并用变异探针（把金融版 30em 改成 42em）验证判据仍会红。

顺带被第 3 条抓出一条**真文档错**：`Nav` 那一行原本写着实例方法 `toggle`，
而原型上只有 `isOpen` / `open` / `close` / `destroy`。不是判据过严，是我记错了。

`API.md` 另补两处：全局表新增 `Nav`（attach 形态），自动初始化表新增
`Nav`（是 · 扫 `[data-nav]`）。同时把「18 个全局里只有 5 个是 create」
改成实测的「22 个全局里只有 7 个是 create」——那句话已经陈旧了三个版本。

### Added · 勾稽门禁 `finance-example-ties.py`（2026-10-27）

示例页第一次交付时，**33 条勾稽错了 6 条**，而它通过了全部既有门禁：

| 错在哪 | 差多少 |
|---|---|
| 利润表加不出营业利润（中间科目被省掉） | 79.4 亿元 |
| 资产负债表少了「少数股东权益」一行 | 49.5 亿元 |
| 五年表研发费用 2.1 亿 vs 同一页利润表 12.1 亿 | 6 倍 |
| KPI 的 ROE 34.6% 与资产负债表的权益对不上 | 8.4pp |
| 市盈率 22.4 / 市净率 7.8 / 股息率 2.9% 三数互斥 | — |
| 摘要里「251 亿元来自销量」在分部数据里找不到出处 | — |

没有一道门禁在看"数对不对" —— HTML 校验、对比度、像素回归全部通过。
**读者判断一页财务报告可不可信，第一件事是拿计算器加一遍。**
加不上，后面写得再好也没人看。

新门禁把这件事变成 30 条独立判据（利润表四段、BS 三向、CF、ROE 跨表、
五年表逐年、分部图逐年、费用率图 vs 表、估值四数），容差按页面显示精度给
（整数列 ±0.51、一位小数 ±0.051），不是"大概对就行"。
估值三个数**从页面上读**而不是在脚本里写死 —— 写死就成了自证。

⚠️ 它自己也被变异探针验过：8 个故意改坏的点（含 ±0.2 亿的漂移、
删整行、改行名）**全部被判红**。门禁的价值是它能抓到的缺陷，不是它跑过多少次。

### Added · 组合示例页 `examples/finance-report/`（2026-10-27）

一张 A 股公司分析页，把库当素材拼成真实产品的一页：`detail-kpi` 指标区（带
sparkline 迷你趋势）+ `rep--finance` 报告版式 + `Bar` 分部堆叠柱 +
`scientific-plot` 费用率折线 + `tabs` 三张报表 + `table--financial` 五年指标 +
`accordion` 口径说明 + `nav` 应用外壳与移动端抽屉 + 明暗主题切换。

它的作用不是"再多一个 demo"，而是**组件组合起来是否成立**的活证据 ——
单个组件都对、拼起来错位，正是组件库最典型的失败方式。
已纳入视觉基线（受管页 40 → 41）。

### Fixed · 三个"默认环境看不见"的缺陷

**① 导航在「减少动态效果」下整块飞出屏幕**（最严重）
`nav.css` 的 reduced-motion 段把移动端抽屉的"收起态位移"
（`translateX(100%)`）写在了**无断点**的作用域里。后果：任何在系统里开启
「减少动态效果」的用户，**桌面端顶部导航整体移出视口右侧**，菜单消失且无报错。
实测 1440 视口下 `scrollWidth` 1440 → 1512，正好是列表自身宽度。
修法：那两条移进 `@media (prefers-reduced-motion: reduce) and (max-width: 48rem)`。
⚠️ 基线截图是 393 宽视口拍的，抽屉本来就该收起 ⇒ **视觉门禁永远看不见这个 bug**。

**② 财务表的列头与数字不同侧**
`<th>` 默认 `text-align: center`，而 `.num` 是 `end` ⇒ 列头「2021」居中、
下面的「1,095」靠右，两者不在一条竖线上（五年表实测错开约半个列宽）。
新增 `.table--financial thead th:not(:first-child) { text-align: end }`。
⚠️ 只改 financial：三线表的表头居中是学科惯例，两者语义不同。

**③ 窄容器里柱状图的刻度字缩到 3×6 像素**
`bar.js` 把 `viewBox` 宽写死 640，注释还写着"靠 CSS width:100% 自适应" ——
那句话是错的：`width:100%` 只是**等比缩放整张 SVG**，而图中的刻度字是绝对值
（10px），跟着一起缩。393 视口（容器 334px）实测缩放 0.52 ⇒ 字号渲染成 3×6px。
修法：新增 `opt.width`（默认 640，下限 240），布局本来就按 `plotW` 算的，
传入真实容器宽后按容器重排、字号保持 10px。

### Fixed · `visual-coverage-gate` 只认 `demo.html`

判据把入口文件名写死成 `demo.html`，`examples/` 下用 `index.html` 的示例页
要么扫不到（漏覆盖）、要么被当成"幽灵条目"判红。两种都是判据写错。
改成 `ENTRY_NAMES` 常量一处定义，并把 `examples/` 纳入视野。
放宽视野后立刻暴露一个既有缺口：`10-review/ios/` 从来没有基线
（它是给人在 iPhone Safari 上逐条核对的验收清单，已登记豁免并写明理由）。

### Merged · 两条外部修复分支（2026-10-27）

- `fix/overlay-aria-fallback`：旧 WebView 没有 `inert` 时补 `aria-hidden` + 交互隔离
  （focusin 拉回焦点、指针事件全 capture 拦截）；两条契约分开断言，
  原有两处"不支持就跳过"改成机制感知谓词。
- `fix/package-closure-and-gate-blindspots`：包内闭包门禁（`pack-closure`）+
  消费者侧解析（`entry-resolve`）+ 星号语义改问真 Node（`_pkg-target`）+
  `pkg-name` / `motion-live` / `orphan` / `switch-geom` / `tap-target` / `theme-scope`。

### Fixed · 根入口的两半修复合并后自相矛盾

同一个缺陷（`exports["."]` 指向从未发布的 `./index.html`）两边各修了一半：
本机侧**删掉声明**（只留 `types`），另一台机器**把文件真正打进包**。
合并后变成"文件在包里、声明已删" ⇒ `pack-smoke` 的消费者侧解析判红
（`require`/`import` 都 `ERR_PACKAGE_PATH_NOT_EXPORTED`）。

处置：既然 `index.html` 现在确实随包发布，就**恢复声明**（`"default": "./index.html"`），
而不是留一个既解析不到、又没说明为什么的 `exports["."]`。
⇒ 根入口的语义是"落地页"，库本身仍无 JS 运行时入口（`main` 依旧不设）。

### Added · 「哪些组件会自动初始化」写成契约（2026-10-27 · P3 的正确修法）

交接单的 P3 写的是「九个 create-only 组件的 `DOMContentLoaded` 计数全为 0
⇒ 自动初始化静默失效」。**前半句实测正确，后半句是错的**：
它们不是"该有却没有"，而是**本来就不该有**（自动初始化拿不到 `options`，
给一个默认实例比不初始化更坏）。

真问题是**这个区别没人写下来**。后果很具体：把 `Accordion` 的经验套到
`Select` 上 —— 结构渲染正常、点了没反应、console 一个字都没有。

⇒ `API.md` 新增「自动初始化」表（19 个全局逐个写明 是 / 条件 / 否），
并由新门禁 `autoinit-gate` 守三处一致：

1. 任何含 `DOMContentLoaded` 的库脚本必须有**且只有一条** `@autoinit:` 标记
2. 标记里的选择器必须在文件里**真的用到**（先把标记行剔掉再查 —— 否则
   "我写什么就有什么"，判据自指）
3. `API.md` 那张表与 `ai/components.json` 的全局集合双向一致

**没有改任何组件行为**：这是文档 + 判据的补丁，零回归风险。
7 个破坏样本全部判对（含"表说不会但实现偷偷加了"这个最现实的漂移方向）。

### Fixed · 元门禁自己也会红：`selftest-all` 的两处结构性问题（2026-10-27）

`MODE=fast` 全跑时报 `selftest-all FAIL`，追下去不是代码坏了，是**判据的
前提没人造**：

- 它内部有 `motion-concurrency.js --selftest`，那一条要连 `127.0.0.1:8000`；
  而 fast 档是纯静态层、**故意不起服务**（不抢用户的端口）。
- ⇒ 该自检打印「跑不起来：ERR_CONNECTION_REFUSED」，被当成"环境问题"，
  而**环境问题一旦能被当成借口，红灯就永远可以解释掉**。

两处改法：

1. **前提自己造**：`selftest-all` 现在自己确保 `:8000` 在跑 ——
   先探测并做 **canary 字节比对**（确认服务的是**这棵树**，不是别人的副本，
   这是 `check-all.sh` 已经踩过的坑），不一致就红并说明；自己起的服务退出时关掉。
2. **判定抽成 `verdict()` 并加自检**：5 个合成样本，其中一条是
   **「RC=0 但输出说跑不起来 ⇒ 必须判红」**（判据 ④）。
   理由是「跑不起来」不能以任何形式被记成「通过」（INVARIANT I-10）。

顺带补掉 P2 的欠账：`dead-class-gate.py` 早有 `--selftest`，但**从没被任何
脚本跑过**（"门禁死了也不会有人知道"），现接进 `behavior-reverse.sh`。

门禁数 172 → **174**（新增 `selftest-all-rev` 与 `autoinit`）。
`CONTRIBUTING.md` 里两处过时数字同时修正（一处被 `doc-facts` 抓到，
一处是散文标题里的 `159 道` —— 已改成不写数字，免得再变成第二个真源）。

---

## [0.11.0] - 2026-10-25

### Added · 主题的**容器级**作用域（P1）

以前暗色只有两条入口，都在根上（`@media` + `:root[data-theme]`）⇒ **一页只能一种主题**，
做不了"深色 hero + 浅色正文"，也做不了文档站里的反色示例。现在：

```html
<div data-theme="dark">        <!-- 这块区域整体用暗色 -->
  <button class="btn btn--primary">暗色按钮</button>
  <div data-theme="light">     <!-- 再嵌回去，也成立 -->
    <button class="btn btn--primary">浅色按钮</button>
  </div>
</div>
```

- 选择器去掉 `:root` 限定：`:root[data-theme="dark"], [data-theme="dark"]`
  （保留第一项 ⇒ 根上的特异性不降级，旧行为逐字等价）。
- 新增 `[data-theme="light"]` **回退段**：`var()` 是继承的，CSS 没有"取消声明、
  回到上一层"的语法，所以"暗容器里再要浅色"只能把浅色 L1 重写一遍。
  它由 `theme-sync.py` 生成、逐条校验 —— 不允许手写（I-7：第二份真值必然漂移）。
- 🔴 **首跑实测到的坑（这条值得单独记）**：只覆盖 `--raw-*` 是**没用的**。
  `--paper: var(--raw-paper)` 在**声明它的元素**（`:root`）上就求值完了，
  后代继承的是结果 `#f6f7f8`，不是那个 `var()` 表达式。
  ⇒ 每个作用域必须**连 L2 别名一起重声明**，才能在该元素上重新求值。
  验证前后的实测：暗区 `--paper` 从 `#f6f7f8` 变成 `#14171A`，按钮底色
  从 `rgb(27,77,143)` 变成 `rgb(122,169,222)`。
- 新增门禁 `05-audit/theme-scope-gate.js`（真浏览器）：作用域解析 / 组件跟随 /
  嵌套回退 / 作用域内对比度 / 焦点环加强版 / 静态禁止组件按系统偏好分支。
  反向控制改的是**真 CSS 文本**：改回 `:root` 限定 ⇒ 红；删掉浅色回退段 ⇒ 红。
- `focus-ring.css` 的暗色选择器去掉 `:root`（否则局部暗区里的焦点环拿到的是浅色版）。

### Changed · 组件不再按 `prefers-color-scheme` 分支

主题能从容器来之后，组件里的 media 查询只反映**系统**偏好 ⇒ 局部暗区里的组件
会拿到另一套配色，与周围不自洽。

- `tooltip`：原来的暗色 media 分支改成一对令牌 `--tooltip-bg/fg/border`
  （文字/底 16.60:1 浅色、11.93:1 暗色，均 AAA）。描边用 `inset` 环而不是
  `border` —— 浅色下与底色同色（不可见、零布局影响），暗色下正好贴在原边线上。
- `badge`：那段暗色 media 块与基础规则**逐字相同**（`--text-on-solid` 早已令牌化），
  是死代码，删除。

### Removed · `tooltip-check` 里一条**绑在实现形态**上的判据

原判据「暗色下气泡反色」查的是 `tooltip.css` 里**有没有 `@media (prefers-color-scheme: dark)`
段**。改成令牌驱动之后这段被删，判据立刻报"🔴 无暗色段"，而**实际暗色表现一点没变**
（实测对比度仍 11.93:1、底色仍从 rgb(21,24,28) 切到 rgb(35,40,48)）。

⇒ 删掉这个代理判据：结果由同文件 ④ 用实测值守着，「组件不许按系统偏好分支」由
`theme-scope-gate` 静态守着（它管全部 27 个组件，不只这一个）。
这是 `INVARIANT I-15`（判据绑在内容/结果上才稳定）的又一次实例。

### Verified

- 明暗两套视觉基线 **40/40 页逐像素一致** ⇒ 这次改动对既有页面**零视觉影响**，
  只增加了新的能力（`P1` 的价值不在改观感，在改能力）。
- `MODE=full`：**171 道门禁全过、0 跳过**。

### Added · `orphan-gate`（05-audit 里不许有"没人跑"的脚本）

- 判据：每个 `05-audit/*.{py,js,mjs,sh}` 必须属于四类之一 ——
  被 `check-all.sh` / `package.json` / workflow 引用、被别的脚本 import、
  `_` 前缀的工具模块、或前 40 行里写了 `MANUAL-ONLY: <理由>` 的人工工具。
  四类都不是 ⇒ 红。
- 反向控制 5 例（含"只被 CHANGELOG 提过"不算有主 —— 第一版就是那里判错的）。
- **首跑抓到 11 个，其中两个不是"垃圾"而是"丢了的东西"**：
  - `tap-target.js` —— WCAG 2.5.8（24×24）/ 2.5.5（44×44）命中区检查，跑 8 个页面，
    实现完整但**从来没被调用**。已接线。
  - `switch-geometry.js` —— `ai/components.json` 一直把它列为 `switch` 的门禁，
    而它第一行就 `ReferenceError: Cannot access 'REPO' before initialization`，
    **一次都没跑起来过**。修好并接线（顺带证明滑块两端间隙 2/20、行程 20px 正确）。
- 其余：4 个标为 `MANUAL-ONLY`（各带具体理由）、5 个移进 `_attic/`（带墓碑说明）。

### Fixed · `core-boundary-gate` 每跑一次留下一个临时目录

- `tempfile.mkdtemp(prefix='fl-coreboundary-')` 两处，**没有任何清理**
  ⇒ `%TEMP%` 里攒了 **369 个**。已用 `atexit.register(shutil.rmtree, …)` 兜住
  （不包 `try/finally` 是因为该函数有 5 条提前 `return`，重排缩进的风险大于收益）。
- 验证：修前跑一次 +1，修后跑 `main` + `--selftest` 各一次，增量 **0**。

### Added · `05-audit/README.md`（门禁目录的唯一入口）

- 四类脚本约定、参数约定的坑（传错只扫 0 个文件却判 PASS）、新增门禁的六条清单。

### Added · `motion-live` 门禁（动效的**运行时**判据）

- 背景：现有三道动效门禁全是静态的 —— 查"有没有 `prefers-reduced-motion` 块"、
  "时长是不是走令牌"。**没有一条量过运行时的动画对象。**
- 三条判据（都不靠阈值调参）：
  ① 状态切换**必须产生动画对象**（切显示/切隐藏各 ≥ 1；没有动画 = 值瞬移）；
  ② 快速重复触发时**同一属性并发 ≤ 1**（按属性计，不按动画对象总数 —— 一个切换本来就产生 2 个对象）；
  ③ `prefers-reduced-motion: reduce` 下**动画 0 个、opacity 恒为 1**。
- 反向控制不是喂合成数据，而是**在真实页面注入 `*{transition:none}`** ⇒ 判据 ① 必须变红。
- 实测结论：三条全过。**「动画进行中不要打断」这条守卫不需要**
  —— 它是给 JS 动画（会重启）说的，而 CSS transition 是 retarget。
  反过来加守卫会让离场元素"多亮一下"，已撤回。结论写进 `03-patterns/reveal/README.md`
  的负面结论区（含重开条件）。

### Added · `pkg-resolve` 门禁（发布物的**真实解析**）

- 为什么不是又一道存在性检查：`tsc-gate` 走 `type-tests` 的 `paths` 别名，
  验的是"这个 d.ts 语法对不对"；`pack-smoke` 验的是"文件在不在包里"。
  **没有一道回答"使用者那句 `import { Select } from 'agentcss'` 到底能不能成"。**
- 做法：按 `files` 白名单把真实发布物摆成 `node_modules/<name>/` 的样子，
  让 `tsc --strict --skipLibCheck false --moduleResolution bundler` 从**包名**解析一次。
- 判据 A：`npm pack --dry-run --json` 的清单与复制出的文件数一致（用 npm 自己的答案当真源）；
  B：tsc 退出码 0 且输出无 `error TS`；
  C：`exports` 每一条落点都存在（**精确目标查文件、通配目标查目录非空**）。
- 反向控制两条：删掉 `exports["."].types` ⇒ 必须报 TS2307；
  把 `./tokens.css` 指向不存在的文件 ⇒ 判据 C 必须红。
- **首跑就抓到一个真缺陷**（见下）。

### Fixed · 发布物的三处真缺陷

1. **`exports["."]` 指向 `./index.html`，而它不在 `files` 白名单里** ⇒
   包装完之后，包根导出指向一个**不存在的文件**。已改为只保留 `types` 条件
   （根路径只用于 `import type`，运行时不导出任何东西是符合预期的）。
2. **`pack-smoke` 的条件式 exports 盲区**：它只遍历 `typeof v === 'string'` 的条目，
   而 `exports["."]` 是 `{types, default}` 这种对象形态 ⇒ **整条被跳过**。
   已改成递归展开所有叶子。
3. **`pack-smoke` 的通配检查多了一层 `dirname`**：`./dist/02-primitives/*` 被检查成了
   `dist/` 而不是 `dist/02-primitives/` ⇒ 目标子目录不存在也能过。已去掉那层 `dirname`。

### 已知未修（下一轮）

- `Select` 的公开返回值**没有** `destroy()`（`select.js:541` 只返回 `open/close/value`，
  另两处 `destroy` 是内部微行为核的）。它因此是六个交互组件里唯一不支持卸载的 ——
  类型里没写 `destroy()` 是**对的**，缺的是运行时。补它会扩 API，留给 P5 单独做。

---

## [0.10.0] - 2026-10-25

> ⚠️ 定版说明：本节原来挂在 `[Unreleased]` 下，还带着一句「0.9.0 的内容已定版，见下一节」
> —— **那句是错的**。`v0.9.0` 标签停在 `d29a151`（10-17），而下面这些内容
> （reveal / detail-page / 视觉守卫 / 动效分级 / pkg-name）都是之后做的，
> 一共 13 个提交。它们属于 **0.10.0**：期间新增了两个组件，按语义化版本是**次版本**。

### Added · `pkg-name` 门禁（包名一致性）

- 背景：包名从 `frontend-lib` 改为 `agentcss`，但类型测试仍用**旧名**做
  `paths` 映射 ⇒ 类型门禁验的是旧名，用户真会写的 `from 'agentcss'`
  一次都没被编译过。
- 四条判据：① tsconfig 的 `paths` 键必须只有包名；② 类型测试的 import
  说明符必须是包名；③ 代码/CLI 里不许把**仓库名**当包名用（仓库名从
  `repository.url` 推出，改名时判据自动跟着变）；④ README / START-HERE
  的**代码块内**安装命令必须是本包或 `github:` 形式。
- 判据 ④ 第一版写成"所有文档都查"，当场误报 `RELEASING.md` 的历史记录
  （"当时写的是 npm install frontend-lib"）⇒ 收紧为只查 README/START-HERE
  且只在 fenced 代码块内（E36「判据第一版过宽」的同类修正）。
- 自带 `--selftest`：6 个变异体 + 1 条**良性对照**（正文引旧命令必须仍然绿）。
- 顺带把 `type-tests` 的包名、`types/index.d.ts` 的用法示例、`ai/cli.js`
  的用法串统一到 `agentcss`；`package.json` 补上 `bin`（`agentcss ai …`
  终于能当命令用，此前只有 `node ai/cli.js`）。

### Fixed · reveal 的白屏兜底

- **真实缺陷**：`enable()` 先把 `data-reveal-ready` 打到 `<html>` 上，
  **再** `new IntersectionObserver`。构造函数一旦抛错（部分 WebView 有此
  问题），隐藏态已经生效，而 `revealAll()` 永远跑不到 ⇒ **整页空白**。
- 修法两条：① 构造 + 注册整体放进 `try`，`catch` 里 `revealAll()` 全显；
  ② 加 2 秒看门狗，只补「**已经在视口内**却还没显示」的元素
  —— 不直接全显，否则折叠线以下的内容会提前播完，reveal 退化成一次性淡入。
- `reveal-contract` 新增判据「白屏有兜底」（try 包住 / catch 全显 /
  看门狗 / 真补元素 四条同时成立），并配变异体 ⇒ 11 条判据 + 12 条自检。

---

### Added · reveal（入场动效）

- 新组件 `03-patterns/reveal`：一个 `data-reveal` 属性撑六个方向，
  六方向共用一套 `transform`（只改三个变量，不写 keyframes）。
- 位移上限 8px、时长只走 `--dur-*`、错峰 40ms 封顶 6 个、不做出场动画。
- **无 JS 全可见**：隐藏只在 `html[data-reveal-ready]` 下生效，引擎默认不接管。
- 与参考实现的两处偏离：默认只播一次（重播需 `data-reveal-repeat`）；
  引擎需显式 `data-reveal-auto` 或 `Reveal.enable()` 才接管。
- 专属门禁 `reveal-contract`（10 条 + 11 条自检）。

### Added · detail-page（实体详情页骨架）

- 新配方 `04-recipes/detail-page`：字段齐全 / 部分缺失 / 无数据三态**同构**。
- 无数据是一等状态：不隐藏、不用 0 冒充、必须写清原因。
- `detail-page-contract`（标签序列逐项比对 + 视觉覆盖核对）、
  `no-data-gate`（无数据态三规则）。

### Added · 视觉与动效的两道守卫

- `visual-coverage-gate`：视野内的 `demo.html` 必须都在 shot 基线清单里
  （首跑即抓到 `04-recipes/report` 从无基线）。
- `visual-stamp-gate`：基线指纹必须等于当前代码指纹；不再只是 WARN。
- `motion-policy.json` + `motion.py --reduced-audit`：减少动效从"一刀切"
  升级为可检查的策略（保留清单 + 未登记保留即红）。

### Changed · 视觉基线

- 重录浅色/暗色基线到当前代码（原先浅色录于 `6f045ff`、暗色录于 `4962b2c`，
  而 HEAD 已到 `208782f` —— 两页红着过了 5 天）。
- `shot_name` 支持同目录多页（此前只按目录命名，四个变体互相覆盖成一张图）。

### Fixed · 三处门禁自身缺陷

- `coverage-gate` / `admission-gate` 只认 `*-check.js` / `*-contract.js`
  ⇒ 用 Python 写的契约不被承认，明明有判据却报"无契约"。
- `shot-baseline` 同目录多页互相覆盖（见上）。
- `api-form-gate` 的诊断提示只怀疑"生成器抓错了"，漏了"探针表没登记该页面"。

### Fixed · 首次使用的四个文档/配置缺口（实测得出）

用「装 tarball → 只读文档 → 写一个真实移动端页面」的方式跑了一遍，撞到四处静默失效：

- **`.input` 这个类不存在**（真实是 `.field__input`，且必须包在 `.field` 里）。
  写了不报错、不警告，只是拿到浏览器默认样式（高度 21px vs 组件 44px）。
  → `input` README 顶部加了醒目警告 + 最小结构。
- **`.card` 必须包 `.card__body`**（自身 `padding: 0`，内边距在子元素上），
  而原 README 只有设计论证、没有用法。→ 补 `## 用法`（含"直接放内容会贴边"的说明）。
- **`.card` 是 flex column ⇒ 行内小元素被拉伸**（实测状态标签从 54px 拉到 355px）。
  → 在 card README 写明原因与两种解法。
- **`page.css` 没有 exports 入口**：`import 'agentcss/page.css'` 报
  `ERR_PACKAGE_PATH_NOT_EXPORTED`，只能写 `agentcss/dist/01-tokens/page.css`，
  而它是所有组件的依赖。→ `exports` 补 `"./page.css"`。

另：**README 补「组件一览」**（33 个，按 primitives / patterns / recipes / assets 分组，
含根类名与用途）。此前用户只能翻目录才知道有什么。

> 这四条都不是"功能坏了"，是**信息没到位**。判据能保证"结构对了不会坏"，
> 保证不了"用户知道结构是什么"。

### Fixed · 主入口从未进过 tarball（外部审计第 1、3 条）

`exports["."].default` 指向 `./index.html`，而 `files` 白名单里没有它。
三个盲点**同时**假绿，于是这件事活了 11 个版本。

- `package.json` 的 `files` 补 `index.html`。实测证据：修复前 `npm pack`
  出 **269 个文件、`index.html` 0 个**，而 `pack-smoke` 照常打
  「OK exports 的每个入口都真实存在」。
- **新增门禁 `pack-closure`（fast 层，约 1.5 秒）**：拿
  `npm pack --dry-run --json` 的**权威清单**，递归判定 `exports` 的每一种形态
  （字符串 / 条件对象 / 嵌套条件 / 数组回退链 / 通配），外加随包 HTML 的本地
  引用、文档里给使用者的 `node_modules/<包名>/…` 路径。
  外部审计第 3 条要的正是这一项。
- `pack-smoke` 第 4 步改调 `pack-closure --dir`，判**真装完之后**的树；
  原先自己那份 exports 判定删掉 —— E31：同一判定写两遍必然漂移。
- `release-gate` [7] 明确写出"本节只判仓库内存在，包内清单由 pack-closure 判"；
  `_walk_targets` 改成递归（原来只认条件对象第一层的字符串，
  嵌套条件与数组回退链被静默漏掉 —— 同一个"判据只认一种形态"的病）。
- `a11y-scan` 增加假绿守卫：清单里有 N 页、**成功加载 0 页**时判失败，
  不再按"零违规"返回成功。
- 判据自检 11 条，含"注释里的 `<script src>` 不算引用"、
  "目标目录只含子目录也算非空"这两个真踩过的坑。

## [0.9.0] - 2026-10-17

### Added
- **`eol-gate.py`：行尾门禁（D4 的防守，不只是搬运）**。
  D4 当时做的是"把现有 CRLF 转成 LF"，**没有堵住生成器会翻回去** ——
  实测复发三次：`theme-sync` 写 tokens.css、`make-tiersnippet` 写 tierA、
  `shot-baseline` 写 `_stamp.json`，根因都是 `open(..., "w")` 在 Windows 上
  默认把换行写成 CRLF。
  
  判据两条：`git ls-files --eol` 的**索引侧**与**工作区侧**都不得是
  `crlf` / `mixed`（二进制 `-text` 与空文件 `none` 不计）。
  零视野、git 不可用一律 **fail-closed**。
  
  反向控制**不依赖"仓库里恰好有个坏文件"**（E50 记过：那种前提会随仓库
  状态漂移）—— 用伪造的 `--eol` 输出测 9 种情况（索引侧脏／只有工作区脏／
  mixed／二进制／空文件／混在正常文件里／带 attributes／多空格对齐／不可解析）。

- **颜色令牌分两层（D5）+ `layer-tokens.py` 结构门禁**。`:root` 里 30 个颜色字面量
  搬进 L1 区块（`--raw-paper: #f6f7f8;`），语义令牌改成 `var(--raw-paper)`；
  **暗色段只覆盖 L1** —— 语义层是引用会自然跟随 ⇒「暗色段漏写某个语义令牌」
  在结构上不可能发生。
  
  L1 **不进对外契约**：`ai/tokens.json`、`ai/tokens.tree.json`、`tierA-tokens.css`
  全部在导出前解析成字面值 ⇒ 三个产物**与分层前逐字节相同**（`git diff` 为空）。
  
  新门禁五条判据：`:root` 里不许再出现「语义名 = 颜色字面量」／L1 必须被引用／
  引用的 L1 必须存在／暗色段只许覆盖 L1／L1 与 L2 必须 1:1。反向控制 5 条全过。

- **`_css.mask_comments()`**：把注释替换成**等长空白**（保留换行），偏移量与原文一致。
  定位 CSS 结构前必须先遮蔽 —— `strip_comments` 会改长度，之后所有下标都错位；
  而不遮蔽就会命中注释里的示例（见 Fixed 第一条）。

- **`visual-dark`：暗色视觉回归**。此前 `visual` 34 页逐像素**只拍浅色** ——
  暗色下"整页看不清 / 某块浮层糊掉"这类回归**没有任何门禁能抓**
  （`token-resolved` 覆盖的是令牌解析值，覆盖不到阴影叠加、渐变、伪元素、
  图片资源在暗色下的实际观感）。现在两套基线并列，暗色走 `--scheme dark`。
  ⚠️ 截图时**两条暗色路径一起设**：`emulateMediaFeatures(prefers-color-scheme: dark)`
  走 `@media` 那段，`data-theme="dark"` 走 `[data-theme]` 那段 ——
  它们是两份代码，只设一个等于只测一半。
  反向控制：把暗色 `--paper` 由 `#14171A` 改到 `#2F353C` ⇒ 暗色 34 页全红、浅色仍 34/34 绿。
- 视觉门禁的解释器选择改为「`$PY` 没装 Pillow 时可用 `PY_PIL=<解释器>` 指定」，
  并在输出里**写明**是哪个解释器在跑 —— 否则"这道门禁跳过了"只能靠猜。

- **`05-audit/token-resolved-gate.js` —— 暗色的「解析值」门禁**（W19）。
  此前明暗有四道判据（`theme-sync` 比文本、`theme-css` 比渲染但只探 2 个令牌、
  `token-tree` 比声明文本），仍漏一类：
  **声明合法、两条路径文本一致，但浏览器根本没让它生效。**
  本库实测撞过两次（`--lift-*` 被未闭合注释吞掉；裸声明写在 `@media { }` 体内被丢弃
  ⇒ 暗色静默回落浅色）。门禁取 107 个令牌 × 4 种明暗组合的 `getComputedStyle` 结果，
  判五条：暗色两条路径等价 / 浅色两条路径等价 / **声明即生效** / 无空值 / 与基线逐条一致。
  4 条反向控制，其中「声明全在但两条路径都不生效」那条刻意**不能**靠删声明来模拟 ——
  那会让判据的输入集合变空，不红只是因为没东西可查。

- **`10-review/webview/capability-probe.html` —— 真机能力探针**（W10 / W12）。
  自包含单文件（不引本库 CSS、不引外部资源）：拷到手机上直接打开就能用。
  15 项能力**全部来自源码实际用法**（`:has()` / `clamp()` / `popover` / `flex gap` …），
  其中 4 项是**行为实测**而不是 `CSS.supports()` 的声明式回答 ——
  `@layer` 用"塞一张样式表看 CSSOM 里还剩几条规则 + 层内颜色是否真的应用"来判。
  结果以 JSON 输出，直接贴进 `docs/LAYER-BASELINE.md`。

- **`docs/LAYER-BASELINE.md`** —— 切 `@layer` 之前的基线落档处。
  含测试方法（三条路径）、判定规则（"每一台都 15/15 才能无条件切"）、
  以及一张 8 列记录表。**当前 0 行数据 —— 状态是 UNVERIFIED，不是通过。**
  刻意不写任何引擎版本号：没实测过的版本号会被下一个人当成事实引用。

- **`05-audit/webview-probe-gate.py`** —— 探针与源码用法的**双向**漂移门禁。
  库新增 `:has()` 而探针没加 ⇒ 红（"基线全绿"覆盖不到它）；
  探针测了库里已不用的能力 ⇒ 也红（每台真机都填不满，人就会开始挑着填）。
  另查：探针必须自包含、基线表不许有 `TBD` / `?` 这类占位符、
  标 `VERIFIED` 的行必须带**完整 UA**（"iPhone 15"不是 UA，别人复核不了）。

- **`05-audit/webview-probe-check.js`** —— 探针页在 Chromium 里真跑一次。
  静态判据只能证明"清单写全了"，证明不了探测函数没写坏；
  探测器集体失灵时静态判据会全绿，而每台真机都会得到"全不支持"。
  反向控制：把所有 `supports()` 改成恒 `false` ⇒ 5 秒内被抓。

- **`benchmark/records.js` + `benchmark/models/reference.json`** —— 跑批记录校验（W21）。
  记录 v2 格式（`schemaVersion` / `modelVersion` / `recordedAt` / `attemptsPerTask` /
  `attempt` 编号），八条判据。参考记录由 `--write-reference` 从 TASKS 生成，
  `--check-records` 要求它 **10/10** —— 它验的是"记录 → 评分"这条管线本身。

- **`mutation-leak-gate.py`** —— 变异串泄漏检测。
  反向控制的机制是「原地改写源码 → 跑门禁 → 还原」，
  中断时源码会留在被变异的状态，而**没有任何报错**、门禁照样绿、
  下一次 `git add -A` 就提交了。这道门禁每轮核对一遍。
  配 3 条反向控制（会红 / 不误报）。

- **`purge-css.js` + `purge-css-selftest.js`** —— 「按用到生成」出口。
  扫页面 DOM，只输出命中的 CSS 规则。只删**确定未命中**的；
  `unknown`（querySelector 抛错）/ `dynamic`（伪类）/ `@keyframes` 一律保留。

- **`09-assets` 进了 `dist` 构建** —— `build-dist.py` 的 `SRC_DIRS` 漏了它，
  四支资产 CSS 从来没有过产物，于是 `exports` 的 `./assets/*` 只能指向
  带 64% 注释的源码目录。现在 min/stripped 各 39 支（原 35）。


- `rewrite-residue-gate.py`：抓「批量替换脚本留下的拼接痕迹」
  （`REPO + REPO +` / `X + 'a' + 'b'` 这类只可能来自坏正则的写法），带反向控制。
- `SECURITY.md` 与 `CONTRIBUTING.md`。

### Fixed
- **`shot-baseline.py` 写 `_stamp.json` 用 CRLF**（D4 第三次复发）。
  截图基线录制器的三处 `io.open(..., "w")` 都没指定 `newline`，
  `_stamp.json` 因此带 CRLF 进了库。已修，并把该文件转回 LF。
  根本防止见 Added 里的 `eol-gate.py`。

- **`theme-sync.py` 定位到了注释里举的 `@media` 例子 ⇒ 生成 0 个令牌却判"一致"**。
  `RE_MEDIA_DARK` 命中注释里那段（讲"为什么不用 `light-dark()`"的示例），
  再靠 `[^{]*` 吃到后面一个**空规则块** ⇒ `[data-theme="dark"]` 被生成成空块，
  而 `--check` 比对"两段一致"，两边都是空 ⇒ **0 == 0 通过**。
  已改为先 `mask_comments()` 再定位（5 处）。这类"输入集合塌缩成空集"的假绿
  比直接报错难发现得多 —— 判据里凡是"两个集合必须一致"的，都得同时断言集合非空。

- **`token-tree-gate` 的 ⑤b 读的是 CSSOM 规则文本，不是解析值**。
  分层后 CSSOM 里 `--paper` 就是 `var(--raw-paper)`（自定义属性保留原始 token 流），
  与导出的 `#f6f7f8` 永远对不上。
  探针新增 `resolvedLight` / `resolvedDark`（`getComputedStyle` 会真的做替换），
  ⑤b 改用它；导出值是 `var()` 的别名令牌（`--popover-p: var(--sp-3)`）跳过值比对 ——
  别名关系由 ②③ 与类型判据负责。

- **`contrast.py` 暗色模式只读 `@media` 之后那一段**。分层后暗色段只有 L1，
  语义令牌（`--paper`）全被报"缺" ⇒ 4 组对比度**静默漏测**。
  改成按 **CSS 层叠语义**取全文（后出现的覆盖前面出现的）。

- **`tierA-tokens.css` 里全是"看不见的空行"**。`_strip_comments` 把注释替换成
  等长空格（为了保下标），生成器把那些行原样写出去了 ⇒ 17.6 KB 里绝大部分是空白。
  现在丢掉"纯空白但非空"的残行并折叠连续空行：**17,664 → 4,971 字节（−72%）**，
  令牌数不变（浅色 99 + 暗色 30）。

- **两个生成器写文件默认 CRLF**（`theme-sync` / `make-tiersnippet`）。
  D4 已经把全库统一成 LF，而生成器每跑一次就翻回 CRLF —— 两道工序互相拆台。
  已全部显式 `newline='
'`。

- **探针页的「复制结果」在手机上必然失败** —— 它只用 `navigator.clipboard`，
  而那个 API **只在安全上下文存在**（https / localhost / file://）。
  手机访问 `http://<内网地址>:端口` 时它是 `undefined` ⇒ 按钮直接弹"复制失败"。
  交付前的验证若只用 `file://` 与 `127.0.0.1` —— **两个都是安全上下文** ——
  就测不出这个问题。
  现在：主路径改成**同源 POST「发送到电脑」**（不碰剪贴板、不依赖安全上下文），
  剪贴板降为备用并补 `document.execCommand('copy')` 兜底；
  前两级都失败时用 `Range` **替用户全选**文本 —— 否则"长按复制"只会选中一个词，
  那句提示等于没说。

- **`--record <名字>` 指向不存在的文件时只 WARN 就 RC=0** ——
  等于"声称跑了批，其实没跑"。现在 RC=2，并明说这是 UNVERIFIED。
- **空记录算出"通过率 0/0"仍 RC=0** —— `runs || []` 的后果。现在判据 ③ 直接判红。
- **模型的坏补丁会让整份跑批崩掉** —— 给 T03 喂空 `ops`，`expect()` 读
  `nodes.b.children` 抛 `TypeError`。`patch.apply` 与 `expect` 已包 try/catch，
  异常计为"这次没过"（外部输入必须容忍乱写）。
- **`selftest-all.py` 只扫 `.py`** —— JS 门禁的自检从来没被它发现过。
  改成按扩展名认解释器；判据落在**调用点**（`argv.indexOf('--selftest')`），
  不是文档里出现过这个词就算。26 → 37 个自检。
- **`cascade-layer-gate` 的「切层必须有基线档」只判文件存在** ——
  基线文档一被创建就变绿，而里面一行实测都没有。
  已收紧成"至少一行 `VERIFIED`"，并把自检的前提改成**显式注入**而不是读磁盘。
- **`benchmark` 三条门禁被误判成 component 层**（命令含 `node` 就判组件层）
  —— 快跑时全被跳过。它们是纯 Node，已标 `@static`。

### Changed
- **`dist/` 的 CSS 只交付一份，且内容是压缩版**（D1）。
  此前 `dist/` 同时产出 `x.css`（去注释）与 `x.min.css`（压缩），而源码目录也在包里
  ⇒ 同一批 CSS 在包内出现**三次**（未压缩 564.4 kB，占解包 19.3%）。
  现在 `dist/x.css` **就是压缩版**，`x.min.css` 不再产出。
  - 路径不变：`import '…/button.css'` 照旧可用
  - 写死 `…/button.min.css` 的地方，去掉 `.min` 即可
  - 要可读版仍走 `./src/*`（源码，注释齐全）

  ⚠️ **收益有两个口径，差 24 倍，如实写在这里**：
  **解包** 632 → 427 KB（−205 KB，−32%）；**tarball** 650.3 → 641.8 KB（−8.5 KB，−1.3%）。
  原因是 tar.gz 是单一压缩流，两份近乎相同的 CSS 会被高效压掉。
  此前"占解包 19.3%"的说法没错，但它**不等于**下载体积能省 19%。

  验收：`dist-parity` 39 个产物与源码 CSSOM 逐条一致；
  明暗两套视觉回归 34 / 34 全一致（压缩后**连像素都没变**）；
  `pack-smoke` 从 tarball 实装、`exports` 每个入口都真实存在；
  暗色对比度 1237 个文字元素 0 个不足。

- 门禁 **143 → 150 道**（`token-resolved` / `webview-probe` / `webview-probe-run` /
  `benchmark-records` / `benchmark-records-rev` / `dist-js-parity-rev` / `visual-dark`）。
- `benchmark/results/` 不入库：`models/` 是证据，`results/` 是它的重算产物。
- **`docs/LAYER-BASELINE.md` 已有 5 行真机数据，结论是"不能无条件切层"**：
  iOS Safari 15/15 · iOS 微信 15/15 · iOS 企微 15/15 · Android 微信 XWEB 14/15 ·
  **Android 百度浏览器 11/15 —— 缺 `@layer`（Chromium 97）**。
  `@layer` 不支持时**整层规则会被丢弃**（不是"层序不对"，是"那一层的样式没了"），
  ⇒ 只能 `@supports at-rule(@layer)` 双写，或者不切。
  ⚠️ 基线表只回答"支不支持"，不替产品回答"值不值得为它放弃切层"。
- 基线判据被数据纠正过一次：原来把"缺任何一项库在用的能力"都算成不能切层，
  于是微信缺一个 `scrollbar-width` 就会被判死 —— 而那个缺失与层叠毫无关系。
  现拆成「阻塞切层（只认 `@layer` 本身）」与「不阻塞但需逐条判定有无回退」。
- **修正一处探针的误映射**：CAPS 表原来写 `("popover", "Popover API")`，
  而 `popover` 在源码里命中的全是**自研类名 `.popover`**（配 `data-open`），
  不是原生 Popover API —— 实测 grep `showPopover(` / `popover=` / `[popover]` 全无命中。
  ⇒ 该项与"库能不能用"无关，已从 CAPS 移到 ALLOW 并写明理由。
- 探针页的「发送到电脑」加了 `navigator.sendBeacon` 兼容通道 ——
  部分内置 WebView 对 `fetch` 有额外限制，`sendBeacon` 走另一条投递路径。


---

- **`git tag` 纪律**：每个版本打 **annotated tag**，并由 `release-gate`
  的 `[10] git tag 锚点` 判据守着（核对 tag 指向的提交里 `VERSION` 就是那个版本 ——
  只查"tag 存在"的话，给任意提交打个 tag 也能过）。
  实测：本库此前 **0 个 tag**，`v0.8.8` 是补打的，锚点取 `cf385fe`
  （`git log -S'"version": "0.8.8"' -- package.json` 的唯一命中）。
  `v0.8.8` 之前的版本**不补打**：那些提交不在可达历史里（历史被 squash 过），
  按日期猜锚点会造出**假锚点**，比没有锚点更糟。

- **`_changelog.py`** —— CHANGELOG 版本标题的**唯一解析器**。
  此前 `bump-version.py` 与 `doc-facts-gate.py` 各写了一份正则（E31：
  同一个判定写两遍必然漂移），而它们**确实漂了**：见下面 `Fixed` 的第一条。

- **`tag-balance.py` 与 `wiring-check.py` 接进门禁**。
  两者此前是**零引用的孤儿**（外部审计 P1-8）—— 按本库自己的话
  「代码说自己会检查，但没有任何门禁跑它」不算门禁。
  · `tag-balance`：HTML 标签配平。接进来当场抓到上面那 3 个真问题。
  · `wiring-check`：属性用了、配套的类名/脚本引了吗、引的文件真的在吗。

- **仓库治理面**：`.github/CODEOWNERS`、`PULL_REQUEST_TEMPLATE.md`、
  `ISSUE_TEMPLATE/`（bug / feature）、根级 `CODE_OF_CONDUCT.md`、
  `.gitattributes`（文本统一 LF）。
  ⇒ `.gitattributes` 的理由：本库大量判据做**字节比对**
  （dist-parity 比 CSSOM、pack-smoke 比 tarball、visual 比截图），
  而 Windows 上 `core.autocrlf=true` 会让同一份内容在磁盘是 CRLF、索引是 LF
  ⇒ 门禁报的"不一致"可能纯粹来自行尾。


### Changed
- **包体 −29.8%**：`09-assets/model-viewer/vendor/`（589.3 kB 的 `three.min.js`
  等第三方整包）与 `models/*.glb` 不再进包。
  该组件 README 自己就写着「**不把 three.js 打包成本库依赖**…
  three.js 本身由主项目负责」——之前与自述冲突。
  实测 tarball 899.1 → 631.3 kB、unpacked 2917.0 → 2015.1 kB。

- **`css-imports` 与 `dead-class` 从「只报告」升为真门禁**。
  两者此前挂在 `run_report` 下 ⇒ **永远 PASS**（退出码恒为 0），
  而 `css-imports` 抓到过真问题（某页用 `.btn--primary` 却没引
  `button.css` ⇒ 暗色下 **2.45:1**，实测值）。一道"永远 PASS"的门禁等于没有门禁。
  升级前提是误报降到 0：
  - `css-imports`：新增判据「本页内联 `<style>` 里自己定义的 class
    不算缺引用」⇒ 实测误报 2 → **0**（36 页）
  - `dead-class`：新增判据「README 类名表里出现过的 class
    是已文档化的能力，不是死类」⇒ 实测真死 **0** 个

- **`doc-facts-gate` 新增「源码体积 / 注释占比」判据** + 零文件守卫。
  同一件事有两个相差 11.7 个百分点的口径（字节 64.3% vs 字符 52.6%），
  现在输出里写明是**字节口径**。

- **`dist-cost-gate` 里两处硬编码的 `64%` 改为实算**。


- **`exports` 默认指向去注释后的产物**。原来 `import 'agentcss/tokens.css'`
  拿到的是源码版（39.6 KB，其中 31.6 KB 是注释）⇒ 打包工具会把这些字节原样传下去。
  现在默认给 `dist/` 版（8.0 KB），源码版走 `agentcss/src/*`。
- **`exports` 补上 `"."` 与 types 条件**。已用真实 `tsc`（`moduleResolution: nodenext`）
  实测：补之前 `import type {} from 'agentcss'` 报 TS2307 找不到模块，
  补之后通过。
- **CI 的「静态门禁」不再手挑清单**，改为调用 `MODE=fast bash 05-audit/check-all.sh`。
  原来那里手挑了 10 道，而 check-all.sh 注册了 135 道
  ⇒ 上一轮修好的 7 道假绿门禁与新增的 `rewrite-residue-gate` **在 CI 上一道都没跑过**。

- **`MODE=component` 真正实现了**。它此前**只写在文档里**、
  代码里没有任何地方读它 ⇒ 实际等价于 `full`（"文档说做了、实际没接"）。
  三个分层现在是：`fast` 只跑静态层 / `component` 只跑组件层 / `full` 全量。

- **分层判定改成三级**，不再只看命令文本：
  ① 命令行标记 `@component` / `@static`（同一个脚本分两种层时用）
  ② 命令文本含 `node` / `puppeteer` / `playwright` / `with-server`
  ③ **脚本自己声明**：文件头有 `# LAYER: component`
  理由：原来只有 ② ⇒ 两个重型门禁漏网 —— `beh-reverse`（`bash …`
  但内部起浏览器）与 `pack-smoke`（`bash …` 但内部跑 `npm pack` + 真装一次）
  的命令文本里都没有 `node` ⇒ `MODE=fast` 照样跑它们（各几十秒，"秒级档"名不副实）。
  反之 `accent-gate` / `selftest` 需要 `:8000` 却因为文本里没有 `node`
  被判成静态层 ⇒ fast（纯静态、不起服务）里一路 FAIL（实测）。

- **CHANGELOG 改成 Keep a Changelog 的标准形状**：
  版本标题从自创的（破折号连接）改成 Keep a Changelog 的方括号形式
  `[版本号] - YYYY-MM-DD`；
  去掉重复的第二个 H1（`# 更新日志`）；`[Unreleased]` 段的小节归并去重；
  版本段内部的 2 个 H2 降级为 H3（其中 `0.4.0 的第二部分：…` 曾被解析器
  **误认成版本条目**）。由 `release-gate` 的 `[11] CHANGELOG 结构` 判据守着。


### Fixed
- **反向控制的变异串泄漏进了正式源码** ——
  `03-patterns/overlay/overlay.js` 里 `unlockScroll()` 的
  `removeProperty('--overlay-scrollbar-width')` 被换成了 `void 0;`
  （那正是 `overlay-host-reverse.py` 里 MUTANTS[3] 的变异串）。
  ⇒ 弹层关闭后 `<html>` 上残留 `--overlay-scrollbar-width`，
  宿主写成 `right: var(--overlay-scrollbar-width, 0px)` 的 `position: fixed`
  元素会**首次开弹层后永久偏移一个滚动条宽度**，不复位、不报错。
  ⇒ 已修，并新增 `mutation-leak-gate.py` 防止复发（见 Added）。

- **`tokens.css` 有一条注释没闭合**（第 288 行开、294 行才闭）
  ⇒ `--lift-sm/md/lg` 三条令牌与它后面 60 多行注释被浏览器整段当注释吃掉。


- **`doc-facts-gate --selftest`**：新增的零文件守卫在 selftest 的 fixture
  环境（故意不建 `.css`）里误报 ⇒ 两条反向控制失败。
  ⇒ 加 `FL_SELFTEST` 让路并在 `finally` 清掉。
  **教训：新增判据后必须跑一次 `--selftest`。**

- **`dead-class-gate` 的参数解析**：原来读 `sys.argv[1]` 当路径，
  而 `--selftest` / `--strict` 恰好在那个位置 ⇒ `os.path.abspath('--selftest')`
  ⇒ root 指向不存在的目录 ⇒ **什么都没扫到 ⇒ 判「没有真死类」**。
  这类"参数解析 bug 伪装成判据失效"也会伪装成假绿。

- **`release-gate` 的 `files` 判据**原来没区分**包含项**与**排除项**，
  会把 `!path` 也算进"必须存在"⇒ 惩罚一个正确的排除项。
  现在排除项检查的是「它指向的东西确实存在」（否则这条排除毫无意义）。

  本次补上闭合符，并给 `token-parse-gate` 加判据 A'
  （判据 A 只查「孤立的 `*/`」，查不出「未闭合的 `/*`」—— 已实测确认它对原文件不报）。

- **3 个 demo 的 HTML 标签不配平**（`<main>` 被写成了 `</div>` 闭合、
  `form-validation` 的 `<main class="wrap">">` 多出一个 `">` 会当文本渲染出来、
  `content` 的 `<main>` 根本没闭合）。
  浏览器会**自动纠正**，所以页面"看起来正常"、不留痕迹 ——
  axe 与静态类名门禁都抓不到，只有标签配平能。
  ⚠️ 这是接进 `tag-balance` 那道门禁之后当场抓到的。

- **反向控制在被中断时会留下污染**（P0-1 的根本解法）：
  `overlay-host-reverse.py` / `combobox-instance-reverse.py` 在 `finally` 里
  还原源码，但进程被杀时来不及跑 ⇒ 源码留在**被变异的状态**。
  ⇒ 新增**就地还原校验**：写完立刻比对 sha256，不一致就当场喊 + 再写一次 +
  判失败（用 sha256 而不是比长度：变异串与原串**可能等长**，那时长度校验完全失效）。

- **`bump-version.py` 读不到 CHANGELOG 的版本号**（改格式后暴露）：
  它的老正则 `^##\s+(\d+\.\d+\.\d+)` 只认自创格式，改格式后**一个都匹配不上**
  ⇒ 往下扫到了正文里的 `0.4.0 的第二部分：…` ⇒ 读出「CHANGELOG = 0.4.0」
  与 `package.json` 的 0.8.8 不符 ⇒ `version-sync` 红。
  ⇒ 改用共享解析器（并修掉"正文 H2 被当版本标题"这个一直存在的洞）。
  同类问题还波及：
  · `doc-facts-gate` 的 F5（版本条目必须带日期）失效
  · `doc-facts-gate` 的 `version_at()` 恒返回 None ⇒
    整段 CHANGELOG 检查**静默空转**（判据还在跑，什么都没查）

- **`check-all.sh` 的结论行打在中段**：`全部通过。` / `N 道门禁失败。`
  原本在脚本中段，而它后面还有约 20 道门禁 ⇒ 日志里会先打「全部通过。」
  **再接着出现 FAIL 行** —— 读到的人不会往下看。
  ⇒ 结论与「本轮：执行 N · 跳过 M」一起移到 `exit $fail` 之前。

- **`check-all.sh` 的跳过计数漏算**：`MODE=fast` 的汇总写「执行 125 道」，
  而实际是 142 道（68 PASS + 2 FAIL + 72 SKIP）。原因：跳过分两种来源
  （分层跳过 / 环境缺失），计数只加在其中一处。
  ⇒ 计数移进 `skip()`，一处覆盖两种。

- **`tag-balance.py` 的两个洞**（接进门禁前先修的）：
  ① 报的行号是**"剥离后文本"的坐标**（它把 script/style/注释挖掉时把换行也吃了）
     ⇒ 报「期望 `</main>`（开在 L15）」，而 L15 是 CSS 规则 ⇒ 人定位不到。
  ② **剥注释与挖空的顺序反了** ⇒ 注释里那句
     `<!-- 这里**没有** <script src="three.min.js"> … -->` 被当成真的 `<script>` 开始，
     非贪婪匹配到**几十行之后**的真 `</script>` ⇒ 中间的真实标签被整体挖掉 ⇒
     报出指向错误位置的**假红**（`model-viewer` 就是这么被误报的）。

- **`wiring-check.py` 的两个洞**：
  ① 扫描范围是 `**/*.html` ⇒ 把 `node_modules/` 里的第三方页面也扫进来，
     报出一堆 `/assets/index-xxx.js 引用的文件不存在`（那是别人包的产物）⇒ 假红淹没真问题；
  ② 属性提取用全文本正则 ⇒ 把 `<code>&lt;script src="…"&gt;</code>` 这种
     **转义示例**当成真引用 ⇒ 报「引用的文件不存在: echarts.min.js」
     （那个文件本来就不该存在 —— 示例说的是"主项目自己引"）。
     ⇒ 改成只在**真标签**内部取属性。

- **`doc-facts-gate` 的门禁数判据抓不到一种写法**：它只认 `N 道门禁`，
  而 `CONTRIBUTING.md` 写的是「全量门禁：135 道」⇒ **那处数字一直过期而门禁看不见**。
  ⇒ 补 `门禁[：:]\s*(\d+)\s*道` 模式。
  同时把该文件里的数字从**代码块内**挪到正文（代码块被判据豁免，
  ⇒ 写在块里等于没人守）。

- **`release-gate` 的 tag 判据会把「工具坏了」报成「事实不满足」**：
  第一版 `_git()` 把异常吞成 `''`，而 `subprocess` **没 import**
  ⇒ 判据说「没有 v0.8.8 这个 tag」，而 tag 明明在。
  ⇒ 改成区分「git 不可用（判据视野已空，报红并说明）」与「tag 真的不存在」。


### Security

- `SECURITY.md` 的「支持的版本」一节此前写着「还没有 git tag」
  ⇒ 与事实不符，已改；并补上 tag 锚点的口径与不补打历史版本的理由。

## [0.8.8] - 2026-10-14

### ① 给核加「分级 Esc」能力 ⇒ combobox 收编，manual 只剩 2 条

**问题**：combobox 的 Esc 是**三级的**（① 关列表 ② 清输入 ③ 放弃），
而核的 `onKey` 是「无条件 `preventDefault + stopPropagation`，再调 `onDismiss`」
⇒ 组件**无法表达"这次我没关"**。上一版我因此判定"不收编"。

**改动**：给核加**返回值语义** —— `onDismiss` 返回 `false` ⇒
核**不干预**默认行为（不抢 `preventDefault`、不 `stopPropagation`），
于是 Esc 能继续传给外层浮层。

```js
onDismiss: function (ev, reason) {
  if (reason === 'outside') { close(); return true; }
  if (!list.hidden) { close(); return true; }        /* ① 关列表 */
  if (input.value) { input.value = ''; paintList(); return true; }  /* ② 清输入 */
  return false;                        /* ③ 放弃 ⇒ 核不干预 */
}
```

**向后兼容已验证**：现有组件的 `onDismiss` 都**没有返回值**（`undefined`），
`undefined !== false` ⇒ 行为完全不变（单测里钉住了这一条）。

反向控制：把返回值判断去掉（恢复旧行为）⇒ **2 条单测立刻变红**。
契约门禁「Esc 先关列表再清输入」实测通过。

### ② 发布自动化：`bump-version.py`

版本号出现在**四处**（VERSION / package.json / package-lock ×2 / CHANGELOG），
`release-gate.py` 盯着它们一致 ⇒ 手改就是在破坏本库"我说什么就是什么"的卖点。

```
python3 05-audit/bump-version.py 0.8.9      # 改四处 + 建 CHANGELOG 骨架
python3 05-audit/bump-version.py --check    # 只查一致（已接进门禁）
```

**它的自检不是"跑完不报错"**：改完会**读回四处逐个比对**，
不一致就指出**是哪一处**，再让 `release-gate.py` 自己核一遍。

反向控制：故意把 `package-lock` 根包版本改旧 ⇒ `--check` 精确点名那一处。

### 收编后的数字

```
core 16（was 15） · manual 2（was 3） · gap 2 · n/a 56
stable 29（was 28） · beta 4（was 5）
```

剩下 2 条 manual 是**明确不该收**的：`drawer` / `overlay(dialog)` 是模态弹层，
点外部**不该关闭**；核天然处理 outside ⇒ 收编等于引入错误行为。

---

## [0.8.7] - 2026-10-14

### 🔴 给5 个微行为核补单元测试（补全库最大的一块质量缺口）

此前 5 个核共 **551 行**（dismissable 118 / roving 152 / typeahead 124 /
emit 76 / focus-return 81），**一条单测都没有** —— 逻辑正确性只能靠
浏览器门禁间接推断。现补 **47 条单测 + 一个 60 行的极小 DOM 桩**。

```
before:  115 行单测 / 只覆盖 date-range 一个组件
after:   47 +7 条单测 / 5 个核全覆盖 · 跑 0.7 秒
```

**为什么自己写 DOM 桩而不用 jsdom**：本库卖点之一是「零运行时依赖」，
5 个核真正用到的 DOM API 只有 11 个 ⇒ 60 行手写桩足够。
桩的**能力边界已写在文件头**：不冒泡、不支持捕获阶段 ⇒
「Esc 只关最内层」这类仍必须由浏览器门禁证明，不越界下结论。

**⭐ 三条反向控制证明这些测试有鉴别力**（不是装饰品）：

| 故意破坏 | 被抓 |
|---|---|
| `focus-return` restore 后不清空记忆 | 1 条红 |
| `dismissable` Esc 不再 stopPropagation | 1 条红 |
| `roving` 的循环导航失效 | 2 条红 |

### 🔴 这份契约文件写错过的地方

**第一版测试是照想象写的**，凭空捏造了 API：
`flEmitOn()`（emit 根本没这个）、`t.key('a')`（真名 `type()`）、
`r.key({...})`（真名 `step(i,d)` / `rove(元素)`）⇒ 43 条里 21 条假失败。

更糟的是**用正则批量打补丁会越修越少**（实测 43→22→16→14）：
批量改代码的同时会引入新错误。**停下来实测真实行为才查清。**

⇒ 纪律：
1. **测任何东西之前先读它的真实签名**（`sed -n '/^var flX/,/^  function/p'`）
2. 批量正则改测试代码是**高危**的—— 改完必须先看数量变化是否符合预期
3. 测试失败时**先核对调用姿势**，而不是先怀疑被测代码

顺带记两个由实测才发现的真实契约（此前无人写过）：
- `roving` 的 `axis` **默认 'x'** ⇒ 默认配置下 ArrowDown/Up **不响应**
- `typeahead.destroy()` **只停定时器**，不阻止 `type()`（核里没有"已销毁"标志）

---

## [0.8.6] - 2026-10-14

### 行为债收编：manual 9 → 3，`tooltip` / `select` 升 stable

`behaviors.json` 的 budget 棘轮是「只能降不能升」，本轮把 4 条 manual 收进微行为核：

| 组件 | 收编内容 |
|---|---|
| `tooltip` | dismissable + focus-return |
| `select` | focus-return + dismissable |
| `dropdown` | focus-return |
| `overlay` | focus-return —— **顺带修掉一个真 bug** |

### 🔴 收编顺带修掉的真 bug（E38）

`overlay` 的 dialog 关闭时**焦点从来没还过**，而门禁「关闭后焦点归位」一直显示 OK：

```js
if (focusIsMine && myTrigger && document.contains(myTrigger)) { … }
//  ↑ focusIsMine 在这个文件里根本不存在 ⇒ 条件恒假 ⇒ 永不执行
```

JS 没有编译期检查，拼错的变量名静默为 `undefined`。门禁那条判据量的是
「关掉后焦点在不在触发器」——它**本该红**，实际绿是因为那条路径压根没跑到。
反向控制确认判据有牙：去掉 `restore()` 后门禁确实报红（焦点停在 BODY）。

### 🔴 剩下的 3 条 manual：**决定不收**，并写明理由

| 组件 | 不收的理由 |
|---|---|
| `combobox` | Esc 是**两级**的（先关列表、再清输入），核的 `escOn` 表达不了；且它用 `root.contains` 判定外部，本来就是正确写法 ⇒ 收编收益为 0 |
| `drawer` | 模态弹层，只需 Esc；要核支持"忽略 outside"得**改核**而不是接线 |
| `overlay` | dialog 是模态，**点外部不该关闭**；核天然处理 outside ⇒ 收编等于引入错误行为 |

⇒ **「收编率」不是 KPI，行为正确才是**。

### 收编后的数字

```
core 15（was 9） · manual 3（was 9） · gap 2 · n/a 56
stable 28（was 26） · beta 5（was 7）
```

---

## [0.8.5] - 2026-10-14

### 🔴 列头的单位写法跟着学科规范改（用户指出）

**问题**：单位是「列名 + 小一号灰字」裸写，且三个分组表头三种写法
（`室温（25 °C）` 全角括号 / `时效 100 °C` 无括号 / 窄屏被折行），
看起来累 —— 每列的起点都不同，竖着读数列时视线反复横跳。

**依据**（不是"我觉得"，五处权威口径一致）：

| 来源 | 要求 |
|---|---|
| GB/T 7713.2-2022《学术论文编写规则》 | 「量的符号或名称/单位符号」的标准化形式 |
| CY/T 170—2019《学术出版规范 表格》 | 同上；且表身单元格内不宜带单位 |
| Science Author Guidelines | unit of measure **in parentheses** |
| IEEE Standards Style Manual 14.3.1 | provided **in parentheses** or preceded by a solidus |

**改动**
- `抗拉强度 MPa` → `抗拉强度 (MPa)`；`伸长率 %` → `伸长率 (%)`
- 单位改为**同字号**（原来小一号 ⇒ 视觉上变成"另一行的小注"，
  而规范里单位与列名同字号，只用括号区分）
- 分组表头统一成 `室温 (25 °C)` / `时效 (100 °C)` / `时效 (150 °C)`
- **组件负责加括号**，不要求调用方记得写（要求调用方做，迟早漏一处）

**新门禁 ⑨**：列头单位必须被括号包住（反向控制：去掉一处括号 ⇒ 立刻点名三个）。

顺带修了判据⑧：它比对的是**整段字符串**，改成列头写 `(万元)` 后永远判红。
⇒ 改为**剥掉括号再比对单位本身** —— 这条的本意是"两处说的是同一个单位"。

---

## [0.8.3] - 2026-10-13

补两块**基础缺口**。都是"目录里有、契约与门禁里没有"那类病 ——
与 0.8.1「根 START-HERE 漏 11 个组件」同源，这两次漏得更整层。

### ⑩ `09-assets` 整层纳入契约（29 → 33 组件）

`sparkline` / `bar` / `scientific-plot` / `model-viewer` 一个都不在契约里
⇒ **AI 入口查"这库有没有图表"，得到的答案是"没有"**。

- 新增 `asset` tier；`byTier` 统计改读 `ALL_TIERS`（原来写死三档，
  少一档 ⇒ 那一档计数恒为 0 且没人会发现）
- meta 的 `rootClass` / `purpose` 均从源码读出
  （⚠️ `scientific-plot` 的根类是 `.splot`，不是 `.scientific-plot`）

### 门禁探测修洞：`bar` 曾被记成"没有专属门禁"

原探测只认「脚本文件名以组件名开头」⇒ `bar` 拿不到 `chart-check.js`
⇒ 成熟度掉到 **alpha**，而那个脚本第 70 行明确列了 `09-assets/bar`。

新增第二种认法：脚本用 `const XXX_DIRS = [...]` 这样的**清单变量**声明覆盖谁。

> 🔴 只认清单变量，不认"文件里任何位置出现过该路径"——
> `const BAR_URL = '.../09-assets/bar/demo.html'` 这类**用到的地址**
> 会让判据永久为真、门禁被架空。
> 中间还排除掉本脚本自己（注释里正好写着这个样例，文件名又含 `contract`）。

### 人类入口 26 → 33 组件，且改为契约驱动

3 个 `recipe`（table / analysis-report / report）与 4 个 `asset` 之前一个都没有。
`ORDER` 原来手写 26 个 id、层目录写死两层 ⇒ 目录一变就漂移。
现在两者都从契约读，**契约读不到直接报错**，不静默退回旧清单。

### 新组件准入门禁加两条（已验证有牙）

| 判据 | 抓什么 |
|---|---|
| ⑨ 每个组件必须有 `README.md` | 10 个组件长期"有 demo 无 README"，合计 96 个顶层公开类无人解释 |
| ⑩ 每个组件必须在契约里登记 | 治本：抓「目录里有、契约里没有」——本轮第三次犯的同一个病 |

⑨ 只保证"不缺席"，不保证"写得好"——后者靠 review 与 `doc-facts`。

### 补齐 10 份 README

每份都是**先读源码再写、写完逐条核实**，不是按 BEM 直觉套模板。
核实过程中抓出并改掉十处我写错的，例如：
`date-range` 的标记是 `data-dr-*` 不是 `data-drange-*`；
`dropdown` 的前缀是 `dd__` 不是 `dropdown__`；
`popover` 的 API 是 `attach()` 不是 `create()`、关闭态用 `inert` 不是 `hidden`；
`pagination` 的配置全从 DOM 属性读、`create` 是单参数。

四份 `beta` 组件如实列出 `behaviorDebt`，不写得比契约更好看。

---

## [0.8.2] - 2026-10-10

审查发现**图表与表格正确性**仅 5.0/10，指控四项。
本轮逐条**先取证后修**，并新增**结果级判据**（读浏览器几何/计算值，
而不是读 CSS 文本）。新增 `04-recipes/report` 报告版式系统 v1。

### P0-1 · 柱状图声称堆叠、实际重叠覆盖（`09-assets/bar/bar.js`）

**症状**：`draw()` 在**每个系列开始时**重置 `base` 数组，且所有系列的柱都用
同一个横坐标与同一柱宽 ⇒ 多系列不是堆叠，是**后画的盖住先画的**。

**取证**（改前，真实浏览器）：三根柱的底边全在同一 y=`158.0` —— 完全重合。

**修**：`base` 提到系列循环之外；新增 `topVal`（堆叠 = 该列合计，分组 = 该列最高）；
新增 `opt.mode`（`'stack'` / `'group'`，默认 stack）；分组宽度与堆叠宽度分开算；
新增**图例**（默认 `系列数 ≥ 2 且都有名字`时出现）。
返回值新增 `mode / tops / legend`，便于被断言。

**改后实测**：24 根柱，`顶段底边 = 152.6`、`底段顶边 = 152.6`（相接，重叠 0）。

### P0-2 · 科学绘图所有系列同色（`09-assets/scientific-plot/scientific-plot.js`）

**症状**：渲染函数里 `var colorIdx = 0` **遍历中不递增** ⇒ 全部系列用 `s0`。

**修**（⚠️ 没有采用"循环末尾 `colorIdx++`"那种改法 —— 那会让**同一材料的
区间带与曲线拿到不同颜色**）：改为**逻辑系列身份**
（`s.id` → 名字 → 顺序，三级兜底），带与线**共享同一身份**，因此必然同色；
新增图例、数据层 `clipPath` 裁剪、无效点（null/NaN/≤0 对数）计数与页面明示。

**改后实测**：三组材料三种颜色 —— `rgb(27,77,143)` / `rgb(192,57,43)` /
`rgb(47,107,58)`，且**每组带与线同色**。

### P1-1 · 表格排序箭头不变 + 动态文本未转义（`04-recipes/table/`）

**症状 ①**：`.table__sort[aria-sort=…]` 只管按钮自己，而 `demo.html` 把
`aria-sort` 放在外层 `<th>` 上 ⇒ 数据已排序，箭头仍是 `↕`。
**修**：选择器改为**两条并存**（`th[aria-sort] .table__sort::after` 与
`.table__sort[aria-sort]::after`），因为两种写法都合法。
**改后实测**：点第一下箭头 `↑`、第二下 `↓`，数据顺序同步反转。

**症状 ②**：demo 用 `innerHTML` 拼动态文本。
**修**：新增 `esc()`（含 `'` → `&#39;`），全部动态文本走它；并加一节
**转义自证区**（`<b>` / `<a href>` / 事件属性三种载荷，渲染后均应为 0 个真实标签）。

### P1-2 · 缺"结果是否正确表达数据"的验证

新增**结果级判据**（不是结构级）**共 28 条**：

| 文件 | 新增 |
|---|---|
| `05-audit/chart-check.js` | +4（堆叠几何 / tops 口径 / 柱高对得上合计 / 超量程被裁）|
| `05-audit/scientific-plot-check.js` | +4（多系列可分 / 带线同色 / 图例同色 / 数据层裁剪）|
| `05-audit/table-check.js` | +3（箭头与数据同步 / 动态文本不生成 HTML / 三种预设不合并）|
| `05-audit/report-check.js` | 新建 17 条 |

全部读 `getBoundingClientRect` / `getComputedStyle`，**不读源码文本**。
并逐条做过**反向控制**（把修复前的原缺陷注入回去 ⇒ 必须变红）：

- A/B 那 11 条：**10 次注入，11 条全部变红**（RC-A1 一次覆盖 2 条），
  还原后按 SHA-256 校验字节一致 —— 已跑，10/10
- report 那 17 条：13 次注入（RC-1…RC-13），13/13
- 泄漏判据（terms）：11 条正例反例，11/11

### 同一轮顺带修的两处门禁口径

- **两道泄漏门禁各有一套词表** ⇒ 同一份内容 `leak-scan` 报「无敏感信息」、
  `outsider-audit` 报「17 处」。⇒ 词表收进 `05-audit/terms.py` **单一来源**，
  两边都 import；并把 5 处自指的任务编号改写成技术表述。
  修完：局扫 501 文件 **OK**；外人视角 17 处 → 3 处。
- **那 3 处是 `package.json` 里的仓库自指地址**（repository / homepage / bugs）。
  原判据按**文件**豁免 package.json —— 那等于给整份文件开洞。
  ⇒ 改成按**出现位置**判定（`terms.hits_outside_repo_field`）：
  账号名只在自指地址里 ⇒ 放过；出现在别的字段（如 `author.name`）⇒ **照抓**。
  反向控制 7 条全过（含"同一行既有自指链接又有裸账号名"这种混合形态）。
  ⇒ 推上去之后**再扫一遍远端**（447 个文本文件）：**零泄漏** —— 17 → 3 → **0**。
- `check-all.sh` 的 `PY` 写死成 `python` ⇒ 默认解释器没装 Pillow 时
  `visual` **永远 SKIP**（跳过不是通过，外人看不出自己少跑了一道）。
  ⇒ 改为 `PY="${PY:-python}"`，可外部指定。

### 未验证（不冒充已验）

- **CSS counter 生成的具体编号数字**（是不是 1、2、3 连着排）：
  `::before` 的 `content` 不在 DOM、也不在无障碍树，`accessibility.snapshot()`
  实测抓不到。判据降级为"counter 名与 increment 用对 + 生成框真的占了像素"，
  **具体数字列为未验证**（已写进 `04-recipes/report/README.md` 已知限制）。
- **打印效果**：只做了"不更糟"（`break-inside: avoid` 等），
  **分页 PDF / 印刷分页明确不做**，仓库里出现 `@page` 门禁即红。
- 本机默认 Python 无 Pillow ⇒ 门禁里的 `visual` 记 **SKIP**；
  用带 Pillow 的解释器另跑一次：`34 / 34 个页面观感一致`。

### 新增 · `04-recipes/report` 报告版式系统 v1

共享基础（六个可变量 + 六种字体角色 + 页面网格 + 五级间距 + 图表说明/来源脚注）
+ 三种版式：`rep--magazine` / `rep--technical` / `rep--finance`。
**零运行时依赖**，只换一个类即可换版式取舍。

**开发中实测抓到的三个真缺陷**（都已修，且都有判据守着）：

1. `.rep h2 / .rep h3`（0,1,1）压过 `.rep__title`（0,1,0）
   ⇒ `--rep-title-fs` 静默失效，三套版式标题被钉死成同一个 24px。
   **修**：`.rep .rep__title`（0,2,0）。
2. 编号规则写在 `h2::before`，而实例的小节是 `h3` ⇒ **一节都没编号**。
   **修**：改为 `.rep--technical .rep__sec > h3::before`，
   并区分"该编号的有 / 不该编号的没有"。
3. 边注沿用库默认 `--measure-aside`（32em=576px），而正文 + 边注共享
   832px 页宽 ⇒ **正文列被挤到 220px ≈ 12em**（一行 12 字），页面看起来却完全正常。
   **修**：`.rep` 内就地收窄为 14em ⇒ 正文恢复 30em；
   并新增判据"宽屏下正文列不得窄于 22em"。

**明确不做（写进 README 与代码注释，并加反向判据）**：
分页 PDF / 印刷分页（`@page`、页眉页脚、页码、跨页控制）、自动目录、
脚注尾注、交叉引用、Markdown 输入、CMS、多语言排版。
`report.css` 一旦出现 `@page` 或 `break-after: page`，门禁即报红。

---

## [0.8.1] - 2026-10-10

修的是**对外文档的失实**，以及让它再次发生的两个洞。
**没有改任何 CSS / JS 运行时代码、令牌、公开类名** —— 下游无需改动即可升级。

### 文档失实

**1 · 根 `START-HERE.md` 的组件表只列了 15 个，实际少了一大半**

漏掉的是：下拉选择 `select`、可搜索选择 `combobox`、日期区间 `date-range`、
浮层 `popover`、进度条 `progress`、加载骨架 `skeleton`、动作菜单 `dropdown`、
文字提示 `tooltip`、分页 `pagination`、树形 `tree`、侧边抽屉 `drawer`。

⇒ 后果不是"文档少写几行"，而是**复用者在入口看不到它们，会以为这个库没有**。
现在这张表由 `05-audit/fix-start-here.py` 生成：组件、CSS 行数、JS 行数、
beta 标注（取自 `ai/components.json`）、页面示例清单，全部是数出来的。

**2 · 同一份文件自相矛盾**

第 39 行的组件表里列着徽章，文末却把它写成「没有」。
现在「有 / 没有」那一节的每一行都对着目录数过，并写明脚本管不了散文。

**3 · `09-assets/README.md` 标题写着「素材（图标）」**

而这一层早就是 5 个图表能力（sparkline / bar / scientific-plot /
model-viewer / echarts-adapter），正文一个字没提；且正文是对话腔
（"图标本体我拿不到，请给我"）。⇒ 改为面向使用者，
目录清单与 AI 入口同源、由同一份脚本生成。

**4 · 文档与发布白名单对齐**

根级 `.md` 与 `docs/` 全部进了 npm `files` 白名单，并用 `npm pack --dry-run`
实装确认 —— 此前 `START-HERE.md` 这类明确写着"给使用者看的"文件，其实没进包。

### 补上的两个洞（都是门禁漏扫，不是文档漏写）

- **`doc-facts-gate` 漏扫一整类**：判「文档说某组件不存在」的正则只认 ASCII 名，
  中文名（徽章 / 表格 / 分页 …）全漏 ⇒ 上面第 2 条就是这样躲过门禁的。
  已补中文名判据：别名从 `fix-start-here.py` 读（不抄第二份），
  名字与否定词之间必须有分隔符（`|` / ❌），避免误报普通句子。
- **`release-gate` 不管文档有没有进包**：README 写着「`START-HERE.md`（根目录）
  是给人类复用者的三步清单」，而 npm 的 `files` 白名单里没有它。
  已补判据，并把 `START-HERE.md` / `API.md` / `SUPPORT.md` /
  `CHANGELOG.md` / `docs/` 加进白名单 —— 已用 `npm pack --dry-run` 实装确认。

## [0.8.0] - 2026-10-10

新增一个科学绘图模块、把表格从"能看"推到"能比"，并给 AI 使用入口减重。

⚠️ **本版本有一次破坏性变更**：移除了 `.state--delayed`（0.7.7 已登记、
0.8.0 到期兑现）。只用了这一个类的下游需要自己补两行 CSS，见下方"移除"一节。
除此之外新增内容都不需要改代码即可升级。

### 新增 `09-assets/scientific-plot`（二维科学绘图）

原生 SVG、零运行时依赖、ES5。补的是 BI 图表给不了的那一类需求：
**数值坐标轴 + 不确定性表达**。

- 线性 / 对数坐标（对数轴 domain ≤ 0 **直接抛错**，不静默修正）
- 轴名与单位、刻度、网格、参考线、点标注
- 折线 / 散点 / 函数曲线（**采样**，绝不 `eval` 表达式）/ 误差棒 / 置信区间带
- **缺失值 ≠ 零**：`null` 处断开，不跨缺失连线
- 不计算任何统计量，也不宣称显著性：区间与误差由调用方给
- SVG 带 `role="img"` 与自动生成的 `aria-label`

### `04-recipes/table`：列级格式 + 三种预设

修掉两个真缺陷：

| 缺陷 | 症状 | 改法 |
|---|---|---|
| 按数值大小猜百分比 | `Math.abs(v) < 1` 就乘 100 加 `%` ⇒ `0.25` 是比例还是测量值全凭大小猜 | 由列定义的 `format` 决定：`decimal` 绝不乘 100 |
| 对所有正数加 `+` | 营收、成本、毛利率也被标上 `+` | 正负号只按列语义 —— 只有 `signed-percent` 才加 |
| **单位与数值量级不符** | 列头与表题都写「万元」，而茅台营收写成 `1,505,600` ⇒ 那是 150.6 亿元，比真实量级**小 10 倍**。读者会照着列头换算，算错了不报错、只会记错 | 现值按公开年报的亿元口径换算回万元（茅台 `15,056,000` 万元 = 1505.6 亿）；表题注明"非真实财报，量级参照公开年报"，并标明毛利率/同比/ROE 是示意值 |
| 单位在两处各写一遍 | 表题写「金额单位：万元」，列头又写 `unit: '万元'` ⇒ 两处会漂移；把 `unit` 删掉还会变成"没声明单位" | 新增判据：表题与列头的单位写法必须一致，且**一页里找不到声明单位的表就判红**（跳过=假绿） |

⚠️ 诚实边界：**数值量级与单位是否相符，门禁查不出来** ——
那需要外部真值（真实财报），本库没有也不该有。
上面那一行是**人工核对时发现的**，不是门禁发现的。
新加的判据只钉死"两处单位写法一致"，别因为门禁绿了就以为单位一定对。

新增三种预设（财务 / 学术三线表 / 统计结果），多级表头（`scope="colgroup"`）、
表题与脚注、行表头 `scope="row"`。

### 新增 `04-recipes/analysis-report` 与 `04-recipes/data-showcase`

- `analysis-report`：正文 + 辅助栏**并排**，窄屏自然退回单栏（不是缩小桌面版）。
- `data-showcase`：四种数据表达方式（迷你趋势 / 科学坐标图 / 学术表格 / 统计结果表）
  各自回答什么问题的对照页。

两页的入口都叫 `demo.html`（与其它组件目录一致），局部样式随目录名：
`analysis-report/analysis-report.css`。

三份新契约（科学绘图 / 组合型报告 / 数据展示对照）已接入全量门禁。
判据量的是**几何与语义**，不是读 CSS 文本：宽屏是否真的并排、窄屏是否真的退回单栏、
宽表是否在容器内滚动、表头有没有 `scope`、图有没有图注与文本等价信息；
科学绘图那份验的是**数据诚实性**：`null` 处是否断开、对数轴非法域是否抛错、
有没有 `eval`、声明的单位有没有上轴。

### AI 使用入口减重（Capability-First）

- 新增 `ai/START-HERE.md`（约 90 行）：只做导航，不复制契约与组件文档。
- README 加"怎么用它 —— 有选择地用"：本库是**可选**资产，不是所有页面的统一规范；
  组件不适用就用别的；改已有网站时宿主体系优先；非网页输出形态不适用本库布局规则。
- `docs/GUIDANCE.md` 的 G-4 / G-6 明确**适用范围**，不再暗示所有 AI 任务都应无条件遵循。
- `docs/INVARIANT.md` 复核 I-2 / I-5 / I-8 / I-9：保留客观事实，
  去掉被推广成普遍禁令的推论（详见文件内各条的"作用域 / ⚠️"段落）。
- `docs/INVARIANT.md` 开头补「🔴 先读这条：写在这里，**不等于**它就是事实」：
  明确**位置不代表正确性**，并给出两条判据（描述的是机制还是某类做法？
  作用域写清楚了吗？）。此前这份文件只说明"三层怎么分"，
  没说过"这里的条目也可以被证明是错的" ⇒ 读者容易把它当免检金牌。
- 修正 README 里错误的 CLI 示例：`ai check` 吃的是 **JSON 契约文档**，**不解析原始 HTML**。
- README 补"**怎么自己验证**"：此前只写了怎么跑示例，没写怎么跑门禁
  —— 而门禁需要先起 8000 端口的静态服务，不知道这点的人会看到一堆莫名其妙的失败。
  同时写清两件容易误解的事：① `SKIP` 是真话不是通过（缺 Pillow / 缺 `npm ci` 时）；
  ② **环境不全时门禁不会给假绿**，它会直接报「基线跑不起来…多半是 8000 端口没有静态服务」。

#### 第二次核对：入口里那些"说得像真的"的数字

这一节记的不是新功能，是**交付前回到仓库逐条核了一遍**。逐个核 `ai/START-HERE.md` 里提到的
每一处资源真的存在、每一个数真的对得上，查出 6 处与仓库实况不符：

| 入口里写的 | 实际 | 后果 |
|---|---|---|
| 27 个组件 / 20 stable | **28 / 21 stable** | 数字是手抄的，加一个组件就错 |
| `04-recipes/` 只列了 longform、table | 还有 **`analysis-report`**、**`data-showcase`** | 🔴 最严重的一条：按入口走的人**看不到本版最能说明组合能力的那个范例** |
| `09-assets/` 只列了 sparkline、echarts-adapter | 还有 `bar`、`model-viewer`、**`scientific-plot`** | 同上，新资产在入口里不存在 |
| `05-audit/` 下 112 道检查 | 实测 116 处注册、一次全量打印 130 行结果 | 数字本身就是漂移源 |
| 令牌的第二份视图写作 `ai/tree` | 真实命令是 **`node ai/cli.js tree`** | 照抄路径 ⇒ 文件不存在 |
| 成熟度判据写作 `components.meta.json` | 真名 **`ai/components.meta.json`** | 相对路径含糊 |

改法不是把数改对就算了 —— 那只是把漂移**推迟到下一次改代码**。
现在 `ai/START-HERE.md` 里这段由 `05-audit/fix-start-here.py` **生成**
（值取自 `ai/components.json` 与实际目录），并在既有 `start-here` 门禁里比对：

- 组件数 / 成熟度分布 ← 读契约，不手抄；
- `04-recipes/`、`09-assets/` 目录 ← 实际列表，**新增目录若没补一句说明就直接红**
  （不静默漏掉，链子里少一环是最难发现的错）。

反向控制已跑：加一个未登记目录 ⇒ EXIT=1；把手写的 27 改回去 ⇒ `已漂移` 红。
**没有新增门禁** —— 这是既有 `start-here` 那一道的判定范围变宽了。

### 移除：`.state--delayed`（兑现 0.7.7 的登记）

| | |
|---|---|
| 登记于 | 0.7.7（`ai/deprecations.json`，`removeIn: 0.8.0`）|
| 为什么删 | 它承诺"延迟显现"，但全库**没有任何 JS** 会设它依赖的 `data-state="shown"` ⇒ 使用者必须自己接，而当时文档没写。读起来像本库已实现 —— 误会发生在读者脑子里，代码不会报错 |
| 替代品 | **没有**。要延迟显现就自己写两行，见 `03-patterns/states/README.md` 的「移除记录」 |

这不是门禁逼出来的机械动作：`deprecation-gate.py` 只拦两件事 ——
"没登记就删"和"登记了不兑现"。既然 0.7.7 公开公告了窗口，到 0.8.0 就该删。

移除面：`states.css` 的两条规则、`states/README.md` 的钩子表、
`overlay/README.md` 的提及、`API.md` 迁移表（改为标注已移除）。
`ai/surface.baseline.json` **保留**这个名字 —— 基线只增不减，它是"它曾经存在过"的证据。

### 修复

- **两个新示例页里的 inline style 收进样式表**。辅助栏那句"本报告不承诺"和
  `data-showcase` 的图注原本写成 `style="font-size:var(--fs-sm);…"`。
  值本身合规（全是令牌），但 **inline 的优先级高于一切样式表**（I-4），
  想要覆盖它的下游只能再加 `!important` —— 一个教人"例子就这么写"的范例不该这么示范。
  已分别落到 `analysis-report.css` 与本页 `<style>`，视觉无变化。
- 🔴 **sparkline 的"关掉动画就没有图"**（这一条影响面最大，值得单独说）。
  `.spark-anim` 的基态写成了 `stroke-dashoffset: var(--spark-len, 1000)`
  ——**整条线被推出可见区**，靠 `animation: spark-draw … forwards` 才变可见。
  于是「动画被取消 ⇒ 线整条消失」。

  咬人的地方是**视觉门禁**：`shot-baseline.py` 为了冻结动画再截图，会注入
  `animation:none !important` ⇒ sparkline 的线整条不见。
  什么时候不见取决于 ResizeObserver 回调与截图的先后（`.spark-anim` 只在首绘时加，
  紧接着的重绘不加）⇒ 表现为**偶发假红**：同一份代码，5 次里红 1 次。
  更糟的是：录基线那次若正好落在"看不见"的态，**"线不见了"就被录成了正常**
  —— 门禁从此对这个组件是盲的。本次核对时确认旧基线正是这种状态。

  改法：把它倒过来 —— **基态 `stroke-dashoffset: 0`（可见）**，
  动画的 `from` 才是"完全偏移"。取消动画最多是"少一次动效"，
  绝不会变成"少一张图"（对第三方 CSS 重置 / 打印 / 降级渲染同样成立）。

  同时确认一句**错的注释**：`--spark-len` 全库**没有任何 JS 去写它**，
  兜底值 1000 是实际生效值，而且它是**承重**的
  （dasharray 必须 ≥ 路径长度）。`css-validity-gate.js` 里"由 JS 在运行时写"的说法已改正。

  新判据（`sparkline-contract.js`）：**在与视觉门禁逐字相同的冻结条件下，
  折线必须仍然可见**（computed `offset = 0`）；并配一条对照
  （默认下 `animation-name` 必须仍是 `spark-draw`，防止有人为了过判据把动画删掉）。
  反向控制：把 CSS 退回旧写法 ⇒ 该条立刻红，且只有它红。
- `05-audit/shot-baseline.py`：截图前原来"猜一个 300ms"（`t.wait || 300`），
  机器忙时可能不够字体/图片解码完 ⇒ **偶发假红**。换成确定条件：
  `document.fonts.ready` → 等所有 `<img>` 的 load/error → 再等两帧。
  34 页 settle 从 10.5s 降到 1.0s，总耗时 21.8s → 10.6s：**更快且不再竞态**。
- **`dist` 里的孤儿产物**：把 `analysis-report/report.css` 重命名为 `analysis-report.css`
  之后，重建 dist 会产出新名字但**不删旧名字** ⇒ dist 里两个文件内容一样、
  而 `report.css` 的源码**已经不存在**（纯幽灵，下载的人不知道该用哪个）。
  已删掉旧的两个文件，并在既有的 `dist-fresh` 门禁里补上"产物→源码"方向的判据：
  dist 里**没有任何源码产出它**的文件 ⇒ 红。
  （此前这道门禁只查"源码→产物"，也就是只防漏建、不防漏删。）
  反向控制：往 dist 塞一个无主文件 ⇒ 必须报孤儿（已验证会红）。
- `05-audit/deprecation-gate.py --selftest`：突变对象写的是 `planned[0]`，
  并**假设它当前还在公开面里**。0.8.0 兑现承诺删掉 `state--delayed` 之后，
  ③④⑤ 三个突变体同时失效 —— ④ 变成 **0 条**（该红的没红，最坏的一种），
  ⑤ 直接 `list.remove` 抛异常把自检**崩在半路**，后面 4 项根本没跑。
  改为从"公开面 ∩ 基线"里挑一个当下真实存在、且不在登记册里的名字当突变对象；
  突变一律 append 合成条目，不去改真实登记（否则隔离断言分不清谁红的）。
  已用 5 组突变（摘掉 ③④⑤⑦⑨ 各一条判据）验证：每次都只红对应那一条。
- `05-audit/combobox-instance-reverse.py`：9 个变异体里有 3 个"目标串找不到"
  ⇒ 反向控制静默失效。根因是变异串写 `\n` 而源文件在 Windows 上是纯 CRLF
  （INVARIANT I-15 实证 A 的同类）。改为**适配变异串的换行符**，文件一个字节不动。
  修后 9/9 变异体全部被抓住。

## [0.7.12] - 2026-10-10

### Combobox：四条实例级缺陷

这些问题都在**实例**层面 —— demo 页面上完全查不出来，
所以新写了一道**自己造实例**的门禁（`combobox-instance-check.js`，15 条判据）。

| 缺陷 | 症状 | 改法 |
|---|---|---|
| `max` 不是真上限（N7） | 只在 `commitActive()` 里"加完发现满了才关列表" ⇒ 点击路径与公开 `add()` 都能绕过 | 上限收进 `addTag()` **单一入口**，三条路全走它 |
| `disabled` 从未生效（N7） | 渲染只写 `role/data-value/aria-selected`，而 `setActive()` 却在**读** `aria-disabled` ⇒ 那段"跳过禁用项"是在读一个永远不存在的属性 | 渲染写出 `aria-disabled`；游标跳过；**全禁用时不设 `aria-activedescendant`**（APG：没有可选项就没有"当前项"）；点击 / Enter / 公开 `add()` 全拒绝 |
| 没有 `destroy()`（N8） | 注册了 **document 级** click 监听却没人摘 ⇒ 实例销毁后监听还活着，每个死实例都握着一份 DOM 引用 | 监听器改成**具名函数** + 新增 `destroy()`（幂等），逐个摘除 |
| 自动 id 会撞（N10） | `uid` 只在 `!list.id` 时递增 ⇒ 调用方自己给了 list id 时，多个实例全叫 `combo-input-0`（实测三个实例撞成同一个） | 序号与"list 有没有 id"脱钩，进来就领一个 |
| `closest()` 兜底是死代码（N9） | `e.target.closest ? closest(...) : null` ⇒ 没有原生 `closest` 时直接返回 `null`，**兜底永远跑不到** —— 而那正是写兜底要救的老 WebView | 直接调 `closest()`（它内部自己判）。`combobox` 与 `date-range` 同一处，一起改 |

`types/index.d.ts` 同步：补 `destroy()`；删掉那句"它**没有** destroy()"（现在是假的）；
`max` 的注释从"超出会关闭下拉"改成**硬上限**。

### 顺带修掉一个"门禁自己看不见"的洞

**乱码门禁漏了一整类文件**：`EXTS` 里没有 `.ts` ⇒ `types/*.d.ts` 从头到尾没被扫过，
而里面真有一处乱码（`thisQ（本季度）` 的"本"烂成了替换字符），门禁却一直报"✅ 无乱码"。
⇒ 补上 `.ts` / `.py` / `.sh` / `.yml` / `.mjs`；**全仓 444 个文件重扫**，
抓到 2 处真乱码（另一处在 `api-contract-gate.py` 的注释里，从首个提交就是坏的，按语境重建）。
新增 `--selftest`（4 条反向控制，含"干净的 .ts 不许报"）。
⚠️ 教训：扩展名**白名单**这种写法本身就危险 —— 没列进去的类型永远不会被看一眼。

### 体积基线重录（有意增长）

源码 4.6 → 5.4 KB（+19.4%，超过 5% 容差）。新增 `destroy` / `disabled` 全链路 /
`max` 单一入口 / 唯一 id 都是真实代码，不是注释堆的：
**实际交付的去注释产物 gzip 只 +856 B**（新写的解释性注释已精简过一轮 ——
理由留在变更记录里，不占交付体积）。

## [0.7.11] - 2026-10-09

> 把全仓 .md 里**会随版本漂移的说法**对齐到机器算出来的真值，
> 并把「谁来保证它不再漂」这件事交给门禁。
>
> ⚠️ 过程中撞到的都比"文档写错了"严重，三条都在本节：
>   ① `unit` 门禁**挂了整套照样 EXIT=0**（写了 `FAILED`，结尾判的是 `fail`）；
>   ② `doc-facts-gate` 只查 4 份文档 ⇒ `docs/` 里的错数漂了很久**没人看**；
>   ③ 它报的门禁数 **125 是凑巧对上的**（漏 2 条、重名多算 2 条，刚好抵消）。

### 🔴 修：`unit` 门禁失败不进总结（活着的假绿）

`check-all.sh` 里 `unit` 失败时加的是 `FAILED=$((FAILED+1))`，
而结尾是 `exit $fail` —— **两个不同的变量**。
实测取证：让单元测试挂掉，日志打 `unit FAIL`，整套门禁仍然 `EXIT=0`。

⇒ 统一用 `fail`；并顺手把 `unit` 交给 `run()`，以后不会再长出第二个计数器。

### 🔴 修：`doc-facts-gate` 的三个洞（数字漂了没人管）

| 洞 | 症状 | 改法 |
|---|---|---|
| 视野只有 4 份文档 | `docs/INVARIANT.md` 写「跑完全套 117 道」「本版组件数写 26」，真值早就是 128 / 27，**这道门禁根本没看那份文档** | 视野扩到 35 份受版本控制的 `.md`；并打印"扫了几份"，**扫到 0 份直接判失败** |
| 只报数字、不核名单 | 报 125，与实测一致，看着全对 —— 其实是漏了 `css-imports` / `unit`（-2）、`switch` / `states` 两条命令共用同一标签（+2）**刚好抵消**。对的数字、错的名单，比算错更危险：它会替错数背书 | 改成返回**名单**，并强制「名字必须唯一」（`run` 一条 + `skip` 一条不算重名，那是 if/else 两支） |
| 组件数用目录法 | 数出 31（把 `09-assets/` 的 4 个资源/适配器算成了组件），而权威是 `ai/components.json` 的 27 | 组件数改取契约；目录法只用来判"某个组件有没有" |

顺带：门禁**注册数必须与机器无关**。以前缺环境时是裸 `echo "... SKIP"`，
那行不在名单里 ⇒ 有 node 的机器比没有的多 3 条。
⇒ 新增 `skip <名字> <原因>`，三种登记方式（`run` / `run_report` / `skip`）都算。

### 🔴 修：两条门禁的产出被销毁 / 失败被吞掉

- `css-imports` 写成 `...py >/dev/null 2>&1 && echo PASS || true`
  ⇒ 它的**唯一产出**（报告）被丢进 `/dev/null`，脚本崩了也被 `|| true` 吞掉
  ⇒ 既不算门禁、也不报告、也不失败。
- 同类：`dead-class` 走 `| sed`，管道退出码恒为 sed 的 0。

⇒ 新增 `run_report`：发现项**打出来**但不判失败（误报率偏高是既定取舍），
  脚本自身出错仍然判失败，并且**计入注册数**。

### 修：文档里的错说法

| 位置 | 原来说 | 现在 |
|---|---|---|
| `docs/INVARIANT.md` | 「跑完全套 **117** 道」（旧值，真值当时已 128） | 不写死数字，指向 `doc-facts-gate.py` 实算 |
| `docs/INVARIANT.md` | 「本版有 **26** 个组件」 | 那行是「不写在这里」表格里的**示例** ⇒ 改成 `N 个组件`，从此不参与漂移 |
| `docs/ROADMAP.md` | 「27 个组件成熟度**全部升到 stable**」 | 契约里是 20 stable / 7 beta（M8 故意留下的鉴别力）⇒ 按四条判据重判重写 |
| `SUPPORT.md` | 教使用者跑 `grep -c 'run "'` 查门禁数 | 那命令会给出 **99**（漏掉 for 循环里的 `run "$g"` 和 `skip`）⇒ 删掉并写明为什么 |

### 新增反向控制

`doc-facts-gate.py --selftest` —— 在临时仓库里注入 6 种错说法，
每条都必须被抓到（含**豁免**验证：代码块里的数字不许当成事实声明；
**视野**验证：一份文档都没有 ⇒ 不许通过）。已接进 `behavior-reverse.sh`。

---

## [0.7.10] - 2026-10-09

> **Overlay**（"弹层会不会弄坏宿主页面"）的整改。
> ⚠️ 改的过程中撞见两件比原指控更严重的事，都记在本节：
>   ① 最初那版判据**量错了对象**，怎么改代码都不可能过；
>   ② 一直在用的 `scrollbar-gutter: stable` 其实是**按下葫芦浮起瓢**，
>      实测推翻后换掉了。
> 新增门禁 `overlay-host-check` + 常驻反向控制 `overlay-host-reverse`。

### 修：关闭弹层会清空宿主自己写的 `padding-right`

`unlockScroll()` 无条件执行 `body.style.paddingRight = savedPaddingRight`，
而在支持 `scrollbar-gutter` 的浏览器上 `savedPaddingRight` **从头到尾是空串**
⇒ 宿主自己的内联 `padding-right` 被一键清空。

⇒ 拆成两件事记账：**原值** + **这次到底改没改**，
  只恢复本组件真的改过的属性 —— 没碰过的东西一个字节都不许写回。

### 修：嵌套弹层**非栈顶关闭**时，背景提前解锁

原来的记账是「所有权」：只有自己设过 `inert = true` 的节点才负责恢复。
它**假设弹层按打开的逆序关闭**。一旦不是（A 开 → B 开 → 先关 A）：

```
B 还开着，背景却能点了 —— 用户看到的是「弹窗明明还在，页面却能点」
```

⇒ 改成**引用计数**：只要还有弹层需要锁，背景就不许解锁，与关闭顺序无关。

### 修：焦点归还认错了人

原来从**全局**栈弹栈顶元素。嵌套场景先关外层时，会把焦点从
内层**还开着**的弹层里抢走。
⇒ 归还目标绑到**实例**（打开时记下当时的 `document.activeElement`）：
  关内层还内层、关外层还外层；且只在焦点仍在自己内部时才还。

### 实测推翻：`scrollbar-gutter: stable` 按下葫芦浮起瓢

原实现靠它防"弹窗打开时整页往右跳"。开着真实滚动条量了三种写法
（视口 393、滚动条 15px）：

| 写法 | 流式内容 | `100vw` 元素 | 代价 |
|---|---|---|---|
| 无条件 `html { scrollbar-gutter: stable }` | 稳 | 稳 | **导入即生效**：一个弹层没开过，宿主 `100vw` 也从 393 被压到 378 |
| 状态级 `html[data-scroll-locked] { … }` | 稳 | **跳 393→378** | 抖动只是从流式内容转移到了 `100vw` 元素上 |
| （基线）只 `overflow: hidden` 不补偿 | **跳 378→393** | 稳 | — |

⇒ 它要稳就必须**一直**占位，而"一直"与"组件只影响自己"冲突。
⇒ 放弃它，统一走 **JS 叠加补偿**（基准取 `getComputedStyle`），
   实测流式内容与 `100vw` **两者都不动**。
⇒ 顺带删掉一条**自动化里永远走不到**的分支：三个引擎全都支持
   `scrollbar-gutter` ⇒ 那条"降级路径"从来没被执行过。

**`position: fixed` 的元素怎么办**：它们相对**视口**定位，body 的 padding
管不到 ⇒ 把滚动条宽度公开成 `--overlay-scrollbar-width`（仅锁定期间存在），
宿主自己补 `right: var(--overlay-scrollbar-width, 0px)`。

### 🔴 判据写错对象：一次"怎么改都过不了"的红

新判据第一版量的是 `documentElement.clientWidth`，结果永远红。
实测 6 种锁滚动写法后发现：**任何一种** `overflow: hidden` 锁滚动
都会让它 378 → 393（唯一"不变"的那一种根本没锁住滚动）。

⇒ 那不是代码缺陷，是**判据失真**。改量真正看得见的两件事：
  流式内容宽度、`100vw` 元素宽度。两者都不许变。

### 顺手修掉两处"判据自己有洞"

- **`bleed-gate` 的死代码**：`TAGS` 里没有 `html` / `body`，
  ⇒ `RESET_OK` 中那条 `html|body` 分支**永远进不去**。补上后它立刻抓到了
  `overlay.css` 里那条无条件的 `html` 规则（也就是上一节的病根）。
- **`clicktest` 的双重假绿**：「弹窗打开时页面无横向位移」量的是
  `body.getBoundingClientRect().left` —— body 左边永远贴着视口，恒为 0；
  加上 headless 默认 `--hide-scrollbars` ⇒ 滚动条宽度恒为 0 ⇒ 补偿 0 等于没补偿。
  ⇒ 改量 body **内容盒宽度**，并给 clicktest 打开真实滚动条。
  变异验证：去掉补偿后 1147 → 1162（红），有补偿 1147 → 1147（绿）。

### 新增

- `05-audit/overlay-host-check.js` —— 弹层**对宿主页面**的影响
  （宿主样式保全 / 补偿叠加 / 引用计数 / 焦点归位 / 不横向跳 / 宽度公开）。
  它不替代 `overlay-check.js`：弹层可以完全符合 APG，同时把宿主的
  `padding-right` 清掉 —— 两件事不能互相担保。
- `05-audit/overlay-host-reverse.py` —— 常驻反向控制（4 个变异体逐个打补丁重跑，
  有一个跑绿就是假绿）。接进 `behavior-reverse.sh`，**每次都跑**。
- 运行时变量 `--overlay-scrollbar-width`（仅锁定期间）。

### 视觉基线重录（3 张图，全部是有意改动）

⚠️ 这次重录是在**远端干净树**里跑出来的：本地那次 `visual` 因环境被判 SKIP
（同一台机器上判定不稳定）⇒ 本地全绿**其实没查这一项**。差异三张：

| 页面 | 基线 → 现在 | 为什么 |
|---|---|---|
| `02-primitives_popover` | 483 → 393 宽 | 修掉了 popover 横向溢出（视口只有 393，原来撑到 483） |
| `03-patterns_overlay` | 378 → 393 宽 | 删掉无条件 `html{scrollbar-gutter:stable}`：那 15px 是它**在没开弹层时也在占位**的证据 |
| `10-review_composition` | 378 → 393 宽 | 同上（该页引入了 overlay） |

🔴 顺带记一条差点踩进去的坑：曾以为差异是"Chromium 启动器从 puppeteer 换成
   Playwright（引擎矩阵那一版），headless 默认 `--hide-scrollbars` ⇒ 宽了 15px"，
   于是给截图脚本加了 `showScrollbars` —— 结果 **28 张集体变动**。
   实测基线图宽度分布后才发现：31 张里 28 张本来就是 393（隐藏滚动条），
   只有那 2 张 378 是 `scrollbar-gutter` 占的位。
   ⇒ 量具没换，是产品真的变了。已把这段写进 `shot-baseline.py` 注释，
     免得后来者再"修"一次。

### 体积基线重录（有意增长）

源码 `03-patterns/overlay/overlay.js` 12456 → 15291 B（+22.8%）超出 5% 容差，
其中绝大部分是本次新增的"为什么"注释（dist 会剥掉注释）。
实际交付体积：去注释版 gzip 1948 → 2183 B（**+235 B**），`overlay.min.css` gzip −3 B。
⇒ 按门禁提示重录基线，数字记在这里备查。

---

## [0.7.9] - 2026-10-09

> 依据两份外部严格工程审计。⚠️ 12 项问题**逐条对着源码核过**：
> 9+4 项成立（已修），2 项不成立（未改，理由见下），另外自查出 3 项审计没提到的新缺陷。
> ⚠️ 本版本起，门禁注册数由 `doc-facts-gate` 自动核对，文档里写错就红。

### 修：CI 工作流的 YAML 语法错误

`.github/workflows/gate.yml` 里躺着一行：

```yaml
timeout-minutes: 6# 兜底：卡住就掐掉，不烧额度
```

YAML 规范要求注释标记 `#` 必须与前面的内容由**空白**分隔。少了那个空格，
`timeout-minutes` 的值就变成字符串 `"6# 兜底：…"`，而不是整数 `6`。

⚠️ 危害不在"格式不好看"，而在于它**伪装成了一句注释**：
  人读的时候它是「6 分钟 + 一句说明」，机器读的时候它是一个非法整数
  ⇒ **读者与机器的理解分叉了，而分叉点肉眼不可见。**

⇒ 加一道门禁 `05-audit/workflow-gate.js`，用**真 YAML 解析器**（不是正则）判四条：
  YAML 合法性（报错带行号）/ `timeout-minutes` 必须是整数 /
  `run` 引用的脚本必须真实存在 / 每个 job 必须先 `npm ci`。
⚠️ 第三条的理由：CI 上写错一个脚本名，最坏情况是那道门禁**从未被执行过**，
   而 workflow 依然绿 —— 与"门禁没接进链"是同一类假绿。
反向控制 8 条全绿；其中两条专门防**误报**：
  · 动态脚本名 `"05-audit/${c}-check.js"` 不许被判成引用了 `check.js`
  · 正常 workflow 必须全绿
🔴 判据踩过的坑（写下来因为它极难发现）：先剥 `${…}` 再提取路径是**错的** ——
   剥完留下的空格会让 `check.js` 重新变成独立 token。
   正确规则是「路径必须是**独立参数**」（前一个字符只能是空白/引号/行首）。

### 修：浏览器矩阵**没有真的切换引擎**（这一版最严重的一条）

矩阵声明了 chromium / webkit / firefox 三个引擎，
但 `matrix.engine` **只用在 `npx playwright install` 那一步**，
从来没传给测试启动器 —— `05-audit/browser.js` 恒用 `puppeteer-core` +
硬编码的 Chromium 路径。⇒ **三个作业跑的都是 Chromium**。

⚠️ 这比"没做跨浏览器"更坏：它产生了一份**看起来存在**的证据。
   审计会拿它当覆盖率，使用者会拿它当兼容承诺，而它一次都没测过
   （与 I-10「报告通过却什么也没查」同一类失效）。

⇒ 三处改动：
  1. `browser.js` 支持 `launch({ engine })` 与 `FL_ENGINE` 环境变量；
     写错引擎名**立刻报错**（不许静默退回 —— 退回就等于没选）。
     缺 playwright 也报错，**绝不退回 Chromium**。
  2. 新增 `05-audit/engine-probe.js`：每个作业**自己站起来报 UA**，
     并校验 UA 属于声明的引擎族（验收标准）。
     🔴 Chromium 的 UA 里**也含** `AppleWebKit`（它本是 WebKit 分叉）
       ⇒ 只判子串会把 Chromium 认成 WebKit —— 而那正是原来那个 bug 的形态。
  3. 新增 `05-audit/engine-gate.js`：逐个引擎启动，要求
     **跑起来的引擎之间 UA 两两不同** ⇒ 证明不是"同一个浏览器跑了三遍"。
     装不上某个引擎 ⇒ **SKIP**（环境），绝不报"通过"。

适配层用 Proxy 直通 + 只为真缺的三个方法写实现
（`setViewport` / `setCacheEnabled` / `emulateMediaFeatures`）：
⇒ 覆盖面由"我想到了多少"变成"Playwright 本来就有多少"。
   `setViewport` 带 `isMobile` 时 Playwright 只能在**建 context 时**设，
   ⇒ Proxy 内部换引用重建，调用方手里的对象**不需要更新**。

**实测（本地三个引擎全部真跑起来，UA 两两不同）：**

| 引擎 | 版本 | 矩阵 8 个组件契约（select/combobox/date-range/overlay/tree/dropdown/popover/tooltip） |
|---|---|---|
| chromium | Chrome/154 | **8/8 通过** |
| webkit | 26.6 | **8/8 通过** |
| firefox | 155.0 | **8/8 通过** |

⚠️ 诚实边界：UA 不同只证明**真的启动了三个不同的浏览器**，
   8/8 通过也只证明这 8 个组件的**契约判据**在三引擎上成立 ——
   不等于 iOS WKWebView / Android WebView 真机（软键盘、安全区、
   `100vh`、页面回弹、VoiceOver 一项都没覆盖）。真机仍是 ❌，见 `SUPPORT.md`。

### 修：popover 在移动端真的横向溢出（开真引擎后**新发现**，审计没提）

开 WebKit 后 popover 契约红了一条：`483 ≤ 393`。
逐元素量下来两引擎**布局完全一致**，差别只在 `window.innerWidth`：

| 引擎 | scrollWidth | innerWidth | 结论 |
|---|---|---|---|
| chromium | 483 | **483** | 判据通过 —— 因为**它把视口也量成了 483** |
| webkit | 483 | 393 | 判据红 |

⇒ **溢出是真的，Chromium 只是用"视口被内容撑大"的方式把它量成了没溢出。**
   这正是"错误的矩阵会掩盖真问题"的实例。

修法是让四个方向的演示**竖排**（`.row--stack`）——
`end` 方向浮层挂在锚点右侧（`inset-inline-start: 100%`），横排时必然顶出视口。
⚠️ 这不是"改测试让它过"：溢出是真的；竖排后演示成立。
   但**组件本身不会碰撞翻转**这件事没有变 ⇒ 已写进 `SUPPORT.md` 的「已知限制」。

### 修：锁文件版本漂移

`package.json` = 0.7.7，`package-lock.json` 根包 = **0.3.0**。

⚠️ 这不一定让 `npm ci` 失败 —— 正因为**不一定**失败，它才会一直没人发现：
   锁文件里那个版本号是"我上一次 npm install 时的包版本"，
   它漂移时没有任何一处会报错，直到有人去读它。

⇒ 扩展**既有**的 `release-gate.py` 判据 ①（不新建门禁，避免重复造）：
  现在要求 `VERSION == package.json == CHANGELOG == package-lock.json`
  （lockfile 的 `version` 与 `packages[""].version` 两处都查，连带 name）。
  突变体证明它是活的：把锁文件改回 0.3.0 ⇒ EXIT=1。

### 修：`SUPPORT.md` 里三句假话（这一版**新发现**，审计没提）

| 原文 | 事实 |
|---|---|
| 「桌面 Firefox **✅ 已验证**」 | 一次都没跑过 |
| 「iOS Safari：自动化跑的是桌面 Firefox」 | 跑的是 **Chromium** |
| 「共 60+ 项检查」 | 注册数早就不是 60+ |

⚠️ 这比"没验证"更糟：它给了一个**错误的**证据来源。
⇒ 重写整页：自动化覆盖现在按引擎列出并指向证据文件
   `10-review/engine-evidence.json`；门禁数量不再写死（自动算，写错就红）。

### 报告里**不成立**的两条（未改，记录理由）

- 「宣传里用固定的『34 契约 + 55 门禁』」—— 全仓 grep **无此表述**；
  数量一律指向脚本生成的数字。报告这条针对的是不存在的内容。
- 「106 个检查脚本 ⇒ 治理过度」—— 106 是**文件名匹配**数，
  不等于每次 CI 执行 106 道；门禁执行条数已由 `doc-facts-gate` 自动算。
  **按文件名估算治理体量本身就不是有效度量。**

### 加：两道门禁 + 一道探针

- `05-audit/workflow-gate.js`（4 条判据 / 8 条反向控制）
- `05-audit/engine-gate.js`（5 条判据 / 4 条反向控制）
- `05-audit/engine-probe.js`（每作业自证 / 4 条反向控制）

### 加：一个 devDependency

`yaml`（仅供门禁解析 workflow 用）。**运行时仍是零依赖** ——
`dependencies` 依然为空，这个包只在 `devDependencies` 里。
缺它时 `workflow-gate` 显式 SKIP，不退化成正则。

---

## [0.7.8] - 2026-10-09

### 修：`doc-facts` 的门禁计数偏小 22 条（报 100，实际注册 122）

`real_gate_count()` 用的是 `^run\s+"`，**两个盲区**：

| 盲区 | 漏掉的东西 |
|---|---|
| 只锚行首、不认缩进 ⇒ `for g in …; do run "$g" …` 这种**循环展开**的一条都不算 | 16 条 |
| 不认缩进的普通 `run` | 5 条（rtl / kbd / responsive / visual / tsc） |

⇒ 它报 100，而 `check-all.sh` 里实际注册 **122** 道门禁。

⚠️ 一个自称"实际注册条数"的函数报出偏小的数，比不报更危险：
文档照它写就是错的，而门禁还会替这个错数**背书**（I-10 的近亲）。

### 🔴 中途差点被自己的修正骗过去

第一版修正只加了循环展开，算出来 **121**，与"把 `run` 换成只报数的桩、真跑一遍"
实测的 **121 一模一样** ⇒ 看起来完全对。

但按**名单**逐条核对才发现是两个错**刚好抵消**：

- `run "visual"` 在 `if 有 Pillow` 分支里 ⇒ 注册了，本机没执行（−1）
- `PW_PATH="..." run "firefox"` 前面挂着**环境变量前缀** ⇒ 正则没算进去（+1）

⇒ **对的数字、错的名单**。只核对总数永远发现不了，只有比对名单才抓得到。
修正后：注册 **122** / 本机执行 **121**，差值恰好是 `visual`，名单无交叉遗漏。

⚠️ 诚实边界：`visual` 要 Pillow、`tsc` 要 typescript、`responsive` / `firefox` 要 node
⇒ "这一台机器上跑了几条"会小于等于注册数。文档里写门禁总数按**注册数**写。

### 修：废弃门禁的反向控制**写死了版本号**（版本一推进就静默失效）

`deprecation-gate.py --selftest` 里的突变体原本写死 `removeIn='0.7.8'`。
在 0.7.7 时它是"未来版本"（只触发 ③），升到 0.7.8 就变成"**已到期**"
⇒ ④ 连带触发 ⇒ 隔离断言报「实际 2 条」。

⚠️ 这种失效方式特别坏：它表现为**隔离断言红**，看起来像"判据坏了"，
容易把人引去改一个没坏的判据 —— 和 0.7.6 那次 `gate-fixture` 的归因错乱是同一类病。

⇒ 突变体的版本号改为**从当前版本推导**（`this_minor()` / `same_minor_future()` /
`next_minor()` / `past_minor()`）。已在 0.7.8 / 0.7.9 / 0.7.30 三个版本下验证全绿。

ℹ️ 另外确认了一件**正确的事**：把版本推到 0.9.3（已过 `state--delayed` 承诺的 0.8.0）
自检会红，且报的是「承诺了却没删」—— 那正是它该说的话，不是自检坏了。

本版本门禁注册数：122 道门禁（本机实际执行 121，差的那条是 `visual`）。
⚠️ 这句话是**故意写在这里**的：它会被 `doc-facts` 门禁拿去和 `check-all.sh`
实际注册数比对 ⇒ 上面那个数字要是改错，`doc-facts` 会红。

---

## [0.7.7] - 2026-10-09

### 加：废弃治理 —— 移除公开名字从此要走流程（M9）

**此前，移除一个公开名字（令牌 / 类名）不受任何门禁约束。**

0.7.4 移除了 `--measure`，只在更新日志里记了一笔 ⇒ 没有一处机器可读的地方说清：

| 下游需要知道 | 此前 | 现在 |
|---|---|---|
| 什么时候开始算废弃 | 人肉记忆 | `deprecatedIn` |
| 什么时候**允许**真的删 | 没有约定 | `removeIn`（必须跨 ≥1 个次版本） |
| 删了之后用什么替代 | 自己翻 | `replacement`（且门禁证明它真存在） |

对标 Primer 的 Deprecated / Removed 两档：废弃要有告警、有替代方案、提前公告、
并用 codemod 或 lint 阻断继续使用。

**新建 `ai/deprecations.json`（人工持有的登记册）**，两个桶：

- `planned` —— 走流程的：先登记，到 `removeIn` 才允许删。判据**双向**看住：
  到期没删红（承诺了没兑现）、提前删也红（窗口被跳过）。
- `retroactive` —— 事后补登（已经删了才来登记）。它是**历史欠账**，不是流程；
  数量写死在 `budget.retroactive` 当棘轮 ⇒ 想再加一条必须改预算，
  而改预算是一次看得见的、要写理由的改动。目前只有 1 条：`--measure`（0.7.4）。

**新建 `ai/surface.baseline.json`（公开面基线，334 个名字）**，🔴 **只增不减**。
理由：如果 `--update` 会顺手把消失的名字从基线里抹掉，那"先删代码、再跑一次
`--update`"就能让"未登记的移除"永远不红 ⇒ 这道门禁等于没有。
只增不减 ⇒ 历史抹不掉 ⇒ 判据永远有牙。

### 加：一道门禁 `05-audit/deprecation-gate.py`（九条判据）

| # | 判据 |
|---|---|
| ① | 条目字段齐备，`kind` ∈ token / class |
| ② | `deprecatedIn` 不得是未来版本（不许"预告"） |
| ③ | `removeIn` 必须比 `deprecatedIn` 晚**至少一个次版本**（迁移窗口） |
| ④ | 已到期 ⇒ 名字**必须已经**消失（兑现） |
| ⑤ | 未到期 ⇒ 名字**必须还在**（不许提前删） |
| ⑥ | `replacement` 若非空 ⇒ 它指向的东西必须真的存在 |
| ⑦ | 基线里有、现在没了 ⇒ 必须有已到期的登记（不许无流程移除） |
| ⑧ | `retroactive` 条数 ≤ budget（棘轮） |
| ⑨ | 已到期且已消失的登记名 ⇒ 必须在基线里（证明它**曾经存在**，不是打错字） |

反向控制 10 项全绿，其中 5 条带**隔离断言**（必须只红了目标那一条）
⇒ 证明突变体真打到被测判据，不是被别的判据顺带抓到。

⚠️ 库里 `planned` 只有 1 条时，④⑤ 的实例是靠**自检的合成条目**保证的，
不是靠"恰好有废弃项"。哪天 `planned` 空了，判据也不会变成永远绿的死判据
（自检每次都跑，见 `behavior-reverse.sh`）。

### 废弃：`state--delayed`（0.7.7 登记，0.8.0 起允许移除）

这个类承诺了一个「延迟显现」的机制，但全库**没有任何 JS** 会去设置它所依赖的
`data-state="shown"` ⇒ 使用者必须自己接，而文档没写。
它读起来像本库已经实现了 —— 这类名字最危险，因为误会发生在读者脑子里，代码不会报错。

没有替代品：想要延迟显现，自己给元素加 `data-state="shown"` 即可
（`states.css` 里那两行就是全部实现）。

⚠️ 这是一次**产品判断**，不是机械结论 —— 若你认为它该留，删掉 `planned` 里那一条即可，
门禁不会拦（它只拦"没登记就删"和"登记了不兑现"）。

### 改：文档与元数据

- `docs/AI-CONTRACT.md` —— 补废弃登记册与基线的说明，并写明**诚实边界**：
  本库没有 codemod、也没有运行时告警 ⇒ 这个"窗口"只是版本号承诺，不是技术阻断
- `ai/deprecations.schema.json` —— 新 schema；已接进 `ai/cli.js validate`
  与 `05-audit/ai-layer-gate.js`（schema 份数 7 → 8）
  ⇒ 正例通过、5 个反例（kind 写错 / 版本号不是三段 / 缺 reason /
  budget 写成字符串 / replacement 写成数字）全部被拒

---

## [0.7.6] - 2026-10-09

### 修：成熟度阶梯**没有鉴别力**（M8）

改之前的实测：**27 个组件全是 `stable`**。

`ladder`（alpha / beta / stable）在这种分布下等于不存在：它不区分任何两个组件，
使用者想知道"这个组件稳不稳"只能自己去翻源码；更糟的是它给出一种
"都被验证过"的错觉 —— 而实际上它们良莠不齐。

对标 Primer：六档阶梯（Experimental → Alpha → Beta → Stable → Deprecated →
Removed），**每档都有硬判据**。判据的存在感，就是 ladder 的鉴别力。

⇒ 补上第 4 条判据：**行为欠账**。行为矩阵里还有 `manual`（手写副本未收编）
或 `gap`（该做没做）的组件，不许算 `stable` —— 因为那种组件"改一处不会全库
跟着变"，正是 I-14 的病。

结果：**stable 20 / beta 7**（accordion · combobox · drawer · dropdown ·
overlay · select · tooltip）。

| 档位 | 判据 |
|---|---|
| `alpha` | 缺 `demo.html` 或缺 `05-audit` 下的专属门禁 |
| `beta` | 前两条都有，但状态还在 `.is-*` 类上（违反 I-8）**或**还有行为欠账 |
| `stable` | 四条全过 |

⚠️ 副作用（**有意的**）：`strict` profile 只放行 `stable` ⇒ 这 7 个组件在
`strict` 下**不可用**。要用就切 `standard`，并接受它们可能还有手写副本。

### 加：一道门禁 `05-audit/maturity-gate.py`

五条判据：

1. 每个组件的档位必须等于**独立重算**的结果（本文件自己扫源码，不读生成器的结论）
2. 档位必须在 ladder 里
3. 🔴 **ladder 必须有鉴别力**：不得所有组件都落在同一档 —— 这条判据存在的全部理由
4. `maturityReasons.behaviorDebt` 必须与 `ai/behaviors.json` 实测一致（双向）
5. `maturityReasons` 里四条判据字段必须与独立重算一致（双向）

⚠️ 第 3 条的可达路径值得写下来，免得将来以为它永远绿：
它统计的是**重算**档位的分布，**不是**契约里写的值 ⇒ 手写把 `maturity` 全改成
`stable` 是碰不到它的（那会被第 1 条抓走）。真正让它红的是：有人在
`ai/behaviors.json` 里把 `manual` / `gap` 洗成 `core`，或把第 4 条判据改松
⇒ 27 个组件重算全 `stable` ⇒ ladder 归零。
反向控制里就是照这条路径造的突变体，并额外断言**只红了第 3 条这一条**
（证明突变体真打到被测代码，不是被 ①④ 顺带抓到）。

反向控制 8 项全绿。已接进 `check-all.sh` 静态段与 `behavior-reverse.sh`。

### 修：门禁反向控制的**归因错乱**（连带修掉一个假绿）

`05-audit/gate-selfcheck-fixtures.py` 用**全库退出码**判定每一条样本。
⇒ 仓库里任何一处不相干的命中，都会让 4 条「正常内容应**不**被抓」被报成
「**误报**了」。

实测（本次收口撞上的）：更新日志里曾出现一个 `leak-scan` 明令禁止的**流程词**
（`terms.PROCESS_WORDS` 里的那个，字面就不复述了 —— 写了它这道门禁会红）
⇒ 全库报 1 处 ⇒ 那 4 条样本集体被冤枉，而它们一条都没误报。
⚠️ 这种报告是**误导性**的：它会把人引去改一个根本没坏的判据。

⇒ 改成**归因到被注入的那一个文件**（看命中名单里有没有它），并加两道护栏：

- 扫到 **0 个文件**时退出码同样是 0 ⇒ 那 4 条会**全部假绿通过**。
  现在要求"确实扫到了文件"才算"未被误报"。
- 新增 `_check_attribution()`：在**别处确有命中**的前提下，真跑一条
  「正常内容」样本 ⇒ 谁把判定退回"只看退出码"，它立刻红。
  已用突变体验证：退回旧逻辑 ⇒ EXIT=1，报的正是"判据没归因到单个文件"。

### 改：文档与元数据

- `docs/AI-CONTRACT.md` —— 写明 `maturity` 是**算出来的**（不是拍的），
  以及 `strict` 只放行 `stable` 的影响
- `ai/components.meta.json` —— `maturityCriteria` 改为四条，并加
  `$whyFourth`（为什么补第四条）与 `$strictImpact`（strict 下的影响）

---

## [0.7.5] - 2026-10-09

### 修：六道门禁在没有 `.git` 的树里**安静地假绿**（M5 远端复跑暴露）

`05-audit/_common.py` 的 `scannable_files()` 取文件清单只走 `git ls-files`。
**没有 git**（zip / tarball 解压出来的树、或机器上没装 git）⇒ 返回 **0 个文件**：

| 门禁 | 表现 | 危险程度 |
|---|---|---|
| `api-doc` | 报「实现里挂载的全局对象：**0 个**」 | 红 —— 还算吵 |
| `leak-scan` | 四个已知样本**一个都没抓到**，报"无敏感信息" | 🔴 **假绿**，最安静的那种 |

⚠️ 这正是 I-10（"报告通过却什么也没查"）的又一种形态，
而且它自己的注释就写着"视野必须是磁盘上要交付的东西，**不是 git 索引**"。

⇒ 加兜底：没有 git 时退回文件系统遍历（跳过产物目录 + 认 `.gitignore`）。
`.gitignore` 匹配器只认三种写法（目录名 / `*.ext` / 整条路径）并支持 `!` 否定，
能力边界写在代码注释里 —— 它不是要实现 git，只是不想扫到 0 个。

**两种视野必须一致**（多一个少一个都不行：少了漏检、多了把生成产物扫进来）：
实测 git 视野 463 个文件、兜底视野 **463 个**，逐路径相同。
（中间踩了两次：不认 `.gitignore` ⇒ 兜底多扫 4 个刚生成的 PNG；
不认 `!` ⇒ 又把已入库的 31 个基线截图排除掉。）

反向控制加进 `gate-selfcheck-fixtures.py`（该门禁已在 check-all 里每次都跑），
并用突变验证它会红：把兜底删掉 ⇒ EXIT=1
「无 git 时兜底没枚举出 a.js（返回 []）⇒ 假绿的根源」。

> 发现路径：这次 `git clone` 被 443 挡住，改用 GitHub tarball（同样来自远端、
> 但没有 `.git`）跑全套门禁 ⇒ 立刻红。换一条验证通道，捅出了另一类洞。

## [0.7.4] - 2026-10-09

### 加：第二种令牌导出 `ai/tokens.tree.json`（M5）

已有的 `ai/tokens.json` 是 DTCG 形状：键名带 `--`、字段带 `$`（`$value`/`$type`）。
而 **Style Dictionary 与 Figma Tokens（Tokens Studio）认的是不带 `$` 的
`value`/`type**，并且要按类别分层。`$value` 与 `value` 是**互不兼容**的两套约定，
同一个文件喂不进两类工具 ⇒ 两种各出一份，`index` 段把两种键名互相对应
（`--paper` ↔ `color/paper`）。

实测：浅色 107 / 暗色 30 · 16 个类别（color / space / radius / fontSize /
lineHeight / letterSpacing / fontFamily / measure / duration / easing / zIndex /
breakpoint / shadow / lift / size / number）· 18.7 KB。

`ai/cli.js` 新增 `tree` 子命令（`--set` / `--cat`），两种导出都能从命令行查到。

### 🔴 这根桩为什么必须是浏览器

`tokens.tree.json` 是**生成物**。生成物跟"再生成一遍"比，等于自己跟自己对答案
（0.7.1 真踩过，I-10 实证 9）。⇒ `token-tree-gate.py` 判据 ⑤ 把每一个名字、
每一个值拿到真浏览器里，用 **Chrome 自己的 CSS 解析器（CSSOM）**重读一遍再比。
这根桩与本库任何一条正则无关。

**事故真值实测**：在 `tokens.css` 里插一个孤儿注释收尾符 —— 正则**照样读得到**
那条声明，而浏览器把它当成坏声明丢了 ⇒ ⑤b 立刻红（`--paper` 值对不上浏览器）。
这正是 `token-parse-gate.py` 里记过的 bug A 那一类：只有浏览器看得见。

### 分类规则不是猜的

令牌的**名字**决定类别、**值**决定类型，两边必须互相印证，对不上就红。
这套交叉校验当场抓出了一个我自己的错：

- `--lift-*` 我一直当成"阴影阶梯"（登记册里也这么写），
  实测它是 `translateY()` 的**位移量**（1px / 2px / 8px）—— 已两处改正。

落在四张分类表**之外**的新令牌会让生成器直接报错（不许默默归到兜底类别）。

### 归一化（两个只有比过才知道的坑）

- CSSOM **保留**自定义属性值的原始空白（不折叠），而值中间的**注释也保留**
  （开头的会丢）⇒ 比对前两边都要剥注释 + 折叠空白。
- 折叠空白**不能动引号内的**：`'SF  Mono'` 里的空格是有意义的。

> ⚠️ 数字更正：0.7.3 的提交说明里写"109 道门禁"，**写错了** ——
> 那是我按日志里的 `PASS` 行数数的，不是门禁的注册条数。
> 本库唯一的规范计数是 `bash 05-audit/check-all.sh` 里注册的条数
> （`doc-facts-gate.py` 盯着这个数）：**当前 98 道**。
> 记在这里，是因为"报告里的数字必须能被复算"这条对本文档同样适用。

### 反向控制（11 条，全部实测会红）

7 条判据突变（index 删/编造/指向不存在的叶子 / 类型越界 / dark 引入新令牌 /
改错值 / 编造名字）+ 生成器拒绝归类表外令牌 + 两条归一化（引号保护 / 剥注释）。

## [0.7.3] - 2026-10-09

### 加：每个令牌都要登记「给谁用的」（M4）

「声明了 108 个令牌、其中 9 个从没被 `var()` 引用」这个数字早就量出来过，
但它只是**一句观察**，不是判据 ⇒ 从来没人被它拦住。

而这 9 个根本不是同一种东西 —— 在「只数孤儿个数」的视角下却完全一样：

| 令牌 | 真相 | 判定 |
|---|---|---|
| `--bp-sm` / `--bp-lg` / `--bp-xl` | 断点**物理上不可能**被 `var()` 引用（进不了 media query 条件） | `reference`：「没人引用」是本分，不是病 |
| `--fs-xl` | 字号阶梯的一档 | `public`：阶梯允许有未使用的档位 |
| `--lh-loose` / `--measure-aside` / `--tracking-normal` | 同上，但**文档里查不到** | `public` + 补进文档 |
| `--ease-drawer` | 写着「抽屉式滑入（iOS 观感）」……而抽屉一直在用 `--ease-out` | 🔴 **真缺陷**：造它的人以为接上了 |
| `--measure` | 被 `--measure-page` / `--measure-prose` 取代后的遗留 | 🔴 **真缺陷**：死重量 |

⇒ 新增**手写**真值源 `ai/tokens.audience.json`（为什么必须手写：见 0.7.1 那条
「生成器自己跟自己对答案」）+ 门禁 `05-audit/token-audience-gate.py`。

**现状（实测）**：107 个令牌全部登记受众（public 72 · internal 31 · reference 4），
孤儿 **9 → 7**，棘轮写死 7，只能降。

### 修：上面那两个真缺陷

- `03-patterns/drawer/drawer.css` 的四条进出场动画改用 `--ease-drawer`
  （此前用通用的 `--ease-out`，令牌从 0.4 起就是为抽屉造的，一直没接上）。
- 移除 `--measure`（无引用、无文档、已被两个带语义后缀的版心令牌取代）。
  同步清掉 `04-recipes/longform/` 两个单文件配方页里的内联副本。

### 判据自己的两处「不够结实」（都已修，并写进 I-10）

1. **第一版判据 ⑤ 写成「孤儿 + public 必须在文档里出现过」⇒ 假绿。**
   把抽屉的 bug 放回去实测：只有棘轮兜住，⑤ 一声不吭 —— 因为
   `--ease-drawer` 被 README 里一句"已接回抽屉组件"顺带提到就算"有文档"了。
   ⇒ 改成**受审名单**（README 里那一节）双向校验：名单里的必须真存在、
   真没人引用；反过来公开孤儿必须在名单里。
2. **Markdown 水平线 `---` 会被当成令牌名。** 名单解析改以字母开头匹配。

### 反向控制（15 条，全部实测会红）

8 条判据突变（删族 / 登记不存在的令牌 / 非法 audience / 孤儿登记成 internal /
公开孤儿不在名单 / 名单混入非孤儿 / 名单混入不存在的令牌 / 棘轮没同步 /
单条登记不写理由）+ 4 条扫描器本身（边界 `--measure` 不被 `--measure-page`
顶替 / 正向 / 空文档 / 只取该节）。

外加**事故真值**两次：把抽屉改回 `--ease-out` ⇒ EXIT=1；把 `--measure`
加回 `tokens.css` ⇒ EXIT=1。

## [0.7.2] - 2026-10-09

### 修：两个「承诺了不存在的接口」

它们和 0.4.0 那次 `is-*` 状态类是**同一种病**：说有、实现里没有，
照抄的人会在运行时拿到 `TypeError`，而没有任何门禁在比对这两者。
区别只是上次在 `API.md`，这次在**源码注释**里。

| 出处 | 承诺了什么 | 实际情况 |
|---|---|---|
| `03-patterns/pagination/pagination.js` 文件头用法示例 | `pg.on('change', fn)` | `Pagination` 上只有 `create` / `update` / `pagesOf` ⇒ `pg.on is not a function` |
| `03-patterns/tabs/tabs.js` 自动初始化 | `data-on-change` 属性 | 把**字符串**塞进了要求函数的位置 ⇒ `typeof onChange === 'function'` 永远不成立 ⇒ 这个属性**从第一天起就没生效过**，而且不报错 |

⇒ 两处都改成走 `fl-change` 事件（0.7.1 加的统一事件模型，正是为此存在的）。

### 加：两道判据，专门盯这一类

**`api-form` 判据 5 —— 源码注释里承诺的 API 必须真实存在**

扫组件注释里的 `<全局>.<方法>()` 与 `<实例>.<方法>()`，逐个到
`global-api-probe.js` 的**浏览器实测**成员里核对（静态成员 ∪ 原型方法）。

⚠️ **认实例别名是必需的**：真那一例是 `var pg = Pagination.create(...)` 然后
写 `pg.on(...)`。只认 `Pagination.on(` 的话，这条判据**恰好在它存在的理由上失效**。

⚠️ 反向控制里**连扫描器本身一起验**（`promises_in` 是纯函数，可喂合成文本）：
第一版扫描器的别名正则用了**非捕获组** ⇒ `group(2)` 直接 `IndexError`，
而自检**没抓到** —— 因为它只验了判定函数，根本没跑扫描器。
⇒ 又一条「判据没跑到被测代码」（记在 `docs/INVARIANT.md` I-10 实证 10）。

**`emit` 判据 ⑩ —— 不许用 HTML 属性当回调（`data-on-*`）**

HTML 属性里放不出函数，所以 `data-on-*` 形式的回调**物理上只能是死代码**。
要收通知就用 `fl-*` 事件。

⚠️ 只扫代码、先剥注释：第一版扫原始行，把 tabs.js 里**解释这段历史的注释**
也命中了（注释里引用了那句旧代码）。判据要管的是"代码真的去读它"。

两道判据都已用**事故真值**证明会红（把 `pg.on` / `data-on-change` 放回原位，
实测 `EXIT=1`），不是"写完就绿"。

---

## [0.7.1] - 2026-10-09

### 加：统一事件模型 —— 组件**开始真的发 DOM 事件**（emit 核）

在此之前，本库**一个 DOM 事件都不发**，只有构造时传进来的回调
（`onChange` / `onSelect` / `onOpen` / `onClose`）。

对陌生人来说这是最隐蔽的一类坑：

```js
root.addEventListener('change', fn);   // 写得很自然
// ⇒ 永远不触发，而且**没有任何报错**。
```

他不会去翻文档找"本库只支持回调"，只会认定"这个库是坏的"。

⚠️ 而且就算**随手补上**事件，也有两个坑是只有跑起来才看得见的：

| 坑 | 为什么静态扫不出来 |
|---|---|
| 事件名不加前缀 | 组件内部有原生 `<input>` / `<button>`，它们的 `change` / `click` 会**冒泡上来** ⇒ 调用方收到自己没订阅过的东西 |
| `new CustomEvent(...)` | 老 WebView **没有这个构造函数**，它在**用户交互的路径上**抛异常 —— 本地 Chrome 永远测不出来，真机上表现为"点了没反应" |

⇒ 抽成工具核 `01-tokens/behavior/emit.js`，**兜底逻辑全库只有一份**。

统一约定（十个组件一致）：`fl-` 前缀 · `bubbles: true` · `cancelable: false` ·
派发在**组件根**（⇒ `e.target` 就是组件根）· `e.detail.value` 带值。

| 组件 | 新增事件 |
|---|---|
| `Select` | `fl-change` `fl-open` `fl-close` |
| `Combobox` | `fl-change` |
| `DateRange` | `fl-change` |
| `Accordion` | `fl-change` |
| `Tabs` | `fl-change` |
| `Tree` | `fl-select` |
| `Dropdown` | `fl-select` `fl-open` `fl-close` |
| `Pagination` | `fl-change` |
| `Popover` | `fl-open` `fl-close` |
| `Drawer` | `fl-close` |

⚠️ 委托时**必须认 `e.target`**：事件会冒泡，嵌套组件会在同一个祖先上给你
   两个 `fl-change`。事件名不能代替身份。

### 加：门禁 `emit`（九条，含老 WebView 兜底的现场验证）

⑦ 这条不是"顺便测一下"：老分支平时**永远走不到**，写错了本地一行报错都没有。
⇒ 判据**现场把 `window.CustomEvent` 摘掉**，强制走 `createEvent` +
`initCustomEvent` 那条路，断言事件照样送到、`type` / `detail` / `bubbles` 一致。

⑨ 唯一入口：组件源码里**不许私自**造事件。
   判据先把注入块整段摘掉再看块外手写部分（否则使用点里必然命中——那是注入进来的）；
   只扫源码不扫 dist（dist 压缩后注释被剥掉，扫它必假红）。

反向控制：6 个突变 + ⑨ 的三向验证（该抓的抓到 / 注入块内不误报 / 真仓库 0 命中）。

### 成本（实测，不是估的）

| | 原始 | gzip |
|---|---|---|
| 注入块（每个使用点一份） | +731 B | +411 B |
| 10 个组件合计 | **+9.7 KB**（各 +880…+1059 B） | **+3.4 KB**（各 +291…+387 B） |
| 全库（含 dist 与核文件） | +11.8 KB | +5.1 KB（+2.62%） |

体积基线已按实测值重录。

### 修

- 🔴 **我自己引入的一次静默回归**（实测，不是推演）：
  注入 emit 核之后，`gen-ai-contract.py` 抽全局名的正则 `window\.([A-Z]\w*)\s*=`
  把核里 `typeof window.CustomEvent === 'function'` 的 **`===` 第一个 `=`**
  当成了赋值 ⇒ **10 个组件的 `global` 全变成 `CustomEvent`**。

  ⚠️ 最恶劣的一点：**它没让任何门禁变红**。
  干净克隆跑完**当时全套**门禁 EXIT=0 —— 因为那道门禁的判据是
  「契约 == 生成器重跑一遍」，而生成器**正是**写错的那个（自己跟自己对答案）。

  ⇒ 三处修：正则改 `=(?!=)`；抽取前先摘掉 `BEHAVIOR INJECT` 块（核不是组件源码）；
     新增判据「`ai/components.json` 声明的 `global` 必须在**浏览器实测**里存在」
     （`api-form` 判据 4 + 反向控制，用 `CustomEvent` 当事故真值反例）。
  ⇒ 顺带：`global` 从此也认 `global.X =`（IIFE 参数写法），
     此前 `select` / `dropdown` / `tree` / `combobox` / `date-range` / `popover`
     的 `global` 一直是 `null` —— 契约在骗人，它们明明都有全局对象。
  ⇒ 记录在 `docs/INVARIANT.md` I-10 实证 9。
- `Tree` 的 `destroy()` 此前没有销毁 typeahead（留下一个已无意义的定时器），已补上。
- `docs`：`API.md` 新增「事件」一节（事件一览 + 五条统一约定 + 委托示例）。

---

## [0.7.0] - 2026-10-08

### 加：行为覆盖矩阵 `ai/behaviors.json` + 门禁（M3）

四个核抽完之后，还有一件**没人管**的事：**哪些组件必须有哪种行为**此前只写在人的脑子里。
后果是三件分不清的事：

| 分不清 | 后果 |
|---|---|
| 谁还没收编？ | 只能逐个 grep，改完没人知道还剩几处 |
| 谁不适用？ | "不适用"和"忘了做"看起来一模一样 |
| 新加一个组件时要不要 Esc？ | 没人提醒 |

⇒ 现在这张表是**机器可读 + 强制完整**的：`18 个组件 × 4 种行为 = 72 格，一格都不能少`。

四种状态（不是三选一，第四种是故意留的）：

| 状态 | 含义 | 门禁怎么核 |
|---|---|---|
| `core` | 已收编到核 | 去源码里查：**有注入块且真的调用了核**（只注入不调用 ⇒ 红） |
| `manual` | 有手写实现，未收编 | 必须写清现状 |
| `gap` | **应当有但根本没实现** | 必须写理由，计入缺口预算 |
| `n/a` | 不适用 | 必须写理由 |

⚠️ `gap` 这一档是**故意加的**：没有它，"应做未做"只能往 `n/a` 里塞 ——
   那就成了"用不适用来掩盖没做"。这四个状态里，只有 `gap` 是**承认缺口**的。

**棘轮**：`manual` 与 `gap` 的数量写死在 `budget` 里，门禁要求**两边相等** ⇒
只能降不能升；降了要把上限一起改小（不许偷偷升回去）。

### 当前这张表实测出来的数（不是估计）

| 状态 | 数量 |
|---|---|
| `core`（已收编） | **9** |
| `manual`（手写待收编） | **9** —— dismissable 5（select / combobox / drawer / overlay / tooltip）+ focus-return 4（select / dropdown / overlay / tooltip） |
| `gap`（应做未做） | **2** —— accordion 的方向键可选增强、dropdown 的按首字母跳菜单项 |
| `n/a`（不适用，均已写明理由） | **52** |

⇒ 也就是说：**核抽完了，但还有 9 处手写实现没收编、2 处明确承认的缺口**。
   这两个数现在**被门禁盯着、只会往下降**，不再是"大概做完了"。

### 加：两道门禁

| 门禁 | 判据 | 反向控制 |
|---|---|---|
| `beh-matrix` | 六条：每格必须登记 / 状态合法 / `core` 必须真用核 / 非 core 必须写理由 / 数量与 budget 一致（棘轮） / 不存在的组件或行为名 ⇒ 红 | 七个反例（声明 core 但源码没有 / 删掉登记 / n/a 无理由 / 未知行为 scrollLock / budget 不一致 / 状态写成 maybe / 注入了却没调用核）⇒ **每个都被抓到** |
| `beh-reverse` | 把四个核 + 矩阵的反向控制**每次都跑一遍** | —— |

⚠️ 为什么要单开 `beh-reverse`：突变体是**硬编码正则**，源码一改形状它就匹配不上
⇒ 那个"反例"根本没生效，而门禁报告**照样是 PASS**（今天一天踩了两次）。
⇒ 反向控制不接进 `check-all` 就等于没有：**掉了牙它得自己会叫**。

### 加：`ai/behaviors.schema.json`

与 `components.json` / `tokens.json` 同样受 `ai-layer-gate` 的 schema 校验。
⚠️ 写的时候 `propertyNames` 被校验器白名单拦下了 —— 白名单是真的会拦的，
   于是键名合法性改由 `beh-matrix` 的第 ⑥ 条守（用得上、但校验器还没实现的关键字不许进 schema）。

## [0.6.2] - 2026-10-08

### 加：第四个微行为核 `01-tokens/behavior/typeahead.js`（打字定位）

迁移前全库只有两处实现，而它们**各做了一半**：

| 实现 | 会累积前缀（"co" ⇒ components） | 连打同一字符会循环 |
|---|---|---|
| select | ✅ | ❌ 连按两次同一个字母，游标**不动** |
| tree | ❌ 打 "co" 只会先跳到 c 项再跳到 o 项 | ✅ |

⇒ 两处缺的**不是同一半**，"完整"这件事此前没有任何地方定义过，也没有门禁在守。

核一次定死（照 APG typeahead 约定）：单字符跳到下一个匹配项（可绕回）/
快速连打累积前缀 / 连打同一字符在匹配项间循环 / 停顿超过 500ms 清空缓冲 /
跳过禁用项 / 不匹配则不动也不报错。

已迁移：`select`、`tree`。

**不适用**：`combobox` —— 它有输入框，**打字即过滤**，不是"打首字母跳到某一项"，
把两者混为一谈会让用户每打一个字就被拽走焦点。

### 加：两道门禁

| 门禁 | 判据 | 反向控制 |
|---|---|---|
| `typeahead` | 真实浏览器七条：跳转 / 连打循环 / 绕回 / 累积前缀 / 不匹配不动 / 跳过禁用项 / 超时清空 | 改坏四处（从当前项开始找 / 去掉连打特判 / 去掉超时清空 / 禁用项也参与）⇒ **每处都被抓到** |
| `tree-check`（加两条） | 连打 b ⇒ Button.js → base.css（**循环**）；打 "ba" ⇒ base.css（**累积**） | 去掉核里的连打特判 ⇒ 循环那条红（实测） |

⚠️ 顺带承认一条**我自己的判据没那么结实**：给 select 加的"二次打开后仍命中"那条，
实测**守不住** `close()` 里的缓冲清空 —— 把那行删掉它依然绿（核自带的 500ms 超时
会兜住）。⇒ 已把注释改成它真正守得住的东西（"组件有没有真的接上核"，
实测：断掉接线 ⇒ 红）。**没被反向控制证明过的声称，不许写进判据注释**。

### 体积账（如实记）

| 项 | 实测 |
|---|---|
| typeahead 注入块 | 纯代码 **1733 B** |
| `select.js` | gzip 4884 → **5838 B（+954 B）** |
| `tree.js` | gzip 5060 → **5772 B（+712 B）** |
| 全库 gzip | 190.7 → **194.7 KB（+4.0 KB / +2.1%）** |

⚠️ 全库这个数比"使用者的成本"大：新增的 `01-tokens/behavior/typeahead.js`
自己 gzip 2360 B（文件头注释占大头），但**它不进页面** ——
使用者复制的是组件文件，里面只有 1733 B 的注入块。
⇒ 真实增量是**该组件 gzip +0.7 ~ +0.95 KB**。

| 四个核 | 注入块纯代码 |
|---|---|
| dismissable | 1681 B |
| focus-return | 927 B |
| roving | 2463 B |
| typeahead | **1733 B** |

### 未做（下一批继续）

机器可读的行为覆盖矩阵（把"哪些组件必须有哪种行为、不适用的写明理由"变成门禁）。

## [0.6.1] - 2026-10-08

### 加：第三个微行为核 `01-tokens/behavior/roving.js`（方向键游走）

"一组项里焦点怎么走" —— 迁移前手写在 **tabs / tree / dropdown / select / combobox** 里。

危险的不是"写了很多次"，是**每一处自己决定边界行为**：

| 边界 | 迁移前的实测差异 |
|---|---|
| 走到最后一个再按一次 | tabs 用取模绕回；tree 与 dropdown 用 `if` 夹逼（步长大于 1 时结果不同） |
| 禁用项 | tabs 跳过；dropdown 的候选集根本不含禁用项；select 另有一套"按方向找下一个可用" |
| Home / End | tabs、tree、dropdown 有；select、combobox 有；pagination 是**翻页**不是移动 |
| 纵向 / 横向 | 有的只认 ↑↓，有的只认 ←→，有的两种都认 |

⇒ 同一个"按 ↓"在不同组件里有不同结果。这种不一致**没有门禁会报**，只有键盘用户会遇到。

核一次定死：取模循环（对负数、对步长大于列表长度都对）、`items`（全集，管 tabindex）
与 `movable`（可用子集，管移动）分开、Home/End、`axis` 决定认哪一对方向键。

**已迁移**：`tabs`、`tree`、`dropdown`。

### 一个必须写下来的边界：不是所有"↑↓"都是游走

| 组件 | 判定 | 理由 |
|---|---|---|
| `dropdown` | **部分适用** | 要的是同一套步进/绕回/Home·End，但 APG 菜单的菜单项按规范**全部 `tabindex="-1"`**（焦点由程序移动，菜单项永远不占 Tab 位，Tab 的作用是**关闭菜单**）⇒ 核用 `tabindex: false` 只接管步进，不碰 tabindex |
| `select` / `combobox` | **不适用** | 用 `aria-activedescendant` 模式：**焦点常驻按钮**，↑↓ 不移动 DOM 焦点 ⇒ 核的键盘绑定（靠 `e.target` 在不在候选集里判断）根本收不到 |
| `pagination` | **不适用** | ←→ / Home·End 是**翻页命令**，不是在一组项里移动焦点 |

⇒ 这三处的"不适用"不是偷懒留下的口子，是**有理由的显式判定**；
下一步会用机器可读的行为覆盖矩阵把它们登记下来并要求写明理由。

### 顺带修掉的两处"门禁自己不结实"

1. **`tree-check` 新加的那条判据第一版是假绿**。
   它只数**初始状态**里有几个 `tabindex="0"` ⇒ 把 tree 里"移动前把其余置 -1"那行删掉后，
   它**依然全绿**（I-10 实证 8）。
   ⇒ 改成：判据**自己先走一遍键盘**（移动 → 收起 → 再移动 → 再展开）再数。
   改完的实测：原样 1 个 0，删掉那行 ⇒ **7 个 0**，判据红了。
2. **注入块里的注释是要被复制进每个使用点的字节**。
   初版还多暴露了一个 `wrap()`（"越界就夹回边界"），实测**零个使用点**调用
   ⇒ 它是被注入进 3 个组件的死代码 ⇒ 删掉，长解释移到真值源文件头。
   注入块 2801 B → **2463 B**（gzip 1232 → 1081 B）。

### 加：一道门禁

| 门禁 | 判据 | 反向控制 |
|---|---|---|
| `roving` | 真实浏览器十条：绕回 / `loop=false` 时不动 / Home·End / 跳过禁用项 / `rove()` 让全集只有一个 0 / 取模对大步长也对 / destroy 后不响应 / **`tabindex:false` 时一个 tabindex 都不写** / 纵向只认 ↑↓ / `axis` 隔离 | 把核改坏四处（取模改 if 夹逼 / `rove` 只管可移动项 / 去掉 Home·End / 忽略 `tabindex:false`）⇒ **每处都必须被抓到** |

第 ⑨ 条是补出来的：核悄悄给菜单项写 `tabindex="0"` 会让菜单多出一个 Tab 停靠点，
"Tab 用来关闭菜单"这条契约当场失效 —— 而 `dropdown-check` 里那条断言会先红，
看起来像"dropdown 坏了"，其实是核越界。

### 体积账（如实记）

| 项 | 数字 |
|---|---|
| roving 注入块 | 纯代码 **2463 B**，gzip ≈ **1.05 KB** / 每个使用点 |
| 三个核合计 | dismissable 1681 B / focus-return 927 B / roving 2463 B |
| 全库 gzip | 178.3（抽核前）→ 181.9（dismissable）→ 184.2（focus-return）→ **190.7 KB（roving，+3.6%）** |

⚠️ 全库这个数会吓人，但**它不是使用者的成本**：一个页面只引**一个**组件，
所以真实增量是"该组件 gzip +1.05 KB"，不是 +6.5 KB。基线已重录，归因就是这一条。

### 未做（下一批继续）

第四个核 typeahead（首字母跳转），以及机器可读的行为覆盖矩阵。

## [0.6.0] - 2026-10-08

### 加：微行为核 —— 同一件事不再写 N 份（M2 · 对标 Radix 的行为原语）

Radix 把"关得掉 / 焦点归位 / 方向键游走 / 首字母跳转"做成**四个原语**，
组件引用它们，而不是各自重写。迁移前属于后者：

| 行为 | 迁移前（14 个组件 JS 实测） |
|---|---|
| Esc 关闭 | 手写 **10 处**，分布在 7 个文件 |
| 点击外部关闭 | 手写 **7 处**，分布在 7 个文件 |
| 焦点保存→归位 | 手写 **6 处**，分布在 5 个文件 |
| roving tabindex | 手写 **33 处**，分布在 9 个文件 |
| 首字母跳转（typeahead） | **0 处** —— 全库根本没有 |

（复算方式：对本库 14 个组件 JS 做逐文件的正则计数，见 `05-audit/` 下的测量脚本）

⭐ 同一件事写 7 份 ⇒ 改一处要改 7 处 ⇒ 必然漏（I-14）。
更难看的是**漏了没人知道**：popover 曾因 `contains` 没把触发元素算进去，
导致"点触发器刚打开就被关掉" —— 这种 bug 会在每个手写副本里各犯一遍。

### 本批落地的第一个核：`01-tokens/behavior/dismissable.js`

管两件事：① Esc 关闭 ② 点击浮层之外关闭。不管焦点归位、滚动锁、动画
（一个核只做一件事，否则它就变成另一个"什么都管"的大文件）。

**为什么是"生成进使用点"而不是"抽个公共文件让大家引"**

JS 用 `<script>` 加载时**没有** `@import` 的等价物，于是共享一段 JS 只有三条路：

| 方案 | 后果 |
|---|---|
| A. 抽公共文件，组件运行时依赖 | 使用者复制了组件却漏复制核 ⇒ **行为静默消失**（Esc 突然关不掉，不报任何错） |
| B. 有核就用、没核就用自己的副本 | 同一份逻辑仍然写 N 份，I-14 的病一点没治 |
| **C. 真值源一份 + 生成进使用点 + 门禁证明跟随** ← 采用 | 使用者永远只复制一个文件；"改一处"在物理上成立 |

C 与 CSS 页面骨架（page.css）是同一个形状，只是 CSS 靠 `@import` 天然满足第二点，
JS 要靠 `05-audit/gen-behavior.py` 注入。

**代价（如实写）**：注入块是纯代码 1731 B（注释留在真值源里，不重复注入），
每个使用点 gzip 多约 0.8 KB；全库 gzip 178.3 → **181.9 KB（+2.01%）**。
体积基线已重录，归因就是这一条。

### 已迁移

- `popover`：删掉手写的两处 Esc 分支 + 全局外部点击监听
- `dropdown`：删掉手写的 Esc 分支 + document 点击监听
  （⚠️ 顺带修掉一个隐患：若两处都留着，同一元素上的两个监听器会**各关一次**，
  `stopPropagation` 挡不住同级的另一个监听器 —— 那是 `stopImmediatePropagation` 的活）

### 加：三道门禁

| 门禁 | 判据 | 反向控制 |
|---|---|---|
| `behavior` | 每个使用点里的核与真值源**逐行全等**；注入了就必须真的调用它 | 改真值源一个字 ⇒ 红；篡改使用点里的块 ⇒ 红；注入幂等 |
| `dismissable` | 真实浏览器里七条：嵌套时一次 Esc **只关最内层** / 再按一次关外层 / 点外部只关最内层 / 点内部不关 / destroy 后 Esc 不再触发 / destroy 后点外部也不再关到它 / `when()` 为 false 不响应 | 把核改坏三处（去 stopPropagation / 栈顶改栈底 / destroy 不摘栈）⇒ **每处都必须被抓到** |
| `admission`（改） | 原判据只认 `if (k === 'Escape'…)` **这一种写法** ⇒ 换种写法（哪怕更对）就违规。改为：走核的交给核自己的浏览器门禁（突变体比正则强） | — |

第 ⑦ 条是补出来的：只测 Esc 抓不到"destroy 忘了摘栈" —— 因为 Esc 监听器确实被摘了，
而外部点击走的是共享的 document 监听器、只查栈 ⇒ 仍会关到已销毁的层。

### 加：第二个核 `focus-return`（焦点归位）

"记住当前焦点、关闭时还回去"——实测手写了 **6 处，分布在 5 个文件**。

它看起来只有两行，但每个手写副本都要各自回答三个降级问题，
而实测**5 个组件答出了 5 种不同答案**：

| 问题 | 答错的后果 |
|---|---|
| 要还原的元素已经**不在文档里**了怎么办？ | `focus()` 不报错、但**焦点不动** ⇒ 用户以为还回去了，其实掉在 body 上 |
| 焦点本来就在 `body` 上，要不要记？ | 记了等于没记，还原时也不会比"不动"更好 |
| 还原失败（元素不可聚焦）要不要抛错？ | 抛了就是打断用户；不抛就要能看出来 |

⇒ 键盘用户要从页面开头重新 Tab，而开发者完全看不出来（不报错、不告警）。

核一次答完这三个问题，并用真实浏览器六条判据钉死（含"第二次 restore 不该又把焦点拽回去"
—— 那会打断用户**已经主动移走**的焦点）。

已迁移：`popover`（fallback 给触发器：打开它的元素若被删了，焦点至少回到触发器）、
`drawer`（不给 fallback：元素没了就维持现状，**不假装还回去了**）。

### 顺带修的一处：磁盘写满时浏览器门禁会误报红

本库实测：C 盘 476G 用满（E 盘还有 421G），Chrome 启动失败并报
"磁盘空间不足 / 无法创建 ProcessSingleton" ⇒ 浏览器门禁全红，**而代码一个字都没问题**。

⇒ `05-audit/browser.js` 支持用 `FL_TMPDIR` 把临时 profile 指到别的盘。
**不设就与原来完全一样**，不影响任何默认环境（含陌生人克隆后的第一次运行）。

### 未做（下一批继续）

focus-return / roving / typeahead 三个核，以及 `ai/behaviors.json` 行为覆盖矩阵（M3）。

## [0.5.1] - 2026-10-08

### 修：三道门禁在陌生人机器上是坏的（M1 收口时干净克隆复跑暴露）

`0.5.0` 提交后，`git clone` 到一台干净机器上跑全量门禁：**107 通过 / 3 失败**
—— `dist-fresh`、`bleed`、`legacy-api`。三道都是**本仓库里绿、别人克隆里红**。

这是本库最难查的一类缺陷：维护者本地永远复现不了，只有陌生人一上来就撞上。
（同一类问题已第四次出现，见 `docs/INVARIANT.md` I-10 实证 6 / 实证 7 与新增的 I-15。）

| 门禁 | 症状 | 根因 | 修法 |
|---|---|---|---|
| `dist-fresh` | 内容一字未改，17 个文件全报"不新鲜" | 散列按**磁盘字节**算。源码换行符是混合状态（LF 17 个 / CRLF 32 个），克隆时签出自动转换把那 17 个改成了 CRLF | 散列先归一换行再算 |
| `bleed` | 产物目录里的同源 CSS 被判"裸标签选择器" | 例外按**路径前缀**判，产物目录那一侧没被豁免 | 判例前把产物路径映射回源路径 |
| `legacy-api` | 产物目录里的兼容层被判"直接用了新 API" | 豁免按**路径**判，产物副本没被豁免 | 同上 |

第二、三条尤其值得记：**同一份内容，源码侧放行、产物侧报错** ⇒ 错的不是产物，
是判据把规则写在了"位置"上而不是"内容"上。

四条反向控制（证明修完之后判据仍然有鉴别力，不是被放宽了）：

1. 往产物目录的组件 CSS 里塞裸标签 ⇒ 仍红
2. 往产物目录的兼容层以外的 JS 里塞新 API ⇒ 仍红
3. 真改一个源码文件的内容 ⇒ `dist-fresh` 仍红
4. **只换换行符（LF⇄CRLF）⇒ 仍绿**（这条已写进 `build-dist.py --selftest` 常驻，
   防止以后有人把判据改回按字节算）

### 修：六道门禁看不见"还没进索引的新文件"（假绿）

上一版的本地绿灯是**假的**：产物目录当时还没 `git add`，
而六道门禁取文件清单用的 `git ls-files` ⇒ 只返回**已跟踪**文件 ⇒ 一个都没看见。

未跟踪文件恰恰是最需要被看的（那是刚写完的新代码），却被排除在视野外。

- 改：共享模块新增 `scannable_files()` = 已跟踪 ∪ 未跟踪且未被忽略
  （`repo-hygiene` 不动 —— 它的正确语义正是"只查索引"）。
- 反向控制：新建一个**未跟踪**的违规文件，旧视野 **0 命中**、新视野必须抓住
  —— 两道门禁实测都抓住（清理后恢复绿）。

### 加：不变式 I-15「判据绑在内容上才稳定」

把上面两条的共性固化：**同一份内容在两个环境下给出两个结论 ⇒ 判据一定绑错了东西。**
并附一条推论 —— 凡出现"内容相同却判定不同"，先怀疑判据绑错了东西，而不是改内容去凑判据。

> 本版对**使用者的界面零影响**：改的是门禁与构建脚本，源码 CSS/JS 一字节未动。

## [0.5.0] - 2026-10-08

### 加：`dist/` —— 源码与交付物分离（M1 · 对标 Pico / Open Props）

实测：全库 CSS 原始 323.9 KB，**其中 207.5 KB 是注释（64%）**；
`01-tokens/tokens.css` 源码版 gzip 15.8 KB ⇒ 使用者下载到的是注释而不是样式。

Pico 在 README 上按产物逐个公布体积；Open Props 的 CDN 清单区分源版与 min 版；
Web Awesome 从 `dist/` 交付。三家都是 **src 可读、dist 可 ship**，区别只在这一点上。

⭐ 更要紧的一条理由：`.gitignore` 里早就写着
「工作文档不进仓库 —— 交付面只放提交物」（决策记录 / 复盘 / 计划三类目录全在名单里）。
⇒ **这条纪律对 markdown 已经生效，只是没扩到 CSS。** M1 把它扩到 CSS。

- `dist/**/*.min.css`：去注释 + 压缩（`tokens` 15.8 KB → **2.1 KB**，省 86%）
- `dist/**/*.css`：只去注释、保留格式（便于 diff / 阅读）
- `dist/**/*.js`：只去注释，**不压缩** —— 手写 JS 压缩器有破坏 ES5 语义的风险，
  收益不抵风险，这一点如实写进 README 与 manifest，不假装 min 过
- `dist/manifest.json`：每个产物记录来源路径、源 sha256、原始/gzip 字节
- `dist/COSTS.md`：**采纳一个组件的真实成本**（tokens 必付 + 组件 CSS + 可选 JS）

### 加：三道门禁

- **`dist-fresh`**：源码 sha256 变了而 dist 没重建 ⇒ 红（防"交付的是旧产物"）。
- **`dist-parity`**：把 dist 与源码各自喂给浏览器 CSSOM，必须解析出
  **同一份规则集**（条数 + 每条 cssText）。判据交给浏览器，不写第二个手写正则去验证第一个。
  反向控制：在内存里改一个 dist 产物的色值 ⇒ 立刻红（其余 65 个不误报）。
- **`dist-cost`**：`COSTS.md` 上每个数字都必须能用同一脚本复算 ⇒ 手改一个数字就红。

### 这条工作里被门禁逼出来的三个真东西

1. **逗号后面的空格不能压**。CSSOM 序列化 `transition` 这类逗号列表时会**原样保留源码空白**，
   压成 `,border-color` 虽然解析结果一样，但 cssText 不同 ⇒ parity 红。
2. **`+` 两侧的空格不能压**。`calc(100% + 1px)` 压成 `calc(100%+1px)` 是**非法**的
   ⇒ 整条声明被丢弃，界面静默少一块。同理不碰 `/`（`font: 12px/1.5`）与 `-`（负号）。
   ⇒ 压缩器的标点白名单从 `{}:;,>+~` 收紧到 `{}:;`，是**被判据逼出来**的，不是拍的。
3. **判据自己也会写反**。第一版反向控制断言"产物里不许出现 `/*`"，
   而 `content: "/* 不是注释 */"` 是**值的一部分**，删了才是 bug。
   ⇒ 修正为同时管两头（真注释要删、字符串里的要留）。

> 体积：`dist/` 不计入 `size-baseline`（它是源文件的导出物，计入会双倍计数）；
> 源文件一字节没改，size-budget 不受影响。

## [0.4.2] - 2026-10-07

### 修掉根因：这个库**根本没有"全局"**

事故原话：「只要稍微去修改一下全局的，比方说有 14 个页面要改，那么立刻崩。」

复盘不是"模型笨"，是**页面骨架被 33 个页面各抄了一份**在内联 `<style>` 里。
脚本数过 39 个页面（数字都能复跑）：

| 选择器 | 出现在 | 写法种数 |
|---|---|---|
| `h1` | 36 页 | 8 |
| `h2` | 35 页 | 11 |
| `.wrap` | 33 页 | 16 ← 列宽从 680px 到 900px 有 13 个不同数字 |
| `body` | 32 页 | 9 |
| `code` | 24 页 | 9 |
| `.lede` | 21 页 | 7 ← typography.css 里**早就有了**，页面还在重抄 |
| `.note` | 21 页 | 10 |
| `.box` | 13 页 | 2 |

⇒ "改全局"在物理上不成立：没有一处可改，只有 33 处要改。
机械化证据：`git worktree` 取出改动前的版本，在**同一把尺子**下量"改一个全局令牌，
这一页跟不跟着变" —— **36 处不跟随**（每页都写死了自己的列宽）。

### 加：`01-tokens/page.css`（页面骨架，单一真值源）

- 新增 `--measure-page: 52rem`（实测众数 820px，取干净的 rem 值）、
  `--tracking-title: -0.02em` 两个令牌。
- 骨架全部挂在 `.page` 下（`<body class="page">` 才生效）——
  裸标签选择器的作用域是整个文档，会污染宿主页面；
  `05-audit/bleed-gate.py` 就是拦这个的，骨架必须同样遵守。
- 收编 19 个选择器：`body` / `.wrap(+--prose)` / `h1` / `h2` /
  `.rule-top` / `.rule-bottom` / `code` / `.box(+.bad)` /
  `.lede` / `.small` / `.note(+--warn)` / `.rule` / `.num` / `.num-lg` 等。
- 39 个页面迁移：`<body class="page">` + 引 page.css + 删掉自己那份骨架，
  **共删 231 条重复规则**。
- `.note` 收敛到实测众数（21 页里 20 页当"灰底说明块"用），
  warning 语义显式化为 `.note--warn`（只有 responsive-demo 用）。
- `.lede` 从 `--fs-lg` 降到 `--fs-md`：原来与 `h2` 同档，导语抢了小节标题的层级。
- `h1` 取"讲究版"（字重 500 + 收紧字距 + `--measure-title` 限宽，list/nav/states 三页在用），
  不是数量最多的"没写完版"（19 页，缺的正是这三件事）。
- `h2` 的两种东西分开：光秃秃的小节标题留在骨架里，
  带分隔线的用 `.rule-top` / `.rule-bottom` 修饰类
  （原来 13 页用上边线、6 页用下边线，各写各的）。

### 加：两道门禁

- **`05-audit/shell-gate.py`** —— 骨架收编了的选择器，页面一律不许再声明。
  不拦的话，`.page h1`（0,1,1）会**静默盖掉**页面的 `h1`（0,0,1），
  页面那句变成死代码：不报错、看不出来，只在你以为改了的时候没改。
  自检含反向控制（坏样本 9 个选择器必须全被抓）+ 过宽检查（页面自己的
  `.row` / `.demo-grid` 必须放行）。
- **`05-audit/skeleton-lever-check.js`** —— 在真浏览器里量三个全局杠杆
  （`--measure-page` / `--fs-2xl` / `--sp-6`），**每一页**都必须跟着变：
  **106 次命中 / 0 次未命中**（改动前是 33 命中 / 36 未命中）。
  反向控制两条：不引骨架的宿主样板（`examples/react-vite`）必须纹丝不动；
  页面局部 class 不该被骨架令牌牵动。
  顺带量窄屏横向溢出（320 / 393px）。

### 修：窄屏横向溢出（新尺子量出来的既有缺口）

- `date-range.css` 的 `.drange__input` **漏了 `box-sizing: border-box`** ——
  `input` 的 UA 盒模型是 content-box，`width: 100%` 只是内容宽，
  加上 padding 12×2 + border 1×2 实际盒宽比容器多 **26px**
  ⇒ 393px 视口下 `scrollWidth 403 > 393`。
  全库 `box-sizing` 只出现过 5 次，都是某处临时补的 ⇒ 谁记得谁没事，谁忘谁溢出。
  修法两条：组件自己补 `border-box`（组件正确性不能依赖宿主引了骨架）；
  骨架里加 `.page * { box-sizing: border-box }`（只挂 `.page`，不做全局 reset）。
- `input/demo` 的 `minmax(320px, 1fr)` → `minmax(min(320px, 100%), 1fr)`
  （窄于 320px 时轨道不缩 ⇒ 溢出 21px）。
- `pagination.css` 的 `.pagination__list` 补 `flex-wrap: wrap`
  （父级 `.pagination` 早就写了，页码列表自己没写 ⇒ 溢出 7px）。
- `scrollbar-demo` 的两张表加横向滚动容器（等宽标识符不可断行 ⇒ 溢出 21px）。
- `model-viewer` 同因（溢出 9px）已随列宽收敛消失。

⚠️ **一处已知未修**：`popover/demo.html` 的 `--end` / `--bottom` 演示。
浮层是绝对定位、按锚点**外侧**弹出（最小 200px），窄屏上锚点右侧没有 200px 空间，
而本库刻意不做 JS 落点检测（定位靠 CSS、不靠测量）
⇒ 关闭状态的浮层仍占着滚动溢出区，把整页撑出横向滚动。
门禁里以**显式例外**打印（每次都印，不静默）；修法见脚本注释。

### 补：呈现适配层的五条判据**此前一次都没被执行过**

`adapters/presentation/check.js` 声称守五条判据（版面必须已登记 / 单页元素 ≤ 12 /
非封面页必须有标题 / 标题层级不跳级 / 禁 `.slide-N` 这类页面级选择器），
而 `core-boundary` 只验了 `to-doc.js` 的往返 ⇒ **`check.js` 从来没被任何门禁跑过**。
读 README 的人会以为有人在看，实际没人看 —— 这是 I-10 的第 5 个实证，
也是最难发现的一类：它连"通过"报告都不产出。

- 新增 `05-audit/presentation-gate.py`（已接入 `check-all.sh`）：
  合规 deck（`fixtures/deck-ok.json`）必须过；违规 deck（`fixtures/deck-bad.json`）
  必须红，且**五条判据各命中一次**（少一条就红 ⇒ 判据被删/改文案立刻暴露）；
  `check.js` 的 `MAX_PER_SLIDE` 必须等于 `deck.schema.json` 的 `nodes.maxItems`
  （两个真值源，改一处忘一处就成了"文档说 12、代码放 20"）。
- 反向控制：把上限放宽到 999 / 去掉 `.slide-` 正则 / 把 schema 改成 8
  ⇒ 门禁必须认出对应判据已失效。

⚠️ 本版**没有**新增任何 PPT 能力：没有凭空造适配层，
`adapters/presentation/` 是既有的、只是第一次被真的跑起来。

### 修：tooltip 的左右方位**根本没有小三角**，而且落点算错了

两处都是**静默**的：不报错、门禁不红，只是"看着不太对"。

1. **类名对不上**：`tooltip.js` 的 `place='left'|'right'` 拼出 `tooltip--left` /
   `--right`，而 `tooltip.css` 与契约 `ai/components.json` 里只有
   `--inset-inline-start` / `--inset-inline-end` ⇒ 这两个方位的 `::after`
   四条边全是 transparent ⇒ **没有小三角**。演示页 `p-left` / `p-right` 正在用。
   修：`place` 按书写方向换算（物理左在 LTR 是内联起点、在 RTL 是内联终点），
   并新增 `start` / `end` 两个逻辑方位。
2. **量的时候元素还没进 DOM**：`show()` 先读 `getBoundingClientRect()` 再
   `appendChild` ⇒ 游离元素拿到全 0。实测后果：
   `top` 方位的气泡与锚点**完全重叠**（tip.top 398 == anchor.top 398，
   正确值应是 364），`left` / `right` 上下偏半个身位。
   修：先挂上去、藏起来量，量完再显示。顺带给 `top` 补了水平居中
   （原来只有 `bottom` 居中，`top` 的 left 是静态位置，实测偏 16px）。
3. **RTL 尖角指反**：CSS 里 `--inset-inline-start` 配的是物理
   `border-left-color`。小三角是"给哪条边上色、尖角就指向反方向"，
   RTL 下左边变成内联终点 ⇒ 尖角指向气泡外侧。改成
   `border-inline-start-color` / `border-inline-end-color`。

配套：
- `tooltip-check.js` 新增判据⑥：在真浏览器里量 `::after` 的四条边 ——
  LTR/RTL × left/right 四个组合必须**各恰好一条边有色，且 RTL 落在相反的物理边**
  （修之前是 0 条）。判据写完后先跑一次确认它会红，才动手改代码。
- `rtl-check.js` 的物理属性词表补上 `border-left-color` / `border-right-color`
  —— 原来只收 margin/padding/left/right/text-align，**边框上色边漏了**，
  这正是它能静默到现在的原因。已反向控制（注入 1 处 ⇒ 门禁报 1 处）。

> 体积：`tooltip.js` 1.7 → 2.6 KB，`tooltip.css` 1.5 → 1.7 KB ⇒ 单文件容差（5%）
> 超了。成因可归因：新增 `resolve()` 方位换算 + 逻辑定位 + 两条"为什么"注释。
> 全库 gzip 177.2 → 178.3 KB（+0.62%，预算内）⇒ 已重录基线。

### 补：`check-all.sh` 的静态服务加 canary（"量另一棵树"第三次复发）

实测第三次栽在同一个坑上，这次是**运行器自己**：

1. 源仓库目录里手动起过一个 `http.server` 且没关；
2. 随后在一个**克隆副本**里跑全量验收；
3. 运行器探测到 8000 已通 ⇒ 打印「复用已在跑的服务」⇒
   100 多道浏览器门禁量的全是**源仓库**。

症状极具迷惑性：**107 道 PASS，只有 `selftest` 红** ——
因为它要现生成临时文件，在别人的根目录下 404。若不是它红，这就是一次完美的假绿。

修：拉 `index.html` 与本地**字节比对**（不是看返回码）。不一致 ⇒ `exit 2`，
并明确写出"继续跑下去量的就不是这份代码"。
反向控制：另起一棵假树占住 8000 ⇒ 运行器报「另一棵树」并退出 2（已实测）。

⭐ 三次复发的共同点：**"服务在跑"不等于"在跑这一份代码"**。
判据必须是**字节**，不能是**连通性**。

### 为什么可以重录视觉基线

31 页大小全部变化（页面高度 ±30 ~ ±150px）。变化**来源已逐条归因**：
标题阶梯、导语字号、列宽、页面框内边距、以及上面那条盒模型修复。
判据不是"看着像"，而是：`skeleton-lever-check` 证明三个杠杆每页都生效、
横向无溢出；`shell-gate` 证明没有第二份骨架定义；
余下 60+ 道行为契约全绿。此前 0.4.1 已证明过"改输入→输出完全没动"
是门禁在量另一棵树，那次之后截图门禁改用 OS 分配端口 + canary 字节比对。

---

## [0.4.1] - 2026-10-07

### 修掉一个 19 处、静默了很久的 bug：`border-inset-inline-*`

全库 19 处写的是 `border-inset-inline-start` / `-end` ——
**这不是一个存在的 CSS 属性**（正确的是 `border-inline-start` / `-end`）。
机械验证：`CSS.supports()` 两种形式 + `element.style.setProperty()` 三处一致返回
`false`；而 `border-inline-start` 三处都接受（带 `var()` 也成立）。

后果：这些边框**从来没有被渲染过**。而配套的
`border-left-color: var(--accent)` 只是给一条 **0 宽、style:none** 的边上色
⇒ 目录当前项指示条、引用块竖线、树形导引线、列表 hover 线、纵向选项卡选中线
**全部看不见**。

受影响 10 个组件：nav / content / tree / list / tabs / accordion / drawer /
popover / date-range / model-viewer。

⚠️ 为什么过去没被发现：写错属性名**不报错、不影响解析**，
lint / 注释平衡 / 令牌解析全认为这一行正常；33 道行为契约验的是
"能不能点、焦点在哪"，**验不了观感**；唯一能发现它的是视觉回归，
而视觉回归当时正在假绿（见下一节）。

修复：一律改用逻辑属性，配套的 `border-*-color` 也一并改
⇒ RTL 下不会着错边（物理 `border-left-color` 不跟着翻转）。

顺带修掉同类一处：`scrollbar.css` 写了 `border-width: 2px solid transparent`
（`border-width` 只吃宽度，那是 `border` 简写的值）⇒ 整条被丢弃。
改成 `border` 简写，并补 `background-clip: content-box`
（否则底色画到透明边框底下，看上去**完全没变细**）。

### 新增门禁 `css-validity`（判据来自浏览器自己）

每条声明交给 `CSS.supports(prop, value)` 判定 ——
**不手写属性白名单**：手写的那份是第二份真相源，必然漂移（INVARIANT I-7）。

三档，避免误伤：无前缀却不认 ⇒ **FAIL**；`-webkit-` 不认 ⇒ **WARN**
（实测 `-webkit-overflow-scrolling` 是 Safari 专有，Chromium 从未实现）；
他厂前缀（-moz/-ms/-o）⇒ 跳过并计数（本机无从判定，不假装有结论）。

同一道门禁还查 **`var()` 悬空引用**：引用了全库从未定义、且**没有兜底**的
自定义属性 ⇒ 该声明在计算值阶段被整条丢弃（同一种静默失效）。
有兜底的不算错 —— 那是刻意留的扩展位（`--spark-c` 等 5 处由 JS 或使用者写）。

自检 9 条，含反向控制（坏夹具必须判红、好夹具必须判绿）。

### 修掉三处**门禁自身**的失效（比上面的 bug 更危险）

- **视觉回归可能在测另一棵树**（本次就是这样被发现的：CSS 修好后
  diff 数字**一字未变**）。`shot-baseline.py` 用固定端口 8000 起静态服务，
  端口被占时子进程立刻静默退出，`Popen` **不报错**、父进程毫无察觉
  ⇒ 所有截图来自那个残留进程。实测本机挂着一个残留 http.server，
  服务的是**另一个目录**。
  ⇒ 改用**操作系统分配端口**（bind 0，物理上不可能撞车）+ canary 校验
  （拉一个文件与磁盘字节比对，确认连上的是本仓库）。
- **「基线是否过期」漏掉 5 个文件**：指纹 glob 是 `0*/*/*.css`（三段），
  匹配不到 `01-tokens/tokens.css` 这类二级路径 ⇒ **只改令牌时指纹纹丝不动**，
  diff 出现了却没人知道为什么。⇒ 改为遍历库目录，并把会改变渲染的
  JS / HTML 一并纳入（改了 tree.js 的 DOM，观感一样会变）。
- **8 个组件根本没有视觉基线**：tabs / accordion / popover / progress /
  skeleton / pagination / model-viewer / sparkline 有 CSS、有 demo，
  却不在受管页面里 ⇒ 改坏了无人报警（tabs.css 这次恰好在改动范围内）。
  已补齐到 **31 页**。

### 基线已按「有意变更」流程重录（31 页，录完即测 31/31 一致）

重录前做过三方比对核实不是回归：

| 页面 | 基线 vs 基线所属提交的代码 | 该提交的代码 vs 现在 |
|---|---|---|
| card / button / overlay | 不一致（2299 / 7473 / 286 px） | **0 px** |

⇒ 这三页**当前代码与基线所属提交逐像素完全一致**，也就是说它们从没变过，
是那份**基线 PNG 本身录于更早的状态**；states / form-validation 的差异
来自有意改的演示文案（`.is-success` → `data-state="success"`、
`.is-dirty` → `data-dirty`）；list 的左侧指示条是
「曾经正常 → 被写坏 → 本次修好」，所以现在反而更接近旧基线。

基线戳现在也记录录制时的 `head`，下次能直接对上"这份基线属于哪份代码"
（这次就是因为只能看出"不一样"、答不出"差在哪"，才查了很久）。

### 体积

无新增 CSS，仅修正既有声明 ⇒ 体积无变化（基线重录不影响产物）。

---

## [0.4.0] - 2026-10-07

> 0.3.0 之后的所有工作一次性发布（0.3.1 未对外发布，故不单列一节）。
> 本次含 **2 处不兼容变更**，见最末一节。

### 修掉两个**真浏览器实测**才看得见的 bug

建立机器可读令牌索引（`ai/tokens.json`）时顺带发现的，
两个都**不报错、页面能显示、门禁全绿**，但功能已经坏了：

- **`--switch-on` 在浅色模式下是空的**
  原因：`tokens.css` 里一段注释**缺开头**，第二行只有一个收尾符 ⇒
  CSS 的错误恢复把紧跟其后的 `--switch-on` 当成"坏声明"跳过了。
  ⇒ 开关组件在浅色下没有轨道色。
- **`--surface-raised` 只在暗色段定义**
  ⇒ `background: var(--surface-raised)` 在浅色下整条失效、计算值**完全透明**。
  实测受影响组件 6 个：combobox / popover / select / dropdown / tooltip / table。
  ⚠️ 这条在 `10-review/ios/index.html` 里**早就记过**，但当时只在那一页绕开
  （换个令牌），**没修根因** ⇒ 其余 5 个组件一直在踩。

### 新增：机器可读契约（对标 Open Props / Primer）

- `ai/components.json` —— 27 个组件的**结构化契约**：
  插槽（BEM 元素名即插槽名）、变体、状态、成熟度、专属门禁、ARIA
- `ai/tokens.json` —— 106 个浅色 + 30 个暗色令牌，
  `$value` / `$type` 按 W3C Design Tokens 草案形状，可被 Figma / Style Dictionary 直接消费
- 两者均由 `05-audit/gen-ai-contract.py` **从源码生成**，`--check` 已接门禁
  ⇒ 改了源码忘记重新生成就红（真值只有一份：CSS）

### 组件成熟度（对标 Primer 的 Alpha/Beta/Stable）

成熟度**算出来**的，不是拍的：

- `stable`：有 demo + 专属门禁 + 状态全部用 `data-*` 表达
- `beta`：仍有用 `is-*` class 表达的状态 ⇒ 违反不变式 I-8
  （状态不在 DOM 上，JS 改坏就静默错乱）

⇒ 约束力不再一刀切：模型变强时放宽的是 beta 区，stable 区一个字不动。

⭐ **本次状态收敛完成后，27 个组件全部达到 `stable`** ——
成熟度是**算出来的**（`ai/components.json` 由 `gen-ai-contract.py` 生成），
不是谁把 beta 改成了 stable。之前的 11 个 beta，卡的就是 I-8 这一条。

### 新增门禁（4 道）

- `theme-sync`：`theme-toggle.js` 与 `tokens.css` 同步
  🔴 **这条本来就该在，但一直没接进 check-all.sh**，而脚本自己的文档还写着
  「--check 已接进门禁 ⇒ 漂移会变红」⇒ 于是它真的漂移了（28 vs 27 个暗色令牌），
  门禁一声不响。**文档说做了、实际没接，比没做更危险。**
  顺带把挑令牌的**白名单**换成**差集规则**（暗色值与浅色不同就复制）——
  白名单永远还会漏，`--skeleton-bg` / `--text-on-solid` 就是这么丢的。
- `ai-contract`：机器可读契约与源码一致
- `token-parse`：孤儿注释收尾符 / `var()` 引用缺失 / 浏览器复核关键令牌
- `comment-balance` **重写**：原来是**数 `/*` 和 `*/` 的个数**，
  实测放过了一个真 bug（一处缺开头 + 一处嵌套，两个错误方向相反正好抵消）
  ⇒ 修好之后它反而报红 —— **它在惩罚修复**。改成真扫描器（跳过字符串与 JS 正则）。

---

### 0.4.0 的第二部分：规范分层、状态收敛、纯 CSS 暗色

### 🔴 规范分成三层（Invariant / Contract / Guidance）

起因是一个真实的两难：**今天的约束会变成明天的天花板。**
约束写死 ⇒ 模型变强了也放不开；写活 ⇒ 没有基准，每次都重新吵一遍。

拆法：

| 层 | 文件 | 性质 | 改它需要 |
|---|---|---|---|
| **不变式** | `docs/INVARIANT.md` | 客观事实，永不变 | 物理定律变了 |
| **契约** | `ai/*.json` + `API.md` | 约定，随版本变 | 发个版本 |
| **建议** | `docs/GUIDANCE.md` | 工作建议，可整份推翻 | 什么都不需要 |

⇒ 放宽约束时动的是 Guidance；Invariant 一个字不动。
`05-audit/invariant-gate.py` 守着第一层的边界（出现组件名 / 令牌名 /
版本号 / 档位名 / 建议性措辞 ⇒ 红）。

配套：

- `docs/BENCHMARK.md` —— 对标 Pico / Radix / Open Props / Web Awesome / Primer，
  每一条写清"学什么、不学什么、**为什么不学**"
- `docs/GUIDANCE.md` —— 5 条建议，**每条都写明"什么时候可以删掉它"**

### 修掉一个只在**真暗色**下才暴露的链接 bug

`03-patterns/content` 的链接规则写的是 `.prose > a`（**直接子元素**）
⇒ 正文里的链接几乎都在 `<p>` 里，一个都没被选中，落到浏览器默认蓝
`rgb(0,0,238)`，暗色下对比度 **1.91:1**（需 4.5）。

更糟的是旁边还有一条"补救"规则 `.content a` —— 而 `.content` 这个类名
在全库 **0 处出现**（本组件的根类是 `.prose`）⇒ 整段是死的，
且它的注释还写着「.content 是本组件的根」。
⇒ 于是"链接已经处理过"这个判断一直是假的。

亮色下默认蓝看着"还能看"，所以一直没人发现。
是 `dark-contrast` 在真暗色下实测抓出来的。

### 🔴 状态表达统一为 `data-*`（0.4.0 不兼容变更之一）

发现的是一个**已经随发布版出去的 bug**，不只是风格问题：

1. CSS 里长期同时写着两套：
   `.combo__field.is-disabled` **和** `.combo__field[data-state="disabled"]`，
   但 JS **只加前者** ⇒ `API.md` 明明写着"请改用 `data-state`"，
   而那个分支**从来不会被设上** —— 承诺了一个不工作的 API。
2. 一次半自动改写把 `.a.is-disabled .b` 拆成
   `.a.is-disabled, .a[data-state="disabled"] .b` ⇒ 前半截**丢了后代选择器**，
   规则落到容器自己身上，真正该变灰的 `.b` 再也没有这条样式。
   受影响：`combobox` 的禁用态输入文字与标签删除按钮、`button` 的 success 态
   label/spinner 反转。

⇒ 收敛为一套：`data-state`（状态枚举）/ `data-dirty`（正交标记）/
`data-scroll-locked`（`<body>` 锁滚动）。`is-*` 选择器全部删除。
`API.md` 里给了逐字替换的迁移表。

### 🔴 强制暗色改为纯 CSS（0.4.0 不兼容变更之二）

过去：JS 往 `:root` 写 **30 条 inline 属性**。
代价：inline style 压过**一切**样式表 ⇒ 使用者改 `--surface` 只能加 `!important`
（不变式 I-4）。为了一个开关，把整个配色层抬到了样式表之上。

现在：CSS 自己表达，JS 只翻属性。

```css
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { … } }
:root[data-theme="dark"] { … }            /* 由 theme-sync.py 生成 */
```

- 真值仍然只有一份（`@media` 段），`[data-theme]` 段由
  `05-audit/theme-sync.py` **生成**，`--check` 已接门禁 ⇒ 漂移会红
- `theme-toggle.js` **不再含任何色值**（门禁逐字检查：hex / rgb / hsl 一律红）
- 新增 `theme-css` 门禁：真浏览器里跑四种组合，且**不加载 `theme-toggle.js`**
  ⇒ 证明"没有 JS 也成立"

### 机器可读契约的配套能力

- `ai/validate.js` + `ai/cli.js` —— 零依赖校验器与命令行
  （`ai check / validate / diff / patch / components / tokens / profile / capabilities`）
- **Profiles** `creative / standard / strict` —— 门槛不同。
  门禁证明它有鉴别力：**同一份文档在 strict 下的报错数必须多于 creative**
- **Patch API** —— 对**语义 ID** 的 create/update/move/delete/replace；
  `move` 只改挂载关系、不碰内容；非法操作 ⇒ 文档**字节级不变**
- **能力协商** `ai/capabilities.json` —— 按声明的能力给可用操作集，
  **不按模型名分支**
- **前向兼容** `extensions: {}` —— 旧版校验器遇到未知扩展只忽略，不判非法
- `adapters/presentation/` —— 呈现形态（演示文稿）语义**不进核心**，
  走适配层；`core-boundary` 门禁守着核心里 0 命中
- `benchmark/` —— 10 类编辑意图的兼容性基准骨架（**当前没有任何模型实测记录**，
  这是诚实的现状，不是成果）

### 新增门禁（6 道）

`ai-layer` · `invariant` · `benchmark` · `core-boundary`
· `cascade-layer` · `theme-css`（浏览器）

外加两处**门禁自身的判别力修复**：

- `leak-scan` 的「工作日期戳」原来只查**行首带注释标记**的行 ⇒
  块注释里的缩进行一条都查不到（实测漏了 4 处，都已随发布版出去）。
  改成跨行跟踪块注释状态 ⇒ 立即又抓出 5 处，现已清零。
- `invariant-gate` 的自检原来没测「档位名」这一条 ——
  而它恰恰是唯一在真实运行中触发过的判据。已补。

### 体积

- 令牌多了一份 30 条的 `[data-theme="dark"]` 段 ⇒ `tokens.css` +4.7%
- 总体积 gzip **+0.4 KB（+0.23%）**
- 已按"有意变更"流程重录基线，不是把阈值调大

---

## [0.3.0] - 2026-10-06

### 新增

- **暗色模式**（`prefers-color-scheme: dark`）：21 个令牌，
  全部按 WCAG 公式计算，**不是把浅色反过来**——
  `--accent` 在暗色下**变亮**（深底上深色看不见）、
  `--text-on-accent` **翻转**为深字（按钮变亮 ⇒ 白底白字）。
  `05-audit/dark-gate.py` 守住文字 AA 与分层可见。
- **i18n 度量令牌** `--measure-*`：按 `:lang()` 切换单位
  （CJK 用 `em`、拉丁用 `ch`、RTL 与连字语言各一套）。
  实测中/英/日/阿四语言，标题均 ≤ 2 行。
- **统一检查入口** `bash 05-audit/check-all.sh`（75 道门禁一条命令，
  `MODE=fast` 只跑跨平台安全的静态检查）
- **自停服务器** `bash 05-audit/with-server.sh <命令>`——
  起服务器、跑命令、**一定停掉**（trap 绑退出路径）
- **结构依赖清单** `05-audit/struct-deps.sh`（改 HTML 结构前先跑）
- 组件零依赖；验证工具（puppeteer-core）装在库外

### 新增门禁（8 道）

`hover-gate` · `measure-gate` · `license-gate` · `numeric-gate`
· `dark-gate` · `hardcode-gate` · `reuse-check` · `accent-gate`

每道都做过**判别力验证**（构造已知失败，确认工具抓得到）。

### 修复

- **勾选框点不动 / 框是空的**：改结构后 7 处 `+` 选择器失效（自白勾在白底上不可见）
- **错误提示永远在**：`.form--has-summary` 把空元素也显示了
- **中文标题被挤成三行**：`13ch` 实际只能放 6 个汉字
- **左侧竖条 / 等宽并排 / 大面积饱和色**：去 AI 味
- **文档与实现脱节**：同步 4 处色值、撤掉 5 条"看起来有道理但做不到"的假原则
- **版权**：清掉 2 处逐字外部引用，登记 5 条外部方法论来源

### 已知边界

- 浏览器只在 Chrome / Edge（Chromium）验过
- 屏幕阅读器未做真人验证（只能验结构层）
- 移动端只有 Chrome 模拟，无真机

