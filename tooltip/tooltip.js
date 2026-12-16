/*!
 * Tooltip: accessible description on hover and on focus
 *
 * Markup:
 *   <span class="tip" data-tip>
 *     <button class="btn btn-outline" type="button">Publish</button>
 *     <span class="tip-bubble" role="tooltip">
 *       Goes live straight away
 *       <span class="tip-arrow" aria-hidden="true"></span>
 *     </span>
 *   </span>
 *
 * Usage:
 *   import { Tooltip } from 'seadragonui';   // or 'seadragonui/tooltip'
 *   Tooltip();   // initialises every [data-tip] on the page
 *
 *   Script tag, no bundler. Floating UI places the floating element, and both
 *   of its files go above the bundle:
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.core.umd.min.js"></script>
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.dom.umd.min.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Tooltip();</script>
 *
 *   Tooltip.create(element, options);    // or initialise a single tooltip
 *   Tooltip.get(element);                // the instance, from the wrapper or inside it
 *   Tooltip.hideAll();
 *
 * Options (all optional, also settable per tooltip with data attributes):
 *   Tooltip({
 *     root:       document,  // where to look for [data-tip]
 *     placement:  'top',     // top | right | bottom | left, each with -start / -end
 *                            //   (data-tip-placement="right")
 *     offset:     8,         // gap from the trigger      (data-tip-offset="12")
 *     openDelay:  120,       // ms before it appears on hover
 *     closeDelay: 140,       // ms of grace to cross to the bubble
 *     onShow:     null,      // function (instance)
 *     onHide:     null,      // function (instance)
 *     FloatingUIDOM: null    // Floating UI itself, when it is not on window:
 *                            //   import * as FloatingUIDOM from '@floating-ui/dom'
 *   });
 *
 * Each instance: { el, trigger, bubble, show(), hide(), isOpen(), destroy() }
 * Events on the [data-tip] element: 'tip:show', 'tip:hide'
 *
 * WHAT THIS ADDS over the CSS, which already shows the bubble on hover and on
 * focus: the collision handling, through Anchor; Escape, which CSS cannot
 * hear; and the aria-describedby that ties the bubble to the trigger. It also
 * takes over the showing, and marks the wrapper [data-tip-ready] so the
 * CSS-only rules stand down — otherwise the grace period below would be
 * fighting :hover for the same element.
 *
 * THE THREE THINGS WCAG 1.4.13 ASKS FOR, and where each one is:
 *   dismissible  the Escape handler, which does not move the focus
 *   hoverable    closeDelay, plus the bubble being a DESCENDANT of the
 *                wrapper, so the pointer reaching it re-enters the wrapper
 *                and cancels the close
 *   persistent   there is no auto-hide timer in this file. Nothing closes a
 *                tooltip but Escape, the pointer leaving, or the focus moving
 *
 * ON TOUCH there is no hover, so pointer events whose pointerType is 'touch'
 * are ignored outright rather than opening a bubble that then has nothing to
 * close it. A tap that focuses the trigger still shows it, which is why the
 * trigger should be focusable — and why anything that MATTERS does not belong
 * in a tooltip in the first place.
 */
import { isBrowser, merge, toArray, emitAllowed, onReady } from '../_base/dom.js';
import { Anchor } from '../_base/_anchor/anchor.js';

