export interface ThemeSwitchOptions {
  themes?: string[];
  defaultTheme?: string;
  /** A selector for the buttons that pick one. */
  option?: string;
  /** `null` is the `<html>` element. */
  target?: Element | null;
  attribute?: string;
  storageKey?: string;
  storageType?: string;
  onChange?: ((theme: string) => void) | null;
}

export interface ThemeSwitchInstance {
  get(): string;
  set(theme: string): void;
  reset(): void;
  themes: string[];
  /** The storage it ended up using. */
  storageType: string;
  destroy(): void;
}

/** Switch the colour theme. `null` on the server. */
export declare function ThemeSwitch(options?: ThemeSwitchOptions): ThemeSwitchInstance | null;

export default ThemeSwitch;
