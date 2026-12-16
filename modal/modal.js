/*!
 * Modal: accessible dialog plugin
 *
 * Markup:
 *   <button type="button" class="btn btn-primary" data-modal-open="confirm">Delete</button>
 *
 *   <div class="modal" data-modal id="confirm" hidden>
 *     <div class="modal-backdrop" data-modal-backdrop></div>
 *     <div class="modal-dialog">
 *       <header class="modal-header">
 *         <h2 class="modal-title">Delete this project?</h2>
 *         <button type="button" class="modal-close" data-modal-close aria-label="Close">…</button>
 *       </header>
 *       <div class="modal-body">…</div>
 *       <footer class="modal-footer">
 *         <button type="button" class="btn btn-outline" data-modal-close>Cancel</button>
 *         <button type="button" class="btn btn-primary">Delete</button>
 *       </footer>
 *     </div>
 *   </div>
 *
 * Usage:
 *   import { Modal } from 'seadragonui';   // or 'seadragonui/modal'
 *   Modal();   // wires every [data-modal] and every [data-modal-open]
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Modal();</script>
 *
 *   Modal.create(element, options);  // or initialise a single modal
 *   Modal.get('confirm');            // by id, or pass the element
 *   Modal.open('confirm');           // shortcut
 *   Modal.closeAll();
 *   Modal.destroy();                 // every modal, and the page-wide [data-modal-open] listener
 *
 * Options (all optional, also settable per modal with data attributes):
 *   Modal({
 *     root:            document,  // where to look for [data-modal]
 *     closeOnBackdrop: true,      // click the backdrop to close  (data-modal-static)
 *     closeOnEscape:   true,      // Escape closes                (data-modal-close-on-escape="false")
 *     lockScroll:      true,      // freeze the page behind       (data-modal-lock-scroll="false")
 *     returnFocus:     true,      // focus the opener again on close
 *     initialFocus:    null,      // selector focused on open     (data-modal-initial-focus=".x")
 *     onOpen:          function (instance) {},
 *     onClose:         function (instance) {}
 *   });
 *
 * Each instance: { el, open(trigger), close(), toggle(), isOpen(), destroy() }
 * Events fired on the [data-modal] element (both bubble): 'modal:open', 'modal:close'
 *   detail: { modal, trigger }
 */
import { isBrowser, merge, emitUncancelable, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  closeOnBackdrop: true,
  closeOnEscape: true,
  lockScroll: true,
  returnFocus: true,
  initialFocus: null,
  onOpen: null,
  onClose: null
};

var FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
  'audio[controls]', 'video[controls]', '[contenteditable]:not([contenteditable="false"])'
].join(',');

var BASE_Z = 90;
var stack = [];   // open instances, innermost last
var live = [];    // every instance, so Modal.destroy() can reach them
var uid = 0;

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* ---- Page scroll lock, shared by every modal that asks for it ---------- */
var lockCount = 0;
var savedPadding = '';

function lockPage() {
  if (lockCount++ > 0) return;
  var doc = document.documentElement;
  var gap = window.innerWidth - doc.clientWidth;
  savedPadding = doc.style.paddingRight;
  /* Pad by the scrollbar's width so the page behind does not jump sideways. */
  if (gap > 0) doc.style.paddingRight = gap + 'px';
  doc.classList.add('modal-open');
}

