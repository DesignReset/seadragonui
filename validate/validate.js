/*!
 * Validate: inline messages for the browser's own form constraints
 *
 * Markup:
 *   <form data-validate novalidate>
 *     <div class="form-summary" hidden></div>
 *
 *     <div class="field">
 *       <label class="field-label" for="email">Work email</label>
 *       <input class="input" id="email" type="email" required
 *              data-validate-message="Enter the email your team uses.">
 *       <p class="field-error"></p>
 *     </div>
 *
 *     <button class="btn btn-primary" type="submit">Create account</button>
 *   </form>
 *
 * Usage:
 *   import { Validate } from 'seadragonui';   // or 'seadragonui/validate'
 *   Validate();   // initialises every [data-validate] form
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Validate();</script>
 *
 *   Validate.create(form, options);
 *   Validate.get(formOrDescendant);
 *
 * Options (all optional, also settable per form with data attributes):
 *   Validate({
 *     root:      document,  // where to look for [data-validate]
 *     summary:   true,      // fill .form-summary on a failed submit  (data-validate-summary)
 *     focusFirst: true,     // focus the first field that failed      (data-validate-focus)
 *     revalidate: 'blur',   // 'blur' | 'input' | 'none' — when a field that has
 *                           //   already failed is checked again      (data-validate-revalidate)
 *     summaryTitle: null,   // overrides "N things need fixing"
 *     onInvalid: null,      // function (fields, instance)
 *     onValid:   null       // function (instance) — passed, about to submit
 *   });
 *
 * Each instance: { form, check(), checkField(el), clear(), destroy() }
 * Events on the form: 'validate:invalid', 'validate:valid'
 *
 * IT DOES NOT IMPLEMENT VALIDATION. `required`, `type="email"`, `minlength`,
 * `pattern`, `min`, `max` and `step` are already implemented, in the browser,
 * in every language it ships, and they keep working when this file does not
 * load. What the browser does badly is SAY so: the message arrives in a
 * bubble that vanishes on the next keystroke, shows one field at a time, and
 * is not reliably reachable by assistive technology. So this reads
 * validationMessage and puts it in the page, where it stays.
 *
 * WHICH MEANS `novalidate` IS REQUIRED ON THE FORM, and this file adds it if
 * the markup forgot. It turns off the bubbles and the browser's own
 * focus-the-first-bad-field, not the constraints themselves —
 * checkValidity() and validationMessage still work exactly as before. A form
 * without the attribute shows both the bubble and the inline message.
 *
 * NOTHING IS RED BEFORE IT HAS BEEN ANSWERED. A field is only marked once it
 * has failed a real check: a submit, or leaving a field that had already
 * failed. Until then an empty required input looks like an empty input,
 * because that is what it is. This mirrors :user-invalid, which does the
 * same job in validate.css for pages with no script.
 *
 * THE MESSAGE IS WIRED, NOT JUST SHOWN. The field gets aria-invalid, and the
 * error paragraph's id is appended to aria-describedby — appended, so a
 * .field-help that was already described stays described. On a failed submit
 * the summary is focused rather than the first bad field, because a list of
 * four problems is more use than being dropped into the first of them.
 */
import { isBrowser, merge, toArray, attr, emitAllowed, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  summary: true,
  focusFirst: true,
  revalidate: 'blur',
  summaryTitle: null,
  onInvalid: null,
  onValid: null
};

var uid = 0;

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();
var FIELDS = 'input, select, textarea';

/* aria-describedby is a list and other things may already be on it — a
   .field-help, most often. These two add and remove one id without
   disturbing the rest. */
function describe(el, id) {
  var list = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  if (list.indexOf(id) === -1) list.push(id);
  el.setAttribute('aria-describedby', list.join(' '));
}

function undescribe(el, id) {
  var list = (el.getAttribute('aria-describedby') || '').split(/\s+/)
    .filter(Boolean).filter(function (x) { return x !== id; });
  if (list.length) el.setAttribute('aria-describedby', list.join(' '));
  else el.removeAttribute('aria-describedby');
}

