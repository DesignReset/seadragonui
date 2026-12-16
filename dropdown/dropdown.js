/*!
 * Dropdown: accessible dropdown menu plugin
 *
 * Markup:
 *   <div class="dropdown" data-dropdown>
 *     <button type="button" data-dropdown-toggle>Open</button>
 *     <div class="dropdown-menu" data-dropdown-menu role="menu" hidden>
 *       <button type="button" class="dropdown-item" role="menuitem">Item</button>
 *     </div>
 *   </div>
 *
 * Usage:
 *   import { Dropdown } from 'seadragonui';   // or 'seadragonui/dropdown'
 *   Dropdown();   // initialises every [data-dropdown] on the page
 *
 *   Script tag, no bundler. Floating UI places the floating element, and both
 *   of its files go above the bundle:
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.core.umd.min.js"></script>
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.dom.umd.min.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Dropdown();</script>
 *
 *   Dropdown.create(element, options);    // or initialise a single dropdown
 *
 * Floating UI is optional — see WHERE THE MENU GOES below.
 *
 * Options (all optional, also settable per dropdown with data attributes):
 *   Dropdown({
 *     root:          document,  // where to look for [data-dropdown]
 *     closeOnSelect: true,      // close after an item is chosen   (data-dropdown-close-on-select="false")
 *     align:         'start',   // 'start' | 'end' menu alignment   (data-dropdown-align="end")
 *     placement:     null,      // overrides align outright: 'top-end', 'right-start', ...
 *                               //   (data-dropdown-placement="top-start")
 *     offset:        8,         // gap from the toggle, in px       (data-dropdown-offset="4")
 *     anchor:        true,      // false keeps the plain-CSS placement
 *                               //   (data-dropdown-anchor="false")
 *     onOpen:        function (instance) {},
 *     onClose:       function (instance) {},
 *     FloatingUIDOM: null       // Floating UI itself, when it is not on window:
 *                               //   import * as FloatingUIDOM from '@floating-ui/dom'
 *   });
 *
 * Each instance: { el, open(), close(), toggle(), isOpen(), destroy() }
 * Events fired on the [data-dropdown] element: 'dropdown:open', 'dropdown:close'
 *
 * WHERE THE MENU GOES, and why there are two answers. dropdown.css places the
 * menu on its own: absolutely, below the toggle, left edges aligned. That is
 * right in the common case and costs nothing, so it is what a page with no
 * other scripts gets. What it cannot do is react to where the menu has landed
 * — so a toggle near the right edge of the window opens a menu that runs off
 * it, one near the bottom opens a menu below the fold, and one inside a
 * scrolling ancestor such as .table-wrap has its menu clipped by that
 * scroller, which no z-index can fix because clipping is not a stacking
 * question.
 *
 * Where Floating UI is available this hands the open menu to Anchor, which flips it
 * to the other side when there is no room, slides it along to stay in view,
 * and lifts it out of any scrolling ancestor. Where it is absent the CSS
 * placement simply stays in charge: nothing here breaks, the menu is just back
 * to being placeable off-screen. `align` maps to the matching placement —
 * 'start' to bottom-start, 'end' to bottom-end — so the anchored menu opens
 * exactly where the unanchored one would, and only moves when it has to.
 *
 * Anchor is attached on open and destroyed on close rather than kept for the
 * life of the dropdown, because its autoUpdate watches every scrollable
 * ancestor of a menu that is hidden for almost all of its life. The menu is
 * unhidden first, since Anchor measures an element it can already see.
 */
import { isBrowser, merge, onReady } from '../_base/dom.js';
import { Anchor } from '../_base/_anchor/anchor.js';

var DEFAULTS = {
  root: null,
  closeOnSelect: true,
  align: 'start',
  placement: null,
  offset: 8,
  anchor: true,
  onOpen: null,
  onClose: null,
  FloatingUIDOM: null
};

