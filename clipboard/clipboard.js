/*!
 * Clipboard: copy a value, and say so
 *
 * Upgrades any button into a copy button. What it copies comes from the
 * markup, so the same behaviour serves a literal value, another element's
 * text, and the input sitting beside it in a field.
 *
 * Markup — literal text:
 *   <button type="button" class="clip-btn" data-clipboard
 *           data-clipboard-text="ck_live_8f2a">
 *     <svg class="clip-icon clip-icon--idle" …></svg>
 *     <svg class="clip-icon clip-icon--done" …></svg>
 *     <span class="clip-label">
 *       <span class="clip-idle">Copy</span>
 *       <span class="clip-done" aria-hidden="true">Copied</span>
 *       <span class="clip-fail" aria-hidden="true">Press Ctrl C</span>
 *     </span>
 *   </button>
 *
 * The done and fail labels are aria-hidden on purpose. They are a picture of
 * the state for whoever can see the button, and the button's name has to stay
 * "Copy" — a name says what a control does, not what just happened. What
 * happened is announced instead, through a live region this script owns, so
 * the two never compete to say it.
 *
 * Markup — a field, where the button needs no attribute of its own because
 * the input is right there:
 *   <div class="clip-field">
 *     <input class="clip-input" type="text" value="https://…" readonly
 *            aria-label="Share link">
 *     <button type="button" class="clip-btn clip-btn--joined" data-clipboard>…</button>
 *   </div>
 *
 * Markup — another element on the page:
 *   <button data-clipboard data-clipboard-target="#install">…</button>
 *   <button data-clipboard data-clipboard-target="previous">…</button>
 *
 * Usage:
 *   import { Clipboard } from 'seadragonui';   // or 'seadragonui/clipboard'
 *   Clipboard();                           // every [data-clipboard] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Clipboard();</script>
 *
 *   Clipboard.create(button, options);     // or one button
 *   Clipboard.get(button);                 // the instance on a button
 *
 * Options:
 *   Clipboard({
 *     root:    document,  // where to look for [data-clipboard]
 *     timeout: 1600,      // ms the copied state is held
 *     text:    null,      // a literal value, or a function (instance) => string
 *     copiedText: 'Copied',            // what the live region says
 *     errorText:  'Copy failed. …',    // and says when it could not
 *     onCopy:  function (instance, detail) {},
 *     onError: function (instance, detail) {}
 *   });
 *
 * data-clipboard-said and data-clipboard-failed override the two messages on
 * one button, which is how a page in another language changes them without a
 * second call.
 *
 * Each instance: { el, text(), copy(), refresh(), destroy() }
 *
 * copy() returns a promise for true or false. It is the same path the click
 * takes, so a host app can trigger it from its own control.
 *
 * Events (bubble from the button):
 *   'clipboard:copy'   detail: { clipboard, text }
 *   'clipboard:error'  detail: { clipboard, text, error }
 *
 * WHERE THE VALUE COMES FROM, in order. The first one that produces a
 * non-empty string wins:
 *   1. data-clipboard-text        — a literal
 *   2. data-clipboard-target      — a CSS selector, or the word 'previous'
 *                                   for the element just before the button
 *   3. the .clip-input inside the enclosing .clip-field
 *   4. the `text` option
 * A target that is an input, textarea or select is read from its value; any
 * other element is read from its textContent. Reading value rather than text
 * matters: an <input> holds nothing between its tags, so textContent on one
 * is always the empty string.
 *
 * THE NAME. The export is `Clipboard`. As a script-tag plugin this was the
 * global `Clip`, because `window.Clipboard` is already a browser interface —
 * the one `navigator.clipboard` is an instance of — and overwriting it would
 * shadow a built-in that other scripts may be feature-detecting. A module
 * never writes to window (the script-tag build puts it at
 * `SeadragonUI.Clipboard`), so the clash is gone. Inside this file `Clipboard`
 * means this function, not the browser interface; nothing here uses that.
 *
 * TWO WAYS TO WRITE, and the second one is not legacy decoration.
 * navigator.clipboard.writeText needs a secure context, which this kit is
 * often not in: a page opened from the file system is not secure, and neither
 * is a plain-http staging box. So there is a fallback over a temporary
 * textarea and execCommand('copy'), which is deprecated and still the only
 * thing that works there.
 *
 * The fallback borrows the selection and the focus, and gives both back. Not
 * doing so is the standard bug in this pattern: copy a share link while the
 * reader is halfway through selecting a paragraph, and the paragraph loses
 * its selection to a textarea that was never on screen.
 *
 * WHEN IT FAILS, which it does, the button says so rather than flashing a
 * tick it has not earned. If the value came from an input, that input is
 * selected as well, so Ctrl C still finishes the job by hand.
 */
