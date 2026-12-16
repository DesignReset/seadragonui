/** One press, from pointer down to pointer up. */
export interface DragSession {
  source: HTMLElement;
  event: PointerEvent;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** How far it has come since the start. */
  dx: number;
  dy: number;
  started: boolean;
  cancelled: boolean;
  cancel(): void;
}

export interface DragPressSpec {
  /** A selector for what the drag may start from. */
  handle?: string | null;
  /** Pixels of movement before it counts as a drag. Default `4`. */
  threshold?: number;
  /** How near the edge starts scrolling, in pixels. Default `48`. */
  edge?: number;
  speed?: number;
  autoScroll?: boolean;
  /** Return `false` and the press is not a drag. */
  filter?: ((el: HTMLElement, event: PointerEvent) => boolean) | null;
  onStart?: ((session: DragSession) => void) | null;
  onMove?: ((session: DragSession) => void) | null;
  onEnd?: ((session: DragSession) => void) | null;
}

/** What is being dragged. */
export interface DragPayload {
  source: HTMLElement;
  kind?: string;
  group?: string | null;
  [key: string]: any;
}

/** A selector, or a function that decides. */
export type DragAccept = string | ((source: HTMLElement, payload: DragPayload) => boolean);

export interface DragZone {
  el: HTMLElement;
  accept: DragAccept | null;
  group: string | null;
}

export interface DragGhost {
  node: HTMLElement;
  moveTo(x: number, y: number): void;
  remove(): void;
}

export interface DragEventMap {
  /** Sent to the zone something was dropped on. */
  'dnd:drop': CustomEvent<{ source: HTMLElement; zone: HTMLElement; kind: string }>;
}

export interface DragCoreApi {
  press(el: Element, spec?: DragPressSpec): { destroy(): void };
  ghost(el: Element, x: number, y: number): DragGhost;
  addZone(
    el: Element,
    spec?: { accept?: DragAccept | null; group?: string | null }
  ): { entry: DragZone; destroy(): void };
  /** The zone under a point. */
  zoneAt(x: number, y: number): DragZone | null;
  accepts(zone: DragZone, payload: DragPayload | null): boolean;
  /** A drag has begun: light the zones that would take it. */
  open(payload: DragPayload): void;
  /** It has ended: put them out. */
  close(): void;
  payload(): DragPayload | null;
  /** The nearest ancestor that scrolls. */
  scroller(el: Element): HTMLElement | null;
  /** Say something to a screen reader. */
  say(text: string): void;
  /** Whether the reader asked for less motion. */
  reduced(): boolean;
  merge(base: any, extra: any): any;
  version: number;
}

export declare const DragCore: DragCoreApi;

declare global {
  interface GlobalEventHandlersEventMap extends DragEventMap {}
}

export default DragCore;
