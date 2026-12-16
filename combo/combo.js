/*!
 * Select: a native <select> wearing a listbox it can afford
 *
 * A native select cannot show an icon, a flag, a second line of description or
 * a row of chips for what is chosen, and no amount of CSS will make it. So
 * this draws a listbox that can, and leaves the real control underneath doing
 * the three jobs only it can do: carrying the name and value into a plain form
 * post, answering to its <label>, and holding the browser's own validation
 * bubble. Nothing here writes a hidden input, because nothing here needs to.
 *
 * Usage:
 *   <link rel="stylesheet" href="../seadragonui/field/field.css">
 *   <link rel="stylesheet" href="../seadragonui/combo/combo.css">
 *
 *   <div class="field">
 *     <label class="field-label" for="country">Country</label>
 *     <select class="select" id="country" name="country" data-combo
 *             data-combo-placeholder="Choose a country">
 *       <option value=""></option>
 *       <optgroup label="Europe">
 *         <option value="de" data-icon="data:image/svg+xml,..."
 *                 data-description="Berlin">Germany</option>
 *       </optgroup>
 *     </select>
 *   </div>
 *
 *   import { Combo } from 'seadragonui';   // or 'seadragonui/combo'
 *   Combo();   // every <select data-combo> on the page
 *
 *   Script tag, no bundler. Floating UI places the floating element, and both
 *   of its files go above the bundle:
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.core.umd.min.js"></script>
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.dom.umd.min.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Combo();</script>
 *
 * THE EXPORT IS `Combo`, AND THE COMPONENT IS CALLED SELECT. field.css owns
 * .select for the native control, so the custom one took the other name the
 * pattern has -- role="combobox". One name for one thing in the stylesheet was
 * worth the one line of surprise here. See the top of combo.css.
 *
 * THE SELECT IS THE MODEL. There is no array of items in here: every read
 * walks select.options, and every write sets option.selected and dispatches
 * the native input and change events. That is why `select.value = 'de'` from
 * other code, a form reset, an <option> appended later and validate.js all
 * work without this file knowing about any of them -- the first is caught by
 * the change listener, the second by the reset listener, the third by a
 * MutationObserver, the fourth by mirroring aria-invalid onto the toggle.
 *
 * ARIA, AND THE ONE PLACE THIS LEAVES THE PATTERN. The toggle is a button
 * with role="combobox", aria-expanded, aria-controls and
 * aria-activedescendant; the menu is a role="listbox" of role="option" rows;
 * an <optgroup> becomes a role="group" with the group's label as its
 * accessible name. That is APG's select-only combobox. The search box is the
 * departure: APG would make the text field itself the combobox, but then the
 * chosen value would have to live inside the input, and the whole point of
 * this component is a toggle that can show a flag, two lines or six chips. So
 * the search box stays a plain textbox inside the popup that filters the list
 * and forwards its arrow keys, and the combobox stays the toggle. The cost is
 * that a screen reader announces a text field rather than a combobox once the
 * menu is open; the benefit is that everything the control is for still works.
 *
 * AN OPTION'S EXTRAS ARE DATA, NOT MARKUP. data-icon is a URL, assigned to
 * img.src with setAttribute; data-description is text, assigned to
 * textContent. Neither is ever parsed as HTML, so options built from a
 * database cannot carry a script tag into the page. The kit ships no binary
 * assets, so in practice data-icon holds an inline SVG data URI.
 *
 * A FILTER IS A VIEW. Filtering hides rows and touches no option's selected
 * state, so a search can never change, clear or submit something the user
 * cannot see. The native select is untouched by it; the hidden rows leave the
 * accessibility tree so the arrow keys cannot walk them.
 *
 * Attributes, all on the <select>:
 *   data-combo                    initialise this one
 *   data-combo-placeholder        text shown when nothing is chosen
 *   data-combo-mode               multiple only: 'count' (default) | 'tags'
 *   data-combo-search             'true' | 'false'; default is automatic
 *   data-combo-search-placeholder text in the search box
 *   data-combo-empty              text when the filter matches nothing
 *   data-combo-clear              'false' to drop the clear button
 *   data-combo-filter             'contains' (default) | 'starts'
 *   data-combo-placement          any Floating UI placement
 *   data-combo-anchor             'false' to keep the CSS placement
 *   data-combo-class              extra classes for the .combo wrapper
 *
 * Per <option>: data-icon, data-description, plus native value, selected and
 * disabled. Per <optgroup>: native label and disabled.
 *
 * Size and style come off the select's own classes: .select--sm, --lg, --soft,
 * --line and --error become .combo--sm, --lg, --soft, --line and --error on
 * the wrapper, so an author restyles the control the same way whether or not
 * this script ever loads.
 *
 * API:
 *   Combo(options)              initialise every [data-combo] under options.root
 *   Combo.create(select, opts)  one select, returns the instance
 *   Combo.get(ref)              the instance on a <select> or a .combo
 *   instance.value()            the value: a string, or an array when multiple
 *   instance.setValue(v)        a value or an array of them
 *   instance.clear()            deselect everything
 *   instance.open() / close()
 *   instance.search(q)          filter from code
 *   instance.refresh()          re-read the select after editing its options
 *   instance.destroy()          unbind, unwrap, give the select its class back
 *
 * Events on the <select>: combo:change, combo:open, combo:close -- plus the
 * native input and change, which fire first and are what a form library sees.
 */
