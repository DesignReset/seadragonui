/*!
 * Drag core: the pointer engine the five behaviours share
 *
 * Nothing here is a component. It is the part that every one of Draggable,
 * Droppable, Sortable, Resizable and Selectable would otherwise write for
 * itself: turning a press into a drag, carrying a ghost, finding the drop
 * zone under the pointer, scrolling the list when you reach its edge,
 * cancelling on Escape, and saying out loud what just happened.
 *
 * The five import it themselves, so there is nothing to load first. It is
 * exported for a sixth behaviour of your own:
 *
 *   import { DragCore } from 'seadragonui';
 *
 * or SeadragonUI.DragCore from the script-tag bundle.
 *
 * POINTER EVENTS, NOT THE HTML5 DRAG AND DROP API. The native API gives you
 * a drag image and cross-window drops for free, and then does not fire at
 * all on a touch browser -- every phone and tablet there is. It also hands
 * you a drag image you cannot style, a dragover that fires on a timer rather
 * than on movement, and a dataTransfer you cannot read until the drop. One
 * code path for mouse, touch and pen is worth writing the rest by hand.
 *
 * The one thing the native API still owns is files arriving from the
 * desktop, because a FileList cannot come from anywhere else. Droppable
 * handles that case separately and says so.
 *
 * WHAT A "SESSION" IS. One press, from pointerdown to pointerup. A session
 * is handed to your callbacks and carries where the pointer started, where
 * it is, and how far it has come:
 *
 *   DragCore.press(el, {
 *     handle:    '.drag-handle',   // what you may start the drag from
 *     filter:    function (el, e) { return true; },  // and what may not
 *     threshold: 4,                // px of movement before it counts
 *     onStart:   function (s) {},  // threshold passed
 *     onMove:    function (s) {},  // every frame the pointer moves
 *     onEnd:     function (s) {}   // up, cancel, or Escape
 *   });
 *
 *   s = { source, event, x, y, startX, startY, dx, dy, cancelled, cancel() }
 *
 * The threshold is why a draggable card is still clickable. Below it nothing
 * at all happens -- no class, no ghost, no callback -- so a press that turns
 * out to be a click was never a drag.
 *
 * And once it IS a drag, the click that the browser sends afterwards is
 * swallowed. Otherwise dragging a card that happens to be a link navigates
 * away the moment you let go, which is the oldest bug in this whole genre.
 *
 * WHY ZONES ARE REGISTERED RATHER THAN SEARCHED FOR. document.elementFromPoint
 * returns the topmost element, which during a drag is the ghost, and asking
 * it for the thing underneath means hiding the ghost, measuring, and showing
 * it again on every frame. Zones put themselves in a list when they are
 * created; the engine walks the list and compares rectangles. It is also the
 * only way to answer "which zones WOULD accept this?" at the moment the drag
 * starts, which is what lights them all up before you go looking.
 *
 * API
 *   DragCore.press(el, spec)        -> { destroy() }
 *   DragCore.ghost(el, x, y)        -> { node, moveTo(x, y), remove() }
 *   DragCore.addZone(el, spec)      -> { destroy() }, spec = { accept, group }
 *   DragCore.zoneAt(x, y)           -> the registered zone under a point
 *   DragCore.open(payload)          -> a drag has begun; light the zones
 *   DragCore.close()                -> it has ended; unlight them
 *   DragCore.payload()              -> what is being dragged, or null
 *   DragCore.scroller(el)           -> the nearest scrollable ancestor
 *   DragCore.say(text)              -> announce, politely, once
 *   DragCore.reduced()              -> prefers-reduced-motion
 */
import { mergeDefined, prefersReducedMotion } from '../_base/dom.js';

var DEFAULTS = {
  handle: null,
  threshold: 4,
  /* Scroll a list when the pointer comes within this of its edge. 48px is
     about a thumb's width, which is what you have to spare at the bottom
     of a phone screen. */
  edge: 48,
  speed: 16,
  autoScroll: true,
  /* Asked before anything happens, and a false means this press is not a
     drag at all -- no session, no threshold, no swallowed click. `handle`
     says where a drag MAY start; this says where it may not. */
  filter: null,
  onStart: null,
  onMove: null,
  onEnd: null
};

