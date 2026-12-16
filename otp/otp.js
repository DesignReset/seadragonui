/*!
 * OTP: a one-time-code input made of one box per character
 *
 * Markup — boxes written out:
 *   <div class="otp" data-otp data-otp-name="code" aria-label="Verification code">
 *     <input class="otp-input"> ... one per character
 *   </div>
 *
 * Markup — boxes built for you:
 *   <div class="otp" data-otp data-otp-length="6" data-otp-name="code"
 *        aria-label="Verification code"></div>
 *
 * Usage:
 *   import { OTP } from 'seadragonui';     // or 'seadragonui/otp'
 *   OTP();                             // initialises every [data-otp] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.OTP();</script>
 *
 *   OTP.create(element, options);      // or initialise one group
 *   OTP.get(elementOrDescendant);      // the instance
 *
 * Options (all optional, also settable per group with data attributes):
 *   OTP({
 *     root:     document,  // where to look for [data-otp]
 *     length:   6,         // boxes, when they are not in the markup (data-otp-length)
 *     name:     null,      // name of the hidden input that submits (data-otp-name)
 *     pattern:  '[0-9]',   // what one box accepts (data-otp-pattern)
 *     mask:     false,     // type=password in every box     (data-otp-mask)
 *     placeholder: '',     // shown in an empty box          (data-otp-placeholder)
 *     autoSubmit: false,   // submit the form once complete  (data-otp-auto-submit)
 *     onComplete: null,    // function (value, instance)
 *     onChange:   null     // function (value, instance)
 *   });
 *
 * Each instance: { el, inputs, value(), set(v), clear(), focus(), isComplete(), destroy() }
 * Events on the [data-otp] element: 'otp:change', 'otp:complete'
 *
 * WHAT THE BROWSER GIVES AND WHAT THIS ADDS. The caret, the selection, the
 * numeric keypad on a phone and the SMS autofill prompt all come from using
 * real inputs, which is the whole reason this is six of them rather than one
 * input with boxes drawn underneath. What is left is the part that is not a
 * single input's behaviour: moving on after a character, moving back on
 * Backspace from an empty box, and taking a pasted code apart across the row.
 *
 * ONE TAB STOP, NOT SIX. Only the box the cursor would land in is in the tab
 * order; the rest are tabindex="-1" and reached by typing, arrows, or a
 * click. Tab therefore leaves the control the way it leaves any one field.
 * Without this, a form with a six-digit code puts six stops between the box
 * above it and the button below.
 *
 * ONE VALUE, NOT SIX. A hidden input carries the joined code under the name
 * given, so the form posts `code=123456`. Six named boxes would post six
 * fields and make the server reassemble something the page already knows.
 *
 * AUTOFILL LANDS IN ONE BOX AND IS SPREAD FROM THERE. iOS and Android put
 * the whole code into whichever input has autocomplete="one-time-code" — so
 * only the first carries it, and an `input` event longer than one character
 * is treated exactly like a paste. The same path covers a desktop password
 * manager dropping the code in.
 */
