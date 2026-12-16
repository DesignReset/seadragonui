import type { Component, Library, NamedRef, Root } from '../_base/types.js';

export interface SearchResult {
  id?: string | number;
  label: string;
  description?: string;
  href?: string;
  /** The heading to list it under. */
  group?: string;
  meta?: string;
  /** An image address. */
  icon?: string;
  tab?: string;
  disabled?: boolean;
}

export type SearchAnswer = SearchResult[] | { results: SearchResult[] } | null | undefined;

export interface SearchOptions {
  root?: Root | null;
  /** Where to ask for results. */
  url?: string | null;
  /** Or a function that finds them. */
  source?:
    | ((query: string, context: { tab: string; instance: SearchInstance }) => SearchAnswer | Promise<SearchAnswer>)
    | null;
  /** Characters typed before it searches. Default `1`. */
  min?: number;
  /** Milliseconds to wait after typing. Default `180`. */
  debounce?: number;
  filter?: 'contains' | 'starts' | ((row: HTMLElement, query: string) => boolean);
  highlight?: boolean;
  /** A key that focuses the box, as `'mod+k'` or `'/'`. */
  shortcut?: string | null;
  /** The storage key for recent searches. `null` keeps none. */
  recentKey?: string | null;
  recentMax?: number;
  /** `0` is no limit. */
  maxResults?: number;
  emptyText?: string;
  loadingText?: string;
  errorText?: string;
  /** Position the panel with Floating UI. Default `true`. */
  anchor?: boolean;
  placement?: string;
  offset?: number;
  onSelect?: ((result: HTMLElement, search: SearchInstance) => void) | null;
  onQuery?: ((query: string, search: SearchInstance) => void) | null;
  onOpen?: ((search: SearchInstance) => void) | null;
  onClose?: ((search: SearchInstance) => void) | null;
  /** The `@floating-ui/dom` module, when it is not on `window`. */
  FloatingUIDOM?: Library;
}

export interface SearchInstance {
  el: HTMLElement;
  input: HTMLInputElement;
  panel: HTMLElement;
  isOpen(): boolean;
  open(): SearchInstance;
  close(): SearchInstance;
  query(): string;
  search(query: string): SearchInstance;
  /** The result elements on screen. */
  results(): HTMLElement[];
  tab(): string;
  setTab(tab: string): SearchInstance;
  clearRecent(): SearchInstance;
  refresh(): SearchInstance;
  destroy(): void;
}

export interface SearchEventMap {
  'search:query': CustomEvent<{ query: string; tab: string; instance: SearchInstance }>;
  'search:results': CustomEvent<{ query: string; count: number; instance: SearchInstance }>;
  'search:error': CustomEvent<{ query: string; error: unknown; instance: SearchInstance }>;
  'search:select': CustomEvent<{
    result: HTMLElement;
    href: string | null;
    query: string;
    instance: SearchInstance;
  }>;
  'search:open': CustomEvent<{ instance: SearchInstance }>;
  'search:close': CustomEvent<{ instance: SearchInstance }>;
}

export declare const Search: Component<SearchOptions, SearchInstance, NamedRef>;

declare global {
  interface GlobalEventHandlersEventMap extends SearchEventMap {}
}

export declare const create: typeof Search.create;
export declare const get: typeof Search.get;
export default Search;
