/*!
 * Searchbox: a search field with results under it, or a command palette
 *
 * One component with two presentations. On a page it is an input with a panel
 * of results anchored under it; inside a .modal it is the command palette the
 * same markup opens with a key. The difference is where it sits, not what it
 * does, so there is one script, one set of classes and one set of events.
 *
 * Usage:
 *   <link rel="stylesheet" href="../seadragonui/field/field.css">
 *   <link rel="stylesheet" href="../seadragonui/kbd/kbd.css">
 *   <link rel="stylesheet" href="../seadragonui/search/search.css">
 *
 *   <form class="search" data-search action="/search" method="get">
 *     <div class="search-field">
 *       <svg class="search-icon" aria-hidden="true">...</svg>
 *       <input type="search" name="q" class="search-input" placeholder="Search">
 *     </div>
 *     <div class="search-panel" hidden>
 *       <div class="search-scroll">
 *         <div class="search-results">
 *           <div class="search-group">
 *             <span class="search-group__head">Pages</span>
 *             <a class="search-result" href="/billing">
 *               <span class="search-result__body">
 *                 <span class="search-result__label">Billing</span>
 *                 <span class="search-result__desc">Invoices and cards</span>
 *               </span>
 *             </a>
 *           </div>
 *         </div>
 *       </div>
 *       <div class="search-status"></div>
 *     </div>
 *   </form>
 *
 *   import { Search } from 'seadragonui';   // or 'seadragonui/search'
 *   Search();   // every [data-search] on the page
 *
 *   Script tag, no bundler. Floating UI places the floating element, and both
 *   of its files go above the bundle:
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.core.umd.min.js"></script>
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.dom.umd.min.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Search();</script>
 *
 *   The export is Search, after its folder. It used to be the global Searchbox.
 *   Modal comes with it, for a palette; the page still starts that itself with
 *   Modal().
 *
 * IT IS A FORM, AND THAT IS DELIBERATE. A panel of results under an input is
 * a JavaScript feature; there is no CSS-only version and pretending otherwise
 * would mean shipping a box that does nothing. A form with an `action` is a
 * working search before this file runs and after it fails, and the same
 * `action` is where Enter goes when no row is highlighted and where "see all
 * results" points. Nothing here has to be taught about your server.
 *
 * THREE SOURCES, ONE SHAPE. Results come from the markup (the rows you wrote
 * are the index, filtered in the browser), from `source`, a function given
 * the query that returns an array or a promise of one, or from `url`, which
 * this file fetches. They all end as the same rows with the same classes and
 * the same events, so a page can start with markup and move to an endpoint
 * without the rest of it noticing.
 *
 * THE HIGHLIGHT IS BUILT FROM TEXT NODES. Marking the matched run is where
 * search widgets grow their cross-site scripting bug: the query is the user's
 * own text, and `label.replace(q, '<mark>' + q + '</mark>')` through innerHTML
 * hands them the page. Everything here goes through createTextNode and a real
 * <mark> element, so a query of "<img onerror=...>" is five words on a row and
 * nothing else. Same rule for a remote result: label and description are set
 * with textContent, an icon's src and a row's href with setAttribute, and an
 * href whose scheme is not http, https, mailto, tel or relative is dropped.
 *
 * ARIA. The input is a role="combobox" with aria-expanded, aria-controls and
 * aria-activedescendant; the panel holds a role="listbox" of role="option"
 * rows, and a group of results is a role="group" labelled by its heading,
 * with the visible heading aria-hidden so the words are not announced twice.
 * This is APG's editable combobox, which the input here genuinely is -- unlike
 * Select, where the value had to be a flag or six chips and the pattern had
 * to give. Keyboard focus never enters the list: aria-activedescendant moves
 * instead, which is why the active row is painted from .is-active.
 *
 * THE TAB FILTERS ARE BUTTONS, NOT A TABLIST. They narrow one list rather
 * than swapping between panels, and the arrow keys in this popup already
 * belong to the results. They sit in a labelled role="group", one pressed at
 * a time. For a markup source the filtering happens here; for `source` and
 * `url` the active tab is passed on and your end decides what it means.
 *
 * Attributes, on the <form class="search">:
 *   data-search                  initialise this one
 *   data-search-url              endpoint to fetch; see the shape below
 *   data-search-min              characters before a search runs (default 1)
 *   data-search-debounce         milliseconds to wait for typing to stop (180)
 *   data-search-filter           'contains' (default) | 'starts'
 *   data-search-shortcut         'mod+k', '/', 'ctrl+shift+p' ...
 *   data-search-recent-key       localStorage key; absent means no recents
 *   data-search-highlight        'false' to leave the matched run unmarked
 *   data-search-placement        any Floating UI placement
 *   data-search-anchor           'false' to keep the CSS placement
 *
 * On a row: data-tab, data-keywords, data-query (a recent), aria-disabled.
 * On a group: data-tab. On a tab button: data-search-tab.
 *
 * The shape `url` and `source` return -- an array, or an object with a
 * `results` array. Every field but `label` is optional:
 *   { label, description, href, group, meta, icon, tab, disabled, id }
 *
 * API:
 *   Search(options)                initialise every [data-search] under root
 *   Search.create(el, options)     one form, returns the instance
 *   Search.get(ref)                the instance on a .search or a selector
 *   instance.query()               what is in the box
 *   instance.search(q)             put a query in and run it
 *   instance.results()             the visible row elements
 *   instance.tab() / setTab(v)     the active filter
 *   instance.open() / close() / isOpen()
 *   instance.clearRecent()         empty the stored recent queries
 *   instance.refresh()             re-read rows written into the markup
 *   instance.destroy()             unbind and put the markup back
 *
 * Events, all on the form and all bubbling: search:open, search:close,
 * search:query, search:results, search:select, search:error.
 */
