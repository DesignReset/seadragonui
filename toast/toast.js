/* Toast — brief messages at a corner of the screen
   ---------------------------------------------------------------------------
   Inspired by polonel/SnackBar, written to this kit's conventions rather than
   copied: colour comes from the theme rather than from inline styles, the
   message is set as text rather than as innerHTML, and more than one toast can
   be on screen at once.

   Three things to know
   --------------------
   1. A toast is built by script, so the only markup you write is the trigger.
      Every toast lands in a region — one per position, created the first time
      that position is used and kept afterwards.

   2. `mode` decides what a second toast does while one is still showing:
        stack    every toast is shown, newest nearest the edge  (the default)
        replace  the new toast takes the current one's place
        queue    the new toast waits its turn
      It can be set once for the page, or per toast.

   3. A timer that cannot be stopped fails WCAG 2.2.1, so the countdown pauses
      while the pointer is over a toast or focus is inside it, and
      `duration: 0` means it stays until it is dismissed. Give any toast
      carrying an action a long duration or none at all — five seconds is not
      long enough to read a message, decide, and click Undo.

   Usage
   -----
     import { Toast } from 'seadragonui';            // or 'seadragonui/toast'
     Toast();                                    // defaults + data triggers
     Toast.show({ text: 'Project archived.' });

     Script tag, no bundler:
     <script src="seadragonui/dist/seadragonui.global.js"></script>
     <script>SeadragonUI.Toast();</script>

   Once Toast() has been called, declarative triggers need no JavaScript:
     <button data-toast-show data-toast-text="Saved." data-toast-variant="success">Save</button>

   API
   ---
     Toast(options)             set page defaults, returns { show, dismissAll, … }
     Toast.show(options)        show one, returns its instance
     Toast.dismissAll(position) dismiss everything, or one position's worth
     Toast.get(el)              the instance for an element inside a toast
     Toast.defaults             the defaults object
     Toast.reset()              dismiss everything, remove the regions, restore defaults
     Toast.destroy()            reset(), and stop listening for data triggers
   =========================================================================== */
import { isBrowser, mergeDefined, emit } from '../_base/dom.js';

var POSITIONS = ['top-start', 'top-center', 'top-end',
                 'bottom-start', 'bottom-center', 'bottom-end'];

/* left/right are what most people type; start/end are what the kit uses. */
var POSITION_ALIASES = {
  'top-left': 'top-start', 'top-right': 'top-end',
  'bottom-left': 'bottom-start', 'bottom-right': 'bottom-end',
  'top': 'top-center', 'bottom': 'bottom-center'
};

var DEFAULTS = {
  /* Where toasts appear. One of POSITIONS. */
  position: 'bottom-end',
  /* Milliseconds on screen. 0 keeps it until something dismisses it. */
  duration: 5000,
  /* 'stack' | 'replace' | 'queue' — what a second toast does. */
  mode: 'stack',
  /* How many may stack before the oldest is pushed out. */
  max: 4,
  /* 'neutral' | 'info' | 'success' | 'warning' | 'danger' */
  variant: 'neutral',
  /* Show the close button. */
  dismissible: true,
  /* Hold the countdown while hovered or focused. */
  pauseOnHover: true,
  /* Draw the thin countdown bar along the bottom. */
  progress: false,
  /* true lets `text` carry markup. Only ever for strings you wrote. */
  html: false,
  /* Where regions are appended. */
  root: null
};

var ICONS = {
  info: '<path d="M12 16v-5m0-3.5h.01"/><circle cx="12" cy="12" r="9"/>',
  success: '<path d="m8 12.5 2.5 2.5L16 9"/><circle cx="12" cy="12" r="9"/>',
  warning: '<path d="M12 9v4m0 3.5h.01"/><path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
  danger: '<path d="M12 8v4m0 4h.01"/><circle cx="12" cy="12" r="9"/>'
};

var CLOSE_ICON = '<path d="M6 6l12 12M18 6 6 18"/>';

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function svg(paths) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
         'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
}

function normalisePosition(value) {
  var name = String(value || '').toLowerCase();
  name = POSITION_ALIASES[name] || name;
  return POSITIONS.indexOf(name) === -1 ? DEFAULTS.position : name;
}

