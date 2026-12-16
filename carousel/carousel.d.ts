import type { Component, Root } from '../_base/types.js';

export interface CarouselOptions {
  root?: Root | null;
  loop?: boolean;
  autoplay?: boolean;
  /** Milliseconds between slides. Default `5000`. */
  interval?: number;
  /** Hold the slideshow while it is hovered or focused. Default `true`. */
  pauseOn?: boolean;
  onChange?: ((carousel: CarouselInstance, detail: CarouselChangeDetail) => void) | null;
}

export interface CarouselInstance {
  el: HTMLElement;
  track: HTMLElement;
  slides: HTMLElement[];
  index(): number;
  count(): number;
  playing(): boolean;
  /** Returns the index it is heading for. */
  goTo(index: number): number;
  next(): number;
  prev(): number;
  /** `false` when it was already playing, or reduced motion is on. */
  play(): boolean;
  pause(): boolean;
  destroy(): null;
}

export interface CarouselChangeDetail {
  carousel: CarouselInstance;
  index: number;
  previous: number;
  cause: string;
}

export interface CarouselEventMap {
  'carousel:change': CustomEvent<CarouselChangeDetail>;
  'carousel:play': CustomEvent<{ carousel: CarouselInstance }>;
  'carousel:pause': CustomEvent<{ carousel: CarouselInstance; cause: string }>;
}

export declare const Carousel: Component<CarouselOptions, CarouselInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends CarouselEventMap {}
}

export declare const create: typeof Carousel.create;
export declare const get: typeof Carousel.get;
export default Carousel;
