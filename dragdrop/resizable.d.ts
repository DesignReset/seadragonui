import type { Component, Root } from '../_base/types.js';

export interface ResizableOptions {
  root?: Root | null;
  /** Sides and corners, as `'e s se'`, or `'all'`. */
  handles?: string;
  /** Width and height in pixels. Default `[48, 32]`. */
  min?: [width: number, height: number] | null;
  max?: [width: number, height: number] | null;
  /** Keep the proportions. */
  aspect?: boolean;
  grid?: [x: number, y: number] | null;
  /** `'parent'`, a selector or an element to stay inside. */
  containment?: string | Element | null;
  /** How far an arrow key moves an edge, in pixels. Default `8`. */
  step?: number;
  onResize?: ((resizable: ResizableInstance, detail: ResizableDetail) => void) | null;
}

export interface ResizableInstance {
  el: HTMLElement;
  size(): { width: number; height: number };
  resizeTo(width: number, height: number): ResizableInstance;
  reset(): ResizableInstance;
  destroy(): null;
}

export interface ResizableDetail {
  resizable: ResizableInstance;
  width: number;
  height: number;
  cause: string;
}

export interface ResizableEventMap {
  'resizable:start': CustomEvent<{ resizable: ResizableInstance; width: number; height: number }>;
  'resizable:resize': CustomEvent<ResizableDetail>;
  'resizable:end': CustomEvent<ResizableDetail & { cancelled: boolean }>;
}

export declare const Resizable: Component<ResizableOptions, ResizableInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends ResizableEventMap {}
}

export declare const create: typeof Resizable.create;
export declare const get: typeof Resizable.get;
export default Resizable;
