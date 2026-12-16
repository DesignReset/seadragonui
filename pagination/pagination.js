/*!
 * Pagination: build the number window, and keep the footer honest
 *
 * The stylesheet renders whatever page links you write, so a server that
 * already knows how to print them needs none of this. What this adds is the
 * part that is tedious and easy to get subtly wrong: choosing WHICH page
 * numbers to show out of forty, putting the gaps in the right places, naming
 * every link, and keeping "1-10 of 97" in step with the page and the rows
 * control beside it.
 *
 * Markup — the script fills the <ul>:
 *   <nav class="pagination" aria-label="Search results pages"
 *        data-pager data-pager-page="5" data-pager-pages="12">
 *     <ul class="pager"></ul>
 *   </nav>
 *
 * An empty <ul class="pager"> may be there or not; if it is, its classes are
 * KEPT, so the variant modifiers you put on it survive every rebuild. That
 * is why the list's contents are replaced rather than the list itself.
 *
 * Markup — a table footer. Give it a total and a page size and it works out
 * the page count, writes the range, and listens to the select:
 *   <div class="pager-foot">
 *     <label class="pager-rows">
 *       <span>Rows per page</span>
 *       <select class="pager-select">
 *         <option>10</option><option>25</option><option>50</option>
 *       </select>
 *     </label>
 *     <p class="pager-range" aria-live="polite"></p>
 *     <nav class="pagination" aria-label="Table pages"
 *          data-pager data-pager-total="97" data-pager-per-page="10">
 *       <ul class="pager pager--sm"></ul>
 *     </nav>
 *   </div>
 *
 * Usage:
 *   import { Pagination } from 'seadragonui';   // or 'seadragonui/pagination'
 *   Pagination();   // every [data-pager] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Pagination();</script>
 *
 *   Pagination.create(nav, options);    // or one pager
 *   Pagination.get(nav);                // the instance on a pager
 *
 * Options:
 *   Pagination({
 *     root:    document, // where to look for [data-pager]
 *     page:    1,
 *     pages:   0,        // or give total + perPage and let it divide
 *     total:   null,     // how many rows there are altogether
 *     perPage: null,     // how many are shown at once
 *     near:    1,        // pages either side of the current one
 *     edge:    1,        // pages pinned at each end
 *     href:    null,     // (page) => string. Given, the items are links;
 *                        // left null, they are buttons.
 *     labels:  { prev, next, page, current, rangeOf, empty },
 *     onChange: function (instance, detail) {}
 *   });
 *
 * data-pager-page, -pages, -total, -per-page, -near and -edge win over the
 * options, so one call serves a page of pagers that each sit on different
 * data.
 *
 * Each instance:
 *   { el, page(), pages(), perPage(), total(),
 *     go(), next(), prev(), setTotal(), setPerPage(), render(), destroy() }
 *
 * Events (bubble from the nav):
 *   'pagination:change'  detail: { pagination, page, pages, originalEvent }
 *
 * LINKS OR BUTTONS, AND WHO OWNS THE CLICK. With `href` set the items are
 * real <a href> — openable in a new tab, shareable, crawlable — and a click
 * follows the link, because that is what a link is for. To page in script
 * instead, CANCEL the pagination:change event: preventDefault() on it stops
 * the navigation and has the pager redraw itself in place. With no `href`
 * the items are <button type="button">, there is nowhere to navigate to, and
 * the pager always handles the click itself.
 *
 * THE GAP THAT STANDS FOR ONE PAGE IS NOT A GAP. If the numbers skip from 1
 * straight to 3, an ellipsis is hiding exactly one page — and it is wider
 * than the "2" it replaced, costs a reader the page they were looking for,
 * and gives nothing back. So a run of one is always printed as the number.
 * This is the detail most hand-rolled windows miss.
 *
 * FOCUS SURVIVES THE REBUILD. Pressing Next replaces every item in the list,
 * including the button that was just pressed, which would drop focus to the
 * document body and lose a keyboard reader their place. So the kind of item
 * that was focused is noted, and after the rebuild focus is put back on the
 * same kind — Next again, or, if Next has just become disabled because the
 * last page has been reached, the current page. The pointer never notices
 * this; the keyboard would notice nothing else.
 */
