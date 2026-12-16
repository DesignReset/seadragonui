import type { Component, Library } from '../_base/types.js';

export type MapsLatLng = [lat: number, lng: number];

export type MapsPoint = MapsLatLng | { lat: number; lng: number };

export interface MapsMarkerInfo {
  id?: string | number | null;
  title?: string;
  text?: string;
  /** A colour, `1` to `8`. */
  tone?: number;
  group?: string | null;
  value?: any;
}

export type MapsMarker = MapsLatLng | (MapsMarkerInfo & { lat: number; lng: number });

export interface MapsShape {
  type?: 'line' | 'polygon' | 'circle' | (string & {});
  title?: string;
  text?: string;
  tone?: number;
  /** For a line or a polygon. */
  points?: MapsPoint[];
  /** For a circle. */
  centre?: MapsPoint;
  /** For a circle, in metres. */
  radius?: number;
}

/** A marker as the map keeps it. */
export interface MapsMarkerRecord {
  id: string;
  lat: number;
  lng: number;
  title: string;
  text: string;
  tone: number;
  group: string | null;
  value: any;
  /** The Leaflet layer. */
  layer: Library;
}

export interface MapsShapeRecord {
  type: string;
  title: string;
  text: string;
  tone: number;
  radius: number;
  centre: MapsLatLng | null;
  points: any[];
  layer: Library;
}

export interface MapsInput {
  markers?: MapsMarker[] | null;
  shapes?: MapsShape[] | null;
  geojson?: any;
}

export interface MapsData {
  markers: MapsMarkerRecord[];
  shapes: MapsShapeRecord[];
  geojson: any;
}

/** Colour regions by one of their properties. */
export interface MapsChoropleth {
  property: string;
  steps: number[];
  labels?: string[];
  title?: string;
}

export type MapsControl = 'zoom' | 'locate' | 'fullscreen' | 'reset';

export interface MapsOptions {
  /** `null` fits the data. */
  centre?: MapsPoint | null;
  zoom?: number | null;
  minZoom?: number;
  maxZoom?: number;
  /** `'osm'`, or a `{z}/{x}/{y}` address. `null` draws no tiles. */
  tiles?: string | null;
  attribution?: string | null;
  prefix?: string | null;
  markers?: MapsMarker[] | null;
  shapes?: MapsShape[] | null;
  geojson?: any;
  /** Where to load the data from. */
  url?: string | null;
  cluster?: boolean;
  clusterRadius?: number;
  choropleth?: MapsChoropleth | null;
  pin?: 'dot' | 'drop' | 'none';
  popup?: boolean;
  tooltip?: boolean;
  /** Names that are always on, beside the markers. */
  labels?: boolean;
  controls?: MapsControl[] | null;
  scale?: boolean;
  legend?: boolean | 'scale';
  /** `'ctrl'` zooms only while Ctrl is held. */
  scroll?: 'on' | 'off' | 'ctrl';
  drag?: boolean;
  height?: number | string | null;
  padding?: number;
  /** The list of places kept for screen readers. */
  list?: boolean;
  emptyText?: string;
  emptyHint?: string;
  errorText?: string;
  /** Raw Leaflet options, merged over the rest. */
  options?: Record<string, any> | null;
  /** The `leaflet` library, when it is not on `window`. */
  L?: Library;
  onReady?: ((data: MapsData, maps: MapsInstance) => void) | null;
  onSelect?: ((item: any, kind: string, maps: MapsInstance) => void) | null;
}

export interface MapsInstance {
  el: HTMLElement;
  id: string;
  /** The Leaflet map, or `null` once destroyed. */
  readonly map: Library;
  data(): MapsData;
  setData(data: MapsInput): MapsInstance;
  /** Returns the marker's id, or `null` if it had no usable position. */
  add(marker: MapsMarker): string | null;
  move(id: string | number, lat: number, lng: number): MapsInstance;
  remove(id: string | number): MapsInstance;
  find(id: string | number): MapsMarkerRecord | null;
  /** Everything, one marker, several markers, or a Leaflet bounds. */
  fitTo(what?: any, smooth?: boolean): MapsInstance;
  flyTo(lat: number, lng: number, zoom?: number): MapsInstance;
  /** Open a marker's popup. */
  open(id: string | number): MapsInstance;
  close(): MapsInstance;
  /** Show or hide a group, by its place in the legend. */
  toggle(index: number, shown?: boolean): MapsInstance;
  load(url?: string): MapsInstance;
  locate(): MapsInstance;
  fullscreen(on?: boolean): MapsInstance;
  reset(): MapsInstance;
  busy(on?: boolean): MapsInstance;
  empty(on?: boolean, title?: string, hint?: string): MapsInstance;
  /** Measure again after the space around it changed. */
  invalidate(): MapsInstance;
  refresh(): MapsInstance;
  destroy(): null;
}

export interface MapsEventMap {
  'maps:ready': CustomEvent<{ maps: MapsInstance; map: Library }>;
  'maps:update': CustomEvent<{
    maps: MapsInstance;
    from?: string;
    item?: MapsMarkerRecord;
    id?: string;
    group?: string;
    shown?: boolean;
  }>;
  /** Cancel it to skip `onSelect`. */
  'maps:select': CustomEvent<{ maps: MapsInstance; kind: string; item: any; latlng: any }>;
  'maps:move': CustomEvent<{ maps: MapsInstance; lat: number; lng: number; zoom: number; from?: string }>;
  'maps:error': CustomEvent<{ maps: MapsInstance; hint: string }>;
}

export interface MapsComponent extends Component<MapsOptions, MapsInstance> {
  defaults: MapsOptions;
  pins: Record<string, any>;
  tiles: Record<string, { url: string; attribution: string; maxZoom: number }>;
}

export declare const Maps: MapsComponent;

declare global {
  interface GlobalEventHandlersEventMap extends MapsEventMap {}
}

export declare const create: typeof Maps.create;
export declare const get: typeof Maps.get;
export default Maps;
