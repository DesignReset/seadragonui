/*!
 * Transfer: two listboxes and the controls that move rows between them
 *
 * Markup — see transfer.css for the full shape:
 *   <div class="transfer" data-transfer data-transfer-name="members">
 *     <div class="transfer-panel" data-transfer-panel="source">
 *       <div class="transfer-head">
 *         <span class="transfer-title">Available</span>
 *         <span class="transfer-count" data-transfer-count></span>
 *       </div>
 *       <div class="transfer-tools">
 *         <input type="search" class="input transfer-filter" data-transfer-filter
 *                aria-label="Filter available people">
 *       </div>
 *       <ul class="transfer-list" data-transfer-list>
 *         <li class="transfer-item" data-value="ada">Ada Lovelace</li>
 *       </ul>
 *     </div>
 *     <div class="transfer-controls">
 *       <button type="button" class="transfer-btn" data-transfer-move="right">...</button>
 *       <button type="button" class="transfer-btn" data-transfer-move="all-right">...</button>
 *       <button type="button" class="transfer-btn" data-transfer-move="left">...</button>
 *       <button type="button" class="transfer-btn" data-transfer-move="all-left">...</button>
 *     </div>
 *     <div class="transfer-panel" data-transfer-panel="target"> ...same again... </div>
 *   </div>
 *
 * Usage:
 *   import { Transfer } from 'seadragonui';   // or 'seadragonui/transfer'
 *   Transfer();   // initialises every [data-transfer] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Transfer();</script>
 *
 *   Transfer.create(element, options);
 *   Transfer.get(elementOrDescendant);
 *
 * Options (all optional, most also settable per list with data attributes):
 *   Transfer({
 *     root:    document,    // where to look for [data-transfer]
 *     name:    null,        // hidden inputs under this name   (data-transfer-name)
 *     filter:  'contains',  // 'contains' | 'starts' | fn      (data-transfer-filter)
 *     empty:   'Nothing here',                              // (data-transfer-empty)
 *     onChange: null,       // function (detail, instance)
 *     onSelect: null        // function (detail, instance)
 *   });
 *
 * Each instance:
 *   { el, chosen(), available(), selected(side), move(values, dir), moveAll(dir),
 *     reorder(dir), select(values, side), clear(side), search(query, side),
 *     reset(), refresh(), destroy() }
 * Events on the [data-transfer] element:
 *   'transfer:change', 'transfer:select', 'transfer:reorder'
 *
 * THE ROWS ARE OPTIONS IN A LISTBOX, NOT BUTTONS OR CHECKBOXES. The whole
 * point of a transfer list is choosing several things quickly, and a listbox
 * is the one pattern that hands the user click, ctrl-click, shift-click,
 * Shift with the arrows and Ctrl+A, while costing the page a single tab stop.
 * A checkbox per row — which is what most transfer widgets do — costs a click
 * per item and puts forty tab stops between the filter box and the buttons.
 *
 * MOVING MOVES THE AUTHORED NODE, it does not re-render from a model. An item
 * here is whatever markup you wrote: an avatar, a label, a meta column. A
 * component that rebuilt its rows would have to know about all of it and
 * would quietly drop anything it had not been taught. So the <li> you wrote
 * is the <li> that travels, and the only thing this script maintains is where
 * it sits.
 *
 * WHICH IS WHY ORDER IS ASYMMETRIC, and that is deliberate. A row sent to the
 * chosen list goes to the end, because that list is in the order things were
 * chosen and the newest choice is the last one. A row sent back goes to the
 * place it was authored in, because the available list has no order of its
 * own and shuffling it would make a row you just returned hard to find.
 * Every item remembers an index for exactly this; data-order overrides it.
 *
 * A FILTER IS A VIEW, NOT A DESELECT. Rows that do not match are `hidden`, so
 * they leave the accessibility tree and the arrow keys stop walking them, but
 * they keep their selection: filter, select, filter again, select again, then
 * move the lot is the reason this control exists. The flip side is that every
 * action here — move, move all, select all, reorder — acts on VISIBLE rows
 * only, so a filter can never move something you cannot see.
 *
 * GROUPS ARE role="group", NOT A LINE OF TEXT BETWEEN ROWS. A bare heading
 * inside a listbox is either read out as part of an option's name or not read
 * at all. The group carries the name, the visible line is aria-hidden, and
 * when the last row leaves a group the empty shell is hidden rather than
 * removed — the next row to come back needs somewhere to go.
 */
