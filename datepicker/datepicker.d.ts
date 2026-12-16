import type { Component, Library } from '../_base/types.js';

export type DatepickerDate = Date | string | number;

export interface DatepickerRange {
  from: DatepickerDate;
  to: DatepickerDate;
}

/** Days to turn on or off: a named set, or a list. */
export type DatepickerRules =
  | string
  | Array<DatepickerDate | DatepickerRange | ((date: Date) => boolean)>;

export interface DatepickerPreset {
  label: string;
  get(): Date | Date[];
}

export interface DatepickerOptions {
  mode?: 'single' | 'multiple' | 'range' | 'time' | 'month' | 'week';
  /** Add a time row to the calendar. */
  time?: boolean;
  time24?: boolean;
  seconds?: boolean;
  minuteIncrement?: number;
  hourIncrement?: number;
  /** What the reader sees. `null` suits the mode. */
  format?: string | null;
  /** What the form submits. `null` is ISO. */
  valueFormat?: string | null;
  min?: DatepickerDate | null;
  max?: DatepickerDate | null;
  /** `'weekends'`, `'past'`, `'future'`, or a list of dates and ranges. */
  disable?: DatepickerRules | null;
  enable?: DatepickerRules | null;
  value?: DatepickerDate | DatepickerDate[] | null;
  inline?: boolean;
  static?: boolean;
  position?: string;
  presets?: boolean | 'range' | 'single' | DatepickerPreset[] | null;
  /** How many months to show side by side. */
  months?: number;
  weekNumbers?: boolean;
  /** `0` is Sunday, `1` is Monday. Default `1`. */
  firstDay?: number;
  clear?: boolean;
  icon?: boolean;
  allowInput?: boolean;
  closeOnSelect?: boolean;
  /** Raw flatpickr options, merged over the rest. */
  options?: Record<string, any> | null;
  /** The libraries, when they are not on `window`. */
  flatpickr?: Library;
  monthSelectPlugin?: Library;
  weekSelect?: Library;
  onReady?: ((picker: DatepickerInstance) => void) | null;
  onChange?: ((picker: DatepickerInstance) => void) | null;
  onOpen?: ((picker: DatepickerInstance) => void) | null;
  onClose?: ((picker: DatepickerInstance) => void) | null;
}

export interface DatepickerInstance {
  el: HTMLElement;
  input: HTMLInputElement;
  /** The flatpickr instance. */
  fp: Library;
  id: string;
  options: DatepickerOptions;
  setDate(value: DatepickerDate | DatepickerDate[] | null, fireChange?: boolean): DatepickerInstance;
  /** A list in range and multiple mode, otherwise one date or `null`. */
  getDate(): Date | Date[] | null;
  /** What the form submits. */
  value(): string;
  /** What the reader sees. */
  text(): string;
  clear(): DatepickerInstance;
  open(): DatepickerInstance;
  close(): DatepickerInstance;
  toggle(): DatepickerInstance;
  min(date: DatepickerDate | null): DatepickerInstance;
  max(date: DatepickerDate | null): DatepickerInstance;
  disable(rules: DatepickerRules): DatepickerInstance;
  enable(rules: DatepickerRules): DatepickerInstance;
  /** Set a flatpickr option. */
  set(key: string, value: any): DatepickerInstance;
  jumpTo(date: DatepickerDate): DatepickerInstance;
  /** Turn the field on or off. With no argument it flips. */
  enabled(on?: boolean): DatepickerInstance;
  destroy(): void;
}

export interface DatepickerEventDetail {
  dates: Date[];
  value: string;
  text: string;
}

export interface DatepickerEventMap {
  'datepicker:ready': CustomEvent<DatepickerEventDetail>;
  'datepicker:change': CustomEvent<DatepickerEventDetail>;
  'datepicker:open': CustomEvent<DatepickerEventDetail>;
  'datepicker:close': CustomEvent<DatepickerEventDetail>;
}

export interface DatepickerComponent extends Component<DatepickerOptions, DatepickerInstance> {
  defaults: DatepickerOptions;
  presets: { range: DatepickerPreset[]; single: DatepickerPreset[] };
}

export declare const Datepicker: DatepickerComponent;

declare global {
  interface GlobalEventHandlersEventMap extends DatepickerEventMap {}
}

export declare const create: typeof Datepicker.create;
export declare const get: typeof Datepicker.get;
export default Datepicker;
