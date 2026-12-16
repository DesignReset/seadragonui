/*!
 * Sortable: a list you can reorder, and lists that trade items
 *
 *   <ul class="sortable" data-sortable data-sortable-group="tasks">
 *     <li class="sortable-item" tabindex="0">...</li>
 *   </ul>
 *
 *   import { Sortable } from 'seadragonui';
 *   Sortable();                         // every [data-sortable] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Sortable();</script>
 *
 * THE LIST REORDERS AS YOU DRAG, not when you let go. The item is moved in
 * the DOM the moment the pointer passes a neighbour's midpoint, so what you
 * are looking at while you drag is the result -- there is no guessing at
 * where it will land and no jump at the end. The faded card in the list IS
 * the gap; the solid one under the pointer is a clone.
 *
 * MIDPOINTS, NOT OVERLAP. The insertion point is decided by whether the
 * pointer has crossed the centre of a neighbour, which gives one unambiguous
 * answer per position and never flickers between two. Comparing overlapping
 * areas instead -- the obvious approach -- oscillates when two items are the
 * same size, because the moment the swap happens the overlap reverses.
 *
 * LISTS IN THE SAME GROUP TRADE ITEMS. data-sortable-group is the whole of
 * it: two lists with the same group accept each other's items and two
 * without it accept nobody's. A board is three of them side by side, which
 * is why there is no board component in this kit -- see the documentation
 * page.
 *
 * ONE DRAG AT A TIME, ON THE PAGE. The lift state is held here rather than
 * on a list, and it has to be: an item walked from one column to the next
 * with the arrow keys is being handled by a different list from the one it
 * was picked up in, and a per-list lift would be lost on the way across.
 *
 * Options:
 *   Sortable({
 *     root:    document,
 *     group:   null,    // lists sharing one may trade items
 *     handle:  null,    // a selector; the rest of the item is then inert
 *     accept:  null,    // a selector an incoming item must match
 *     item:    null,    // what counts as an item; children by default
 *     onSort:  null     // function (instance, detail)
 *   });
 *
 * In the markup: data-sortable-group, data-sortable-handle,
 * data-sortable-accept, data-sortable-item.
 *
 * Instance:
 *   { el, items(), indexOf(node), move(node, index), destroy() }
 *
 * Events, bubbling from the list the item ended in:
 *   'sortable:start'  detail: { item, from, oldIndex }
 *   'sortable:sort'   detail: { item, from, to, oldIndex, newIndex, cause }
 *   'sortable:cancel' detail: { item, from, oldIndex }
 *
 * KEYBOARD. Space or Enter on an item picks it up. Up and Down move it
 * within the list, Left and Right move it to the list before or after this
 * one in the same group -- which is what makes a board usable without a
 * pointer. Enter puts it down, Escape puts it back. Every move is announced
 * with the position and the list, because where the thing went is the only
 * thing a screen reader can usefully be told about a reordered list.
 */
import {
  isBrowser, mergeDefined, toArray, emitUncancelable, onReady
} from '../_base/dom.js';
import { DragCore } from './drag-core.js';

var DEFAULTS = {
  root: null,
  group: null,
  handle: null,
  accept: null,
  item: null,
  onSort: null
};

/* Every list on the page, so one can find the next in its group when an
   item is walked sideways from the keyboard. */
var lists = [];

/* The one drag in progress, pointer or keyboard, or null. Here rather than
   per list: see the note at the top. */
var lift = null;

/* True while something is being dragged. The child-list observers below
   rebind their items on every change, and a drag IS a change -- without
   this, moving an item out of its list would unbind the very session that
   was moving it and cancel the drag halfway across the board. */
var busy = false;

function rebindAll() {
  lists.forEach(function (l) { l.bind(); });
}

function markEmpty() {
  lists.forEach(function (l) {
    l.el.classList.toggle('is-empty', !l.api.items().length);
  });
}

/* Which way a list runs, which decides what "past the midpoint" means. A
   grid and a wrapped row need both axes; a column needs one, and using
   both there would let a sideways twitch reorder it. */
function axisOf(el) {
  var cs = window.getComputedStyle(el);
  if (cs.display === 'grid' || cs.display === 'inline-grid') return 'xy';
  if (cs.display === 'flex' || cs.display === 'inline-flex') {
    if (cs.flexDirection.indexOf('row') === 0) {
      return cs.flexWrap === 'nowrap' ? 'x' : 'xy';
    }
    return 'y';
  }
  return 'y';
}

/* What to call a list out loud. A board column's heading is the name
   people actually use for it; aria-label is the fallback. */
