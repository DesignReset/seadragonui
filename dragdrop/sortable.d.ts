import type { Component, Root } from '../_base/types.js';
import type { DragAccept } from './drag-core.js';

export interface SortableOptions {
  root?: Root | null;
  /** Lists with the same group can share items. */
  group?: string | null;
  /** A selector for what the drag may start from. */
  handle?: string | null;
  accept?: DragAccept | null;
  /** A selector for the items. `null` is every child. */
  item?: string | null;
  onSort?: ((sortable: SortableInstance, detail: SortableDetail) => void) | null;
}

export interface SortableInstance {
  el: HTMLElement;
  items(): HTMLElement[];
  indexOf(node: Element): number;
  move(node: Element, index: number): SortableInstance;
  /** The item a drop at this point would go before. `null` is the end. */
  insertionPoint(x: number, y: number, moving?: Element | null): Element | null;
  destroy(): null;
}

export interface SortableDetail {
  item: HTMLElement;
  from: HTMLElement;
  to: HTMLElement;
  oldIndex: number;
  newIndex: number;
  cause: string;
}

export interface SortableEventMap {
  'sortable:start': CustomEvent<{ item: HTMLElement; from: HTMLElement; oldIndex: number }>;
  /** Sent from the list it landed in. */
  'sortable:sort': CustomEvent<SortableDetail>;
  'sortable:cancel': CustomEvent<{ item: HTMLElement; from: HTMLElement; oldIndex: number }>;
}

export declare const Sortable: Component<SortableOptions, SortableInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends SortableEventMap {}
}

export declare const create: typeof Sortable.create;
export declare const get: typeof Sortable.get;
export default Sortable;
