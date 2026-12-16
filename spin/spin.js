/*!
 * Spin: the buttons, and the field they step
 *
 * The field already works. <input type="number"> steps on the arrow keys,
 * clamps on submit, validates against min, max and step, and announces
 * itself with its value. All this adds is the two buttons — which is to say,
 * a way to use it with a thumb.
 *
 * Markup:
 *   <div class="spin" data-spin>
 *     <button class="spin-btn" type="button" data-spin-step="-1" aria-label="Decrease">&minus;</button>
 *     <input class="spin-input" type="number" value="1" min="0" max="99" step="1" aria-label="Quantity">
 *     <button class="spin-btn" type="button" data-spin-step="1" aria-label="Increase">+</button>
 *   </div>
 *
 * Usage:
 *   import { Spin } from 'seadragonui';   // or 'seadragonui/spin'
 *   Spin();   // every [data-spin] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Spin();</script>
 *
 *   Spin.create(el, options);           // or one
 *   Spin.get(el);                       // the instance, from it or anything
 *                                       // inside it
 *
 * Options:
 *   Spin({
 *     root:     document,  // where to look for [data-spin]
 *     clamp:    true,      // pull a typed value back inside min..max
 *     repeat:   true,      // hold a button down to keep stepping
 *     delay:    400,       // ms before a held button starts repeating
 *     interval: 130,       // ms between repeats
 *     fast:     45,        // ms between repeats once it has got going
 *     ramp:     10,        // repeats before it speeds up
 *     onChange: function (instance, detail) {}
 *   });
 *
 * MIN, MAX AND STEP ARE READ OFF THE INPUT, never configured here. They
 * belong to the field: that is where the browser reads them, where form
 * validation reads them, and where a screen reader reads them from. A second
 * copy in a script is a second answer waiting to disagree.
 *
 * data-spin-step IS A MULTIPLE OF THE FIELD'S STEP, not a number of its own.
 * "-1" is one step down, "1" one step up, "10" ten steps up — so a coarse
 * button beside a fine one needs no second step size, and changing step="5"
 * on the field moves every button with it.
 *
 * Each instance: { el, input, value(), set(), step(), destroy() }
 *
 * Events (bubble from the group):
 *   'spin:change'  detail: { spin, value, previous, cause }
 *
 * CANCEL IT TO REFUSE THE WRITE. preventDefault() on spin:change means the
 * value that was about to be written is not written. `cause` says what asked
 * — 'button', 'key', 'api', or 'input' when a typed value is about to be
 * pulled back inside the bounds. That last one is the one worth knowing
 * about: cancelling there leaves what was typed exactly as typed, which is
 * what `clamp: false` does for every field at once.
 *
 * IT FIRES THE FIELD'S OWN EVENTS TOO. Writing input.value from script
 * changes nothing as far as the rest of the page is concerned — no 'input',
 * no 'change', so a form library watching the field never hears that it
 * moved. So both are dispatched after every write, which is what makes the
 * buttons indistinguishable from typing to anything else on the page.
 *
 * A BUTTON AT A BOUND IS DISABLED, because pressing it could do nothing, and
 * because the field beside it still takes the arrow keys — nothing is lost by
 * taking it out of the tab order. The stylesheet has the longer note on why
 * the pagination component makes the opposite call.
 *
 * HOLDING DOWN. A pointer held on a button steps once, waits, then repeats,
 * and speeds up after a while: that is the difference between setting 48 and
 * pressing a button 48 times. A held key repeats too, but at the rate the
 * operating system chose, by letting its own auto-repeat through rather than
 * running a second timer against it.
 */
import { isBrowser, merge, toArray, emit, onReady, num } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  clamp: true,
  repeat: true,
  delay: 400,
  interval: 130,
  fast: 45,
  ramp: 10,
  onChange: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* How many digits after the point the step has, so adding it repeatedly
   does not drift into 0.30000000000000004. */
