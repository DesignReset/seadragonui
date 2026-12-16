/*!
 * Image: the placeholder, the fade and the fallback
 *
 * The frame works without this. A .image with an aspect-ratio reserves its
 * space, crops what arrives and rounds its corners from CSS alone, and most
 * pictures on most pages need nothing more. What this adds is the three
 * things that need to know WHEN the picture arrived, or whether it did:
 * the shimmer that fills the frame until it does, the fade it hands over to,
 * and the fallback that replaces the browser's torn-page glyph when it does
 * not.
 *
 * window.Image IS STILL THE BROWSER'S. It is the HTMLImageElement constructor,
 * the thing `new Image()` returns, and this never assigns to it: from the
 * script-tag bundle this component is SeadragonUI.Image. An import is different.
 * `import { Image } from 'seadragonui'` hides the constructor inside that one
 * file, so where you also preload pictures with `new Image()`, rename it:
 *   import { Image as ImageFrame } from 'seadragonui';
 *
 * Markup:
 *   <div class="image image--16x9" data-image>
 *     <img class="image-el" src="hero.jpg" alt="">
 *     <span class="image-fallback" aria-hidden="true">
 *       <svg viewBox="0 0 24 24" ...></svg>
 *     </span>
 *   </div>
 *
 * Usage:
 *   import { Image } from 'seadragonui';    // or 'seadragonui/image'
 *   Image();                            // every [data-image] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Image();</script>
 *
 *   Image.create(el, options);          // or one
 *   Image.get(el);                      // the instance, from the frame or
 *                                       // anything inside it
 *
 * Options:
 *   Image({
 *     root:     document,  // where to look for [data-image]
 *     minShow:  0,         // ms to hold the placeholder for once it is up
 *     onLoad:   function (instance) {},
 *     onError:  function (instance) {}
 *   });
 *
 * Each instance: { el, img, state(), refresh(), destroy() }
 *
 * Events (bubble from the frame):
 *   'image:load'   detail: { image, cached }
 *   'image:error'  detail: { image, src }
 *
 * THE SCRIPT ADDS THE CLASS THAT HIDES THE PICTURE. Nothing in the
 * stylesheet hides .image-el on its own — the hiding hangs off .is-pending,
 * which only this can set. Hide-by-default and reveal-on-load is the obvious
 * way round and it is a trap: the first time the script fails to load, every
 * picture on the site is a grey box. Here a missing script costs you the
 * shimmer and the fade, and nothing else.
 *
 * A CACHED PICTURE NEVER GOES PENDING. img.complete is already true by the
 * time this runs for anything in the HTTP cache or anything decoded before
 * the script, so those are marked loaded on the spot — no class, no shimmer,
 * no fade from nothing. A placeholder that flashes for 20ms is worse than
 * no placeholder, and this is the common case on every page after the first.
 *
 * complete IS NOT success. It means the browser has finished trying.
 * naturalWidth is what separates a decoded picture from a 404, which is why
 * both are checked and why `complete` alone is never enough.
 *
 * LAZY PICTURES STAY PENDING UNTIL THEY ARE SCROLLED TO, because that is
 * what loading="lazy" means — the request has not been made yet. That is
 * usually what you want, the placeholder being exactly the thing to show in
 * a space that has not been filled. It does mean a long list of lazy frames
 * runs a shimmer each, off screen, for as long as the list is unscrolled; on
 * a page with dozens, leave data-image off and let the frames sit in --soft.
 */
import { isBrowser, merge, toArray, emitUncancelable, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  minShow: 0,
  onLoad: null,
  onError: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);

  var img = el.querySelector('.image-el') || el.querySelector('img');
  if (!img) {
    if (window.console && console.warn) {
      console.warn('Image: no <img> inside this frame, so there is no load to wait for.', el);
    }
    return null;
  }

  var api;
  var listeners = [];
  var timer = null;
  var shownAt = 0;
  var state = 'pending';

  function on(target, type, handler) {
    target.addEventListener(type, handler);
    listeners.push([target, type, handler]);
  }

  function pending() {
    state = 'pending';
    shownAt = Date.now();
    el.classList.add('is-pending');
    el.classList.remove('is-loaded', 'is-failed');
  }

  /* The placeholder, once up, stays up for minShow — not from when the
     request started. Measuring from when it appeared is what keeps the
     guarantee honest: a picture that takes 10ms never shows a placeholder
     at all, and one that shows it gets to finish showing it. */
  function settle(next) {
    var wait = 0;
    if (opts.minShow > 0 && el.classList.contains('is-pending')) {
      wait = Math.max(0, opts.minShow - (Date.now() - shownAt));
    }
    if (timer) { clearTimeout(timer); timer = null; }
    if (wait) timer = setTimeout(next, wait);
    else next();
  }

  function succeed(cached) {
    settle(function () {
      state = 'loaded';
      el.classList.remove('is-pending', 'is-failed');
      el.classList.add('is-loaded');
      if (opts.onLoad) opts.onLoad(api);
      emitUncancelable(el, 'image:load', { image: api, cached: !!cached });
    });
  }

  function fail() {
    settle(function () {
      state = 'failed';
      el.classList.remove('is-pending', 'is-loaded');
      el.classList.add('is-failed');
      if (opts.onError) opts.onError(api);
      emitUncancelable(el, 'image:error', { image: api, src: img.currentSrc || img.src });
    });
  }

  /* Read the element's own state rather than trusting what we were told
     last. Called at start-up and again from refresh(), which is what a
     page that swaps src should call — the <img> fires load again, but a
     frame already marked .is-loaded would otherwise never go back to
     pending and the new picture would appear without a placeholder. */
  function read() {
    if (img.complete) {
      /* See the header: complete means "finished trying". */
      if (img.naturalWidth > 0) succeed(true);
      else fail();
      return;
    }
    pending();
  }

  api = {
    el: el,
    img: img,

    state: function () { return state; },

    refresh: function () {
      if (timer) { clearTimeout(timer); timer = null; }
      read();
      return state;
    },

    destroy: function () {
      if (timer) { clearTimeout(timer); timer = null; }
      listeners.forEach(function (entry) {
        entry[0].removeEventListener(entry[1], entry[2]);
      });
      listeners = [];
      el.classList.remove('is-pending');
      byElement.delete(el);
      return null;
    }
  };

  on(img, 'load', function () { succeed(false); });
  on(img, 'error', fail);

  /* alt="" is a decision — "this picture says nothing the text does not
     already say" — and no alt at all is an omission. They are different,
     and only one of them is a bug, so the check is for the attribute's
     presence rather than for its value. */
  if (!img.hasAttribute('alt') && window.console && console.warn) {
    console.warn('Image: this picture has no alt attribute. Describe it, ' +
      'or write alt="" to say it is decorative.', img);
  }

  byElement.set(el, api);
  read();
  return api;
}

function Image(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-image]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  /* Not deferred to DOMContentLoaded when the document is already parsed,
     and deliberately not deferred at all beyond that: the earlier this
     runs, the smaller the window in which a picture can decode before the
     frame knows to wait for it. */
  onReady(init);

  return instances;
}

function get(el) {
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var host = el.closest ? el.closest('[data-image]') : null;
  return (host && byElement.get(host)) || null;
}

Image.create = create;
Image.get = get;

export { Image, create, get };
export default Image;
