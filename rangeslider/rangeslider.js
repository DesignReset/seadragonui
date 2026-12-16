/*!
 * Range slider: noUiSlider, wearing the kit's clothes
 *
 * noUiSlider does the things an <input type="range"> cannot: two or more
 * handles on one track, a filled bar between them, a minimum or maximum
 * distance between handles, a scale that is not linear, pips, and tooltips
 * that follow the thumb. It is touch-aware, keyboard-aware and has no
 * dependencies. What it is not is a form field, and what it does not know is
 * this kit — its track is #FAFAFA with a #D3D3D3 border and its handle is a
 * 34x28 white rectangle with three grey stripes down the middle.
 *
 * This file is the layer between the two. It reads the kit's attributes,
 * supplies a number formatter, keeps hidden inputs in step so the thing
 * posts with a form, writes the readout, and then gets out of the way:
 * `.slider` on an instance is the noUiSlider object.
 *
 * THE NAME IS `RangeSlider`.
 * `Slider` is taken — by the kit's own component, the restyled
 * <input type="range"> in `slider/` — and `NoUiSlider` would differ from the
 * library's own `noUiSlider` by one capital letter, which is a typo waiting
 * to happen. So the wrapper is `RangeSlider`, and
 * `RangeSlider.library` is the library itself.
 *
 * THE OTHER SLIDER. Reach for `slider/` whenever one value on a straight
 * scale is what is wanted: it is a real form field, it needs no JavaScript
 * to work, and the browser implements the whole of it. Reach for this one
 * when that is not enough. Neither replaces the other.
 *
 * Markup:
 *   <link rel="stylesheet" href="../seadragonui/vendor/nouislider/nouislider.css">
 *   <link rel="stylesheet" href="../seadragonui/rangeslider/rangeslider.css">
 *
 *   <div class="rangeslider" data-rangeslider
 *        data-rangeslider-min="0" data-rangeslider-max="1000"
 *        data-rangeslider-start="200,800"
 *        data-rangeslider-prefix="£"
 *        data-rangeslider-name="price">
 *     <div class="rangeslider-head">
 *       <span class="rangeslider-label">Price</span>
 *       <output class="rangeslider-output" data-rangeslider-output></output>
 *     </div>
 *     <div class="rangeslider-track" data-rangeslider-track></div>
 *   </div>
 *
 *   <script src="seadragonui/vendor/nouislider/nouislider.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.RangeSlider();</script>
 *
 * With a bundler (npm i nouislider):
 *   import noUiSlider from 'nouislider';
 *   import { RangeSlider } from 'seadragonui';   // or 'seadragonui/rangeslider'
 *   RangeSlider.defaults.noUiSlider = noUiSlider;   // once, for every slider
 *   RangeSlider();
 *
 * Usage:
 *   RangeSlider()                      every [data-rangeslider] on the page
 *   RangeSlider.create(el, options)    one slider
 *   RangeSlider.get(el)                the instance, or the one around el
 *   RangeSlider.all()                  every instance on the page
 *   RangeSlider.defaults               the live defaults
 *   RangeSlider.library                the noUiSlider default, or window.noUiSlider
 *
 * Instance:
 *   .slider                    the noUiSlider instance
 *   .el / .track / .output
 *   .get()                     numbers: one, or an array
 *   .set(value)                a number, or an array
 *   .reset()                   back to `start`
 *   .enable() / .disable()
 *   .format(n)                 one number, through this slider's formatter
 *   .destroy()
 *
 * Events (all bubble from the root):
 *   'rangeslider:update'  detail: { slider, values, raw }   any change at all
 *   'rangeslider:change'  detail: { slider, values, raw }   user let go
 *   'rangeslider:start'   detail: { slider, handle }
 *   'rangeslider:end'     detail: { slider, handle }
 *
 * HOW IT POSTS. A noUiSlider is a <div> and submits nothing. Give the root
 * `data-rangeslider-name` and this file creates one hidden input per handle
 * and keeps them in step — on every update, and on the owning form's reset.
 * One handle posts under `name`; several post under `name-0`, `name-1` and
 * so on, unless `data-rangeslider-names` lists names of its own.
 *
 * The hidden inputs carry the RAW value, not the formatted one. `£1,200` is
 * for the reader; `1200` is for the server, and a server that has to strip
 * currency symbols out of a number has been handed the wrong thing.
 *
 * WHY `connect` DEFAULTS DIFFERENTLY BY HANDLE COUNT. noUiSlider's
 * `connect: true` means "join every pair of adjacent handles", and a
 * one-handle slider has no pair — so `true` paints nothing and the track
 * stays empty, which looks like a broken slider and is the library working
 * exactly as documented. What a one-handle slider wants is `'lower'`, the
 * bar from the minimum to the handle, which is what the kit's native slider
 * draws. So the default here is `'lower'` for one handle and `true` for two
 * or more. Pass `connect` yourself and neither applies.
 */