import { isBrowser, merge, toArrayOrEmpty as toArray, emitUncancelable, closest, onReady } from '../_base/dom.js';
import { Anchor } from '../_base/_anchor/anchor.js';

var DEFAULTS = {
  root: null,
  placeholder: '',
  mode: 'count',
  /* null means decide per control: a search box earns its place somewhere
     around the point where the list stops fitting on screen, and gets in the
     way below it. */
  search: null,
  searchFrom: 8,
  searchPlaceholder: 'Search',
  searchLabel: 'Filter options',
  empty: 'No matches',
  clear: true,
  clearLabel: 'Clear selection',
  removeLabel: 'Remove',
  countText: '{n} selected',
  countFrom: 2,
  filter: 'contains',
  anchor: true,
  placement: 'bottom-start',
  offset: 6,
  closeOnSelect: null,
  onChange: null,
  onOpen: null,
  onClose: null,
  /* Floating UI itself, when it is not on window:
     import * as FloatingUIDOM from '@floating-ui/dom' */
  FloatingUIDOM: null
};

var NS = 'http://www.w3.org/2000/svg';
var TICK = 'm5 13 4 4L19 7';
var CROSS = 'M6 6l12 12M18 6 6 18';
var VARIANTS = ['sm', 'lg', 'soft', 'line', 'error'];
var TYPEAHEAD_MS = 600;

var seq = 0;
var openInstance = null;

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* The native input and change, which carry no detail. */
function fireNative(el, name) {
  el.dispatchEvent(new Event(name, { bubbles: true }));
}

function icon(d, cls) {
  var s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2.4');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  var p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  s.appendChild(p);
  return s;
}

