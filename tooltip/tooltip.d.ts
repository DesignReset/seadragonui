import type { Component, Library, Root } from '../_base/types.js';

export interface TooltipOptions {
  root?: Root | null;
  /** A Floating UI placement. Default `'top'`. */
  placement?: string;
  offset?: number;
  /** Milliseconds before it shows. Default `120`. */
  openDelay?: number;
  closeDelay?: number;
  onShow?: ((tip: TooltipInstance) => void) | null;
  onHide?: ((tip: TooltipInstance) => void) | null;
  /** The `@floating-ui/dom` module, when it is not on `window`. */
  FloatingUIDOM?: Library;
}

export interface TooltipInstance {
  el: HTMLElement;
  trigger: HTMLElement;
  bubble: HTMLElement;
  show(): void;
  hide(): void;
  isOpen(): boolean;
  destroy(): void;
}

/** Cancel either one to stop it. */
export interface TooltipEventMap {
  'tip:show': CustomEvent<{ tip: TooltipInstance }>;
  'tip:hide': CustomEvent<{ tip: TooltipInstance }>;
}

export interface TooltipComponent extends Component<TooltipOptions, TooltipInstance> {
  hideAll(): void;
}

export declare const Tooltip: TooltipComponent;

declare global {
  interface GlobalEventHandlersEventMap extends TooltipEventMap {}
}

export declare const create: typeof Tooltip.create;
export declare const get: typeof Tooltip.get;
export default Tooltip;
