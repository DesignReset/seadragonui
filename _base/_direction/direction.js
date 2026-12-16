/*!
 * Direction: left-to-right / right-to-left plugin
 *
 * Sets dir="<ltr|rtl>" on <html>. The kit's components are written in CSS
 * logical properties and carry their own [dir="rtl"] rules, so flipping the
 * attribute is all it takes — there is no RTL stylesheet to load.
 *
 * Usage (place in <head> so the saved direction is applied before the page
 * paints, the same way ModeToggle and ThemeSwitch are called):
 *
 *   <script src="seadragonui/dist/seadragonui.head.global.js"></script>
 *   <script>SeadragonUI.Direction();</script>
 *
 * That file holds only ModeToggle, Direction and ThemeSwitch, so it is small
 * enough to block on. Use it on a page with a bundler too: your own JS runs
 * after the first paint, and calling this from there shows the default for a
 * moment first. Where that does not matter:
 *
 *   import { Direction } from 'seadragonui';
 *   Direction();
 *
 * A page with no control of its own still calls it: that is what makes every
 * page follow the direction chosen elsewhere.
 *
 * Any element with [data-direction-toggle] becomes a toggle button, and any
 * element with [data-direction-value="ltr"|"rtl"] becomes a direct option
 * (pair those with the Dropdown plugin, or use them as a segmented control).
 *
 * Options (all optional):
 *   Direction({
 *     toggle:     '[data-direction-toggle]',  // selector for toggle buttons
 *     option:     '[data-direction-value]',   // selector for option elements
 *     target:     document.documentElement,   // element that receives dir
 *     attribute:  'dir',
 *     defaultDirection: 'ltr',                // used when nothing is saved
 *     storageKey: 'brand-direction',          // stores 'ltr' | 'rtl'
 *     storageType: 'localStorage',            // or 'sessionStorage'
 *     onChange:   function (dir) {}           // called with 'ltr' or 'rtl'
 *   });
 *
 * STORAGE. localStorage by default, so the choice outlives the browser being
 * closed. storageType: 'sessionStorage' keeps it to the one tab instead, which
 * is useful for previewing a right-to-left layout without it following the
 * reader everywhere afterwards.
 *
 * Returns an API:
 *   { get(), set('ltr' | 'rtl'), toggle(), reset(), storageType, destroy() }
 */
import { isBrowser, merge, toArray, onReady, resolveStore, readStorage, writeStorage } from '../dom.js';

var DIRECTIONS = ['ltr', 'rtl'];

var DEFAULTS = {
  toggle: '[data-direction-toggle]',
  option: '[data-direction-value]',
  target: null,
  attribute: 'dir',
  defaultDirection: 'ltr',
  storageKey: 'brand-direction',
  storageType: 'localStorage',
  onChange: null
};

function Direction(options) {
  if (!isBrowser) return null;
  var opts = merge(DEFAULTS, options);

  var target = opts.target || document.documentElement;
  var store = resolveStore(opts.storageType);
  var buttons = [];
  var options$ = [];

  function valid(dir) { return DIRECTIONS.indexOf(dir) !== -1; }

  function saved() {
    var v = readStorage(store.area, opts.storageKey);
    return valid(v) ? v : null;
  }

  function get() {
    var v = target.getAttribute(opts.attribute);
    return valid(v) ? v : opts.defaultDirection;
  }

  function sync(dir) {
    buttons.forEach(function (b) {
      b.setAttribute('aria-pressed', String(dir === 'rtl'));
    });
    options$.forEach(function (el) {
      var on = el.getAttribute('data-direction-value') === dir;
      el.setAttribute('aria-checked', String(on));
    });
  }

  function apply(dir) {
    var changed = dir !== get();
    target.setAttribute(opts.attribute, dir);
    sync(dir);
    if (changed && typeof opts.onChange === 'function') opts.onChange(dir);
  }

  function set(dir) {
    if (!valid(dir)) return;
    writeStorage(store.area, opts.storageKey, dir);
    apply(dir);
  }
  function toggle() { set(get() === 'rtl' ? 'ltr' : 'rtl'); }
  function reset() {
    writeStorage(store.area, opts.storageKey, null);
    apply(opts.defaultDirection);
  }

  function onToggleClick(e) { e.preventDefault(); toggle(); }
  function onOptionClick(e) {
    var el = e.target.closest ? e.target.closest(opts.option) : null;
    if (el) set(el.getAttribute('data-direction-value'));
  }
  // Keep other open tabs in sync. The event carries writes to either storage
  // area, so check the one that changed is the one this instance reads from.
  function onStorage(e) {
    if (e.key !== opts.storageKey) return;
    if (store.area && e.storageArea && e.storageArea !== store.area) return;
    apply(valid(e.newValue) ? e.newValue : opts.defaultDirection);
  }

  function bind() {
    buttons = toArray(document.querySelectorAll(opts.toggle));
    options$ = toArray(document.querySelectorAll(opts.option));
    buttons.forEach(function (b) { b.addEventListener('click', onToggleClick); });
    options$.forEach(function (el) { el.addEventListener('click', onOptionClick); });
    sync(get());
  }

  function destroy() {
    buttons.forEach(function (b) { b.removeEventListener('click', onToggleClick); });
    options$.forEach(function (el) { el.removeEventListener('click', onOptionClick); });
    buttons = [];
    options$ = [];
    window.removeEventListener('storage', onStorage);
    document.removeEventListener('DOMContentLoaded', bind);
  }

  // 1) Apply right away (no flash when called from <head>)
  apply(saved() || opts.defaultDirection);
  window.addEventListener('storage', onStorage);

  // 2) Wire up controls once they exist
  onReady(bind);

  return {
    get: get,
    set: set,
    toggle: toggle,
    reset: reset,
    storageType: store.type,   // what it actually resolved to
    destroy: destroy
  };
}

export { Direction };
export default Direction;
