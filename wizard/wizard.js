/*!
 * Wizard: one step at a time, and the indicator that agrees with it
 *
 * A multi-step form is four things that must agree — which panel is showing,
 * which step is marked as current, which steps are marked done, and what the
 * controls at the bottom are offering. Keeping those in step by hand is where
 * the bugs live: a panel showing step 3 under an indicator still pointing at
 * step 2, a Back button active on the first step, a Next button that submits.
 *
 * So: go(n) sets all four. That is the whole job.
 *
 * The indicator alone needs no script. A stepper that reports where a process
 * has reached is markup and CSS — see wizard.css. This is only for the case
 * where the steps are panels the reader moves between.
 *
 * Markup:
 *   <div class="wizard" data-wizard>
 *     <ol class="wizard-steps">
 *       <li>
 *         <button class="wizard-step" type="button">
 *           <span class="wizard-num" aria-hidden="true">1</span>
 *           <span class="wizard-text"><span class="wizard-title">Account</span></span>
 *         </button>
 *       </li>
 *       ...one <li> per step...
 *     </ol>
 *     <div class="wizard-panels">
 *       <section class="wizard-panel" tabindex="-1" aria-label="Account"> ... </section>
 *       ...one panel per step, in the same order...
 *     </div>
 *     <div class="wizard-nav">
 *       <p class="wizard-count"></p>
 *       <button class="btn btn-outline" type="button" data-wizard-back>Back</button>
 *       <button class="btn btn-primary" type="button" data-wizard-next>Next</button>
 *       <button class="btn btn-primary" type="submit" data-wizard-finish>Create account</button>
 *     </div>
 *   </div>
 *
 * Usage:
 *   import { Wizard } from 'seadragonui';   // or 'seadragonui/wizard'
 *   Wizard();   // every [data-wizard] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Wizard();</script>
 *
 *   Wizard.create(el, options);         // or one wizard
 *   Wizard.get(el);                     // the instance on a wizard, or from
 *                                       // anything inside one
 *
 * Options:
 *   Wizard({
 *     root:     document,  // where to look for [data-wizard]
 *     index:    0,         // the step to open on
 *     linear:   true,      // false to let any step be clicked at any time
 *     validate: true,      // check the panel's fields before going forward
 *     focus:    true,      // move focus to the panel after a step change
 *     count:    'Step {n} of {total}',
 *     onChange: function (instance, detail) {}
 *   });
 *
 * data-wizard-index, -linear and -validate win over the options. So does the
 * markup itself: if a step already carries aria-current="step", that is the
 * step it opens on, because the server has already said where things are.
 *
 * Each instance: { el, steps, panels, index(), count(), go(), next(), back(),
 *                  destroy() }
 *
 * Events (bubble from the wizard):
 *   'wizard:change'  detail: { wizard, from, to, cause }
 *
 * CANCEL IT TO REFUSE THE MOVE. preventDefault() on wizard:change is how a
 * page takes over: check a server, ask a question, and call go() yourself
 * when the answer comes back. `cause` says what asked — 'next', 'back',
 * 'step' or 'api'.
 *
 * VALIDATION USES THE BROWSER'S. Going forward, every field in the panel
 * being left is asked checkValidity(), and the first one that says no gets
 * reportValidity() — which focuses it and shows the browser's own message.
 * So `required`, `type="email"`, `min`, `pattern` are the validation, with
 * nothing to configure and no second set of rules to keep in step. It only
 * runs going forward: refusing to let someone back out of a half-filled
 * panel would trap them in it.
 *
 * In free mode a reader can click from step 1 to step 4, and only the panel
 * actually being left is checked — the two in between are not. That is the
 * trade free mode is: if every panel must be valid before the end, keep
 * linear on, or check the lot yourself on submit, where it has to be checked
 * anyway because none of this reaches the server.
 *
 * FOCUS MOVES TO THE PANEL, which is why each panel wants tabindex="-1" and
 * an accessible name — otherwise focus lands somewhere with nothing to
 * announce, and a reader is told only that something changed. The tabindex
 * is added if it is missing, because its absence makes the focus call fail
 * silently; the name cannot be invented, so a missing one is warned about
 * once. Focus is never moved on the first paint: nobody asked for a step
 * change, the page is simply arriving.
 *
 * THE LAST STEP IS NOT "NEXT". There is nothing after it, so Next is hidden
 * and [data-wizard-finish] — the page's own submit button — is shown in its
 * place. Both are left to the page: this never submits anything, because
 * what submitting means is the page's business.
 */
import { isBrowser, merge, toArray, emit, onReady, num } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  index: 0,
  linear: true,
  validate: true,
  focus: true,
  count: 'Step {n} of {total}',
  onChange: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* An attribute that is present means true, 'false' means false, and absent
   means "no opinion" so the option stands. */
