/*!
 * Selectable: pick one item, several, or a boxful
 *
 *   <ul class="selectable" data-selectable
 *       role="listbox" aria-multiselectable="true" aria-label="Files">
 *     <li class="selectable-item" role="option" aria-selected="false">...</li>
 *   </ul>
 *
 *   import { Selectable } from 'seadragonui';
 *   Selectable();                         // every [data-selectable] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Selectable();</script>
 *
 * THE MARKUP HAS TO BE A LISTBOX. role="listbox" with
 * aria-multiselectable="true" on the container and role="option" on the
 * items is not decoration here: aria-selected is only meaningful on an
 * option, and aria-selected is what this component is for. Written any other
 * way, a screen reader is told nothing at all about what is selected -- and
 * since the stylesheet colours the selection from that same attribute, the
 * thing you see and the thing that is announced cannot drift apart.
 *
 * THE LASSO IS A DRAG THAT STARTS IN THE GAPS. A press on an item is a
 * click; a press on the container between items draws a rubber band, and
 * everything the band touches is selected. That is why the gaps matter and
 * why a list packed edge to edge has nowhere to start one -- which is also
 * why the lasso is optional rather than assumed.
 *
 * INTERSECTION, NOT CONTAINMENT. An item counts as caught when the band
 * overlaps it at all, not when it is swallowed whole. Dragging a box that
 * has to completely contain a row means dragging past the end of it, and on
 * a long row that means dragging off the screen.
 *
 * Options:
 *   Selectable({
 *     root:     document,
 *     item:     null,   // what counts as an item; children by default
 *     lasso:    true,   // the rubber band
 *     multi:    true,   // false for one at a time, ctrl and shift ignored
 *     onChange: null    // function (instance, detail)
 *   });
 *
 * In the markup: data-selectable-item, data-selectable-lasso,
 * data-selectable-multi.
 *
 * Instance:
 *   { el, items(), selected(), select(nodes, add), toggle(node), all(),
 *     clear(), destroy() }
 *
 * Events, bubbling from the container:
 *   'selectable:change'  detail: { selected, added, removed, cause }
 *
 * KEYBOARD, which is the APG listbox pattern and nothing invented:
 *   Arrows        move, and select what you land on
 *   Ctrl + arrow  move without selecting
 *   Shift + arrow extend the selection from the anchor
 *   Space         toggle the one you are on
 *   Ctrl + A      everything
 *   Escape        nothing
 *
 * Up and Down move by a row rather than by one, worked out from where the
 * items actually sit -- so the same code walks a column, a wrapped row and a
 * grid, and none of them needs to be told which it is.
 */
import {
  isBrowser, mergeDefined, toArray, emitUncancelable, flagUnlessFalse, onReady
} from '../_base/dom.js';
import { DragCore } from './drag-core.js';

var DEFAULTS = {
  root: null,
  item: null,
  lasso: true,
  multi: true,
  onChange: null
};

