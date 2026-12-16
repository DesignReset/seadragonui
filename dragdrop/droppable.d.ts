import type { Component, Root } from '../_base/types.js';
import type { DragAccept } from './drag-core.js';

export interface DroppableOptions {
  root?: Root | null;
  accept?: DragAccept | null;
  /** Only take things from the same group. */
  group?: string | null;
  /** Move what was dropped into the zone. */
  adopt?: boolean;
  /** Take files from the desktop. */
  files?: boolean;
  onDrop?: ((droppable: DroppableInstance, detail: DroppableDropDetail) => void) | null;
  onEnter?: ((droppable: DroppableInstance) => void) | null;
  onLeave?: ((droppable: DroppableInstance) => void) | null;
}

export interface DroppableInstance {
  el: HTMLElement;
  accepts(node: Element): boolean;
  destroy(): null;
}

export interface DroppableDropDetail {
  zone: HTMLElement;
  source: HTMLElement;
  kind: string;
}

export interface DroppableEventMap {
  'droppable:drop': CustomEvent<DroppableDropDetail>;
  'droppable:enter': CustomEvent<{ zone: HTMLElement }>;
  'droppable:leave': CustomEvent<{ zone: HTMLElement }>;
  'droppable:files': CustomEvent<{ zone: HTMLElement; files: FileList }>;
}

export declare const Droppable: Component<DroppableOptions, DroppableInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends DroppableEventMap {}
}

export declare const create: typeof Droppable.create;
export declare const get: typeof Droppable.get;
export default Droppable;
