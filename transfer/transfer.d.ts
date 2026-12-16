import type { Component, NamedRef, Root } from '../_base/types.js';

/** `'chosen'` is another name for `'target'`. */
export type TransferSide = 'source' | 'target' | 'chosen';

export interface TransferOptions {
  root?: Root | null;
  /** The form field name for the chosen values. */
  name?: string | null;
  filter?: 'contains' | 'starts' | ((text: string, query: string, row: HTMLElement) => boolean);
  /** Text for an empty list. */
  empty?: string;
  onChange?: ((detail: TransferChangeDetail, transfer: TransferInstance) => void) | null;
  onSelect?: ((detail: TransferSelectDetail, transfer: TransferInstance) => void) | null;
}

export interface TransferInstance {
  el: HTMLElement;
  /** The values in the chosen list. */
  chosen(): string[];
  available(): string[];
  /** The highlighted values on one side. */
  selected(side?: TransferSide): string[];
  /** Returns the values that moved. */
  move(values: string[], direction?: 'left' | 'right'): string[];
  moveAll(direction?: 'left' | 'right'): string[];
  reorder(direction: 'up' | 'down'): string[];
  select(values: string[], side?: TransferSide): void;
  /** With no side, both. */
  clear(side?: TransferSide): void;
  search(query: string, side?: TransferSide): void;
  /** Returns the chosen values, or an empty list if nothing had changed. */
  reset(): string[];
  refresh(): void;
  destroy(): void;
}

export interface TransferChangeDetail {
  chosen: string[];
  /** Not there when the change was only a new order. */
  available?: string[];
  moved: string[];
  direction: 'left' | 'right' | 'up' | 'down' | 'reset';
}

export interface TransferSelectDetail {
  side: string;
  selected: string[];
}

export interface TransferEventMap {
  'transfer:change': CustomEvent<TransferChangeDetail>;
  'transfer:reorder': CustomEvent<TransferChangeDetail>;
  'transfer:select': CustomEvent<TransferSelectDetail>;
}

export declare const Transfer: Component<TransferOptions, TransferInstance, NamedRef>;

declare global {
  interface GlobalEventHandlersEventMap extends TransferEventMap {}
}

export declare const create: typeof Transfer.create;
export declare const get: typeof Transfer.get;
export default Transfer;