function decimals(value) {
  var text = String(value);
  var point = text.indexOf('.');
  return point < 0 ? 0 : text.length - point - 1;
}

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);

  var input = el.querySelector('.spin-input') || el.querySelector('input');
  if (!input) {
    if (window.console && console.warn) {
      console.warn('Spin: no .spin-input inside this group, so there is nothing to step.', el);
    }
    return null;
  }

  var buttons = toArray(el.querySelectorAll('[data-spin-step]'));

  var api;
  var listeners = [];
  var timer = null;
  var writing = false;
  var destroyed = false;

  function on(target, type, handler, capture) {
    if (!target) return;
    target.addEventListener(type, handler, capture || false);
    listeners.push([target, type, handler, capture || false]);
  }

  /* Read fresh every time rather than cached: min and max on a quantity
     field move when the stock does, and a page that changes the attribute
     should not also have to tell this. */
  function bounds() {
    var min = num(input.getAttribute('min'));
    var max = num(input.getAttribute('max'));
    var raw = input.getAttribute('step');
    /* step="any" means there is no grid to snap to, so `step` goes null
       and fix() stops rounding. The buttons still need something to add,
       and `by` is it — 1, which is what the browser's own stepper uses on
       an any-step field. Two values because they answer two different
       questions, and conflating them is how a step="any" field ends up
       with buttons that are enabled and do nothing. */
    var step = raw === 'any' ? null : num(raw);
    if (step === null && raw !== 'any') step = 1;
    return { min: min, max: max, step: step, by: step || 1 };
  }

  function value() {
    return num(input.value);
  }

  function fix(n, b) {
    var out = n;

    if (b.step) {
      /* Snapped from min where there is one, so a field with min="1" and
         step="2" lands on 1, 3, 5 — not on 0, 2, 4, which is the grid the
         browser itself uses and the grid validation checks against. */
      var base = b.min === null ? 0 : b.min;
      out = base + Math.round((out - base) / b.step) * b.step;
      out = Number(out.toFixed(Math.min(decimals(b.step) + decimals(base), 10)));
    }

    if (b.min !== null && out < b.min) out = b.min;
    if (b.max !== null && out > b.max) out = b.max;
    return out;
  }

  function paint() {
    var current = value();
    var b = bounds();

    buttons.forEach(function (button) {
      var mult = num(button.getAttribute('data-spin-step')) || 0;
      if (input.disabled) { button.disabled = true; return; }
      if (current === null) { button.disabled = false; return; }

      /* At a bound, a button pointing at it has nowhere to go. Asked by
         trying the move rather than by comparing against the bound, so a
         step that would overshoot the bound and be clamped back to where
         it already is counts as nowhere too. */
      var would = fix(current + mult * b.by, b);
      button.disabled = would === current;
    });
  }

  function write(next, cause) {
    var previous = value();
    if (next === previous) { paint(); return false; }

    var detail = { spin: api, value: next, previous: previous, cause: cause || 'api' };
    if (emit(el, 'spin:change', detail).defaultPrevented) return false;

    writing = true;
    input.value = String(next);
    /* The field's own events, so everything else on the page hears this
       the same way it hears typing. Guarded, because our own 'change'
       listener is one of the things that will hear it. */
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    writing = false;

    paint();
    if (typeof opts.onChange === 'function') opts.onChange(api, detail);
    return true;
  }

  function set(n, cause) {
    var wanted = num(n);
    if (wanted === null) return false;
    return write(fix(wanted, bounds()), cause);
  }

  function step(mult, cause) {
    var b = bounds();
    var from = value();
    /* An empty field has no number to step from, so the first press puts
       it at the floor — min where there is one, zero where there is not —
       rather than at NaN. */
    if (from === null) return write(fix(b.min === null ? 0 : b.min, b), cause);
    return write(fix(from + Number(mult || 0) * b.by, b), cause);
  }

  /* ---- Holding a button down ------------------------------------------ */
  function release() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function hold(mult) {
    var count = 0;
    function tick() {
      /* step() returns false once there is nowhere left to go, which is
         also the signal to stop the timer rather than keep firing into a
         disabled button. */
      if (!step(mult, 'button') || destroyed) { release(); return; }
      count += 1;
      timer = setTimeout(tick, count < opts.ramp ? opts.interval : opts.fast);
    }
    timer = setTimeout(tick, opts.delay);
  }

  function press(event, button) {
    if (event.button !== undefined && event.button !== 0) return;   /* left only */
    if (button.disabled || input.disabled) return;
    var mult = num(button.getAttribute('data-spin-step')) || 0;
    step(mult, 'button');
    /* A listener may have destroyed this on the very step that was just
       taken — a cart row removed when its quantity reaches 0 — and a
       repeat started after that would have nothing left to stop it. */
    if (opts.repeat && !destroyed) hold(mult);
  }

  /* Space and Enter, rather than listening for 'click'. A click arrives
     from both a pointer and a key, so handling it as well as pointerdown
     would step twice for one press — and telling them apart afterwards
     means guessing from event.detail or a stopwatch. Taking the two
     sources separately needs no guess. event.repeat is let through on
     purpose: that IS the keyboard's own hold-to-repeat, at the rate the
     reader set, and a second timer running against it would fight it. */
  function key(event, button) {
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
    event.preventDefault();                /* Space would scroll the page */
    if (button.disabled || input.disabled) return;
    step(num(button.getAttribute('data-spin-step')) || 0, 'key');
  }

  buttons.forEach(function (button) {
    on(button, 'pointerdown', function (event) { press(event, button); });
    on(button, 'pointerup', release);
    on(button, 'pointercancel', release);
    on(button, 'pointerleave', release);
    on(button, 'keydown', function (event) { key(event, button); });
    on(button, 'keyup', release);
    /* A pointer released outside the button, a context menu, a window
       losing focus — each one ends the press without a pointerup
       reaching the button, and a repeat left running after that is a
       field that keeps counting on its own. */
    on(button, 'contextmenu', release);
  });

  on(window, 'pointerup', release);
  on(window, 'blur', release);

  /* A typed value is the reader's, and it is left alone until they are
     done with it — on 'change', not on 'input', which would rewrite "1"
     into "10" while they were still typing "100". */
  on(input, 'change', function () {
    if (writing) return;
    if (opts.clamp) {
      var current = value();
      if (current !== null) {
        var fixed = fix(current, bounds());
        if (fixed !== current) { write(fixed, 'input'); return; }
      }
    }
    paint();
  });

  on(input, 'input', function () { if (!writing) paint(); });

  api = {
    el: el,
    input: input,

    value: value,
    bounds: bounds,

    set: function (n) { return set(n, 'api'); },
    step: function (mult) { return step(mult, 'api'); },
    up: function () { return step(1, 'api'); },
    down: function () { return step(-1, 'api'); },

    destroy: function () {
      destroyed = true;
      release();
      listeners.forEach(function (entry) {
        entry[0].removeEventListener(entry[1], entry[2], entry[3]);
      });
      listeners = [];
      byElement.delete(el);
      return null;
    }
  };

  /* The field is the control, so the field needs the name. Two buttons
     labelled "+" and "−" beside an unnamed number are read as "plus
     button", "minus button", "spin button, 1" — three controls and no
     clue what they are counting. */
  if (!input.getAttribute('aria-label') && !input.getAttribute('aria-labelledby') &&
      (!input.labels || !input.labels.length) &&
      window.console && console.warn) {
    console.warn('Spin: this field has no accessible name. Give it a <label>, ' +
      'an aria-label, or point aria-labelledby at its heading.', input);
  }

  byElement.set(el, api);
  paint();
  return api;
}

function Spin(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-spin]')).forEach(function (el) {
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
  var host = el.closest ? el.closest('[data-spin]') : null;
  return (host && byElement.get(host)) || null;
}

Spin.create = create;
Spin.get = get;

export { Spin, create, get };
export default Spin;
