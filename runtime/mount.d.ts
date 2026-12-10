export type MountableComponentName =
  | 'select'
  | 'combobox'
  | 'date-range'
  | 'dropdown'
  | 'tree'
  | 'pagination'
  | 'popover'
  | 'form-validation'
  | 'accordion'
  | 'tabs'
  | 'upload'
  | 'nav'
  | 'tooltip'
  | 'toc'
  | 'reveal'
  | 'drawer'
  | 'overlay-dialog'
  | 'overlay-toast';

export interface MountHandle<T = unknown> {
  /**
   * 组件实例。**可能是 `null`**：`drawer` / `overlay-dialog` / `overlay-toast` /
   * `reveal` / `toc` 这几类没有「实例对象」这个概念，它们的清理入口已经收敛进
   * `destroy()`。⇒ **只依赖 `destroy()`，不要去读 `instance` 的字段。**
   * （`toc` 的 `instance` 是 `init()` 返回的清理函数，已被 `destroy()` 消费。）
   */
  readonly instance: T | null;
  /** Idempotent teardown: cleans up listeners / detaches / closes overlay */
  destroy(): void;
}

/**
 * `tooltip` 的第二个参数是**文案字符串**（不是 opts 包）。
 * 这不是笔误：`Tooltip.attach(el, text, place)` 的第二个形参本来就是文案。
 * 也接受 `{ text, place }`，以及退回到元素自身的 `data-tooltip` 属性。
 */
export declare function mount(
  name: 'tooltip',
  el: HTMLElement | null,
  text?: string | { text?: string; place?: string },
): MountHandle<unknown>;

export declare function mount<T = unknown>(
  name: MountableComponentName,
  el: HTMLElement | null,
  opts?: Record<string, unknown>,
): MountHandle<T>;

export declare const MOUNTABLE_COMPONENTS: readonly MountableComponentName[];
export default mount;
