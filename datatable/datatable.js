/*!
 * DataTable: search, paging, column control and export around a <table>
 *
 * What DataTables.net does for jQuery, built the way the rest of this kit is
 * built: no dependencies to install, house tokens, and every part
 * that already exists here reused rather than written again.
 *
 * Markup:
 *   <link rel="stylesheet" href="../seadragonui/table/table.css">
 *   <link rel="stylesheet" href="../seadragonui/pagination/pagination.css">
 *   <link rel="stylesheet" href="../seadragonui/dropdown/dropdown.css">
 *   <link rel="stylesheet" href="../seadragonui/datatable/datatable.css">
 *
 *   <div class="datatable" data-datatable data-datatable-per-page="10">
 *     <div class="dt-bar">
 *       <div class="dt-bar__start">
 *         <div class="dt-search">
 *           <svg class="dt-search__icon" aria-hidden="true">...</svg>
 *           <input type="search" class="input input--sm" data-datatable-search
 *                  placeholder="Filter rows" aria-label="Filter rows">
 *           <button type="button" class="dt-search__clear" hidden
 *                   aria-label="Clear filter"></button>
 *         </div>
 *         <span class="dt-count" data-datatable-count hidden></span>
 *       </div>
 *     </div>
 *
 *     <div class="dt-stage">
 *       <div class="table-wrap">
 *         <table class="table table--hover" data-table> ... </table>
 *       </div>
 *     </div>
 *
 *     <div class="pager-foot">
 *       <label class="pager-rows">
 *         <span>Rows per page</span>
 *         <select class="pager-select"></select>
 *       </label>
 *       <p class="pager-range" aria-live="polite"></p>
 *       <nav class="pagination" aria-label="Table pages" data-pager>
 *         <ul class="pager pager--sm"></ul>
 *       </nav>
 *     </div>
 *   </div>
 *
 * Usage:
 *   import { DataTable } from 'seadragonui';   // or 'seadragonui/datatable'
 *   DataTable();   // every [data-datatable] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.DataTable();</script>
 *
 *   Table and Pagination come with it: it picks up an instance the page has
 *   already made and makes one if there is none. A column menu is a .dropdown,
 *   which the page still starts itself with Dropdown().
 *
 * IT COORDINATES, IT DOES NOT REIMPLEMENT. Sorting and selection are
 * table.js's, which already compares with a collator, keeps blanks last, puts
 * ties back where they were and writes aria-sort. The pager, the rows-per-page
 * select and the "1-10 of 97" line are pagination.js's. The column menu is a
 * .dropdown. The spinner is a .loader. This file owns the filter, which rows
 * are on screen, the fold, the export and the state that ties them together —
 * and nothing that was already solved two directories away.
 *
 * THREE SOURCES, ONE TABLE. Rows come from the markup, from `rows` plus
 * `columns`, or from `url`. The first two end up identical: an array source
 * writes a <tbody> once and from that moment the component is doing what it
 * does for markup, which is why there is one filtering path and not three.
 * `url` is the one that genuinely differs, and it differs by not filtering,
 * sorting or paging here at all: the server was told the query, the page and
 * the sort, and whatever it sent back is the answer.
 *
 * PAGING HIDES, IT DOES NOT DETACH. Every row stays in the <tbody> and the
 * ones that are not on this page carry `hidden`. Detaching would be faster on
 * a table of fifty thousand rows, and it would also take those rows out from
 * under table.js, which sorts the <tbody> it can see — a sort would then order
 * the current page and nothing else. A table big enough for that cost is a
 * table that wants `url`.
 *
 * SORTING IN SERVER MODE IS INTERCEPTED, NOT UNDONE. With `url` set, a click
 * on a sort button is stopped in the capture phase before table.js sees it;
 * this file paints aria-sort and asks the server. Letting table.js sort first
 * and refetching afterwards would show the reader ten rows in the wrong order
 * on the way to the right ones.
 *
 * SELECT ALL MEANS THE ROWS YOU CAN SEE. table.js ticks every row box in the
 * table, which is right for a table and wrong for one that is filtered to
 * three rows out of two hundred. So the header box's click is intercepted
 * here, the visible boxes are set directly, and ONE change event is dispatched
 * so table.js recomputes and announces the selection exactly once. table.js is
 * not modified: everything here goes through behaviour it already has.
 *
 * Attributes, on the wrapper:
 *   data-datatable               initialise this one
 *   data-datatable-per-page      rows per page (default 10)
 *   data-datatable-page-sizes    "10,25,50,100" for the rows-per-page select
 *   data-datatable-url           endpoint; see the shape below
 *   data-datatable-search-delay  milliseconds to wait for typing to stop (220)
 *   data-datatable-responsive    'false' to switch the fold off
 *   data-datatable-filename      stem for an exported file (default 'table')
 *
 * Inside it:
 *   data-datatable-search        the filter input
 *   data-datatable-count         where "n selected" is written
 *   data-datatable-columns       a .dropdown whose menu is filled with one
 *                                checkbox per column
 *   data-datatable-export        on a button: 'csv', 'copy' or 'print'
 *
 * On a <th>: data-dt-priority (higher folds away first), data-dt-fixed (never
 * hidden), data-dt-label (the name used in the menu and the detail row).
 * On a <td>: data-dt-export (the value exported, when the text is not it),
 * data-dt-filter (extra text the filter matches on).
 *
 * The shape `url` returns. Rows are objects keyed by column, and every key
 * but the ones your columns name is ignored:
 *   { "rows": [ { "client": "Northwind", "amount": "1,280.00" } ],
 *     "total": 240 }
 * `data` is accepted for `rows`, and `recordsFiltered` or `recordsTotal` for
 * `total`, so a DataTables.net endpoint can be pointed at this without being
 * rewritten.
 *
 * API:
 *   DataTable(options)              initialise every [data-datatable]
 *   DataTable.create(el, options)   one wrapper, returns the instance
 *   DataTable.get(ref)              the instance on an element or a selector
 *   instance.search(q)              set the filter, or read it with no argument
 *   instance.page(n) / pages() / perPage(n)
 *   instance.rows()                 the row elements that pass the filter
 *   instance.visible()              the row elements on this page
 *   instance.column(key, on)        show or hide a column
 *   instance.columns()              [{ key, label, hidden, fixed, priority }]
 *   instance.csv()                  the export as a string, nothing downloaded
 *   instance.export(kind)           'csv' | 'copy' | 'print'
 *   instance.reload()               refetch, for a url source
 *   instance.refresh()              re-read the rows in the markup
 *   instance.table()                the table.js instance, or null
 *   instance.destroy()
 *
 * Events, all on the wrapper and all bubbling: datatable:search,
 * datatable:page, datatable:column, datatable:load, datatable:error,
 * datatable:export.
 */
