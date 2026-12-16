import type { Component, Root } from '../_base/types.js';

export type TableDirection = 'ascending' | 'descending' | 'none';

export interface TableOptions {
  root?: Root | null;
  /** A third click goes back to no sorting. Default `true`. */
  tristate?: boolean;
  onSort?: ((table: TableInstance, detail: TableSortDetail) => void) | null;
  onSelect?: ((table: TableInstance, detail: TableSelectDetail) => void) | null;
}

export interface TableSelection {
  rows: HTMLTableRowElement[];
  values: string[];
  checked: number;
  total: number;
  all: boolean;
  none: boolean;
  indeterminate: boolean;
}

export interface TableInstance {
  el: HTMLTableElement;
  sort(key: string, direction?: TableDirection): TableInstance;
  clearSort(): TableInstance;
  sortState(): { key: string | null; direction: TableDirection };
  selection(): TableSelection;
  selectAll(on?: boolean): TableInstance;
  clearSelection(): TableInstance;
  refresh(): TableInstance;
  destroy(): null;
}

export interface TableSortDetail {
  table: TableInstance;
  key: string | null;
  direction: TableDirection;
}

export interface TableSelectDetail {
  table: TableInstance;
  selection: TableSelection;
  source: string;
}

export interface TableEventMap {
  'table:sort': CustomEvent<TableSortDetail>;
  'table:select': CustomEvent<TableSelectDetail>;
}

export declare const Table: Component<TableOptions, TableInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends TableEventMap {}
}

export declare const create: typeof Table.create;
export declare const get: typeof Table.get;
export default Table;
