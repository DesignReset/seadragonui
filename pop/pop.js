/*!
 * Popover: position and semantics for a native popover panel
 *
 * Markup:
 *   <button class="btn btn-outline" type="button" popovertarget="pop-share">Share</button>
 *
 *   <div class="pop-panel" id="pop-share" popover data-pop data-pop-placement="bottom-end">
 *     <header class="pop-head">
 *       <h3 class="pop-title">Share this report</h3>
 *       <button class="pop-close" type="button" aria-label="Close"
 *               popovertarget="pop-share" popovertargetaction="hide">&times;</button>
 *     </header>
 *     <div class="pop-body">...</div>
 *     <span class="pop-arrow" aria-hidden="true"></span>
 *   </div>
 *
 * Usage:
 *   import { Pop } from 'seadragonui';   // or 'seadragonui/pop'
 *   Pop();   // initialises every [data-pop] on the page
 *
 *   Script tag, no bundler. Floating UI places the floating element, and both
 *   of its files go above the bundle:
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.core.umd.min.js"></script>
 *   <script src="seadragonui/vendor/floating-ui/floating-ui.dom.umd.min.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Pop();</script>
 *
 * The export is Pop, after its folder. It used to be the global Popover.
 *
 *   Pop.create(element, options);    // or initialise a single panel
 *   Pop.get('pop-share');            // by id, or pass the panel element
 *   Pop.show('pop-share');           // shortcuts
 *   Pop.hide('pop-share');
 *
 * Options (all optional, also settable per panel with data attributes):
 *   Pop({
 *     root:      document,     // where to look for [data-pop]
 *     placement: 'bottom',     // top | right | bottom | left, each with -start / -end
 *                              //   (data-pop-placement="bottom-end")
 *     offset:    10,           // gap from the trigger    (data-pop-offset="6")
 *     role:      'dialog',     // or 'none' to leave the panel a plain container
 *     focus:     true,         // move focus into the panel on open
 *     onShow:    null,         // function (instance)
 *     onHide:    null,         // function (instance)
 *     FloatingUIDOM: null      // Floating UI itself, when it is not on window:
 *                              //   import * as FloatingUIDOM from '@floating-ui/dom'
 *   });
 *
 * Each instance: { el, trigger, show(), hide(), toggle(), isOpen(), destroy() }
 * Events on the panel: 'pop:show', 'pop:hide'
 *
 * THIS FILE DOES NOT OPEN OR CLOSE ANYTHING. The native popover attribute
 * already does that, along with light dismiss, Escape, the top layer and
 * returning focus to the button afterwards. What is left is the one thing the
 * browser cannot do yet: put the panel beside its trigger. An element in the
 * top layer is positioned against the viewport, so without this the panel
 * opens centred — working, but not attached. Everything else here is
 * semantics, which is also why the component still does its job if this file
 * is missing.
 *
 * WHY IT LISTENS TO `toggle`: that is the event the browser fires after a
 * popover's state has changed, whatever changed it — the button, Escape, a
 * click outside, another popover taking its place, or show()/hide() in code.
 * Hanging the positioning off the button's click instead would miss four of
 * those six.
 *
 * THE SEMANTICS it wires, and why each is not left to the browser:
 *   role="dialog" + aria-labelledby   a popover is a generic element with no
 *     role of its own, so without this a panel is an unannounced run of
 *     content. Named from .pop-title, which is already on screen
 *   aria-haspopup / aria-expanded     browsers do not agree on what a
 *     popovertarget button exposes, so these are set outright rather than
 *     hoped for. An explicit value wins over an implicit one either way
 *   tabindex="-1" on the panel        so focus can be put on the panel itself
 *     when it opens, which is what lets its name and its content be read
 *     before any of its controls. Put [autofocus] on a field inside it to
 *     land there instead — that one the browser acts on, not this file
 */
import { isBrowser, merge, toArray, emitAllowed, onReady } from '../_base/dom.js';
import { Anchor } from '../_base/_anchor/anchor.js';