function overlaps(a, b) {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var core = DragCore;

  var opts = mergeDefined(DEFAULTS, options);
  opts.item = el.getAttribute('data-selectable-item') || opts.item;
  opts.lasso = flagUnlessFalse(el, 'data-selectable-lasso', opts.lasso);
  opts.multi = flagUnlessFalse(el, 'data-selectable-multi', opts.multi);

  if (window.console && el.getAttribute('role') !== 'listbox') {
    console.warn('Selectable: this container is not role="listbox", so aria-selected on its '
      + 'items means nothing to a screen reader and the selection will be invisible to one. '
      + 'See the note at the top of selectable.js.', el);
  }

  var api;
  var anchor = null;   // where a shift-range is measured from
  var active = null;   // where the roving tabindex is
  var session = null;
  var band = null;

  function items() {
    return toArray(el.children).filter(function (n) {
      if (n.classList.contains('dnd-lasso')) return false;
      if (!opts.item) return n.nodeType === 1;
      return n.matches(opts.item);
    });
  }

  function isOn(node) { return node.getAttribute('aria-selected') === 'true'; }

  function selected() { return items().filter(isOn); }

  /* One place where the attribute changes, so the announcement, the
     colouring and the event can never be given three different answers. */
  function set(nodes, on) {
    var changed = [];
    nodes.forEach(function (n) {
      if (isOn(n) === on) return;
      n.setAttribute('aria-selected', on ? 'true' : 'false');
      changed.push(n);
    });
    return changed;
  }

  function change(added, removed, cause) {
    if (!added.length && !removed.length) return;
    var now = selected();
    var detail = { selected: now, added: added, removed: removed, cause: cause };
    if (opts.onChange) opts.onChange(api, detail);
    emitUncancelable(el, 'selectable:change', detail);
    core.say(now.length === 0 ? 'Nothing selected.'
      : now.length === 1 ? '1 item selected.'
      : now.length + ' items selected.');
  }

  function focusOn(node) {
    items().forEach(function (n) { n.tabIndex = n === node ? 0 : -1; });
    active = node;
    if (node) node.focus();
  }

  /* The roving tabindex has to exist before the first Tab, or the list is
     either unreachable or a run of n tab stops. */
  function seed() {
    var row = items();
    if (!row.length) return;
    var first = row.filter(isOn)[0] || row[0];
    row.forEach(function (n) {
      n.tabIndex = n === first ? 0 : -1;
      if (!n.hasAttribute('aria-selected')) n.setAttribute('aria-selected', 'false');
    });
    active = first;
  }

  seed();

  // ---- pointer ------------------------------------------------------------
  function onClick(e) {
    var row = items();
    var node = e.target.closest ? e.target.closest('[role="option"], .selectable-item') : null;
    if (node && row.indexOf(node) === -1) node = null;

    if (!node) {
      /* A click on the gaps clears, which is what every file manager does
         and the only way to get back to nothing with a pointer. The lasso
         handles its own press and never reaches here. */
      if (!opts.multi) return;
      change([], set(row, false), 'pointer');
      return;
    }

    focusOn(node);

    if (opts.multi && (e.ctrlKey || e.metaKey)) {
      var on = !isOn(node);
      var ch = set([node], on);
      anchor = node;
      change(on ? ch : [], on ? [] : ch, 'pointer');
      return;
    }

    if (opts.multi && e.shiftKey && anchor) {
      var a = row.indexOf(anchor), b = row.indexOf(node);
      var lo = Math.min(a, b), hi = Math.max(a, b);
      var want = row.slice(lo, hi + 1);
      var off = set(row.filter(function (n) { return want.indexOf(n) === -1; }), false);
      var add = set(want, true);
      change(add, off, 'pointer');
      return;
    }

    var cleared = set(row.filter(function (n) { return n !== node; }), false);
    var picked = set([node], true);
    anchor = node;
    change(picked, cleared, 'pointer');
  }

  el.addEventListener('click', onClick);

  // ---- the lasso ----------------------------------------------------------
  if (opts.lasso) {
    var startPoint = null;
    var before = [];   // kept selected THROUGH the drag (ctrl held)
    var was = [];      // what was selected before it, for added/removed

    session = core.press(el, {
      /* A press that lands on an item is that item's click, not a band --
         refused here rather than cancelled later, because a cancelled drag
         is still a drag and the click after it would be swallowed. */
      filter: function (node, e) {
        var hit = e.target.closest
          ? e.target.closest('[role="option"], .selectable-item') : null;
        return !(hit && el.contains(hit));
      },
      onStart: function (s) {
        var r = el.getBoundingClientRect();
        startPoint = { x: s.startX - r.left + el.scrollLeft, y: s.startY - r.top + el.scrollTop };
        /* Ctrl adds to what is already there; without it the band is the
           whole selection, so what was there goes. */
        was = selected();
        before = (s.event.ctrlKey || s.event.metaKey) ? was.slice() : [];
        if (!before.length) set(items(), false);

        band = document.createElement('div');
        band.className = 'dnd-lasso';
        band.setAttribute('aria-hidden', 'true');
        el.appendChild(band);
      },
      onMove: function (s) {
        if (!band) return;
        var r = el.getBoundingClientRect();
        var x = s.x - r.left + el.scrollLeft;
        var y = s.y - r.top + el.scrollTop;
        var left = Math.min(startPoint.x, x), top = Math.min(startPoint.y, y);
        var w = Math.abs(x - startPoint.x), h = Math.abs(y - startPoint.y);

        band.style.left = left + 'px';
        band.style.top = top + 'px';
        band.style.width = w + 'px';
        band.style.height = h + 'px';

        var bandBox = band.getBoundingClientRect();
        items().forEach(function (n) {
          var want = overlaps(bandBox, n.getBoundingClientRect()) || before.indexOf(n) > -1;
          n.setAttribute('aria-selected', want ? 'true' : 'false');
        });
      },
      onEnd: function (s) {
        if (band && band.parentNode) band.parentNode.removeChild(band);
        band = null;
        if (s.cancelled) {
          set(items(), false);
          set(was, true);
          core.say('Cancelled.');
          return;
        }
        var now = selected();
        var added = now.filter(function (n) { return was.indexOf(n) === -1; });
        var removed = was.filter(function (n) { return now.indexOf(n) === -1; });
        var detail = { selected: now, added: added, removed: removed, cause: 'lasso' };
        if (opts.onChange) opts.onChange(api, detail);
        emitUncancelable(el, 'selectable:change', detail);
        core.say(now.length === 0 ? 'Nothing selected.'
          : now.length === 1 ? '1 item selected.'
          : now.length + ' items selected.');
      }
    });
  }

  // ---- keyboard -----------------------------------------------------------
  /* How many items sit on one line, read off where they actually are. The
     same walk then works for a column, a wrapped row and a grid without
     any of them being told which it is. */
  function perRow(row) {
    if (row.length < 2) return 1;
    var top = row[0].getBoundingClientRect().top;
    var n = 1;
    while (n < row.length && Math.abs(row[n].getBoundingClientRect().top - top) < 2) n++;
    return n;
  }

  function onKey(e) {
    var row = items();
    if (!row.length) return;

    if (opts.multi && (e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) {
      e.preventDefault();
      change(set(row, true), [], 'keyboard');
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      change([], set(row, false), 'keyboard');
      return;
    }

    var here = row.indexOf(active) > -1 ? row.indexOf(active) : 0;

    if (e.key === ' ') {
      e.preventDefault();
      var node = row[here];
      if (!opts.multi) { change(set([node], true), set(row.filter(function (n) { return n !== node; }), false), 'keyboard'); return; }
      var on = !isOn(node);
      var ch = set([node], on);
      anchor = node;
      change(on ? ch : [], on ? [] : ch, 'keyboard');
      return;
    }

    var step = 0;
    var cols = perRow(row);
    if (e.key === 'ArrowRight') step = 1;
    else if (e.key === 'ArrowLeft') step = -1;
    else if (e.key === 'ArrowDown') step = cols;
    else if (e.key === 'ArrowUp') step = -cols;
    else if (e.key === 'Home') step = -here;
    else if (e.key === 'End') step = row.length - 1 - here;
    else return;

    e.preventDefault();
    var to = Math.max(0, Math.min(row.length - 1, here + step));
    var target = row[to];
    focusOn(target);

    /* Ctrl walks without picking anything up, which is the only way to
       reach an item you want to add to a selection without first wiping
       the selection by landing on it. */
    if (e.ctrlKey || e.metaKey) return;

    if (opts.multi && e.shiftKey) {
      if (!anchor) anchor = row[here];
      var a = row.indexOf(anchor);
      var lo = Math.min(a, to), hi = Math.max(a, to);
      var want = row.slice(lo, hi + 1);
      var off = set(row.filter(function (n) { return want.indexOf(n) === -1; }), false);
      change(set(want, true), off, 'keyboard');
      return;
    }

    anchor = target;
    change(set([target], true), set(row.filter(function (n) { return n !== target; }), false), 'keyboard');
  }

  el.addEventListener('keydown', onKey);

  /* Items the page adds should be reachable and should start unselected. */
  var watch = new MutationObserver(function () { seed(); });
  watch.observe(el, { childList: true });

  api = {
    el: el,
    items: items,
    selected: selected,
    select: function (nodes, add) {
      var want = toArray(nodes.length === undefined ? [nodes] : nodes);
      var off = add ? [] : set(items().filter(function (n) { return want.indexOf(n) === -1; }), false);
      change(set(want, true), off, 'api');
      return api;
    },
    toggle: function (node) {
      var on = !isOn(node);
      var ch = set([node], on);
      change(on ? ch : [], on ? [] : ch, 'api');
      return api;
    },
    all: function () { change(set(items(), true), [], 'api'); return api; },
    clear: function () { change([], set(items(), false), 'api'); return api; },
    destroy: function () {
      watch.disconnect();
      if (session) session.destroy();
      if (band && band.parentNode) band.parentNode.removeChild(band);
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKey);
      items().forEach(function (n) { n.removeAttribute('tabindex'); });
      byElement.delete(el);
      return null;
    }
  };

  byElement.set(el, api);
  return api;
}

function Selectable(options) {
  var opts = mergeDefined(DEFAULTS, options);
  var made = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-selectable]')).forEach(function (el) {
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
  var host = el.closest ? el.closest('[data-selectable]') : null;
  return (host && byElement.get(host)) || null;
}

Selectable.create = create;
Selectable.get = get;

export { Selectable, create, get };
export default Selectable;
