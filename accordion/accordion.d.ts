import type { Component, Root } from '../_base/types.js';

/** An item by index, by selector, or the element itself. */
export type AccordionTarget = number | string | Element | null | undefined;

export interface AccordionOptions {
  root?: Root | null;
  /** Let more than one item be open. Default `false`. */
  multiple?: boolean;
  /** Let the last open item be closed. Default `true`. */
  collapsible?: boolean;
  /** Animation length in milliseconds. Default `260`. */
  duration?: number;
  /** The item, or items, to open on load. */
  openIndex?: number | number[] | null;
  onOpen?: ((item: HTMLElement, accordion: AccordionInstance) => void) | null;
  onClose?: ((item: HTMLElement, accordion: AccordionInstance) => void) | null;
}

export interface AccordionItem {
  el: HTMLElement;
  [key: string]: any;
}

export interface AccordionInstance {
  el: HTMLElement;
  items: AccordionItem[];
  open(target: AccordionTarget, instant?: boolean): void;
  close(target: AccordionTarget, instant?: boolean): void;
  toggle(target: AccordionTarget): void;
  openAll(): void;
  closeAll(): void;
  isOpen(target: AccordionTarget): boolean;
  /** Read the markup again after adding or removing items. */
  refresh(): void;
  destroy(): void;
}

export interface AccordionEventDetail {
  accordion: AccordionInstance;
  item: HTMLElement;
  index: number;
}

export interface AccordionEventMap {
  'accordion:open': CustomEvent<AccordionEventDetail>;
  'accordion:close': CustomEvent<AccordionEventDetail>;
}

export declare const Accordion: Component<AccordionOptions, AccordionInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends AccordionEventMap {}
}

export declare const create: typeof Accordion.create;
export declare const get: typeof Accordion.get;
export default Accordion;
