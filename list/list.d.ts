import type { Component, Root } from '../_base/types.js';

export interface ListOptions {
  root?: Root | null;
  mode?: 'single' | 'multi' | (string & {});
  onChange?: ((list: ListInstance, detail: ListChangeDetail) => void) | null;
}

export interface ListInstance {
  el: HTMLElement;
  rows: HTMLElement[];
  /** The first chosen value, or `null`. */
  value(): string | null;
  values(): string[];
  select(value: string | number): ListInstance;
  deselect(value: string | number): ListInstance;
  toggle(value: string | number): ListInstance;
  clear(): ListInstance;
  refresh(): ListInstance;
  destroy(): null;
}

export interface ListChangeDetail {
  list: ListInstance;
  value: string | null;
  values: string[];
  rows: HTMLElement[];
}

export interface ListEventMap {
  'list:change': CustomEvent<ListChangeDetail>;
}

export declare const List: Component<ListOptions, ListInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends ListEventMap {}
}

export declare const create: typeof List.create;
export declare const get: typeof List.get;
export default List;