function flag(el, attr) {
  if (!el.hasAttribute(attr)) return null;
  var value = el.getAttribute(attr);
  return value !== 'false';
}

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);

  var steps = toArray(el.querySelectorAll('.wizard-steps .wizard-step'));
  var panels = toArray(el.querySelectorAll('.wizard-panels > .wizard-panel'));

  var linear = flag(el, 'data-wizard-linear');
  if (linear === null) linear = !!opts.linear;
  var validate = flag(el, 'data-wizard-validate');
  if (validate === null) validate = !!opts.validate;

  var back = el.querySelector('[data-wizard-back]');
  var next = el.querySelector('[data-wizard-next]');
  var finish = el.querySelector('[data-wizard-finish]');
  var counter = el.querySelector('.wizard-count');

  /* The panels are what there is to show, so they set the length. With no
     panels this is an indicator the page is driving itself, and the step
     list is the length instead. */
  var total = panels.length || steps.length;

  var index = num(el.getAttribute('data-wizard-index'));
  if (index === null) {
    /* The markup's own aria-current, if it has one: a server that rendered
       step 3 has already said so, and overriding it would snap the page
       back to step 1 the moment the script loads. */
    steps.forEach(function (step, n) {
      if (index === null && step.getAttribute('aria-current') === 'step') index = n;
    });
  }
  if (index === null) index = opts.index;
  index = index < 0 ? 0 : (index > total - 1 ? total - 1 : index);

  var api;
  var listeners = [];

  function on(target, type, handler) {
    if (!target) return;
    target.addEventListener(type, handler);
    listeners.push([target, type, handler]);
  }

  function label(n) {
    return String(opts.count)
      .replace('{n}', String(n + 1))
      .replace('{total}', String(total));
  }

  function firstInvalid(n) {
    var panel = panels[n];
    if (!panel) return null;
    var found = null;
    toArray(panel.querySelectorAll('input, select, textarea')).forEach(function (field) {
      if (found || field.disabled || field.readOnly) return;
      if (typeof field.checkValidity === 'function' && !field.checkValidity()) found = field;
    });
    return found;
  }

  function paint(moveFocus) {
    steps.forEach(function (step, n) {
      step.classList.toggle('wizard-step--done', n < index);
      step.classList.toggle('wizard-step--todo', n > index);
      if (n === index) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');

      /* A step you cannot reach is disabled rather than merely inert: it
         then says so before it is pressed, and it leaves the tab order
         instead of being a stop that does nothing. Only a <button> can be
         — a <span> step was never pressable to begin with. */
      if (step.tagName === 'BUTTON') step.disabled = linear && n > index;
    });

    panels.forEach(function (panel, n) {
      if (n === index) panel.removeAttribute('hidden');
      else panel.setAttribute('hidden', '');
    });

    if (counter) counter.textContent = label(index);
    if (back) back.disabled = index === 0;

    /* Next and Finish swap over on the last step. `hidden` rather than
       disabled: the button is not unavailable, it is not the button for
       this step. */
    if (next) next.hidden = index >= total - 1;
    if (finish) finish.hidden = index < total - 1;

    if (moveFocus && panels[index] && panels[index].focus) panels[index].focus();
  }

  function go(to, cause) {
    var target = Number(to);
    if (!isFinite(target)) return false;
    target = target < 0 ? 0 : (target > total - 1 ? total - 1 : target);
    if (target === index) return false;

    if (target > index && validate) {
      var bad = firstInvalid(index);
      if (bad) {
        if (typeof bad.reportValidity === 'function') bad.reportValidity();
        else if (bad.focus) bad.focus();
        return false;
      }
    }

    var detail = { wizard: api, from: index, to: target, cause: cause || 'api' };
    if (emit(el, 'wizard:change', detail).defaultPrevented) return false;

    index = target;
    paint(!!opts.focus);
    if (typeof opts.onChange === 'function') opts.onChange(api, detail);
    return true;
  }

  api = {
    el: el,
    steps: steps,
    panels: panels,

    index: function () { return index; },
    count: function () { return total; },

    go: function (to) { return go(to, 'api'); },
    next: function () { return go(index + 1, 'next'); },
    back: function () { return go(index - 1, 'back'); },

    destroy: function () {
      listeners.forEach(function (entry) {
        entry[0].removeEventListener(entry[1], entry[2]);
      });
      listeners = [];
      byElement.delete(el);
      return null;
    }
  };

  on(next, 'click', function () { go(index + 1, 'next'); });
  /* Enter in a field submits a form by clicking its submit button, and a
     hidden button counts. Before the last step that would send a form that
     is still half filled in, so there it means Next instead. */
  on(finish, 'click', function (e) {
    if (!finish.hidden) return;
    e.preventDefault();
    if (!next || !next.disabled) go(index + 1, 'next');
  });
  on(back, 'click', function () { go(index - 1, 'back'); });

  steps.forEach(function (step, n) {
    if (step.tagName !== 'BUTTON') return;
    on(step, 'click', function () { go(n, 'step'); });
  });

  /* Focus is moved to the panel on every change, so the panel has to be
     able to take it. A missing tabindex makes focus() do nothing at all,
     silently, which is the worst of the three outcomes — so it is added
     rather than warned about. */
  panels.forEach(function (panel) {
    if (!panel.hasAttribute('tabindex')) panel.setAttribute('tabindex', '-1');
  });

  if (steps.length && panels.length && steps.length !== panels.length &&
      window.console && console.warn) {
    console.warn('Wizard: ' + steps.length + ' steps but ' + panels.length +
      ' panels. They are matched by position, so the extras can never be reached.', el);
  }

  var unnamed = panels.filter(function (panel) {
    return !panel.getAttribute('aria-label') && !panel.getAttribute('aria-labelledby');
  });
  if (opts.focus && unnamed.length && window.console && console.warn) {
    console.warn('Wizard: ' + unnamed.length + ' of ' + panels.length +
      ' panels have no accessible name. Focus moves to the panel on every step ' +
      'change, so an unnamed one announces nothing. Give each an aria-label, or ' +
      'point aria-labelledby at its heading.', el);
  }

  byElement.set(el, api);
  paint(false);                          /* never on arrival — see above */
  return api;
}

function Wizard(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-wizard]')).forEach(function (el) {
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
  var host = el.closest ? el.closest('[data-wizard]') : null;
  return (host && byElement.get(host)) || null;
}

Wizard.create = create;
Wizard.get = get;

export { Wizard, create, get };
export default Wizard;
