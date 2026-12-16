/*!
 * Progress: one number, in every place it has to appear
 *
 * A progress bar is three facts that must agree — the width of the bar, the
 * number in the readout, and aria-valuenow — and the only reason this script
 * exists is that keeping them in step by hand is where the bug lives. A bar
 * drawn at 72% of its track above an aria-valuenow left at 0 is worse than no
 * bar at all, because it is confidently wrong to exactly the reader who
 * cannot see the bar.
 *
 * So: set() takes one number and writes all three. Nothing else here is
 * load-bearing. A bar whose value never changes needs no script at all; the
 * stylesheet renders it from --progress-pct and the markup's own ARIA.
 *
 * Markup — a bar:
 *   <div class="progress">
 *     <div class="progress-head">
 *       <span class="progress-label" id="p-storage">Storage</span>
 *       <span class="progress-value">72%</span>
 *     </div>
 *     <div class="progress-track" data-progress data-progress-value="72"
 *          role="progressbar" aria-labelledby="p-storage"
 *          aria-valuenow="72" aria-valuemin="0" aria-valuemax="100">
 *       <div class="progress-bar"></div>
 *     </div>
 *   </div>
 *
 * Markup — a ring. Same attribute, same calls; the script notices which it
 * is and writes the same number to a stroke-dasharray instead of a width:
 *   <div class="progress-ring" data-progress data-progress-value="72"
 *        role="progressbar" aria-label="Upload"
 *        aria-valuenow="72" aria-valuemin="0" aria-valuemax="100">
 *     <svg class="progress-ring-svg" viewBox="0 0 48 48" aria-hidden="true">
 *       <circle class="progress-ring-rail" cx="24" cy="24" r="20" pathLength="100"/>
 *       <circle class="progress-ring-bar"  cx="24" cy="24" r="20" pathLength="100"/>
 *     </svg>
 *     <span class="progress-ring-text">72%</span>
 *   </div>
 *
 * data-progress GOES ON THE GAUGE, the element that carries role="progressbar"
 * — not on the .progress wrapper. The gauge is what the value belongs to; the
 * wrapper is only a box holding it and a label.
 *
 * Usage:
 *   import { Progress } from 'seadragonui';   // or 'seadragonui/progress'
 *   Progress();   // every [data-progress] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Progress();</script>
 *
 *   Progress.create(el, options);       // or one gauge
 *   Progress.get(el);                   // the instance on a gauge
 *
 * Options:
 *   Progress({
 *     root:  document,   // where to look for [data-progress]
 *     value: 0,          // the starting value
 *     min:   0,
 *     max:   100,
 *     format: null,      // (value, percent, instance) => string, for the
 *                        // readout and for aria-valuetext
 *     onChange: function (instance, detail) {}
 *   });
 *
 * data-progress-value, -min, -max and -format win over the options, so one
 * call can serve a page of gauges that each hold a different number.
 * data-progress-format takes 'percent' (the default), 'value', or 'fraction'
 * for "18 of 24".
 *
 * Each instance: { el, value(), percent(), set(), add(), reset(), destroy() }
 *
 * set(n) takes a number, or null for indeterminate.
 *
 * Events (bubble from the gauge):
 *   'progress:change'  detail: { progress, value, percent, indeterminate }
 *
 * ABOUT aria-valuetext. It is only set when a format is asked for that is
 * not a bare percentage, and that restraint is the point: valuetext REPLACES
 * the number a screen reader would otherwise work out, so setting it to
 * "72%" duplicates what is already announced, while leaving it off a gauge
 * counting files would have the reader hear "72" when the truth is "18 of
 * 24". Say it only when the number alone would mislead.
 *
 * ABOUT INDETERMINATE. set(null) REMOVES aria-valuenow rather than setting it
 * to 0, because that is how ARIA spells "I don't know": a progressbar with no
 * valuenow is announced as busy, and one at 0 is announced as having done
 * nothing. Those are different claims and only one of them is true.
 */