import {
  isBrowser, mergeDefined, toArrayOrEmpty, emit, onReady,
  flag, numOr, warner, vendorLib
} from '../_base/dom.js';

var DEFAULTS = {
  /* ---- the scale ------------------------------------------------------ */
  min: 0,
  max: 100,
  range: null,             /* { min: 0, '50%': 100, max: 10000 }, wins over min/max */
  start: null,             /* number, or array; default is the minimum      */
  step: null,
  snap: false,

  /* ---- handles --------------------------------------------------------- */
  connect: null,           /* null is 'lower' for one handle, true for more */
  margin: null,            /* least distance between handles, in range units */
  limit: null,             /* most distance between handles                  */
  padding: null,           /* dead space at the ends                         */
  behaviour: 'tap',        /* tap | drag | snap | hover | unconstrained-tap, combined with - */
  orientation: 'horizontal',
  direction: 'ltr',
  keyboard: true,

  /* ---- display ---------------------------------------------------------- */
  tooltips: false,
  pips: null,              /* 'range' | 'steps' | 'count:5' | an object       */
  output: true,            /* fill [data-rangeslider-output]                  */
  template: null,          /* '{0} to {1}'; default joins with an en dash     */

  /* ---- the number formatter --------------------------------------------- */
  decimals: 0,
  prefix: '',
  suffix: '',
  thousand: '',            /* ',' for 1,200                                   */

  /* ---- forms ------------------------------------------------------------- */
  name: null,
  names: null,             /* ['from', 'to'], overriding the generated ones   */

  /* ---- the rest ---------------------------------------------------------- */
  options: null,           /* raw noUiSlider options, merged over ours        */
  noUiSlider: null,        /* the library; window.noUiSlider when not given   */
  onUpdate: null,
  onChange: null
};

var instances = [];
var warn = warner('rangeslider');

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* ======================================================================= *
   Helpers
   ======================================================================= */

/* WHY EVERY RAW VALUE GOES THROUGH HERE.
   noUiSlider stores a handle as a percentage along the track and converts
   back to a value on the way out, so `get(true)` — the unformatted getter —
   hands back the arithmetic as it fell out: a step-1 slider sitting on 17
   reports 17.000000000000004, and one on 5 reports 5.0000000000000036.
   `get()` hides it, because the format function rounds on the way through,
   which is exactly why it is easy to miss: the readout says 17:00 and looks
   right while `.get()` and the hidden input carry the noise. A form posting
   weight=12.000000000000004 is the bug this prevents.

   Twelve significant digits is the knife. It is far more precision than any
   slider means — no scale a person drags a thumb along carries twelve
   digits — so a real value passes through untouched, while the noise, which
   lives sixteen digits down, is rounded away. Doing it by the slider's own
   `decimals` instead would be wrong: a slider showing whole numbers may
   still have a meaningful fractional value behind it, and truncating to the
   display precision would throw that away silently. */
function clean(value) {
  var n = Number(value);
  return isFinite(n) ? parseFloat(n.toPrecision(12)) : n;
}

/* '20,80' -> [20, 80]; '20' -> 20 */
function numList(value) {
  if (value === null || value === undefined || value === '') return null;
  var parts = String(value).split(',').map(function (p) { return parseFloat(p.trim()); });
  if (parts.some(isNaN)) return null;
  return parts.length === 1 ? parts[0] : parts;
}

/* Attributes can only carry strings, so anything shaped like an object —
   a non-linear range, a pips definition — arrives as JSON. A bad one is an
   authoring mistake and says so rather than throwing somewhere later. */
function json(value, what) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch (e) {
    warn('json-' + what, 'data-rangeslider-' + what + ' is not valid JSON: ' + value);
    return null;
  }
}

/* ======================================================================= *
   The number formatter
   ======================================================================= */