import { isBrowser, merge, toArray, attr, emitAllowed, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  name: null,
  filter: 'contains',
  empty: 'Nothing here',
  onChange: null,
  onSelect: null
};

var uid = 0;

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function text(el) {
  return (el.textContent || '').replace(/\s+/g, ' ').trim();
}

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var id = 'tf' + (++uid);
  var name = attr(el, 'data-transfer-name', opts.name);
  var emptyText = attr(el, 'data-transfer-empty', opts.empty);
  var matcher = typeof opts.filter === 'function'
    ? opts.filter
    : modeMatcher(attr(el, 'data-transfer-filter', opts.filter));

  var sourceHost = el.querySelector('[data-transfer-panel="source"]');
  var targetHost = el.querySelector('[data-transfer-panel="target"]');

  if (!sourceHost || !targetHost) {
    console.warn('Transfer: a transfer list needs one [data-transfer-panel="source"] and one [data-transfer-panel="target"].', el);
    return null;
  }

  var bound = [];     // [node, type, fn, capture], for destroy
  var made = [];      // nodes this script added, for destroy
  var values = {};    // value -> item element
  var started = [];   // the authored chosen values, for reset()
  var seq = 0;        // hands out the authored index
  var order = {};     // group key -> index, so both panels agree on it

  function on(node, type, fn, capture) {
    node.addEventListener(type, fn, !!capture);
    bound.push([node, type, fn, !!capture]);
  }

  function modeMatcher(mode) {
    if (mode === 'starts') {
      return function (haystack, needle) { return haystack.indexOf(needle) === 0; };
    }
    return function (haystack, needle) { return haystack.indexOf(needle) > -1; };
  }

  // ---- the two panels ------------------------------------------------------
  function readPanel(side, host) {
    var list = host.querySelector('[data-transfer-list]');
    if (!list) {
      console.warn('Transfer: the "' + side + '" panel has no [data-transfer-list].', host);
      return null;
    }

    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-multiselectable', 'true');

    /* A listbox with no name is announced as "list box" and nothing else.
       The heading beside it is already the name; this just says so. */
    var heading = host.querySelector('.transfer-title');
    if (heading && !list.getAttribute('aria-label') && !list.getAttribute('aria-labelledby')) {
      heading.id = heading.id || (id + '-' + side);
      list.setAttribute('aria-labelledby', heading.id);
    }

    var p = {
      side: side,
      el: host,
      list: list,
      count: host.querySelector('[data-transfer-count]'),
      input: host.querySelector('[data-transfer-filter]'),
      empty: host.querySelector('.transfer-empty'),
      anchor: null,
      active: null,
      query: ''
    };

    /* Authored if it is there, made if it is not: an empty box that says
       nothing reads as something broken rather than as something empty.
       It belongs INSIDE the list, which is what centres it in the space
       the rows would have taken, so one written anywhere else in the panel
       is moved in rather than left where a second one would appear beside
       it. role="presentation" keeps it from being counted as an option. */
    if (!p.empty) {
      p.empty = document.createElement(/^(UL|OL)$/.test(list.tagName) ? 'li' : 'div');
      p.empty.className = 'transfer-empty';
      p.empty.textContent = emptyText;
      p.empty.hidden = true;
      made.push(p.empty);
    }
    p.empty.setAttribute('role', 'presentation');
    if (p.empty.parentNode !== list) list.appendChild(p.empty);
    return p;
  }

  var source = readPanel('source', sourceHost);
  var target = readPanel('target', targetHost);
  if (!source || !target) return null;

  var panels = [source, target];

  function other(p) { return p === source ? target : source; }
  function panelOf(node) {
    return source.list.contains(node) ? source : (target.list.contains(node) ? target : null);
  }

  // ---- the live region -----------------------------------------------------
  /* Rows move because a button was pressed, and the button does not change,
     so without this a screen reader is told that nothing happened at all. */
  var live = document.createElement('div');
  live.className = 'sr-only';
  live.setAttribute('role', 'status');
  el.appendChild(live);
  made.push(live);

  var spoken = '';
  function say(message) {
    if (!message) return;
    /* A status region is read only when its text CHANGES, and moving two
       rows twice running produces the same sentence twice. */
    live.textContent = message === spoken ? message + '​' : message;
    spoken = live.textContent;
  }

  // ---- the hidden inputs ---------------------------------------------------
  var store = null;
  if (name) {
    store = el.querySelector('[data-transfer-values]');
    if (!store) {
      store = document.createElement('div');
      store.setAttribute('data-transfer-values', '');
      store.hidden = true;
      el.appendChild(store);
      made.push(store);
    }
  }

  /* Every chosen row, in chosen order, filter or no filter: what is on
     screen is a view and must never decide what a form posts. */
  function writeStore() {
    if (!store) return;
    store.textContent = '';
    rows(target).forEach(function (row) {
      var input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = row.__tfValue;
      store.appendChild(input);
    });
  }

  // ---- reading the markup --------------------------------------------------
  function index(node) { return node.__tfIndex === undefined ? 0 : node.__tfIndex; }

  function prepareGroup(group) {
    if (group.__tfReady) return;
    var head = group.querySelector('.transfer-group__head');
    var inner = group.querySelector('.transfer-group__list');
    var key = attr(group, 'data-group', head ? text(head) : '');

    /* Indexed by key, not by where it sits: the same group exists in both
       panels, and if the chosen panel's copy of "Content" got a later
       number than the available panel's "Billing", a Billing row arriving
       in the chosen panel would make its group jump ahead of Content. */
    if (!(key in order)) order[key] = seq++;

    group.__tfReady = true;
    group.__tfKey = key;
    group.__tfIndex = order[key];
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', key);
    if (head) head.setAttribute('aria-hidden', 'true');
    /* The inner list is scaffolding. Left as a list it would sit between
       the group and its options, which the listbox pattern does not allow. */
    if (inner) inner.setAttribute('role', 'none');
  }

  function prepareItem(item) {
    var value = attr(item, 'data-value', null);
    if (value === null) {
      value = text(item);
      item.setAttribute('data-value', value);
    }
    if (values[value] && values[value] !== item) {
      console.warn('Transfer: two items share the value "' + value + '"; only the first can be addressed by it.', item);
    } else {
      values[value] = item;
    }

    item.__tfValue = value;
    item.__tfText = (attr(item, 'data-filter', null) || text(item)).toLowerCase();
    /* Set once and kept: this is where the row goes home to, so it must
       not be recomputed from wherever the row happens to be sitting now. */
    if (item.__tfIndex === undefined) {
      item.__tfIndex = parseFloat(attr(item, 'data-order', String(seq++)));
    }
    item.setAttribute('role', 'option');
    if (!item.hasAttribute('aria-selected')) item.setAttribute('aria-selected', 'false');
    item.tabIndex = -1;
  }

  /* Groups first, then items, both panels in document order — so an index
     says where a thing was authored, and the available list can always be
     put back the way it was written. */
  function scan() {
    panels.forEach(function (p) {
      toArray(p.list.querySelectorAll('.transfer-group')).forEach(prepareGroup);
    });
    panels.forEach(function (p) {
      rows(p).forEach(prepareItem);
    });
  }

  function rows(p) {
    return toArray(p.list.querySelectorAll('.transfer-item'));
  }

  function shown(p) {
    return rows(p).filter(function (row) {
      var group = row.closest('.transfer-group');
      return !row.hidden && !(group && group.hidden);
    });
  }

  function usable(p) {
    return shown(p).filter(function (row) {
      return row.getAttribute('aria-disabled') !== 'true';
    });
  }

  function picked(p) {
    return usable(p).filter(function (row) {
      return row.getAttribute('aria-selected') === 'true';
    });
  }

  // ---- placing a row -------------------------------------------------------
  /* Where a row belongs in a panel: the matching group, cloned from the
     other panel's shell the first time this panel sees it. */
  function container(p, row) {
    var group = row.closest('.transfer-group');
    if (!group) return p.list;

    var mine = toArray(p.list.querySelectorAll('.transfer-group')).filter(function (g) {
      return g.__tfKey === group.__tfKey;
    })[0];

    if (!mine) {
      mine = group.cloneNode(true);
      mine.removeAttribute('id');
      toArray(mine.querySelectorAll('.transfer-item')).forEach(function (n) {
        n.parentNode.removeChild(n);
      });
      mine.__tfReady = true;
      mine.__tfKey = group.__tfKey;
      mine.__tfIndex = group.__tfIndex;
      slotIn(p.list, mine);
    }
    mine.hidden = false;
    return mine.querySelector('.transfer-group__list') || mine;
  }

  /* Authored order: in front of the first sibling that was authored later. */
  function slotIn(host, node) {
    var at = toArray(host.children).filter(function (kid) {
      return kid.classList &&
        (kid.classList.contains('transfer-item') || kid.classList.contains('transfer-group')) &&
        index(kid) > index(node);
    })[0];
    host.insertBefore(node, at || null);
  }

  // ---- filtering -----------------------------------------------------------
  function applyFilter(p) {
    var q = (p.query || '').toLowerCase().trim();
    rows(p).forEach(function (row) {
      row.hidden = q ? !matcher(row.__tfText, q, row) : false;
    });
    /* A group with nothing left to head — emptied by a move or by the
       filter — is hidden, not removed: rows come back. */
    toArray(p.list.querySelectorAll('.transfer-group')).forEach(function (group) {
      group.hidden = !toArray(group.querySelectorAll('.transfer-item')).some(function (row) {
        return !row.hidden;
      });
    });
  }

  // ---- selection -----------------------------------------------------------
  function setSelected(row, state) {
    row.setAttribute('aria-selected', state ? 'true' : 'false');
  }

  function clearSelection(p) {
    rows(p).forEach(function (row) { setSelected(row, false); });
    p.anchor = null;
  }

  function setActive(p, row) {
    rows(p).forEach(function (r) { r.tabIndex = -1; });
    p.active = row || null;
    if (row) {
      row.tabIndex = 0;
      p.list.removeAttribute('tabindex');
    } else {
      /* An empty list still has to be reachable, or moving everything out
         of it puts it beyond the keyboard for good. */
      p.list.tabIndex = 0;
    }
  }

  function seed(p) {
    var open = usable(p);
    setActive(p, (p.active && open.indexOf(p.active) > -1 ? p.active : open[0]) || null);
  }

  function range(p, from, to) {
    var open = usable(p);
    var a = open.indexOf(from), b = open.indexOf(to);
    if (a < 0 || b < 0) return to ? [to] : [];
    return open.slice(Math.min(a, b), Math.max(a, b) + 1);
  }

  function announceSelection(p) {
    var detail = { side: p.side, selected: picked(p).map(function (r) { return r.__tfValue; }) };
    emitAllowed(el, 'transfer:select', detail);
    if (opts.onSelect) opts.onSelect(detail, api);
  }

  function choose(p, row, how) {
    if (!row || row.getAttribute('aria-disabled') === 'true') return;

    if (how === 'toggle') {
      setSelected(row, row.getAttribute('aria-selected') !== 'true');
      p.anchor = row;
    } else if (how === 'range') {
      var span = range(p, p.anchor || row, row);
      rows(p).forEach(function (r) { setSelected(r, false); });
      span.forEach(function (r) { setSelected(r, true); });
    } else {
      rows(p).forEach(function (r) { setSelected(r, false); });
      setSelected(row, true);
      p.anchor = row;
    }

    setActive(p, row);
    sync();
    announceSelection(p);
  }

  // ---- counts, buttons, hidden inputs --------------------------------------
  function sync() {
    panels.forEach(function (p) {
      var all = rows(p).length;
      var now = shown(p).length;
      if (p.count) p.count.textContent = now === all ? String(all) : now + ' of ' + all;
      p.empty.hidden = now > 0;
      seed(p);
    });

    toArray(el.querySelectorAll('[data-transfer-move]')).forEach(function (btn) {
      var how = btn.getAttribute('data-transfer-move');
      var from = how.indexOf('left') > -1 ? target : source;
      btn.disabled = how.indexOf('all') === 0 ? !usable(from).length : !picked(from).length;
    });

    toArray(el.querySelectorAll('[data-transfer-reorder]')).forEach(function (btn) {
      btn.disabled = !canReorder(btn.getAttribute('data-transfer-reorder'));
    });

    writeStore();
  }

  // ---- moving --------------------------------------------------------------
  function sendTo(p, list, quiet) {
    if (!list.length) return [];

    list.forEach(function (row) {
      var host = container(p, row);
      /* To the chosen list it goes last, because that list is in the order
         things were chosen. Back to the available list it goes home. */
      if (p === target) host.appendChild(row);
      else slotIn(host, row);
    });

    panels.forEach(applyFilter);
    clearSelection(other(p));
    rows(p).forEach(function (row) { setSelected(row, list.indexOf(row) > -1); });
    p.anchor = list[list.length - 1];
    setActive(p, list[0]);
    sync();

    var moved = list.map(function (r) { return r.__tfValue; });
    if (quiet) return moved;

    var detail = {
      chosen: chosen(),
      available: available(),
      moved: moved,
      direction: p === target ? 'right' : 'left'
    };
    say(moved.length + (moved.length === 1 ? ' row moved to ' : ' rows moved to ') + title(p) + '.');
    emitAllowed(el, 'transfer:change', detail);
    if (opts.onChange) opts.onChange(detail, api);
    return moved;
  }

  function title(p) {
    var heading = p.el.querySelector('.transfer-title');
    return heading ? text(heading) : (p === target ? 'the chosen list' : 'the available list');
  }

  // ---- reordering the chosen list -----------------------------------------
  function canReorder(direction) {
    return picked(target).some(function (row) { return step(row, direction) !== null; });
  }

  /* The row this one would swap with: the next visible sibling in the same
     container, so a row never leaves its group by accident. */
  function step(row, direction) {
    var kin = toArray(row.parentNode.children).filter(function (kid) {
      return kid.classList && kid.classList.contains('transfer-item') && !kid.hidden;
    });
    var to = kin.indexOf(row) + (direction === 'up' ? -1 : 1);
    return to < 0 || to >= kin.length ? null : kin[to];
  }

  function reorder(direction) {
    var list = picked(target);
    if (!list.length) return [];
    /* Downwards starts from the bottom, or the first row to move lands on
       top of the next one and both end up in the wrong place. */
    if (direction === 'down') list = list.slice().reverse();

    var moved = [];
    list.forEach(function (row) {
      var swap = step(row, direction);
      if (!swap) return;
      if (direction === 'up') row.parentNode.insertBefore(row, swap);
      else row.parentNode.insertBefore(swap, row);
      moved.push(row.__tfValue);
    });
    if (!moved.length) return [];

    sync();
    var detail = { chosen: chosen(), moved: moved, direction: direction };
    say('Moved ' + direction + '.');
    emitAllowed(el, 'transfer:reorder', detail);
    if (opts.onChange) opts.onChange(detail, api);
    return moved;
  }

  // ---- reading the state ---------------------------------------------------
  function chosen() {
    return rows(target).map(function (r) { return r.__tfValue; });
  }

  function available() {
    return rows(source).map(function (r) { return r.__tfValue; });
  }

  function find(list) {
    return (list || []).map(function (v) { return values[v]; }).filter(Boolean);
  }

  function sideOf(which) {
    return which === 'target' || which === 'chosen' ? target : source;
  }

  // ---- events --------------------------------------------------------------
  panels.forEach(function (p) {
    on(p.list, 'click', function (e) {
      var row = e.target.closest ? e.target.closest('.transfer-item') : null;
      if (!row || !p.list.contains(row)) return;
      choose(p, row, e.shiftKey ? 'range' : ((e.ctrlKey || e.metaKey) ? 'toggle' : 'only'));
    });

    on(p.list, 'dblclick', function (e) {
      var row = e.target.closest ? e.target.closest('.transfer-item') : null;
      if (!row || !p.list.contains(row) || row.getAttribute('aria-disabled') === 'true') return;
      sendTo(other(p), [row]);
    });

    on(p.list, 'keydown', function (e) {
      var open = usable(p);
      var at = p.active ? open.indexOf(p.active) : -1;
      var to = null;

      if (e.key === 'ArrowDown') to = open[Math.min(at + 1, open.length - 1)];
      else if (e.key === 'ArrowUp') to = open[Math.max(at - 1, 0)];
      else if (e.key === 'Home') to = open[0];
      else if (e.key === 'End') to = open[open.length - 1];
      else if (e.key === 'Enter') {
        e.preventDefault();
        sendTo(other(p), picked(p));
        return;
      } else if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        choose(p, p.active, 'toggle');
        if (p.active) p.active.focus();
        return;
      } else if (e.key === 'Escape') {
        clearSelection(p);
        sync();
        announceSelection(p);
        return;
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        open.forEach(function (row) { setSelected(row, true); });
        p.anchor = open[0] || null;
        sync();
        announceSelection(p);
        return;
      }

      if (!to) return;
      e.preventDefault();
      /* Ctrl moves the focus and leaves the selection alone, which is how
         a row three places down gets added to what is already picked. */
      if (e.ctrlKey || e.metaKey) setActive(p, to);
      else choose(p, to, e.shiftKey ? 'range' : 'only');
      to.focus();
    });

    on(p.list, 'focusin', function (e) {
      var row = e.target.closest ? e.target.closest('.transfer-item') : null;
      if (row && p.list.contains(row)) setActive(p, row);
    });

    if (p.input) {
      on(p.input, 'input', function () {
        p.query = p.input.value;
        applyFilter(p);
        sync();
      });
      /* Escape empties the box. It stops there, because a transfer list
         inside a modal should not close the modal on the same key. */
      on(p.input, 'keydown', function (e) {
        if (e.key !== 'Escape' || !p.input.value) return;
        e.stopPropagation();
        p.input.value = '';
        p.query = '';
        applyFilter(p);
        sync();
      });
    }
  });

  on(el, 'click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-transfer-move],[data-transfer-reorder]') : null;
    if (!btn || !el.contains(btn) || btn.disabled) return;

    var how = btn.getAttribute('data-transfer-move');
    if (how) {
      var from = how.indexOf('left') > -1 ? target : source;
      sendTo(other(from), how.indexOf('all') === 0 ? usable(from) : picked(from));
      return;
    }
    reorder(btn.getAttribute('data-transfer-reorder'));
  });

  // ---- set-up --------------------------------------------------------------
  var height = attr(el, 'data-transfer-height', null);
  if (height) el.style.setProperty('--transfer-h', parseInt(height, 10) + 'px');

  scan();
  started = chosen();
  panels.forEach(function (p) {
    if (p.input && p.input.value) p.query = p.input.value;
    applyFilter(p);
  });
  sync();

  // ---- api -----------------------------------------------------------------
  function destroy() {
    bound.forEach(function (b) { b[0].removeEventListener(b[1], b[2], b[3]); });
    bound.length = 0;
    made.forEach(function (node) {
      if (node.parentNode) node.parentNode.removeChild(node);
    });
    made.length = 0;
    rows(source).concat(rows(target)).forEach(function (row) {
      row.removeAttribute('role');
      row.removeAttribute('aria-selected');
      row.removeAttribute('tabindex');
      row.hidden = false;
    });
    panels.forEach(function (p) {
      p.list.removeAttribute('role');
      p.list.removeAttribute('aria-multiselectable');
      p.list.removeAttribute('tabindex');
    });
    byElement.delete(el);
  }

  var api = {
    el: el,
    chosen: chosen,
    available: available,
    selected: function (side) {
      return picked(sideOf(side)).map(function (r) { return r.__tfValue; });
    },
    move: function (list, direction) {
      var to = direction === 'left' ? source : target;
      return sendTo(to, find(list).filter(function (row) { return panelOf(row) !== to; }));
    },
    moveAll: function (direction) {
      var from = direction === 'left' ? target : source;
      return sendTo(other(from), usable(from));
    },
    reorder: reorder,
    select: function (list, side) {
      var p = sideOf(side);
      clearSelection(p);
      find(list).forEach(function (row) {
        if (panelOf(row) === p) setSelected(row, true);
      });
      sync();
      announceSelection(p);
    },
    clear: function (side) {
      (side ? [sideOf(side)] : panels).forEach(clearSelection);
      sync();
    },
    search: function (query, side) {
      (side ? [sideOf(side)] : panels).forEach(function (p) {
        p.query = query || '';
        if (p.input) p.input.value = p.query;
        applyFilter(p);
      });
      sync();
    },
    /* Back to the markup as it was written, in one event rather than two. */
    reset: function () {
      var back = rows(target).filter(function (r) { return started.indexOf(r.__tfValue) < 0; });
      var forth = rows(source).filter(function (r) { return started.indexOf(r.__tfValue) > -1; });
      if (!back.length && !forth.length) return [];

      if (back.length) sendTo(source, back, true);
      if (forth.length) sendTo(target, forth, true);
      panels.forEach(clearSelection);
      sync();

      var detail = { chosen: chosen(), available: available(), moved: [], direction: 'reset' };
      say('Reset.');
      emitAllowed(el, 'transfer:change', detail);
      if (opts.onChange) opts.onChange(detail, api);
      return detail.chosen;
    },
    refresh: function () {
      scan();
      panels.forEach(applyFilter);
      sync();
    },
    destroy: destroy
  };

  byElement.set(el, api);
  return api;
}

function Transfer(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-transfer]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

function get(ref) {
  if (!isBrowser || !ref) return null;
  var el = typeof ref === 'string' ? document.getElementById(ref) : ref;
  if (!el) return null;
  var t = byElement.has(el) ? el : (el.closest ? el.closest('[data-transfer]') : null);
  return (t && byElement.get(t)) || null;
}

Transfer.create = create;
Transfer.get = get;

export { Transfer, create, get };
export default Transfer;
