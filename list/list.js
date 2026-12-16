/*!
 * List: selection
 *
 * Most lists need no script. This is for the one that does: a list you pick
 * from. It turns a <ul> into a listbox — one tab stop, arrow keys between the
 * rows, and aria-selected as the single source of truth for what is chosen.
 *
 * Markup:
 *   <ul class="list list--card list--selectable" data-list data-list-mode="single"
 *       role="listbox" aria-label="Workspace">
 *
 *     <li class="list-row" role="option" aria-selected="true" data-value="design">
 *       <span class="list-media">…</span>
 *       <span class="list-text">
 *         <span class="list-title">Design</span>
 *         <span class="list-desc">12 members</span>
 *       </span>
 *     </li>
 *
 *     <li class="list-row" role="option" aria-selected="false" data-value="ops" aria-disabled="true">
 *       …
 *     </li>
 *   </ul>
 *
 * Usage:
 *   import { List } from 'seadragonui';   // or 'seadragonui/list'
 *   List();   // every [data-list] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.List();</script>
 *
 *   List.create(element, options);     // or one list
 *   List.get(element);                 // the instance on a list, or inside one
 *
 * Options:
 *   List({
 *     root:     document,   // where to look for [data-list]
 *     mode:     'single',   // or 'multi'; data-list-mode wins
 *     onChange: function (instance, detail) {}
 *   });
 *
 * Each instance: { el, rows, value(), values(), select(v), deselect(v),
 *                  toggle(v), clear(), refresh(), destroy() }
 *
 * Event (bubbles from the list):
 *   'list:change'  detail: { list, value, values, rows }
 *   value is the first selected value, or null — the one to read in single
 *   mode. values is always the full array.
 *
 * KEYBOARD
 * One tab stop for the whole list, not one per row: a list of forty items
 * should not cost forty presses to step over. Arrow keys move within it,
 * Home and End jump to the ends, Enter and Space choose.
 *
 * In single mode the arrows select as they move, which is what a listbox
 * does and what makes it usable without a second keystroke per row. In multi
 * mode they only move focus, because selecting everything you pass over is
 * not what someone ticking three of twenty wants.
 *
 * A row marked aria-disabled="true" is skipped by the arrows and cannot be
 * chosen, by key or by pointer.
 *
 * A click inside .list-actions is left alone. Those buttons do their own job,
 * and pressing one should not also choose the row it sits in.
 */
