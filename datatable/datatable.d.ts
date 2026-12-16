import type { Component, NamedRef, Root } from '../_base/types.js';
import type { PaginationInstance } from '../pagination/pagination.js';
import type { TableInstance } from '../table/table.js';

export type DataTableRow = Record<string, any>;

export interface DataTableColumn {
  /** The property of a row this column shows. */
  key: string;
  label?: string;
  /** How it sorts, for example `'number'`. */
  type?: string;
  align?: string;
  sortable?: boolean;
  /** Never folded and never hidden. */
  fixed?: boolean;
  /** Which columns fold away first when there is no room. */
  priority?: number;
  /** Return text or an element, or fill `cell` and return nothing. */
  render?: (value: any, row: any, cell: HTMLTableCellElement) => string | Node | void;
}

export interface DataTableColumnState {
  key: string;
  label: string;
  hidden: boolean;
  folded: boolean;
  fixed: boolean;
  priority: number;
}

export interface DataTableState {
  query: string;
  page: number;
  perPage: number;
  total: number;
  sort: { key: string | null; direction: string };
}

export type DataTableExportKind = 'csv' | 'copy' | 'print';

export interface DataTableOptions {
  root?: Root | null;
  columns?: DataTableColumn[] | null;
  rows?: DataTableRow[] | null;
  /** Where to load rows from, instead of the markup or `rows`. */
  url?: string | null;
  perPage?: number;
  page?: number;
  pageSizes?: number[];
  /** Milliseconds to wait after typing. Default `220`. */
  searchDelay?: number;
  /** Fold columns away when there is no room. Default `true`. */
  responsive?: boolean;
  /** The exported file's name, without the extension. */
  filename?: string;
  /** Extra query parameters for `url`. */
  params?: Record<string, any> | ((state: DataTableState) => Record<string, any>) | null;
  emptyText?: string;
  emptyHint?: string;
  errorText?: string;
  onSearch?: ((query: string, table: DataTableInstance) => void) | null;
  onPage?: ((page: number, table: DataTableInstance) => void) | null;
  onLoad?: ((rows: any[], table: DataTableInstance) => void) | null;
}

export interface DataTableInstance {
  el: HTMLElement;
  tableEl: HTMLTableElement;
  /** With no argument, the current query. */
  search(): string;
  search(query: string): DataTableInstance;
  /** With no argument, the current page. */
  page(): number;
  page(page: number): DataTableInstance;
  pages(): number;
  total(): number;
  /** With no argument, the current page size. */
  perPage(): number;
  perPage(count: number): DataTableInstance;
  /** Every row that passes the filter. */
  rows(): HTMLTableRowElement[];
  /** The rows on screen now. */
  visible(): HTMLTableRowElement[];
  /** Show or hide a column. */
  column(key: string, visible: boolean): DataTableInstance;
  columns(): DataTableColumnState[];
  state(): DataTableState;
  csv(): string;
  tsv(): string;
  export(kind: DataTableExportKind): DataTableInstance;
  table(): TableInstance | null;
  pager(): PaginationInstance | null;
  reload(): DataTableInstance;
  refresh(): DataTableInstance;
  destroy(): null;
}

export interface DataTableEventMap {
  'datatable:search': CustomEvent<{ query: string; count: number; shown: number; instance: DataTableInstance }>;
  'datatable:page': CustomEvent<{ page: number; pages: number; instance: DataTableInstance }>;
  'datatable:column': CustomEvent<{ key: string; hidden: boolean; instance: DataTableInstance }>;
  'datatable:load': CustomEvent<{ rows: number; total: number; page: number; instance: DataTableInstance }>;
  'datatable:error': CustomEvent<{ error: unknown; instance: DataTableInstance }>;
  /** Cancel it to stop the export. */
  'datatable:export': CustomEvent<{ kind: DataTableExportKind; rows: number; instance: DataTableInstance }>;
}

export declare const DataTable: Component<DataTableOptions, DataTableInstance, NamedRef>;

declare global {
  interface GlobalEventHandlersEventMap extends DataTableEventMap {}
}

export declare const create: typeof DataTable.create;
export declare const get: typeof DataTable.get;
export default DataTable;
