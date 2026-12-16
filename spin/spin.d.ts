import type { Component, Root } from '../_base/types.js';

export interface SpinOptions {
  root?: Root | null;
  /** Keep the value between `min` and `max`. Default `true`. */
  clamp?: boolean;
  /** Keep stepping while a button is held. Default `true`. */
  repeat?: boolean;
  /** Milliseconds before repeating starts. */
  delay?: number;
  interval?: number;
  /** The interval once it has sped up. */
  fast?: number;
  /** Steps before it has sped up. */
  ramp?: number;
  onChange?: ((spin: SpinInstance, detail: SpinChangeDetail) => void) | null;
}

export interface SpinBounds {
  min: number | null;
  max: number | null;
  /** `null` for `step="any"`. */
  step: number | null;
  /** What one press adds. */
  by: number;
}

export interface SpinInstance {
  el: HTMLElement;
  input: HTMLInputElement;
  value(): number | null;
  bounds(): SpinBounds;
  /** Returns whether the value changed, as the next three do. */
  set(value: number): boolean;
  step(times: number): boolean;
  up(): boolean;
  down(): boolean;
  destroy(): null;
}

export interface SpinChangeDetail {
  spin: SpinInstance;
  value: number;
  previous: number | null;
  cause: string;
}

export interface SpinEventMap {
  /** Cancel it to keep the old value. */
  'spin:change': CustomEvent<SpinChangeDetail>;
}

export declare const Spin: Component<SpinOptions, SpinInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends SpinEventMap {}
}

export declare const create: typeof Spin.create;
export declare const get: typeof Spin.get;
export default Spin;
