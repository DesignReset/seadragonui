import type { Component, Library, NamedRef } from '../_base/types.js';

/** A slide, as GLightbox takes it. */
export interface LightboxSlide {
  href?: string;
  type?: string;
  title?: string;
  description?: string;
  alt?: string;
  content?: string | HTMLElement;
  [key: string]: any;
}

export interface LightboxOptions {
  /** Only this gallery. */
  gallery?: string | null;
  /** Your own selector for the triggers. */
  selector?: string | null;
  loop?: boolean;
  zoomable?: boolean;
  draggable?: boolean;
  touchNavigation?: boolean;
  keyboardNavigation?: boolean;
  closeOnOutsideClick?: boolean;
  closeButton?: boolean;
  preload?: boolean;
  /** The "3 of 12" text. */
  counter?: boolean;
  descPosition?: 'bottom' | 'top' | 'left' | 'right';
  width?: string;
  height?: string;
  openEffect?: string;
  closeEffect?: string;
  slideEffect?: string;
  moreText?: string;
  moreLength?: number;
  video?: boolean;
  videoAttrs?: string;
  /** Raw GLightbox options, merged over the rest. */
  options?: Record<string, any> | null;
  /** The `glightbox` library, when it is not on `window`. */
  GLightbox?: Library;
  onOpen?: ((lightbox: LightboxInstance) => void) | null;
  /** `current` is GLightbox's own record of the slide. */
  onChange?: ((lightbox: LightboxInstance, current: any) => void) | null;
  onClose?: ((lightbox: LightboxInstance) => void) | null;
}

export interface LightboxInstance {
  name: string;
  /** Where the events are sent from. */
  host: HTMLElement | Document;
  /** The GLightbox instance. */
  glightbox: Library;
  open(index?: number): LightboxInstance;
  close(): LightboxInstance;
  next(): LightboxInstance;
  prev(): LightboxInstance;
  goTo(index: number): LightboxInstance;
  /** Returns the new count. */
  add(slide: LightboxSlide, index?: number): number;
  remove(index: number): LightboxInstance;
  count(): number;
  index(): number;
  slides(): any[];
  reload(): LightboxInstance;
  destroy(): null;
}

export interface LightboxEventMap {
  'lightbox:open': CustomEvent<{ gallery: string; api: LightboxInstance; index: number }>;
  'lightbox:change': CustomEvent<{
    gallery: string;
    api: LightboxInstance;
    index: number;
    slide: any;
    trigger: any;
  }>;
  'lightbox:close': CustomEvent<{ gallery: string; api: LightboxInstance }>;
}

export interface LightboxComponent
  extends Component<LightboxOptions, LightboxInstance, NamedRef, string | Element | ArrayLike<Element>> {
  all(): LightboxInstance[];
  defaults: LightboxOptions;
}

export declare const Lightbox: LightboxComponent;

declare global {
  interface GlobalEventHandlersEventMap extends LightboxEventMap {}
}

export declare const create: typeof Lightbox.create;
export declare const get: typeof Lightbox.get;
export default Lightbox;
