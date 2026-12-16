import type { Component, Library, NamedRef, Root } from '../_base/types.js';

/** A `File`, plus what the Dropzone library adds to it. */
export type DropzoneFile = File & {
  status?: string;
  accepted?: boolean;
  previewElement?: HTMLElement;
  [key: string]: any;
};

export interface DropzoneOptions {
  root?: Root | null;
  url?: string | null;
  method?: string;
  /** The form field the file is sent as. Default `'file'`. */
  paramName?: string;
  withCredentials?: boolean;
  headers?: Record<string, string> | null;
  params?: Record<string, any> | ((...args: any[]) => Record<string, any>) | null;
  /** Milliseconds. `null` is the browser's own. */
  timeout?: number | null;
  /** Send the file as the request body, not as form data. */
  binaryBody?: boolean;
  /** Written as the `accept` attribute is: types and extensions, with commas. */
  accept?: string | null;
  /** Bytes, or a string such as `'5mb'`. `0` is no limit. */
  maxSize?: number | string;
  maxFiles?: number;
  /** Send on drop. Default `true`. */
  auto?: boolean;
  queue?: boolean;
  /** Uploads in flight at once. Default `2`. */
  parallel?: number;
  chunking?: boolean;
  forceChunking?: boolean;
  chunkSize?: number;
  parallelChunks?: boolean;
  retryChunks?: boolean;
  retryChunksLimit?: number;
  /** A selector for the preview list. */
  previews?: string | null;
  thumbnails?: boolean;
  thumbSize?: number;
  layout?: 'grid' | null;
  clickable?: boolean;
  /** Pretend to upload, for a demo. */
  simulate?: boolean;
  simulateSpeed?: number;
  simulateFail?: string | ((file: DropzoneFile) => string | null | undefined | false) | null;
  /** The library's `dict*` strings. */
  dict?: Record<string, any> | null;
  /** Raw Dropzone options, merged over the rest. */
  options?: Record<string, any> | null;
  /** The `dropzone` library, when it is not on `window`. */
  Dropzone?: Library;
  onAdd?: ((field: DropzoneInstance, file: DropzoneFile) => void) | null;
  onProgress?: ((field: DropzoneInstance, file: DropzoneFile, percent: number) => void) | null;
  onSuccess?: ((field: DropzoneInstance, file: DropzoneFile, response: any) => void) | null;
  onError?: ((field: DropzoneInstance, file: DropzoneFile, message: string) => void) | null;
  /** The queue has run dry. */
  onComplete?: ((field: DropzoneInstance) => void) | null;
}

export interface DropzoneInstance {
  el: HTMLElement;
  zone: HTMLElement | null;
  list: HTMLElement | null;
  /** The library's own instance. */
  dropzone: Library;
  send(): DropzoneInstance;
  /** With no file, every upload in flight. */
  cancel(file?: DropzoneFile): DropzoneInstance;
  retry(file: DropzoneFile): DropzoneInstance;
  remove(file: DropzoneFile): DropzoneInstance;
  /** Pass `false` to leave uploads in flight alone. */
  clear(cancel?: boolean): DropzoneInstance;
  files(): DropzoneFile[];
  queued(): DropzoneFile[];
  count(): number;
  enable(): DropzoneInstance;
  disable(): DropzoneInstance;
  destroy(): null;
}

export interface DropzoneEventMap {
  'dropzone:add': CustomEvent<{ field: DropzoneInstance; file: DropzoneFile }>;
  'dropzone:remove': CustomEvent<{ field: DropzoneInstance; file: DropzoneFile }>;
  'dropzone:progress': CustomEvent<{ field: DropzoneInstance; file: DropzoneFile; percent: number }>;
  'dropzone:total': CustomEvent<{ field: DropzoneInstance; percent: number; bytes: number; sent: number }>;
  'dropzone:success': CustomEvent<{ field: DropzoneInstance; file: DropzoneFile; response: any }>;
  'dropzone:error': CustomEvent<{ field: DropzoneInstance; file: DropzoneFile; message: string }>;
  'dropzone:queue': CustomEvent<{ field: DropzoneInstance; files: DropzoneFile[] }>;
}

export interface DropzoneComponent
  extends Component<DropzoneOptions, DropzoneInstance, NamedRef, Element | string> {
  all(): DropzoneInstance[];
  defaults: DropzoneOptions;
  readonly library: Library;
}

export declare const Dropzone: DropzoneComponent;

declare global {
  interface GlobalEventHandlersEventMap extends DropzoneEventMap {}
}

export declare const create: typeof Dropzone.create;
export declare const get: typeof Dropzone.get;
export default Dropzone;
