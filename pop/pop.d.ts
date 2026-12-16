import type { Component, Library, NamedRef, Root } from '../_base/types.js';

export interface PopOptions {
  root?: Root | null;
  /** A Floating UI placement. Default `'bottom'`. */
  placement?: string;
  offset?: number;
  role?: string;
  /** Move focus into the panel on opening. Default `true`. */
  focus?: boolean;
  onShow?: ((pop: PopInstance) => void) | null;
  onHide?: ((pop: PopInstance) => void) | null;
  /** The `@floating-ui/dom` module, when it is not on `window`. */
  FloatingUIDOM?: Library;
}

export interface PopInstance {
  el: HTMLElement;
  trigger: HTMLElement | null;
  show(): void;
  hide(): void;
  toggle(): void;
  isOpen(): boolean;
  destroy(): void;
}

export interface PopEventMap {
  'pop:show': CustomEvent<{ pop: PopInstance }>;
  'pop:hide': CustomEvent<{ pop: PopInstance }>;
}

/** A string is the panel's id. */
export interface PopComponent extends Component<PopOptions, PopInstance, NamedRef> {
  show(ref: NamedRef): PopInstance | null;
  hide(ref: NamedRef): PopInstance | null;
}

export declare const Pop: PopComponent;

declare global {
  interface GlobalEventHandlersEventMap extends PopEventMap {}
}

export declare const create: typeof Pop.create;
export declare const get: typeof Pop.get;
export default Pop;
