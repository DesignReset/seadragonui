import type { Component, Library } from '../_base/types.js';

export type ChartsType =
  | 'line' | 'area' | 'column' | 'bar' | 'pie' | 'donut'
  | 'gauge' | 'radar' | 'polar' | 'scatter' | 'bubble';

/** A number, a gap, or a point such as `{ x, y }` for scatter and bubble. */
export type ChartsPoint = number | null | { x: any; y: any; r?: number };

export interface ChartsSeries {
  name?: string;
  data: ChartsPoint[];
  /** Draw this one as another type, for a mixed chart. */
  type?: string | null;
  axis?: string | null;
  colour?: string | null;
  color?: string | null;
  fill?: any;
  dashed?: boolean;
}

/** One unnamed series, several lists, or named series. */
export type ChartsSeriesInput = number[] | Array<ChartsSeries | ChartsPoint[]>;

export interface ChartsData {
  labels: any[];
  series: Array<{ name: string; data: ChartsPoint[] }>;
}

export type ChartsTool = 'png' | 'csv' | 'copy' | 'reset';

export interface ChartsOptions {
  type?: ChartsType;
  labels?: any[] | null;
  series?: ChartsSeriesInput | null;
  /** Where to load the data from. */
  url?: string | null;
  /** Extra query parameters for `url`. */
  params?: Record<string, any> | null;
  height?: number | string | null;
  stacked?: boolean;
  horizontal?: boolean;
  legend?: 'auto' | 'html' | 'none';
  grid?: boolean;
  axes?: boolean;
  curve?: 'smooth' | 'straight' | 'stepped';
  /** `null` fills area and radar only. */
  fill?: any;
  cutout?: number | string | null;
  /** Text in the middle of a donut or gauge. */
  centre?: string | null;
  min?: number | null;
  max?: number | null;
  zoom?: boolean;
  tools?: ChartsTool[] | null;
  /** The downloaded file's name, without the extension. */
  filename?: string;
  /** The data table kept for screen readers. Default `true`. */
  table?: boolean;
  animate?: boolean;
  emptyText?: string;
  emptyHint?: string;
  errorText?: string;
  /** Raw Chart.js options, merged over the rest. */
  options?: Record<string, any> | null;
  /** The `chart.js` library, when it is not on `window`. */
  Chart?: Library;
  onReady?: ((data: any, charts: ChartsInstance) => void) | null;
  /** `hit` is Chart.js's active element. */
  onSelect?: ((hit: any, charts: ChartsInstance) => void) | null;
}

export interface ChartsInstance {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  /** The Chart.js instance, or `null` before there is data. */
  chart: Library;
  options: ChartsOptions;
  data(): ChartsData;
  setData(labels?: any[] | null, series?: ChartsSeriesInput | null): ChartsInstance;
  setSeries(name: string, data: ChartsPoint[]): ChartsInstance;
  /** Add one label, with one value for each series. */
  push(label: any, values: ChartsPoint | ChartsPoint[]): ChartsInstance;
  /** Drop the oldest label. */
  shift(): ChartsInstance;
  /** Show or hide a series, or a slice of a pie. */
  toggle(index: number, shown?: boolean): ChartsInstance;
  load(url?: string): ChartsInstance;
  busy(on?: boolean): ChartsInstance;
  empty(on?: boolean, title?: string, hint?: string): ChartsInstance;
  csv(): string;
  /** A data URL, or an empty string before there is a chart. */
  png(): string;
  resetZoom(): ChartsInstance;
  refresh(): ChartsInstance;
  destroy(): null;
}

export interface ChartsEventMap {
  /** `data` is there after a load, `chart` after the first drawing. */
  'charts:ready': CustomEvent<{ charts: ChartsInstance; chart?: Library; data?: any }>;
  'charts:update': CustomEvent<{ charts: ChartsInstance; chart: Library }>;
  'charts:select': CustomEvent<{
    charts: ChartsInstance;
    seriesIndex: number;
    pointIndex: number;
    label: any;
    value: ChartsPoint;
  }>;
  'charts:error': CustomEvent<{ charts: ChartsInstance; error: unknown }>;
}

export interface ChartsComponent extends Component<ChartsOptions, ChartsInstance> {
  defaults: ChartsOptions;
  types: Record<ChartsType, Record<string, any>>;
}

export declare const Charts: ChartsComponent;

declare global {
  interface GlobalEventHandlersEventMap extends ChartsEventMap {}
}

export declare const create: typeof Charts.create;
export declare const get: typeof Charts.get;
export default Charts;
