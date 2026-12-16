/*!
 * Accordion: accessible collapsible panels plugin
 *
 * Markup:
 *   <div class="accordion" data-accordion>
 *     <div class="accordion-item" data-accordion-item>
 *       <h3 class="accordion-heading">
 *         <button type="button" class="accordion-trigger" data-accordion-trigger>
 *           <span class="accordion-title">Panel one</span>
 *           <svg class="accordion-icon" viewBox="0 0 20 20" aria-hidden="true">...</svg>
 *         </button>
 *       </h3>
 *       <div class="accordion-panel" data-accordion-panel hidden>
 *         <div class="accordion-body">Panel content.</div>
 *       </div>
 *     </div>
 *   </div>
 *
 * Usage:
 *   import { Accordion } from 'seadragonui';   // or 'seadragonui/accordion'
 *   Accordion();                           // initialises every [data-accordion] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Accordion();</script>
 *
 *   Accordion.create(element, options);    // or initialise a single accordion
 *   Accordion.get(element);                // the instance already attached to an element
 *
 * Options (all optional, also settable per accordion with data attributes):
 *   Accordion({
 *     root:        document,  // where to look for [data-accordion]
 *     multiple:    false,     // keep several panels open at once  (data-accordion-multiple="true")
 *     collapsible: true,      // allow closing the open panel      (data-accordion-collapsible="false")
 *     duration:    260,       // slide duration in ms              (data-accordion-duration="0")
 *     openIndex:   null,      // index (or array of indexes) open on load
 *     onOpen:      function (item, instance) {},
 *     onClose:     function (item, instance) {}
 *   });
 *
 * Per item:
 *   data-accordion-open        panel starts open
 *   data-accordion-disabled    trigger cannot be used (or put `disabled` on the button)
 *
 * Each instance: { el, items, open(t), close(t), toggle(t), openAll(), closeAll(),
 *                  isOpen(t), refresh(), destroy() }
 * `t` is an index, the item element, or a selector; openAll() only works when multiple is on.
 *
 * Events (bubble from the item, so the accordion or document can listen):
 *   'accordion:open', 'accordion:close' - detail: { accordion, item, index }
 */
import { isBrowser, merge, toArray, prefersReducedMotion, emitUncancelable, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  multiple: false,
  collapsible: true,
  duration: 260,
  openIndex: null,
  onOpen: null,
  onClose: null
};

