import type { Component, Root } from '../_base/types.js';

export interface AlertOptions {
  root?: Root | null;
  /** Animation length in milliseconds. Default `180`. */
  duration?: number;
  /** Take the element out of the page once dismissed. Default `true`. */
  remove?: boolean;
  /** A selector for what gets focus afterwards. */
  returnFocus?: string | null;
  onDismiss?: ((alert: AlertInstance, reason: string) => void) | null;
}

export interface AlertInstance {
  el: HTMLElement;
  options: AlertOptions;
  /** Why it was dismissed, or `null` while it has not been. */
  reason: string | null;
  isOpen(): boolean;
  dismiss(reason?: string): AlertInstance;
  show(): AlertInstance;
  destroy(): null;
}

export interface AlertEventDetail {
  alert: AlertInstance;
  reason: string;
}

export interface AlertEventMap {
  /** Cancel it to keep the alert. */
  'alert:dismiss': CustomEvent<AlertEventDetail>;
  'alert:dismissed': CustomEvent<AlertEventDetail>;
}

export declare const Alert: Component<AlertOptions, AlertInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends AlertEventMap {}
}

export declare const create: typeof Alert.create;
export declare const get: typeof Alert.get;
export default Alert;