/* Things a press should not turn into a drag, because they do something of
   their own with a press. Only when they are INSIDE the draggable: see
   startable() for why the element itself is exempt. */
var INTERACTIVE = 'a[href], button, input, select, textarea, label, summary, [contenteditable=""], [contenteditable="true"]';

// ---- the shared live region ----------------------------------------------
/* One per document, not one per list. A page with four sortable columns
   does not need four live regions, and four of them is four chances for two
   to speak at once.

   role="status" rather than an alert: a move is news, not an emergency, and
   polite means it waits for the reader to finish the word they are on. */
var announcer = null;

function say(text) {
  if (!announcer) {
    announcer = document.createElement('p');
    announcer.className = 'sr-only';
    announcer.setAttribute('role', 'status');
    document.body.appendChild(announcer);
  }
  /* Same string twice in a row is not re-announced by most screen readers,
     and "moved to position 3" after another "moved to position 3" is a real
     thing to want to hear. The zero-width space makes it a new string
     without making it a different sentence. */
  if (announcer.textContent === text) text += '​';
  announcer.textContent = text;
}

// ---- scrolling -----------------------------------------------------------
function scrollable(el) {
  if (!el || el === document.documentElement) return null;
  var cs = window.getComputedStyle(el);
  var over = cs.overflowX + cs.overflowY;
  if (!/auto|scroll|overlay/.test(over)) return null;
  if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) return el;
  return null;
}

function scroller(el) {
  for (var n = el && el.parentElement; n; n = n.parentElement) {
    var s = scrollable(n);
    if (s) return s;
  }
  return null;
}

/* One step of edge scrolling, run from the drag's own frame loop rather
   than from a timer of its own: a list that scrolls while the pointer is
   still has stopped following the pointer. */
function edgeScroll(box, x, y, edge, speed) {
  if (!box) return;
  var r = box.getBoundingClientRect();
  var dx = 0, dy = 0;
  if (box.scrollHeight > box.clientHeight + 1) {
    if (y < r.top + edge) dy = -speed * Math.min(1, (r.top + edge - y) / edge);
    else if (y > r.bottom - edge) dy = speed * Math.min(1, (y - (r.bottom - edge)) / edge);
  }
  if (box.scrollWidth > box.clientWidth + 1) {
    if (x < r.left + edge) dx = -speed * Math.min(1, (r.left + edge - x) / edge);
    else if (x > r.right - edge) dx = speed * Math.min(1, (x - (r.right - edge)) / edge);
  }
  if (dx || dy) box.scrollBy(dx, dy);
}

/* The window itself, for a drag that reaches the top or bottom of the
   screen rather than of a list. */
function pageScroll(x, y, edge, speed) {
  var h = window.innerHeight, w = window.innerWidth;
  var dy = 0, dx = 0;
  if (y < edge) dy = -speed * Math.min(1, (edge - y) / edge);
  else if (y > h - edge) dy = speed * Math.min(1, (y - (h - edge)) / edge);
  if (x < edge) dx = -speed * Math.min(1, (edge - x) / edge);
  else if (x > w - edge) dx = speed * Math.min(1, (x - (w - edge)) / edge);
  if (dx || dy) window.scrollBy(dx, dy);
}

// ---- the ghost -----------------------------------------------------------
/* A clone, not the element. The element has to stay where it is: a sortable
   list needs something to measure the gap against, and a cancelled drag
   needs somewhere to put it back. The clone is fixed to the viewport, so it
   is unaffected by anything scrolling underneath it.

   Width and height are copied as pixels because the clone is leaving the
   layout that gave it its size -- a card that is 100% of a column becomes
   100% of the body the moment it is appended anywhere else. */
