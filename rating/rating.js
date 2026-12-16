/*!
 * Rating: one number drives a read-only star row
 *
 * Markup:
 *   <span class="rating" data-rating="4.3" data-rating-count="128 reviews">
 *     <span class="rating-stars"></span>
 *     <span class="rating-value"></span>
 *     <span class="rating-count"></span>
 *   </span>
 *
 * Usage:
 *   import { Rating } from 'seadragonui';   // or 'seadragonui/rating'
 *   Rating();   // initialises every [data-rating] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Rating();</script>
 *
 *   Rating.create(element, options);    // or initialise a single rating
 *   Rating.get(element);                // the instance, from the wrapper or inside it
 *   instance.set(3.5);                  // stars, number and announcement together
 *
 * Options (all optional, also settable per rating with data attributes):
 *   Rating({
 *     root:     document,          // where to look for [data-rating]
 *     max:      5,                 // the top of the scale   (data-rating-max="10")
 *     decimals: 1,                 // digits in the readout   (data-rating-decimals="0")
 *     label:    '{v} out of {m}'   // the announcement        (data-rating-label="...")
 *   });
 *
 * Each instance: { el, value(), set(v), destroy() }
 *
 * WHY THIS EXISTS, when the display needs no script at all: a star row says
 * its number in two places that CSS cannot keep in step — the --rating custom
 * property, which draws it, and the text that announces it. Author both by
 * hand and they can disagree, and the failure is invisible to whoever writes
 * it: the stars look right and the screen reader says something else. One
 * data-rating attribute and this file writes both, so there is only one
 * number to get wrong.
 *
 * It is still optional. Set `style="--rating: 4.3"` and write the text and the
 * component is complete without it — see rating.css. The interactive form
 * control uses no script in either case; it is radio buttons.
 *
 * WHAT IT DOES ABOUT THE ANNOUNCEMENT: where a .rating-value is present the
 * stars are marked aria-hidden, because the visible number already says it
 * and a role="img" row beside it says it twice. Where there is no visible
 * number the stars become role="img" with the label as their name. Which of
 * the two it is follows from the markup, so neither has to be remembered.
 */
import { isBrowser, merge, toArray, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  max: 5,
  decimals: 1,
  label: '{v} out of {m}'
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function num(v, fallback) {
  var n = parseFloat(v);
  return isFinite(n) ? n : fallback;
}

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var stars = el.querySelector('.rating-stars');
  if (!stars) return null;

  var valueEl = el.querySelector('.rating-value');
  var countEl = el.querySelector('.rating-count');

  var max = num(el.getAttribute('data-rating-max'), opts.max);
  var decimals = num(el.getAttribute('data-rating-decimals'), opts.decimals);
  var label = el.getAttribute('data-rating-label') || opts.label;
  var count = el.getAttribute('data-rating-count');

  var current = num(el.getAttribute('data-rating'), 0);

  /* A scale with no top cannot be drawn, and a negative one cannot be read.
     Both are author mistakes rather than states, so they are corrected and
     said out loud once. */
  if (!(max > 0)) {
    console.warn('Rating: data-rating-max must be greater than 0; using 5.', el);
    max = 5;
  }

  function clamp(v) {
    if (!isFinite(v)) return 0;
    return v < 0 ? 0 : (v > max ? max : v);
  }

  function text(v) {
    /* toFixed, then the trailing zeros taken off, so 4.0 reads as "4" and
       4.25 at one decimal reads as "4.3" — a readout that says 4.0 out of 5
       looks like a measurement rather than a rating. */
    var s = v.toFixed(Math.max(0, decimals));
    if (s.indexOf('.') > -1) s = s.replace(/\.?0+$/, '');
    return s;
  }

  function paint() {
    stars.style.setProperty('--rating', String(clamp(current)));
    stars.style.setProperty('--rating-max', String(max));

    var shown = text(clamp(current));
    if (valueEl) valueEl.textContent = shown;
    if (countEl && count !== null) countEl.textContent = count;

    var name = label.replace('{v}', shown).replace('{m}', text(max));

    if (valueEl) {
      /* The number is on screen, so the stars are decoration of it. */
      stars.setAttribute('aria-hidden', 'true');
      stars.removeAttribute('role');
      stars.removeAttribute('aria-label');
    } else {
      /* Nothing else says it, so the stars have to. */
      stars.removeAttribute('aria-hidden');
      stars.setAttribute('role', 'img');
      stars.setAttribute('aria-label', name);
    }
  }

  function value() { return clamp(current); }

  function set(v) {
    current = num(v, current);
    el.setAttribute('data-rating', String(current));
    paint();
    return value();
  }

  function destroy() {
    stars.style.removeProperty('--rating');
    stars.style.removeProperty('--rating-max');
    stars.removeAttribute('role');
    stars.removeAttribute('aria-label');
    stars.removeAttribute('aria-hidden');
    byElement.delete(el);
  }

  var api = { el: el, stars: stars, value: value, set: set, destroy: destroy };
  byElement.set(el, api);
  paint();
  return api;
}

function Rating(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-rating]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

/* Works from the wrapper or from anything inside it. */
function get(el) {
  if (!el) return null;
  var wrap = byElement.has(el) ? el : (el.closest ? el.closest('[data-rating]') : null);
  return (wrap && byElement.get(wrap)) || null;
}

Rating.create = create;
Rating.get = get;

export { Rating, create, get };
export default Rating;
