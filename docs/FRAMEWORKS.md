# 在 React / Vue 等框架里用

> 本库**有意不提供框架组件**（README「明确不承诺的」）：契约是 **DOM 结构 + 类名 + data 属性 + 全局对象**，
> 框架只是「谁来创建这棵 DOM」的另一种方式。下面是把这份契约接进框架时**不会踩坑**的最小做法。
>
> ⚠️ **证据等级**：第 1、3 节里的事实由 `05-audit/lifecycle-gate.js` 对着源码断言；
> `agentcss/mount` + `agentcss/pure/*` + `agentcss/layered/*` + `agentcss/locales/en` 的完整挂载→交互→卸载→重挂循环
> 已由 `05-audit/framework-mount-smoke.js` 在真实浏览器中实测通过。

---

## 1 · 先知道：自动初始化只管「首屏就在 DOM 里」的元素

`Tabs` / `Accordion` / `Pagination` / `Nav` / `Upload` / `FormValidation` / `ShellNav` 等会在
`DOMContentLoaded` 时**扫一遍当时已有的** `[data-…]` 元素（完整清单与触发条件见 `API.md`「自动初始化」）。

框架里这意味着：

| 场景 | 结果 |
|---|---|
| 服务端渲染 / 首屏同步渲染好的元素 | 脚本加载时若 DOM 已在，被扫到 ✅ |
| **之后**才渲染出来的元素（路由切换、条件渲染、弹窗里的内容） | **不会被扫到** —— 渲染得完全正常，点了没有反应，也不报错 |
| 同一个元素被扫到又被你手动实例化 | 安全：`init()` 与构造函数都是**幂等**的（`API.md`「重复初始化是安全的」） |

⇒ **在框架里一律手动实例化，不要依赖自动扫描。** 幂等保证了两者撞上也不会双注册。

---

## 2 · 挂载与卸载：一个 hook 通吃

形态以 `API.md`「四种接入形态」为准（create / attach / construct / direct）。统一做法：
**在 effect 里挂载，在 cleanup 里卸载**。

```tsx
// create 形态（Select / Combobox / DateRange / Tree / Dropdown / Pagination）
function useLib<T>(make: (el: HTMLElement) => T, dispose?: (inst: T, el: HTMLElement) => void) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = ref.current!;
    const inst = make(el);
    return () => dispose?.(inst, el);
  }, []);
  return ref;
}

// 例：Select（create 形态，实例有 destroy()）
const ref = useLib(
  (el) => (window as any).Select.create(el, { label: '城市' }),
  (inst) => inst.destroy()
);
return <div ref={ref}>{/* 按 select 的 demo.html 写好 DOM */}</div>;

// 例：Tabs（construct 形态；用自己的实例 destroy()，见下表）
const ref = useLib(
  (el) => new (window as any).Tabs(el),
  (inst) => inst.destroy()
);

// 例：Tooltip（attach 形态；摘除走 Tooltip.detach，不是实例方法）
const ref = useLib(
  (el) => (window as any).Tooltip.attach(el),
  (_inst, el) => (window as any).Tooltip.detach(el)
);
```

Vue 同理：`onMounted` 里挂、`onBeforeUnmount` 里卸。

**卸载该调哪个，看这张短表**（比逐个翻源码快）：

| 全局 | 卸载 |
|---|---|
| `Select` `Combobox` `Dropdown` `Tree` `Popover` `Pagination` `Nav` `Upload` `ShellNav` `FormValidation` `Tabs` `Accordion` | 实例的 `destroy()`（幂等，可重复调）。前 10 个挂着 `document` 级监听，不摘会越挂越多；`Tabs` / `Accordion` 的监听在自己的元素上，但 `destroy()` 还会清掉 `root.xxxInstance` 标记 —— 不清的话同一个元素再 `mount` 会拿回**已死**的实例 |
| `Tooltip` | `Tooltip.detach(el)`（静态方法，不是实例方法） |
| `DateRange` | **没有公开的 `destroy`，也不需要**：监听都挂在自己的元素上（`document` 上只有一条 `DOMContentLoaded` 自动初始化），元素随框架卸载就一起回收（别在框架外另存它的引用） |
| `Overlay` `Drawer` | 直接调用形态，返回 `{ el, close }`：用 `close()` 关掉即清理，没有 `destroy` |

---

## 3 · 三条框架里特别容易错的

1. **不要让框架和库同时管同一棵子树的属性。** 库会改 `aria-*`、`hidden`、`tabindex`；
   虚拟 DOM 重渲染时若把这些属性当「它认为的值」写回，两边会打架。
   ⇒ 把库管的节点放进一个**稳定不重渲染**的容器（`React.memo` / Vue 的 `v-once` / 独立子组件），
   只让框架管容器的挂载与卸载。
2. **别在 `key` 变化时复用同一个 DOM 节点却不重建实例。** `key` 变了就是新元素，
   新元素需要新实例；旧实例必须在 cleanup 里卸掉。
3. **SSR：直接 `import` 是安全的，但不会自动初始化。** 在服务端没有 DOM 可扫，
   到客户端 `useEffect` 里再挂载（本文第 2 节就是这么做的）。

---

## 4 · 想要打包进 bundle，而不是 `<script>` 标签

```js
// 推荐（0.29.0 起）：纯净 ESM（不污染 window，支持 tree-shaking）+ 统一生命周期
import { mount } from 'agentcss/mount';
import { en, setLocale } from 'agentcss/locales/en';
import 'agentcss/layered/tokens.css'; // 可选 @layer 隔离版本，不与 Tailwind/Bootstrap 打架

setLocale(en);
const handle = mount('select', el, { label: 'City', options: [...] });
handle.destroy(); // 全部组件统一为幂等 destroy()

// 兼容旧版（仍通过 window.* 暴露）
import 'agentcss/esm/select';     // 逐个按需引入，体积最小
import { Select } from 'agentcss/esm';   // 聚合入口：整包收下，不会摇树（见 API.md）
```

`mount()` 有三条边界，不知道就会踩：

- **整包，不是按需**：它从 `pure/index.mjs` 取组件，所以会把 `mount()` 支持的全部 18 个组件
  一起带进产物。只要 `select` 就写 `import { Select } from 'agentcss/pure/select`
  —— 那是 1 个模块，与整包的体积比见 `dist/COSTS.md`（那儿的数字是生成物，不是手抄）。
- **同一元素只允许一个实例，且不可嵌套**：组件在元素上打 `xxxInstance` 标记，重复 `mount`
  会拿回同一个实例（不会叠加监听）。已经挂过的元素再挂同组件是**无操作**，不是"再挂一层"。
- **`handle.instance` 可能是 `null` 或一个清理函数**：`drawer` / `overlay-*` / `reveal` /
  `toc` 没有"实例对象"这个概念。**只依赖 `handle.destroy()`**，不要去读 `instance` 的字段。
  另外 `tooltip` 的第二个参数是**文案字符串**（`mount('tooltip', el, '提示文字')`），不是 opts 包。

不走 npm、直接拷文件进项目时，用 `npx agentcss ai add <组件…> --to <目录>`：
它生成的 `index.js` 就是一串 `import "./…js"` 副作用引入，打包器直接吃。