import { isBrowser, merge, toArray, emit, onReady, num, clamp } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  value: 0,
  min: 0,
  max: 100,
  format: null,
  onChange: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);

  var min = num(el.getAttribute('data-progress-min'));
  var max = num(el.getAttribute('data-progress-max'));
  var start = num(el.getAttribute('data-progress-value'));
  var shape = el.getAttribute('data-progress-format') || opts.format;

  if (min === null) min = num(el.getAttribute('aria-valuemin'));
  if (min === null) min = opts.min;
  if (max === null) max = num(el.getAttribute('aria-valuemax'));
  if (max === null) max = opts.max;

  /* A zero-width range would divide by zero on the way to a percentage,
     and there is no sensible fraction of nothing. */
  if (max <= min) max = min + 100;

  if (start === null) start = num(el.getAttribute('aria-valuenow'));
  if (start === null) start = opts.value;

  var ring = el.classList.contains('progress-ring');
  /* Left undefined, not null, so the FIRST set always paints. null is a
     real value here — it means indeterminate — and starting there would
     make set(null) on a gauge that opens indeterminate look like a
     no-change and skip the paint. */
  var current;

  /* The readout. A ring keeps its own inside; a bar's lives up in the
     label row, which is outside the gauge — so the search goes up to the
     .progress wrapper and back down, and stops there rather than at the
     document, so two bars side by side cannot write into each other. */
  function readout() {
    if (ring) return el.querySelector('.progress-ring-text');
    var wrap = el.closest ? el.closest('.progress') : null;
    return wrap ? wrap.querySelector('.progress-value') : null;
  }

  function pct(value) {
    return ((value - min) / (max - min)) * 100;
  }

  function text(value, percent) {
    if (typeof shape === 'function') return shape(value, percent, api);
    if (shape === 'value') return String(value);
    if (shape === 'fraction') return value + ' of ' + max;
    return Math.round(percent) + '%';
  }

  function paint(value) {
    var out = readout();

    if (value === null) {
      el.classList.add(ring ? 'progress-ring--indeterminate' : 'progress-track--indeterminate');
      el.removeAttribute('aria-valuenow');
      el.removeAttribute('aria-valuetext');
      el.style.removeProperty('--progress-pct');
      if (out) out.textContent = '';
      return;
    }

    var percent = pct(value);

    el.classList.remove(ring ? 'progress-ring--indeterminate' : 'progress-track--indeterminate');
    el.style.setProperty('--progress-pct', String(percent));
    el.setAttribute('aria-valuenow', String(value));
    el.setAttribute('aria-valuemin', String(min));
    el.setAttribute('aria-valuemax', String(max));

    /* Only where the number alone would mislead — see the note above. */
    if (shape && shape !== 'percent') el.setAttribute('aria-valuetext', text(value, percent));
    else el.removeAttribute('aria-valuetext');

    if (out) out.textContent = text(value, percent);
  }

  var api = {
    el: el,

    value: function () { return current === undefined ? null : current; },

    percent: function () {
      return (current === null || current === undefined) ? null : pct(current);
    },

    /* One number in, three places written. null means indeterminate. */
    set: function (value) {
      var next = value === null ? null : num(value);
      /* Not a number and not null: a mistake, not a request for the sweep.
         The gauge keeps what it had. The very first set always paints. */
      if (next === null && value !== null && current !== undefined) return api;
      if (next !== null) next = clamp(next, min, max);
      if (next === current) return api;

      current = next;
      paint(current);

      var detail = {
        progress: api,
        value: current,
        percent: api.percent(),
        indeterminate: current === null
      };
      emit(el, 'progress:change', detail);
      if (typeof opts.onChange === 'function') opts.onChange(api, detail);
      return api;
    },

    /* An indeterminate gauge has no number to add to, so a step from there
       starts at the floor rather than at NaN. */
    add: function (delta) {
      var from = api.value();
      return api.set((from === null ? min : from) + Number(delta || 0));
    },

    reset: function () { return api.set(min); },

    destroy: function () {
      byElement.delete(el);
      return null;
    }
  };

  /* An unlabelled gauge is announced as "progress bar" and nothing else,
     which tells the reader a number is moving but not what it counts. The
     role is on the gauge, so the name has to be too — the .progress-label
     beside it is not the name unless something points at it. */
  if (el.getAttribute('role') === 'progressbar' &&
      !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') &&
      window.console && console.warn) {
    console.warn('Progress: this gauge has role="progressbar" but no accessible name. ' +
      'Point aria-labelledby at its .progress-label, or give it an aria-label.', el);
  }

  byElement.set(el, api);
  api.set(el.hasAttribute('data-progress-indeterminate') ? null : start);
  return api;
}

function Progress(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-progress]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

function get(el) {
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var gauge = el.closest ? el.closest('[data-progress]') : null;
  return (gauge && byElement.get(gauge)) || null;
}

Progress.create = create;
Progress.get = get;

export { Progress, create, get };
export default Progress;