import { isBrowser, merge, toArray, attr, emitAllowed, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  length: 6,
  name: null,
  pattern: '[0-9]',
  mask: false,
  placeholder: '',
  autoSubmit: false,
  onComplete: null,
  onChange: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);

  var pattern = attr(el, 'data-otp-pattern', opts.pattern);
  var name = attr(el, 'data-otp-name', opts.name);
  var placeholder = attr(el, 'data-otp-placeholder', opts.placeholder);
  var maskAttr = el.getAttribute('data-otp-mask');
  var mask = maskAttr === null ? !!opts.mask : maskAttr !== 'false';
  var subAttr = el.getAttribute('data-otp-auto-submit');
  var autoSubmit = subAttr === null ? !!opts.autoSubmit : subAttr !== 'false';

  /* One character at a time, anchored, so a pattern written for a whole
     value ("[0-9]{6}") cannot quietly match nothing here. */
  var re;
  try {
    re = new RegExp('^(?:' + pattern + ')$');
  } catch (e) {
    console.warn('OTP: data-otp-pattern is not a valid regular expression, so every ' +
                 'character will be accepted. Pattern was: ' + pattern, el);
    re = null;
  }

  var inputs = toArray(el.querySelectorAll('.otp-input, input'));

  /* No boxes in the markup: build them. The length attribute is the only
     thing that says how many, so a group with neither is a mistake worth
     naming rather than an empty row. */
  if (!inputs.length) {
    var len = parseInt(attr(el, 'data-otp-length', opts.length), 10);
    if (!isFinite(len) || len < 1) {
      console.warn('OTP: this group has no inputs and no usable data-otp-length, so ' +
                   'there is nothing to type into. Add boxes, or data-otp-length="6".', el);
      return null;
    }
    for (var i = 0; i < len; i++) {
      var box = document.createElement('input');
      box.className = 'otp-input';
      el.appendChild(box);
      inputs.push(box);
    }
  }

  var total = inputs.length;

  /* ---- The hidden value ---- */
  var hidden = null;
  if (name) {
    hidden = document.createElement('input');
    hidden.type = 'hidden';
    hidden.name = name;
    el.appendChild(hidden);
  }

  /* ---- Group semantics ---- */
  var addedRole = false;
  if (!el.getAttribute('role')) { el.setAttribute('role', 'group'); addedRole = true; }
  if (!el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) {
    console.warn('OTP: this group has no aria-label or aria-labelledby, so it announces ' +
                 'as an unnamed group of boxes. Name it after what the code is for, ' +
                 'e.g. aria-label="Verification code".', el);
  }

  inputs.forEach(function (box, i) {
    box.classList.add('otp-input');
    box.setAttribute('maxlength', '1');
    box.setAttribute('autocapitalize', 'off');
    box.setAttribute('autocorrect', 'off');
    box.setAttribute('spellcheck', 'false');
    /* A placeholder is always set, even when it is a space: the CSS leans on
       :not(:placeholder-shown) to mark a filled box, and that is only
       dependable when a placeholder exists. */
    box.setAttribute('placeholder', placeholder || ' ');
    box.type = mask ? 'password' : 'text';
    if (mask) box.setAttribute('autocomplete', 'off');
    /* Numeric patterns get the phone keypad; anything else gets letters. */
    if (!box.getAttribute('inputmode')) {
      box.setAttribute('inputmode', /^\[?0-9/.test(pattern) ? 'numeric' : 'text');
    }
    /* Only the first box offers to be autofilled — the platform puts the
       whole code into one input, and two inputs claiming it is undefined. */
    if (i === 0 && !mask && !box.getAttribute('autocomplete')) {
      box.setAttribute('autocomplete', 'one-time-code');
    }
    if (!box.getAttribute('aria-label')) {
      box.setAttribute('aria-label', 'Digit ' + (i + 1) + ' of ' + total);
    }
    box.tabIndex = i === 0 ? 0 : -1;
  });

  function value() {
    return inputs.map(function (b) { return b.value; }).join('');
  }

  function isComplete() {
    return value().length === total;
  }

  /* The single box that Tab reaches: the first empty one, or the last if the
     code is complete. Moved after every change so tabbing back into the
     control lands where typing would continue. */
  function syncTabStop() {
    var target = 0;
    for (var i = 0; i < total; i++) {
      if (!inputs[i].value) { target = i; break; }
      target = i;
    }
    inputs.forEach(function (b, i) { b.tabIndex = i === target ? 0 : -1; });
  }

  var lastEmitted = null;
  var seen = value();   // what the hidden input holds

  function changed() {
    var v = value();
    syncTabStop();
    seen = v;
    if (hidden) hidden.value = v;
    if (v === lastEmitted) return;
    lastEmitted = v;

    if (typeof opts.onChange === 'function') opts.onChange(v, api);
    emitAllowed(el, 'otp:change', { otp: api, value: v });

    if (v.length === total) {
      if (typeof opts.onComplete === 'function') opts.onComplete(v, api);
      emitAllowed(el, 'otp:complete', { otp: api, value: v });
      if (autoSubmit) {
        var form = el.closest ? el.closest('form') : null;
        /* requestSubmit, not submit: it runs validation and fires the
           submit event, which submit() skips. */
        if (form && form.requestSubmit) form.requestSubmit();
        else if (form) form.submit();
      }
    }
  }

  function accepts(ch) {
    return re ? re.test(ch) : true;
  }

  function focusBox(i, select) {
    if (i < 0 || i >= total) return;
    inputs[i].focus();
    if (select !== false) { try { inputs[i].select(); } catch (e) {} }
  }

  /* Write a string from a given box onward, one character per box, skipping
     anything the pattern rejects. Used by paste, by autofill and by set(). */
  function spread(text, from) {
    var chars = String(text).split('');
    var i = from;
    for (var c = 0; c < chars.length && i < total; c++) {
      if (!accepts(chars[c])) continue;
      inputs[i].value = chars[c];
      i++;
    }
    changed();
    focusBox(Math.min(i, total - 1));
    return i;
  }

  function indexOf(box) {
    return inputs.indexOf(box);
  }

  /* ---- Events ---- */
  function onInput(e) {
    var box = e.target;
    var i = indexOf(box);
    if (i < 0) return;

    var v = box.value;

    /* More than one character in a one-character box means it did not come
       from typing: autofill, a paste the browser handled itself, or an IME.
       Treat it as a code and lay it out across the row. */
    if (v.length > 1) {
      box.value = '';
      spread(v, i);
      return;
    }

    if (v && !accepts(v)) {
      box.value = '';
      /* It may have been typed over a character that was there, and then the
         code really is one shorter now. */
      if (value() !== seen) changed();
      return;
    }

    changed();
    if (v) focusBox(i + 1);
  }

  function onKeyDown(e) {
    var box = e.target;
    var i = indexOf(box);
    if (i < 0) return;

    switch (e.key) {
      case 'Backspace':
        /* Already empty: step back and clear that one instead, which is
           what makes a row of boxes feel like one field. A box with a
           character in it is left to the browser. */
        if (!box.value) {
          e.preventDefault();
          if (i > 0) { inputs[i - 1].value = ''; changed(); focusBox(i - 1); }
        }
        break;
      case 'Delete':
        if (!box.value) { e.preventDefault(); focusBox(i + 1); }
        break;
      case 'ArrowLeft':  e.preventDefault(); focusBox(i - 1); break;
      case 'ArrowRight': e.preventDefault(); focusBox(i + 1); break;
      case 'Home':       e.preventDefault(); focusBox(0); break;
      case 'End':        e.preventDefault(); focusBox(total - 1); break;
    }
  }

  function onPaste(e) {
    e.preventDefault();
    var text = (e.clipboardData || window.clipboardData);
    text = text ? text.getData('text') : '';
    if (!text) return;
    /* A pasted code is the whole code: it starts at the first box, not at
       whichever one happened to be focused. */
    inputs.forEach(function (b) { b.value = ''; });
    spread(text.trim(), 0);
  }

  /* Clicking into the middle of a half-typed code puts the cursor where
     typing should continue, not in the gap that was clicked. */
  function onFocusIn(e) {
    var i = indexOf(e.target);
    if (i < 0) return;
    var firstEmpty = -1;
    for (var j = 0; j < total; j++) { if (!inputs[j].value) { firstEmpty = j; break; } }
    if (firstEmpty !== -1 && i > firstEmpty) focusBox(firstEmpty);
    else { try { e.target.select(); } catch (err) {} }
  }

  el.addEventListener('input', onInput);
  el.addEventListener('keydown', onKeyDown);
  el.addEventListener('paste', onPaste);
  el.addEventListener('focusin', onFocusIn);

  /* A reset puts the boxes back; the value has not changed yet when the
     event fires, so this waits a frame the way the slider does. */
  var form = el.closest ? el.closest('form') : null;
  var resetFrame = null;
  function onReset() {
    if (resetFrame) window.cancelAnimationFrame(resetFrame);
    resetFrame = window.requestAnimationFrame(function () {
      resetFrame = null;
      inputs.forEach(function (b) { b.value = ''; });
      lastEmitted = null;
      changed();
    });
  }
  if (form) form.addEventListener('reset', onReset);

  function set(v) {
    inputs.forEach(function (b) { b.value = ''; });
    spread(String(v == null ? '' : v), 0);
  }

  function clear() {
    inputs.forEach(function (b) { b.value = ''; });
    changed();
    focusBox(0);
  }

  function destroy() {
    el.removeEventListener('input', onInput);
    el.removeEventListener('keydown', onKeyDown);
    el.removeEventListener('paste', onPaste);
    el.removeEventListener('focusin', onFocusIn);
    if (form) form.removeEventListener('reset', onReset);
    if (resetFrame) { window.cancelAnimationFrame(resetFrame); resetFrame = null; }
    if (hidden && hidden.parentNode) hidden.parentNode.removeChild(hidden);
    if (addedRole) el.removeAttribute('role');
    inputs.forEach(function (b) { b.tabIndex = 0; });
    byElement.delete(el);
  }

  var api = {
    el: el,
    inputs: inputs,
    value: value,
    set: set,
    clear: clear,
    focus: function () { focusBox(0); },
    isComplete: isComplete,
    destroy: destroy
  };

  syncTabStop();
  if (hidden) hidden.value = value();

  byElement.set(el, api);
  return api;
}

function OTP(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-otp]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

/* Takes the group, or anything inside it. */
function get(ref) {
  if (!isBrowser || !ref) return null;
  var el = typeof ref === 'string' ? document.getElementById(ref) : ref;
  if (!el) return null;
  var g = byElement.has(el) ? el : (el.closest ? el.closest('[data-otp]') : null);
  return (g && byElement.get(g)) || null;
}

OTP.create = create;
OTP.get = get;

export { OTP, create, get };
export default OTP;
