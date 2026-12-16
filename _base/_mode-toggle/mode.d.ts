export type Mode = 'light' | 'dark';

export interface ModeToggleOptions {
  /** A selector for the buttons that flip it. */
  toggle?: string;
  /** A selector for the buttons that pick one. */
  option?: string;
  /** `null` is the `<html>` element. */
  target?: Element | null;
  darkClass?: string;
  storageKey?: string;
  storageType?: string;
  /** Follow the system until the reader picks. Default `true`. */
  followSystem?: boolean;
  onChange?: ((mode: Mode, preference: Mode | 'system') => void) | null;
}

export interface ModeToggleInstance {
  /** What is on screen now. */
  get(): Mode;
  /** What the reader picked. */
  preference(): Mode | 'system';
  set(preference: Mode | 'system'): void;
  toggle(): void;
  reset(): void;
  /** The storage it ended up using. */
  storageType: string;
  destroy(): void;
}

/** Switch between light and dark. `null` on the server. */
export declare function ModeToggle(options?: ModeToggleOptions): ModeToggleInstance | null;

export default ModeToggle;
