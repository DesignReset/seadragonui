import type { Root } from '../_base/types.js';

export interface KbdOptions {
  root?: Root | null;
  /** Force Apple symbols on or off. `null` detects. */
  apple?: boolean | null;
}

export interface KbdKey {
  pc: string;
  mac?: string;
  pcSay: string;
  macSay: string;
}

/** Has no instances, so there is no `create` or `get`. */
export interface KbdComponent {
  /** Write every key's label and return the elements written to. */
  (options?: KbdOptions): HTMLElement[];
  /** Whether this is an Apple device. */
  readonly apple: boolean;
  /** The label for a key, or `null` for an unknown one. */
  label(key: string, apple?: boolean): string | null;
  /** The key's name, as a screen reader should say it. */
  spoken(key: string, apple?: boolean): string | null;
  keys: Record<string, KbdKey>;
  /** Write one element. `false` when its key is unknown. */
  paint(el: Element, apple?: boolean): boolean;
  /** Put every label back to words. */
  destroy(root?: Root | null): void;
}

export declare const Kbd: KbdComponent;

export default Kbd;
