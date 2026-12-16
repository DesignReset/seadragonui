import type { Component, Library } from '../_base/types.js';

export type CalendarDate = Date | string | number;

export interface CalendarEvent {
  id?: string;
  title?: string;
  start?: CalendarDate;
  end?: CalendarDate | null;
  allDay?: boolean;
  url?: string;
  /** One of `Calendar.tones`. */
  tone?: string;
  /** Anything else FullCalendar accepts on an event. */
  [key: string]: any;
}

/** An event as `find()` and `events()` return it. */
export interface CalendarEventData {
  id: string;
  title: string;
  start: Date | null;
  end: Date | null;
  allDay: boolean;
  url: string;
  props: Record<string, any>;
}

export interface CalendarOptions {
  /** The view to open on. Default `'dayGridMonth'`. */
  view?: string;
  /** The views to offer buttons for. */
  views?: string[] | null;
  /** The date to open on. `null` is today. */
  date?: CalendarDate | null;
  events?: CalendarEvent[] | null;
  /** Where to load events from. */
  url?: string | null;
  /** Several sources: FullCalendar's `eventSources`. */
  sources?: any[] | null;
  /** Drag events to move or resize them. */
  editable?: boolean;
  /** Drag over empty space to pick a range. */
  selectable?: boolean;
  height?: number | string;
  /** `0` is Sunday, `1` is Monday. `null` follows the locale. */
  firstDay?: number | null;
  weekNumbers?: boolean;
  nowIndicator?: boolean;
  /** How many events a day shows before "+N more". `true` fits the cell. */
  maxEvents?: number | boolean;
  /** The earliest hour shown, as `'07:00'`. */
  slotMin?: string | null;
  slotMax?: string | null;
  businessHours?: any;
  navLinks?: boolean;
  toolbar?: boolean;
  title?: boolean;
  /** The list kept off screen for screen readers. */
  list?: boolean;
  empty?: boolean;
  emptyText?: string;
  emptyHint?: string;
  errorText?: string;
  errorHint?: string;
  locale?: any;
  /** Raw FullCalendar options, merged over the rest. */
  options?: Record<string, any> | null;
  /** The `fullcalendar` library, when it is not on `window`. */
  FullCalendar?: Library;
  onReady?: ((calendar: CalendarInstance) => void) | null;
  /** An event was moved or resized. `info` is FullCalendar's. */
  onChange?: ((calendar: CalendarInstance, info: any) => void) | null;
  onSelect?: ((calendar: CalendarInstance, info: any) => void) | null;
  onDates?: ((calendar: CalendarInstance, info: any) => void) | null;
}

export interface CalendarInstance {
  el: HTMLElement;
  /** The FullCalendar instance. */
  calendar: Library;
  /** With no argument, the current view. */
  view(): string;
  view(name: string): CalendarInstance;
  prev(): CalendarInstance;
  next(): CalendarInstance;
  today(): CalendarInstance;
  goto(date: CalendarDate): CalendarInstance;
  title(): string;
  setData(data: CalendarEvent[] | { events: CalendarEvent[] }): CalendarInstance;
  /** Returns the new event's id. */
  add(event: CalendarEvent): string;
  update(id: string, patch: CalendarEvent): CalendarInstance;
  remove(id: string): CalendarInstance;
  find(id: string): CalendarEventData | null;
  events(): CalendarEventData[];
  load(url: string): CalendarInstance;
  refetch(): CalendarInstance;
  busy(on?: boolean): CalendarInstance;
  empty(on?: boolean, title?: string, hint?: string): CalendarInstance;
  error(on?: boolean, title?: string, hint?: string): CalendarInstance;
  /** Measure again after the space around it changed. */
  size(): CalendarInstance;
  destroy(): null;
}

export interface CalendarEventMap {
  'calendar:ready': CustomEvent<{ api: CalendarInstance }>;
  'calendar:update': CustomEvent<{ events: CalendarEventData[] }>;
  'calendar:dates': CustomEvent<{ view: string; start: Date; end: Date; title: string }>;
  'calendar:select': CustomEvent<{ start: Date; end: Date; allDay: boolean }>;
  'calendar:move': CustomEvent<{
    id: string;
    title: string;
    start: Date | null;
    end: Date | null;
    revert: () => void;
  }>;
  'calendar:error': CustomEvent<{ error: unknown }>;
}

export interface CalendarComponent extends Component<CalendarOptions, CalendarInstance> {
  defaults: CalendarOptions;
  views: Record<string, { label: string; title: string }>;
  tones: string[];
}

export declare const Calendar: CalendarComponent;

declare global {
  interface GlobalEventHandlersEventMap extends CalendarEventMap {}
}

export declare const create: typeof Calendar.create;
export declare const get: typeof Calendar.get;
export default Calendar;