var DEFAULTS = {
  root: null,
  placement: 'bottom',
  offset: 10,
  role: 'dialog',
  focus: true,
  onShow: null,
  onHide: null,
  FloatingUIDOM: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

var uid = 0;

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);

  /* Everything here hangs off the native API, so a panel without the
     attribute is not a popover that needs positioning — it is a mistake
     worth naming, because it would otherwise sit in the page as a visible
     block of content with no way to close it. */
  if (!el.hasAttribute('popover')) {
    console.warn('Pop: this panel has no `popover` attribute, so the browser will ' +
                 'not put it in the top layer and nothing will open or close it. ' +
                 'Add popover to the panel and popovertarget="' + (el.id || 'its-id') +
                 '" to the button.', el);
    return null;
  }
  if (!el.id) el.id = 'pop-' + (++uid) + '-' + Math.random().toString(36).slice(2, 7);

  /* The button that opens it, found the way the browser finds it. The close
     button inside the panel carries the same popovertarget, so anything
     within the panel is skipped. */
  var trigger = toArray(document.querySelectorAll('[popovertarget="' + el.id + '"]'))
    .filter(function (b) { return !el.contains(b); })[0] || null;

  if (!trigger) {
    console.warn('Pop: nothing on the page has popovertarget="' + el.id + '", so ' +
                 'there is no trigger to open it or to anchor it to.', el);
  }

  var arrow = el.querySelector('.pop-arrow');
  var title = el.querySelector('.pop-title');
  var placement = el.getAttribute('data-pop-placement') || opts.placement;
  var offset = parseFloat(el.getAttribute('data-pop-offset'));
  if (!isFinite(offset)) offset = opts.offset;

  var role = el.getAttribute('data-pop-role') || opts.role;
  var focusAttr = el.getAttribute('data-pop-focus');
  var wantFocus = focusAttr === null ? opts.focus : focusAttr !== 'false';

  var anchor = null;
  /* The anchor of a panel that is closing. It keeps the panel where it was
     opened until the fade is over, because the CSS underneath centres it in
     the viewport -- see release() in anchor.js. Held separately from
     `anchor` so that re-opening inside the fade can end it outright rather
     than let it strip the new position. */
  var closing = null;
  var added = { role: false, labelled: false, tabindex: false, haspopup: false };

  /* ---- Semantics, once ---- */
  if (role && role !== 'none' && !el.getAttribute('role')) {
    el.setAttribute('role', role);
    added.role = true;
  }
  if (title && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) {
    if (!title.id) title.id = el.id + '-title';
    el.setAttribute('aria-labelledby', title.id);
    added.labelled = true;
  } else if (!title && added.role) {
    console.warn('Pop: this panel has role="' + role + '" but no .pop-title to name ' +
                 'it, so it announces as an unnamed dialog. Give it a .pop-title, an ' +
                 'aria-label, or data-pop-role="none".', el);
  }
  if (!el.hasAttribute('tabindex')) {
    el.setAttribute('tabindex', '-1');
    added.tabindex = true;
  }
  if (trigger && !trigger.getAttribute('aria-haspopup')) {
    trigger.setAttribute('aria-haspopup', role && role !== 'none' ? role : 'true');
    added.haspopup = true;
  }
  if (trigger) trigger.setAttribute('aria-expanded', 'false');

  function isOpen() {
    /* matches() on a pseudo-class the browser may not know throws, so the
       attribute check is the fallback. */
    try { return el.matches(':popover-open'); }
    catch (e) { return el.hasAttribute('data-pop-open'); }
  }

  /* THE PANEL ITSELF, not the first thing in it. Focusing a control skips
     everything above it — on a panel whose first focusable is the close
     button that is the worst possible landing place, and on one whose first
     focusable is in the footer it means the title and the body are never
     read. The panel carries the name and the content, so focus goes there
     and Tab walks into the controls from the top.

     An [autofocus] inside a popover overrides this, and it is the browser
     that acts on it, not this file — so a panel that really does want the
     cursor in a field says so with the standard attribute and nothing here
     has to guess. */
  function moveFocus() {
    if (el.querySelector('[autofocus]')) return;
    el.focus();
  }

  function onToggle(e) {
    if (e.newState === 'open') {
      el.setAttribute('data-pop-open', '');
      /* Re-opened before the last close finished fading: end that one now,
         so its pending hand-back cannot land on the position about to be
         written here. */
      if (closing) { closing.destroy(); closing = null; }
      if (trigger) {
        trigger.setAttribute('aria-expanded', 'true');
        anchor = Anchor.attach(trigger, el, {
          placement: placement,
          offset: offset,
          arrow: arrow,
          FloatingUIDOM: opts.FloatingUIDOM
        });
      }
      if (wantFocus) moveFocus();
      if (typeof opts.onShow === 'function') opts.onShow(api);
      emitAllowed(el, 'pop:show', { pop: api });
    } else {
      el.removeAttribute('data-pop-open');
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
      if (anchor) { anchor.release(); closing = anchor; anchor = null; }
      if (typeof opts.onHide === 'function') opts.onHide(api);
      emitAllowed(el, 'pop:hide', { pop: api });
    }
  }

  el.addEventListener('toggle', onToggle);

  /* show / hide / toggle are the native methods, wrapped only so a caller
     does not have to care whether the browser has them. */
  function show() {
    if (isOpen()) return;
    if (el.showPopover) el.showPopover();
  }
  function hide() {
    if (!isOpen()) return;
    if (el.hidePopover) el.hidePopover();
  }
  function toggle() { isOpen() ? hide() : show(); }

  function destroy() {
    hide();
    el.removeEventListener('toggle', onToggle);
    if (anchor) { anchor.destroy(); anchor = null; }
    if (closing) { closing.destroy(); closing = null; }
    el.removeAttribute('data-pop-open');
    if (added.role) el.removeAttribute('role');
    if (added.labelled) el.removeAttribute('aria-labelledby');
    if (added.tabindex) el.removeAttribute('tabindex');
    if (trigger) {
      trigger.removeAttribute('aria-expanded');
      if (added.haspopup) trigger.removeAttribute('aria-haspopup');
    }
    byElement.delete(el);
  }

  var api = {
    el: el,
    trigger: trigger,
    show: show,
    hide: hide,
    toggle: toggle,
    isOpen: isOpen,
    destroy: destroy
  };

  byElement.set(el, api);
  return api;
}

function Pop(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-pop]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

/* Takes an id, the panel, or anything inside the panel. */
function get(ref) {
  if (!isBrowser || !ref) return null;
  var el = typeof ref === 'string' ? document.getElementById(ref) : ref;
  if (!el) return null;
  var panel = byElement.has(el) ? el : (el.closest ? el.closest('[data-pop]') : null);
  return (panel && byElement.get(panel)) || null;
}

Pop.create = create;
Pop.get = get;
Pop.show = function (ref) { var i = get(ref); if (i) i.show(); return i; };
Pop.hide = function (ref) { var i = get(ref); if (i) i.hide(); return i; };

export { Pop, create, get };
export default Pop;
