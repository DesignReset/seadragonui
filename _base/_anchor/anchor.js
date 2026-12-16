/*!
 * Anchor: the kit's one wrapper around Floating UI
 *
 * This file exists so that exactly one file in the kit knows Floating UI is
 * there. Tooltip, Popover and Dropdown call Anchor; none of them imports,
 * names or depends on a Floating UI API, so the day this is replaced by CSS
 * anchor positioning (anchor-name / position-area, now in all three engines
 * but too new to lean on) only this file changes.
 *
 * WHY A LIBRARY AT ALL, in a kit with no other runtime dependency: the hard
 * part of placing a floating element is not choosing above or below. It is
 * clipping ancestors, nested scroll containers, transformed containing blocks,
 * and keeping the position true while the page resizes and every scrollable
 * ancestor scrolls. The kit had that bug before this file existed --
 * dropdown.css positioned the menu at `top: calc(100% + 8px)` with no
 * collision handling at all, so a dropdown near the right edge ran off it and
 * one inside .table-wrap was clipped by the scroller. Writing a second
 * positioner by hand would have given the kit two versions of that in
 * different shapes; instead Dropdown now calls this, and is the third
 * component to. 8.8 KB gzipped is cheaper than owning it.
 * See vendor/floating-ui/README.md.
 *
 * Used by: tooltip/tooltip.js, pop/pop.js, dropdown/dropdown.js,
 * combo/combo.js, search/search.js. All of them keep a plain-CSS placement of
 * their own and carry on with it when attach() returns null, so a page without
 * Floating UI still gets a working component in a sensible place.
 *
 * Usage:
 *   import { Anchor } from 'seadragonui';
 *   import * as FloatingUIDOM from '@floating-ui/dom';
 *   Anchor.defaults.FloatingUIDOM = FloatingUIDOM;   // once, for every component
 *
 *   Script tag, no bundler. Floating UI is found on window by itself:
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.core.umd.min.js"></script>
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.dom.umd.min.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *
 *   var a = Anchor.attach(button, bubble, { placement: 'top', arrow: arrowEl });
 *   a.update();     // recompute once, by hand
 *   a.release();    // stop following, but hold the position through the close
 *   a.destroy();    // stop following, and put back what the CSS said
 *
 * RELEASE IS WHAT A CLOSING ELEMENT WANTS, and the difference matters more
 * than it looks. destroy() puts back the style attribute the markup had, which
 * takes `position` and the computed offsets off the element -- and the CSS
 * underneath places it somewhere else entirely. For a panel in the top layer
 * that somewhere is the middle of the viewport, so destroying it the moment it
 * is told to close means it jumps there first and only then fades, from a
 * place it was never open in. release() stops following immediately but leaves
 * the position standing, waits out the element's own transition, and destroys
 * it once there is nothing left to see. With no transition the two are the
 * same call. Both are safe to call twice, and destroy() cancels a pending
 * release -- which is what a caller should do before attaching again, since an
 * old release firing after a new attach would strip the new position.
 *
 * Options:
 *   placement  'top'      any Floating UI placement: top|right|bottom|left,
 *                         each with an optional -start / -end
 *   offset     8          gap between the reference and the floating element
 *   flip       true       swap to the opposite side when there is no room
 *   shift      8          slide along the side to stay in view; the number is
 *                         the padding kept from the edge. false to disable
 *   arrow      null       the arrow element, positioned against the reference
 *   arrowPad   6          keeps the arrow off the floating element's corners
 *   strategy   'fixed'    'fixed' | 'absolute'
 *   hide       true       mark the element when the reference is scrolled out
 *                         of view, so it does not float on its own
 *   FloatingUIDOM  null   Floating UI itself; window.FloatingUIDOM when not given
 *
 * WHY 'fixed' IS THE DEFAULT: `absolute` resolves against the offset parent,
 * which is whatever happens to be positioned, clipping or transformed above
 * the element -- the thing we are trying to escape. `fixed` resolves against
 * the viewport, so a tooltip on a truncated cell inside .table-wrap is not
 * clipped by the scroller, and autoUpdate keeps up as that scroller moves.
 *
 * Returns null, with one console warning, when Floating UI is missing -- so a
 * page that forgets it gets a floating element in the place its own
 * CSS puts it, which can be clipped, never one stuck at the corner of the
 * screen.
 */
