import type { Library, Root } from '../_base/types.js';

export interface DropdownOptions {
  root?: Root | null;
  closeOnSelect?: boolean;
  align?: 'start' | 'end';
  /** A Floating UI placement. `null` follows `align`. */
  placement?: string | null;
  offset?: number;
  /** Position the menu with Floating UI. Default `true`. */
  anchor?: boolean;
  onOpen?: ((dropdown: DropdownInstance) => void) | null;
  onClose?: ((dropdown: DropdownInstance) => void) | null;
  /** The `@floating-ui/dom` module, when it is not on `window`. */
  FloatingUIDOM?: Library;
}

export interface DropdownInstance {
  el: HTMLElement;
  open(focus?: 'first' | 'last' | 'checked'): void;
  close(returnFocus?: boolean): void;
  toggle(): void;
  isOpen(): boolean;
  destroy(): void;
}

/** The detail is the instance itself. */
export interface DropdownEventMap {
  'dropdown:open': CustomEvent<DropdownInstance>;
  'dropdown:close': CustomEvent<DropdownInstance>;
}

/** There is no `get` here; keep what `create` returns. */
export interface DropdownComponent {
  (options?: DropdownOptions): DropdownInstance[];
  create(el: Element, options?: DropdownOptions): DropdownInstance | null;
}

export declare const Dropdown: DropdownComponent;

declare global {
  interface GlobalEventHandlersEventMap extends DropdownEventMap {}
}

export declare const create: typeof Dropdown.create;
export default Dropdown;
