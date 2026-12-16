/*!
 * ThemeSwitch: color theme plugin
 *
 * Sets data-theme="<name>" on <html>; theme-switch.css swaps the primary
 * color scale for each theme. Works together with ModeToggle (light / dark).
 *
 * Usage (place in <head> so the saved theme is applied before the page paints):
 *
 *   <link rel="stylesheet" href="../seadragonui/_base/_theme-switch/theme-switch.css">
 *   <script src="seadragonui/dist/seadragonui.head.global.js"></script>
 *   <script>SeadragonUI.ThemeSwitch();</script>
 *
 * That file holds only ModeToggle, Direction and ThemeSwitch, so it is small
 * enough to block on. Use it on a page with a bundler too: your own JS runs
 * after the first paint, and calling this from there shows the default for a
 * moment first. Where that does not matter:
 *
 *   import { ThemeSwitch } from 'seadragonui';
 *   ThemeSwitch();
 *
 * Any element with data-theme-value="<name>" becomes a theme option.
 * Pair it with the Dropdown plugin to show the options in a menu.
 *
 * Options (all optional):
 *   ThemeSwitch({
 *     themes:       ['pine', 'ocean', 'grape', 'sunset', 'slate'],
 *     defaultTheme: 'pine',               // theme used when nothing is saved
 *     option:       '[data-theme-value]', // selector for option elements
 *     target:       document.documentElement,
 *     attribute:    'data-theme',
 *     storageKey:   'brand-theme-color',
 *     storageType:  'localStorage',       // or 'sessionStorage'
 *     onChange:     function (theme) {}
 *   });
 *
 * STORAGE. By default the choice is kept in localStorage, so it survives the
 * browser being closed. Pass storageType: 'sessionStorage' to keep it for the
 * tab only - the theme resets to the default when that tab is closed, and two
 * tabs can sit on different themes at once. Useful for a preview or a demo,
 * where a theme picked to try out should not follow the reader around.
 *
 * Anything other than those two names falls back to localStorage. If the
 * chosen store is unavailable (private mode, blocked cookies) the plugin still
 * works; the theme just lasts until the page is left.
 *
 * Returns an API: { get(), set(name), reset(), themes, storageType, destroy() }
 */
import { isBrowser, merge, toArray, onReady, resolveStore, readStorage, writeStorage } from '../dom.js';

var DEFAULTS = {
  themes: ['pine', 'ocean', 'grape', 'sunset', 'slate'],
  defaultTheme: 'pine',
  option: '[data-theme-value]',
  target: null,
  attribute: 'data-theme',
  storageKey: 'brand-theme-color',
  storageType: 'localStorage',
  onChange: null
};

function ThemeSwitch(options) {
  if (!isBrowser) return null;
  var opts = merge(DEFAULTS, options);

  var target = opts.target || document.documentElement;
  var store = resolveStore(opts.storageType);
  var options$ = [];

  function valid(name) { return opts.themes.indexOf(name) !== -1; }
  function saved() {
    var v = readStorage(store.area, opts.storageKey);
    return valid(v) ? v : null;
  }
  function get() {
    var v = target.getAttribute(opts.attribute);
    return valid(v) ? v : opts.defaultTheme;
  }

  function sync(name) {
    options$.forEach(function (el) {
      var on = el.getAttribute('data-theme-value') === name;
      el.setAttribute('aria-checked', String(on));
    });
  }

  function apply(name) {
    var changed = name !== get();
    target.setAttribute(opts.attribute, name);
    sync(name);
    if (changed && typeof opts.onChange === 'function') opts.onChange(name);
  }

  function set(name) {
    if (!valid(name)) return;
    writeStorage(store.area, opts.storageKey, name);
    apply(name);
  }
  function reset() {
    writeStorage(store.area, opts.storageKey, null);
    apply(opts.defaultTheme);
  }

  function onClick(e) {
    var el = e.target.closest(opts.option);
    if (el) set(el.getAttribute('data-theme-value'));
  }
  // Keep other open tabs in sync. sessionStorage is per-tab, so in practice
  // this only ever fires for localStorage — but the event carries writes to
  // either area, so check the one that changed is the one we read from.
  function onStorage(e) {
    if (e.key !== opts.storageKey) return;
    if (store.area && e.storageArea && e.storageArea !== store.area) return;
    apply(valid(e.newValue) ? e.newValue : opts.defaultTheme);
  }

  function bind() {
    options$ = toArray(document.querySelectorAll(opts.option));
    options$.forEach(function (el) { el.addEventListener('click', onClick); });
    sync(get());
  }

  function destroy() {
    options$.forEach(function (el) { el.removeEventListener('click', onClick); });
    options$ = [];
    window.removeEventListener('storage', onStorage);
    document.removeEventListener('DOMContentLoaded', bind);
  }

  // 1) Apply right away (no flash when called from <head>)
  apply(saved() || opts.defaultTheme);
  window.addEventListener('storage', onStorage);

  // 2) Wire up option elements once they exist
  onReady(bind);

  return {
    get: get,
    set: set,
    reset: reset,
    themes: opts.themes.slice(),
    storageType: store.type,   // what it actually resolved to
    destroy: destroy
  };
}

export { ThemeSwitch };
export default ThemeSwitch;
