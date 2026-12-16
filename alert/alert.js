/*!
 * Alert: dismissible inline message plugin
 *
 * The alert itself is markup — it reads and looks right with no script at
 * all. This adds one thing on top: closing it, and the events around that.
 *
 * Markup:
 *   <div class="alert alert--warning" data-alert role="status">
 *     <span class="alert-icon" aria-hidden="true">
 *       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">...</svg>
 *     </span>
 *     <div class="alert-body">
 *       <p class="alert-title">Payment failed</p>
 *       <p class="alert-text">Your card ending 4242 was declined.</p>
 *       <div class="alert-actions">
 *         <button type="button" class="alert-action">Update card</button>
 *         <button type="button" class="alert-action alert-action--quiet" data-alert-close>Not now</button>
 *       </div>
 *     </div>
 *     <button type="button" class="alert-close" data-alert-close aria-label="Dismiss">
 *       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">...</svg>
 *     </button>
 *   </div>
 *
 * Usage:
 *   import { Alert } from 'seadragonui';       // or 'seadragonui/alert'
 *   Alert();                               // initialises every [data-alert] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Alert();</script>
 *
 *   Alert.create(element, options);        // or initialise a single alert
 *   Alert.get(element);                    // the instance attached to an element, or the
 *                                          // one around it — Alert.get(event.target) works
 *
 * Options (all optional, also settable per alert with data attributes):
 *   Alert({
 *     root:        document,  // where to look for [data-alert]
 *     duration:    180,       // collapse duration in ms       (data-alert-duration="0")
 *     remove:      true,      // take it out of the DOM, or     (data-alert-remove="false")
 *                             // just hide it and keep it for later
 *     returnFocus: null,      // element or selector to focus  (data-alert-return-focus="#x")
 *                             // instead of the default below
 *     onDismiss:   function (instance, reason) {}
 *   });
 *
 * Anything inside the alert carrying data-alert-close dismisses it, so the
 * close button and an action that declines are written the same way.
 *
 * Each instance: { el, dismiss(reason), show(), isOpen(), destroy() }
 *
 * Events (bubble from the alert, so a container or document can listen):
 *   'alert:dismiss'   before anything moves — preventDefault() keeps it open
 *   'alert:dismissed' once it has finished collapsing, just before it leaves
 *   detail: { alert, reason }   reason is 'close', 'api' or whatever is passed
 *
 * Focus: if focus is inside the alert when it goes, it is handed to the next
 * focusable element after the alert, falling back to the previous one — not
 * dropped on the body, which sends a keyboard user back to the top.
 */
import { isBrowser, merge, toArray, prefersReducedMotion, emit, focusNeighbour, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  duration: 180,
  remove: true,
  returnFocus: null,
  onDismiss: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var durationAttr = el.getAttribute('data-alert-duration');
  var removeAttr = el.getAttribute('data-alert-remove');
  var focusAttr = el.getAttribute('data-alert-return-focus');

  var duration = durationAttr === null ? opts.duration : parseInt(durationAttr, 10);
  if (isNaN(duration) || duration < 0) duration = opts.duration;

  var remove = removeAttr === null ? opts.remove !== false : removeAttr !== 'false';
  var returnFocus = focusAttr === null ? opts.returnFocus : focusAttr;

  /* Where it came from, so a hidden alert can be put back exactly there
     rather than at the end of its parent. */
  var parent = el.parentNode;
  var marker = document.createComment(' alert ');
  var open = true;
  var timer = null;

  function onClick(event) {
    var hit = event.target.closest ? event.target.closest('[data-alert-close]') : null;
    if (!hit || !el.contains(hit) || hit.closest('[data-alert]') !== el) return;
    event.preventDefault();
    api.dismiss('close');
  }

  function finish() {
    timer = null;
    el.classList.remove('is-leaving');
    el.style.height = '';
    el.style.transitionDuration = '';

    /* Announced while the element is still in the page. An event fired from
       a detached node bubbles to nothing, so a listener on document — the
       way this is meant to be used — would never hear it. */
    emit(el, 'alert:dismissed', { alert: api, reason: api.reason });

    if (remove) {
      if (el.parentNode) {
        el.parentNode.insertBefore(marker, el);
        el.parentNode.removeChild(el);
      }
    } else {
      el.hidden = true;
    }
  }

  var api = {
    el: el,
    options: opts,
    reason: null,

    isOpen: function () { return open; },

    dismiss: function (reason) {
      if (!open) return api;

      var why = reason || 'api';
      var event = emit(el, 'alert:dismiss', { alert: api, reason: why });
      if (event.defaultPrevented) return api;

      open = false;
      api.reason = why;

      /* Focus first, while the element is still in the page: moving it
         afterwards means a moment with focus on <body>, which some screen
         readers announce as leaving the page. */
      if (el.contains(document.activeElement)) {
        var target = typeof returnFocus === 'string'
          ? document.querySelector(returnFocus)
          : returnFocus;
        if (target && target.isConnected && typeof target.focus === 'function') target.focus();
        else focusNeighbour(el);
      }

      if (typeof opts.onDismiss === 'function') opts.onDismiss(api, why);

      var ms = prefersReducedMotion() ? 0 : duration;
      if (!ms) { finish(); return api; }

      /* Measure, settle, then collapse — the height it starts from is only
         knowable now, and the browser needs to see it before it changes. */
      el.style.height = el.offsetHeight + 'px';
      el.style.transitionDuration = ms + 'ms';
      void el.offsetHeight;
      el.classList.add('is-leaving');
      el.style.height = '0px';

      timer = setTimeout(finish, ms);
      return api;
    },

    /* Puts back an alert dismissed with remove:false, or one taken out of
       the page — the marker is where it was. */
    show: function () {
      if (open) return api;
      if (timer) { clearTimeout(timer); timer = null; }

      el.hidden = false;
      el.classList.remove('is-leaving');
      el.style.height = '';
      el.style.transitionDuration = '';

      if (!el.isConnected) {
        if (marker.parentNode) marker.parentNode.replaceChild(el, marker);
        else if (parent) parent.appendChild(el);
      }

      open = true;
      api.reason = null;
      return api;
    },

    destroy: function () {
      /* Halfway through collapsing: the alert has already been dismissed, so
         finish the job now. Only stopping the timer would leave it on the
         page, with alert:dismissed never announced. */
      if (timer) { clearTimeout(timer); finish(); }
      el.removeEventListener('click', onClick);
      el.classList.remove('is-leaving');
      el.style.height = '';
      el.style.transitionDuration = '';
      byElement.delete(el);
      return null;
    }
  };

  el.addEventListener('click', onClick);

  /* No role is added. Whether an alert is a live region depends on when it
     reaches the page, which only the author knows: one rendered with the
     page should stay silent and be read in its turn, while one added to a
     form after a failed submit wants role="alert". Guessing here would
     make every alert on a page announce itself on load. */

  byElement.set(el, api);
  return api;
}

function Alert(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-alert]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

/* Takes the alert itself or anything inside it, so a handler can go
   straight from event.target to the instance. */
function get(el) {
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var box = el.closest ? el.closest('[data-alert]') : null;
  return (box && byElement.get(box)) || null;
}

Alert.create = create;
Alert.get = get;

export { Alert, create, get };
export default Alert;
