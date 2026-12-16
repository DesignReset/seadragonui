import type { Component, Root } from '../_base/types.js';

export interface SliderOptions {
  root?: Root | null;
  /** `{v}` is the value. Default `'{v}'`. */
  template?: string;
  format?: ((value: number, input: HTMLInputElement) => string | number) | null;
  onChange?: ((value: number, slider: SliderInstance) => void) | null;
}

export interface SliderInstance {
  el: HTMLElement;
  input: HTMLInputElement;
  output: HTMLElement | null;
  value(): number;
  /** Draw again after setting `input.value` from a script. */
  paint(): void;
  destroy(): void;
}

export interface SliderEventMap {
  'slider:change': CustomEvent<{ slider: SliderInstance; value: number }>;
}

export declare const Slider: Component<SliderOptions, SliderInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends SliderEventMap {}
}

export declare const create: typeof Slider.create;
export declare const get: typeof Slider.get;
export default Slider;