function label(list) {
  var column = list.closest ? list.closest('.dnd-column') : null;
  if (column) {
    var head = column.querySelector('.dnd-column__head');
    if (head) return (head.firstChild ? head.firstChild.textContent : head.textContent).trim();
  }
  return list.getAttribute('aria-label') || 'the list';
}

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var core = DragCore;

  var opts = mergeDefined(DEFAULTS, options);
  opts.group = el.getAttribute('data-sortable-group') || opts.group;
  opts.handle = el.getAttribute('data-sortable-handle') || opts.handle;
  opts.accept = el.getAttribute('data-sortable-accept') || opts.accept;
  opts.item = el.getAttribute('data-sortable-item') || opts.item;

  var api;
  var bound = [];
  var zone = core.addZone(el, { accept: opts.accept, group: opts.group });

  function items() {
    return toArray(el.children).filter(function (n) {
      if (n.nodeType !== 1) return false;
      if (!opts.item) return true;
      return n.matches(opts.item);
    });
  }

  /* The item the dragged one should go in front of, or null for last. */
  function before(x, y, moving) {
    var axis = axisOf(el);
    var row = items().filter(function (n) { return n !== moving; });

    if (axis === 'xy') {
      /* Nearest centre, then which side of it the pointer is on. A grid
         has no single running direction, so "the next one along" is
         whichever happens to be nearest. */
      var best = null, bestD = Infinity, after = false;
      row.forEach(function (n) {
        var r = n.getBoundingClientRect();
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (d >= bestD) return;
        bestD = d;
        best = n;
        after = Math.abs(y - cy) > r.height / 2 ? y > cy : x > cx;
      });
      if (!best) return null;
      return after ? best.nextElementSibling : best;
    }

    for (var i = 0; i < row.length; i++) {
      var r = row[i].getBoundingClientRect();
      var mid = axis === 'x' ? r.left + r.width / 2 : r.top + r.height / 2;
      if ((axis === 'x' ? x : y) < mid) return row[i];
    }
    return null;
  }

  // ---- the shared ending --------------------------------------------------
  function settle(d, cause) {
    var to = d.node.parentElement;
    var host = to && byElement.get(to);
    var row = host ? host.items() : [];
    var newIndex = row.indexOf(d.node);

    markEmpty();

    if (to === d.from && newIndex === d.oldIndex) core.say('Left where it was.');
    else if (to === d.from) core.say('Moved to position ' + (newIndex + 1) + ' of ' + row.length + '.');
    else core.say('Moved to ' + label(to) + ', position ' + (newIndex + 1) + ' of ' + row.length + '.');

    var detail = {
      item: d.node, from: d.from, to: to,
      oldIndex: d.oldIndex, newIndex: newIndex, cause: cause
    };
    if (opts.onSort) opts.onSort(api, detail);
    emitUncancelable(to, 'sortable:sort', detail);
  }

  function putBack(d) {
    d.from.insertBefore(d.node, d.nextAtStart);
    markEmpty();
    core.say('Cancelled.');
    emitUncancelable(d.from, 'sortable:cancel', { item: d.node, from: d.from, oldIndex: d.oldIndex });
  }

  // ---- pointer ------------------------------------------------------------
  function startDrag(node, s) {
    busy = true;
    lift = {
      node: node,
      from: el,
      oldIndex: items().indexOf(node),
      nextAtStart: node.nextElementSibling,
      ghost: core.ghost(node, s.x, s.y),
      keyboard: false,
      session: s
    };
    node.classList.add('is-dragging');
    core.open({ source: node, kind: 'sortable', group: opts.group });
    emitUncancelable(el, 'sortable:start', { item: node, from: el, oldIndex: lift.oldIndex });
  }

  function moveDrag(s) {
    if (!lift || !lift.ghost) return;
    lift.ghost.moveTo(s.x, s.y);

    /* Which list the pointer is in. zoneAt returns the deepest registered
       zone, so a list inside a column inside a board resolves to the list. */
    var z = core.zoneAt(s.x, s.y);
    if (!z || !core.accepts(z, core.payload())) return;
    var host = byElement.get(z.el);
    if (!host) return;

    var ref = host.insertionPoint(s.x, s.y, lift.node);
    if (ref === lift.node) return;
    if (z.el === lift.node.parentElement && ref === lift.node.nextElementSibling) return;

    z.el.insertBefore(lift.node, ref);
    markEmpty();
  }

  function endDrag(s) {
    if (!lift) return;
    var d = lift;
    lift = null;
    busy = false;

    d.ghost.remove();
    d.node.classList.remove('is-dragging');
    core.close();

    if (s.cancelled) putBack(d);
    else settle(d, 'pointer');

    rebindAll();
  }

  // ---- keyboard -----------------------------------------------------------
  function groupLists() {
    if (!opts.group) return [el];
    return lists.filter(function (l) { return l.group === opts.group; })
                .map(function (l) { return l.el; });
  }

  function keyLift(node) {
    busy = true;
    lift = {
      node: node,
      from: el,
      oldIndex: items().indexOf(node),
      nextAtStart: node.nextElementSibling,
      ghost: null,
      keyboard: true
    };
    node.classList.add('is-lifted');
    core.open({ source: node, kind: 'sortable', group: opts.group });
    emitUncancelable(el, 'sortable:start', { item: node, from: el, oldIndex: lift.oldIndex });
    core.say('Picked up, position ' + (lift.oldIndex + 1) + ' of ' + items().length
      + '. Arrow keys to move, Enter to drop, Escape to cancel.');
  }

  function keyStep(dir) {
    var node = lift.node;
    var host = node.parentElement;
    var row = byElement.get(host).items();
    var i = row.indexOf(node);
    var to = i + dir;
    if (to < 0 || to >= row.length) return;
    host.insertBefore(node, dir > 0 ? row[to].nextElementSibling : row[to]);
    core.say('Position ' + (to + 1) + ' of ' + row.length + '.');
  }

  function keySide(dir) {
    var node = lift.node;
    var group = groupLists();
    var here = group.indexOf(node.parentElement);
    var next = group[here + dir];
    if (!next) return;
    next.appendChild(node);
    markEmpty();
    var row = byElement.get(next).items();
    core.say(label(next) + ', position ' + row.length + ' of ' + row.length + '.');
    /* Focus follows the item, which is what hands the rest of this move to
       the list it has arrived in. */
    node.focus();
  }

  function keyDrop() {
    var d = lift;
    lift = null;
    busy = false;
    d.node.classList.remove('is-lifted');
    core.close();
    settle(d, 'keyboard');
    rebindAll();
    d.node.focus();
  }

  function keyAbandon() {
    var d = lift;
    lift = null;
    busy = false;
    d.node.classList.remove('is-lifted');
    putBack(d);
    core.close();
    rebindAll();
    d.node.focus();
  }

  /* The item this event came from, if it is one of ours. */
  function itemFrom(target) {
    var n = target;
    while (n && n.parentElement !== el) n = n.parentElement;
    return n && items().indexOf(n) > -1 ? n : null;
  }

  function onKey(e) {
    var node = itemFrom(e.target);
    if (!node) return;

    if (e.key === ' ' || e.key === 'Enter') {
      /* Not when the press is on something that does its own thing with a
         key: a button inside a card is still a button. */
      if (e.target !== node && e.target.closest('a[href], button, input, select, textarea')) return;
      e.preventDefault();
      if (lift && lift.node === node) keyDrop();
      else if (!lift) keyLift(node);
      return;
    }

    if (!lift || lift.node !== node) return;
    if (e.key === 'Escape') { e.preventDefault(); keyAbandon(); return; }

    var horizontal = axisOf(el) === 'x';
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      if (horizontal === (e.key === 'ArrowLeft')) keyStep(-1); else keySide(-1);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (horizontal === (e.key === 'ArrowRight')) keyStep(1); else keySide(1);
    }
  }

  el.addEventListener('keydown', onKey);

  // ---- binding the items --------------------------------------------------
  function bind() {
    if (busy) return;
    var live = items();
    bound = bound.filter(function (b) {
      if (live.indexOf(b.node) > -1) return true;
      b.session.destroy();
      return false;
    });
    live.forEach(function (node) {
      if (bound.some(function (b) { return b.node === node; })) return;
      if (opts.handle) node.classList.add('sortable-item--handled');
      bound.push({
        node: node,
        session: core.press(node, {
          handle: opts.handle,
          onStart: function (s) { startDrag(node, s); },
          onMove: moveDrag,
          onEnd: endDrag
        })
      });
    });
    el.classList.toggle('is-empty', !live.length);
  }

  /* A list whose items the page adds or removes keeps working without
     anyone having to say so. */
  var watch = new MutationObserver(function () { bind(); });
  watch.observe(el, { childList: true });

  api = {
    el: el,
    items: items,
    indexOf: function (node) { return items().indexOf(node); },
    move: function (node, index) {
      var row = items().filter(function (n) { return n !== node; });
      el.insertBefore(node, row[index] || null);
      bind();
      markEmpty();
      return api;
    },
    /* Asked by whichever list is running the drag when the pointer crosses
       into this one. */
    insertionPoint: before,
    destroy: function () {
      if (lift && lift.node && el.contains(lift.node)) {
        /* A pointer drag has a ghost and a live session to end as well. */
        if (lift.keyboard) keyAbandon();
        else lift.session.cancel();
      }
      watch.disconnect();
      zone.destroy();
      el.removeEventListener('keydown', onKey);
      bound.forEach(function (b) { b.session.destroy(); });
      bound = [];
      for (var i = 0; i < lists.length; i++) {
        if (lists[i].el === el) { lists.splice(i, 1); break; }
      }
      el.classList.remove('is-empty');
      byElement.delete(el);
      return null;
    }
  };

  byElement.set(el, api);
  lists.push({ el: el, api: api, group: opts.group, bind: bind });
  bind();
  return api;
}

function Sortable(options) {
  var opts = mergeDefined(DEFAULTS, options);
  var made = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-sortable]')).forEach(function (el) {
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
  var host = el.closest ? el.closest('[data-sortable]') : null;
  return (host && byElement.get(host)) || null;
}

Sortable.create = create;
Sortable.get = get;

export { Sortable, create, get };
export default Sortable;
