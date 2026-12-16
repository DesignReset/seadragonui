import type { Component, Root } from '../_base/types.js';

export interface CheckboxOptions {
  root?: Root | null;
  onChange?: ((group: CheckboxInstance, state: CheckboxState) => void) | null;
}

export interface CheckboxState {
  checked: number;
  total: number;
  all: boolean;
  none: boolean;
  indeterminate: boolean;
  values: string[];
}

export interface CheckboxInstance {
  el: HTMLElement;
  /** The "select all" box, when the group has one. */
  all: HTMLInputElement | null;
  items: HTMLInputElement[];
  state(): CheckboxState;
  check(): CheckboxInstance;
  uncheck(): CheckboxInstance;
  toggle(): CheckboxInstance;
  refresh(): CheckboxInstance;
  destroy(): null;
}

export interface CheckboxEventMap {
  'checkbox:change': CustomEvent<{ group: CheckboxInstance; state: CheckboxState; source: string }>;
}

export declare const Checkbox: Component<CheckboxOptions, CheckboxInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends CheckboxEventMap {}
}

export declare const create: typeof Checkbox.create;
export declare const get: typeof Checkbox.get;
export default Checkbox;