import { isBrowser, merge } from '../dom.js';

var DEFAULTS = {
  placement: 'top',
  offset: 8,
  flip: true,
  shift: 8,
  arrow: null,
  arrowPad: 6,
  strategy: 'fixed',
  hide: true,
  FloatingUIDOM: null
};

/* The side the arrow has to stick out of is the one facing the reference,
   which is the opposite of the resolved placement's side. */
var OPPOSITE = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' };

var warned = false;

/* Looked up when something is placed, not on import: it is an optional
   install, and on a script-tag page its file may load after this one. */
function lib(given) {
  var f = given || DEFAULTS.FloatingUIDOM || (isBrowser && window.FloatingUIDOM);
  return f && typeof f.computePosition === 'function' ? f : null;
}

/* How long the element's own transition still has to run, in ms. Read off
   the computed style rather than hard-coded here, so a component that
   changes its timing -- or a reduced-motion rule that removes it, which
   makes this 0 -- needs no second edit. transition-duration and
   transition-delay are parallel lists, one entry per property, and the
   element is gone only once the slowest of them is. */
function ms(v) {
  v = (v || '').trim();
  if (!v) return 0;
  var n = parseFloat(v);
  if (!isFinite(n)) return 0;
  return v.slice(-2) === 'ms' ? n : n * 1000;
}

function exitMs(node) {
  var cs = window.getComputedStyle(node);
  var durations = (cs.transitionDuration || '').split(',');
  var delays = (cs.transitionDelay || '').split(',');
  var longest = 0;
  for (var i = 0; i < durations.length; i++) {
    var total = ms(durations[i]) + ms(delays[i] === undefined ? delays[0] : delays[i]);
    if (total > longest) longest = total;
  }
  return longest;
}

function available() { return !!lib(); }

function warn() {
  if (warned) return;
  warned = true;
  console.warn(
    'Anchor: Floating UI is not loaded, so floating elements keep the placement ' +
    'their CSS gives them -- correct in the common case, but not flipped, shifted ' +
    'or lifted out of a scrolling ancestor. With a bundler: npm i @floating-ui/dom, then ' +
    'Anchor.defaults.FloatingUIDOM = FloatingUIDOM. With script tags, load in this order: ' +
    'vendor/floating-ui/floating-ui.core.umd.min.js, then ' +
    'vendor/floating-ui/floating-ui.dom.umd.min.js.'
  );
}

