import type { Library } from '../types.js';

export interface AnchorOptions {
  /** A Floating UI placement. Default `'top'`. */
  placement?: string;
  offset?: number;
  flip?: boolean;
  /** Pixels to keep from the edge of the screen. `false` turns it off. */
  shift?: number | false;
  arrow?: Element | null;
  arrowPad?: number;
  strategy?: 'fixed' | 'absolute';
  /** Hide it when the reference scrolls out of view. */
  hide?: boolean;
  /** The `@floating-ui/dom` module, when it is not on `window`. */
  FloatingUIDOM?: Library;
}

export interface AnchorInstance {
  reference: Element;
  floating: HTMLElement;
  update(): void;
  /** Stop following, but leave it where it is. */
  release(): void;
  destroy(): void;
}

export interface AnchorApi {
  /** Keep one element beside another. `null` when Floating UI is not there. */
  attach(reference: Element, floating: HTMLElement, options?: AnchorOptions): AnchorInstance | null;
  /** Whether Floating UI was found. */
  available(): boolean;
  defaults: AnchorOptions;
}

export declare const Anchor: AnchorApi;

export default Anchor;
