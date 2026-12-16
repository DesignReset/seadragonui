import type { Component, Root } from '../_base/types.js';

export interface WizardOptions {
  root?: Root | null;
  /** The step to start on. Default `0`. */
  index?: number;
  /** Steps ahead cannot be jumped to. Default `true`. */
  linear?: boolean;
  /** Check the fields before going forward. Default `true`. */
  validate?: boolean;
  focus?: boolean;
  /** `{n}` is the step and `{total}` the number of steps. */
  count?: string;
  onChange?: ((wizard: WizardInstance, detail: WizardChangeDetail) => void) | null;
}

export interface WizardInstance {
  el: HTMLElement;
  steps: HTMLElement[];
  panels: HTMLElement[];
  index(): number;
  count(): number;
  /** Returns whether it moved, as the next two do. */
  go(index: number): boolean;
  next(): boolean;
  back(): boolean;
  destroy(): null;
}

export interface WizardChangeDetail {
  wizard: WizardInstance;
  from: number;
  to: number;
  cause: string;
}

export interface WizardEventMap {
  /** Cancel it to stay on the step. */
  'wizard:change': CustomEvent<WizardChangeDetail>;
}

export declare const Wizard: Component<WizardOptions, WizardInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends WizardEventMap {}
}

export declare const create: typeof Wizard.create;
export declare const get: typeof Wizard.get;
export default Wizard;
