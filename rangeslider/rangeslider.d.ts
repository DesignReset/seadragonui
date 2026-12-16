import type { Component, Library, NamedRef } from '../_base/types.js';

export interface RangeSliderOptions {
  min?: number;
  max?: number;
  /** Uneven steps, as `{ min: 0, '50%': 100, max: 10000 }`. Wins over `min` and `max`. */
  range?: Record<string, number | number[]> | null;
  /** One number is one handle; a list is several. */
  start?: number | number[] | null;
  step?: number | null;
  snap?: boolean;
  connect?: boolean | boolean[] | 'lower' | 'upper' | null;
  /** The least distance between handles. */
  margin?: number | null;
  /** The most distance between handles. */
  limit?: number | null;
  padding?: number | number[] | null;
  behaviour?: string;
  orientation?: 'horizontal' | 'vertical';
  direction?: 'ltr' | 'rtl';
  keyboard?: boolean;
  tooltips?: any;
  /** `'range'`, `'steps'`, `'count:5'`, or a noUiSlider object. */
  pips?: string | Record<string, any> | null;
  output?: boolean;
  /** As `'{0} to {1}'`. */
  template?: string | null;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  /** The thousands separator. */
  thousand?: string;
  /** The form field name. */
  name?: string | null;
  names?: string[] | null;
  /** Raw noUiSlider options, merged over the rest. */
  options?: Record<string, any> | null;
  /** The `nouislider` library, when it is not on `window`. */
  noUiSlider?: Library;
  /** Any change at all. */
  onUpdate?: ((slider: RangeSliderInstance, values: number[]) => void) | null;
  /** The reader let go. */
  onChange?: ((slider: RangeSliderInstance, values: number[]) => void) | null;
}

export interface RangeSliderInstance {
  el: HTMLElement;
  track: HTMLElement;
  output: HTMLElement | null;
  /** The noUiSlider instance. */
  slider: Library;
  fields: HTMLInputElement[];
  /** A number for one handle, a list for more. */
  get(): number | number[];
  /** `null` in a list leaves that handle where it is. */
  set(value: number | string | Array<number | string | null>): RangeSliderInstance;
  reset(): RangeSliderInstance;
  enable(): RangeSliderInstance;
  disable(): RangeSliderInstance;
  format(value: number): string;
  destroy(): null;
}

export interface RangeSliderEventDetail {
  slider: RangeSliderInstance;
  values: number[];
  raw: number | number[];
  formatted: string[];
}

export interface RangeSliderEventMap {
  'rangeslider:update': CustomEvent<RangeSliderEventDetail>;
  'rangeslider:change': CustomEvent<RangeSliderEventDetail>;
  'rangeslider:start': CustomEvent<{ slider: RangeSliderInstance; handle: number }>;
  'rangeslider:end': CustomEvent<{ slider: RangeSliderInstance; handle: number }>;
}

export interface RangeSliderComponent
  extends Component<RangeSliderOptions, RangeSliderInstance, NamedRef, Element | string> {
  all(): RangeSliderInstance[];
  defaults: RangeSliderOptions;
  readonly library: Library;
}

export declare const RangeSlider: RangeSliderComponent;

declare global {
  interface GlobalEventHandlersEventMap extends RangeSliderEventMap {}
}

export declare const create: typeof RangeSlider.create;
export declare const get: typeof RangeSlider.get;
export default RangeSlider;