function ghost(el, x, y) {
  var r = el.getBoundingClientRect();
  var node = el.cloneNode(true);

  node.removeAttribute('id');
  node.classList.add('dnd-ghost', 'dnd-ghost--tilt');
  node.classList.remove('is-dragging', 'is-lifted');
  node.setAttribute('aria-hidden', 'true');
  /* A clone of a card with a button in it is a second button with the same
     label. Nothing in a ghost should be reachable or readable. */
  node.setAttribute('inert', '');
  node.style.width = r.width + 'px';
  node.style.height = r.height + 'px';

  var offX = x - r.left;
  var offY = y - r.top;

  function moveTo(px, py) {
    node.style.transform = 'translate3d(' + (px - offX) + 'px,' + (py - offY) + 'px,0)';
  }

  moveTo(x, y);
  document.body.appendChild(node);

  return {
    node: node,
    moveTo: moveTo,
    remove: function () { if (node.parentNode) node.parentNode.removeChild(node); }
  };
}

// ---- zones ---------------------------------------------------------------
var zones = [];
var current = null;   // what is being dragged, while something is

function addZone(el, spec) {
  var entry = { el: el, accept: (spec || {}).accept || null, group: (spec || {}).group || null };
  zones.push(entry);
  return {
    entry: entry,
    destroy: function () {
      var i = zones.indexOf(entry);
      if (i > -1) zones.splice(i, 1);
    }
  };
}

/* Does this zone take what is being dragged? A string is a selector the
   dragged element has to match, a function is asked, and nothing at all
   means everything. Groups are checked first and are how a board keeps its
   cards out of the sidebar. */
function accepts(entry, payload) {
  if (!payload) return false;
  if (entry.group || payload.group) {
    if (entry.group !== payload.group) return false;
  }
  if (!entry.accept) return true;
  if (typeof entry.accept === 'function') return !!entry.accept(payload.source, payload);
  return !!(payload.source && payload.source.matches && payload.source.matches(entry.accept));
}

/* The deepest zone whose rectangle contains the point. Deepest, not first:
   zones nest -- a column inside a board -- and the inner one is the answer.
   Rectangles rather than elementFromPoint, because the topmost element
   under the pointer during a drag is the ghost. */
function zoneAt(x, y) {
  var best = null, bestDepth = -1;
  for (var i = 0; i < zones.length; i++) {
    var z = zones[i];
    if (!z.el.isConnected) continue;
    var r = z.el.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    var depth = 0;
    for (var n = z.el; n; n = n.parentElement) depth++;
    if (depth > bestDepth) { best = z; bestDepth = depth; }
  }
  return best;
}

/* Light every zone that would take this. The answer to "where can this go?"
   given once, at the start, rather than one zone at a time by hovering --
   and the only affordance a keyboard user has, since they cannot hover. */
function open(payload) {
  current = payload;
  document.documentElement.classList.add('dnd-dragging-on');
  for (var i = 0; i < zones.length; i++) {
    if (accepts(zones[i], payload)) zones[i].el.classList.add('is-active');
  }
}

function close() {
  current = null;
  document.documentElement.classList.remove('dnd-dragging-on');
  for (var i = 0; i < zones.length; i++) {
    zones[i].el.classList.remove('is-active', 'is-over', 'is-rejected');
  }
}

// ---- press ---------------------------------------------------------------
/* Whether this press may start a drag. The handle, if there is one, has the
   last word in both directions: a press outside it never starts, and a
   press on it always does, even on a button -- putting a handle on a button
   is the author saying they meant it. */
function startable(el, e, handle, filter) {
  if (e.button !== undefined && e.button !== 0) return false;
  if (!e.isPrimary) return false;
  if (filter && !filter(el, e)) return false;
  var t = e.target;
  if (handle) {
    var h = t.closest ? t.closest(handle) : null;
    return !!(h && el.contains(h));
  }
  /* hit !== el matters: contains() counts the element itself, and a resize
     handle IS a button. A control INSIDE the draggable is the conflict
     this guard is for; asking to drag a control is the author saying they
     meant it. */
  var hit = t.closest ? t.closest(INTERACTIVE) : null;
  return !(hit && hit !== el && el.contains(hit));
}