var DEFAULTS = {
  root: null,
  placement: 'top',
  offset: 8,
  openDelay: 120,
  closeDelay: 140,
  onShow: null,
  onHide: null,
  FloatingUIDOM: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

var open = [];   // every instance currently showing
var uid = 0;

/* One document listener for the whole page rather than one per tooltip, and
   only while something is open. Escape must not move the focus: it closes
   what is on screen and leaves the trigger focused, which is what 1.4.13
   means by dismissible. */
function onDocKey(e) {
  if (e.key !== 'Escape' && e.key !== 'Esc') return;
  if (!open.length) return;
  /* Not stopped or prevented: a tooltip inside a modal must not swallow the
     Escape that closes the modal once the tooltip is already gone. */
  hideAll();
}

function watch(inst) {
  if (open.indexOf(inst) === -1) open.push(inst);
  if (open.length === 1) document.addEventListener('keydown', onDocKey, true);
}

function unwatch(inst) {
  var i = open.indexOf(inst);
  if (i > -1) open.splice(i, 1);
  if (!open.length) document.removeEventListener('keydown', onDocKey, true);
}

function hideAll() {
  open.slice().forEach(function (inst) { inst.hide(); });
}

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var bubble = el.querySelector('.tip-bubble, [role="tooltip"]');
  if (!bubble) return null;

  /* The trigger is whatever the wrapper holds that is not the bubble. An
     explicit [data-tip-trigger] wins, for a wrapper that holds more than
     one element. */
  var trigger = el.querySelector('[data-tip-trigger]');
  if (!trigger) {
    trigger = toArray(el.children).filter(function (c) { return c !== bubble; })[0];
  }
  if (!trigger) return null;

  var arrow = bubble.querySelector('.tip-arrow');
  var placement = el.getAttribute('data-tip-placement') || opts.placement;
  var offset = parseFloat(el.getAttribute('data-tip-offset'));
  if (!isFinite(offset)) offset = opts.offset;

  var openTimer = null;
  var closeTimer = null;
  var anchor = null;
  /* The anchor of a bubble that is on its way out. It holds the bubble, and
     its arrow, where they were while the fade runs -- see release() in
     anchor.js. Kept apart from `anchor` so that pointing at the trigger
     again mid-fade can end it rather than let it strip the new position. */
  var closing = null;
  var described = false;

  if (!bubble.id) bubble.id = 'tip-' + (++uid) + '-' + Math.random().toString(36).slice(2, 7);
  if (!bubble.getAttribute('role')) bubble.setAttribute('role', 'tooltip');

  /* DESCRIBED, not labelled. aria-describedby is appended to whatever the
     trigger already points at rather than replacing it, because a field can
     have a hint and a tooltip at once. A tooltip must never be the name:
     aria-labelledby here would leave the control nameless to anyone who
     cannot hover it. */
  var existing = trigger.getAttribute('aria-describedby');
  if (!existing) {
    trigger.setAttribute('aria-describedby', bubble.id);
    described = true;
  } else if ((' ' + existing + ' ').indexOf(' ' + bubble.id + ' ') === -1) {
    trigger.setAttribute('aria-describedby', existing + ' ' + bubble.id);
    described = true;
  }

  /* From here the CSS-only hover and focus rules stand down. */
  el.setAttribute('data-tip-ready', '');

  function isOpen() { return bubble.hasAttribute('data-tip-open'); }

  function clearTimers() {
    if (openTimer) { clearTimeout(openTimer); openTimer = null; }
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
  }

  function show() {
    clearTimers();
    if (isOpen()) return;
    if (!emitAllowed(el, 'tip:show', { tip: api })) return;

    /* Shown first, then placed: Anchor measures a box, and a box with
       visibility:hidden still has one — but the arrow's offsetWidth, which
       Anchor reads, is 0 until it is laid out. */
    bubble.setAttribute('data-tip-open', '');
    /* Shown again before the last hide had faded: end that one outright. */
    if (closing) { closing.destroy(); closing = null; }
    anchor = Anchor.attach(trigger, bubble, {
      placement: placement,
      offset: offset,
      arrow: arrow,
      FloatingUIDOM: opts.FloatingUIDOM
    });

    watch(api);
    if (typeof opts.onShow === 'function') opts.onShow(api);
  }

  function hide() {
    clearTimers();
    if (!isOpen()) return;
    if (!emitAllowed(el, 'tip:hide', { tip: api })) return;

    bubble.removeAttribute('data-tip-open');
    if (anchor) { anchor.release(); closing = anchor; anchor = null; }

    unwatch(api);
    if (typeof opts.onHide === 'function') opts.onHide(api);
  }

  function openSoon() {
    clearTimers();
    if (isOpen()) return;
    openTimer = setTimeout(show, opts.openDelay);
  }

  /* The grace period. Leaving the trigger starts it; arriving on the bubble
     cancels it, because the bubble is inside the wrapper and so re-enters
     it. Without this the pointer could never reach the bubble, since the
     gap between the two belongs to neither. */
  function closeSoon() {
    clearTimers();
    if (!isOpen()) return;
    closeTimer = setTimeout(hide, opts.closeDelay);
  }

  function onEnter(e) {
    /* No hover on a touchscreen, so a touch must not open a bubble that
       then has nothing to close it. */
    if (e.pointerType === 'touch') return;
    openSoon();
  }

  function onLeave(e) {
    if (e.pointerType === 'touch') return;
    closeSoon();
  }

  /* Focus shows it at once — a keyboard user has already arrived, so a
     delay would just be a stutter. */
  function onFocusIn() { clearTimers(); show(); }

  function onFocusOut(e) {
    /* Focus moving inside the wrapper, for instance to selectable text in
       the bubble, is not leaving. */
    if (e.relatedTarget && el.contains(e.relatedTarget)) return;
    hide();
  }

  /* A trigger that is removed or disabled while its bubble is up would
     leave the bubble pointing at nothing. */
  function onWindowBlur() { hide(); }

  el.addEventListener('pointerenter', onEnter);
  el.addEventListener('pointerleave', onLeave);
  el.addEventListener('focusin', onFocusIn);
  el.addEventListener('focusout', onFocusOut);
  window.addEventListener('blur', onWindowBlur);

  function destroy() {
    hide();
    /* A 'tip:hide' listener can refuse the hide. The tooltip is going away
       regardless, so what show() started is ended here. */
    if (isOpen()) {
      bubble.removeAttribute('data-tip-open');
      if (anchor) { anchor.destroy(); anchor = null; }
      unwatch(api);
    }
    /* hide() only released it; the bubble is going away with the plugin, so
       there is no fade left to protect. */
    if (closing) { closing.destroy(); closing = null; }
    el.removeEventListener('pointerenter', onEnter);
    el.removeEventListener('pointerleave', onLeave);
    el.removeEventListener('focusin', onFocusIn);
    el.removeEventListener('focusout', onFocusOut);
    window.removeEventListener('blur', onWindowBlur);
    el.removeAttribute('data-tip-ready');

    if (described) {
      var list = (trigger.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter(function (id) { return id && id !== bubble.id; });
      if (list.length) trigger.setAttribute('aria-describedby', list.join(' '));
      else trigger.removeAttribute('aria-describedby');
    }
    byElement.delete(el);
  }

  var api = {
    el: el,
    trigger: trigger,
    bubble: bubble,
    show: show,
    hide: hide,
    isOpen: isOpen,
    destroy: destroy
  };

  byElement.set(el, api);
  return api;
}

function Tooltip(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-tip]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

function get(el) {
  if (!el) return null;
  var wrap = byElement.has(el) ? el : (el.closest ? el.closest('[data-tip]') : null);
  return (wrap && byElement.get(wrap)) || null;
}

Tooltip.create = create;
Tooltip.get = get;
Tooltip.hideAll = hideAll;

export { Tooltip, create, get };
export default Tooltip;