/* noUiSlider's documentation reaches for wNumb, which is a separate 4 KB
   library by the same author. This is the part of it a slider actually
   needs — fixed decimals, a prefix, a suffix and a thousands separator —
   in about fifteen lines, so the kit does not grow another dependency for
   a currency symbol. Anything beyond it is a `format` object of your own
   through the escape hatch; wNumb produces exactly such an object, so
   vendoring it later changes nothing here.

   `from` matters as much as `to`: noUiSlider round-trips through it when
   a value is set as a string, so a formatter that cannot read its own
   output silently clamps everything to the minimum. */
function formatter(opts) {
  var dec = Math.max(0, opts.decimals | 0);
  return {
    to: function (value) {
      var n = Number(value).toFixed(dec);
      if (opts.thousand) {
        var bits = n.split('.');
        bits[0] = bits[0].replace(/\B(?=(\d{3})+(?!\d))/g, opts.thousand);
        n = bits.join('.');
      }
      return opts.prefix + n + opts.suffix;
    },
    from: function (value) {
      var s = String(value);
      if (opts.prefix) s = s.split(opts.prefix).join('');
      if (opts.suffix) s = s.split(opts.suffix).join('');
      if (opts.thousand) s = s.split(opts.thousand).join('');
      return parseFloat(s);
    }
  };
}

/* ======================================================================= *
   Pips, from a string
   ======================================================================= */

/* 'range', 'steps', 'count:5', 'positions:0,25,50,100' — the three modes
   worth having in an attribute. Anything else is JSON or an option. */
function pipsFrom(value, fmt) {
  if (!value) return null;
  if (value.charAt(0) === '{') return json(value, 'pips');

  var bits = String(value).split(':');
  var mode = bits[0].trim();
  var rest = (bits[1] || '').trim();

  if (mode === 'range' || mode === 'steps') {
    return { mode: mode, density: 4, format: fmt };
  }
  if (mode === 'count') {
    return { mode: 'count', values: numOr(rest, 5), density: 4, stepped: true, format: fmt };
  }
  if (mode === 'positions' || mode === 'values') {
    var list = rest.split(',').map(function (p) { return parseFloat(p.trim()); });
    if (list.some(isNaN)) { warn('pips', 'data-rangeslider-pips has a non-number in "' + rest + '".'); return null; }
    return { mode: mode, values: list, density: 4, stepped: mode === 'values', format: fmt };
  }
  warn('pips-mode', 'data-rangeslider-pips does not understand "' + mode +
                    '". Use range, steps, count:N, positions:a,b,c or values:a,b,c.');
  return null;
}

/* ======================================================================= *
   One slider
   ======================================================================= */

function read(el, opts) {
  function attr(name) { return el.getAttribute('data-rangeslider-' + name); }

  if (attr('min') !== null) opts.min = numOr(attr('min'), 0);
  if (attr('max') !== null) opts.max = numOr(attr('max'), 100);
  if (attr('range') !== null) opts.range = json(attr('range'), 'range') || opts.range;
  if (attr('start') !== null) opts.start = numList(attr('start'));
  if (attr('step') !== null) opts.step = numOr(attr('step'), null);
  if (attr('margin') !== null) opts.margin = numOr(attr('margin'), null);
  if (attr('limit') !== null) opts.limit = numOr(attr('limit'), null);
  if (attr('padding') !== null) opts.padding = numList(attr('padding'));
  if (attr('behaviour') !== null) opts.behaviour = attr('behaviour');
  if (attr('orientation') !== null) opts.orientation = attr('orientation');
  if (attr('direction') !== null) opts.direction = attr('direction');
  if (attr('decimals') !== null) opts.decimals = numOr(attr('decimals'), 0);
  if (attr('prefix') !== null) opts.prefix = attr('prefix');
  if (attr('suffix') !== null) opts.suffix = attr('suffix');
  if (attr('thousand') !== null) opts.thousand = attr('thousand');
  if (attr('template') !== null) opts.template = attr('template');
  if (attr('name') !== null) opts.name = attr('name');
  if (attr('names') !== null) opts.names = attr('names').split(',').map(function (s) { return s.trim(); });
  if (attr('pips') !== null) opts.pips = attr('pips');

  if (el.hasAttribute('data-rangeslider-snap')) opts.snap = flag(el, 'data-rangeslider-snap', false);
  if (el.hasAttribute('data-rangeslider-tooltips')) opts.tooltips = flag(el, 'data-rangeslider-tooltips', false);
  if (el.hasAttribute('data-rangeslider-keyboard')) opts.keyboard = flag(el, 'data-rangeslider-keyboard', true);
  if (el.hasAttribute('data-rangeslider-output')) opts.output = flag(el, 'data-rangeslider-output', true);

  /* connect carries four shapes: a boolean, 'lower', 'upper', or a list of
     booleans one longer than the handle count. */
  if (el.hasAttribute('data-rangeslider-connect')) {
    var c = el.getAttribute('data-rangeslider-connect');
    if (c === 'lower' || c === 'upper') opts.connect = c;
    else if (c.indexOf(',') > -1) opts.connect = c.split(',').map(function (p) { return p.trim() === 'true' || p.trim() === '1'; });
    else opts.connect = flag(el, 'data-rangeslider-connect', true);
  }

  return opts;
}

