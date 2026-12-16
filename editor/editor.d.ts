import type { Component, Root } from '../_base/types.js';

export interface EditorTool {
  label: string;
  key?: string;
  cmd?: string;
  block?: string;
  action?: string;
  text?: string;
  icon?: string;
}

export interface EditorOptions {
  root?: Root | null;
  /** Names from `Editor.tools`. `'|'` is a separator. */
  tools?: string[];
  /** Paste as plain text. Default `true`. */
  plainPaste?: boolean;
  /** Characters allowed. `0` is no limit. */
  maxlength?: number;
  onChange?: ((editor: EditorInstance, detail: EditorChangeDetail) => void) | null;
}

export interface EditorInstance {
  el: HTMLElement;
  content: HTMLElement;
  /** The HTML. */
  value(): string;
  setValue(html: string): EditorInstance;
  text(): string;
  length(): number;
  isOver(): boolean;
  focus(): EditorInstance;
  clear(): EditorInstance;
  command(command: string, argument?: string | null): EditorInstance;
  refresh(): EditorInstance;
  destroy(): null;
}

export interface EditorChangeDetail {
  editor: EditorInstance;
  html: string;
  text: string;
  length: number;
  over: boolean;
}

export interface EditorEventMap {
  'editor:change': CustomEvent<EditorChangeDetail>;
  'editor:command': CustomEvent<{ editor: EditorInstance; command: string; argument: string | null }>;
}

export interface EditorComponent extends Component<EditorOptions, EditorInstance> {
  tools: Record<string, EditorTool>;
}

export declare const Editor: EditorComponent;

declare global {
  interface GlobalEventHandlersEventMap extends EditorEventMap {}
}

export declare const create: typeof Editor.create;
export declare const get: typeof Editor.get;
export default Editor;
