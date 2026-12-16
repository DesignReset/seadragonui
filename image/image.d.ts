import type { Component, Root } from '../_base/types.js';

export type ImageState = 'pending' | 'loaded' | 'failed';

export interface ImageOptions {
  root?: Root | null;
  /** The least time the placeholder stays, in milliseconds. */
  minShow?: number;
  onLoad?: ((image: ImageInstance) => void) | null;
  onError?: ((image: ImageInstance) => void) | null;
}

export interface ImageInstance {
  el: HTMLElement;
  img: HTMLImageElement;
  state(): ImageState;
  refresh(): ImageState;
  destroy(): null;
}

export interface ImageEventMap {
  'image:load': CustomEvent<{ image: ImageInstance; cached: boolean }>;
  'image:error': CustomEvent<{ image: ImageInstance; src: string }>;
}

export declare const Image: Component<ImageOptions, ImageInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends ImageEventMap {}
}

export declare const create: typeof Image.create;
export declare const get: typeof Image.get;
export default Image;
