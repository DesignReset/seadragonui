/*!
 * Draggable: an element you can pick up and put down anywhere
 *
 *   <div class="draggable" data-draggable tabindex="0"
 *        role="button" aria-roledescription="draggable">...</div>
 *
 *   import { Draggable } from 'seadragonui';
 *   Draggable();                         // every [data-draggable] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Draggable();</script>
 *
 * THE ELEMENT ITSELF MOVES. No clone, no ghost: a free-floating box that
 * leaves a copy of itself behind while a second copy follows the pointer is
 * describing a list, and this is not a list. Sortable is the one that needs
 * a ghost, because the thing it is dragging has to stay in the flow for the
 * gap to be measured against.
 *
 * IT MOVES BY TRANSLATION, not by top and left. Translating does not touch
 * layout, so nothing around the element reflows while it travels and a box
 * dragged across a page of text does not make the text move. The cost is
 * that the element's offsetLeft never changes -- position() reports the
 * translation, and that is the number to store if you are saving a layout.
 *
 * The offset is written to --dnd-x and --dnd-y rather than straight to a
 * style, because Resizable's north and west handles move a box too and the
 * two would otherwise fight over one property. dragdrop.css turns the pair
 * into a `translate`. See the note there.
 *
 * Options:
 *   Draggable({
 *     root:        document,
 *     handle:      null,    // a selector; the rest of the box is then inert
 *     axis:        null,    // 'x' or 'y' to lock to one
 *     grid:        null,    // [x, y] step in px
 *     containment: null,    // 'parent', a selector, or an element
 *     revert:      false,   // go home unless dropped on a zone that accepts
 *     step:        8,       // px per arrow press from the keyboard
 *     onDrop:      null     // function (instance, detail)
 *   });
 *
 * In the markup, per element, which is where something that differs from one
 * box to the next belongs:
 *   data-draggable-handle, data-draggable-axis, data-draggable-grid
 *   data-draggable-containment, data-draggable-revert
 *
 * Instance:
 *   { el, position(), moveTo(x, y), reset(), destroy() }
 *
 * Events, bubbling from the element:
 *   'draggable:start'  detail: { draggable }
 *   'draggable:move'   detail: { draggable, x, y }
 *   'draggable:end'    detail: { draggable, x, y, zone, cancelled, cause }
 *
 * And on the zone, when one accepted it:
 *   'dnd:drop'         detail: { source, zone, kind: 'draggable' }
 *
 * THE KEYBOARD IS NOT AN AFTERTHOUGHT HERE, it is the only way in for a good
 * number of people. Space or Enter picks the box up, the arrows move it a
 * step at a time, Enter puts it down and Escape puts it back. The step is
 * the grid where there is one, because a box that snaps to 16px under the
 * pointer and crawls 8px under the arrow keys is two different boxes.
 */
import {
  isBrowser, mergeDefined, toArray, emitUncancelable, flagUnlessFalse, pair, onReady
} from '../_base/dom.js';
import { DragCore } from './drag-core.js';