var ITEM_SELECTOR = '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]';
var openInstance = null; // only one dropdown open at a time

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var toggleBtn = el.querySelector('[data-dropdown-toggle]');
  var menu = el.querySelector('[data-dropdown-menu]');
  if (!toggleBtn || !menu) return null;

  var align = el.getAttribute('data-dropdown-align') || opts.align;
  var closeAttr = el.getAttribute('data-dropdown-close-on-select');
  var closeOnSelect = closeAttr === null ? opts.closeOnSelect : closeAttr !== 'false';

  /* 'start' and 'end' are the CSS's two alignments, and bottom-start /
     bottom-end are the placements that put the menu in the same place, so an
     anchored menu opens where an unanchored one does. A placement given
     outright wins, because it can also change the side. */
  var placement = el.getAttribute('data-dropdown-placement') ||
                  opts.placement ||
                  ('bottom-' + (align === 'end' ? 'end' : 'start'));
  var offset = parseFloat(el.getAttribute('data-dropdown-offset'));
  if (!isFinite(offset)) offset = opts.offset;
  var anchorAttr = el.getAttribute('data-dropdown-anchor');
  var wantAnchor = anchorAttr === null ? opts.anchor : anchorAttr !== 'false';
  var anchored = null;
  /* The anchor of a menu that is closing, kept apart from the live one so
     that re-opening can end it rather than let its pending hand-back strip
     the new position. The menu has no exit transition today, so this is
     almost always null again by the next line -- see release() in
     anchor.js. */
  var closing = null;

  if (!menu.id) menu.id = 'dropdown-menu-' + Math.random().toString(36).slice(2, 8);
  toggleBtn.setAttribute('aria-haspopup', 'menu');
  toggleBtn.setAttribute('aria-controls', menu.id);
  toggleBtn.setAttribute('aria-expanded', 'false');
  if (align === 'end') menu.classList.add('dropdown-menu--end');

  function items() {
    return Array.prototype.filter.call(menu.querySelectorAll(ITEM_SELECTOR), function (i) {
      return !i.disabled && i.getAttribute('aria-disabled') !== 'true';
    });
  }
  function focusItem(index) {
    var list = items();
    if (!list.length) return;
    list[(index + list.length) % list.length].focus();
  }
  function isOpen() { return !menu.hidden; }

  function emit(name) {
    var evt;
    try { evt = new CustomEvent(name, { detail: api }); }
    catch (e) { evt = document.createEvent('CustomEvent'); evt.initCustomEvent(name, false, false, api); }
    el.dispatchEvent(evt);
  }

  function open(focus) {
    if (isOpen()) return;
    if (openInstance && openInstance !== api) openInstance.close();
    menu.hidden = false;
    /* Before focus moves: focusing an item can scroll an ancestor, and a
       menu that is placed first has nothing to catch up with. */
    if (closing) { closing.destroy(); closing = null; }
    if (wantAnchor) {
      anchored = Anchor.attach(toggleBtn, menu, {
        placement: placement,
        offset: offset,
        FloatingUIDOM: opts.FloatingUIDOM
      });
    }
    el.classList.add('is-open');
    toggleBtn.setAttribute('aria-expanded', 'true');
    openInstance = api;
    if (focus === 'first') focusItem(0);
    else if (focus === 'last') focusItem(-1);
    else if (focus === 'checked') {
      var checked = menu.querySelector('[aria-checked="true"]');
      checked ? checked.focus() : focusItem(0);
    }
    if (typeof opts.onOpen === 'function') opts.onOpen(api);
    emit('dropdown:open');
  }

  function close(returnFocus) {
    if (!isOpen()) return;
    /* Released, not destroyed, and released before the menu is hidden: the
       release reads how long the menu still has to animate out, and a menu
       already switched to display:none has nothing to tell it. The menu has
       no exit transition today, so this resolves to an immediate hand-back
       and the inline styles are off the element the moment it closes --
       give it one and the position will hold through it, instead of the
       menu jumping back to its CSS placement mid-fade. */
    if (anchored) { anchored.release(); closing = anchored; anchored = null; }
    menu.hidden = true;
    el.classList.remove('is-open');
    toggleBtn.setAttribute('aria-expanded', 'false');
    if (openInstance === api) openInstance = null;
    if (returnFocus) toggleBtn.focus();
    if (typeof opts.onClose === 'function') opts.onClose(api);
    emit('dropdown:close');
  }

  function toggle() { isOpen() ? close() : open(); }

  /* ---- Event handlers ---- */
  function onToggleClick(e) {
    e.preventDefault();
    // Keyboard "click" (Enter / Space) moves focus into the menu
    isOpen() ? close() : open(e.detail === 0 ? 'checked' : null);
  }

  function onToggleKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); open('first'); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); open('last'); }
  }

  function onMenuKey(e) {
    var list = items();
    var i = list.indexOf(document.activeElement);
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); focusItem(i + 1); break;
      case 'ArrowUp':   e.preventDefault(); focusItem(i - 1); break;
      case 'Home':      e.preventDefault(); focusItem(0); break;
      case 'End':       e.preventDefault(); focusItem(-1); break;
      case 'Escape':    e.preventDefault(); close(true); break;
      case 'Tab':       close(); break;
    }
  }

  function onMenuClick(e) {
    var item = e.target.closest(ITEM_SELECTOR);
    if (item && closeOnSelect) close(true);
  }

  function onDocClick(e) {
    if (isOpen() && !el.contains(e.target)) close();
  }

  function onDocKey(e) {
    if (e.key === 'Escape' && isOpen()) close(el.contains(document.activeElement));
  }

  toggleBtn.addEventListener('click', onToggleClick);
  toggleBtn.addEventListener('keydown', onToggleKey);
  menu.addEventListener('keydown', onMenuKey);
  menu.addEventListener('click', onMenuClick);
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onDocKey);

  function destroy() {
    close();
    /* close() releases it in the normal case. This is for the one where the
       menu was hidden from outside, so close() had nothing to do and the
       autoUpdate would otherwise have outlived the dropdown. */
    if (anchored) { anchored.destroy(); anchored = null; }
    if (closing) { closing.destroy(); closing = null; }
    toggleBtn.removeEventListener('click', onToggleClick);
    toggleBtn.removeEventListener('keydown', onToggleKey);
    menu.removeEventListener('keydown', onMenuKey);
    menu.removeEventListener('click', onMenuClick);
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('keydown', onDocKey);
    byElement.delete(el);
  }

  var api = { el: el, open: open, close: close, toggle: toggle, isOpen: isOpen, destroy: destroy };
  byElement.set(el, api);
  return api;
}

function Dropdown(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    Array.prototype.forEach.call(root.querySelectorAll('[data-dropdown]'), function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

Dropdown.create = create;

export { Dropdown, create };
export default Dropdown;
