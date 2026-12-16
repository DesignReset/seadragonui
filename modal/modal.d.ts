import type { Component, NamedRef, Root } from '../_base/types.js';

export interface ModalOptions {
  root?: Root | null;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  /** Stop the page behind from scrolling. Default `true`. */
  lockScroll?: boolean;
  returnFocus?: boolean;
  /** A selector for what gets focus on opening. */
  initialFocus?: string | null;
  onOpen?: ((modal: ModalInstance) => void) | null;
  onClose?: ((modal: ModalInstance) => void) | null;
}

export interface ModalInstance {
  el: HTMLElement;
  /** `trigger` is what gets focus back on closing. */
  open(trigger?: Element | null): void;
  close(): void;
  toggle(trigger?: Element | null): void;
  isOpen(): boolean;
  destroy(): void;
}

export interface ModalEventDetail {
  modal: ModalInstance;
  trigger: Element | null;
}

export interface ModalEventMap {
  'modal:open': CustomEvent<ModalEventDetail>;
  'modal:close': CustomEvent<ModalEventDetail>;
}

/** A string is the modal's id. */
export interface ModalComponent extends Component<ModalOptions, ModalInstance, NamedRef> {
  open(ref: NamedRef, trigger?: Element | null): ModalInstance | null;
  close(ref: NamedRef): ModalInstance | null;
  closeAll(): void;
  /** Destroy every modal and stop listening to the page. */
  destroy(): void;
}

export declare const Modal: ModalComponent;

declare global {
  interface GlobalEventHandlersEventMap extends ModalEventMap {}
}

export declare const create: typeof Modal.create;
export declare const get: typeof Modal.get;
export default Modal;
