import type { ElementRef, Root } from '../_base/types.js';

export interface ChipOptions {
  root?: Root | null;
  /** Animation length in milliseconds. Default `140`. */
  duration?: number;
  /** How many chips in a set can be on at once. Default `'multi'`. */
  mode?: 'multi' | 'single';
  onRemove?: ((chip: ChipInstance) => void) | null;
  onToggle?: ((chip: ChipInstance, pressed: boolean) => void) | null;
}

export interface ChipInstance {
  el: HTMLElement;
  options: ChipOptions;
  isPressed(): boolean;
  /** Pass `true` or `false` to set it rather than flip it. */
  toggle(force?: boolean): ChipInstance;
  remove(): ChipInstance;
  destroy(): null;
}

export interface ChipSetInstance {
  el: HTMLElement;
  chips: HTMLElement[];
  mode: 'multi' | 'single';
  /** One value or `null` in single mode, a list in multi mode. */
  value(): string | string[] | null;
  select(value: string | string[]): ChipSetInstance;
  clear(): ChipSetInstance;
  refresh(): ChipSetInstance;
  destroy(): null;
}

export interface ChipEventMap {
  'chip:toggle': CustomEvent<{ chip: ChipInstance; pressed: boolean }>;
  /** Cancel it to keep the chip. */
  'chip:remove': CustomEvent<{ chip: ChipInstance }>;
  'chip:removed': CustomEvent<{ chip: ChipInstance }>;
  'chip:change': CustomEvent<{ set: ChipSetInstance; value: string | string[] | null }>;
}

export interface ChipComponent {
  /** Start every chip and chip set on the page. */
  (options?: ChipOptions): Array<ChipInstance | ChipSetInstance>;
  create(el: Element, options?: ChipOptions): ChipInstance | null;
  /** Start one chip set. */
  set(el: Element, options?: ChipOptions): ChipSetInstance | null;
  /** The chip or the chip set an element belongs to. */
  get(el: ElementRef): ChipInstance | ChipSetInstance | null;
}

export declare const Chip: ChipComponent;

declare global {
  interface GlobalEventHandlersEventMap extends ChipEventMap {}
}

export declare const create: typeof Chip.create;
export declare const get: typeof Chip.get;
export default Chip;