import { isBrowser, merge, toArrayOrEmpty as toArray, emit, emitUncancelable, closest, onReady } from '../_base/dom.js';
import { Anchor } from '../_base/_anchor/anchor.js';
import { Modal } from '../modal/modal.js';

var DEFAULTS = {
  root: null,
  url: null,
  source: null,
  min: 1,
  debounce: 180,
  filter: 'contains',
  highlight: true,
  shortcut: null,
  recentKey: null,
  recentMax: 5,
  maxResults: 0,              // 0 is no cap
  emptyText: 'No results for',
  loadingText: 'Searching…',
  errorText: 'Something went wrong. Try again.',
  anchor: true,
  placement: 'bottom-start',
  offset: 6,
  onSelect: null,
  onQuery: null,
  onOpen: null,
  onClose: null,
  /* Floating UI itself, when it is not on window:
     import * as FloatingUIDOM from '@floating-ui/dom' */
  FloatingUIDOM: null
};

var NS = 'http://www.w3.org/2000/svg';
var CROSS = 'M6 6l12 12M18 6 6 18';
var ARROW = 'M5 12h14m-6-6 6 6-6 6';
var VARIANTS = ['sm', 'lg', 'soft', 'line', 'round'];
/* Anything else -- javascript:, data:, vbscript: -- is dropped. A relative
   path has no scheme and passes. */
var SAFE_SCHEME = /^(?:https?:|mailto:|tel:|[^a-z0-9+.-]|$)/i;
/* Asked when it is needed, because importing this file must not read window. */
function isMac() {
  return /mac|iphone|ipad|ipod/i.test(window.navigator.platform ||
                                      window.navigator.userAgent || '');
}

var seq = 0;
var openInstance = null;

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function icon(d, cls) {
  var s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2.2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  var p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  s.appendChild(p);
  return s;
}

/* A URL this component is willing to put in an href. The endpoint is the
   author's own, but "my own endpoint" is exactly what an attacker wants a
   stored record inside it to look like. */
function safeHref(url) {
  if (typeof url !== 'string') return null;
  var trimmed = url.replace(/[\u0000- ]/g, '');
  var scheme = trimmed.slice(0, trimmed.indexOf(':') + 1);
  if (!scheme) return url;                       // relative, which is fine
  return SAFE_SCHEME.test(scheme) ? url : null;
}

/* The ranges of `text` covered by any of the query's terms, merged, so an
   overlapping pair of terms marks one run rather than nesting. */
function ranges(text, terms) {
  var hay = text.toLowerCase(), out = [], i, t, at;
  for (i = 0; i < terms.length; i++) {
    t = terms[i];
    if (!t) continue;
    at = hay.indexOf(t);
    while (at > -1) {
      out.push([at, at + t.length]);
      at = hay.indexOf(t, at + 1);
    }
  }
  if (!out.length) return out;
  out.sort(function (a, b) { return a[0] - b[0]; });
  var merged = [out[0]];
  for (i = 1; i < out.length; i++) {
    var last = merged[merged.length - 1];
    if (out[i][0] <= last[1]) last[1] = Math.max(last[1], out[i][1]);
    else merged.push(out[i]);
  }
  return merged;
}

/* Text nodes and real <mark> elements, never innerHTML. The original text
   is cached on the element the first time, so this is also how it is put
   back when the query changes or clears. */
function highlight(el, terms) {
  if (!el) return;
  if (el.__text === undefined) el.__text = el.textContent;
  var text = el.__text;
  var parts = terms && terms.length ? ranges(text, terms) : [];
  el.textContent = '';
  if (!parts.length) { el.appendChild(document.createTextNode(text)); return; }
  var at = 0;
  parts.forEach(function (r) {
    if (r[0] > at) el.appendChild(document.createTextNode(text.slice(at, r[0])));
    var m = document.createElement('mark');
    m.className = 'search-mark';
    m.appendChild(document.createTextNode(text.slice(r[0], r[1])));
    el.appendChild(m);
    at = r[1];
  });
  if (at < text.length) el.appendChild(document.createTextNode(text.slice(at)));
}

/* 'mod+k' -> { mod: true, key: 'k' }. `mod` is Cmd on a Mac and Ctrl
   everywhere else, which is the only reason this is not just `ctrl`. */
function parseShortcut(spec) {
  if (!spec) return null;
  var out = { ctrl: false, meta: false, alt: false, shift: false, mod: false, key: '' };
  spec.toLowerCase().split('+').forEach(function (part) {
    part = part.trim();
    if (part === 'mod' || part === 'cmdctrl') out.mod = true;
    else if (part === 'ctrl' || part === 'control') out.ctrl = true;
    else if (part === 'meta' || part === 'cmd' || part === 'command') out.meta = true;
    else if (part === 'alt' || part === 'option') out.alt = true;
    else if (part === 'shift') out.shift = true;
    else if (part) out.key = part;
  });
  return out.key ? out : null;
}