function build(el, options) {
  if (byElement.has(el)) return byElement.get(el);

  var opts = read(el, mergeDefined(DEFAULTS, options || {}));

  /* Looked up here, not on import: it is an optional install, and on a
     script-tag page its file may load after this one. */
  var Library = vendorLib('noUiSlider', opts.noUiSlider);
  if (!Library) {
    throw new Error('seadragonui/rangeslider needs noUiSlider: npm i nouislider, then pass it as ' +
      'the noUiSlider option, or load vendor/nouislider/nouislider.js first.');
  }

  var track = el.querySelector('[data-rangeslider-track]');
  if (!track) {
    /* A root with nowhere to build is almost always a copy-paste that lost
       a line, so the component says which line rather than letting
       noUiSlider throw "create requires a single element". */
    warn('track', 'a [data-rangeslider] has no [data-rangeslider-track] to build on.');
    return null;
  }

  var range = opts.range || { min: opts.min, max: opts.max };

  /* A `range` entry may be a bare number or a [value, step] pair, and a
     non-linear range is written with the pairs — `{"min":[0,100], …}`. So
     the default start cannot just be `range.min`: on that range it would be
     `[0, 100]`, which noUiSlider reads as a start value per handle and
     builds a TWO-handle slider, the second one parked at 100. Unwrap it. */
  var low = Array.isArray(range.min) ? range.min[0] : range.min;
  var start = opts.start === null || opts.start === undefined ? low : opts.start;
  var handles = Array.isArray(start) ? start.length : 1;
  var fmt = formatter(opts);

  var connect = opts.connect;
  if (connect === null) connect = handles > 1 ? true : 'lower';

  var config = {
    range: range,
    start: start,
    connect: connect,
    behaviour: opts.behaviour,
    orientation: opts.orientation,
    direction: opts.direction,
    keyboardSupport: !!opts.keyboard,
    format: fmt
    /* No `ariaFormat`. noUiSlider falls back to `format` when none is
       given, so every handle's aria-valuetext becomes the decorated string
       — "£1,200", "12.0 kg", "40%" — which is the whole point of
       aria-valuetext: aria-valuenow already carries the bare number, and
       the text attribute is where the unit belongs. Passing a stripped
       formatter here, which looks like a kindness, takes the unit away and
       leaves a screen reader announcing "12" with nothing to hang it on. */
  };

  if (opts.step !== null) config.step = opts.step;
  if (opts.snap) config.snap = true;
  if (opts.margin !== null) config.margin = opts.margin;
  if (opts.limit !== null) config.limit = opts.limit;
  if (opts.padding !== null) config.padding = opts.padding;
  /* One handle takes the formatter itself; several take one per handle, and
     noUiSlider reads `tooltips[handleNumber]` without a length check — a
     two-handle slider given a bare formatter shows a tooltip on neither. */
  if (opts.tooltips) {
    var tips = [];
    for (var t = 0; t < handles; t++) tips.push(fmt);
    config.tooltips = handles === 1 ? fmt : tips;
  }

  var pips = typeof opts.pips === 'string' ? pipsFrom(opts.pips, fmt) : opts.pips;
  if (pips) config.pips = pips;

  /* The escape hatch, last so it beats everything above. */
  if (opts.options) config = mergeDefined(config, opts.options);

  var slider;
  try {
    slider = Library.create(track, config);
  } catch (e) {
    warn('construct', 'noUiSlider refused the configuration: ' + e.message);
    return null;
  }

  /* Classes this file put on, so destroy() can take off exactly those and
     leave alone the ones the page author wrote in the markup — a vertical
     slider is usually marked up `class="rangeslider rangeslider--vertical"`
     as well, and destroying it should not strip that. */
  var added = [];
  function mark(name) {
    if (el.classList.contains(name)) return;
    el.classList.add(name);
    added.push(name);
  }

  if (opts.orientation === 'vertical') mark('rangeslider--vertical');
  /* Tooltips are drawn above the track and would otherwise land on the
     label row; the stylesheet keeps a band clear for them off this class. */
  if (config.tooltips) mark('rangeslider--tooltips');
  /* Pips hang below the track, so the room for them has to be made above —
     and CSS cannot see whether a slider was given any. Hence the classes:
     `--pips` reserves the strip, `--labels` reserves the taller strip that
     numbers need. noUiSlider writes a `.noUi-value` for every large pip in
     every mode, so the only way to get bare markers is a `format.to` that
     returns an empty string, which is why that is what `--labels` tests. */
  if (config.pips) {
    mark('rangeslider--pips');
    var bare = config.pips.format &&
               typeof config.pips.format.to === 'function' &&
               config.pips.format.to(0) === '';
    if (!bare) mark('rangeslider--labels');
  }

  /* ---- hidden inputs --------------------------------------------------- */

  var fields = [];
  if (opts.name || opts.names) {
    var names = opts.names;
    if (!names) {
      names = handles === 1
        ? [opts.name]
        : Array.apply(null, Array(handles)).map(function (_, i) { return opts.name + '-' + i; });
    }
    for (var i = 0; i < handles; i++) {
      var input = document.createElement('input');
      input.type = 'hidden';
      input.name = names[i] !== undefined ? names[i] : opts.name + '-' + i;
      el.appendChild(input);
      fields.push(input);
    }
  }

  /* ---- the readout ------------------------------------------------------ */

  var output = opts.output ? el.querySelector('[data-rangeslider-output]') : null;

  function paint(formatted) {
    if (output) {
      if (opts.template) {
        output.textContent = formatted.reduce(function (s, v, i) {
          return s.split('{' + i + '}').join(v);
        }, opts.template).split('{v}').join(formatted.join(' – '));
      } else {
        output.textContent = formatted.join(' – ');
      }
    }
    if (fields.length) {
      var list = values();
      fields.forEach(function (f, i) { f.value = list[i]; });
    }
  }

  /* Always an array, always cleaned, whatever the handle count. */
  function values() {
    var raw = slider.get(true);
    return (Array.isArray(raw) ? raw : [raw]).map(clean);
  }

  function detail() {
    var formatted = slider.get();
    return {
      slider: api,
      values: values(),
      raw: slider.get(true),
      formatted: Array.isArray(formatted) ? formatted : [formatted]
    };
  }

  var api = null;

  /* ONE EVENT PER CHANGE, NOT ONE PER HANDLE.
     noUiSlider's `update` is a per-handle event: move a two-handle slider
     with set([35, 65]) and it fires twice, and drag one handle into another
     and it fires for both. Every one of those carries the slider's whole
     value array, already final — the first `update` of a set([35, 65])
     reports 35 and 65, not 35 and the old upper value — so the extra
     firings are exact duplicates. Left alone they make every listener run
     twice, which is at best wasted work and at worst a double-counted
     analytics call or a second request.

     Comparing against the last dispatched values collapses them without
     deferring anything: the duplicate is identical by construction, so it
     is dropped, and a real move always differs. Nothing is debounced and
     no event is delayed to a later tick.

     paint() stays outside the guard. It is idempotent, it costs nothing,
     and keeping it unconditional means the readout cannot go stale. */
  var last = null;

  slider.on('update', function () {
    var d = detail();
    paint(d.formatted);

    var key = d.values.join('\u0000');
    if (key === last) return;
    last = key;

    if (typeof opts.onUpdate === 'function') opts.onUpdate(api, d.values);
    emit(el, 'rangeslider:update', d);
  });

  slider.on('change', function () {
    var d = detail();
    if (typeof opts.onChange === 'function') opts.onChange(api, d.values);
    emit(el, 'rangeslider:change', d);
  });

  slider.on('start', function (values, handle) {
    emit(el, 'rangeslider:start', { slider: api, handle: handle });
  });

  slider.on('end', function (values, handle) {
    emit(el, 'rangeslider:end', { slider: api, handle: handle });
  });

  /* A form reset puts every field back and says nothing to anything that
     is not a field. The hidden inputs would be restored by the browser and
     the handles would not, so the two would disagree — the one way this
     component can end up lying about what will be posted. Same listener,
     and the same reason, as slider.js. */
  var form = el.closest ? el.closest('form') : null;
  var resetTimer = null;
  function onReset() { resetTimer = window.setTimeout(function () { slider.reset(); }, 0); }
  if (form) form.addEventListener('reset', onReset);

  /* ---- the api ---------------------------------------------------------- */

  api = {
    el: el,
    track: track,
    output: output,
    slider: slider,
    fields: fields,

    /* One handle gives a number, several give an array — matching the shape
       noUiSlider's own get() returns, so a caller that knows the library is
       not surprised. `rangeslider:update` is the other way round and always
       gives an array, because a listener cannot know the handle count. */
    get: function () {
      var list = values();
      return list.length === 1 ? list[0] : list;
    },
    set: function (value) { slider.set(value); return api; },
    reset: function () { slider.reset(); return api; },

    /* noUiSlider's own, not a `disabled` attribute set by hand. Both end up
       setting that attribute, which is what the stylesheet keys off, but
       only the library's version also strips `tabindex` from the handles.
       Set the attribute yourself and the slider greys out while its handles
       stay in the tab order, doing nothing when they are focused — a
       keyboard trap that looks fine on screen.

       The reverse is worth knowing too: `.enable()` puts `tabindex="0"`
       back on every handle, including on a slider built with
       `keyboard: false`, which never had one. Disabling and re-enabling
       such a slider hands it keyboard control it was built without. */
    enable: function () { slider.enable(); return api; },
    disable: function () { slider.disable(); return api; },

    format: function (n) { return fmt.to(n); },

    destroy: function () {
      if (form) form.removeEventListener('reset', onReset);
      clearTimeout(resetTimer);
      slider.destroy();
      fields.forEach(function (f) { if (f.parentNode) f.parentNode.removeChild(f); });
      added.forEach(function (name) { el.classList.remove(name); });
      if (output) output.textContent = '';
      var at = instances.indexOf(api);
      if (at >= 0) instances.splice(at, 1);
      byElement.delete(el);
      return null;
    }
  };

  /* No reduced-motion branch here on purpose. noUiSlider animates a tap to
     its new position with a CSS transition on `.noUi-state-tap`, and
     `rangeslider.css` switches that transition off inside
     `@media (prefers-reduced-motion: reduce)` — where the preference can be
     answered without JavaScript, and where it keeps answering it if the
     reader changes the setting mid-visit. Doing it here as well would only
     add a class that has to agree with the media query. */

  byElement.set(el, api);
  instances.push(api);
  return api;
}

