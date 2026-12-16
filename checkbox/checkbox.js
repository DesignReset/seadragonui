/*!
 * Checkbox: select-all groups
 *
 * The checkbox itself needs no script — it is a real <input type="checkbox">
 * with CSS on it, and the space bar, label clicks, form submission and
 * :indeterminate all come from the browser. This adds one thing on top: a
 * parent checkbox that drives its children and reports back when they
 * disagree with each other.
 *
 * Markup:
 *   <fieldset class="checkbox-group" data-checkbox-group>
 *     <legend class="checkbox-group__legend">Teams</legend>
 *
 *     <label class="checkbox">
 *       <input class="checkbox-input" type="checkbox" data-checkbox-all>
 *       <span class="checkbox-mark" aria-hidden="true"></span>
 *       <span class="checkbox-text"><span class="checkbox-label">Select all</span></span>
 *     </label>
 *
 *     <div class="checkbox-group__items">
 *       <label class="checkbox">
 *         <input class="checkbox-input" type="checkbox" value="design">
 *         <span class="checkbox-mark" aria-hidden="true"></span>
 *         <span class="checkbox-text"><span class="checkbox-label">Design</span></span>
 *       </label>
 *       ...
 *     </div>
 *   </fieldset>
 *
 * Usage:
 *   import { Checkbox } from 'seadragonui';  // or 'seadragonui/checkbox'
 *   Checkbox();                          // every [data-checkbox-group] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Checkbox();</script>
 *
 *   Checkbox.create(element, options);  // or one group
 *   Checkbox.get(element);              // the instance on a group, or around an input
 *
 * Options:
 *   Checkbox({
 *     root:     document,  // where to look for [data-checkbox-group]
 *     onChange: function (instance, state) {}
 *   });
 *
 * Each instance: { el, all, items, state(), check(), uncheck(), toggle(),
 *                  refresh(), destroy() }
 *
 * state() -> { checked: n, total: n, all: bool, none: bool, indeterminate: bool,
 *              values: [...] }
 *
 * Event (bubbles from the group):
 *   'checkbox:change'  detail: { group, state, source }
 *   source is 'all', 'item' or 'api'.
 *
 * A disabled child is left alone: the parent neither checks it nor counts it.
 * Checking "select all" should not quietly switch on something the page has
 * said cannot be switched on.
 */
import { isBrowser, merge, toArray, emit, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  onChange: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var all = el.querySelector('[data-checkbox-all]');
  var items = [];

  /* Every checkbox under the group except the parent, and except any that
     belongs to a nested group of its own. */
  function collect() {
    items = toArray(el.querySelectorAll('input[type="checkbox"]')).filter(function (input) {
      if (input === all) return false;
      if (input.hasAttribute('data-checkbox-all')) return false;
      return input.closest('[data-checkbox-group]') === el;
    });
  }

  function usable() {
    return items.filter(function (i) { return !i.disabled; });
  }

  function state() {
    var live = usable();
    var on = live.filter(function (i) { return i.checked; });
    return {
      checked: on.length,
      total: live.length,
      all: live.length > 0 && on.length === live.length,
      none: on.length === 0,
      indeterminate: on.length > 0 && on.length < live.length,
      values: on.map(function (i) { return i.value; })
    };
  }

  /* The parent reflects the children; it is never the source of truth. */
  function sync() {
    var s = state();
    if (all) {
      all.checked = s.all;
      all.indeterminate = s.indeterminate;
    }
    return s;
  }

  function announce(s, source) {
    emit(el, 'checkbox:change', { group: api, state: s, source: source });
    if (typeof opts.onChange === 'function') opts.onChange(api, s);
  }

  /* Set while the parent is driving the children. Each synthetic change
     below bubbles back up to the group's own listener, which would
     otherwise announce the whole group once per child. */
  var driving = false;

  function setAll(on, source) {
    driving = true;
    try {
      usable().forEach(function (input) {
        if (input.checked === on) return;
        input.checked = on;
        /* A programmatic .checked does not fire anything, so the page's own
           listeners are told by hand. */
        emit(input, 'change', null);
      });
    } finally {
      driving = false;
    }
    announce(sync(), source || 'api');
    return api;
  }

  function onItemChange(event) {
    if (driving) return;
    var input = event.target;
    if (!input || input.type !== 'checkbox') return;
    if (input === all) return;
    if (items.indexOf(input) === -1) return;
    announce(sync(), 'item');
  }

  function onAllChange() {
    /* Clicking a parent showing the dash fills everything in, which is
       what the tick it has just been given says. */
    setAll(all.checked, 'all');
  }

  var api = {
    el: el,
    all: all,
    items: items,
    state: state,
    check: function () { return setAll(true); },
    uncheck: function () { return setAll(false); },
    toggle: function () { return setAll(!state().all); },

    /* After the page adds or removes a checkbox inside the group. */
    refresh: function () {
      var found = el.querySelector('[data-checkbox-all]');
      if (found !== all) {
        if (all) all.removeEventListener('change', onAllChange);
        all = found;
        if (all) all.addEventListener('change', onAllChange);
        api.all = all;
      }
      collect();
      api.items = items;
      sync();
      return api;
    },

    destroy: function () {
      el.removeEventListener('change', onItemChange);
      if (all) all.removeEventListener('change', onAllChange);
      byElement.delete(el);
      return null;
    }
  };

  collect();
  api.items = items;

  el.addEventListener('change', onItemChange);
  if (all) all.addEventListener('change', onAllChange);

  sync();

  byElement.set(el, api);
  return api;
}

function Checkbox(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-checkbox-group]')).forEach(function (el) {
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
  var group = el.closest ? el.closest('[data-checkbox-group]') : null;
  return (group && byElement.get(group)) || null;
}

Checkbox.create = create;
Checkbox.get = get;

export { Checkbox, create, get };
export default Checkbox;
