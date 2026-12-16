/*!
 * Slider: fill and value readout for a styled range input
 *
 * Markup:
 *   <div class="slider" data-slider>
 *     <div class="slider-head">
 *       <label class="slider-label" for="s-volume">Volume</label>
 *       <output class="slider-output" for="s-volume" aria-hidden="true">60</output>
 *     </div>
 *     <input class="slider-input" id="s-volume" type="range"
 *            min="0" max="100" step="1" value="60">
 *   </div>
 *
 * Usage:
 *   import { Slider } from 'seadragonui';   // or 'seadragonui/slider'
 *   Slider();   // initialises every [data-slider] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Slider();</script>
 *
 *   Slider.create(element, options);    // or initialise a single slider
 *   Slider.get(element);                // the instance, from the wrapper or anything inside it
 *
 * Options (all optional, also settable per slider with data attributes):
 *   Slider({
 *     root:     document,   // where to look for [data-slider]
 *     template: '{v}',      // the readout, with {v} standing for the value
 *                           //   (data-slider-format="{v}%")
 *     format:   null,       // function (value, input) -> string; wins over template
 *     onChange: null        // function (value, instance)
 *   });
 *
 * Each instance: { el, input, output, value(), paint(), destroy() }
 *
 * WHAT THIS IS FOR, and what it is not: the input does the whole job on its
 * own — keys, drag, form value, announcement. This exists for the one thing
 * CSS cannot do, which is read a value: it writes --slider-pct so the track
 * gradient knows where to stop, and it keeps the <output> in step. Nothing
 * here re-implements any slider behaviour, and nothing here is required for
 * the control to work. Without it the rail is one flat grey.
 *
 * It listens for `input`, not `change`: `change` on a range input does not
 * fire until the drag is released, so the fill would lag the thumb by the
 * whole gesture. It also listens for the owning form's `reset`, because a
 * reset puts the value back without telling the input, and a stale fill under
 * a moved thumb is the one way this component can end up lying.
 */
import { isBrowser, merge, toArray, emitAllowed, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  template: '{v}',
  format: null,
  onChange: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var input = el.querySelector('input[type="range"]');
  if (!input) return null;

  var output = el.querySelector('output, .slider-output');
  var form = input.form;
  var template = el.getAttribute('data-slider-format') || opts.template;

  /* An unlabelled slider announces itself as "slider, 60" and nothing else,
     which is the one failure a sighted reviewer never sees. The <label> is
     the fix; aria-label is the fallback. Warned once, per slider. */
  if (!input.labels || !input.labels.length) {
    if (!input.getAttribute('aria-label') && !input.getAttribute('aria-labelledby')) {
      console.warn('Slider: this range input has no label, so it announces only its ' +
                   'value. Give it a <label for> or an aria-label.', input);
    }
  }

  function bounds() {
    /* valueAsNumber is used rather than parsing .value, because it is
       already a number and already respects the input's own clamping. */
    var min = input.min === '' ? 0 : Number(input.min);
    var max = input.max === '' ? 100 : Number(input.max);
    if (!isFinite(min)) min = 0;
    if (!isFinite(max)) max = 100;
    return { min: min, max: max };
  }

  function value() {
    var n = input.valueAsNumber;
    return isFinite(n) ? n : Number(input.value) || 0;
  }

  function text(v) {
    if (typeof opts.format === 'function') return String(opts.format(v, input));
    return String(template).replace('{v}', String(v));
  }

  function paint() {
    var b = bounds();
    var span = b.max - b.min;
    /* A range with no range: every value is the only value, so the fill is
       empty rather than NaN. */
    var pct = span > 0 ? (value() - b.min) / span : 0;
    if (pct < 0) pct = 0;
    if (pct > 1) pct = 1;

    /* Set on the input, not the wrapper, so a row holding two of them
       cannot share one number. Rounded, because a gradient stop does not
       need seventeen decimal places on every pointer move. */
    input.style.setProperty('--slider-pct', String(Math.round(pct * 10000) / 10000));
    if (output) output.textContent = text(value());
  }

  function onInput() {
    paint();
    if (typeof opts.onChange === 'function') opts.onChange(value(), api);
    emitAllowed(el, 'slider:change', { slider: api, value: value() });
  }

  /* The reset has not happened yet when the event fires, so the repaint
     waits for the frame after it. The frame is kept so destroy() can call
     it off, rather than have it paint a slider that has been let go. */
  var frame = null;

  function onReset() {
    window.cancelAnimationFrame(frame);
    frame = window.requestAnimationFrame(paint);
  }

  input.addEventListener('input', onInput);
  if (form) form.addEventListener('reset', onReset);

  function destroy() {
    input.removeEventListener('input', onInput);
    if (form) form.removeEventListener('reset', onReset);
    window.cancelAnimationFrame(frame);
    input.style.removeProperty('--slider-pct');
    byElement.delete(el);
  }

  var api = {
    el: el,
    input: input,
    output: output,
    value: value,
    paint: paint,
    destroy: destroy
  };

  byElement.set(el, api);
  paint();
  return api;
}

function Slider(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-slider]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

/* Works from the wrapper or from anything inside it, so a handler that only
   has the input can still reach the instance. */
function get(el) {
  if (!el) return null;
  var wrap = byElement.has(el) ? el : (el.closest ? el.closest('[data-slider]') : null);
  return (wrap && byElement.get(wrap)) || null;
}

Slider.create = create;
Slider.get = get;

export { Slider, create, get };
export default Slider;