/* ======================================================================= *
   The global
   ======================================================================= */

function RangeSlider(options) {
  var started = [];
  function run() {
    var root = (options && options.root) || document;
    toArrayOrEmpty(root.querySelectorAll('[data-rangeslider]')).forEach(function (el) {
      if (byElement.has(el)) return;
      var made = build(el, options);
      if (made) started.push(made);
    });
  }
  onReady(run);
  return started;
}

function create(what, options) {
  if (!isBrowser) return null;
  var el = typeof what === 'string' ? document.querySelector(what) : what;
  if (!el || el.nodeType !== 1) {
    warn('create', 'create() was given nothing to work with.');
    return null;
  }
  return build(el, options);
}

function get(what) {
  if (!isBrowser) return null;
  var el = typeof what === 'string' ? document.querySelector(what) : what;
  if (!el || el.nodeType !== 1) return null;
  if (byElement.has(el)) return byElement.get(el);
  var near = el.closest ? el.closest('[data-rangeslider]') : null;
  return (near && byElement.get(near)) || null;
}

RangeSlider.create = create;
RangeSlider.get = get;

RangeSlider.all = function () { return instances.slice(); };
RangeSlider.defaults = DEFAULTS;

Object.defineProperty(RangeSlider, 'library', {
  get: function () { return vendorLib('noUiSlider', DEFAULTS.noUiSlider) || undefined; }
});

export { RangeSlider, create, get };
export default RangeSlider;
