import type { Component, Root } from '../_base/types.js';

export interface RatingOptions {
  root?: Root | null;
  /** How many stars. Default `5`. */
  max?: number;
  decimals?: number;
  /** `{v}` is the value and `{m}` the maximum. */
  label?: string;
}

export interface RatingInstance {
  el: HTMLElement;
  stars: HTMLElement;
  value(): number;
  /** Returns the value it settled on. */
  set(value: number | string): number;
  destroy(): void;
}

export declare const Rating: Component<RatingOptions, RatingInstance>;

export declare const create: typeof Rating.create;
export declare const get: typeof Rating.get;
export default Rating;