var uid = 0;

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var multiAttr = el.getAttribute('data-accordion-multiple');
  var collapseAttr = el.getAttribute('data-accordion-collapsible');
  var durationAttr = el.getAttribute('data-accordion-duration');

  var multiple = multiAttr === null ? !!opts.multiple : multiAttr !== 'false';
  var collapsible = collapseAttr === null ? opts.collapsible !== false : collapseAttr !== 'false';
  var duration = durationAttr === null ? opts.duration : parseInt(durationAttr, 10);
  if (isNaN(duration) || duration < 0) duration = opts.duration;

  var group = 'accordion-' + (++uid);
  var items = [];

  /* ---- Item collection (a nested accordion keeps its own items) ---- */
  function collect() {
    /* A close still animating would otherwise hide its panel afterwards. */
    items.forEach(function (entry) { clearTimeout(entry.timer); });

    items = toArray(el.querySelectorAll('[data-accordion-item]')).filter(function (item) {
      return item.closest('[data-accordion]') === el;
    }).map(function (item, i) {
      var trigger = item.querySelector('[data-accordion-trigger]');
      var panel = item.querySelector('[data-accordion-panel]');
      if (!trigger || !panel) return null;
      if (trigger.closest('[data-accordion]') !== el || panel.closest('[data-accordion]') !== el) return null;

      if (!panel.id) panel.id = group + '-panel-' + (i + 1);
      if (!trigger.id) trigger.id = group + '-trigger-' + (i + 1);
      trigger.setAttribute('aria-controls', panel.id);
      panel.setAttribute('role', 'region');
      panel.setAttribute('aria-labelledby', trigger.id);
      if (trigger.tagName === 'BUTTON' && !trigger.getAttribute('type')) trigger.setAttribute('type', 'button');

      var disabled = item.hasAttribute('data-accordion-disabled') || !!trigger.disabled;
      item.classList.toggle('is-disabled', disabled);
      if (disabled && trigger.tagName === 'BUTTON') trigger.disabled = true;

      return {
        el: item,
        trigger: trigger,
        panel: panel,
        disabled: disabled,
        startOpen: item.hasAttribute('data-accordion-open'),
        timer: null,
        closing: false
      };
    }).filter(Boolean);
    api.items = items.map(function (entry) { return entry.el; });
  }

  /* ---- Lookup: index | element | selector ---- */
  function find(target) {
    if (target === null || target === undefined) return null;
    if (typeof target === 'number') return items[target] || null;
    var node = typeof target === 'string' ? el.querySelector(target) : target;
    if (!node) return null;
    for (var i = 0; i < items.length; i++) {
      if (items[i].el === node || items[i].el.contains(node)) return items[i];
    }
    return null;
  }

  function indexOf(entry) {
    return items.indexOf(entry);
  }

  /* A closing panel is not hidden until its animation ends, but it has
     already been closed, so `hidden` alone would call it open. */
  function shown(entry) {
    return !entry.panel.hidden && !entry.closing;
  }

  function isOpen(target) {
    var entry = find(target);
    return !!entry && shown(entry);
  }

  function emit(entry, name) {
    var detail = { accordion: api, item: entry.el, index: indexOf(entry) };
    emitUncancelable(entry.el, name, detail);
  }

  function setState(entry, open) {
    entry.el.classList.toggle('is-open', open);
    entry.trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  /* ---- Height animation ---- */
  function animate(entry, open, instant) {
    var panel = entry.panel;
    clearTimeout(entry.timer);
    entry.closing = false;

    if (instant || duration === 0 || prefersReducedMotion()) {
      panel.style.transitionDuration = '0ms';
      panel.hidden = !open;
      panel.style.height = '';
      panel.style.transitionDuration = '';
      return;
    }

    panel.style.transitionDuration = duration + 'ms';

    if (open) {
      /* Reopened while closing, it grows back from the height it has reached. */
      if (panel.hidden) {
        panel.hidden = false;
        panel.style.height = '0px';
        void panel.offsetHeight;                      // reflow, so the next height animates
      }
      panel.style.height = panel.scrollHeight + 'px';
      entry.timer = setTimeout(function () {
        panel.style.height = '';                      // back to auto: content may grow later
        panel.style.transitionDuration = '';
      }, duration);
    } else {
      entry.closing = true;
      panel.style.height = panel.scrollHeight + 'px';
      void panel.offsetHeight;
      panel.style.height = '0px';
      entry.timer = setTimeout(function () {
        entry.closing = false;
        panel.hidden = true;
        panel.style.height = '';
        panel.style.transitionDuration = '';
      }, duration);
    }
  }

  function open(target, instant) {
    var entry = find(target);
    if (!entry || entry.disabled || shown(entry)) return;

    if (!multiple) {
      items.forEach(function (other) {
        if (other !== entry && shown(other)) close(other.el, instant);
      });
    }
    animate(entry, true, instant);
    setState(entry, true);
    if (typeof opts.onOpen === 'function') opts.onOpen(entry.el, api);
    emit(entry, 'accordion:open');
  }

  function close(target, instant) {
    var entry = find(target);
    if (!entry || !shown(entry)) return;
    animate(entry, false, instant);
    setState(entry, false);
    if (typeof opts.onClose === 'function') opts.onClose(entry.el, api);
    emit(entry, 'accordion:close');
  }

  function toggle(target) {
    var entry = find(target);
    if (!entry || entry.disabled) return;
    if (shown(entry)) {
      if (!collapsible) return;                       // the open panel is locked open
      close(entry.el);
    } else {
      open(entry.el);
    }
  }

  function openAll() {
    if (!multiple) return;
    items.forEach(function (entry) { open(entry.el); });
  }

  function closeAll() {
    items.forEach(function (entry) { close(entry.el); });
  }

  /* ---- Events ---- */
  function onClick(e) {
    var trigger = e.target.closest('[data-accordion-trigger]');
    if (!trigger || !el.contains(trigger)) return;
    var entry = find(trigger);
    if (!entry || entry.trigger !== trigger) return;    // a nested accordion handles its own
    e.preventDefault();
    toggle(entry.el);
  }

  function enabledTriggers() {
    return items.filter(function (entry) { return !entry.disabled; })
                .map(function (entry) { return entry.trigger; });
  }

  function focusTrigger(index) {
    var list = enabledTriggers();
    if (!list.length) return;
    list[(index + list.length) % list.length].focus();
  }

  function onKeydown(e) {
    var trigger = e.target.closest('[data-accordion-trigger]');
    if (!trigger || !el.contains(trigger)) return;
    var entry = find(trigger);
    if (!entry || entry.trigger !== trigger) return;

    var list = enabledTriggers();
    var i = list.indexOf(trigger);
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); focusTrigger(i + 1); break;
      case 'ArrowUp':   e.preventDefault(); focusTrigger(i - 1); break;
      case 'Home':      e.preventDefault(); focusTrigger(0); break;
      case 'End':       e.preventDefault(); focusTrigger(-1); break;
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeydown);

  /* ---- Set up / re-read the markup ---- */
  function refresh() {
    collect();
    var openCount = 0;
    items.forEach(function (entry, i) {
      var shouldOpen = entry.startOpen;
      if (opts.openIndex !== null && opts.openIndex !== undefined) {
        if ([].concat(opts.openIndex).indexOf(i) !== -1) shouldOpen = true;
      }
      if (shouldOpen && entry.disabled) shouldOpen = false;
      if (shouldOpen && !multiple && openCount > 0) shouldOpen = false;   // single mode: first one wins
      if (shouldOpen) openCount++;
      setState(entry, shouldOpen);
      animate(entry, shouldOpen, true);
    });
  }

  function destroy() {
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKeydown);
    items.forEach(function (entry) {
      clearTimeout(entry.timer);
      entry.panel.style.height = '';
      entry.panel.style.transitionDuration = '';
    });
    byElement.delete(el);
  }

  var api = {
    el: el,
    items: [],
    open: open,
    close: close,
    toggle: toggle,
    openAll: openAll,
    closeAll: closeAll,
    isOpen: isOpen,
    refresh: refresh,
    destroy: destroy
  };

  refresh();
  byElement.set(el, api);
  return api;
}

function Accordion(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-accordion]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

function get(el) { return el ? byElement.get(el) || null : null; }

Accordion.create = create;
Accordion.get = get;

export { Accordion, create, get };
export default Accordion;
