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
  readonly instance: T;
  /** Idempotent teardown: cleans up listeners / detaches / closes overlay */
  destroy(): void;
}

export declare function mount<T = unknown>(
  name: MountableComponentName,
  el: HTMLElement | null,
  opts?: Record<string, unknown>,
): MountHandle<T>;

export declare const MOUNTABLE_COMPONENTS: readonly MountableComponentName[];
export default mount;
