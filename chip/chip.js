/*!
 * Chip: removable tags and selectable filters
 *
 * A chip is markup first — a <button class="chip"> works with no script at
 * all. This adds the two behaviours that would otherwise be rewritten on
 * every page: removing a chip, and toggling one in a filter set.
 *
 * Markup — a removable tag:
 *   <span class="chip chip--info" data-chip>
 *     <span class="chip-label">Design</span>
 *     <button type="button" class="chip-remove" data-chip-remove aria-label="Remove Design">
 *       <svg viewBox="0 0 24 24" ...><path d="M6 6l12 12M18 6 6 18"/></svg>
 *     </button>
 *   </span>
 *
 * Markup — a filter set (one chip per choice):
 *   <div class="chip-set" data-chip-set>
 *     <button type="button" class="chip" data-chip aria-pressed="true" value="all">
 *       <span class="chip-label">All</span>
 *     </button>
 *     <button type="button" class="chip" data-chip aria-pressed="false" value="open">
 *       <span class="chip-label">Open</span>
 *     </button>
 *   </div>
 *
 * Usage:
 *   import { Chip } from 'seadragonui';   // or 'seadragonui/chip'
 *   Chip();                           // every [data-chip] and [data-chip-set]
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Chip();</script>
 *
 *   Chip.create(el, options);         // one chip
 *   Chip.set(el, options);            // one set
 *   Chip.get(el);                     // the instance on a chip or around one
 *
 * Options:
 *   Chip({
 *     root:     document,  // where to look
 *     duration: 140,       // how long a removed chip takes to go  (data-chip-duration)
 *     mode:     'multi',   // a set's selection: 'multi' or 'single'  (data-chip-mode)
 *     onRemove: function (instance) {},
 *     onToggle: function (instance, pressed) {}
 *   });
 *
 * Chip instance:  { el, remove(), isPressed(), toggle(p), destroy() }
 * Set instance:   { el, chips, value(), select(v), clear(), refresh(), destroy() }
 *
 * Events (bubble from the chip, or from the set for 'chip:change'):
 *   'chip:remove'  before it goes — preventDefault() keeps it
 *   'chip:removed' once it is out of the page
 *   'chip:toggle'  a chip's pressed state changed — detail: { chip, pressed }
 *   'chip:change'  a set's selection changed    — detail: { set, value }
 *
 * Selection lives in aria-pressed, not in a class. There is one source of
 * truth and it is the one assistive technology reads.
 */
import { isBrowser, merge, toArray, prefersReducedMotion, emit, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  duration: 140,
  mode: 'multi',
  onRemove: null,
  onToggle: null
};

/* Instances by element, rather than expandos on the element: one map for
   chips and one for sets, since a set looks up its chips' instances. */
var chipByElement = new WeakMap();
var setByElement = new WeakMap();

/* ======================================================================
   One chip
   ====================================================================== */

function create(el, options) {
  if (!isBrowser) return null;
  if (chipByElement.has(el)) return chipByElement.get(el);

  var opts = merge(DEFAULTS, options);
  var durAttr = el.getAttribute('data-chip-duration');
  var duration = durAttr === null ? opts.duration : parseInt(durAttr, 10);
  if (isNaN(duration) || duration < 0) duration = opts.duration;

  var gone = false;
  var timer = null;
  /* The set this chip belongs to, so a removal can renumber it. */
  var ownerSet = null;

  function onClick(event) {
    var hit = event.target.closest ? event.target.closest('[data-chip-remove]') : null;
    if (hit && el.contains(hit)) {
      event.preventDefault();
      event.stopPropagation();        /* removing is not selecting */
      api.remove();
      return;
    }
    /* A chip carrying aria-pressed is a toggle. */
    if (el.hasAttribute('aria-pressed') && !el.disabled) api.toggle();
  }

  function finish() {
    timer = null;

    /* Announced while it is still in the page: an event fired from a
       detached node bubbles to nothing, so a listener on the set or on
       document would never hear it. */
    emit(el, 'chip:removed', { chip: api });
    if (el.parentNode) el.parentNode.removeChild(el);
    if (ownerSet && ownerSet.refresh) ownerSet.refresh();
  }

  var api = {
    el: el,
    options: opts,

    isPressed: function () { return el.getAttribute('aria-pressed') === 'true'; },

    toggle: function (force) {
      var next = force === undefined ? !api.isPressed() : !!force;
      if (next === api.isPressed()) return api;
      el.setAttribute('aria-pressed', next ? 'true' : 'false');
      emit(el, 'chip:toggle', { chip: api, pressed: next });
      if (typeof opts.onToggle === 'function') opts.onToggle(api, next);
      return api;
    },

    remove: function () {
      if (gone) return api;
      var event = emit(el, 'chip:remove', { chip: api });
      if (event.defaultPrevented) return api;
      gone = true;

      /* Focus would be dropped on <body> when the chip goes, so it is
         handed to the next chip in the row, or the previous one. */
      if (el.contains(document.activeElement)) {
        var siblings = el.parentNode
          ? toArray(el.parentNode.querySelectorAll('[data-chip]')).filter(function (c) { return c !== el; })
          : [];
        var next = null;
        for (var i = 0; i < siblings.length; i++) {
          if (el.compareDocumentPosition(siblings[i]) & Node.DOCUMENT_POSITION_FOLLOWING) {
            next = siblings[i];
            break;
          }
        }
        var target = next || siblings[siblings.length - 1] || null;
        var focusable = target &&
          (target.matches('button, a, input') ? target : target.querySelector('button, a, input'));
        if (focusable && typeof focusable.focus === 'function') focusable.focus();
      }

      if (typeof opts.onRemove === 'function') opts.onRemove(api);

      var ms = prefersReducedMotion() ? 0 : duration;
      if (!ms) { finish(); return api; }

      el.classList.add('is-leaving');
      timer = setTimeout(finish, ms);
      return api;
    },

    destroy: function () {
      /* Already on its way out: finish the job now. Only stopping the timer
         would leave it on the page, with chip:removed never announced. */
      if (timer) { clearTimeout(timer); finish(); }
      el.removeEventListener('click', onClick);
      el.classList.remove('is-leaving');
      chipByElement.delete(el);
      return null;
    }
  };

  api._adopt = function (set) { ownerSet = set; };

  el.addEventListener('click', onClick);
  chipByElement.set(el, api);
  return api;
}