function shortcutHit(sc, e) {
  if (!sc) return false;
  if ((e.key || '').toLowerCase() !== sc.key) return false;
  if (sc.mod && !(isMac() ? e.metaKey : e.ctrlKey)) return false;
  if (sc.ctrl && !e.ctrlKey) return false;
  if (sc.meta && !e.metaKey) return false;
  if (sc.alt && !e.altKey) return false;
  if (sc.shift && !e.shiftKey) return false;
  /* A bare key has to keep out of everything someone might be typing into,
     or "/" becomes impossible to write anywhere on the page. */
  if (!sc.mod && !sc.ctrl && !sc.meta && !sc.alt) {
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' ||
              t.tagName === 'SELECT' || t.isContentEditable)) return false;
  }
  return true;
}

function store(key) {
  /* Private browsing and a full quota both throw, and neither is a reason
     to take the component down with them. */
  return {
    read: function () {
      try {
        var raw = window.localStorage.getItem(key);
        var val = raw ? JSON.parse(raw) : [];
        return Object.prototype.toString.call(val) === '[object Array]' ? val : [];
      } catch (e) { return []; }
    },
    write: function (list) {
      try { window.localStorage.setItem(key, JSON.stringify(list)); }
      catch (e) { /* nothing worth doing about it */ }
    }
  };
}

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var id = 'search-' + (++seq);

  function data(name, fallback) {
    var v = el.getAttribute('data-search-' + name);
    return v === null ? fallback : v;
  }

  var input = el.querySelector('.search-input');
  if (!input) {
    console.warn('Search: no .search-input inside', el);
    return null;
  }
  var panel = el.querySelector('.search-panel');
  if (!panel) {
    console.warn('Search: no .search-panel inside', el);
    return null;
  }

  var field = el.querySelector('.search-field') || input.parentNode;
  var list = panel.querySelector('.search-results');
  var status = panel.querySelector('.search-status');
  var idleBox = panel.querySelector('.search-idle');
  var recentBox = panel.querySelector('[data-search-recent]');
  var recentList = recentBox
    ? (recentBox.querySelector('.search-recent__list') || recentBox) : null;
  var recentClear = panel.querySelector('[data-search-recent-clear]');
  var tabs = toArray(panel.querySelectorAll('[data-search-tab]'));
  var clearBtn = el.querySelector('.search-clear');
  var hint = el.querySelector('.search-hint');
  var allLink = panel.querySelector('.search-foot__all');
  var scroll = panel.querySelector('.search-scroll') || panel;

  if (!list) {
    list = document.createElement('div');
    list.className = 'search-results';
    scroll.appendChild(list);
  }

  var url = data('url', opts.url);
  var source = typeof opts.source === 'function' ? opts.source : null;
  var remote = !!(url || source);
  var min = parseInt(data('min', opts.min), 10);
  if (isNaN(min)) min = DEFAULTS.min;
  var wait = parseInt(data('debounce', opts.debounce), 10);
  if (isNaN(wait)) wait = DEFAULTS.debounce;
  var filterMode = data('filter', opts.filter);
  var wantMark = data('highlight', String(opts.highlight)) !== 'false';
  var placement = data('placement', opts.placement);
  var wantAnchor = data('anchor', String(opts.anchor)) !== 'false';
  var shortcut = parseShortcut(data('shortcut', opts.shortcut));
  var recentKey = data('recent-key', opts.recentKey);
  var recent = recentKey ? store(recentKey) : null;

  /* Inside a dialog the panel is the dialog's lower half, not a popup: it
     never hides, never anchors, and Escape belongs to modal.js. */
  var dialog = closest(el, '[data-modal]');
  var palette = !!dialog || el.classList.contains('search--palette');

  /* ---- Wiring the markup up ---------------------------------------------- */
  el.classList.add('search');
  toArray(el.classList).forEach(function (c) {
    if (c.indexOf('input--') === 0 && VARIANTS.indexOf(c.slice(7)) > -1) {
      el.classList.add('search--' + c.slice(7));
    }
  });

  /* THE SCROLLER IS THE LISTBOX, not the results region, because the rows an
     empty box shows -- recent queries, somewhere to jump to -- have to be
     reachable with the arrow keys too, and aria-activedescendant may only
     point inside the element aria-controls names. So both regions live in
     one listbox and are marked presentation, which is what a wrapper that
     exists for layout should say about itself. Everything below the listbox
     is then a group or an option, and nothing else: the status line sits
     outside the scroller for the same reason. */
  if (!panel.id) panel.id = id + '-panel';
  if (!scroll.id) scroll.id = id + '-list';
  scroll.setAttribute('role', 'listbox');
  if (!scroll.hasAttribute('aria-label') && !scroll.hasAttribute('aria-labelledby')) {
    scroll.setAttribute('aria-label', 'Search results');
  }
  list.setAttribute('role', 'presentation');
  if (idleBox) idleBox.setAttribute('role', 'presentation');

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', palette ? 'true' : 'false');
  input.setAttribute('aria-controls', scroll.id);
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('autocapitalize', 'none');
  input.setAttribute('spellcheck', 'false');
  if (!input.hasAttribute('aria-label') && !input.hasAttribute('aria-labelledby') &&
      !(input.id && document.querySelector('label[for="' + input.id + '"]'))) {
    input.setAttribute('aria-label', 'Search');
  }

  /* The live region is the status line, so "no results" and an error reach
     a screen reader without moving focus. polite, because the user is still
     typing and assertive would interrupt every keystroke. */
  if (status) {
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
  }

  var spinner = el.querySelector('.search-spinner');
  if (!spinner) {
    spinner = document.createElement('span');
    spinner.className = 'search-spinner';
    spinner.setAttribute('aria-hidden', 'true');
    field.insertBefore(spinner, clearBtn || hint || null);
  }

  if (clearBtn) {
    clearBtn.type = 'button';
    if (!clearBtn.getAttribute('aria-label')) clearBtn.setAttribute('aria-label', 'Clear search');
    if (!clearBtn.firstChild) clearBtn.appendChild(icon(CROSS));
    clearBtn.hidden = !input.value;
  }

  /* "Ctrl K" is wrong on a Mac and "⌘ K" is wrong everywhere else, and the
     hint is the one place the kit tells somebody which key to press. */
  if (hint && shortcut && shortcut.mod && isMac()) {
    hint.textContent = hint.textContent.replace(/ctrl/i, '⌘');
  }

  /* ---- State ------------------------------------------------------------- */
  var rows = [];              // result rows, authored or built
  var idleRows = [];          // the rows an empty box shows
  var authored = [];          // the rows that were in the markup
  var active = null;
  var terms = [];
  var tab = '';
  var timer = null;
  var controller = null;      // the fetch in flight
  var token = 0;              // guards an out-of-order source promise
  var anchored = null;
  var closing = null;
  var lastQuery = null;

  function state(name) { panel.setAttribute('data-state', name); }
  function stateIs(name) { return panel.getAttribute('data-state') === name; }

  function loading(on) {
    el.classList.toggle('is-loading', !!on);
    input.setAttribute('aria-busy', on ? 'true' : 'false');
  }

  /* ---- Indexing the markup ----------------------------------------------- */
  /* The rows you wrote are the index. Nothing is copied into an array of
     objects, because then an avatar or a badge inside a row would have to be
     described in that array too -- the same reason Transfer moves your node
     instead of re-rendering one. */
  function indexRow(row, n) {
    if (!row.id) row.id = id + '-r' + n;
    row.setAttribute('role', 'option');
    if (!row.hasAttribute('aria-selected')) row.setAttribute('aria-selected', 'false');
    /* A row is reachable by pointer and by the arrow keys, never by Tab:
       the listbox has no tab stop of its own. */
    row.setAttribute('tabindex', '-1');
    var label = row.querySelector('.search-result__label');
    var desc = row.querySelector('.search-result__desc');
    var meta = row.querySelector('.search-result__meta');
    row.__label = label;
    row.__desc = desc;
    row.__group = closest(row, '.search-group');
    row.__tab = row.getAttribute('data-tab') ||
                (row.__group ? row.__group.getAttribute('data-tab') : '') || '';
    row.__text = [
      label ? label.textContent : row.textContent,
      desc ? desc.textContent : '',
      meta ? meta.textContent : '',
      row.getAttribute('data-keywords') || ''
    ].join(' ').toLowerCase();
    if (!row.querySelector('.search-result__go')) {
      row.appendChild(icon(ARROW, 'search-result__go'));
    }
    return row;
  }

  function collect() {
    var n = 0;
    rows = toArray(list.querySelectorAll('.search-result')).map(function (r) {
      return indexRow(r, n++);
    });
    idleRows = idleBox
      ? toArray(idleBox.querySelectorAll('.search-result')).map(function (r) {
          return indexRow(r, 'i' + (n++));
        })
      : [];
    return rows;
  }

  /* ---- Building a remote row --------------------------------------------- */
  function build(item, n) {
    var href = safeHref(item.href);
    var row = document.createElement(href ? 'a' : 'div');
    row.className = 'search-result';
    if (href) row.setAttribute('href', href);
    if (item.id) row.setAttribute('data-id', String(item.id));
    if (item.tab) row.setAttribute('data-tab', String(item.tab));
    if (item.disabled) row.setAttribute('aria-disabled', 'true');

    if (item.icon) {
      var box = document.createElement('span');
      box.className = 'search-result__icon';
      var img = document.createElement('img');
      var src = safeHref(item.icon);
      if (src) img.setAttribute('src', src);
      img.setAttribute('alt', '');
      box.appendChild(img);
      row.appendChild(box);
    }

    var body = document.createElement('span');
    body.className = 'search-result__body';
    var lab = document.createElement('span');
    lab.className = 'search-result__label';
    lab.textContent = item.label === undefined ? '' : String(item.label);
    body.appendChild(lab);
    if (item.description) {
      var d = document.createElement('span');
      d.className = 'search-result__desc';
      d.textContent = String(item.description);
      body.appendChild(d);
    }
    row.appendChild(body);

    if (item.meta) {
      var m = document.createElement('span');
      m.className = 'search-result__meta';
      m.textContent = String(item.meta);
      row.appendChild(m);
    }
    return indexRow(row, n);
  }

  /* Groups keep the order the source sent them in, which is the only order
     a remote source can be assumed to have meant. */
  function paintRemote(items) {
    list.textContent = '';
    rows = [];
    var groups = {}, n = 0;
    items.forEach(function (item) {
      var row = build(item, n++);
      var name = item.group ? String(item.group) : '';
      var into = list;
      if (name) {
        if (!groups[name]) {
          var g = document.createElement('div');
          g.className = 'search-group';
          g.setAttribute('role', 'group');
          g.setAttribute('aria-label', name);
          var head = document.createElement('span');
          head.className = 'search-group__head';
          head.setAttribute('aria-hidden', 'true');
          head.textContent = name;
          g.appendChild(head);
          list.appendChild(g);
          groups[name] = g;
        }
        into = groups[name];
      }
      into.appendChild(row);
      row.__group = into === list ? null : into;
      rows.push(row);
    });
  }

  /* ---- Matching ---------------------------------------------------------- */
  function split(q) {
    return q.toLowerCase().split(/\s+/).filter(function (t) { return !!t; });
  }

  function hit(row) {
    return (!tab || row.__tab === tab) && hit2(row);
  }

  /* Whatever is on screen right now, which is the idle rows while the box is
     empty and the result rows otherwise. The arrow keys walk one list, and
     it is always the one being looked at. */
  function shown() {
    var from = stateIs('idle') ? idleRows : rows;
    return from.filter(function (r) {
      /* The row and its group, not offsetParent: this runs on every
         keystroke over every row, and offsetParent forces a layout. */
      return !r.hidden && !(r.__group && r.__group.hidden) &&
             r.getAttribute('aria-disabled') !== 'true';
    });
  }

  /* ---- Painting ---------------------------------------------------------- */
  function apply(local) {
    var kept = 0;
    rows.forEach(function (row) {
      /* A remote answer is not filtered again here. The query and the tab
         both went out with the request, so whatever came back is the
         answer -- and re-checking row.__tab would hide the lot the moment
         an endpoint did not echo a `tab` field back. */
      var ok = local ? hit(row) : true;
      if (ok && opts.maxResults && kept >= opts.maxResults) ok = false;
      row.hidden = !ok;
      if (ok) kept++;
      if (wantMark) {
        highlight(row.__label, ok ? terms : []);
        highlight(row.__desc, ok ? terms : []);
      }
    });

    /* A group with nothing left in it goes too, heading and all. */
    toArray(list.querySelectorAll('.search-group')).forEach(function (g) {
      g.hidden = !toArray(g.querySelectorAll('.search-result')).some(function (r) {
        return !r.hidden;
      });
    });

    counts();
    return kept;
  }

  /* Deliberately not part of apply(). Which rows are on screen depends on
     the panel's state — idle shows one list, results the other — and the
     state is only settled once a query has been answered. Choosing the
     active row inside apply() meant reading the state one step before it
     changed, so the first query of every box highlighted nothing and left
     aria-activedescendant unset. Callers set the state, then call this. */
  function syncActive() {
    var vis = shown();
    if (!active || vis.indexOf(active) < 0) setActive(vis[0] || null);
  }

  /* Only a markup source can know these: it holds every row. A remote one
     has been shown the answer to one question and would be guessing. */
  function counts() {
    if (remote) return;
    tabs.forEach(function (btn) {
      var slot = btn.querySelector('.search-tab__count');
      if (!slot) return;
      var value = btn.getAttribute('data-search-tab') || '';
      slot.textContent = rows.filter(function (r) {
        return (!value || r.__tab === value) && (!terms.length || hit2(r));
      }).length;
    });
  }

  /* hit() with the tab taken out of it, so a tab's own count is not always
     the count of the tab that happens to be active. */
  function hit2(row) {
    if (!terms.length) return true;
    if (typeof opts.filter === 'function') return !!opts.filter(row, terms.join(' '));
    return terms.every(function (t) {
      return filterMode === 'starts'
        ? row.__text.split(/\s+/).some(function (w) { return w.indexOf(t) === 0; })
        : row.__text.indexOf(t) > -1;
    });
  }

  function say(kind, query) {
    if (!status) return;
    status.textContent = '';
    if (kind === 'loading') { status.textContent = opts.loadingText; return; }
    if (kind === 'error') { status.textContent = opts.errorText; return; }
    status.appendChild(document.createTextNode(opts.emptyText + ' '));
    var term = document.createElement('span');
    term.className = 'search-status__term';
    /* textContent, so a query of "<img onerror=...>" is a line of text. */
    term.textContent = '“' + query + '”';
    status.appendChild(term);
  }

  /* ---- The active row ---------------------------------------------------- */
  function setActive(row, noScroll) {
    if (active) {
      active.classList.remove('is-active');
      active.setAttribute('aria-selected', 'false');
    }
    active = row || null;
    if (!active) { input.removeAttribute('aria-activedescendant'); return; }
    active.classList.add('is-active');
    active.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', active.id);
    /* Not when the pointer put us here: scrolling the list under a
       stationary mouse moves a different row beneath it, which moves the
       list again. noScroll is how that loop is not written. */
    if (!noScroll && active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
  }

  function move(delta) {
    var vis = shown();
    if (!vis.length) return;
    var i = vis.indexOf(active);
    if (i < 0) i = delta > 0 ? -1 : 0;
    var next = i + delta;
    /* Wrapping, because a palette is a short list you cycle rather than a
       document you scroll to the end of. */
    if (next < 0) next = vis.length - 1;
    if (next > vis.length - 1) next = 0;
    setActive(vis[next]);
  }

  /* ---- Recent queries ----------------------------------------------------- */
  function remember(q) {
    if (!recent || !q) return;
    var list2 = recent.read().filter(function (x) { return x !== q; });
    list2.unshift(q);
    recent.write(list2.slice(0, opts.recentMax));
    paintRecent();
  }

  /* The whole block goes when there is nothing in it, heading and clear
     button included — a "Recent" heading over nothing is worse than no
     heading. That is why the rows go in .search-recent__list and not
     straight into the block. */
  function paintRecent() {
    if (!recent || !recentList) return;
    var items = recent.read();
    recentList.textContent = '';
    recentBox.hidden = !items.length;
    items.forEach(function (q) {
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'search-result';
      row.setAttribute('data-query', q);
      var body = document.createElement('span');
      body.className = 'search-result__body';
      var lab = document.createElement('span');
      lab.className = 'search-result__label';
      lab.textContent = q;
      body.appendChild(lab);
      row.appendChild(body);
      recentList.appendChild(row);
    });
    /* The rows are new elements every time, so the index has to be told. */
    collect();
  }

  /* ---- Running a query ---------------------------------------------------- */
  function finish(items, query, mine) {
    if (mine !== token) return;             // a newer query already won
    loading(false);
    paintRemote(items);
    var kept = apply(false);
    if (kept) { state('results'); }
    else { say('empty', query); state('empty'); }
    syncActive();
    emitUncancelable(el, 'search:results', { query: query, count: kept, instance: api });
  }

  function failed(err, query, mine) {
    if (mine !== token) return;
    loading(false);
    say('error');
    state('error');
    emitUncancelable(el, 'search:error', { query: query, error: err, instance: api });
  }

  function run(query) {
    /* This answer is newer than any query still waiting for typing to stop.
       Left running, that one would refill a box that has been cleared. */
    if (timer) { window.clearTimeout(timer); timer = null; }

    terms = split(query);
    lastQuery = query;

    if (query.length < min) {
      /* Below the minimum there is nothing to search for, so the box shows
         whatever it shows when empty rather than an empty result list. */
      token++;
      if (controller) { controller.abort(); controller = null; }
      loading(false);
      if (!remote) apply(true);
      state('idle');
      syncActive();
      if (!idleBox && !palette) close();
      return;
    }

    emitUncancelable(el, 'search:query', { query: query, tab: tab, instance: api });
    if (typeof opts.onQuery === 'function') opts.onQuery(query, api);

    if (!remote) {
      var kept = apply(true);
      if (kept) state('results');
      else { say('empty', query); state('empty'); }
      syncActive();
      emitUncancelable(el, 'search:results', { query: query, count: kept, instance: api });
      return;
    }

    var mine = ++token;
    loading(true);
    /* The word "Searching" only replaces rows that are not worth keeping.
       With older results still on screen the spinner carries the news and
       the list stays readable. */
    if (!shown().length) { say('loading'); state('loading'); }

    if (source) {
      var out;
      try { out = opts.source(query, { tab: tab, instance: api }); }
      catch (err) { failed(err, query, mine); return; }
      if (out && typeof out.then === 'function') {
        out.then(function (res) { finish(normalise(res), query, mine); },
                 function (err) { failed(err, query, mine); });
      } else {
        finish(normalise(out), query, mine);
      }
      return;
    }

    if (controller) controller.abort();
    var signal = null;
    if (window.AbortController) {
      controller = new window.AbortController();
      signal = controller.signal;
    }
    var target = url + (url.indexOf('?') > -1 ? '&' : '?') +
                 'q=' + encodeURIComponent(query) +
                 (tab ? '&tab=' + encodeURIComponent(tab) : '');
    window.fetch(target, { signal: signal, headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('Search: ' + res.status + ' from ' + url);
        return res.json();
      })
      .then(function (json) { finish(normalise(json), query, mine); })
      .catch(function (err) {
        /* An abort is this component replacing its own question, not a
           failure anybody needs told about. */
        if (err && err.name === 'AbortError') return;
        failed(err, query, mine);
      });
  }

  function normalise(res) {
    if (!res) return [];
    if (Object.prototype.toString.call(res) === '[object Array]') return res;
    if (Object.prototype.toString.call(res.results) === '[object Array]') return res.results;
    console.warn('Search: expected an array or { results: [...] }, got', res);
    return [];
  }

  /* ---- Opening and closing ------------------------------------------------ */
  function isOpen() { return palette || !panel.hidden; }

  function open() {
    if (palette || isOpen()) return;
    /* Nothing to show and nothing to say: an empty box with no idle region
       should not drop a blank card over the page. */
    if (!idleBox && input.value.length < min) return;
    if (openInstance && openInstance !== api) openInstance.close();
    panel.hidden = false;
    el.style.setProperty('--search-panel-w', field.offsetWidth + 'px');
    if (closing) { closing.destroy(); closing = null; }
    if (wantAnchor) {
      anchored = Anchor.attach(field, panel, {
        placement: placement,
        offset: opts.offset,
        FloatingUIDOM: opts.FloatingUIDOM
      });
    }
    el.classList.add('is-open');
    input.setAttribute('aria-expanded', 'true');
    openInstance = api;
    if (typeof opts.onOpen === 'function') opts.onOpen(api);
    emitUncancelable(el, 'search:open', { instance: api });
  }

  function close() {
    if (palette || panel.hidden) return;
    /* Released, not destroyed, and released before the panel is hidden: the
       release reads how long the panel still has to animate out, and one
       already switched to display: none has nothing to tell it. */
    if (anchored) { anchored.release(); closing = anchored; anchored = null; }
    panel.hidden = true;
    el.classList.remove('is-open');
    input.setAttribute('aria-expanded', 'false');
    setActive(null);
    if (openInstance === api) openInstance = null;
    if (typeof opts.onClose === 'function') opts.onClose(api);
    emitUncancelable(el, 'search:close', { instance: api });
  }

  /* ---- Choosing ----------------------------------------------------------- */
  function choose(row, viaKeyboard) {
    if (!row || row.getAttribute('aria-disabled') === 'true') return;

    /* A recent-query row is not a result: it refills the box and searches
       again, which is the only thing a stored query can mean. */
    var q = row.getAttribute('data-query');
    if (q !== null) {
      input.value = q;
      if (clearBtn) clearBtn.hidden = !q;
      run(q);
      input.focus();
      return;
    }

    remember(lastQuery);
    var evt = emit(el, 'search:select', {
      result: row,
      href: row.getAttribute('href') || null,
      query: lastQuery,
      instance: api
    });
    if (typeof opts.onSelect === 'function') opts.onSelect(row, api);
    if (evt.defaultPrevented) return false;

    if (dialog && Modal.get(dialog)) Modal.get(dialog).close();
    else close();

    /* Only the keyboard needs this. A pointer on an <a> has already
       navigated by the time anything here runs. */
    var href = row.getAttribute('href');
    if (viaKeyboard && href) window.location.href = href;
  }

  /* ---- Keys ---------------------------------------------------------------- */
  function onKey(e) {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!isOpen()) { open(); setActive(shown()[0] || null); } else move(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (!isOpen()) { open(); setActive(shown()[0] || null); } else move(-1);
        break;
      case 'PageDown': e.preventDefault(); move(10); break;
      case 'PageUp':   e.preventDefault(); move(-10); break;
      case 'Enter':
        /* With a row highlighted, go to it. With none, the form submits to
           its own action, which is the whole-results page. */
        if (active && !active.hidden) { e.preventDefault(); choose(active, true); }
        break;
      case 'Escape':
        /* Two steps, because one Escape that both clears and closes makes a
           mistyped query cost the whole palette. Inside a dialog the second
           one is left alone, so modal.js closes it -- and the first is
           stopped here rather than only prevented, because modal.js listens
           on the dialog itself and does not read defaultPrevented. */
        if (input.value) {
          e.preventDefault();
          e.stopPropagation();
          clear();
        } else if (!palette) {
          e.preventDefault();
          close();
        }
        break;
      case 'Tab':
        if (!palette) close();
        break;
    }
  }

  function clear() {
    input.value = '';
    if (clearBtn) clearBtn.hidden = true;
    run('');
    input.focus();
  }

  /* ---- Events --------------------------------------------------------------- */
  function onInput() {
    if (clearBtn) clearBtn.hidden = !input.value;
    open();
    if (timer) window.clearTimeout(timer);
    var value = input.value;
    /* Clearing the box answers at once: there is no request to wait for and
       no flicker to avoid, and a delay there just feels broken. */
    if (!value) { run(''); return; }
    timer = window.setTimeout(function () { run(value); }, wait);
  }

  function onFocus() { open(); }

  function onPanelDown(e) {
    /* Keeps the caret in the box, so the click that follows still lands on
       a row rather than on a panel a blur has already closed. */
    if (!closest(e.target, '.search-tab')) e.preventDefault();
  }

  function onPanelClick(e) {
    var t = closest(e.target, '.search-tab');
    if (t) { setTab(t.getAttribute('data-search-tab') || ''); input.focus(); return; }
    var row = closest(e.target, '.search-result');
    if (!row) return;
    setActive(row);
    /* The page took the row over, so a row that is a link must not be
       followed either. */
    if (choose(row, false) === false) e.preventDefault();
  }

  /* mousemove, not mouseover: scrolling a list under a still pointer fires
     mouseover on whatever slides beneath it, and the row the keyboard is on
     would be taken away mid-press by a mouse nobody touched. */
  function onPanelMove(e) {
    var row = closest(e.target, '.search-result');
    if (row && !row.hidden && row !== active) setActive(row, true);
  }

  function onClearClick(e) { e.preventDefault(); clear(); }

  function onRecentClear(e) {
    e.preventDefault();
    e.stopPropagation();        // the panel's click handler must not read it as a row
    if (recent) { recent.write([]); paintRecent(); }
    input.focus();
  }

  function onSubmit(e) {
    /* No action means there is no page of full results to go to, so the
       submit is the page's to handle. */
    remember(input.value);
    if (!el.getAttribute('action')) e.preventDefault();
    close();
  }

  function onDocClick(e) {
    if (!palette && isOpen() && !el.contains(e.target)) close();
  }

  function onDocKey(e) {
    if (!shortcutHit(shortcut, e)) return;
    e.preventDefault();
    if (dialog) {
      var m = Modal.get(dialog);
      if (m && m.isOpen && m.isOpen()) return;
      Modal.open(dialog);
      return;
    }
    input.focus();
    input.select();
    open();
  }

  function setTab(value) {
    tab = value || '';
    tabs.forEach(function (btn) {
      btn.setAttribute('aria-pressed',
        (btn.getAttribute('data-search-tab') || '') === tab ? 'true' : 'false');
    });
    /* A markup source re-filters what is already here; a remote one has to
       ask again, because the tab is part of the question. */
    if (!remote) {
      if (input.value.length >= min) {
        var kept = apply(true);
        if (kept) state('results');
        else { say('empty', input.value); state('empty'); }
      } else {
        apply(true);
      }
      syncActive();
    } else if (input.value.length >= min) {
      run(input.value);
    }
  }

  input.addEventListener('input', onInput);
  input.addEventListener('keydown', onKey);
  input.addEventListener('focus', onFocus);
  panel.addEventListener('mousedown', onPanelDown);
  panel.addEventListener('click', onPanelClick);
  panel.addEventListener('mousemove', onPanelMove);
  if (clearBtn) clearBtn.addEventListener('click', onClearClick);
  if (recentClear) recentClear.addEventListener('click', onRecentClear);
  el.addEventListener('submit', onSubmit);
  document.addEventListener('click', onDocClick);
  if (shortcut) document.addEventListener('keydown', onDocKey);

  function onAllClick() {
    if (typeof el.requestSubmit === 'function') el.requestSubmit();
    else el.submit();
  }

  if (allLink && !allLink.getAttribute('href') && el.getAttribute('action')) {
    allLink.addEventListener('click', onAllClick);
  }

  collect();
  authored = rows.slice();
  tabs.forEach(function (btn) {
    if (!btn.hasAttribute('aria-pressed')) {
      btn.setAttribute('aria-pressed', (btn.getAttribute('data-search-tab') || '') === '' ? 'true' : 'false');
    }
    if ((btn.getAttribute('aria-pressed') === 'true')) tab = btn.getAttribute('data-search-tab') || '';
  });
  paintRecent();
  state('idle');
  if (!remote) apply(true);
  syncActive();
  if (input.value) run(input.value);

  /* ---- API ---------------------------------------------------------------- */
  function destroy() {
    close();
    if (timer) window.clearTimeout(timer);
    if (controller) { controller.abort(); controller = null; }
    token++;                    // an answer still on its way is nobody's now
    if (anchored) { anchored.destroy(); anchored = null; }
    if (closing) { closing.destroy(); closing = null; }
    input.removeEventListener('input', onInput);
    input.removeEventListener('keydown', onKey);
    input.removeEventListener('focus', onFocus);
    panel.removeEventListener('mousedown', onPanelDown);
    panel.removeEventListener('click', onPanelClick);
    panel.removeEventListener('mousemove', onPanelMove);
    if (clearBtn) clearBtn.removeEventListener('click', onClearClick);
    if (recentClear) recentClear.removeEventListener('click', onRecentClear);
    el.removeEventListener('submit', onSubmit);
    document.removeEventListener('click', onDocClick);
    if (shortcut) document.removeEventListener('keydown', onDocKey);
    if (allLink) allLink.removeEventListener('click', onAllClick);

    /* The marks came from here, so they go from here: every cached original
       is put back and the rows are the ones the page was written with. */
    authored.forEach(function (row) {
      highlight(row.__label, []);
      highlight(row.__desc, []);
      row.hidden = false;
      row.removeAttribute('role');
      row.removeAttribute('aria-selected');
      row.removeAttribute('tabindex');
      row.classList.remove('is-active');
      var go = row.querySelector('.search-result__go');
      if (go) go.parentNode.removeChild(go);
    });
    ['role', 'aria-expanded', 'aria-controls', 'aria-autocomplete',
     'aria-activedescendant', 'aria-busy'].forEach(function (a) {
      input.removeAttribute(a);
    });
    el.classList.remove('is-open', 'is-loading');
    if (openInstance === api) openInstance = null;
    byElement.delete(el);
  }

  var api = {
    el: el,
    input: input,
    panel: panel,
    isOpen: isOpen,
    open: function () { open(); return api; },
    close: function () { close(); return api; },
    query: function () { return input.value; },
    search: function (q) {
      input.value = q === undefined || q === null ? '' : String(q);
      if (clearBtn) clearBtn.hidden = !input.value;
      open();
      run(input.value);
      return api;
    },
    results: shown,
    tab: function () { return tab; },
    setTab: function (v) { setTab(v); return api; },
    clearRecent: function () {
      if (recent) { recent.write([]); paintRecent(); }
      return api;
    },
    refresh: function () {
      collect();
      authored = rows.slice();
      if (!remote) apply(true);
      return api;
    },
    destroy: destroy
  };

  byElement.set(el, api);
  return api;
}

function Search(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-search]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

function get(ref) {
  if (!isBrowser || !ref) return null;
  if (typeof ref === 'string') ref = document.querySelector(ref);
  return ref ? (byElement.get(ref) || null) : null;
}

Search.create = create;
Search.get = get;

export { Search, create, get };
export default Search;
