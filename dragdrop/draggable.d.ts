import type { Component, Root } from '../_base/types.js';

export interface DraggableOptions {
  root?: Root | null;
  /** A selector for what the drag may start from. */
  handle?: string | null;
  axis?: 'x' | 'y' | null;
  /** Snap to a grid, in pixels. */
  grid?: [x: number, y: number] | null;
  /** `'parent'`, a selector or an element to stay inside. */
  containment?: string | Element | null;
  /** Go back when it lands nowhere. */
  revert?: boolean;
  /** How far an arrow key moves it, in pixels. Default `8`. */
  step?: number;
  onDrop?: ((draggable: DraggableInstance, detail: DraggableEndDetail) => void) | null;
}

export interface DraggableInstance {
  el: HTMLElement;
  position(): { x: number; y: number };
  moveTo(x: number, y: number): DraggableInstance;
  reset(): DraggableInstance;
  destroy(): null;
}

export interface DraggableEndDetail {
  draggable: DraggableInstance;
  x: number;
  y: number;
  /** The zone it landed on. */
  zone: HTMLElement | null;
  cancelled: boolean;
  cause: string;
}

export interface DraggableEventMap {
  'draggable:start': CustomEvent<{ draggable: DraggableInstance }>;
  'draggable:move': CustomEvent<{ draggable: DraggableInstance; x: number; y: number }>;
  'draggable:end': CustomEvent<DraggableEndDetail>;
}

export declare const Draggable: Component<DraggableOptions, DraggableInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends DraggableEventMap {}
}

export declare const create: typeof Draggable.create;
export declare const get: typeof Draggable.get;
export default Draggable;