import { isBrowser, merge, toArray, emit, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  mode: 'single',
  onChange: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var mode = el.getAttribute('data-list-mode') || opts.mode;
  var rows = [];

  function collect() {
    /* Only this list's own rows: a list nested inside a row belongs to its
       own instance. */
    rows = toArray(el.querySelectorAll('.list-row[role="option"]')).filter(function (row) {
      return row.closest('[data-list]') === el;
    });
    api.rows = rows;
  }

  function enabled(row) {
    return row.getAttribute('aria-disabled') !== 'true' &&
           !row.classList.contains('is-disabled');
  }

  function usable() {
    return rows.filter(enabled);
  }

  function isOn(row) {
    return row.getAttribute('aria-selected') === 'true';
  }

  function valueOf(row) {
    return row.hasAttribute('data-value')
      ? row.getAttribute('data-value')
      : (row.querySelector('.list-title') || row).textContent.trim();
  }

  function rowFor(value) {
    for (var i = 0; i < rows.length; i++) {
      if (valueOf(rows[i]) === String(value)) return rows[i];
    }
    return null;
  }

  function chosen() {
    return rows.filter(isOn);
  }

  /* Exactly one row is tabbable at a time, so the list is one stop in the
     tab order. The selected row is the way in when there is one, because
     arriving on the list should land where the reader left it. */
  function roving() {
    var live = usable();
    var want = chosen().filter(enabled)[0] || live[0] || null;
    rows.forEach(function (row) {
      row.tabIndex = (row === want) ? 0 : -1;
    });
    return want;
  }

  function announce() {
    var on = chosen();
    var values = on.map(valueOf);
    var detail = {
      list: api,
      value: values.length ? values[0] : null,
      values: values,
      rows: on
    };
    emit(el, 'list:change', detail);
    if (typeof opts.onChange === 'function') opts.onChange(api, detail);
    return api;
  }

  function set(row, on, quiet) {
    if (!row || !enabled(row)) return api;

    /* Choosing what is already chosen is not a change, so it is not
       announced as one. */
    var changed = isOn(row) !== on;

    if (on && mode !== 'multi') {
      rows.forEach(function (other) {
        if (other === row) return;
        if (isOn(other)) changed = true;
        other.setAttribute('aria-selected', 'false');
      });
    }
    row.setAttribute('aria-selected', on ? 'true' : 'false');
    roving();
    return quiet || !changed ? api : announce();
  }

  function focusRow(row) {
    if (!row) return;
    rows.forEach(function (r) { r.tabIndex = (r === row) ? 0 : -1; });
    row.focus();
  }

  function step(from, delta) {
    var live = usable();
    if (!live.length) return null;
    var at = live.indexOf(from);
    /* A disabled row can still hold focus if the page disabled it while it
       was there, so a missing index starts from the top rather than
       stalling. */
    if (at === -1) return delta > 0 ? live[0] : live[live.length - 1];
    var next = at + delta;
    if (next < 0 || next >= live.length) return null;
    return live[next];
  }

  function onClick(event) {
    var target = event.target;
    if (target.closest('.list-actions')) return;

    var row = target.closest('.list-row[role="option"]');
    if (!row || rows.indexOf(row) === -1) return;
    if (!enabled(row)) return;

    focusRow(row);
    if (mode === 'multi') set(row, !isOn(row));
    else set(row, true);
  }

  function onKeydown(event) {
    var row = event.target.closest
      ? event.target.closest('.list-row[role="option"]')
      : null;
    if (!row || rows.indexOf(row) === -1) return;

    var live = usable();
    var next = null;

    switch (event.key) {
      case 'ArrowDown': next = step(row, 1); break;
      case 'ArrowUp': next = step(row, -1); break;
      case 'Home': next = live[0]; break;
      case 'End': next = live[live.length - 1]; break;
      case 'Enter':
      case ' ':
      case 'Spacebar':
        event.preventDefault();
        if (mode === 'multi') set(row, !isOn(row));
        else set(row, true);
        return;
      default:
        return;
    }

    if (!next) return;
    event.preventDefault();
    focusRow(next);
    /* Single mode selects as it moves, which is what a listbox does. Multi
       mode only moves: ticking everything passed over is not what someone
       choosing three of twenty wants. */
    if (mode !== 'multi') set(next, true);
  }

  var api = {
    el: el,
    rows: rows,

    value: function () {
      var on = chosen();
      return on.length ? valueOf(on[0]) : null;
    },

    values: function () {
      return chosen().map(valueOf);
    },

    select: function (value) { return set(rowFor(value), true); },
    deselect: function (value) { return set(rowFor(value), false); },

    toggle: function (value) {
      var row = rowFor(value);
      return row ? set(row, !isOn(row)) : api;
    },

    clear: function () {
      rows.forEach(function (row) { row.setAttribute('aria-selected', 'false'); });
      roving();
      return announce();
    },

    /* After the page adds or removes rows. */
    refresh: function () {
      collect();
      roving();
      return api;
    },

    destroy: function () {
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKeydown);
      rows.forEach(function (row) { row.removeAttribute('tabindex'); });
      byElement.delete(el);
      return null;
    }
  };

  collect();

  /* The roles belong in the markup, where a reader of the HTML can see
     them. These are the two that depend on a setting rather than on the
     shape, so they are filled in from it. */
  if (!el.getAttribute('role')) el.setAttribute('role', 'listbox');
  if (mode === 'multi') el.setAttribute('aria-multiselectable', 'true');

  rows.forEach(function (row) {
    if (!row.hasAttribute('aria-selected')) row.setAttribute('aria-selected', 'false');
  });

  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeydown);

  roving();

  byElement.set(el, api);
  return api;
}

function List(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-list]')).forEach(function (el) {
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
  var list = el.closest ? el.closest('[data-list]') : null;
  return (list && byElement.get(list)) || null;
}

List.create = create;
List.get = get;

export { List, create, get };
export default List;
