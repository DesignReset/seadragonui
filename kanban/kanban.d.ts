import type { Component, Library, NamedRef } from '../_base/types.js';

export interface KanbanCard {
  id?: string;
  title?: string;
  class?: string | string[];
  /** Anything else jKanban accepts on a card. */
  [key: string]: any;
}

export interface KanbanBoard {
  id: string;
  title?: string;
  item?: KanbanCard[];
  /** Anything else jKanban accepts on a board. */
  [key: string]: any;
}

/** A column as `toJSON()` returns it. */
export interface KanbanColumnData {
  id: string;
  title: string;
  item: Array<{ id: string; title: string }>;
}

export interface KanbanOptions {
  /** `null` reads the markup. */
  boards?: KanbanBoard[] | null;
  /** Treat titles as HTML. Only for text you wrote. */
  html?: boolean;
  dragCards?: boolean;
  dragColumns?: boolean;
  addButton?: boolean;
  addLabel?: string;
  /** A card count beside each column title. */
  counts?: boolean;
  keyboard?: boolean;
  /** Say keyboard moves out loud to a screen reader. */
  announce?: boolean;
  columnWidth?: string | null;
  gutter?: string | null;
  /** Raw jKanban options, merged over the rest. */
  options?: Record<string, any> | null;
  /** The `jkanban` library, when it is not on `window`. */
  jKanban?: Library;
  onDrop?: ((board: KanbanInstance, detail: KanbanDropDetail) => void) | null;
  onChange?: ((board: KanbanInstance, columns: KanbanColumnData[]) => void) | null;
}

export interface KanbanInstance {
  el: HTMLElement;
  container: HTMLElement;
  /** The jKanban instance. */
  kanban: Library;
  column(id: string): HTMLElement | null;
  /** With no argument, every card on the board. */
  cards(columnId?: string): HTMLElement[];
  addCard(columnId: string, card: KanbanCard): KanbanInstance;
  removeCard(card: string | HTMLElement): KanbanInstance;
  /** With no index, the card goes last. */
  moveCard(card: string | HTMLElement, columnId: string, index?: number): KanbanInstance;
  counts(): Record<string, number>;
  toJSON(): KanbanColumnData[];
  destroy(): null;
}

export interface KanbanDropDetail {
  board: KanbanInstance;
  card: HTMLElement;
  from: string;
  to: string;
  index: number;
  by: 'pointer' | 'keyboard' | 'api';
}

export interface KanbanEventMap {
  'kanban:dragstart': CustomEvent<{ board: KanbanInstance; card: HTMLElement; from: HTMLElement }>;
  /** Cancel it to refuse the drop. */
  'kanban:beforedrop': CustomEvent<{ board: KanbanInstance; card: HTMLElement; from: string; to: string }>;
  'kanban:drop': CustomEvent<KanbanDropDetail>;
  'kanban:change': CustomEvent<{ board: KanbanInstance; columns: KanbanColumnData[] }>;
  'kanban:add': CustomEvent<{ board: KanbanInstance; card: HTMLElement; column: string }>;
  'kanban:remove': CustomEvent<{ board: KanbanInstance; card: HTMLElement; column: string }>;
  'kanban:click': CustomEvent<{ board: KanbanInstance; card: HTMLElement; column: string }>;
  'kanban:button': CustomEvent<{ board: KanbanInstance; column: string }>;
}

export interface KanbanComponent
  extends Component<KanbanOptions, KanbanInstance, NamedRef, Element | string> {
  all(): KanbanInstance[];
  defaults: KanbanOptions;
  /** Make text safe to use as HTML. */
  escape(text: string): string;
  readonly library: Library;
}

export declare const Kanban: KanbanComponent;

declare global {
  interface GlobalEventHandlersEventMap extends KanbanEventMap {}
}

export declare const create: typeof Kanban.create;
export declare const get: typeof Kanban.get;
export default Kanban;
