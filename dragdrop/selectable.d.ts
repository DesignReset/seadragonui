import type { Component, Root } from '../_base/types.js';

export interface SelectableOptions {
  root?: Root | null;
  /** A selector for the items. `null` is every child. */
  item?: string | null;
  /** Drag a box around several. Default `true`. */
  lasso?: boolean;
  multi?: boolean;
  onChange?: ((selectable: SelectableInstance, detail: SelectableDetail) => void) | null;
}

export interface SelectableInstance {
  el: HTMLElement;
  items(): HTMLElement[];
  selected(): HTMLElement[];
  /** Pass `true` as well to add to what is already selected. */
  select(nodes: Element | ArrayLike<Element>, add?: boolean): SelectableInstance;
  toggle(node: Element): SelectableInstance;
  all(): SelectableInstance;
  clear(): SelectableInstance;
  destroy(): null;
}

export interface SelectableDetail {
  selected: HTMLElement[];
  added: HTMLElement[];
  removed: HTMLElement[];
  cause: string;
}

export interface SelectableEventMap {
  'selectable:change': CustomEvent<SelectableDetail>;
}

export declare const Selectable: Component<SelectableOptions, SelectableInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends SelectableEventMap {}
}

export declare const create: typeof Selectable.create;
export declare const get: typeof Selectable.get;
export default Selectable;
