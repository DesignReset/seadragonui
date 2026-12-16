/*!
 * ModeToggle: light / dark / system mode plugin
 *
 * Usage (place in <head> so the saved mode is applied before the page paints):
 *
 *   <script src="seadragonui/dist/seadragonui.head.global.js"></script>
 *   <script>SeadragonUI.ModeToggle();</script>
 *
 * That file holds only ModeToggle, Direction and ThemeSwitch, so it is small
 * enough to block on. Use it on a page with a bundler too: your own JS runs
 * after the first paint, and calling this from there shows the default for a
 * moment first. Where that does not matter:
 *
 *   import { ModeToggle } from 'seadragonui';
 *   ModeToggle();
 *
 * THREE MODES, TWO APPEARANCES. The preference is 'light', 'dark' or 'system';
 * the appearance is only ever light or dark. 'system' means "follow the OS",
 * and it is the default: a reader who has never chosen gets the setting their
 * machine is already in, and the page keeps up if they change it mid-session.
 * Choosing 'system' again later is how you hand that control back.
 *
 * Under the hood 'system' is the absence of a stored value, which is why
 * set('system') and reset() do the same thing.
 *
 * Any element with [data-theme-toggle] becomes a button that cycles
 * light -> dark -> system. Any element with [data-theme-mode="light|dark|system"]
 * selects that mode outright - pair those for a segmented control. (The colour
 * theme plugin owns [data-theme-value]; these are different attributes.)
 *
 * A toggle button can carry one icon per mode, and the plugin shows the right
 * one with no stylesheet:
 *
 *   <button data-theme-toggle aria-label="Colour mode">
 *     <svg data-mode-icon="light">...</svg>
 *     <svg data-mode-icon="dark" hidden>...</svg>
 *     <svg data-mode-icon="system" hidden>...</svg>
 *   </button>
 *
 * Options (all optional):
 *   ModeToggle({
 *     toggle:     '[data-theme-toggle]',      // selector for cycling buttons
 *     option:     '[data-theme-mode]',        // selector for one-mode buttons
 *     target:     document.documentElement,   // element that receives the class
 *     darkClass:  'dark',                     // class that turns dark mode on
 *     storageKey: 'brand-theme-mode',         // stores 'light' | 'dark'
 *     storageType: 'localStorage',            // or 'sessionStorage'
 *     followSystem: true,                     // false pins 'system' to light
 *     onChange:   function (mode, preference) {}
 *   });
 *
 * Returns an API:
 *   { get(), preference(), set('light'|'dark'|'system'), toggle(), reset(),
 *     storageType, destroy() }
 *   get()        the appearance in force, 'light' or 'dark'
 *   preference() what the reader chose, 'light', 'dark' or 'system'
 *
 * STORAGE. localStorage by default, so the choice outlives the browser being
 * closed. storageType: 'sessionStorage' keeps it to the one tab instead, which
 * for this plugin means a new tab starts back on 'system'. Either way, 'system'
 * is the absence of a stored value, so nothing is written for it.
 */
import { isBrowser, merge, toArray, onReady, resolveStore, readStorage, writeStorage } from '../dom.js';

var CYCLE = ['light', 'dark', 'system'];

var DEFAULTS = {
  toggle: '[data-theme-toggle]',
  option: '[data-theme-mode]',
  target: null,
  darkClass: 'dark',
  storageKey: 'brand-theme-mode',
  storageType: 'localStorage',
  followSystem: true,
  onChange: null
};

function ModeToggle(options) {
  if (!isBrowser) return null;
  var opts = merge(DEFAULTS, options);

  var target = opts.target || document.documentElement;
  var store = resolveStore(opts.storageType);
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var buttons = [];
  var options$ = [];

  function systemMode() {
    return opts.followSystem && media && media.matches ? 'dark' : 'light';
  }
  function savedMode() {
    var v = readStorage(store.area, opts.storageKey);
    return v === 'dark' || v === 'light' ? v : null;
  }
  // What the reader chose. No stored value means they are following the OS.
  function preference() { return savedMode() || 'system'; }
  // What they actually see.
  function get() {
    return target.classList.contains(opts.darkClass) ? 'dark' : 'light';
  }
  function resolve(pref) { return pref === 'system' ? systemMode() : pref; }

  function sync(pref, mode) {
    buttons.forEach(function (b) {
      // Truthful either way: dark is on, however it was arrived at.
      b.setAttribute('aria-pressed', String(mode === 'dark'));
      b.setAttribute('data-mode', pref);
      var icons = b.querySelectorAll('[data-mode-icon]');
      Array.prototype.forEach.call(icons, function (icon) {
        icon.hidden = icon.getAttribute('data-mode-icon') !== pref;
      });
    });
    options$.forEach(function (el) {
      el.setAttribute('aria-checked', String(el.getAttribute('data-theme-mode') === pref));
    });
  }

  function apply(pref) {
    var mode = resolve(pref);
    var changed = mode !== get();
    target.classList.toggle(opts.darkClass, mode === 'dark');
    sync(pref, mode);
    if (changed && typeof opts.onChange === 'function') opts.onChange(mode, pref);
  }

  function set(pref) {
    if (CYCLE.indexOf(pref) === -1) return;
    // 'system' is stored as nothing at all, so the OS stays in charge.
    writeStorage(store.area, opts.storageKey, pref === 'system' ? null : pref);
    apply(pref);
  }
  function toggle() {
    set(CYCLE[(CYCLE.indexOf(preference()) + 1) % CYCLE.length]);
  }
  function reset() { set('system'); }

  function onToggleClick(e) { e.preventDefault(); toggle(); }
  function onOptionClick(e) {
    var el = e.target.closest ? e.target.closest(opts.option) : null;
    if (el) set(el.getAttribute('data-theme-mode'));
  }
  // Only while the reader is following the OS
  function onSystemChange() { if (!savedMode()) apply('system'); }
  // Keep other open tabs in sync. The event carries writes to either storage
  // area, so check the one that changed is the one this instance reads from.
  function onStorage(e) {
    if (e.key !== opts.storageKey) return;
    if (store.area && e.storageArea && e.storageArea !== store.area) return;
    apply(preference());
  }

  function bind() {
    buttons = toArray(document.querySelectorAll(opts.toggle));
    options$ = toArray(document.querySelectorAll(opts.option));
    buttons.forEach(function (b) { b.addEventListener('click', onToggleClick); });
    options$.forEach(function (el) { el.addEventListener('click', onOptionClick); });
    sync(preference(), get());
  }

  function destroy() {
    buttons.forEach(function (b) { b.removeEventListener('click', onToggleClick); });
    options$.forEach(function (el) { el.removeEventListener('click', onOptionClick); });
    buttons = [];
    options$ = [];
    if (media && media.removeEventListener) media.removeEventListener('change', onSystemChange);
    window.removeEventListener('storage', onStorage);
    document.removeEventListener('DOMContentLoaded', bind);
  }

  // 1) Apply the mode right away (no flash when called from <head>)
  apply(preference());

  // 2) Follow OS changes while the reader hasn't chosen a mode
  if (media && media.addEventListener) media.addEventListener('change', onSystemChange);
  window.addEventListener('storage', onStorage);

  // 3) Wire up controls once they exist
  onReady(bind);

  return {
    get: get,
    preference: preference,
    set: set,
    toggle: toggle,
    reset: reset,
    storageType: store.type,   // what it actually resolved to
    destroy: destroy
  };
}

export { ModeToggle };
export default ModeToggle;
