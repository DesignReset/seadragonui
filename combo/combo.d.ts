import type { Component, Library, NamedRef, Root } from '../_base/types.js';

export interface ComboOptions {
  root?: Root | null;
  placeholder?: string;
  /** How a multiple select shows its choices. Default `'count'`. */
  mode?: 'count' | 'tags';
  /** Show the search box. `null` decides from `searchFrom`. */
  search?: boolean | null;
  /** The number of options the search box appears from. Default `8`. */
  searchFrom?: number;
  searchPlaceholder?: string;
  searchLabel?: string;
  /** Text when nothing matches. */
  empty?: string;
  /** Show the clear button. Default `true`. */
  clear?: boolean;
  clearLabel?: string;
  removeLabel?: string;
  /** `{n}` is the count. Default `'{n} selected'`. */
  countText?: string;
  countFrom?: number;
  filter?: 'contains' | 'starts' | ((option: HTMLOptionElement, query: string) => boolean);
  /** Position the menu with Floating UI. Default `true`. */
  anchor?: boolean;
  placement?: string;
  offset?: number;
  /** `null` closes a single select and keeps a multiple one open. */
  closeOnSelect?: boolean | null;
  onChange?: ((combo: ComboInstance) => void) | null;
  onOpen?: ((combo: ComboInstance) => void) | null;
  onClose?: ((combo: ComboInstance) => void) | null;
  /** The `@floating-ui/dom` module, when it is not on `window`. */
  FloatingUIDOM?: Library;
}

export interface ComboInstance {
  /** The wrapper built around the select. */
  el: HTMLElement;
  select: HTMLSelectElement;
  toggle: HTMLElement;
  menu: HTMLElement;
  isOpen(): boolean;
  open(): ComboInstance;
  close(): ComboInstance;
  /** One value or `null`; a list for a multiple select. */
  value(): string | string[] | null;
  /** The chosen `<option>` elements. */
  options(): HTMLOptionElement[];
  setValue(value: string | number | Array<string | number>): ComboInstance;
  clear(): ComboInstance;
  search(query: string): ComboInstance;
  /** Read the options again after changing them. */
  refresh(): ComboInstance;
  destroy(): void;
}

export interface ComboEventMap {
  'combo:change': CustomEvent<{
    value: string | string[] | null;
    options: HTMLOptionElement[];
    instance: ComboInstance;
  }>;
  'combo:open': CustomEvent<{ instance: ComboInstance }>;
  'combo:close': CustomEvent<{ instance: ComboInstance }>;
}

export declare const Combo: Component<ComboOptions, ComboInstance, NamedRef, HTMLSelectElement>;

declare global {
  interface GlobalEventHandlersEventMap extends ComboEventMap {}
}

export declare const create: typeof Combo.create;
export declare const get: typeof Combo.get;
export default Combo;