import { isBrowser, merge, toArray, emit, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  timeout: 1600,
  text: null,
  copiedText: 'Copied',
  errorText: 'Copy failed. The value is selected, so Ctrl C will copy it.',
  onCopy: null,
  onError: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* One live region for the page, not one per button. The swap of the visible
   label cannot carry this on its own: .clip-done and .clip-fail are marked
   aria-hidden precisely so they never leak into the button's name, which
   stays "Copy" in every state — a name should say what the control does,
   not what just happened. So the "what just happened" is said here.

   The element is styled inline rather than given .sr-only, because it is
   created by script and has to work on a page whose stylesheet has not
   loaded, or has been scoped away. */
var region = null;
var sayTimer = null;

/* How many buttons are live. The region is the page's rather than any one
   button's, so it goes when the last of them does. */
var live = 0;

function say(message) {
  if (!message) return;

  if (!region) {
    region = document.createElement('span');
    region.setAttribute('role', 'status');
    region.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;' +
                           'padding:0;border:0;overflow:hidden;white-space:nowrap;' +
                           'clip:rect(0 0 0 0);clip-path:inset(50%);';
    document.body.appendChild(region);
  }

  /* Copying twice in a row puts the same string in the region twice, and an
     unchanged string is not a change, so some readers say nothing the
     second time. Clearing first, on a later tick, makes it a change again. */
  region.textContent = '';
  clearTimeout(sayTimer);
  sayTimer = setTimeout(function () { region.textContent = message; }, 50);
}

function dropRegion() {
  clearTimeout(sayTimer);
  if (region) region.remove();
  region = null;
}

function isField(node) {
  if (!node) return false;
  var tag = node.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function valueOf(node) {
  if (!node) return '';
  return isField(node) ? String(node.value) : node.textContent;
}

/* The deprecated path, for the pages the Clipboard API will not serve.
   Returns true or false — it is synchronous, unlike the API it stands in
   for, so the caller wraps it in a resolved promise. */
function byTextarea(text) {
  var active = document.activeElement;
  var selection = window.getSelection ? window.getSelection() : null;
  var saved = [];
  var i;

  if (selection) {
    for (i = 0; i < selection.rangeCount; i++) saved.push(selection.getRangeAt(i));
  }

  var ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.setAttribute('aria-hidden', 'true');
  /* Off-screen rather than hidden: a display:none or visibility:hidden
     textarea cannot be selected, so there would be nothing to copy. The
     fixed position keeps the page from scrolling to it. */
  ta.style.cssText = 'position:fixed;top:0;left:-9999px;width:1px;height:1px;' +
                     'padding:0;border:0;opacity:0;';
  document.body.appendChild(ta);
  ta.select();

  var ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }

  ta.remove();

  /* Give back what was borrowed. */
  if (selection && saved.length) {
    selection.removeAllRanges();
    saved.forEach(function (range) { selection.addRange(range); });
  }
  if (active && typeof active.focus === 'function') {
    active.focus({ preventScroll: true });
  }

  return ok;
}

function write(text) {
  if (window.isSecureContext && navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(
      function () { return true; },
      /* Refused rather than unavailable — a missing user gesture, a denied
         permission. The old path sometimes still goes through. */
      function () { return byTextarea(text); }
    );
  }
  return Promise.resolve(byTextarea(text));
}

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var timer = null;

  /* A copy is a promise, and destroy() can land while one is in flight. When
     it settles on a destroyed button it must not put a state class back on,
     start a new timer, announce, or fire events: the promise still resolves
     to whether the text was copied, and that is all. */
  var destroyed = false;

  function sourceNode() {
    var selector = el.getAttribute('data-clipboard-target');

    if (selector === 'previous') {
      var prev = el.previousElementSibling;
      /* The copy affordance in an inline value sits after the code it
         copies, so 'previous' saves giving every one of them an id. */
      return prev || null;
    }
    if (selector) return document.querySelector(selector);

    var field = el.closest ? el.closest('.clip-field') : null;
    if (field) return field.querySelector('.clip-input');

    return null;
  }

  function resolve() {
    if (el.hasAttribute('data-clipboard-text')) {
      return el.getAttribute('data-clipboard-text');
    }

    var node = sourceNode();
    if (node) {
      var found = valueOf(node);
      if (found) return found;
    }

    if (typeof opts.text === 'function') return String(opts.text(api) || '');
    if (opts.text != null) return String(opts.text);

    return '';
  }

  function clearState() {
    el.classList.remove('is-copied', 'is-failed');
  }

  function hold(cls) {
    clearState();
    el.classList.add(cls);
    clearTimeout(timer);
    timer = setTimeout(clearState, opts.timeout);
  }

  function succeeded(text) {
    if (destroyed) return true;
    hold('is-copied');
    say(el.getAttribute('data-clipboard-said') || opts.copiedText);
    var detail = { clipboard: api, text: text };
    emit(el, 'clipboard:copy', detail);
    if (typeof opts.onCopy === 'function') opts.onCopy(api, detail);
    return true;
  }

  function failed(text, error) {
    if (destroyed) return false;
    hold('is-failed');

    /* Leave the value selected so Ctrl C still works by hand. Only for a
       real field — selecting a paragraph the reader did not ask to select
       would be worse than the failure. */
    var node = sourceNode();
    var selected = false;
    if (isField(node)) {
      try { node.focus({ preventScroll: true }); node.select(); selected = true; } catch (e) {}
    }

    /* Only promise the Ctrl C there is something selected for. */
    say(el.getAttribute('data-clipboard-failed') ||
        (selected ? opts.errorText : 'Copy failed.'));

    var detail = { clipboard: api, text: text, error: error || null };
    emit(el, 'clipboard:error', detail);
    if (typeof opts.onError === 'function') opts.onError(api, detail);
    return false;
  }

  function run() {
    var text = resolve();
    if (!text) return Promise.resolve(failed('', new Error('Nothing to copy')));

    return write(text).then(
      function (ok) { return ok ? succeeded(text) : failed(text, null); },
      function (err) { return failed(text, err); }
    );
  }

  function onClick(event) {
    event.preventDefault();
    run();
  }

  var api = {
    el: el,

    text: resolve,
    copy: run,

    /* Nothing is cached, so this is here for symmetry with the other
       components and to cancel a state left mid-flight. */
    refresh: function () {
      clearTimeout(timer);
      clearState();
      return api;
    },

    destroy: function () {
      if (destroyed) return null;
      destroyed = true;
      el.removeEventListener('click', onClick);
      clearTimeout(timer);
      clearState();
      byElement.delete(el);
      live--;
      if (!live) dropRegion();
      return null;
    }
  };

  el.addEventListener('click', onClick);

  /* An icon-only button whose only text is the two aria-hidden labels has
     no accessible name at all, and nothing on screen shows that. Worth one
     line in the console. */
  if (!el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) {
    var named = toArray(el.childNodes).some(function (node) {
      if (node.nodeType === 3) return node.textContent.trim() !== '';
      if (node.nodeType !== 1) return false;
      if (node.getAttribute('aria-hidden') === 'true') return false;
      if (node.classList.contains('clip-label')) {
        return toArray(node.children).some(function (span) {
          return span.getAttribute('aria-hidden') !== 'true' && span.textContent.trim() !== '';
        });
      }
      return node.textContent.trim() !== '';
    });
    if (!named && window.console && console.warn) {
      console.warn('Clipboard: this copy button has no accessible name — every ' +
        'label inside it is aria-hidden. Give it an aria-label.', el);
    }
  }

  byElement.set(el, api);
  live++;
  return api;
}

function Clipboard(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-clipboard]')).forEach(function (el) {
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
  var btn = el.closest ? el.closest('[data-clipboard]') : null;
  return (btn && byElement.get(btn)) || null;
}

Clipboard.create = create;
Clipboard.get = get;

/* The writer on its own, for a host app that has its own button and wants
   only the two-path write and the selection it gives back. */
Clipboard.write = write;

export { Clipboard, create, get };
export default Clipboard;
