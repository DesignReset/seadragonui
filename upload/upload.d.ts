import type { Component, Root } from '../_base/types.js';

export interface UploadOptions {
  root?: Root | null;
  /** Bytes, or a string such as `'5mb'`. `0` is no limit. */
  maxSize?: number | string;
  /** `0` is no limit. */
  maxFiles?: number;
  thumbnails?: boolean;
  onChange?: ((upload: UploadInstance, detail: UploadChangeDetail) => void) | null;
  onReject?: ((upload: UploadInstance, detail: UploadRejectDetail) => void) | null;
}

export interface UploadInstance {
  el: HTMLElement;
  input: HTMLInputElement;
  files(): File[];
  add(files: ArrayLike<File>): UploadInstance;
  remove(file: File): UploadInstance;
  clear(): UploadInstance;
  /** Show how far a file has got. The sending is yours. */
  progress(file: File, percent: number, state?: string, note?: string): UploadInstance;
  refresh(): UploadInstance;
  destroy(): null;
}

export interface UploadChangeDetail {
  upload: UploadInstance;
  files: File[];
  added: File[];
}

export interface UploadRejectDetail {
  upload: UploadInstance;
  rejected: Array<{ file: File; reason: 'count' | 'type' | 'size' }>;
}

export interface UploadEventMap {
  'upload:change': CustomEvent<UploadChangeDetail>;
  'upload:reject': CustomEvent<UploadRejectDetail>;
  /** Cancel it to keep the file. */
  'upload:remove': CustomEvent<{ upload: UploadInstance; file: File }>;
}

export declare const Upload: Component<UploadOptions, UploadInstance>;

declare global {
  interface GlobalEventHandlersEventMap extends UploadEventMap {}
}

export declare const create: typeof Upload.create;
export declare const get: typeof Upload.get;
export default Upload;
