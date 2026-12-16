import type { Component, Root } from '../_base/types.js';

export interface PaginationLabels {
  prev?: string;
  next?: string;
  /** `%d` is the page number. */
  page?: string;
  current?: string;
  /** `%1`, `%2` and `%3` are the first row, the last row and the total. */
  rangeOf?: string;
  empty?: string;
}

export interface PaginationOptions {
  root?: Root | null;
  page?: number;
  /** How many pages. Or give `total` and `perPage`. */
  pages?: number;
  total?: number | null;
  perPage?: number | null;
  /** Page numbers shown on each side of the current one. */
  near?: number;
  /** Page numbers always shown at each end. */
  edge?: number;
  /** The address of a page, to draw links instead of buttons. */
  href?: ((page: number) => string) | null;
  labels?: PaginationLabels;
  onChange?: ((pagination: PaginationInstance, detail: PaginationChangeDetail) => void) | null;
}

export interface PaginationInstance {
  el: HTMLElement;
  page(): number;
  pages(): number;
  perPage(): number | null;
  total(): number | null;
  go(page: number): PaginationInstance;
  next(): PaginationInstance;
  prev(): PaginationInstance;
  setTotal(total: number): PaginationInstance;
  setPerPage(count: number): PaginationInstance;
  render(): PaginationInstance;
  destroy(): null;
}

export interface PaginationChangeDetail {
  pagination: PaginationInstance;
  page: number;
  pages: number;
  /** The click, or `null` when a script asked. */
  originalEvent: Event | null;
}

export interface PaginationEventMap {
  /** Cancel it to stay on the page. */
  'pagination:change': CustomEvent<PaginationChangeDetail>;
}

export interface PaginationComponent extends Component<PaginationOptions, PaginationInstance> {
  /** The numbers to show, with `'gap'` where some are left out. */
  window(page: number, pages: number, near: number, edge: number): Array<number | 'gap'>;
}

export declare const Pagination: PaginationComponent;

declare global {
  interface GlobalEventHandlersEventMap extends PaginationEventMap {}
}

export declare const create: typeof Pagination.create;
export declare const get: typeof Pagination.get;
export default Pagination;
