/*!
 * Lightbox: GLightbox, wearing the kit's clothes
 *
 * GLightbox is small, dependency-free and good at the awkward parts — the
 * swipe, the pinch-zoom, the focus trap, putting an inline element back where
 * it came from on close. It knows nothing about this kit: its scrim is #000,
 * its panels are #fff, its slide title asks for Arial, and it has never heard
 * of .dark. This file is the layer between the two. It translates the kit's
 * data-attributes into GLightbox's, groups triggers into galleries, adds a
 * counter, keeps video away from a CDN, and then gets out of the way:
 * `.glightbox` is the GLightbox instance for anything this does not cover.
 *
 * Markup:
 *   <link rel="stylesheet" href="../seadragonui/vendor/glightbox/glightbox.css">
 *   <link rel="stylesheet" href="../seadragonui/lightbox/lightbox.css">
 *
 *   <div class="lightbox-grid">
 *     <a class="lightbox-item" href="photo-1.jpg"
 *        data-lightbox data-lightbox-gallery="tour"
 *        data-lightbox-title="The hall"
 *        data-lightbox-desc="Looking north from the stair.">
 *       <img src="thumb-1.jpg" alt="The hall, looking north">
 *     </a>
 *   </div>
 *
 *   <script src="seadragonui/vendor/glightbox/glightbox.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Lightbox();</script>
 *
 * With a bundler (npm i glightbox):
 *   import GLightbox from 'glightbox';
 *   import { Lightbox } from 'seadragonui';   // or 'seadragonui/lightbox'
 *   Lightbox.defaults.GLightbox = GLightbox;   // once, for every gallery
 *   Lightbox();
 *
 * Usage:
 *   Lightbox()                      initialise every [data-lightbox] gallery
 *   Lightbox.create(what, options)  one gallery, from a name, a node or a list
 *   Lightbox.get(what)              the instance, by gallery name or trigger
 *   Lightbox.all()                  every instance on the page
 *
 * Instance:
 *   .glightbox                      the GLightbox instance
 *   .open(i) / .close()
 *   .next() / .prev() / .goTo(i)
 *   .add(slide, index)              returns the new count
 *   .remove(index)
 *   .count() / .index()
 *   .slides()                       the current slide configs
 *   .reload()                       re-scan after the DOM changed
 *   .destroy()
 *
 * Events: lightbox:open, lightbox:change, lightbox:close.
 * They fire on the gallery's host — the [data-lightbox-group] element if the
 * page provides one, otherwise `document` — and they bubble.
 *
 * ONE INSTANCE PER GALLERY, NOT PER ELEMENT. Every other component here is
 * one instance per root element, because every other component here IS a root
 * element. A lightbox is not: it is a set of triggers scattered through a
 * page and one overlay shared between them. So instances are keyed by gallery
 * name instead, and a trigger with no data-lightbox-gallery is given a
 * generated one so that it becomes a gallery of one. That generated name is
 * written back onto the element, which is the only markup this file changes
 * that an author did not ask for.
 *
 * WHY VIDEO NEVER REACHES cdn.plyr.io. This is the whole reason the file has
 * a video section at all. GLightbox types any YouTube, Vimeo or .mp4 URL as
 * `video`, and a video slide fetches the Plyr player — script and stylesheet
 * — from cdn.plyr.io at the moment it opens. That is a third-party request
 * this kit will not make: the whole premise is that a page works from disk.
 * Plyr is not vendored either, because it is 130 KB to restyle a play button.
 *
 * So this file rewrites video triggers before GLightbox ever sees them:
 *
 *   YouTube  ->  youtube-nocookie.com/embed/<id>, as an iframe slide
 *   Vimeo    ->  player.vimeo.com/video/<id>,     as an iframe slide
 *   .mp4 etc ->  a hidden <video controls>,       as an inline slide
 *
 * None of those is typed `video`, so the Plyr code path is never entered and
 * nothing is fetched from a CDN. What is given up is Plyr's chrome: a YouTube
 * slide wears YouTube's own player skin rather than a themed one. A page that
 * genuinely wants Plyr can force `type: video` through the escape hatch and
 * supply its own `plyr.js` / `plyr.css` paths — at which point the CDN
 * default applies again unless those are set, which is the author's call to
 * make and not this file's.
 */