function unlockPage() {
  if (lockCount === 0 || --lockCount > 0) return;
  var doc = document.documentElement;
  doc.classList.remove('modal-open');
  doc.style.paddingRight = savedPadding;
  savedPadding = '';
}

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var dialog = el.querySelector('.modal-dialog, [data-modal-dialog]');
  if (!dialog) return null;

  var backdrop = el.querySelector('[data-modal-backdrop], .modal-backdrop');
  var id = ++uid;

  var staticBackdrop = el.hasAttribute('data-modal-static');
  var escAttr = el.getAttribute('data-modal-close-on-escape');
  var lockAttr = el.getAttribute('data-modal-lock-scroll');
  var closeOnBackdrop = staticBackdrop ? false : opts.closeOnBackdrop;
  var closeOnEscape = escAttr === null ? opts.closeOnEscape : escAttr !== 'false';
  var lockScroll = lockAttr === null ? opts.lockScroll : lockAttr !== 'false';
  var initialFocus = el.getAttribute('data-modal-initial-focus') || opts.initialFocus;

  var opener = null;
  var locked = false;

  /* ---- ARIA wiring ---- */
  dialog.setAttribute('role', dialog.getAttribute('role') || 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1');

  var title = el.querySelector('.modal-title, [data-modal-title]');
  if (title && !dialog.getAttribute('aria-labelledby')) {
    if (!title.id) title.id = 'modal-title-' + id;
    dialog.setAttribute('aria-labelledby', title.id);
  }
  if (backdrop) backdrop.setAttribute('aria-hidden', 'true');
  /* A modal always starts closed, even if the markup forgot the hidden
     attribute — otherwise it flashes over the page before the script runs.
     Call open() yourself if a dialog should greet the visitor. */
  el.hidden = true;

  function isOpen() { return !el.hidden; }

  function focusable() {
    return Array.prototype.filter.call(dialog.querySelectorAll(FOCUSABLE), function (node) {
      return node.offsetWidth || node.offsetHeight || node.getClientRects().length;
    });
  }

  function emit(name, trigger) {
    var detail = { modal: api, trigger: trigger || null };
    emitUncancelable(el, name, detail);
  }

  function open(trigger) {
    if (isOpen()) return;

    opener = trigger || (document.activeElement !== document.body ? document.activeElement : null);
    el.hidden = false;
    /* Stacked modals each sit two steps above the one below. */
    stack.push(api);
    el.style.zIndex = BASE_Z + (stack.length - 1) * 2;

    if (lockScroll) { lockPage(); locked = true; }

    var target = initialFocus ? dialog.querySelector(initialFocus) : null;
    if (!target) target = dialog.querySelector('[data-modal-autofocus]');
    if (!target) target = focusable()[0];
    (target || dialog).focus();

    if (typeof opts.onOpen === 'function') opts.onOpen(api);
    emit('modal:open', opener);
  }

  function close() {
    if (!isOpen()) return;

    el.hidden = true;
    el.style.zIndex = '';
    var at = stack.indexOf(api);
    if (at !== -1) stack.splice(at, 1);

    if (locked) { unlockPage(); locked = false; }

    if (opts.returnFocus && opener && document.contains(opener)) opener.focus();
    opener = null;

    if (typeof opts.onClose === 'function') opts.onClose(api);
    emit('modal:close');
  }

  function toggle(trigger) { isOpen() ? close() : open(trigger); }

  /* ---- Event handlers ---- */
  function onClick(e) {
    if (e.target.closest('[data-modal-close]')) { e.preventDefault(); close(); return; }
    if (closeOnBackdrop && backdrop && e.target === backdrop) close();
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && closeOnEscape) {
      /* Only the topmost modal answers Escape. */
      if (stack[stack.length - 1] === api) { e.preventDefault(); close(); }
      return;
    }
    if (e.key !== 'Tab') return;

    /* Focus trap: wrap at both ends of the dialog. */
    var list = focusable();
    if (!list.length) { e.preventDefault(); dialog.focus(); return; }
    var first = list[0], last = list[list.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  }

  /* Focus that escapes the dialog — a browser-chrome Tab, a stray script — comes back. */
  function onFocusIn(e) {
    if (!isOpen() || stack[stack.length - 1] !== api) return;
    if (!el.contains(e.target)) {
      var list = focusable();
      (list[0] || dialog).focus();
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeyDown);
  document.addEventListener('focusin', onFocusIn);

  function destroy() {
    close();
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('focusin', onFocusIn);
    dialog.removeAttribute('aria-modal');
    byElement.delete(el);
    var at = live.indexOf(api);
    if (at !== -1) live.splice(at, 1);
  }

  var api = {
    el: el,
    open: open,
    close: close,
    toggle: toggle,
    isOpen: isOpen,
    destroy: destroy
  };

  byElement.set(el, api);
  live.push(api);
  return api;
}

/* ---- Openers anywhere on the page ------------------------------------- */
var delegated = false;

/* The options of each Modal() call, one per root, newest last. A modal added
   to the page afterwards is created when it is first opened, and has to get
   the options it would have had if it had been there from the start. */
var calls = [];

function rememberCall(opts) {
  calls = calls.filter(function (c) {
    return c.root !== opts.root && (!c.root || c.root.isConnected !== false);
  });
  calls.push(opts);
}

function optionsFor(el) {
  for (var i = calls.length - 1; i >= 0; i--) {
    if (!calls[i].root || calls[i].root.contains(el)) return calls[i];
  }
  return undefined;
}

function resolve(ref) {
  if (!isBrowser || !ref) return null;
  var el = typeof ref === 'string' ? document.getElementById(ref) : ref;
  return el ? byElement.get(el) || create(el, optionsFor(el)) : null;
}

function onDocumentClick(e) {
  var trigger = e.target.closest('[data-modal-open]');
  if (!trigger) return;
  var inst = resolve(trigger.getAttribute('data-modal-open'));
  if (!inst) return;
  e.preventDefault();
  inst.open(trigger);
}

function Modal(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    rememberCall(opts);
    Array.prototype.forEach.call(root.querySelectorAll('[data-modal]'), function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
    if (!delegated) {
      document.addEventListener('click', onDocumentClick);
      delegated = true;
    }
  }

  onReady(init);

  return instances;
}

function get(ref) {
  if (!isBrowser) return null;
  var el = typeof ref === 'string' ? document.getElementById(ref) : ref;
  return el ? byElement.get(el) || null : null;
}

Modal.create = create;
Modal.get = get;
Modal.open = function (ref, trigger) {
  var inst = resolve(ref);
  if (inst) inst.open(trigger);
  return inst;
};
Modal.close = function (ref) {
  var inst = Modal.get(ref);
  if (inst) inst.close();
  return inst;
};
Modal.closeAll = function () {
  stack.slice().reverse().forEach(function (inst) { inst.close(); });
};

/* The opener listener is the page's rather than any one modal's, so no
   instance's destroy() can take it off. This does, for a framework tearing
   the page down; the next Modal() puts it back. */
Modal.destroy = function () {
  live.slice().forEach(function (inst) { inst.destroy(); });
  if (delegated) document.removeEventListener('click', onDocumentClick);
  delegated = false;
  calls = [];
};

export { Modal, create, get };
export default Modal;