function create(select, options) {
  if (!isBrowser) return null;
  if (!select || select.tagName !== 'SELECT') {
    console.warn('Combo: data-combo belongs on a <select>, not on', select);
    return null;
  }
  if (byElement.has(select)) return byElement.get(select);

  var opts = merge(DEFAULTS, options);
  var id = 'combo-' + (++seq);

  function data(name, fallback) {
    var v = select.getAttribute('data-combo-' + name);
    return v === null ? fallback : v;
  }

  var multiple = select.multiple;
  var mode = multiple ? (data('mode', opts.mode) === 'tags' ? 'tags' : 'count') : 'single';
  var placeholder = data('placeholder', opts.placeholder);
  var emptyText = data('empty', opts.empty);
  var wantClear = data('clear', String(opts.clear)) !== 'false';
  var filterMode = data('filter', opts.filter);
  var placement = data('placement', opts.placement);
  var wantAnchor = data('anchor', String(opts.anchor)) !== 'false';
  var closeOnSelect = opts.closeOnSelect === null ? !multiple : !!opts.closeOnSelect;
  var countFrom = multiple ? opts.countFrom : Infinity;

  var searchAttr = data('search', null);
  var wantSearch = searchAttr !== null
    ? searchAttr !== 'false'
    : (opts.search === null ? select.options.length >= opts.searchFrom : !!opts.search);

  /* ---- The shell ---------------------------------------------------------
     Built around the select where it already stands, so nothing above it in
     the document moves and a .field keeps its grid intact. */
  var wrap = document.createElement('div');
  wrap.className = 'combo';
  toArray(select.classList).forEach(function (c) {
    if (c.indexOf('select--') === 0 && VARIANTS.indexOf(c.slice(8)) > -1) {
      wrap.classList.add('combo--' + c.slice(8));
    }
  });
  var extra = data('class', '');
  if (extra) {
    extra.split(/\s+/).forEach(function (c) { if (c) wrap.classList.add(c); });
  }

  select.parentNode.insertBefore(wrap, select);
  wrap.appendChild(select);

  /* One class off, one class on. Leaving .select in place would put two
     single-class rules on the same element and let file order decide which
     of them draws the control. */
  var hadSelectClass = select.classList.contains('select');
  select.classList.remove('select');
  select.classList.add('combo-native');
  select.setAttribute('aria-hidden', 'true');
  /* -1, not removed: aria-hidden on a tabbable element is a contradiction,
     but the control still has to be focusable for the validation bubble. */
  var hadTabIndex = select.hasAttribute('tabindex');
  var oldTabIndex = select.getAttribute('tabindex');
  select.setAttribute('tabindex', '-1');

  var toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'combo-toggle';
  toggle.id = id + '-toggle';
  toggle.setAttribute('role', 'combobox');
  toggle.setAttribute('aria-haspopup', 'listbox');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', id + '-list');
  if (select.disabled) toggle.disabled = true;
  if (select.required) toggle.setAttribute('aria-required', 'true');
  if (select.hasAttribute('aria-describedby')) {
    toggle.setAttribute('aria-describedby', select.getAttribute('aria-describedby'));
  }

  /* The <label for> points at the select, which is aria-hidden, so the
     toggle has to claim the same words. Both ids, label first: the name
     comes out "Country, Germany" rather than losing one half or the other --
     aria-labelledby replaces an element's contents as its name, and the
     contents here are the value. */
  var label = select.id ? document.querySelector('label[for="' + select.id + '"]') : null;
  if (!label) label = closest(select, 'label');
  if (label) {
    if (!label.id) label.id = id + '-label';
    toggle.setAttribute('aria-labelledby', label.id + ' ' + toggle.id);
  } else if (select.hasAttribute('aria-label')) {
    toggle.setAttribute('aria-label', select.getAttribute('aria-label'));
  } else {
    console.warn('Combo: no <label for="' + select.id + '"> and no aria-label, so the ' +
                 'control is announced by its value alone', select);
  }

  var value = document.createElement('span');
  value.className = 'combo-value';
  toggle.appendChild(value);
  wrap.appendChild(toggle);

  var clearBtn = null;
  if (wantClear) {
    clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'combo-clear';
    clearBtn.hidden = true;
    clearBtn.setAttribute('aria-label', opts.clearLabel);
    clearBtn.appendChild(icon(CROSS));
    wrap.appendChild(clearBtn);
  }

  var menu = document.createElement('div');
  menu.className = 'combo-menu';
  menu.hidden = true;

  var searchInput = null;
  if (wantSearch) {
    var searchBox = document.createElement('div');
    searchBox.className = 'combo-search';
    searchInput = document.createElement('input');
    /* type=text, not search: the engines draw their own cancel button inside
       a type=search, at a size and colour that belong to no theme here. */
    searchInput.type = 'text';
    searchInput.className = 'input combo-search__input';
    searchInput.autocomplete = 'off';
    searchInput.setAttribute('autocapitalize', 'none');
    searchInput.setAttribute('spellcheck', 'false');
    searchInput.placeholder = data('search-placeholder', opts.searchPlaceholder);
    searchInput.setAttribute('aria-label', opts.searchLabel);
    searchInput.setAttribute('aria-controls', id + '-list');
    searchInput.setAttribute('aria-autocomplete', 'list');
    searchBox.appendChild(searchInput);
    menu.appendChild(searchBox);
  }

  var list = document.createElement('div');
  list.className = 'combo-list';
  list.id = id + '-list';
  list.setAttribute('role', 'listbox');
  if (multiple) list.setAttribute('aria-multiselectable', 'true');
  if (label) list.setAttribute('aria-labelledby', label.id);
  menu.appendChild(list);

  /* A div, not a paragraph. This message lives wherever the control does,
     and a surrounding stylesheet with an opinion about <p> margins --
     prose styling on a docs page, a CMS theme -- would put a stray line
     under a one-line menu. Nothing about it is a paragraph anyway. */
  var emptyMsg = document.createElement('div');
  emptyMsg.className = 'combo-empty';
  emptyMsg.hidden = true;
  emptyMsg.textContent = emptyText;
  menu.appendChild(emptyMsg);

  wrap.appendChild(menu);

  /* ---- State ------------------------------------------------------------- */
  var rows = [];            // one per rendered <option>, in document order
  var active = null;        // the row aria-activedescendant points at
  var anchored = null;
  var closing = null;
  var silent = false;       // our own change event, not somebody else's
  var typed = '';
  var typedAt = 0;
  var observer = null;
  var form = null;          // the form whose reset we listen to
  var resetTimer = null;

  /* ---- Reading the select ------------------------------------------------ */
  /* The <option value=""> with no text of its own: the slot a cleared single
     select points at, so selectedIndex stays somewhere sane. An empty option
     that does have words ("None", "Any") is a real choice and gets a row. */
  function isBlank(o) {
    return o.value === '' && !o.textContent.trim();
  }

  function blank() {
    var o = select.options, i;
    for (i = 0; i < o.length; i++) {
      if (isBlank(o[i])) return o[i];
    }
    return null;
  }

  function chosen() {
    var out = [], o = select.options, i;
    for (i = 0; i < o.length; i++) {
      if (o[i].selected && !isBlank(o[i])) out.push(o[i]);
    }
    return out;
  }

  /* ---- Building the rows ------------------------------------------------- */
  function media(option) {
    var src = option.getAttribute('data-icon');
    if (!src) return null;
    var img = document.createElement('img');
    /* setAttribute, never innerHTML: see the note at the top. */
    img.setAttribute('src', src);
    img.setAttribute('alt', '');
    img.className = 'combo-media';
    return img;
  }

  function row(option, index) {
    var el = document.createElement('div');
    el.className = 'combo-option';
    el.id = id + '-o' + index;
    el.setAttribute('role', 'option');
    el.setAttribute('aria-selected', option.selected ? 'true' : 'false');
    el.__option = option;

    var pic = media(option);
    if (pic) el.appendChild(pic);

    var body = document.createElement('span');
    body.className = 'combo-option__body';
    var lab = document.createElement('span');
    lab.className = 'combo-option__label';
    lab.textContent = option.textContent.trim();
    body.appendChild(lab);

    var desc = option.getAttribute('data-description');
    if (desc) {
      var d = document.createElement('span');
      d.className = 'combo-option__desc';
      d.textContent = desc;
      body.appendChild(d);
    }
    el.appendChild(body);
    el.appendChild(icon(TICK, 'combo-option__check'));

    if (option.disabled) el.setAttribute('aria-disabled', 'true');
    el.__text = (lab.textContent + ' ' + (desc || '')).toLowerCase();
    return el;
  }

  function build() {
    list.textContent = '';
    rows = [];
    active = null;
    var n = 0;

    toArray(select.children).forEach(function (child) {
      if (child.tagName === 'OPTGROUP') {
        var g = document.createElement('div');
        g.className = 'combo-group';
        g.setAttribute('role', 'group');
        g.setAttribute('aria-label', child.label || '');
        var head = document.createElement('span');
        head.className = 'combo-group__head';
        /* The group already carries these words as its accessible name, and
           a second copy would be announced as an option's. */
        head.setAttribute('aria-hidden', 'true');
        head.textContent = child.label || '';
        g.appendChild(head);
        var any = false;
        toArray(child.children).forEach(function (o) {
          if (o.tagName !== 'OPTION' || isBlank(o)) return;
          var r = row(o, n++);
          if (child.disabled) r.setAttribute('aria-disabled', 'true');
          g.appendChild(r);
          rows.push(r);
          any = true;
        });
        if (any) list.appendChild(g);
      } else if (child.tagName === 'OPTION') {
        if (isBlank(child)) return;
        var r = row(child, n++);
        list.appendChild(r);
        rows.push(r);
      }
    });
  }

  /* ---- Painting what is chosen ------------------------------------------- */
  function tag(option) {
    var t = document.createElement('span');
    t.className = 'combo-tag';
    var pic = media(option);
    if (pic) t.appendChild(pic);
    var lab = document.createElement('span');
    lab.className = 'combo-tag__label';
    lab.textContent = option.textContent.trim();
    t.appendChild(lab);
    var x = document.createElement('span');
    x.className = 'combo-tag__remove';
    /* A span, not a button: this lives inside the toggle, and a button
       cannot hold a button. The toggle's own click handler picks it out of
       the event target before it decides to open -- so there is no second
       listener here, and no pointer-event sleight of hand either. */
    x.setAttribute('data-value', option.value);
    x.setAttribute('title', opts.removeLabel + ' ' + option.textContent.trim());
    x.appendChild(icon(CROSS));
    t.appendChild(x);
    return t;
  }

  function paint() {
    var picked = chosen();
    value.textContent = '';

    if (!picked.length) {
      var ph = document.createElement('span');
      ph.className = 'combo-placeholder';
      ph.textContent = placeholder;
      value.appendChild(ph);
    } else if (mode === 'tags') {
      var box = document.createElement('span');
      box.className = 'combo-tags';
      picked.forEach(function (o) { box.appendChild(tag(o)); });
      value.appendChild(box);
    } else if (picked.length >= countFrom) {
      var c = document.createElement('span');
      c.className = 'combo-count';
      c.textContent = opts.countText.replace('{n}', picked.length);
      value.appendChild(c);
    } else {
      var pic = media(picked[0]);
      if (pic) value.appendChild(pic);
      var t = document.createElement('span');
      t.textContent = picked[0].textContent.trim();
      value.appendChild(t);
    }

    if (clearBtn) clearBtn.hidden = !picked.length || toggle.disabled;

    rows.forEach(function (r) {
      r.setAttribute('aria-selected', r.__option.selected ? 'true' : 'false');
    });
  }

  /* ---- Changing what is chosen ------------------------------------------- */
  function commit() {
    paint();
    /* The native events first and ours second: a form library listening for
       change has to see the value settled, and anything listening for
       combo:change can then trust that everything else already has. */
    silent = true;
    fireNative(select, 'input');
    fireNative(select, 'change');
    silent = false;
    emitUncancelable(select, 'combo:change', {
      value: api.value(),
      options: chosen(),
      instance: api
    });
    if (typeof opts.onChange === 'function') opts.onChange(api);
  }

  function pick(option) {
    if (!option || option.disabled) return;
    if (multiple) {
      option.selected = !option.selected;
    } else {
      /* Two options can share a value and select.value picks the first of
         them, so say which one outright. */
      select.selectedIndex = -1;
      option.selected = true;
    }
    commit();
    if (closeOnSelect) close(true);
  }

  function clearAll() {
    var o = select.options, i;
    if (multiple) {
      for (i = 0; i < o.length; i++) o[i].selected = false;
    } else {
      var b = blank();
      /* -1 is a select with no value, which submits nothing and fails a
         `required` check -- the honest state when there is no empty option
         to fall back on. */
      if (b) b.selected = true; else select.selectedIndex = -1;
    }
    commit();
  }

  /* ---- The active row ---------------------------------------------------- */
  function shown() {
    return rows.filter(function (r) {
      return !r.hidden && r.getAttribute('aria-disabled') !== 'true';
    });
  }

  function setActive(r) {
    if (active) active.classList.remove('is-active');
    active = r || null;
    if (!active) {
      toggle.removeAttribute('aria-activedescendant');
      if (searchInput) searchInput.removeAttribute('aria-activedescendant');
      return;
    }
    active.classList.add('is-active');
    toggle.setAttribute('aria-activedescendant', active.id);
    if (searchInput) searchInput.setAttribute('aria-activedescendant', active.id);
    /* nearest, so walking the list scrolls by a row rather than jerking the
       active row to the middle of the box on every press. */
    if (active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
  }

  function move(delta) {
    var vis = shown();
    if (!vis.length) return;
    var i = vis.indexOf(active);
    if (i < 0) i = delta > 0 ? -1 : 0;
    var next = i + delta;
    if (next < 0) next = 0;
    if (next > vis.length - 1) next = vis.length - 1;
    setActive(vis[next]);
  }

  function activateSelected() {
    var vis = shown(), i;
    for (i = 0; i < vis.length; i++) {
      if (vis[i].__option.selected) { setActive(vis[i]); return; }
    }
    setActive(vis[0] || null);
  }

  /* ---- Filtering --------------------------------------------------------- */
  function matches(r, q) {
    if (typeof filterMode === 'function') return filterMode(r.__option, q);
    return filterMode === 'starts' ? r.__text.indexOf(q) === 0 : r.__text.indexOf(q) > -1;
  }

  function filter(query) {
    var q = (query || '').trim().toLowerCase();
    rows.forEach(function (r) { r.hidden = !!q && !matches(r, q); });

    /* A group with nothing left in it has to go too, heading and all. */
    toArray(list.children).forEach(function (g) {
      if (!g.classList.contains('combo-group')) return;
      g.hidden = !toArray(g.children).some(function (c) {
        return c.classList.contains('combo-option') && !c.hidden;
      });
    });

    var any = rows.some(function (r) { return !r.hidden; });
    emptyMsg.hidden = any;
    if (!active || active.hidden) setActive(shown()[0] || null);
  }

  /* ---- Opening and closing ---------------------------------------------- */
  function isOpen() { return !menu.hidden; }

  function open(seed) {
    if (isOpen() || toggle.disabled) return;
    if (openInstance && openInstance !== api) openInstance.close();
    menu.hidden = false;
    /* The menu is at least as wide as the control it belongs to, measured
       now because the control may have been resized or wrapped since the
       last open. A percentage cannot do this job: Anchor switches the menu
       to position: fixed, where 100% means the viewport. */
    wrap.style.setProperty('--combo-menu-w', toggle.offsetWidth + 'px');
    if (closing) { closing.destroy(); closing = null; }
    if (wantAnchor) {
      anchored = Anchor.attach(toggle, menu, {
        placement: placement,
        offset: opts.offset,
        FloatingUIDOM: opts.FloatingUIDOM
      });
    }
    wrap.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    openInstance = api;

    if (searchInput) {
      searchInput.value = typeof seed === 'string' ? seed : '';
      filter(searchInput.value);
      searchInput.focus();
    }
    /* After the filter, so an active row the seed has just hidden is not the
       one we scroll to. */
    activateSelected();

    if (typeof opts.onOpen === 'function') opts.onOpen(api);
    emitUncancelable(select, 'combo:open', { instance: api });
  }

  function close(returnFocus) {
    if (!isOpen()) return;
    /* Released, not destroyed, and released before the menu is hidden: the
       release reads how long the menu still has to animate out, and a menu
       already switched to display: none has nothing to tell it. */
    if (anchored) { anchored.release(); closing = anchored; anchored = null; }
    menu.hidden = true;
    wrap.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    setActive(null);
    /* The filter is a view, and it goes when the view does: the next open
       shows the whole list rather than yesterday's search. */
    if (searchInput) { searchInput.value = ''; filter(''); }
    if (openInstance === api) openInstance = null;
    if (returnFocus) toggle.focus();
    if (typeof opts.onClose === 'function') opts.onClose(api);
    emitUncancelable(select, 'combo:close', { instance: api });
  }

  /* ---- Typeahead --------------------------------------------------------- */
  /* Only where there is no search box. With one, the same keystrokes go into
     it, which is the better version of this feature. */
  function typeahead(ch) {
    var now = Date.now();
    typed = (now - typedAt > TYPEAHEAD_MS ? '' : typed) + ch.toLowerCase();
    typedAt = now;
    var vis = shown(), i;
    for (i = 0; i < vis.length; i++) {
      if (vis[i].__text.indexOf(typed) === 0) {
        if (isOpen()) setActive(vis[i]);
        else pick(vis[i].__option);
        return;
      }
    }
  }

  /* ---- Keys -------------------------------------------------------------- */
  /* One handler for the toggle and the search box, because the keys mean the
     same thing wherever focus happens to be. The two differences are Space,
     which is a character in a text field, and the printable keys that start
     a typeahead only when there is nothing to type into. */
  function onKey(e) {
    var inSearch = e.target === searchInput;
    var k = e.key;

    if (!isOpen()) {
      if (k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault();
        open();
      } else if ((k === 'Backspace' || k === 'Delete') && mode === 'tags') {
        var picked = chosen();
        if (picked.length) {
          e.preventDefault();
          picked[picked.length - 1].selected = false;
          commit();
        }
      } else if (k.length === 1 && k !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        /* A letter on a closed control does what the list can show for it.
           With a search box it opens and starts the search. Without one, a
           single select jumps its value, which is what a native select does
           and what the toggle can show straight away -- but a multiple
           select opens first, because silently ticking a row nobody can see
           is not something to do on one keystroke. */
        if (searchInput) open(k);
        else if (multiple) { open(); typeahead(k); }
        else typeahead(k);
      }
      return;
    }

    switch (k) {
      case 'ArrowDown': e.preventDefault(); if (e.altKey) close(true); else move(1); break;
      case 'ArrowUp':   e.preventDefault(); if (e.altKey) close(true); else move(-1); break;
      case 'Home':      if (!inSearch) { e.preventDefault(); move(-rows.length); } break;
      case 'End':       if (!inSearch) { e.preventDefault(); move(rows.length); } break;
      case 'PageDown':  e.preventDefault(); move(10); break;
      case 'PageUp':    e.preventDefault(); move(-10); break;
      case 'Enter':     e.preventDefault(); if (active) pick(active.__option); break;
      case ' ':
        if (!inSearch) { e.preventDefault(); if (active) pick(active.__option); }
        break;
      case 'Escape':    e.preventDefault(); close(true); break;
      case 'Tab':       close(); break;
      default:
        if (!searchInput && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          typeahead(k);
        }
    }
  }

  /* ---- Pointer ----------------------------------------------------------- */
  function onToggleClick(e) {
    /* A chip's cross is inside this button, so it is this handler's job to
       notice it rather than a listener of its own. */
    var x = closest(e.target, '.combo-tag__remove');
    e.preventDefault();
    if (x) {
      var v = x.getAttribute('data-value'), o = select.options, i;
      for (i = 0; i < o.length; i++) {
        if (o[i].value === v && o[i].selected) { o[i].selected = false; break; }
      }
      commit();
      return;
    }
    isOpen() ? close() : open();
  }

  function onListDown(e) {
    /* Keeps focus where it is -- on the toggle, or in the search box -- so
       the click that follows still lands on a row instead of on a menu that
       an outside click has already closed. */
    e.preventDefault();
  }

  function onListClick(e) {
    var r = closest(e.target, '.combo-option');
    if (!r || r.getAttribute('aria-disabled') === 'true') return;
    setActive(r);
    pick(r.__option);
  }

  function onClear(e) {
    e.preventDefault();
    clearAll();
    close();
    toggle.focus();
  }

  function onSearch() {
    filter(searchInput.value);
  }

  function onDocClick(e) {
    if (isOpen() && !wrap.contains(e.target)) close();
  }

  /* ---- Keeping up with the select --------------------------------------- */
  function onNativeChange() {
    if (silent) return;      // our own, and already painted
    paint();
  }

  function onReset() {
    /* The reset has not happened yet when this event fires. */
    resetTimer = setTimeout(function () { paint(); }, 0);
  }

  function mirror() {
    if (select.hasAttribute('aria-invalid')) {
      toggle.setAttribute('aria-invalid', select.getAttribute('aria-invalid'));
    } else {
      toggle.removeAttribute('aria-invalid');
    }
    toggle.disabled = select.disabled;
    if (select.required) toggle.setAttribute('aria-required', 'true');
    else toggle.removeAttribute('aria-required');
    if (clearBtn) clearBtn.hidden = !chosen().length || toggle.disabled;
  }

  toggle.addEventListener('click', onToggleClick);
  toggle.addEventListener('keydown', onKey);
  list.addEventListener('mousedown', onListDown);
  list.addEventListener('click', onListClick);
  if (searchInput) {
    searchInput.addEventListener('input', onSearch);
    searchInput.addEventListener('keydown', onKey);
  }
  if (clearBtn) clearBtn.addEventListener('click', onClear);
  document.addEventListener('click', onDocClick);
  select.addEventListener('change', onNativeChange);
  /* Kept, because the select may be in another form by the time of destroy(). */
  form = select.form;
  if (form) form.addEventListener('reset', onReset);

  /* The select is the model, so the component has to notice when somebody
     edits it: options appended or removed rebuild the menu, and the three
     attributes validate.js and a disabling script touch are mirrored onto
     the toggle. Setting option.selected from code does not reflect to an
     attribute, so this cannot see its own work and cannot loop. */
  if (window.MutationObserver) {
    observer = new window.MutationObserver(function (records) {
      var structural = records.some(function (r) { return r.type === 'childList'; });
      if (!structural) { mirror(); return; }
      build();
      paint();
      /* The options and an attribute can change in the same step, and then
         this is the only call there is. */
      mirror();
      if (isOpen()) filter(searchInput ? searchInput.value : '');
    });
    observer.observe(select, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-invalid', 'disabled', 'required']
    });
  }

  build();
  paint();

  /* ---- API --------------------------------------------------------------- */
  function destroy() {
    close();
    if (anchored) { anchored.destroy(); anchored = null; }
    if (closing) { closing.destroy(); closing = null; }
    if (observer) { observer.disconnect(); observer = null; }
    toggle.removeEventListener('click', onToggleClick);
    toggle.removeEventListener('keydown', onKey);
    list.removeEventListener('mousedown', onListDown);
    list.removeEventListener('click', onListClick);
    if (searchInput) {
      searchInput.removeEventListener('input', onSearch);
      searchInput.removeEventListener('keydown', onKey);
    }
    if (clearBtn) clearBtn.removeEventListener('click', onClear);
    document.removeEventListener('click', onDocClick);
    select.removeEventListener('change', onNativeChange);
    if (form) form.removeEventListener('reset', onReset);
    if (resetTimer) clearTimeout(resetTimer);

    select.classList.remove('combo-native');
    if (hadSelectClass) select.classList.add('select');
    select.removeAttribute('aria-hidden');
    if (hadTabIndex) select.setAttribute('tabindex', oldTabIndex);
    else select.removeAttribute('tabindex');
    wrap.parentNode.insertBefore(select, wrap);
    wrap.parentNode.removeChild(wrap);
    if (openInstance === api) openInstance = null;
    byElement.delete(select);
    byElement.delete(wrap);
  }

  var api = {
    el: wrap,
    select: select,
    toggle: toggle,
    menu: menu,
    isOpen: isOpen,
    open: function () { open(); return api; },
    close: function () { close(); return api; },
    value: function () {
      var picked = chosen();
      if (!multiple) return picked.length ? picked[0].value : '';
      return picked.map(function (o) { return o.value; });
    },
    options: chosen,
    setValue: function (v) {
      var want = (Object.prototype.toString.call(v) === '[object Array]' ? v : [v])
        .map(function (x) { return String(x); });
      var o = select.options, i;
      if (multiple) {
        for (i = 0; i < o.length; i++) o[i].selected = want.indexOf(o[i].value) > -1;
      } else {
        select.selectedIndex = -1;
        for (i = 0; i < o.length; i++) {
          if (o[i].value === want[0]) { o[i].selected = true; break; }
        }
      }
      commit();
      return api;
    },
    clear: function () { clearAll(); return api; },
    search: function (q) {
      if (searchInput) searchInput.value = q || '';
      filter(q);
      return api;
    },
    refresh: function () { build(); paint(); mirror(); return api; },
    destroy: destroy
  };

  byElement.set(select, api);
  byElement.set(wrap, api);
  return api;
}

function Combo(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-combo]')).forEach(function (el) {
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

Combo.create = create;
Combo.get = get;

export { Combo, create, get };
export default Combo;