import {
  isBrowser, mergeDefined, toArrayOrEmpty, emit, onReady,
  prefersReducedMotion, flag, esc, warner, vendorLib
} from '../_base/dom.js';

var DEFAULTS = {
  gallery: null,           /* restrict to one gallery name                 */
  selector: null,          /* a selector of your own, instead of the above */

  loop: false,
  zoomable: true,
  draggable: true,
  touchNavigation: true,
  keyboardNavigation: true,
  closeOnOutsideClick: true,
  closeButton: true,
  preload: true,

  counter: true,           /* the "3 of 12" indicator                      */
  descPosition: 'bottom',  /* bottom | top | left | right                  */
  width: '900px',          /* inline and iframe slides                     */
  height: '506px',

  openEffect: 'zoom',      /* zoom | fade | none                           */
  closeEffect: 'zoom',
  slideEffect: 'slide',

  moreText: 'See more',
  moreLength: 60,

  video: true,             /* rewrite video triggers; false leaves them    */
  videoAttrs: 'controls playsinline preload="metadata"',

  options: null,           /* raw GLightbox options, merged over ours      */
  GLightbox: null,         /* the library; window.GLightbox when not given */

  onOpen: null,
  onChange: null,
  onClose: null
};

var VIDEO_FILE = /\.(mp4|webm|ogv|ogg|mov|m4v)(\?|#|$)/i;

var instances = [];
var seq = 0;
var warn = warner('lightbox');

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* ======================================================================= *
   Helpers
   ======================================================================= */

/* ======================================================================= *
   Video, kept away from the CDN — see the note at the top
   ======================================================================= */

var YT = /(?:youtube\.com|youtube-nocookie\.com)\/(?:watch\?v=|embed\/|shorts\/|v\/)([\w-]{6,})/i;
var YT_SHORT = /youtu\.be\/([\w-]{6,})/i;
var VIMEO = /vimeo\.com\/(?:video\/)?(\d+)/i;

function embedUrl(href) {
  var m = href.match(YT) || href.match(YT_SHORT);
  if (m) return 'https://www.youtube-nocookie.com/embed/' + m[1];
  m = href.match(VIMEO);
  if (m) return 'https://player.vimeo.com/video/' + m[1];
  return null;
}

/* A self-hosted file cannot be an iframe — the browser would show its own
   bare video page inside the slide. It becomes a hidden <video> on the page
   instead, which GLightbox then moves into the slide as inline content and
   puts back on close.

   Titles and descriptions come from attributes an author wrote, but a
   description may legitimately hold markup, so only the attribute values
   this file puts into generated HTML, like the src here, go through esc(). */
function videoHost(href, opts) {
  var id = 'lightbox-video-' + (++seq);
  var box = document.createElement('div');
  box.className = 'lightbox-video';
  box.id = id;
  box.style.display = 'none';
  box.innerHTML = '<video ' + opts.videoAttrs + ' src="' + esc(href) + '"></video>';
  document.body.appendChild(box);
  return id;
}

/* WHERE A REWRITTEN URL HAS TO BE WRITTEN BACK. GLightbox reads
   element.href only on an <a>; for every other trigger the source comes
   from data-href, which bridge() fills in below. Put the new URL on the
   wrong one of those and the rewrite is silently undone: bridge() finds no
   data-href, copies data-lightbox-src — still the original YouTube watch
   URL — and the slide iframes a page YouTube will not allow in a frame.
   That failure is invisible from the markup, because href looks right. */
function source(el, url) {
  if (el.tagName === 'A') el.setAttribute('href', url);
  else el.setAttribute('data-href', url);
}

function putBack(el, name, value) {
  if (value === null) el.removeAttribute(name);
  else el.setAttribute(name, value);
}

/* `undo` collects what destroy() has to take back: the hidden <video> made
   for a file, and the link that points at it. */
function dressVideo(el, opts, undo) {
  if (!opts.video) return;
  if (el.getAttribute('data-lightbox-video') === 'done') return;

  var href = el.getAttribute('href') || el.getAttribute('data-lightbox-src') || '';
  if (!href) return;

  /* An explicit type is the author overriding us; leave it alone. */
  var declared = el.getAttribute('data-lightbox-type') || el.getAttribute('data-type');
  if (declared && declared !== 'video') return;

  var embed = embedUrl(href);
  if (embed) {
    el.setAttribute('data-lightbox-href', href);
    source(el, embed);
    el.setAttribute('data-type', 'external');
    el.setAttribute('data-lightbox-video', 'done');
    return;
  }

  if (VIDEO_FILE.test(href)) {
    var id = videoHost(href, opts);
    var where = el.tagName === 'A' ? 'href' : 'data-href';
    var oldSource = el.getAttribute(where);
    var oldType = el.getAttribute('data-type');
    undo.push(function () {
      var box = document.getElementById(id);
      if (box) box.parentNode.removeChild(box);
      if (el.getAttribute(where) !== '#' + id) return;
      putBack(el, where, oldSource);
      putBack(el, 'data-type', oldType);
      el.removeAttribute('data-lightbox-href');
      el.removeAttribute('data-lightbox-video');
    });
    el.setAttribute('data-lightbox-href', href);
    source(el, '#' + id);
    el.setAttribute('data-type', 'inline');
    el.setAttribute('data-lightbox-video', 'done');
  }
}

/* ======================================================================= *
   Kit attributes -> GLightbox attributes
   ======================================================================= */

/* GLightbox reads data-title, data-description and friends straight off the
   element. The kit namespaces everything, so the two have to be bridged.
   Copying rather than renaming means a page that already used GLightbox's
   own attributes keeps working. */
var BRIDGE = [
  ['data-lightbox-title', 'data-title'],
  ['data-lightbox-desc', 'data-description'],
  ['data-lightbox-description', 'data-description'],
  ['data-lightbox-desc-position', 'data-desc-position'],
  ['data-lightbox-type', 'data-type'],
  ['data-lightbox-width', 'data-width'],
  ['data-lightbox-height', 'data-height'],
  ['data-lightbox-effect', 'data-effect'],
  ['data-lightbox-alt', 'data-alt'],
  ['data-lightbox-srcset', 'data-srcset'],
  ['data-lightbox-sizes', 'data-sizes']
];

/* GLightbox decides a slide's type by looking for a file extension in the
   URL: /\.(jpeg|jpg|gif|png|webp|avif|svg)/ and so on. A data URI has no
   extension — "data:image/svg+xml;base64,..." never matches, because the
   pattern wants a dot before svg — so it falls all the way through to
   `external` and the picture opens in an iframe. It renders, which is what
   makes it easy to miss: an iframe showing an image looks almost right,
   just unzoomable and oddly boxed.
 
   This kit ships no binary assets, so every picture in its own pages is a
   data URI. Typing them here is not an edge case, it is the common case. */
function dataUriType(el) {
  if (el.hasAttribute('data-type') || el.hasAttribute('data-lightbox-type')) return;
  var src = el.getAttribute('href') || el.getAttribute('data-lightbox-src') ||
            el.getAttribute('data-href') || '';
  if (src.slice(0, 11) !== 'data:image/') return;
  el.setAttribute('data-type', 'image');
}

function bridge(el) {
  dataUriType(el);
  BRIDGE.forEach(function (pair) {
    if (el.hasAttribute(pair[0]) && !el.hasAttribute(pair[1])) {
      el.setAttribute(pair[1], el.getAttribute(pair[0]));
    }
  });
  if (el.hasAttribute('data-lightbox-zoom') && !el.hasAttribute('data-zoomable')) {
    el.setAttribute('data-zoomable', flag(el, 'data-lightbox-zoom', true) ? 'true' : 'false');
  }
  if (el.hasAttribute('data-lightbox-drag') && !el.hasAttribute('data-draggable')) {
    el.setAttribute('data-draggable', flag(el, 'data-lightbox-drag', true) ? 'true' : 'false');
  }
  /* A trigger is a control. An <a href="photo.jpg"> already reads as one,
     but a <button> or a <div> given data-lightbox does not. */
  if (el.tagName !== 'A' && el.tagName !== 'BUTTON' && !el.hasAttribute('tabindex')) {
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
  }

  /* WHERE A NON-ANCHOR TRIGGER GETS ITS URL FROM. GLightbox only reads a
     source off two kinds of element: `element.href` on an <a>, and
     `element.src` on an <img>. Give data-lightbox to a <button> or a <div>
     and the slide is built with no href at all — it opens empty, with
     nothing in the console to say why.

     Everything in `data` can also come from a matching data-* attribute,
     though, and href is one of those keys. So for any other element the
     URL is copied to data-href, which GLightbox does pick up. That makes
     <button data-lightbox data-lightbox-src="..."> work, and it is also
     why nothing here needs an invalid href attribute on a <button>. */
  if (el.tagName !== 'A' && el.tagName !== 'IMG' && !el.hasAttribute('data-href')) {
    var src = el.getAttribute('data-lightbox-src') || el.getAttribute('href');
    if (src) el.setAttribute('data-href', src);
  }
}

/* ======================================================================= *
   One gallery
   ======================================================================= */

function build(name, triggers, options) {
  var opts = mergeDefined(DEFAULTS, options || {});

  /* Looked up here, not on import: it is an optional install, and on a
     script-tag page its file may load after this one. */
  var Library = vendorLib('GLightbox', opts.GLightbox);
  if (!Library) {
    throw new Error('seadragonui/lightbox needs GLightbox: npm i glightbox, then pass it as the ' +
      'GLightbox option, or load vendor/glightbox/glightbox.js first.');
  }

  var undo = [];

  triggers.forEach(function (el) {
    el.setAttribute('data-lightbox-gallery', name);
    dressVideo(el, opts, undo);
    bridge(el);
    el.setAttribute('data-gallery', name);
  });

  var host = document.querySelector('[data-lightbox-group="' + name.replace(/"/g, '\\"') + '"]')
          || document;

  var api = null;
  var counterEl = null;

  var effects = prefersReducedMotion()
    ? { openEffect: 'none', closeEffect: 'none', slideEffect: 'none' }
    : { openEffect: opts.openEffect, closeEffect: opts.closeEffect, slideEffect: opts.slideEffect };

  var config = {
    selector: '[data-lightbox][data-lightbox-gallery="' + name + '"]',
    loop: !!opts.loop,
    zoomable: !!opts.zoomable,
    draggable: !!opts.draggable,
    touchNavigation: !!opts.touchNavigation,
    keyboardNavigation: !!opts.keyboardNavigation,
    closeOnOutsideClick: !!opts.closeOnOutsideClick,
    closeButton: !!opts.closeButton,
    preload: !!opts.preload,
    descPosition: opts.descPosition,
    width: opts.width,
    height: opts.height,
    moreText: opts.moreText,
    moreLength: opts.moreLength,
    openEffect: effects.openEffect,
    closeEffect: effects.closeEffect,
    slideEffect: effects.slideEffect
  };

  /* ---- the counter --------------------------------------------------- */

  function syncCounter() {
    if (!opts.counter || !counterEl || !gl) return;
    var total = gl.elements ? gl.elements.length : 0;
    var at = (gl.index || 0) + 1;
    counterEl.textContent = total > 1 ? at + ' of ' + total : '';
  }

  function mountCounter() {
    if (!opts.counter) return;
    var box = document.querySelector('.glightbox-container');
    if (!box) return;
    counterEl = box.querySelector('.lightbox-counter');
    if (!counterEl) {
      counterEl = document.createElement('div');
      counterEl.className = 'lightbox-counter';
      /* Announced rather than silent: on a gallery of twenty, "where am I"
         is the question the counter exists to answer, and a sighted reader
         gets it for free. */
      counterEl.setAttribute('aria-live', 'polite');
      counterEl.setAttribute('role', 'status');
      box.appendChild(counterEl);
    }
    syncCounter();
  }

  /* ---- hooks ---------------------------------------------------------- */

  config.onOpen = function () {
    mountCounter();
    emit(host, 'lightbox:open', { gallery: name, api: api, index: gl.index });
    if (typeof opts.onOpen === 'function') opts.onOpen(api);
  };

  config.afterSlideChange = function (prev, current) {
    syncCounter();
    emit(host, 'lightbox:change', {
      gallery: name, api: api,
      index: gl.index,
      slide: current && current.slideNode,
      trigger: current && current.trigger
    });
    if (typeof opts.onChange === 'function') opts.onChange(api, current);
  };

  config.onClose = function () {
    emit(host, 'lightbox:close', { gallery: name, api: api });
    if (typeof opts.onClose === 'function') opts.onClose(api);
  };

  /* The escape hatch, last so it beats everything above. */
  if (opts.options) config = mergeDefined(config, opts.options);
  if (opts.selector) config.selector = opts.selector;

  var gl;
  try {
    gl = Library(config);
  } catch (e) {
    warn('construct', 'GLightbox refused the configuration: ' + e.message);
    return null;
  }

  /* ---- the api -------------------------------------------------------- */

  api = {
    name: name,
    host: host,
    glightbox: gl,

    open: function (i) {
      if (i === undefined) gl.open();
      else gl.openAt(i);
      return api;
    },
    close: function () { gl.close(); return api; },
    next: function () { gl.nextSlide(); return api; },
    prev: function () { gl.prevSlide(); return api; },
    goTo: function (i) { gl.goToSlide(i); return api; },

    add: function (slide, index) {
      gl.insertSlide(slide, index);
      syncCounter();
      return gl.elements ? gl.elements.length : 0;
    },
    remove: function (index) {
      gl.removeSlide(index);
      syncCounter();
      return api;
    },

    count: function () { return gl.elements ? gl.elements.length : 0; },
    index: function () { return gl.index || 0; },
    slides: function () { return (gl.elements || []).slice(); },

    reload: function () {
      toArrayOrEmpty(document.querySelectorAll(config.selector)).forEach(function (el) {
        dressVideo(el, opts, undo);
        bridge(el);
      });
      gl.reload();
      return api;
    },

    destroy: function () {
      gl.destroy();
      undo.forEach(function (fn) { fn(); });
      undo = [];
      if (counterEl && counterEl.parentNode) counterEl.parentNode.removeChild(counterEl);
      counterEl = null;
      var at = instances.indexOf(api);
      if (at >= 0) instances.splice(at, 1);
      triggers.forEach(function (el) { byElement.delete(el); });
      return null;
    }
  };

  triggers.forEach(function (el) { byElement.set(el, api); });
  instances.push(api);
  return api;
}

/* ======================================================================= *
   The global
   ======================================================================= */

function group(els) {
  var byName = {};
  var order = [];
  els.forEach(function (el) {
    var name = el.getAttribute('data-lightbox-gallery');
    if (!name) {
      name = 'lightbox-' + (++seq);
      el.setAttribute('data-lightbox-gallery', name);
    }
    if (!byName[name]) { byName[name] = []; order.push(name); }
    byName[name].push(el);
  });
  return order.map(function (n) { return { name: n, els: byName[n] }; });
}

function Lightbox(options) {
  var started = [];
  function run() {
    var all = toArrayOrEmpty(document.querySelectorAll('[data-lightbox]'));
    if (options && options.gallery) {
      all = all.filter(function (el) {
        return el.getAttribute('data-lightbox-gallery') === options.gallery;
      });
    }
    group(all).forEach(function (g) {
      if (byElement.has(g.els[0])) return;
      var made = build(g.name, g.els, options);
      if (made) started.push(made);
    });
  }
  onReady(run);
  return started;
}

/* `what` may be a gallery name, a trigger element, a NodeList or an array. */
function create(what, options) {
  if (!isBrowser) return null;
  var els;
  if (typeof what === 'string') {
    els = toArrayOrEmpty(document.querySelectorAll(
      '[data-lightbox][data-lightbox-gallery="' + what + '"]'));
    if (!els.length) els = toArrayOrEmpty(document.querySelectorAll(what));
    if (!els.length) { warn('create', 'nothing matched "' + what + '".'); return null; }
    return build(els[0].getAttribute('data-lightbox-gallery') || what, els, options);
  }
  els = (what && what.nodeType === 1) ? [what] : toArrayOrEmpty(what);
  if (!els.length) { warn('create', 'create() was given nothing to work with.'); return null; }
  var name = els[0].getAttribute('data-lightbox-gallery') || ('lightbox-' + (++seq));
  return build(name, els, options);
}

function get(what) {
  if (!what) return null;
  if (what.nodeType === 1) {
    if (byElement.has(what)) return byElement.get(what);
    var near = what.closest ? what.closest('[data-lightbox]') : null;
    return (near && byElement.get(near)) || null;
  }
  for (var i = 0; i < instances.length; i++) {
    if (instances[i].name === what) return instances[i];
  }
  return null;
}

Lightbox.create = create;
Lightbox.get = get;
Lightbox.all = function () { return instances.slice(); };
Lightbox.defaults = DEFAULTS;

export { Lightbox, create, get };
export default Lightbox;
