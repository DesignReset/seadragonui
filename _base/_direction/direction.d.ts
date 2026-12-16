export type DirectionValue = 'ltr' | 'rtl';

export interface DirectionOptions {
  /** A selector for the buttons that flip it. */
  toggle?: string;
  /** A selector for the buttons that pick one. */
  option?: string;
  /** `null` is the `<html>` element. */
  target?: Element | null;
  attribute?: string;
  defaultDirection?: DirectionValue;
  storageKey?: string;
  storageType?: string;
  onChange?: ((direction: DirectionValue) => void) | null;
}

export interface DirectionInstance {
  get(): DirectionValue;
  set(direction: DirectionValue): void;
  toggle(): void;
  reset(): void;
  /** The storage it ended up using. */
  storageType: string;
  destroy(): void;
}

/** Switch between left-to-right and right-to-left. `null` on the server. */
export declare function Direction(options?: DirectionOptions): DirectionInstance | null;

export default Direction;
