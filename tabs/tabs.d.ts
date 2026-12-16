import type { Component, Root } from '../_base/types.js';

export interface TabsOptions {
  root?: Root | null;
  /** The tab to start on. Default `0`. */
  selected?: number;
  /** `'manual'` waits for Enter or Space. */
  activation?: 'automatic' | 'manual';
  orientation?: 'horizontal' | 'vertical';
  onChange?: ((tabs: TabsInstance, index: number) => void) | null;
}

export interface TabsInstance {
  el: HTMLElement;
  select(index: number): void;
  next(): void;
  prev(): void;
  selected(): number;
  count(): number;
  destroy(): void;
}

export interface TabsEventMap {
  'tabs:change': CustomEvent<{
    tabs: TabsInstance;
    index: number;
    previousIndex: number;
    tab: HTMLElement | null;
    panel: HTMLElement | null;
  }>;
}

export declare const Tabs: Component<TabsOptions, TabsInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends TabsEventMap {}
}

export declare const create: typeof Tabs.create;
export declare const get: typeof Tabs.get;
export default Tabs;