var DEFAULTS = {
  root: null,
  handle: null,
  axis: null,
  grid: null,
  containment: null,
  revert: false,
  step: 8,
  onDrop: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var core = DragCore;

  var opts = mergeDefined(DEFAULTS, options);
  opts.handle = el.getAttribute('data-draggable-handle') || opts.handle;
  opts.axis = el.getAttribute('data-draggable-axis') || opts.axis;
  opts.grid = pair(el.getAttribute('data-draggable-grid')) || opts.grid;
  opts.containment = el.getAttribute('data-draggable-containment') || opts.containment;
  opts.revert = flagUnlessFalse(el, 'data-draggable-revert', opts.revert);

  var api;
  var x = 0, y = 0;            // the current translation
  var base = { x: 0, y: 0 };   // where it was when this drag started
  var home = null;             // the untranslated rect, found per drag
  var bounds = null;
  var lifted = false;          // picked up from the keyboard
  var liftedFrom = null;
  var session = null;
  var settling = null;         // the timer that ends the trip home

  if (opts.handle) el.classList.add('draggable--handled');

  function container() {
    if (!opts.containment) return null;
    if (opts.containment === 'parent') return el.parentElement;
    if (typeof opts.containment === 'string') return document.querySelector(opts.containment);
    return opts.containment;
  }

  /* Worked out once per drag, not once per frame. The element's rect at
     translate zero plus the container's rect give a flat range for x and
     y, and clamping to a range is cheaper and steadier than re-measuring
     something that is moving. */
  function measure() {
    var r = el.getBoundingClientRect();
    home = { left: r.left - x, top: r.top - y, right: r.right - x, bottom: r.bottom - y };
    var box = container();
    if (!box) { bounds = null; return; }
    var c = box.getBoundingClientRect();
    var cs = window.getComputedStyle(box);
    var pad = {
      l: parseFloat(cs.paddingLeft) || 0, r: parseFloat(cs.paddingRight) || 0,
      t: parseFloat(cs.paddingTop) || 0, b: parseFloat(cs.paddingBottom) || 0
    };
    bounds = {
      minX: (c.left + pad.l) - home.left,
      maxX: (c.right - pad.r) - home.right,
      minY: (c.top + pad.t) - home.top,
      maxY: (c.bottom - pad.b) - home.bottom
    };
    /* A box bigger than what contains it has no legal position. Pinning it
       to the start beats letting min exceed max and sending it sideways. */
    if (bounds.minX > bounds.maxX) bounds.maxX = bounds.minX;
    if (bounds.minY > bounds.maxY) bounds.maxY = bounds.minY;
  }

  function constrain(nx, ny) {
    if (opts.axis === 'x') ny = base.y;
    if (opts.axis === 'y') nx = base.x;
    if (opts.grid) {
      nx = Math.round(nx / opts.grid[0]) * opts.grid[0];
      ny = Math.round(ny / opts.grid[1]) * opts.grid[1];
    }
    if (bounds) {
      nx = Math.min(bounds.maxX, Math.max(bounds.minX, nx));
      ny = Math.min(bounds.maxY, Math.max(bounds.minY, ny));
    }
    return [nx, ny];
  }

  function paint() {
    el.style.setProperty('--dnd-x', x + 'px');
    el.style.setProperty('--dnd-y', y + 'px');
  }

  function moveTo(nx, ny) {
    if (!home) measure();
    var c = constrain(nx, ny);
    x = c[0]; y = c[1];
    paint();
    return api;
  }

  // ---- drop targeting ----------------------------------------------------
  var over = null;

  function hover(px, py) {
    var zone = core.zoneAt(px, py);
    var payload = core.payload();
    if (zone === over) return;
    if (over) over.el.classList.remove('is-over', 'is-rejected');
    over = zone;
    if (!over) return;
    over.el.classList.add(core.accepts(over, payload) ? 'is-over' : 'is-rejected');
  }

  function land(cause) {
    var zone = over && core.accepts(over, core.payload()) ? over : null;
    if (over) over.el.classList.remove('is-over', 'is-rejected');
    over = null;

    if (zone) {
      emitUncancelable(zone.el, 'dnd:drop', { source: el, zone: zone.el, kind: 'draggable' });
      core.say('Dropped on ' + label(zone.el) + '.');
    } else if (opts.revert) {
      home_again();
      core.say('Returned to where it started.');
    }

    var detail = { draggable: api, x: x, y: y, zone: zone && zone.el, cancelled: false, cause: cause };
    if (opts.onDrop) opts.onDrop(api, detail);
    emitUncancelable(el, 'draggable:end', detail);
  }

  function label(node) {
    return (node.getAttribute('aria-label')
      || (node.querySelector('.dnd-column__head') || {}).textContent
      || node.id
      || 'the drop zone').trim();
  }

  function endTrip() { settling = null; el.style.transition = ''; }

  function home_again() {
    if (core.reduced()) { x = base.x; y = base.y; paint(); return; }
    el.style.transition = 'transform .18s ease';
    x = base.x; y = base.y;
    paint();
    if (settling) clearTimeout(settling);
    settling = window.setTimeout(endTrip, 200);
  }

  // ---- pointer -----------------------------------------------------------
  session = core.press(el, {
    handle: opts.handle,
    onStart: function (s) {
      base.x = x; base.y = y;
      measure();
      el.classList.add('is-dragging');
      core.open({ source: el, kind: 'draggable', group: el.getAttribute('data-dnd-group') });
      emitUncancelable(el, 'draggable:start', { draggable: api });
    },
    onMove: function (s) {
      moveTo(base.x + s.dx, base.y + s.dy);
      hover(s.x, s.y);
      emitUncancelable(el, 'draggable:move', { draggable: api, x: x, y: y });
    },
    onEnd: function (s) {
      el.classList.remove('is-dragging');
      if (s.cancelled) {
        if (over) over.el.classList.remove('is-over', 'is-rejected');
        over = null;
        x = base.x; y = base.y;
        paint();
        core.close();
        core.say('Cancelled.');
        emitUncancelable(el, 'draggable:end', { draggable: api, x: x, y: y, zone: null, cancelled: true, cause: 'escape' });
        return;
      }
      land('pointer');
      core.close();
    }
  });

  // ---- keyboard ----------------------------------------------------------
  var STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  function lift() {
    lifted = true;
    liftedFrom = { x: x, y: y };
    base.x = x; base.y = y;
    measure();
    el.classList.add('is-lifted');
    core.open({ source: el, kind: 'draggable', group: el.getAttribute('data-dnd-group') });
    emitUncancelable(el, 'draggable:start', { draggable: api });
    core.say('Picked up. Arrow keys to move, Enter to drop, Escape to cancel.');
  }

  function drop() {
    lifted = false;
    el.classList.remove('is-lifted');
    /* Where the box has got to, not where the pointer is: there is no
       pointer. The centre of the element is the honest stand-in. */
    var r = el.getBoundingClientRect();
    hover(r.left + r.width / 2, r.top + r.height / 2);
    land('keyboard');
    core.close();
  }

  function abandon() {
    lifted = false;
    el.classList.remove('is-lifted');
    x = liftedFrom.x; y = liftedFrom.y;
    paint();
    if (over) over.el.classList.remove('is-over', 'is-rejected');
    over = null;
    core.close();
    core.say('Cancelled.');
    emitUncancelable(el, 'draggable:end', { draggable: api, x: x, y: y, zone: null, cancelled: true, cause: 'escape' });
  }

  function key(e) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (lifted) drop(); else lift();
      return;
    }
    if (!lifted) return;
    if (e.key === 'Escape') { e.preventDefault(); abandon(); return; }
    var d = STEPS[e.key];
    if (!d) return;
    e.preventDefault();
    /* The grid, where there is one. A box that snaps to 16px under the
       pointer and crawls 8px under the arrows is two different boxes. */
    var sx = opts.grid ? opts.grid[0] : opts.step;
    var sy = opts.grid ? opts.grid[1] : opts.step;
    moveTo(x + d[0] * sx, y + d[1] * sy);
    var r = el.getBoundingClientRect();
    hover(r.left + r.width / 2, r.top + r.height / 2);
    emitUncancelable(el, 'draggable:move', { draggable: api, x: x, y: y });
  }

  el.addEventListener('keydown', key);

  api = {
    el: el,
    position: function () { return { x: x, y: y }; },
    moveTo: moveTo,
    reset: function () {
      x = 0; y = 0;
      el.style.removeProperty('--dnd-x');
      el.style.removeProperty('--dnd-y');
      return api;
    },
    destroy: function () {
      if (lifted) abandon();
      session.destroy();
      if (settling) { clearTimeout(settling); endTrip(); }
      el.removeEventListener('keydown', key);
      el.classList.remove('is-dragging', 'is-lifted', 'draggable--handled');
      byElement.delete(el);
      return null;
    }
  };

  byElement.set(el, api);
  return api;
}

function Draggable(options) {
  var opts = mergeDefined(DEFAULTS, options);
  var made = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-draggable]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) made.push(inst);
    });
  }

  onReady(init);

  return made;
}

function get(el) {
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var host = el.closest ? el.closest('[data-draggable]') : null;
  return (host && byElement.get(host)) || null;
}

Draggable.create = create;
Draggable.get = get;

export { Draggable, create, get };
export default Draggable;