/* =========================================================================
   Regions — one per position, made once and kept
   ========================================================================= */

var regions = {};

function regionFor(position, root) {
  var existing = regions[position];
  if (existing && existing.el.isConnected) return existing;

  var el = document.createElement('div');
  el.className = 'toast-region toast-region--' + position;
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', 'Notifications');
  /* A live region has to be in the page BEFORE anything is put into it, or
     the first toast goes unannounced. That is why the region is created
     empty here and the first toast is added a beat later — see whenReady. */
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('aria-relevant', 'additions');
  (root || document.body).appendChild(el);

  var region = {
    el: el, position: position, toasts: [], queue: [],
    /* A new region is not ready for content for one beat — see whenReady. */
    ready: false, pending: [], flushing: false
  };
  regions[position] = region;
  return region;
}

/* A brand new live region needs a beat to be picked up before anything is
   put in it, or the first toast goes unannounced.

   The beat is a task boundary, not a paint: requestAnimationFrame is
   throttled to nothing in a background tab, and a toast that waited for a
   frame that never came would never appear. Both are started and whichever
   arrives first wins.

   Everything raised during that beat waits in the same line and goes in
   together, in the order it was asked for. Without that, a second toast
   would be placed straight away and overtake the first. */
function whenReady(region, fn) {
  if (region.ready) { fn(); return; }

  region.pending.push(fn);
  if (region.flushing) return;
  region.flushing = true;

  var flushed = false;
  function flush() {
    if (flushed) return;
    flushed = true;
    region.ready = true;
    var waiting = region.pending.slice();
    region.pending.length = 0;
    for (var i = 0; i < waiting.length; i++) waiting[i]();
  }

  if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(flush);
  window.setTimeout(flush, 32);
}

/* =========================================================================
   Building one toast
   ========================================================================= */

function build(o) {
  var el = document.createElement('div');
  el.className = 'toast toast--' + o.variant + (o.className ? ' ' + o.className : '');

  /* A failure should interrupt; everything else should wait its turn. */
  var assertive = o.live ? o.live === 'assertive' : o.variant === 'danger';
  el.setAttribute('role', assertive ? 'alert' : 'status');

  var icon = o.icon === undefined ? ICONS[o.variant] : o.icon;
  if (icon) {
    var iconEl = document.createElement('span');
    iconEl.className = 'toast-icon';
    /* A caller may pass a whole <svg>, or just the paths that go inside the
       kit's own 24x24 frame. Test for the <svg> itself, not for any tag at
       all: every icon in ICONS starts with <path, so a bare `<` test sent
       them in unwrapped, with no <svg> root, and they rendered nothing. */
    iconEl.innerHTML = /^\s*<svg/i.test(icon) ? icon : svg(icon);
    el.appendChild(iconEl);
  }

  var body = document.createElement('div');
  body.className = 'toast-body';

  if (o.title) {
    var title = document.createElement('p');
    title.className = 'toast-title';
    title.textContent = o.title;
    body.appendChild(title);
  }

  var text = document.createElement('p');
  text.className = 'toast-text';
  /* textContent unless the caller opted in: a toast often carries a name or
     a filename that came from somewhere else. */
  if (o.html) text.innerHTML = o.text;
  else text.textContent = o.text == null ? '' : String(o.text);
  body.appendChild(text);

  el.appendChild(body);

  if (o.action && o.action.text) {
    var action = document.createElement('button');
    action.type = 'button';
    action.className = 'toast-action';
    action.textContent = o.action.text;
    el.appendChild(action);
  }

  if (o.dismissible) {
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', o.closeLabel || 'Dismiss');
    close.innerHTML = svg(CLOSE_ICON);
    el.appendChild(close);
  }

  if (o.progress && o.duration > 0) {
    var bar = document.createElement('span');
    bar.className = 'toast-progress';
    bar.style.animationDuration = o.duration + 'ms';
    el.appendChild(bar);
  }

  return el;
}

/* =========================================================================
   show()
   ========================================================================= */

var pageDefaults = mergeDefined(DEFAULTS, {});