import { isBrowser, merge, toArrayOrEmpty as toArray, emit, onReady } from '../_base/dom.js';
import { Table } from '../table/table.js';
import { Pagination } from '../pagination/pagination.js';

var DEFAULTS = {
  root: null,
  columns: null,
  rows: null,
  url: null,
  perPage: 10,
  page: 1,
  pageSizes: [10, 25, 50, 100],
  searchDelay: 220,
  responsive: true,
  filename: 'table',
  params: null,
  emptyText: 'No rows match your filter.',
  emptyHint: 'Try a shorter search, or clear it.',
  errorText: 'Could not load the rows. Try again.',
  onSearch: null,
  onPage: null,
  onLoad: null
};

var seq = 0;

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function num(value, fallback) {
  var n = parseInt(value, 10);
  return isNaN(n) ? fallback : n;
}

/* The text a cell contributes to the filter and to an export. data-dt-export
   wins, then data-sort-value — which table.js already asks pages to write on
   anything formatted — and the readable text last. */
function cellText(cell) {
  if (!cell) return '';
  if (cell.hasAttribute('data-dt-export')) return cell.getAttribute('data-dt-export');
  if (cell.hasAttribute('data-sort-value')) return cell.getAttribute('data-sort-value');
  return cell.textContent.replace(/\s+/g, ' ').trim();
}

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var table = el.querySelector('table');
  if (!table) {
    console.warn('DataTable: no <table> inside', el);
    return null;
  }

  var opts = merge(DEFAULTS, options);
  var id = el.id || ('dt-' + (++seq));

  /* ---- Attributes win over options, because they sit on the markup the
     option is about. ------------------------------------------------------ */
  var attr = function (name) { return el.getAttribute('data-datatable-' + name); };

  if (attr('per-page')) opts.perPage = num(attr('per-page'), opts.perPage);
  if (attr('search-delay')) opts.searchDelay = num(attr('search-delay'), opts.searchDelay);
  if (attr('url')) opts.url = attr('url');
  if (attr('filename')) opts.filename = attr('filename');
  if (attr('responsive') === 'false') opts.responsive = false;
  if (attr('page-sizes')) {
    opts.pageSizes = attr('page-sizes').split(',')
      .map(function (s) { return num(s.trim(), 0); })
      .filter(function (n) { return n > 0; });
  }

  var remote = !!opts.url;

  /* ---- The pieces of furniture, all optional --------------------------- */
  var stage = el.querySelector('.dt-stage') || el.querySelector('.table-wrap') || table;
  var input = el.querySelector('[data-datatable-search]');
  var clearBtn = el.querySelector('.dt-search__clear');
  var countBox = el.querySelector('[data-datatable-count]');
  var colBox = el.querySelector('[data-datatable-columns]');
  var pagerNav = el.querySelector('.pagination[data-pager], .pagination');
  var sizeSelect = el.querySelector('.pager-select');
  var overlay = el.querySelector('.dt-overlay');

  var live = el.querySelector('.dt-live');
  if (!live) {
    live = document.createElement('div');
    live.className = 'dt-live';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    el.appendChild(live);
  }

  var head = table.tHead;
  var body = table.tBodies[0];

  /* ---- State ----------------------------------------------------------- */
  var cols = [];           /* { th, key, label, fixed, priority, hidden, folded } */
  var rows = [];           /* every data <tr>, in DOM order */
  var matched = [];        /* those passing the filter */
  var query = '';
  var page = opts.page;
  var perPage = opts.perPage;
  var total = 0;           /* in remote mode, what the server said */
  var sort = { key: null, direction: 'none' };
  var timer = null;
  var token = 0;
  var controller = null;
  var observer = null;
  var detailOpen = [];     /* rows whose fold is expanded */

  /* ====================================================================== *
     Building a table from `columns` and `rows`
     ====================================================================== */

  function buildFromData() {
    var columns = opts.columns || [];
    if (!columns.length) return;

    if (!head) { head = table.createTHead(); }
    head.innerHTML = '';
    var tr = head.insertRow();
    columns.forEach(function (c) {
      var th = document.createElement('th');
      th.setAttribute('scope', 'col');
      if (c.sortable !== false) {
        th.setAttribute('data-sort', c.key);
        if (c.type) th.setAttribute('data-sort-type', c.type);
        th.setAttribute('aria-sort', 'none');
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'table-sort';
        btn.appendChild(document.createTextNode(c.label || c.key));
        var arrow = document.createElement('span');
        arrow.className = 'table-sort__arrow';
        arrow.setAttribute('aria-hidden', 'true');
        btn.appendChild(arrow);
        th.appendChild(btn);
      } else {
        th.textContent = c.label || c.key;
      }
      if (c.align === 'end' || c.type === 'number') th.classList.add('table-num');
      if (c.priority) th.setAttribute('data-dt-priority', String(c.priority));
      if (c.fixed) th.setAttribute('data-dt-fixed', '');
      tr.appendChild(th);
    });

    if (!body) body = table.createTBody();
    paintRows(opts.rows || []);
  }

  /* Rows from data, for an array source and for every remote answer. Text
     goes in with textContent and nothing is built from a string, because a
     row is other people's data however it arrived. */
  function paintRows(data) {
    var columns = opts.columns || [];
    body.innerHTML = '';
    data.forEach(function (item) {
      var tr = body.insertRow();
      columns.forEach(function (c) {
        var cell = document.createElement('td');
        var value = item[c.key];
        if (value === undefined || value === null) value = '';
        if (typeof c.render === 'function') {
          var out = c.render(value, item, cell);
          /* A render function may paint the cell itself and return nothing,
             or return a string, which is text. It may not return markup:
             there is no innerHTML in this file. */
          if (typeof out === 'string') cell.textContent = out;
          else if (out instanceof Node) cell.appendChild(out);
        } else {
          cell.textContent = String(value);
        }
        if (c.align === 'end' || c.type === 'number') cell.classList.add('table-num');
        if (item[c.key + '_sort'] !== undefined) {
          cell.setAttribute('data-sort-value', String(item[c.key + '_sort']));
        }
        tr.appendChild(cell);
      });
    });
  }

  /* ====================================================================== *
     Reading the table
     ====================================================================== */

  function collect() {
    head = table.tHead;
    body = table.tBodies[0];
    if (!head || !body) return;

    var headRow = head.rows[head.rows.length - 1];
    cols = toArray(headRow.cells)
      .filter(function (th) { return !th.classList.contains('dt-toggle-cell'); })
      .map(function (th, i) {
        var label = th.getAttribute('data-dt-label');
        if (!label) {
          var btn = th.querySelector('.table-sort');
          label = (btn || th).textContent.replace(/\s+/g, ' ').trim();
        }
        return {
          th: th,
          index: i,
          key: th.getAttribute('data-sort') || ('c' + i),
          label: label,
          fixed: th.hasAttribute('data-dt-fixed') ||
                 th.classList.contains('table-check'),
          priority: num(th.getAttribute('data-dt-priority'), 0),
          hidden: th.hasAttribute('data-dt-hidden'),
          folded: false
        };
      });

    reorder();
    rows.forEach(indexRow);
  }

  /* Re-read the row order from the DOM without re-reading the text in it.
     table.js sorts by moving <tr>s, so after a sort the array here is the
     right rows in the wrong sequence -- and paging slices that sequence, so
     a sorted table would otherwise show the first ten rows of the order it
     had before the click. Indexing is the expensive half and nothing about
     a row's text changed, so only the order is taken again. */
  function reorder() {
    rows = toArray(body.rows).filter(function (r) {
      return !r.classList.contains('dt-detail') &&
             !r.classList.contains('dt-empty-row');
    });
  }

  /* The text a row is filtered on, worked out once. A row is re-indexed when
     the page says it changed, not on every keystroke. */
  function indexRow(row) {
    var parts = [];
    toArray(row.cells).forEach(function (cell) {
      if (cell.classList.contains('dt-toggle-cell')) return;
      /* Both the exportable value and the readable one. A date cell holds
         2026-02-03 so it sorts and so a spreadsheet can parse it, and it
         READS "3 Feb 2026" -- and the reader types what they can see. One
         of the two would always be the wrong half. */
      parts.push(cellText(cell));
      var shown = cell.textContent.replace(/\s+/g, ' ').trim();
      if (shown) parts.push(shown);
      if (cell.hasAttribute('data-dt-filter')) {
        parts.push(cell.getAttribute('data-dt-filter'));
      }
    });
    row.__dtText = parts.join(' ').toLowerCase();
    return row;
  }

  function cellsOf(row, index) {
    /* The same counting table.js does, so a colspan or a toggle cell cannot
       put a value under the wrong heading. */
    var out = toArray(row.cells);
    var at = 0;
    for (var i = 0; i < out.length; i++) {
      var span = out[i].colSpan || 1;
      if (index < at + span) return out[i];
      at += span;
    }
    return null;
  }

  /* Column n of the table, counting the toggle cell when there is one. */
  function offset() {
    return toggleCol ? 1 : 0;
  }

  /* ====================================================================== *
     Filtering and paging
     ====================================================================== */

  function terms() {
    return query.toLowerCase().split(/\s+/).filter(Boolean);
  }

  function matches(row) {
    var t = terms();
    if (!t.length) return true;
    return t.every(function (term) { return row.__dtText.indexOf(term) > -1; });
  }

  function apply() {
    if (remote) {
      matched = rows.slice();
      total = total || matched.length;
    } else {
      matched = rows.filter(matches);
      total = matched.length;
    }

    var pages = Math.max(1, Math.ceil(total / perPage));
    if (page > pages) page = pages;
    if (page < 1) page = 1;

    var from = remote ? 0 : (page - 1) * perPage;
    var to = remote ? matched.length : from + perPage;

    rows.forEach(function (row) { row.hidden = true; });
    var onPage = matched.slice(from, to);
    onPage.forEach(function (row) { row.hidden = false; });

    stripe(onPage);
    closeDetailsOf(rows);
    emptyRow(onPage.length === 0);
    syncPager(pages);
    syncCount();
    return onPage;
  }

  /* Zebra counted over the rows a reader can see. See the note in
     datatable.css for why nth-child cannot do this. */
  function stripe(onPage) {
    rows.forEach(function (row) { row.removeAttribute('data-dt-stripe'); });
    onPage.forEach(function (row, i) {
      if (i % 2 === 1) row.setAttribute('data-dt-stripe', '');
    });
  }

  /* ---- The empty row --------------------------------------------------- */
  var emptyTr = null;

  function emptyRow(on) {
    if (!on) {
      if (emptyTr && emptyTr.parentNode) emptyTr.parentNode.removeChild(emptyTr);
      emptyTr = null;
      return;
    }
    if (!emptyTr) {
      emptyTr = document.createElement('tr');
      emptyTr.className = 'dt-empty-row';
      var td = document.createElement('td');
      td.className = 'table-empty';
      var title = document.createElement('span');
      title.className = 'table-empty__title';
      title.textContent = opts.emptyText;
      td.appendChild(title);
      td.appendChild(document.createTextNode(opts.emptyHint));
      emptyTr.appendChild(td);
    }
    emptyTr.cells[0].colSpan = cols.length + offset();
    body.appendChild(emptyTr);
  }

  /* ====================================================================== *
     The pager
     ====================================================================== */
  var pager = null;
  var ownPager = false;     /* made here, so destroyed here */

  function startPager() {
    if (!pagerNav) return;
    pager = Pagination.get(pagerNav);
    if (!pager) {
      pager = Pagination.create(pagerNav, { total: total, perPage: perPage, page: page });
      ownPager = true;
    }
    pagerNav.addEventListener('pagination:change', onPagerChange);
  }

  function onPagerChange(event) {
    var next = event.detail && event.detail.page;
    if (!next || next === page) return;
    page = next;
    if (remote) load();
    else { apply(); fold(); }
    emit(el, 'datatable:page', { page: page, pages: pages(), instance: api });
    if (typeof opts.onPage === 'function') opts.onPage(page, api);
  }

  function syncPager(count) {
    if (!pager) return;
    pager.setPerPage(perPage);
    pager.setTotal(total);
    if (pager.page() !== page) pager.go(page);
    else pager.render();
    if (count) { /* count is the page total, already applied above */ }
  }

  function startSizes() {
    if (!sizeSelect) return;
    /* A size the page asked for that is not in the list is added to it. A
       select whose value matches none of its options shows blank, which
       reads as a broken control rather than as a number nobody listed. */
    if (opts.pageSizes.indexOf(perPage) < 0) {
      opts.pageSizes = opts.pageSizes.concat([perPage])
        .sort(function (a, b) { return a - b; });
    }
    if (!sizeSelect.options.length) {
      opts.pageSizes.forEach(function (n) {
        var option = document.createElement('option');
        option.value = String(n);
        option.textContent = String(n);
        sizeSelect.appendChild(option);
      });
    }
    sizeSelect.value = String(perPage);
    /* pagination.js listens to this select too, and would set its own total
       from a page count this file owns. Taking the event in the capture
       phase and stopping it leaves one component in charge of the number. */
    sizeSelect.addEventListener('change', onSizeChange, true);
  }

  function onSizeChange(event) {
    event.stopPropagation();
    perPage = num(sizeSelect.value, perPage);
    page = 1;
    if (remote) load();
    else { apply(); fold(); }
  }

  function pages() {
    return Math.max(1, Math.ceil(total / perPage));
  }

  /* ====================================================================== *
     Sorting and selection, which belong to table.js
     ====================================================================== */
  var tableApi = null;
  var ownTable = false;     /* made here, so destroyed here */

  function startTable() {
    tableApi = Table.get(table);
    if (!tableApi) {
      tableApi = Table.create(table);
      ownTable = true;
    }
    table.addEventListener('table:sort', onSorted);
    /* Capture, so both of these run before table.js's own listener on the
       same element and can stop it when this file has to own the click. */
    table.addEventListener('click', onTableClickCapture, true);
  }

  function onSorted(event) {
    if (remote) return;
    sort = { key: event.detail.key, direction: event.detail.direction };
    /* table.js reordered every row, hidden ones included, so the page is
       now the wrong slice of the right order. */
    reorder();
    page = 1;
    apply();
    fold();
  }

  function onTableClickCapture(event) {
    var target = event.target;

    /* --- select all, narrowed to the rows on screen --- */
    var allBox = target.closest ? target.closest('[data-table-all]') : null;
    if (allBox) {
      var boxes = visibleBoxes();
      if (!boxes.length) { event.preventDefault(); return; }
      event.preventDefault();
      var on = !boxes.every(function (b) { return b.checked; });
      boxes.forEach(function (b) { b.checked = on; });
      /* One event, not one per row: table.js recomputes the whole selection
         from the DOM and announces it once. */
      boxes[boxes.length - 1].dispatchEvent(
        new Event('change', { bubbles: true }));

      /* preventDefault on a checkbox runs the canceled activation steps,
         and those put BOTH checkedness and indeterminate back to what they
         were before the click -- after every listener has run. table.js has
         already set the header box correctly by then and the browser undoes
         it, so the box is set again once the click is over. */
      setTimeout(function () {
        if (!tableApi) return;
        var s = tableApi.selection();
        allBox.checked = s.all;
        allBox.indeterminate = s.indeterminate;
      }, 0);
      return;
    }

    /* --- a sort button, in server mode --- */
    if (!remote) return;
    var btn = target.closest ? target.closest('.table-sort') : null;
    if (!btn) return;
    var th = btn.closest('th[data-sort]');
    if (!th) return;
    event.preventDefault();
    event.stopPropagation();
    var key = th.getAttribute('data-sort');
    var at = sort.key === key ? sort.direction : 'none';
    var next = at === 'none' ? 'ascending'
             : (at === 'ascending' ? 'descending' : 'none');
    sort = { key: next === 'none' ? null : key, direction: next };
    paintSort();
    page = 1;
    load();
  }

  /* Only in server mode, where this file owns the sort. table.js's own
     refresh() repaints aria-sort from ITS state, which is "none" because it
     never sorted anything here -- so every answer would otherwise wipe the
     arrow off the column the server was just asked to sort by. */
  function paintSort() {
    toArray(table.querySelectorAll('thead th[data-sort]')).forEach(function (h) {
      h.setAttribute('aria-sort',
        h.getAttribute('data-sort') === sort.key ? sort.direction : 'none');
    });
  }

  function visibleBoxes() {
    return toArray(body.querySelectorAll('.table-check input[type="checkbox"]'))
      .filter(function (box) {
        var row = box.closest('tr');
        return row && !row.hidden && !box.disabled &&
               !box.hasAttribute('data-table-all');
      });
  }

  function syncCount() {
    if (!countBox || !tableApi) return;
    var n = tableApi.selection().checked;
    countBox.hidden = n === 0;
    countBox.textContent = n === 1 ? '1 row selected' : (n + ' rows selected');
  }

  /* ====================================================================== *
     The filter field
     ====================================================================== */

  function startSearch() {
    if (!input) return;
    input.addEventListener('input', onInput);
    input.addEventListener('keydown', onSearchKey);
    if (clearBtn) {
      clearBtn.hidden = !input.value;
      clearBtn.addEventListener('click', onClear);
    }
    if (input.value) query = input.value;
  }

  function onClear() {
    input.value = '';
    clearBtn.hidden = true;
    input.focus();
    run('');
  }

  function onInput() {
    if (clearBtn) clearBtn.hidden = !input.value;
    if (timer) clearTimeout(timer);
    var value = input.value;
    timer = setTimeout(function () { run(value); }, opts.searchDelay);
  }

  function onSearchKey(event) {
    if (event.key !== 'Escape' || !input.value) return;
    event.preventDefault();
    /* Not stopPropagation: a DataTable inside a dialog should still let the
       second Escape close it, and the first one has already been used. */
    input.value = '';
    if (clearBtn) clearBtn.hidden = true;
    run('');
  }

  function run(value) {
    query = value || '';
    page = 1;
    if (remote) { load(); return; }
    var onPage = apply();
    fold();
    say();
    emit(el, 'datatable:search',
      { query: query, count: total, shown: onPage.length, instance: api });
    if (typeof opts.onSearch === 'function') opts.onSearch(query, api);
  }

  function say() {
    if (!live) return;
    if (!query) { live.textContent = total + (total === 1 ? ' row' : ' rows'); return; }
    live.textContent = total === 0
      ? 'No rows match ' + query
      : total + (total === 1 ? ' row matches ' : ' rows match ') + query;
  }

  /* ====================================================================== *
     Columns
     ====================================================================== */

  function setColumn(key, on) {
    var col = null;
    cols.forEach(function (c) { if (c.key === key) col = c; });
    if (!col || col.fixed) return api;
    col.hidden = !on;
    paintColumn(col);
    syncColumnMenu();
    fold();
    emit(el, 'datatable:column', { key: key, hidden: col.hidden, instance: api });
    return api;
  }

  /* A column is hidden when the reader switched it off OR the width folded
     it away, and the two are tracked apart so neither undoes the other. */
  function paintColumn(col) {
    var off = col.hidden || col.folded;
    var index = col.index + offset();
    if (off) col.th.setAttribute('data-dt-hidden', '');
    else col.th.removeAttribute('data-dt-hidden');
    rows.forEach(function (row) {
      var cell = cellsOf(row, index);
      if (!cell) return;
      if (off) cell.setAttribute('data-dt-hidden', '');
      else cell.removeAttribute('data-dt-hidden');
    });
  }

  function startColumnMenu() {
    if (!colBox) return;
    var menu = colBox.querySelector('.dropdown-menu');
    if (!menu) return;
    menu.innerHTML = '';
    menuCols().forEach(function (col) {
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'dropdown-item dt-col-item';
      item.setAttribute('role', 'menuitemcheckbox');
      item.setAttribute('data-dt-col', col.key);
      if (col.fixed) item.setAttribute('aria-disabled', 'true');

      var mark = document.createElement('span');
      mark.className = 'checkbox-mark';
      mark.setAttribute('aria-hidden', 'true');
      item.appendChild(mark);
      item.appendChild(document.createTextNode(col.label || col.key));
      menu.appendChild(item);
    });
    syncColumnMenu();
    menu.addEventListener('click', onColumnClick);
  }

  /* The structural columns are left out. A checkbox column's heading is
     "Select all rows", which is not the name of a column, and switching it
     off would take the selection away without ever saying so. Same for a
     column of row actions. A column that is merely data-dt-fixed does stay
     listed, greyed: knowing it is there and cannot be hidden is worth a
     line in the menu. */
  function menuCols() {
    return cols.filter(function (c) {
      return !c.th.classList.contains('table-check') &&
             !c.th.classList.contains('table-actions');
    });
  }

  function onColumnClick(event) {
    var item = event.target.closest ? event.target.closest('[data-dt-col]') : null;
    if (!item) return;
    /* The menu stays open: switching three columns off should cost three
       clicks, not three clicks and three reopenings. */
    event.stopPropagation();
    if (item.getAttribute('aria-disabled') === 'true') return;
    setColumn(item.getAttribute('data-dt-col'),
              item.getAttribute('aria-checked') !== 'true');
  }

  function syncColumnMenu() {
    if (!colBox) return;
    toArray(colBox.querySelectorAll('[data-dt-col]')).forEach(function (item) {
      var key = item.getAttribute('data-dt-col');
      cols.forEach(function (col) {
        if (col.key !== key) return;
        item.setAttribute('aria-checked', col.hidden ? 'false' : 'true');
        item.classList.toggle('is-checked', !col.hidden);
      });
    });
  }

  /* ====================================================================== *
     The responsive fold
     ====================================================================== */
  var toggleCol = null;     /* the <th> of the toggle column, when folding */

  function startFold() {
    if (!opts.responsive) return;
    if (!cols.some(function (c) { return c.priority > 0; })) return;

    toggleCol = document.createElement('th');
    toggleCol.className = 'dt-toggle-cell';
    toggleCol.setAttribute('scope', 'col');
    var sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = 'Row details';
    toggleCol.appendChild(sr);
    head.rows[head.rows.length - 1].insertBefore(
      toggleCol, head.rows[head.rows.length - 1].firstChild);

    rows.forEach(function (row) {
      var td = document.createElement('td');
      td.className = 'dt-toggle-cell';
      row.insertBefore(td, row.firstChild);
    });

    /* The index every column now sits at has moved by one, and table.js
       counts cells rather than caching an index, so it needs nothing. The
       column records here do. */
    cols.forEach(function (c) { paintColumn(c); });

    table.addEventListener('click', onToggleClick);

    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(fold);
      observer.observe(stage);
    } else {
      window.addEventListener('resize', fold);
    }
  }

  /* Hide the lowest-priority columns until the table fits, then try to put
     them back while there is room. Measuring beats a breakpoint because the
     width that matters is the wrapper's, which a sidebar can change without
     the window moving at all. */
  function fold() {
    if (!toggleCol) return;
    var wrap = el.querySelector('.table-wrap') || stage;

    var candidates = cols.filter(function (c) { return c.priority > 0 && !c.hidden; })
                         .sort(function (a, b) { return b.priority - a.priority; });

    /* Start from everything showing, so growing the window is not a one-way
       trip, then take columns away until it fits. */
    candidates.forEach(function (c) { c.folded = false; paintColumn(c); });

    for (var i = 0; i < candidates.length; i++) {
      if (table.scrollWidth <= wrap.clientWidth + 1) break;
      candidates[i].folded = true;
      paintColumn(candidates[i]);
    }

    var any = candidates.some(function (c) { return c.folded; });
    if (any) toggleCol.removeAttribute('data-dt-hidden');
    else toggleCol.setAttribute('data-dt-hidden', '');

    rows.forEach(function (row) {
      var cell = row.cells[0];
      if (!cell || !cell.classList.contains('dt-toggle-cell')) return;
      if (any) cell.removeAttribute('data-dt-hidden');
      else cell.setAttribute('data-dt-hidden', '');
      var btn = cell.querySelector('.dt-toggle');
      if (any && !btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dt-toggle';
        btn.setAttribute('aria-expanded', 'false');
        btn.setAttribute('aria-label', 'Show the hidden columns for this row');
        cell.appendChild(btn);
      }
    });

    if (!any) closeDetailsOf(rows);
    else detailOpen.slice().forEach(function (row) {
      if (row.hidden) closeDetail(row);
      else { closeDetail(row); openDetail(row); }
    });
  }

  function onToggleClick(event) {
    var btn = event.target.closest ? event.target.closest('.dt-toggle') : null;
    if (!btn || !body.contains(btn)) return;
    var row = btn.closest('tr');
    if (detailOpen.indexOf(row) > -1) closeDetail(row);
    else openDetail(row);
  }

  function openDetail(row) {
    var folded = cols.filter(function (c) { return c.folded && !c.hidden; });
    if (!folded.length) return;

    var tr = document.createElement('tr');
    tr.className = 'dt-detail';
    var td = document.createElement('td');
    td.colSpan = cols.length + offset();
    var list = document.createElement('dl');
    list.className = 'dt-detail__list';
    folded.forEach(function (col) {
      var dt = document.createElement('dt');
      dt.className = 'dt-detail__term';
      dt.textContent = col.label || col.key;
      var dd = document.createElement('dd');
      dd.className = 'dt-detail__value';
      var cell = cellsOf(row, col.index + offset());
      /* The cell's own nodes are moved nowhere: copying them would keep the
         badge and the avatar and would also give two elements one id. Text
         is the honest thing to show, so text is what it is.

         The READABLE text, not the exportable one. A detail row is the cell
         the reader cannot see any more, so it has to say what that cell
         says -- "3 Feb 2026" and not the 2026-02-03 underneath it that the
         filter and the CSV want. */
      var shown = cell ? cell.textContent.replace(/\s+/g, ' ').trim() : '';
      dd.textContent = shown || (cell ? cellText(cell) : '');
      list.appendChild(dt);
      list.appendChild(dd);
    });
    td.appendChild(list);
    tr.appendChild(td);
    row.parentNode.insertBefore(tr, row.nextSibling);
    row.__dtDetail = tr;
    detailOpen.push(row);

    var btn = row.querySelector('.dt-toggle');
    if (btn) {
      btn.setAttribute('aria-expanded', 'true');
      btn.setAttribute('aria-label', 'Hide the extra columns for this row');
    }
  }

  function closeDetail(row) {
    var at = detailOpen.indexOf(row);
    if (at > -1) detailOpen.splice(at, 1);
    if (row.__dtDetail && row.__dtDetail.parentNode) {
      row.__dtDetail.parentNode.removeChild(row.__dtDetail);
    }
    row.__dtDetail = null;
    var btn = row.querySelector('.dt-toggle');
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', 'Show the hidden columns for this row');
    }
  }

  function closeDetailsOf(list) {
    list.forEach(function (row) {
      if (row.hidden && row.__dtDetail) closeDetail(row);
    });
  }

  /* ====================================================================== *
     A url source
     ====================================================================== */

  function busy(on) {
    el.classList.toggle('is-busy', !!on);
    if (overlay) overlay.hidden = !on;
    table.setAttribute('aria-busy', on ? 'true' : 'false');
  }

  function load() {
    if (!remote) return;
    var mine = ++token;
    var params = {
      page: page,
      size: perPage,
      search: query,
      sort: sort.key || '',
      direction: sort.key ? sort.direction : ''
    };
    if (typeof opts.params === 'function') {
      params = merge(params, opts.params(state()) || {});
    }
    var pairs = [];
    Object.keys(params).forEach(function (k) {
      if (params[k] === '' || params[k] === null || params[k] === undefined) return;
      pairs.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
    });
    var target = opts.url + (opts.url.indexOf('?') > -1 ? '&' : '?') + pairs.join('&');

    if (controller) controller.abort();
    var signal = null;
    if (window.AbortController) {
      controller = new window.AbortController();
      signal = controller.signal;
    }

    busy(true);
    window.fetch(target, { signal: signal, headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) { answer(json, mine); })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return;
        if (mine !== token) return;
        busy(false);
        failed(err);
      });
  }

  function answer(json, mine) {
    if (mine !== token) return;
    busy(false);
    var data = json && (json.rows || json.data) || [];
    total = num(json && (json.total !== undefined ? json.total
               : (json.recordsFiltered !== undefined ? json.recordsFiltered
               : json.recordsTotal)), data.length);
    paintRows(data);
    collect();
    if (tableApi) tableApi.refresh();
    paintSort();
    apply();
    fold();
    say();
    emit(el, 'datatable:load',
      { rows: data.length, total: total, page: page, instance: api });
    if (typeof opts.onLoad === 'function') opts.onLoad(data, api);
  }

  function failed(err) {
    body.innerHTML = '';
    rows = [];
    matched = [];
    total = 0;
    var tr = document.createElement('tr');
    tr.className = 'dt-empty-row';
    var td = document.createElement('td');
    td.className = 'table-empty';
    td.colSpan = cols.length + offset();
    var title = document.createElement('span');
    title.className = 'table-empty__title';
    title.textContent = opts.errorText;
    td.appendChild(title);
    tr.appendChild(td);
    body.appendChild(tr);
    if (live) live.textContent = opts.errorText;
    emit(el, 'datatable:error', { error: err, instance: api });
  }

  /* ====================================================================== *
     Export
     ====================================================================== */

  /* The filtered set, not the page: a reader who searched for "overdue" and
     exported expects the overdue rows, not the first ten of them. */
  function exportRows() {
    return (remote ? rows : matched);
  }

  function exportCols() {
    return cols.filter(function (c) {
      return !c.hidden && !c.th.classList.contains('table-check') &&
             !c.th.classList.contains('table-actions');
    });
  }

  function quote(value) {
    var s = String(value === undefined || value === null ? '' : value);
    /* A leading =, +, - or @ is a formula to a spreadsheet, so it is given
       a quote that stops it being one and does not show in the cell. */
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function csv() {
    var use = exportCols();
    var lines = [use.map(function (c) { return quote(c.label); }).join(',')];
    exportRows().forEach(function (row) {
      lines.push(use.map(function (c) {
        return quote(cellText(cellsOf(row, c.index + offset())));
      }).join(','));
    });
    return lines.join('\r\n');
  }

  function tsv() {
    var use = exportCols();
    var lines = [use.map(function (c) { return c.label; }).join('\t')];
    exportRows().forEach(function (row) {
      lines.push(use.map(function (c) {
        return cellText(cellsOf(row, c.index + offset())).replace(/\t/g, ' ');
      }).join('\t'));
    });
    return lines.join('\n');
  }

  function download(text, name, type) {
    /* A BOM, or a spreadsheet opens a UTF-8 file as the local codepage and
       every accented name in it arrives broken. */
    var blob = new Blob(['﻿' + text], { type: type + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    /* Revoking in the same tick cancels the download in some browsers. */
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function copy(text) {
    if (window.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    /* The old way, for a page that is not on a secure origin. */
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); } catch (e) { /* nothing to do */ }
    document.body.removeChild(area);
    return Promise.resolve();
  }

  /* Printing builds a clean copy of the table in the page and lets a print
     stylesheet hide everything else. A new window would be simpler and is
     what most export plugins do; it is also the thing a popup blocker
     stops, which turns a button into one that silently does nothing. */
  function print() {
    var use = exportCols();
    var wrap = document.createElement('div');
    wrap.className = 'dt-print';

    var caption = table.querySelector('caption');
    if (caption) {
      var h = document.createElement('h1');
      h.className = 'dt-print__title';
      h.textContent = caption.textContent.trim();
      wrap.appendChild(h);
    }

    var copyTable = document.createElement('table');
    copyTable.className = 'table';
    var thead = copyTable.createTHead();
    var hr = thead.insertRow();
    use.forEach(function (c) {
      var th = document.createElement('th');
      th.setAttribute('scope', 'col');
      th.textContent = c.label;
      hr.appendChild(th);
    });
    var tbody = copyTable.createTBody();
    exportRows().forEach(function (row) {
      var tr = tbody.insertRow();
      use.forEach(function (c) {
        var td = tr.insertCell();
        td.textContent = cellText(cellsOf(row, c.index + offset()));
      });
    });
    wrap.appendChild(copyTable);
    document.body.appendChild(wrap);
    document.documentElement.setAttribute('data-dt-printing', '');

    function done() {
      document.documentElement.removeAttribute('data-dt-printing');
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      window.removeEventListener('afterprint', done);
    }
    window.addEventListener('afterprint', done);
    window.print();
    /* Safari has fired afterprint late enough to leave the page looking
       broken; a timer is the belt to that braces. */
    setTimeout(done, 2000);
  }

  function startExport() {
    toArray(el.querySelectorAll('[data-datatable-export]')).forEach(function (btn) {
      btn.addEventListener('click', onExportClick);
    });
  }

  function onExportClick(event) {
    doExport(event.currentTarget.getAttribute('data-datatable-export'));
  }

  function doExport(kind) {
    var event = emit(el, 'datatable:export',
      { kind: kind, rows: exportRows().length, instance: api });
    if (event.defaultPrevented) return api;
    if (kind === 'csv') download(csv(), opts.filename + '.csv', 'text/csv');
    else if (kind === 'copy') copy(tsv());
    else if (kind === 'print') print();
    else console.warn('DataTable: unknown export "' + kind + '"');
    return api;
  }

  /* ====================================================================== *
     The instance
     ====================================================================== */

  function state() {
    return {
      query: query, page: page, perPage: perPage, total: total,
      sort: { key: sort.key, direction: sort.direction }
    };
  }

  var api = {
    el: el,
    tableEl: table,

    search: function (value) {
      if (value === undefined) return query;
      if (input) {
        input.value = value;
        if (clearBtn) clearBtn.hidden = !value;
      }
      run(value);
      return api;
    },

    page: function (n) {
      if (n === undefined) return page;
      page = Math.min(Math.max(1, n), pages());
      if (remote) load();
      else { apply(); fold(); }
      return api;
    },

    pages: pages,
    total: function () { return total; },

    perPage: function (n) {
      if (n === undefined) return perPage;
      perPage = n;
      page = 1;
      if (sizeSelect) sizeSelect.value = String(n);
      if (remote) load();
      else { apply(); fold(); }
      return api;
    },

    rows: function () { return matched.slice(); },
    visible: function () {
      return matched.filter(function (row) { return !row.hidden; });
    },

    column: setColumn,
    columns: function () {
      return cols.map(function (c) {
        return {
          key: c.key, label: c.label, hidden: c.hidden,
          folded: c.folded, fixed: c.fixed, priority: c.priority
        };
      });
    },

    state: state,
    csv: csv,
    tsv: tsv,
    export: doExport,
    table: function () { return tableApi; },
    pager: function () { return pager; },

    reload: function () { if (remote) load(); return api; },

    refresh: function () {
      collect();
      if (tableApi) tableApi.refresh();
      cols.forEach(paintColumn);
      syncColumnMenu();
      apply();
      fold();
      return api;
    },

    destroy: function () {
      if (timer) clearTimeout(timer);
      if (controller) controller.abort();
      if (observer) observer.disconnect();
      else window.removeEventListener('resize', fold);
      if (input) {
        input.removeEventListener('input', onInput);
        input.removeEventListener('keydown', onSearchKey);
        if (clearBtn) clearBtn.removeEventListener('click', onClear);
      }
      var menu = colBox && colBox.querySelector('.dropdown-menu');
      if (menu) menu.removeEventListener('click', onColumnClick);
      toArray(el.querySelectorAll('[data-datatable-export]')).forEach(function (btn) {
        btn.removeEventListener('click', onExportClick);
      });
      if (sizeSelect) sizeSelect.removeEventListener('change', onSizeChange, true);
      if (pagerNav) pagerNav.removeEventListener('pagination:change', onPagerChange);
      table.removeEventListener('table:sort', onSorted);
      table.removeEventListener('table:select', syncCount);
      table.removeEventListener('click', onTableClickCapture, true);
      table.removeEventListener('click', onToggleClick);

      detailOpen.slice().forEach(closeDetail);
      emptyRow(false);
      rows.forEach(function (row) {
        row.hidden = false;
        row.removeAttribute('data-dt-stripe');
        toArray(row.cells).forEach(function (c) { c.removeAttribute('data-dt-hidden'); });
      });
      cols.forEach(function (c) { c.th.removeAttribute('data-dt-hidden'); });
      if (toggleCol) {
        if (toggleCol.parentNode) toggleCol.parentNode.removeChild(toggleCol);
        rows.forEach(function (row) {
          var cell = row.cells[0];
          if (cell && cell.classList.contains('dt-toggle-cell')) row.removeChild(cell);
        });
      }
      if (ownPager && pager) pager.destroy();
      if (ownTable && tableApi) tableApi.destroy();
      byElement.delete(el);
      return null;
    }
  };

  /* A url source has to know which key goes in which cell, and a page that
     wrote its own <thead> has already said: the sort key IS the column key,
     and the alignment is on the cell. Deriving them here is what lets an
     endpoint be added to a table that was markup a moment ago, which is the
     whole promise of three sources ending in one table. */
  function columnsFromHead() {
    return cols
      .filter(function (c) {
        return !c.th.classList.contains('table-check') &&
               !c.th.classList.contains('table-actions');
      })
      .map(function (c) {
        return {
          key: c.key,
          label: c.label,
          type: c.th.getAttribute('data-sort-type') || undefined,
          align: c.th.classList.contains('table-num') ? 'end' : undefined
        };
      });
  }

  /* ---- Wiring up --------------------------------------------------------- */
  if (opts.columns && (opts.rows || remote)) buildFromData();
  collect();
  if (remote && !opts.columns) opts.columns = columnsFromHead();

  /* A head that already says how it is sorted is honoured here too, so a
     server that rendered sorted markup is not contradicted on load. */
  toArray(table.querySelectorAll('thead th[data-sort]')).forEach(function (th) {
    var v = th.getAttribute('aria-sort');
    if (v === 'ascending' || v === 'descending') {
      sort = { key: th.getAttribute('data-sort'), direction: v };
    }
  });

  startTable();
  startSearch();
  startSizes();
  startColumnMenu();
  startExport();
  startFold();
  startPager();

  if (remote) {
    load();
  } else {
    apply();
    fold();
  }

  if (tableApi) {
    table.addEventListener('table:select', syncCount);
    syncCount();
  }

  byElement.set(el, api);
  return api;
}

function DataTable(options) {
  var opts = merge(DEFAULTS, options);
  var made = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-datatable]')).forEach(function (el) {
      var instance = create(el, opts);
      if (instance) made.push(instance);
    });
  }

  onReady(init);
  return made;
}

function get(ref) {
  if (!isBrowser) return null;
  var el = typeof ref === 'string' ? document.querySelector(ref) : ref;
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var wrap = el.closest ? el.closest('.datatable') : null;
  return (wrap && byElement.get(wrap)) || null;
}

DataTable.create = create;
DataTable.get = get;

export { DataTable, create, get };
export default DataTable;
