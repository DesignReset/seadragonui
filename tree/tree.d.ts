import type { Component, NamedRef, Root } from '../_base/types.js';

export interface TreeOptions {
  root?: Root | null;
  select?: 'single' | 'multi' | 'none';
  checkboxes?: boolean;
  expandAll?: boolean;
  /** Jump to a node by typing its name. Default `true`. */
  typeahead?: boolean;
  onSelect?: ((nodes: HTMLElement[], tree: TreeInstance) => void) | null;
  onToggle?: ((node: HTMLElement, open: boolean, tree: TreeInstance) => void) | null;
}

export interface TreeInstance {
  el: HTMLElement;
  expand(node: Element): void;
  collapse(node: Element): void;
  toggle(node: Element): void;
  expandAll(): void;
  collapseAll(): void;
  /** Pass `true` as well to add to what is already selected. */
  select(node: Element, additive?: boolean): void;
  selected(): HTMLElement[];
  focusNode(node: Element): void;
  destroy(): void;
}

export interface TreeEventMap {
  'tree:select': CustomEvent<{ tree: TreeInstance; nodes: HTMLElement[]; node: HTMLElement }>;
  'tree:toggle': CustomEvent<{ tree: TreeInstance; node: HTMLElement; open: boolean }>;
}

export declare const Tree: Component<TreeOptions, TreeInstance, NamedRef>;

declare global {
  interface GlobalEventHandlersEventMap extends TreeEventMap {}
}

export declare const create: typeof Tree.create;
export declare const get: typeof Tree.get;
export default Tree;