function show(options) {
  if (!isBrowser) return null;
  var o = mergeDefined(pageDefaults, options || {});
  o.position = normalisePosition(o.position);
  o.duration = Number(o.duration);
  if (isNaN(o.duration) || o.duration < 0) o.duration = 0;

  var region = regionFor(o.position, o.root);

  if (o.mode === 'replace') {
    region.queue.length = 0;
    region.toasts.slice().forEach(function (t) { t.dismiss('replaced'); });
  } else if (o.mode === 'queue' && region.toasts.length) {
    /* A placeholder, so a caller can act on a toast that has not gone up
       yet — dismissing it simply takes it out of the line. */
    var waiting = {
      options: o,
      el: null,
      region: region.position,
      queued: true,
      isOpen: function () { return false; },
      pause: function () { return waiting; },
      resume: function () { return waiting; },
      dismiss: function () {
        var at = region.queue.indexOf(waiting);
        if (at !== -1) region.queue.splice(at, 1);
        return waiting;
      }
    };
    region.queue.push(waiting);
    return waiting;
  } else if (o.mode === 'stack') {
    while (region.toasts.length >= Math.max(1, o.max)) {
      region.toasts[0].dismiss('overflow');
    }
  }

  return mount(region, o);
}

function mount(region, o) {
  var el = build(o);
  var timer = null;
  var remaining = o.duration;
  var startedAt = 0;
  var done = false;
  var trigger = o.trigger || null;

  var api = {
    el: el,
    options: o,
    region: region.position,
    isOpen: function () { return !done && el.isConnected; },

    pause: function () {
      if (done || !timer) return api;
      window.clearTimeout(timer);
      timer = null;
      remaining -= (Date.now() - startedAt);
      el.classList.add('is-paused');
      return api;
    },

    resume: function () {
      if (done || timer || o.duration <= 0) return api;
      if (remaining <= 0) remaining = 0;
      el.classList.remove('is-paused');
      startedAt = Date.now();
      timer = window.setTimeout(function () { api.dismiss('timeout'); }, remaining);
      return api;
    },

    dismiss: function (reason) {
      if (done) return api;
      done = true;
      if (timer) { window.clearTimeout(timer); timer = null; }

      var index = region.toasts.indexOf(api);
      if (index !== -1) region.toasts.splice(index, 1);

      /* Losing focus to nowhere is disorienting, so hand it back to
         whatever opened the toast if that is still on the page. */
      if (el.contains(document.activeElement) &&
          trigger && trigger.isConnected && typeof trigger.focus === 'function') {
        trigger.focus();
      }

      emit(el, 'toast:dismiss', { toast: api, reason: reason || 'manual' });
      if (typeof o.onDismiss === 'function') o.onDismiss(api, reason || 'manual');

      var removed = false;
      function remove() {
        if (removed) return;
        removed = true;
        el.removeEventListener('animationend', remove);
        if (el.parentNode) el.parentNode.removeChild(el);
        next(region);
      }
      el.classList.add('is-leaving');
      el.addEventListener('animationend', remove);
      /* Belt and braces: if the animation never runs, the toast must still go. */
      window.setTimeout(remove, 400);

      return api;
    }
  };

  byElement.set(el, api);

  if (o.dismissible) {
    el.querySelector('.toast-close').addEventListener('click', function () {
      api.dismiss('close');
    });
  }

  if (o.action && o.action.text) {
    el.querySelector('.toast-action').addEventListener('click', function () {
      var event = emit(el, 'toast:action', { toast: api });
      if (typeof o.action.onClick === 'function') o.action.onClick(api);
      /* An action closes the toast unless it says otherwise — the opposite
         of SnackBar, where a custom handler silently left it on screen. */
      if (o.action.dismiss !== false && !event.defaultPrevented) api.dismiss('action');
    });
  }

  if (o.pauseOnHover) {
    /* Two separate reasons to wait. The countdown goes on only when both
       are over, or a mouse passing by would take away a toast that the
       keyboard is in. */
    var hovered = false;
    var focused = false;
    var release = function () { if (!hovered && !focused) api.resume(); };
    el.addEventListener('mouseenter', function () { hovered = true; api.pause(); });
    el.addEventListener('mouseleave', function () { hovered = false; release(); });
    el.addEventListener('focusin', function () { focused = true; api.pause(); });
    el.addEventListener('focusout', function (e) {
      if (el.contains(e.relatedTarget)) return;
      focused = false;
      release();
    });
  }

  region.toasts.push(api);

  function place() {
    /* A toast can be dismissed while it is still waiting for the region's
       first beat — `replace` and a full stack both do that. Placing it then
       would put a toast that has already gone on screen for good. */
    if (done) return;
    region.el.appendChild(el);
    emit(el, 'toast:show', { toast: api });
    if (typeof o.onShow === 'function') o.onShow(api);
    if (o.duration > 0) {
      startedAt = Date.now();
      timer = window.setTimeout(function () { api.dismiss('timeout'); }, remaining);
    }
  }

  whenReady(region, place);

  return api;
}

