/*!
 * Tabs: accessible tabs plugin
 *
 * Markup:
 *   <div class="tabs" data-tabs>
 *     <div class="tabs-list" role="tablist" aria-label="Sections">
 *       <button type="button" class="tabs-tab" data-tabs-tab>Overview</button>
 *       <button type="button" class="tabs-tab" data-tabs-tab>Activity</button>
 *     </div>
 *     <div class="tabs-panels">
 *       <div class="tabs-panel" data-tabs-panel>…</div>
 *       <div class="tabs-panel" data-tabs-panel>…</div>
 *     </div>
 *   </div>
 *
 *   Tabs and panels pair up in document order. To pair them explicitly instead,
 *   give the panel an id and point the tab at it with data-tabs-target="that-id".
 *
 * Usage:
 *   import { Tabs } from 'seadragonui';   // or 'seadragonui/tabs'
 *   Tabs();   // initialises every [data-tabs] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Tabs();</script>
 *
 *   Tabs.create(element, options);        // or initialise a single tab set
 *   Tabs.get(element);                    // the instance already on an element
 *
 * Options (all optional, also settable per tab set with data attributes):
 *   Tabs({
 *     root:        document,     // where to look for [data-tabs]
 *     selected:    0,            // index selected on load        (data-tabs-selected="2")
 *     activation:  'automatic',  // 'automatic' | 'manual'        (data-tabs-activation="manual")
 *     orientation: 'horizontal', // 'horizontal' | 'vertical'     (data-tabs-orientation="vertical")
 *     onChange:    function (instance, index) {}
 *   });
 *
 *   With 'automatic' the arrow keys select as they move, which is the WAI-ARIA
 *   default. Use 'manual' when a panel is expensive to show: the arrows only
 *   move focus and Enter or Space selects.
 *
 * Per-tab attributes:
 *   data-tabs-target="panel-id"   pair this tab with that panel instead of by order
 *   data-tabs-disabled            skip the tab; the <button disabled> attribute works too
 *
 * Each instance: { el, select(index), next(), prev(), selected(), count(), destroy() }
 * Events fired on the [data-tabs] element: 'tabs:change'
 *   detail: { tabs, index, previousIndex, tab, panel }
 */
import { isBrowser, merge, toArray, emitUncancelable, isRtl, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  selected: 0,
  activation: 'automatic',
  orientation: 'horizontal',
  onChange: null
};