function create(form, options) {
  if (!isBrowser) return null;
  if (byElement.has(form)) return byElement.get(form);
  if (!form || form.tagName !== 'FORM') {
    console.warn('Validate: this is not a <form>, so there is no submit to check and no ' +
                 'constraints to read. Put data-validate on the form element.', form);
    return null;
  }

  var opts = merge(DEFAULTS, options);
  var wantSummary = attr(form, 'data-validate-summary', String(opts.summary)) !== 'false';
  var wantFocus = attr(form, 'data-validate-focus', String(opts.focusFirst)) !== 'false';
  var revalidate = attr(form, 'data-validate-revalidate', opts.revalidate);
  var titleText = attr(form, 'data-validate-title', opts.summaryTitle);

  var id = 'vld-' + (++uid);

  /* The bubbles have to go, or every message is shown twice. */
  var addedNoValidate = false;
  if (!form.hasAttribute('novalidate')) {
    form.setAttribute('novalidate', '');
    addedNoValidate = true;
  }

  var summaryEl = form.querySelector('.form-summary');
  if (wantSummary && summaryEl) {
    summaryEl.setAttribute('tabindex', '-1');
    /* Not role="alert": the summary is focused when it appears, and an
       alert that is also focused is announced twice on several screen
       readers. */
    if (!summaryEl.getAttribute('aria-live')) summaryEl.setAttribute('aria-live', 'polite');
  }

  /* Fields that have failed at least once. Until a field is in here it is
     never marked, which is the whole "nothing is red before it has been
     answered" rule. */
  var touched = [];

  function controls() {
    return toArray(form.querySelectorAll(FIELDS)).filter(function (f) {
      return !f.disabled && f.type !== 'hidden' && f.type !== 'submit' && f.type !== 'button' &&
             f.willValidate;
    });
  }

  function fieldOf(control) {
    return control.closest ? control.closest('.field, .fieldset') : null;
  }

  /* Where the message goes: an element pointed at by name, the .field-error
     in this control's field, or nothing — in which case the control is
     still marked, it just has nowhere to put words. */
  function errorEl(control) {
    var named = control.getAttribute('data-validate-error');
    if (named) return document.getElementById(named);
    var f = fieldOf(control);
    return f ? f.querySelector('.field-error') : null;
  }

  function labelFor(control) {
    var f = fieldOf(control);
    var lab = f && f.querySelector('.field-label, .fieldset-legend');
    if (lab) return (lab.textContent || '').trim();
    if (control.id) {
      var l = form.querySelector('label[for="' + control.id + '"]');
      if (l) return (l.textContent || '').trim();
    }
    return control.getAttribute('aria-label') ||
           control.getAttribute('placeholder') ||
           control.name || 'This field';
  }

  /* The author's wording wins over the browser's, because "Enter the email
     your team uses" beats "Please enter an email address." — but only when
     the failure is the one the author was talking about. A field that is
     empty gets the missing-value message either way. */
  function messageFor(control) {
    var custom = control.getAttribute('data-validate-message');
    if (custom && !control.validity.valueMissing) return custom;
    var missing = control.getAttribute('data-validate-required');
    if (missing && control.validity.valueMissing) return missing;
    return control.validationMessage;
  }

  function mark(control, message) {
    var f = fieldOf(control);
    if (f) f.classList.add('field--error');
    control.setAttribute('aria-invalid', 'true');

    var box = errorEl(control);
    if (box) {
      if (!box.id) box.id = id + '-e' + touched.indexOf(control);
      box.textContent = message;
      describe(control, box.id);
    }
  }

  function unmark(control) {
    var f = fieldOf(control);
    if (f) f.classList.remove('field--error');
    control.removeAttribute('aria-invalid');

    var box = errorEl(control);
    if (box) {
      box.textContent = '';
      if (box.id) undescribe(control, box.id);
    }
  }

  /* A set of radios is one question with one answer. The browser reports a
     missing answer on every radio in it, so they are marked, cleared and
     counted together. Anything else is a set of one. */
  function setOf(control) {
    if (control.type !== 'radio' || !control.name) return [control];
    return controls().filter(function (c) {
      return c.type === 'radio' && c.name === control.name;
    });
  }

  function checkField(control) {
    if (!control || !control.willValidate) return true;
    var ok = control.checkValidity();
    setOf(control).forEach(function (c) {
      if (ok) unmark(c);
      else mark(c, messageFor(control));
    });
    return ok;
  }

  function fillSummary(bad) {
    if (!wantSummary || !summaryEl) return;

    summaryEl.textContent = '';
    var title = document.createElement('p');
    title.className = 'form-summary-title';
    title.textContent = titleText ||
      (bad.length === 1 ? 'One thing needs fixing' : bad.length + ' things need fixing');
    summaryEl.appendChild(title);

    var list = document.createElement('ul');
    list.className = 'form-summary-list';
    bad.forEach(function (control, i) {
      var li = document.createElement('li');
      /* A link straight to the field, which is the point of a summary —
         and it needs an id to point at, so one is minted if missing. */
      if (!control.id) control.id = id + '-f' + i;
      var a = document.createElement('a');
      a.href = '#' + control.id;
      a.textContent = labelFor(control).replace(/\s*\*$/, '') + ': ' + messageFor(control);
      li.appendChild(a);
      list.appendChild(li);
    });
    summaryEl.appendChild(list);
    summaryEl.hidden = false;
  }

  function clearSummary() {
    if (!summaryEl) return;
    summaryEl.textContent = '';
    summaryEl.hidden = true;
  }

  function check() {
    var bad = [];
    controls().forEach(function (c) {
      if (touched.indexOf(c) === -1) touched.push(c);
    });
    controls().forEach(function (c) {
      if (setOf(c)[0] !== c) return;            // its set has been checked already
      if (!checkField(c)) bad.push(c);
    });

    if (bad.length) {
      fillSummary(bad);
      if (typeof opts.onInvalid === 'function') opts.onInvalid(bad, api);
      emitAllowed(form, 'validate:invalid', { validate: api, fields: bad });
    } else {
      clearSummary();
      if (typeof opts.onValid === 'function') opts.onValid(api);
      emitAllowed(form, 'validate:valid', { validate: api });
    }
    return bad;
  }

  function clear() {
    controls().forEach(unmark);
    touched.length = 0;
    clearSummary();
  }

  /* ---- Events ---- */
  function onSubmit(e) {
    var bad = check();
    if (!bad.length) return;

    e.preventDefault();
    /* The summary first: it says how many and links to each. Only when
       there is no summary is the first bad field the better landing. */
    if (wantFocus) {
      if (wantSummary && summaryEl) summaryEl.focus();
      else bad[0].focus();
    }
  }

  function onBlur(e) {
    if (revalidate !== 'blur') return;
    var c = e.target;
    if (!c.matches || !c.matches(FIELDS)) return;
    /* Only a field that has already failed — leaving an untouched field
       empty is not yet a mistake. */
    if (touched.indexOf(c) === -1) return;
    checkField(c);
  }

  function onInput(e) {
    var c = e.target;
    if (!c.matches || !c.matches(FIELDS)) return;
    if (touched.indexOf(c) === -1) return;
    if (revalidate === 'input') { checkField(c); return; }
    /* On the default 'blur' setting, typing still CLEARS a message once the
       value is good. It never adds one — being told the address is
       malformed halfway through typing it is the complaint people have
       about live validation. */
    if (revalidate === 'blur' && c.getAttribute('aria-invalid') === 'true' && c.checkValidity()) {
      setOf(c).forEach(unmark);
    }
  }

  var frame = null;

  function onReset() {
    window.cancelAnimationFrame(frame);
    frame = window.requestAnimationFrame(clear);
  }

  form.addEventListener('submit', onSubmit);
  form.addEventListener('blur', onBlur, true);   // blur does not bubble
  form.addEventListener('input', onInput);
  form.addEventListener('reset', onReset);

  function destroy() {
    form.removeEventListener('submit', onSubmit);
    form.removeEventListener('blur', onBlur, true);
    form.removeEventListener('input', onInput);
    form.removeEventListener('reset', onReset);
    window.cancelAnimationFrame(frame);
    clear();
    if (addedNoValidate) form.removeAttribute('novalidate');
    if (summaryEl) {
      summaryEl.removeAttribute('tabindex');
      summaryEl.removeAttribute('aria-live');
    }
    byElement.delete(form);
  }

  var api = {
    form: form,
    check: check,
    checkField: checkField,
    clear: clear,
    destroy: destroy
  };

  byElement.set(form, api);
  return api;
}

function Validate(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-validate]')).forEach(function (f) {
      var inst = create(f, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

function get(ref) {
  if (!isBrowser || !ref) return null;
  var el = typeof ref === 'string' ? document.getElementById(ref) : ref;
  if (!el) return null;
  var f = byElement.has(el) ? el : (el.closest ? el.closest('form[data-validate]') : null);
  return (f && byElement.get(f)) || null;
}

Validate.create = create;
Validate.get = get;

export { Validate, create, get };
export default Validate;