/* When a queued position empties, the next one in line goes up. */
function next(region) {
  if (!region.queue.length || region.toasts.length) return;
  var waiting = region.queue.shift();
  var live = mount(region, waiting.options);
  /* Anything still holding the placeholder now drives the real toast. */
  waiting.el = live.el;
  waiting.queued = false;
  waiting.dismiss = live.dismiss;
  waiting.pause = live.pause;
  waiting.resume = live.resume;
  waiting.isOpen = live.isOpen;
}

function dismissAll(position) {
  Object.keys(regions).forEach(function (key) {
    if (position && normalisePosition(position) !== key) return;
    regions[key].queue.length = 0;
    regions[key].toasts.slice().forEach(function (t) { t.dismiss('dismissAll'); });
  });
}

/* =========================================================================
   Declarative triggers
   ========================================================================= */

function optionsFromTrigger(btn) {
  var d = btn.dataset;
  var o = { trigger: btn };
  if (d.toastText !== undefined) o.text = d.toastText;
  if (d.toastTitle !== undefined) o.title = d.toastTitle;
  if (d.toastVariant !== undefined) o.variant = d.toastVariant;
  if (d.toastPosition !== undefined) o.position = d.toastPosition;
  if (d.toastMode !== undefined) o.mode = d.toastMode;
  if (d.toastDuration !== undefined) o.duration = parseInt(d.toastDuration, 10);
  if (d.toastDismissible !== undefined) o.dismissible = d.toastDismissible !== 'false';
  if (d.toastProgress !== undefined) o.progress = d.toastProgress !== 'false';
  if (d.toastClass !== undefined) o.className = d.toastClass;
  if (d.toastIcon !== undefined) o.icon = d.toastIcon === 'false' ? false : d.toastIcon;
  if (d.toastAction !== undefined) o.action = { text: d.toastAction };
  return o;
}

/* One listener for the page, put on by the first Toast() rather than by
   loading the file, so importing this does nothing on its own. */
var delegated = false;

function onDocumentClick(event) {
  var btn = event.target.closest ? event.target.closest('[data-toast-show]') : null;
  if (!btn) return;
  show(optionsFromTrigger(btn));
}

/* =========================================================================
   The factory
   ========================================================================= */

function Toast(options) {
  if (options) pageDefaults = mergeDefined(pageDefaults, options);
  if (isBrowser && !delegated) {
    document.addEventListener('click', onDocumentClick);
    delegated = true;
  }
  return {
    show: show,
    dismissAll: dismissAll,
    defaults: pageDefaults
  };
}

function get(el) {
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var box = el.closest ? el.closest('.toast') : null;
  return (box && byElement.get(box)) || null;
}

Toast.show = show;
Toast.dismissAll = dismissAll;
Toast.get = get;
Toast.positions = POSITIONS;
Toast.defaults = DEFAULTS;

/* Mostly for tests and for pages that tear themselves down. */
Toast.reset = function () {
  dismissAll();
  Object.keys(regions).forEach(function (key) {
    var el = regions[key].el;
    if (el.parentNode) el.parentNode.removeChild(el);
    delete regions[key];
  });
  pageDefaults = mergeDefined(DEFAULTS, {});
};

/* reset(), and the trigger listener off as well. The next Toast() puts it
   back. */
Toast.destroy = function () {
  Toast.reset();
  if (delegated) document.removeEventListener('click', onDocumentClick);
  delegated = false;
};

export { Toast, get };
export default Toast;
