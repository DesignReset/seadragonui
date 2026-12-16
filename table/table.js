/*!
 * Table: column sorting and row selection
 *
 * The table itself needs no script. This adds the two things a <table> cannot
 * do on its own, and each is optional — a table with neither is CSS alone.
 *
 * Markup:
 *   <div class="table-wrap">
 *     <table class="table table--hover" data-table>
 *       <caption class="sr-only">Invoices</caption>
 *       <thead>
 *         <tr>
 *           <th scope="col" class="table-check">
 *             <label class="checkbox">
 *               <input class="checkbox-input" type="checkbox" data-table-all>
 *               <span class="checkbox-mark" aria-hidden="true"></span>
 *               <span class="sr-only">Select all rows</span>
 *             </label>
 *           </th>
 *
 *           <th scope="col" data-sort="client" aria-sort="none">
 *             <button type="button" class="table-sort">
 *               Client <span class="table-sort__arrow" aria-hidden="true"></span>
 *             </button>
 *           </th>
 *
 *           <th scope="col" class="table-num" data-sort="amount" data-sort-type="number" aria-sort="none">
 *             <button type="button" class="table-sort">
 *               Amount <span class="table-sort__arrow" aria-hidden="true"></span>
 *             </button>
 *           </th>
 *         </tr>
 *       </thead>
 *
 *       <tbody>
 *         <tr>
 *           <td class="table-check">
 *             <label class="checkbox">
 *               <input class="checkbox-input" type="checkbox" value="INV-1024">
 *               <span class="checkbox-mark" aria-hidden="true"></span>
 *               <span class="sr-only">Select INV-1024</span>
 *             </label>
 *           </td>
 *           <th scope="row">Northwind</th>
 *           <td class="table-num" data-sort-value="1280">1,280.00</td>
 *         </tr>
 *       </tbody>
 *     </table>
 *   </div>
 *
 * Usage:
 *   import { Table } from 'seadragonui';   // or 'seadragonui/table'
 *   Table();   // every [data-table] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Table();</script>
 *
 *   Table.create(element, options);    // or one table
 *   Table.get(element);                // the instance on a table, or inside one
 *
 * Options:
 *   Table({
 *     root:      document,   // where to look for [data-table]
 *     tristate:  true,       // third click restores the original row order
 *     onSort:    function (instance, detail) {},
 *     onSelect:  function (instance, detail) {}
 *   });
 *
 * Each instance: { el, sort(key, direction), clearSort(), selection(),
 *                  selectAll(on), clearSelection(), refresh(), destroy() }
 *
 * selection() -> { rows: [...], values: [...], checked: n, total: n,
 *                  all: bool, none: bool, indeterminate: bool }
 *
 * Events (both bubble from the table):
 *   'table:sort'    detail: { table, key, direction }   direction: 'ascending' |
 *                                                       'descending' | 'none'
 *   'table:select'  detail: { table, selection, source }
 *                                                       source: 'all' | 'row' | 'api'
 *
 * SORTING
 * A column is sortable when its <th> carries data-sort. The value sorted on is
 * the cell's data-sort-value if it has one, and its text if it does not —
 * which matters for anything formatted: "1,280.00" and "3 Feb 2026" do not
 * compare the way they read, so the sortable truth goes in the attribute and
 * the readable version stays in the cell.
 *
 * data-sort-type is 'text' (default), 'number' or 'date'. Text compares with
 * the browser's own collator, so accents and case sort the way the reader's
 * language says they should rather than the way their code points do.
 *
 * aria-sort on the <th> is the state. The arrow is drawn from it in CSS, so
 * what a screen reader announces and what an eye sees come from one value.
 *
 * SELECTION
 * The header checkbox marked data-table-all drives the rows and reports back
 * when they disagree, exactly as the checkbox group does. A disabled row
 * checkbox is left alone: selecting all should not quietly switch on
 * something the page has said cannot be switched on.
 */
