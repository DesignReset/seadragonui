import type { Component, Root } from '../_base/types.js';

export interface ClipboardOptions {
  root?: Root | null;
  /** How long the "copied" state stays, in milliseconds. Default `1600`. */
  timeout?: number;
  /** What to copy, when the markup does not say. */
  text?: string | ((clipboard: ClipboardInstance) => string) | null;
  copiedText?: string;
  errorText?: string;
  onCopy?: ((clipboard: ClipboardInstance, detail: ClipboardCopyDetail) => void) | null;
  onError?: ((clipboard: ClipboardInstance, detail: ClipboardErrorDetail) => void) | null;
}

export interface ClipboardInstance {
  el: HTMLElement;
  /** The text a click would copy now. */
  text(): string;
  /** Resolves to whether it worked. */
  copy(): Promise<boolean>;
  refresh(): ClipboardInstance;
  destroy(): null;
}

export interface ClipboardCopyDetail {
  clipboard: ClipboardInstance;
  text: string;
}

export interface ClipboardErrorDetail extends ClipboardCopyDetail {
  error: unknown;
}

export interface ClipboardEventMap {
  'clipboard:copy': CustomEvent<ClipboardCopyDetail>;
  'clipboard:error': CustomEvent<ClipboardErrorDetail>;
}

export interface ClipboardComponent extends Component<ClipboardOptions, ClipboardInstance> {
  /** Copy a string without any markup. */
  write(text: string): Promise<boolean>;
}

export declare const Clipboard: ClipboardComponent;

declare global {
  interface GlobalEventHandlersEventMap extends ClipboardEventMap {}
}

export declare const create: typeof Clipboard.create;
export declare const get: typeof Clipboard.get;
export default Clipboard;
