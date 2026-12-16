import type { Component, Root } from '../_base/types.js';

export interface HighlightRule {
  type?: string | null;
  /** Must be sticky: the `y` flag. */
  re: RegExp;
  [key: string]: any;
}

export interface HighlightGrammar {
  rules: HighlightRule[];
  sub?: Record<string, any>;
}

export interface HighlightOptions {
  root?: Root | null;
  /** `'auto'` guesses. Otherwise a language or an alias. */
  language?: string;
  lineNumbers?: boolean;
  /** The number the first line carries. Default `1`. */
  startLine?: number;
  wrap?: boolean;
  /** Add a button that switches wrapping. */
  wrapToggle?: boolean;
  onDone?: ((highlight: HighlightInstance) => void) | null;
}

export interface HighlightInstance {
  el: HTMLElement;
  code: HTMLElement;
  options: HighlightOptions;
  source: string;
  /** The language used, once it has been drawn. */
  language: string | null;
  render(): HighlightInstance;
  setLanguage(name: string): HighlightInstance;
  setWrap(on: boolean): HighlightInstance;
  toggleWrap(): HighlightInstance;
  setLineNumbers(on: boolean): HighlightInstance;
  destroy(): void;
}

export interface HighlightEventMap {
  'highlight:done': CustomEvent<{ highlight: HighlightInstance; language: string | null }>;
  'highlight:wrap': CustomEvent<{ highlight: HighlightInstance; wrap: boolean }>;
}

export interface HighlightComponent extends Component<HighlightOptions, HighlightInstance> {
  /** Highlighted HTML for a string. Works on the server. */
  code(text: string, language?: string, lineNumbers?: boolean): string;
  /** Guess the language of some code. */
  detect(code: string): string;
  languages: Record<string, HighlightGrammar>;
  aliases: Record<string, string>;
  register(name: string, grammar: HighlightGrammar, aliases?: string[]): HighlightGrammar;
  /** A grammar built on another one. */
  extend(base: HighlightGrammar, rules?: HighlightRule[], sub?: Record<string, any>): HighlightGrammar;
  defaults: HighlightOptions;
}

export declare const Highlight: HighlightComponent;

declare global {
  interface GlobalEventHandlersEventMap extends HighlightEventMap {}
}

export declare const create: typeof Highlight.create;
export declare const get: typeof Highlight.get;
export default Highlight;
