import type { Component, NamedRef, Root } from '../_base/types.js';

export interface OTPOptions {
  root?: Root | null;
  /** How many boxes. Default `6`. */
  length?: number;
  /** The form field name. */
  name?: string | null;
  /** What one box accepts, as a regular expression. Default `'[0-9]'`. */
  pattern?: string;
  mask?: boolean;
  placeholder?: string;
  /** Submit the form once every box is filled. */
  autoSubmit?: boolean;
  onComplete?: ((value: string, otp: OTPInstance) => void) | null;
  onChange?: ((value: string, otp: OTPInstance) => void) | null;
}

export interface OTPInstance {
  el: HTMLElement;
  inputs: HTMLInputElement[];
  value(): string;
  set(value: string | number | null): void;
  clear(): void;
  focus(): void;
  isComplete(): boolean;
  destroy(): void;
}

export interface OTPEventMap {
  'otp:change': CustomEvent<{ otp: OTPInstance; value: string }>;
  'otp:complete': CustomEvent<{ otp: OTPInstance; value: string }>;
}

export declare const OTP: Component<OTPOptions, OTPInstance, NamedRef>;

declare global {
  interface GlobalEventHandlersEventMap extends OTPEventMap {}
}

export declare const create: typeof OTP.create;
export declare const get: typeof OTP.get;
export default OTP;