import { isBrowser, merge, toArray, emit, onReady, num, clamp } from '../_base/dom.js';

var ICONS = {
  prev: '<svg class="pager-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="m14 7-5 5 5 5"/></svg>',
  next: '<svg class="pager-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="m10 7 5 5-5 5"/></svg>'
};

var DEFAULTS = {
  root: null,
  page: 1,
  pages: 0,
  total: null,
  perPage: null,
  near: 1,
  edge: 1,
  href: null,
  labels: {
    prev: 'Previous page',
    next: 'Next page',
    page: 'Page %d',
    current: 'Page %d, current page',
    rangeOf: '%1–%2 of %3',
    empty: 'No rows'
  },
  onChange: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* Which page numbers to show. Returns numbers and the string 'gap'.

   The set is built first — the pinned ends, and the run around the current
   page — and then 1..pages is walked once. A stretch of missing pages
   becomes one gap, EXCEPT where the stretch is a single page, which is
   printed instead: an ellipsis standing in for one number is wider than
   the number and hides it for nothing. */
function windowOf(page, pages, near, edge) {
  var show = {};
  var i;

  for (i = 1; i <= Math.min(edge, pages); i++) show[i] = true;
  for (i = Math.max(1, pages - edge + 1); i <= pages; i++) show[i] = true;
  for (i = Math.max(1, page - near); i <= Math.min(pages, page + near); i++) show[i] = true;

  var out = [];
  var missing = [];

  for (i = 1; i <= pages; i++) {
    if (show[i]) {
      if (missing.length === 1) out.push(missing[0]);
      else if (missing.length > 1) out.push('gap');
      missing = [];
      out.push(i);
    } else {
      missing.push(i);
    }
  }
  if (missing.length === 1) out.push(missing[0]);
  else if (missing.length > 1) out.push('gap');

  return out;
}

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  opts.labels = merge(DEFAULTS.labels, options && options.labels);

  var total = num(el.getAttribute('data-pager-total'));
  var perPage = num(el.getAttribute('data-pager-per-page'));
  var pages = num(el.getAttribute('data-pager-pages'));
  var page = num(el.getAttribute('data-pager-page'));
  var near = num(el.getAttribute('data-pager-near'));
  var edge = num(el.getAttribute('data-pager-edge'));

  if (total === null) total = opts.total;
  if (perPage === null) perPage = opts.perPage;
  if (pages === null) pages = opts.pages;
  if (page === null) page = opts.page;
  if (near === null) near = opts.near;
  if (edge === null) edge = opts.edge;

  /* The rows control, if there is one, is the truth about the page size —
     a select showing 25 beside a pager built for 10 is a contradiction the
     reader can see. */
  var foot = el.closest ? el.closest('.pager-foot') : null;
  var select = foot ? foot.querySelector('.pager-select') : null;
  var rangeEl = foot ? foot.querySelector('.pager-range') : null;

  if (select && perPage === null) perPage = num(select.value);
  if (select && perPage !== null) select.value = String(perPage);

  var list = el.querySelector('ul.pager');
  /* Keep whatever classes are already on the list: the variant modifiers
     live there, and rebuilding the element instead of its contents would
     throw them away on the first click. */
  if (!list) {
    list = document.createElement('ul');
    list.className = 'pager';
    el.appendChild(list);
  }

  /* What had focus, so it can be given back after the rebuild. */
  var wanted = null;

  function count() {
    if (total !== null && perPage) return Math.max(1, Math.ceil(total / perPage));
    return Math.max(1, pages || 1);
  }

  function item(kind, n, label, current, disabled) {
    var li = document.createElement('li');
    var tag = (opts.href && !disabled) ? 'a' : (disabled ? 'span' : 'button');
    var node = document.createElement(tag);

    node.className = 'pager-link' + (kind === 'nav' ? ' pager-link--nav' : '');
    node.setAttribute('data-pager-goto', String(n));
    if (kind === 'nav') node.setAttribute('data-pager-dir', n < page ? 'prev' : 'next');

    if (tag === 'a') {
      node.setAttribute('href', opts.href(n));
      if (kind === 'nav') node.setAttribute('rel', n < page ? 'prev' : 'next');
    } else if (tag === 'button') {
      node.type = 'button';
    }

    if (disabled) {
      /* A <span> with no href: not focusable, not clickable. aria-hidden
         as well, because "Previous page, dimmed" is a thing to skip rather
         than a thing to hear — there is nowhere previous to go. */
      node.classList.add('is-disabled');
      node.setAttribute('aria-hidden', 'true');
    }

    if (current) node.setAttribute('aria-current', 'page');
    if (label) node.setAttribute('aria-label', label);

    if (kind === 'nav') node.innerHTML = n < page ? ICONS.prev : ICONS.next;
    else node.textContent = String(n);

    li.appendChild(node);
    return li;
  }

  function render() {
    var pageCount = count();
    page = clamp(page, 1, pageCount);

    var frag = document.createDocumentFragment();

    frag.appendChild(item('nav', page - 1, opts.labels.prev, false, page <= 1));

    windowOf(page, pageCount, near, edge).forEach(function (entry) {
      if (entry === 'gap') {
        var li = document.createElement('li');
        var span = document.createElement('span');
        span.className = 'pager-gap';
        span.setAttribute('aria-hidden', 'true');
        span.textContent = '…';
        li.appendChild(span);
        frag.appendChild(li);
        return;
      }
      var isCurrent = entry === page;
      var label = (isCurrent ? opts.labels.current : opts.labels.page)
        .replace('%d', String(entry));
      frag.appendChild(item('page', entry, label, isCurrent, false));
    });

    frag.appendChild(item('nav', page + 1, opts.labels.next, false, page >= pageCount));

    list.textContent = '';
    list.appendChild(frag);

    el.setAttribute('data-pager-page', String(page));
    el.setAttribute('data-pager-pages', String(pageCount));

    paintRange();
    refocus();
    return api;
  }

  function paintRange() {
    if (!rangeEl) return;
    if (total === null || !perPage) return;

    if (total === 0) {
      rangeEl.textContent = opts.labels.empty;
      return;
    }

    var from = (page - 1) * perPage + 1;
    var to = Math.min(total, page * perPage);

    rangeEl.textContent = typeof opts.labels.rangeOf === 'function'
      ? opts.labels.rangeOf(from, to, total)
      : opts.labels.rangeOf
        .replace('%1', String(from))
        .replace('%2', String(to))
        .replace('%3', String(total));
  }

  /* Put focus back on the same kind of control. Where that control has
     just become disabled — Next on the last page — it no longer exists to
     focus, so the current page takes it instead: still inside the pager,
     still where the reader was looking. */
  function refocus() {
    if (!wanted) return;
    var next = null;

    if (wanted === 'prev' || wanted === 'next') {
      next = list.querySelector('[data-pager-dir="' + wanted + '"]:not(.is-disabled)');
    }
    if (!next) next = list.querySelector('[aria-current="page"]');

    wanted = null;
    if (next && next.focus) next.focus();
  }

  function onClick(event) {
    var node = event.target.closest ? event.target.closest('.pager-link') : null;
    if (!node || !list.contains(node)) return;
    if (node.classList.contains('is-disabled') || node.disabled) return;

    var target = num(node.getAttribute('data-pager-goto'));
    if (target === null) return;

    var pageCount = count();
    target = clamp(target, 1, pageCount);
    if (target === page) {
      /* The current page is still a link, so that a keyboard reader has
         something to land on and aria-current has something to sit on.
         Clicking it should do nothing rather than reload. */
      event.preventDefault();
      return;
    }

    /* Only remember the focus target if the keyboard is what moved here.
       A mouse click that pulled focus into the pager should not leave a
       ring behind after the rebuild. */
    if (node.matches(':focus-visible')) {
      wanted = node.getAttribute('data-pager-dir') || 'page';
    }

    var detail = {
      pagination: api,
      page: target,
      pages: pageCount,
      originalEvent: event
    };
    var ev = emit(el, 'pagination:change', detail);

    if (typeof opts.onChange === 'function') opts.onChange(api, detail);

    /* A cancelled change means "stay here and redraw"; see the note above.
       With no href there is nothing to navigate to either way. */
    if (ev.defaultPrevented) event.preventDefault();
    if (!opts.href || ev.defaultPrevented) {
      page = target;
      render();
    }
  }

  function onSelect() {
    var size = num(select.value);
    if (!size) return;
    api.setPerPage(size);
  }

  var api = {
    el: el,

    page: function () { return page; },
    pages: function () { return count(); },
    perPage: function () { return perPage; },
    total: function () { return total; },

    go: function (n) {
      var target = clamp(num(n) || 1, 1, count());
      if (target === page) return api;
      page = target;
      render();

      var detail = { pagination: api, page: page, pages: count(), originalEvent: null };
      emit(el, 'pagination:change', detail);
      if (typeof opts.onChange === 'function') opts.onChange(api, detail);
      return api;
    },

    next: function () { return api.go(page + 1); },
    prev: function () { return api.go(page - 1); },

    setTotal: function (n) {
      total = num(n);
      /* Deleting rows can take the reader past the end. Landing on an
         empty last page looks like the table broke. */
      page = clamp(page, 1, count());
      return render();
    },

    /* Showing 50 instead of 10 moves which rows the reader is looking at.
       Keeping the FIRST of them on screen is the least surprising answer —
       staying on "page 5" would jump them four times as far down the
       table as they were. */
    setPerPage: function (n) {
      var size = num(n);
      if (!size || size === perPage) return api;

      var firstRow = perPage ? (page - 1) * perPage + 1 : 1;
      perPage = size;
      page = Math.max(1, Math.ceil(firstRow / perPage));
      page = clamp(page, 1, count());

      if (select) select.value = String(perPage);
      render();

      var detail = { pagination: api, page: page, pages: count(), originalEvent: null };
      emit(el, 'pagination:change', detail);
      if (typeof opts.onChange === 'function') opts.onChange(api, detail);
      return api;
    },

    render: render,

    destroy: function () {
      el.removeEventListener('click', onClick);
      if (select) select.removeEventListener('change', onSelect);
      byElement.delete(el);
      return null;
    }
  };

  el.addEventListener('click', onClick);
  if (select) select.addEventListener('change', onSelect);

  /* Two pagers on one page both announced as "pagination" is no help to
     anyone moving by landmark, and this one is a <nav>. */
  if (el.tagName === 'NAV' &&
      !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') &&
      window.console && console.warn) {
    console.warn('Pagination: this <nav> has no accessible name. Give it an aria-label ' +
      'saying what it pages, so two pagers on one page can be told apart.', el);
  }

  byElement.set(el, api);
  render();
  return api;
}

function Pagination(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-pager]')).forEach(function (el) {
      var inst = create(el, options);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

function get(el) {
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var nav = el.closest ? el.closest('[data-pager]') : null;
  return (nav && byElement.get(nav)) || null;
}

Pagination.create = create;
Pagination.get = get;

/* The window on its own, for a server-rendered pager that wants the same
   choice of numbers without the rest of this. */
Pagination.window = windowOf;

export { Pagination, create, get };
export default Pagination;