import { isBrowser, merge, toArray, emit, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  tristate: true,
  onSort: null,
  onSelect: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

var NEXT = { none: 'ascending', ascending: 'descending', descending: 'none' };
var NEXT_TWO = { none: 'ascending', ascending: 'descending', descending: 'ascending' };

/* One collator for the page, built once: creating one per comparison turns
   a sort into the slowest thing on the screen. */
var collator = typeof Intl !== 'undefined' && Intl.Collator
  ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  : null;

function compareText(a, b) {
  if (collator) return collator.compare(a, b);
  return a < b ? -1 : (a > b ? 1 : 0);
}

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var body = el.tBodies[0] || null;
  var all = el.querySelector('[data-table-all]');
  var heads = [];
  var order = [];          /* the rows as the page delivered them */
  var current = { key: null, direction: 'none' };

  function collect() {
    heads = toArray(el.querySelectorAll('thead th[data-sort]'));
    order = body ? toArray(body.rows) : [];
  }

  /* ---- The scroll region ---------------------------------------------- */

  /* A region you can only reach with a mouse wheel is a region a keyboard
     cannot read. Chrome and Firefox now make an overflowing scroller
     focusable by themselves; Safari does not. So the tab stop is added here
     — and only while there is something to scroll, because a table that
     fits should not cost a press to step over.

     It is named from the <caption> when there is one. A focusable region
     with no name is announced as "group" and nothing else, which is worse
     than not being a landmark at all — so without a caption it stays a
     plain focusable box rather than becoming an unnamed region. */
  var wrap = el.closest ? el.closest('.table-wrap') : null;
  var observer = null;

  function measureScroll() {
    if (!wrap) return;
    if (el.scrollWidth > wrap.clientWidth + 1) {
      if (wrap.tabIndex !== 0) wrap.tabIndex = 0;
      if (!wrap.hasAttribute('role')) {
        var caption = el.querySelector('caption');
        var name = caption && caption.textContent.trim();
        if (name) {
          wrap.setAttribute('role', 'region');
          wrap.setAttribute('aria-label', name);
          wrap.setAttribute('data-table-named', '');
        }
      }
    } else if (wrap.tabIndex === 0) {
      wrap.removeAttribute('tabindex');
      if (wrap.hasAttribute('data-table-named')) {
        wrap.removeAttribute('role');
        wrap.removeAttribute('aria-label');
        wrap.removeAttribute('data-table-named');
      }
    }
  }

  function rowBoxes() {
    if (!body) return [];
    return toArray(body.querySelectorAll('.table-check input[type="checkbox"]'))
      .filter(function (input) { return input !== all; });
  }

  /* ---- Sorting -------------------------------------------------------- */

  /* The column a sortable head stands over. Counting children rather than
     trusting an index attribute keeps it right when a column is hidden at
     one breakpoint and not another. */
  function columnOf(th) {
    var cells = toArray(th.parentNode.children);
    var index = 0;
    for (var i = 0; i < cells.length; i++) {
      if (cells[i] === th) return index;
      index += cells[i].colSpan || 1;
    }
    return -1;
  }

  function cellOf(row, index) {
    var cells = toArray(row.children);
    var at = 0;
    for (var i = 0; i < cells.length; i++) {
      var span = cells[i].colSpan || 1;
      if (index < at + span) return cells[i];
      at += span;
    }
    return null;
  }

  function valueOf(cell, type) {
    if (!cell) return type === 'number' ? NaN : '';
    var raw = cell.hasAttribute('data-sort-value')
      ? cell.getAttribute('data-sort-value')
      : cell.textContent;
    raw = String(raw).trim();

    if (type === 'number') {
      /* Everything a number is written with and is not: thousands
         separators, currency, spaces. A trailing or leading minus survives. */
      var n = parseFloat(raw.replace(/[^0-9.eE+-]/g, ''));
      return isNaN(n) ? NaN : n;
    }
    if (type === 'date') {
      var t = Date.parse(raw);
      return isNaN(t) ? NaN : t;
    }
    return raw;
  }

  function headFor(key) {
    for (var i = 0; i < heads.length; i++) {
      if (heads[i].getAttribute('data-sort') === key) return heads[i];
    }
    return null;
  }

  function paint(key, direction) {
    heads.forEach(function (th) {
      th.setAttribute('aria-sort',
        th.getAttribute('data-sort') === key ? direction : 'none');
    });
  }

  function apply(key, direction, announce) {
    if (!body) return api;
    var th = headFor(key);
    if (!th) return api;

    if (direction === 'none') {
      order.forEach(function (row) { body.appendChild(row); });
    } else {
      var index = columnOf(th);
      var type = th.getAttribute('data-sort-type') || 'text';
      var sign = direction === 'descending' ? -1 : 1;

      var rows = toArray(body.rows).map(function (row, i) {
        return { row: row, i: i, v: valueOf(cellOf(row, index), type) };
      });

      rows.sort(function (a, b) {
        var av = a.v, bv = b.v;
        /* Empty and unparseable cells go last whichever way the column is
           sorted: a blank is missing data, not the smallest value. */
        var aEmpty = (type === 'text') ? av === '' : isNaN(av);
        var bEmpty = (type === 'text') ? bv === '' : isNaN(bv);
        if (aEmpty !== bEmpty) return aEmpty ? 1 : -1;
        if (aEmpty && bEmpty) return a.i - b.i;

        var d = (type === 'text') ? compareText(av, bv) : (av < bv ? -1 : (av > bv ? 1 : 0));
        /* Ties keep the order they already had, so a second sort on another
           column does not reshuffle rows that compare equal. */
        return d ? d * sign : a.i - b.i;
      });

      var frag = document.createDocumentFragment();
      rows.forEach(function (r) { frag.appendChild(r.row); });
      body.appendChild(frag);
    }

    current = { key: direction === 'none' ? null : key, direction: direction };
    paint(current.key, direction);

    if (announce !== false) {
      var detail = { table: api, key: current.key, direction: direction };
      emit(el, 'table:sort', detail);
      if (typeof opts.onSort === 'function') opts.onSort(api, detail);
    }
    return api;
  }

  function onHeadClick(event) {
    var button = event.target.closest ? event.target.closest('.table-sort') : null;
    if (!button || !el.contains(button)) return;
    var th = button.closest('th[data-sort]');
    if (!th) return;

    var key = th.getAttribute('data-sort');
    var at = (current.key === key) ? current.direction : 'none';
    var next = (opts.tristate ? NEXT : NEXT_TWO)[at];
    apply(key, next);
  }

  /* ---- Selection ------------------------------------------------------ */

  function selection() {
    var live = rowBoxes().filter(function (i) { return !i.disabled; });
    var on = live.filter(function (i) { return i.checked; });
    return {
      rows: on.map(function (i) { return i.closest('tr'); }),
      values: on.map(function (i) { return i.value; }),
      checked: on.length,
      total: live.length,
      all: live.length > 0 && on.length === live.length,
      none: on.length === 0,
      indeterminate: on.length > 0 && on.length < live.length
    };
  }

  function syncAll() {
    var s = selection();
    if (all) {
      all.checked = s.all;
      all.indeterminate = s.indeterminate;
    }
    return s;
  }

  function announceSelect(s, source) {
    var detail = { table: api, selection: s, source: source };
    emit(el, 'table:select', detail);
    if (typeof opts.onSelect === 'function') opts.onSelect(api, detail);
  }

  /* Set while the header box is driving the rows: each synthetic change
     below bubbles back here, which would otherwise announce the table once
     per row. */
  var driving = false;

  function setAll(on, source) {
    driving = true;
    try {
      rowBoxes().forEach(function (input) {
        if (input.disabled || input.checked === on) return;
        input.checked = on;
        emit(input, 'change', null);
      });
    } finally {
      driving = false;
    }
    announceSelect(syncAll(), source || 'api');
    return api;
  }

  function onChange(event) {
    var input = event.target;
    if (!input || input.type !== 'checkbox') return;

    if (input === all) {
      setAll(all.checked, 'all');
      return;
    }
    if (driving) return;
    if (!input.closest('.table-check')) return;
    announceSelect(syncAll(), 'row');
  }

  var api = {
    el: el,

    sort: function (key, direction) {
      return apply(key, direction || 'ascending');
    },

    clearSort: function () {
      return current.key ? apply(current.key, 'none') : api;
    },

    sortState: function () {
      return { key: current.key, direction: current.direction };
    },

    selection: selection,
    selectAll: function (on) { return setAll(on !== false); },
    clearSelection: function () { return setAll(false); },

    /* After the page adds or removes rows. The original order is retaken,
       so a later "none" restores what is there now rather than what was
       there when the table was first read. */
    refresh: function () {
      var at = current;
      collect();
      syncAll();
      if (at.key && at.direction !== 'none') apply(at.key, at.direction, false);
      else paint(null, 'none');
      measureScroll();
      return api;
    },

    destroy: function () {
      el.removeEventListener('click', onHeadClick);
      el.removeEventListener('change', onChange);
      if (observer) observer.disconnect();
      if (wrap && wrap.hasAttribute('data-table-named')) {
        wrap.removeAttribute('role');
        wrap.removeAttribute('aria-label');
        wrap.removeAttribute('data-table-named');
      }
      if (wrap) wrap.removeAttribute('tabindex');
      byElement.delete(el);
      return null;
    }
  };

  collect();

  /* A head that already says how it is sorted is honoured, so a page can
     render sorted and stay that way without a flash of the other order. */
  var preset = heads.filter(function (th) {
    var v = th.getAttribute('aria-sort');
    return v === 'ascending' || v === 'descending';
  })[0];

  el.addEventListener('click', onHeadClick);
  el.addEventListener('change', onChange);

  syncAll();
  if (preset) apply(preset.getAttribute('data-sort'), preset.getAttribute('aria-sort'), false);
  else paint(null, 'none');

  measureScroll();
  /* Whether the table overflows depends on the width it is given, which
     changes with the window, with a sidebar opening, and with the content.
     Watching the wrapper catches all three; without it the tab stop would
     be right only at the width the page first loaded at. */
  if (wrap && typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(measureScroll);
    observer.observe(wrap);
    observer.observe(el);
  }

  byElement.set(el, api);
  return api;
}

function Table(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-table]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

function get(el) {
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var table = el.closest ? el.closest('[data-table]') : null;
  return (table && byElement.get(table)) || null;
}

Table.create = create;
Table.get = get;

export { Table, create, get };
export default Table;
