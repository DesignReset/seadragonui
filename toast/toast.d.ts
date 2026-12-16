import type { ElementRef } from '../_base/types.js';

export type ToastPosition =
  | 'top-start' | 'top-center' | 'top-end'
  | 'bottom-start' | 'bottom-center' | 'bottom-end'
  | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top' | 'bottom';

export type ToastVariant = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

/** Page-wide defaults, for `Toast()`. */
export interface ToastOptions {
  position?: ToastPosition;
  /** Milliseconds on screen. `0` keeps it until it is dismissed. */
  duration?: number;
  /** What a second toast does. Default `'stack'`. */
  mode?: 'stack' | 'replace' | 'queue';
  /** How many may stack. Default `4`. */
  max?: number;
  variant?: ToastVariant;
  dismissible?: boolean;
  pauseOnHover?: boolean;
  /** Show the countdown bar. */
  progress?: boolean;
  /** Treat `text` as HTML. Only for text you wrote. */
  html?: boolean;
  /** Where the toasts are added. `null` is the body. */
  root?: Element | null;
}

export interface ToastAction {
  text: string;
  onClick?: (toast: ToastInstance) => void;
  /** `false` keeps the toast open after a click. */
  dismiss?: boolean;
}

/** One toast, for `Toast.show()`. */
export interface ToastShowOptions extends ToastOptions {
  text?: string;
  title?: string;
  /** `false` is no icon; a string is the markup inside an `<svg>`. */
  icon?: string | false | null;
  action?: ToastAction | null;
  className?: string;
  closeLabel?: string;
  live?: 'polite' | 'assertive';
  /** What gets focus back when the toast goes. */
  trigger?: HTMLElement | null;
  onShow?: ((toast: ToastInstance) => void) | null;
  onDismiss?: ((toast: ToastInstance, reason: string) => void) | null;
}

export interface ToastInstance {
  /** `null` while it waits in a queue. */
  el: HTMLElement | null;
  options: ToastShowOptions;
  region: string;
  /** `true` while it waits in a queue. */
  queued?: boolean;
  isOpen(): boolean;
  pause(): ToastInstance;
  resume(): ToastInstance;
  dismiss(reason?: string): ToastInstance;
}

export interface ToastEventMap {
  'toast:show': CustomEvent<{ toast: ToastInstance }>;
  /** Cancel it to keep the toast open. */
  'toast:action': CustomEvent<{ toast: ToastInstance }>;
  'toast:dismiss': CustomEvent<{ toast: ToastInstance; reason: string }>;
}

/** There is no `create` here; use `Toast.show()`. */
export interface ToastComponent {
  /** Set the page's defaults, and start the `data-toast-show` buttons. */
  (options?: ToastOptions): {
    show: ToastComponent['show'];
    dismissAll: ToastComponent['dismissAll'];
    defaults: ToastOptions;
  };
  /** Show one toast. `null` on the server. */
  show(options: ToastShowOptions): ToastInstance | null;
  /** With no position, every toast goes. */
  dismissAll(position?: ToastPosition): void;
  get(el: ElementRef): ToastInstance | null;
  positions: string[];
  defaults: ToastOptions;
  reset(): void;
  destroy(): void;
}

export declare const Toast: ToastComponent;

declare global {
  interface GlobalEventHandlersEventMap extends ToastEventMap {}
}

export declare const get: typeof Toast.get;
export default Toast;