function attach(reference, floating, options) {
  if (!isBrowser || !reference || !floating) return null;

  var opts = merge(DEFAULTS, options);
  var f = lib(opts.FloatingUIDOM);
  if (!f) { warn(); return null; }

  var arrowEl = opts.arrow || null;
  var stop = null;
  var releaseTimer = null;
  var gone = false;

  /* Floating UI measures an element it can already see, and writes the
     result into left/top. So the element starts at 0,0 in the chosen
     strategy, and anything the CSS used to place it -- inset, the centring
     translate -- is taken out of the way. `transform` is deliberately left
     alone: that is where the entry animation lives, which is also why the
     CSS centres with the `translate` property rather than with a transform.

     width:max-content stops a long bubble from being wrapped to whatever
     width the offset parent happened to give it before it was measured. */
  var hadStyle = floating.getAttribute('style');

  function take() {
    floating.style.position = opts.strategy;
    floating.style.inset = 'auto';
    floating.style.left = '0';
    floating.style.top = '0';
    floating.style.translate = 'none';
    floating.style.width = 'max-content';
  }

  function middleware() {
    var pad = opts.shift === false ? 0 : opts.shift;
    var m = [f.offset(opts.offset)];
    if (opts.flip) m.push(f.flip({ padding: pad }));
    if (opts.shift !== false) m.push(f.shift({ padding: pad }));
    /* arrow() has to run after flip and shift, because it measures against
       the placement those two settled on. */
    if (arrowEl) m.push(f.arrow({ element: arrowEl, padding: opts.arrowPad }));
    if (opts.hide) m.push(f.hide());
    return m;
  }

  function place(pos) {
    /* Positions arrive a moment late. After destroy() the element has its own
       styles back, and a late answer must not write over them. */
    if (gone) return;
    floating.style.left = Math.round(pos.x) + 'px';
    floating.style.top = Math.round(pos.y) + 'px';

    /* The placement that was actually used, not the one that was asked
       for. The CSS reads this to orient the arrow and to pick the side the
       element animates in from, which is why it is a data attribute rather
       than a class: one attribute, four values, and the selectors stay
       [data-placement^="top"]. */
    floating.setAttribute('data-placement', pos.placement);

    if (arrowEl && pos.middlewareData.arrow) {
      var a = pos.middlewareData.arrow;
      var side = pos.placement.split('-')[0];
      var out = OPPOSITE[side];
      /* Half the arrow sticks out past the edge. offsetWidth is measured
         rather than assumed, so the CSS keeps control of the size. */
      var half = -Math.round(arrowEl.offsetWidth / 2);

      arrowEl.style.left = a.x != null ? Math.round(a.x) + 'px' : '';
      arrowEl.style.top = a.y != null ? Math.round(a.y) + 'px' : '';
      arrowEl.style.right = '';
      arrowEl.style.bottom = '';
      arrowEl.style[out] = half + 'px';
    }

    /* The reference has been scrolled out of its own clipping ancestor. A
       fixed element would otherwise hang in the middle of the page pointing
       at nothing, so it is marked -- and the CSS hides it with visibility,
       not display, so it stays measurable for the next update. */
    if (opts.hide && pos.middlewareData.hide) {
      if (pos.middlewareData.hide.referenceHidden) {
        floating.setAttribute('data-anchor-hidden', '');
      } else {
        floating.removeAttribute('data-anchor-hidden');
      }
    }
  }

  function update() {
    if (!reference.isConnected || !floating.isConnected) return;
    f.computePosition(reference, floating, {
      placement: opts.placement,
      strategy: opts.strategy,
      middleware: middleware()
    }).then(place);
  }

  take();
  update();

  /* autoUpdate is the reason this is a library and not forty lines: it
     watches the element and the reference for resizes, every scrollable
     ancestor for scrolls, and the layout for shifts. */
  stop = f.autoUpdate(reference, floating, update);

  function destroy() {
    if (gone) return;
    gone = true;
    if (releaseTimer) { clearTimeout(releaseTimer); releaseTimer = null; }
    if (stop) { stop(); stop = null; }
    floating.removeAttribute('data-placement');
    floating.removeAttribute('data-anchor-hidden');
    /* Put the element back exactly as the markup had it, so the CSS
       placement takes over again and a re-attach starts clean. */
    if (hadStyle === null) floating.removeAttribute('style');
    else floating.setAttribute('style', hadStyle);
    if (arrowEl) arrowEl.removeAttribute('style');
  }

  /* Stop following now, hand the styles back once the element has finished
     closing. Measured before anything is touched, because a component that
     hides with `display` would otherwise be asked how long a transition on
     a display:none element lasts. */
  function release() {
    if (gone || releaseTimer) return;
    if (stop) { stop(); stop = null; }
    var wait = exitMs(floating);
    /* A little past the end: a transition that is still on its last frame
       has not visually finished, and the margin is cheaper than the jump. */
    if (wait > 0) releaseTimer = setTimeout(destroy, wait + 20);
    else destroy();
  }

  return {
    reference: reference,
    floating: floating,
    update: update,
    release: release,
    destroy: destroy
  };
}

var Anchor = { attach: attach, available: available, defaults: DEFAULTS };

export { Anchor };
export default Anchor;