/* ======================================================================
   A set of chips
   ====================================================================== */

function createSet(el, options) {
  if (!isBrowser) return null;
  if (setByElement.has(el)) return setByElement.get(el);

  var opts = merge(DEFAULTS, options);
  var modeAttr = el.getAttribute('data-chip-mode');
  var mode = modeAttr === 'single' || modeAttr === 'multi' ? modeAttr : opts.mode;

  var chips = [];

  function collect() {
    chips = toArray(el.querySelectorAll('[data-chip]')).filter(function (c) {
      return c.closest('[data-chip-set]') === el;
    });
    chips.forEach(function (c) {
      var inst = create(c, opts);
      if (inst && inst._adopt) inst._adopt(api);
    });
  }

  function onToggle(event) {
    var chip = event.target.closest ? event.target.closest('[data-chip]') : null;
    if (!chip || chips.indexOf(chip) === -1) return;

    /* In single mode the one just pressed is the only one left pressed. */
    if (mode === 'single' && event.detail && event.detail.pressed) {
      chips.forEach(function (other) {
        if (other !== chip && chipByElement.has(other)) chipByElement.get(other).toggle(false);
      });
    }
    emit(el, 'chip:change', { set: api, value: api.value() });
  }

  var api = {
    el: el,
    chips: chips,
    mode: mode,

    value: function () {
      var on = chips.filter(function (c) { return c.getAttribute('aria-pressed') === 'true'; })
                    .map(function (c) { return c.value || c.getAttribute('value') || (c.textContent || '').trim(); });
      return mode === 'single' ? (on.length ? on[0] : null) : on;
    },

    select: function (want) {
      var list = Array.isArray(want) ? want : [want];
      chips.forEach(function (c) {
        var v = c.value || c.getAttribute('value') || (c.textContent || '').trim();
        if (chipByElement.has(c)) chipByElement.get(c).toggle(list.indexOf(v) !== -1);
      });
      emit(el, 'chip:change', { set: api, value: api.value() });
      return api;
    },

    clear: function () {
      chips.forEach(function (c) { if (chipByElement.has(c)) chipByElement.get(c).toggle(false); });
      emit(el, 'chip:change', { set: api, value: api.value() });
      return api;
    },

    refresh: function () {
      collect();
      api.chips = chips;
      return api;
    },

    destroy: function () {
      el.removeEventListener('chip:toggle', onToggle);
      chips.forEach(function (c) { if (chipByElement.has(c)) chipByElement.get(c).destroy(); });
      setByElement.delete(el);
      return null;
    }
  };

  collect();
  api.chips = chips;
  el.addEventListener('chip:toggle', onToggle);
  setByElement.set(el, api);
  return api;
}

/* ======================================================================
   Factory
   ====================================================================== */

function Chip(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-chip-set]')).forEach(function (el) {
      instances.push(createSet(el, opts));
    });
    toArray(root.querySelectorAll('[data-chip]')).forEach(function (el) {
      instances.push(create(el, opts));
    });
  }

  onReady(init);

  return instances;
}

function get(el) {
  if (!el) return null;
  if (chipByElement.has(el)) return chipByElement.get(el);
  if (setByElement.has(el)) return setByElement.get(el);
  var chip = el.closest ? el.closest('[data-chip]') : null;
  if (chip && chipByElement.has(chip)) return chipByElement.get(chip);
  var set = el.closest ? el.closest('[data-chip-set]') : null;
  return (set && setByElement.get(set)) || null;
}

Chip.create = create;
Chip.set = createSet;
Chip.get = get;

export { Chip, create, get };
export default Chip;
