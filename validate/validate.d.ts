import type { Component, NamedRef, Root } from '../_base/types.js';

export type ValidateField = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export interface ValidateOptions {
  root?: Root | null;
  /** List the problems at the top of the form. Default `true`. */
  summary?: boolean;
  /** Move focus to the first problem. Default `true`. */
  focusFirst?: boolean;
  /** When a field that failed is checked again. Default `'blur'`. */
  revalidate?: 'blur' | 'input' | (string & {});
  summaryTitle?: string | null;
  onInvalid?: ((fields: ValidateField[], validate: ValidateInstance) => void) | null;
  onValid?: ((validate: ValidateInstance) => void) | null;
}

export interface ValidateInstance {
  form: HTMLFormElement;
  /** Check the whole form. Returns the fields that failed. */
  check(): ValidateField[];
  checkField(field: ValidateField): boolean;
  clear(): void;
  destroy(): void;
}

export interface ValidateEventMap {
  'validate:invalid': CustomEvent<{ validate: ValidateInstance; fields: ValidateField[] }>;
  'validate:valid': CustomEvent<{ validate: ValidateInstance }>;
}

export declare const Validate: Component<ValidateOptions, ValidateInstance, NamedRef, HTMLFormElement>;

declare global {
  interface GlobalEventHandlersEventMap extends ValidateEventMap {}
}

export declare const create: typeof Validate.create;
export declare const get: typeof Validate.get;
export default Validate;
