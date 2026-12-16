import type { Component, Root } from '../_base/types.js';

export interface ProgressOptions {
  root?: Root | null;
  /** `null` means the amount is not known. */
  value?: number | null;
  min?: number;
  max?: number;
  /** `'percent'`, `'value'`, `'fraction'`, or a function that returns the text. */
  format?: string | ((value: number, percent: number, progress: ProgressInstance) => string) | null;
  onChange?: ((progress: ProgressInstance, detail: ProgressChangeDetail) => void) | null;
}

export interface ProgressInstance {
  el: HTMLElement;
  value(): number | null;
  percent(): number | null;
  /** `null` means the amount is not known. */
  set(value: number | null): ProgressInstance;
  add(amount: number): ProgressInstance;
  reset(): ProgressInstance;
  destroy(): null;
}

export interface ProgressChangeDetail {
  progress: ProgressInstance;
  value: number | null;
  percent: number | null;
  indeterminate: boolean;
}

export interface ProgressEventMap {
  'progress:change': CustomEvent<ProgressChangeDetail>;
}

export declare const Progress: Component<ProgressOptions, ProgressInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends ProgressEventMap {}
}

export declare const create: typeof Progress.create;
export declare const get: typeof Progress.get;
export default Progress;
