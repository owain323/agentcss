import type {
  PaginationLabels,
  UploadLabels,
  DrawerLabels,
  OverlayLabels,
  SelectLabels,
  ComboboxLabels,
  TreeLabels,
  DropdownLabels,
  DateRangeLabels,
  NavLabels,
  BarText,
  ModelViewerLabels,
} from '../types/index.d.ts';

export interface LocaleBundle {
  pagination: Required<PaginationLabels>;
  upload: Required<UploadLabels>;
  drawer: Required<DrawerLabels>;
  overlay: Required<OverlayLabels>;
  select: Required<SelectLabels>;
  combobox: Required<ComboboxLabels>;
  tree: Required<TreeLabels>;
  dropdown: Required<DropdownLabels>;
  dateRange: Required<DateRangeLabels>;
  nav: Required<NavLabels>;
  bar: Required<BarText>;
  modelViewer: Required<ModelViewerLabels>;
}

export declare const en: LocaleBundle;
export declare function setLocale(locale: Partial<LocaleBundle> | null): void;
export declare function getLocale(): Partial<LocaleBundle> | undefined;
export declare function getLocale<K extends keyof LocaleBundle>(component: K): LocaleBundle[K] | undefined;
export default en;