var uid = 0;

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var list = el.querySelector('[role="tablist"], .tabs-list');
  if (!list) return null;

  /* Only this tab set's own tabs and panels, never a nested one's. */
  function own(selector) {
    return toArray(el.querySelectorAll(selector)).filter(function (node) {
      return node.closest('[data-tabs]') === el;
    });
  }

  var tabs = own('[data-tabs-tab]');
  var panels = own('[data-tabs-panel]');
  if (!tabs.length) return null;

  var orientation = el.getAttribute('data-tabs-orientation') || opts.orientation;
  var activation = el.getAttribute('data-tabs-activation') || opts.activation;
  var vertical = orientation === 'vertical';
  var manual = activation === 'manual';

  var startAttr = el.getAttribute('data-tabs-selected');
  var start = startAttr === null ? opts.selected : parseInt(startAttr, 10);
  if (isNaN(start)) start = 0;

  var group = 'tabs-' + (++uid);
  var current = -1;

  /* Pair each tab with its panel: by data-tabs-target if given, else by order. */
  var pairs = tabs.map(function (tab, i) {
    var target = tab.getAttribute('data-tabs-target');
    var panel = target ? document.getElementById(target) : panels[i];
    return { tab: tab, panel: panel || null };
  });

  function isDisabled(tab) {
    return tab.disabled || tab.hasAttribute('data-tabs-disabled') ||
           tab.getAttribute('aria-disabled') === 'true';
  }

  function enabled() {
    return pairs.filter(function (p) { return !isDisabled(p.tab); });
  }

  /* ---- Wire up the roles, ids and relationships ---- */
  if (!list.getAttribute('role')) list.setAttribute('role', 'tablist');
  if (vertical) {
    list.setAttribute('aria-orientation', 'vertical');
    el.classList.add('tabs--vertical');
  }

  pairs.forEach(function (p, i) {
    var tab = p.tab, panel = p.panel;
    if (!tab.id) tab.id = group + '-tab-' + i;
    tab.setAttribute('role', 'tab');
    if (tab.tagName === 'BUTTON' && !tab.getAttribute('type')) tab.setAttribute('type', 'button');
    if (isDisabled(tab)) tab.setAttribute('aria-disabled', 'true');

    if (panel) {
      if (!panel.id) panel.id = group + '-panel-' + i;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tab.id);
      /* Focusable so a panel that scrolls can be reached from the keyboard. */
      if (!panel.hasAttribute('tabindex')) panel.setAttribute('tabindex', '0');
      tab.setAttribute('aria-controls', panel.id);
    }
  });

  function emit(index, previousIndex) {
    var detail = {
      tabs: api,
      index: index,
      previousIndex: previousIndex,
      tab: pairs[index] ? pairs[index].tab : null,
      panel: pairs[index] ? pairs[index].panel : null
    };
    emitUncancelable(el, 'tabs:change', detail);
  }

  function select(index, focusTab) {
    if (index < 0 || index >= pairs.length) return;
    if (isDisabled(pairs[index].tab)) return;
    if (index === current) {
      if (focusTab) pairs[index].tab.focus();
      return;
    }

    var previous = current;
    current = index;

    pairs.forEach(function (p, i) {
      var on = i === index;
      p.tab.setAttribute('aria-selected', on ? 'true' : 'false');
      /* Roving tabindex: one stop for the whole strip. */
      p.tab.setAttribute('tabindex', on ? '0' : '-1');
      p.tab.classList.toggle('is-selected', on);
      if (p.panel) p.panel.hidden = !on;
    });

    if (focusTab) pairs[index].tab.focus();
    if (typeof opts.onChange === 'function') opts.onChange(api, index);
    if (previous !== -1) emit(index, previous);
  }

  function move(from, step) {
    var open = enabled();
    if (!open.length) return;
    var positions = open.map(function (p) { return pairs.indexOf(p); });
    var at = positions.indexOf(from);
    var next = positions[(at + step + positions.length) % positions.length];
    manual ? pairs[next].tab.focus() : select(next, true);
  }

  function edge(last) {
    var open = enabled();
    if (!open.length) return;
    var target = pairs.indexOf(open[last ? open.length - 1 : 0]);
    manual ? pairs[target].tab.focus() : select(target, true);
  }

  /* ---- Event handlers ---- */
  function onClick(e) {
    var tab = e.target.closest('[data-tabs-tab]');
    if (!tab || pairs.map(function (p) { return p.tab; }).indexOf(tab) === -1) return;
    if (isDisabled(tab)) { e.preventDefault(); return; }
    e.preventDefault();
    select(pairs.map(function (p) { return p.tab; }).indexOf(tab), true);
  }

  function onKeyDown(e) {
    var tab = e.target.closest('[data-tabs-tab]');
    if (!tab) return;
    var i = pairs.map(function (p) { return p.tab; }).indexOf(tab);
    if (i === -1) return;

    /* In a right-to-left page the next tab is the one on the left. */
    var rtl = !vertical && isRtl(list);
    var prevKey = vertical ? 'ArrowUp' : (rtl ? 'ArrowRight' : 'ArrowLeft');
    var nextKey = vertical ? 'ArrowDown' : (rtl ? 'ArrowLeft' : 'ArrowRight');

    switch (e.key) {
      case nextKey:  e.preventDefault(); move(i, 1); break;
      case prevKey:  e.preventDefault(); move(i, -1); break;
      case 'Home':   e.preventDefault(); edge(false); break;
      case 'End':    e.preventDefault(); edge(true); break;
      case 'Enter':
      case ' ':
        if (manual) { e.preventDefault(); select(i, true); }
        break;
    }
  }

  list.addEventListener('click', onClick);
  list.addEventListener('keydown', onKeyDown);

  function destroy() {
    list.removeEventListener('click', onClick);
    list.removeEventListener('keydown', onKeyDown);
    pairs.forEach(function (p) {
      p.tab.removeAttribute('aria-selected');
      p.tab.removeAttribute('tabindex');
      p.tab.classList.remove('is-selected');
      if (p.panel) p.panel.hidden = false;
    });
    byElement.delete(el);
  }

  var api = {
    el: el,
    select: function (index) { select(index, false); },
    next: function () { move(current, 1); },
    prev: function () { move(current, -1); },
    selected: function () { return current; },
    count: function () { return pairs.length; },
    destroy: destroy
  };

  /* Fall back to the first enabled tab if the requested one is disabled. */
  var initial = pairs[start] && !isDisabled(pairs[start].tab)
    ? start
    : (enabled().length ? pairs.indexOf(enabled()[0]) : -1);
  if (initial !== -1) select(initial, false);

  byElement.set(el, api);
  return api;
}

function Tabs(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    Array.prototype.forEach.call(root.querySelectorAll('[data-tabs]'), function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

function get(el) { return el ? byElement.get(el) || null : null; }

Tabs.create = create;
Tabs.get = get;

export { Tabs, create, get };
export default Tabs;
