/** Where to look for elements: the document, or any element inside it. */
export type Root = Document | DocumentFragment | Element;

/** What `get()` takes when it only accepts an element. */
export type ElementRef = Element | null | undefined;

/** What `get()` takes when a string works as well as an element. */
export type NamedRef = Element | string | null | undefined;

/**
 * A third-party library, or an object that belongs to one. Left loose on
 * purpose: the libraries are optional, so these types must not need them.
 */
export type Library = any;

/**
 * The shape nearly every component has. Call it to start every matching
 * element on the page, or use `create` and `get` for a single one.
 */
export interface Component<Options, Instance, Ref = ElementRef, Target = Element> {
  /** Start every matching element and return the instances. */
  (options?: Options): Instance[];
  /** Start one element. `null` on the server, or when the markup is not there. */
  create(el: Target, options?: Options): Instance | null;
  /** The instance on an element, or `null`. */
  get(ref: Ref): Instance | null;
}