function press(el, spec) {
  var opts = mergeDefined(DEFAULTS, spec);
  var s = null;          // the live session, or null
  var frame = null;
  var box = null;        // the scrollable ancestor, found once per drag

  function down(e) {
    if (s || !startable(el, e, opts.handle, opts.filter)) return;

    s = {
      source: el,
      event: e,
      pointerId: e.pointerId,
      startX: e.clientX, startY: e.clientY,
      x: e.clientX, y: e.clientY,
      dx: 0, dy: 0,
      started: false,
      cancelled: false,
      cancel: function () { finish(true); }
    };

    try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
    /* On the document, not on the element. Pointer capture is released the
       moment the captured element leaves the document, and moving a node
       with insertBefore removes it before it re-inserts it -- so the first
       reorder of a sortable drag silently drops the capture and every
       pointermove and pointerup after it goes to whatever is under the
       pointer instead. The drag then never ends: the ghost stays on screen
       and the item stays is-dragging. Captured or not, the events still
       bubble to the document, so this binding holds either way. */
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', cancelled);
    document.addEventListener('keydown', key, true);
  }

  function begin() {
    s.started = true;
    box = opts.autoScroll ? scroller(el) : null;
    if (opts.onStart) opts.onStart(s);
    /* The loop runs while the drag does, not while the pointer moves: a
       pointer held still at the edge of a list should keep scrolling it. */
    if (opts.autoScroll) frame = window.requestAnimationFrame(tick);
  }

  function tick() {
    if (!s || !s.started) return;
    edgeScroll(box, s.x, s.y, opts.edge, opts.speed);
    if (!box) pageScroll(s.x, s.y, opts.edge, opts.speed);
    frame = window.requestAnimationFrame(tick);
  }

  function move(e) {
    if (!s || e.pointerId !== s.pointerId) return;
    s.event = e;
    s.x = e.clientX;
    s.y = e.clientY;
    s.dx = s.x - s.startX;
    s.dy = s.y - s.startY;

    if (!s.started) {
      if (Math.abs(s.dx) + Math.abs(s.dy) <= opts.threshold) return;
      begin();
    }
    /* Only once it is a drag. Before the threshold this is still a press,
       and a press that scrolls the page is how a touch screen works. */
    if (e.cancelable) e.preventDefault();
    if (opts.onMove) opts.onMove(s);
  }

  function up(e) {
    if (!s || e.pointerId !== s.pointerId) return;
    finish(false);
  }

  function cancelled(e) {
    if (!s || e.pointerId !== s.pointerId) return;
    finish(true);
  }

  function key(e) {
    if (s && s.started && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finish(true);
    }
  }

  function finish(wasCancelled) {
    if (!s) return;
    var done = s;
    var moved = s.started;

    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', cancelled);
    document.removeEventListener('keydown', key, true);
    try { el.releasePointerCapture(done.pointerId); } catch (err) { /* already gone */ }
    if (frame) { window.cancelAnimationFrame(frame); frame = null; }

    s = null;
    done.cancelled = !!wasCancelled;
    if (moved && opts.onEnd) opts.onEnd(done);

    /* The browser sends a click after the pointerup, and a card that is
       also a link would follow it. Swallowed once, in the capture phase, so
       nothing downstream ever sees it -- and only after a real drag, so an
       ordinary click still works. */
    if (moved) {
      document.addEventListener('click', swallow, true);
      window.setTimeout(function () {
        document.removeEventListener('click', swallow, true);
      }, 0);
    }
  }

  function swallow(e) {
    e.preventDefault();
    e.stopPropagation();
    document.removeEventListener('click', swallow, true);
  }

  el.addEventListener('pointerdown', down);

  return {
    destroy: function () {
      if (s) finish(true);
      el.removeEventListener('pointerdown', down);
    }
  };
}

var DragCore = {
  press: press,
  ghost: ghost,
  addZone: addZone,
  zoneAt: zoneAt,
  accepts: accepts,
  open: open,
  close: close,
  payload: function () { return current; },
  scroller: scroller,
  say: say,
  reduced: prefersReducedMotion,
  merge: mergeDefined,
  version: 1
};

export { DragCore };
export default DragCore;
