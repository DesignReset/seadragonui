export const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

export const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),' +
  'select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function merge(a, b) { return Object.assign({}, a, b || {}); }

export function toArray(list) { return Array.prototype.slice.call(list); }

export function prefersReducedMotion() {
  return isBrowser && !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export function emit(el, name, detail) {
  const event = new CustomEvent(name, { bubbles: true, cancelable: true, detail: detail });
  el.dispatchEvent(event);
  return event;
}

export function onReady(fn) {
  if (!isBrowser) return;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
  else fn();
}

/* Moves focus to the next focusable element after el, else the previous one.
   Where focus goes when the element holding it is about to leave. The next
   focusable thing after it is the closest to where the reader was; the
   previous one is the fallback for an element at the end of the page. */
export function focusNeighbour(el) {
  const all = toArray(document.querySelectorAll(FOCUSABLE)).filter(function (node) {
    /* getClientRects rather than offsetParent: a position:fixed element has
       no offsetParent and would be skipped, and a sticky header's button is
       a perfectly good place for focus to land. */
    return !el.contains(node) && node.getClientRects().length > 0;
  });
  let after = null, before = null;
  for (let i = 0; i < all.length; i++) {
    if (el.compareDocumentPosition(all[i]) & Node.DOCUMENT_POSITION_FOLLOWING) { after = all[i]; break; }
    before = all[i];
  }
  const target = after || before;
  if (target) target.focus();
}

/* ---------------------------------------------------------------------------
   Variants of the helpers above that some components rely on. They behave
   differently from the originals, so they get their own names rather than
   changing the ones above.
   --------------------------------------------------------------------------- */

/* Like merge(), but an `undefined` in `extra` does not overwrite the default:
   merge({ a: 1 }, { a: undefined }) gives { a: undefined },
   mergeDefined({ a: 1 }, { a: undefined }) gives { a: 1 }.
   Only own properties are copied. Used by the vendor wrappers (calendar, charts,
   datepicker, dropzone, kanban, lightbox, maps, rangeslider), toast and dragdrop. */
export function mergeDefined(base, extra) {
  const out = {};
  let k;
  for (k in base) if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
  for (k in extra) {
    if (Object.prototype.hasOwnProperty.call(extra, k) && extra[k] !== undefined) out[k] = extra[k];
  }
  return out;
}

/* Like toArray(), but null / undefined give [] instead of throwing. */
export function toArrayOrEmpty(list) { return Array.prototype.slice.call(list || []); }

/* Like emit(), but the event cannot be cancelled (carousel, image, dragdrop). */
export function emitUncancelable(el, name, detail) {
  const event = new CustomEvent(name, { bubbles: true, cancelable: false, detail: detail });
  el.dispatchEvent(event);
  return event;
}

/* Like emit(), but returns dispatchEvent's boolean: false when a listener
   called preventDefault() (otp, pop, slider, tooltip, transfer, tree, validate). */
export function emitAllowed(el, name, detail) {
  const event = new CustomEvent(name, { bubbles: true, cancelable: true, detail: detail });
  return el.dispatchEvent(event);
}

/* ---------------------------------------------------------------------------
   Numbers
   --------------------------------------------------------------------------- */

/* A number, or null if the attribute is missing or is not one. Not
   parseFloat on its own: parseFloat('') is NaN but parseFloat('12px') is
   12, and an attribute that says '12px' is a mistake worth ignoring rather
   than half-reading. */
export function num(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return isFinite(n) ? n : null;
}

/* Like num(), but reads as much of the value as parseFloat does ('12px' is 12)
   and gives `fallback` rather than null. Used by the vendor wrappers. */
export function numOr(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const n = parseFloat(value);
  return isNaN(n) ? fallback : n;
}

export function clamp(n, min, max) {
  return n < min ? min : (n > max ? max : n);
}

/* Whether the element reads right to left, so a Left/Right key can follow the
   screen rather than the source order. Computed, because dir is usually set
   far above the element, on <html>. */
export function isRtl(el) {
  return window.getComputedStyle(el).direction === 'rtl';
}

/* ---------------------------------------------------------------------------
   Attributes
   --------------------------------------------------------------------------- */

/* An attribute's value, or `fallback` when it is absent. An attribute that is
   present but empty gives '', not the fallback. */
export function attr(el, name, fallback) {
  const v = el.getAttribute(name);
  return v === null ? fallback : v;
}

/* An attribute present with no value means true: data-calendar-editable is the
   natural way to write it, and "" is what that gives you. "false", "0" and
   "no" mean false; a missing attribute gives the fallback. Used by the vendor
   wrappers. */
export function flag(el, name, fallback) {
  if (!el.hasAttribute(name)) return fallback;
  const v = el.getAttribute(name);
  return v !== 'false' && v !== '0' && v !== 'no';
}

/* Like flag(), but only "false" and "0" mean false: "no" is true. Used by
   carousel and dragdrop. */
export function flagUnlessFalse(el, name, fallback) {
  if (!el.hasAttribute(name)) return fallback;
  const v = el.getAttribute(name);
  return v !== 'false' && v !== '0';
}

/* Two numbers out of "160 96" or "160,96". One number is used for both, and
   null means there were none or one of them was not a number. */
export function pair(value) {
  if (!value) return null;
  const parts = String(value).split(/[\s,]+/).filter(Boolean).map(Number);
  if (!parts.length || parts.some(isNaN)) return null;
  return [parts[0], parts.length > 1 ? parts[1] : parts[0]];
}

/* ---------------------------------------------------------------------------
   Finding elements
   --------------------------------------------------------------------------- */

/* node.closest(), but null for no node or one without it: an event target can
   be a text node or the document. */
export function closest(node, sel) {
  return node && node.closest ? node.closest(sel) : null;
}

/* ---------------------------------------------------------------------------
   Text and messages
   --------------------------------------------------------------------------- */

/* For text that is about to go into innerHTML or a quoted attribute. null and
   undefined give ''. */
export function esc(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* Makes a component's warn(key, message): each key is written to the console
   once per page, as "[component] message". */
export function warner(component) {
  const warned = {};
  return function (key, message) {
    if (warned[key]) return;
    warned[key] = true;
    if (typeof console !== 'undefined' && console.warn) console.warn('[' + component + '] ' + message);
  };
}

/* ---------------------------------------------------------------------------
   Third-party libraries
   --------------------------------------------------------------------------- */

/* The library a wrapper was given as an option, else the one a script tag put
   on window under `name`, else null. Call it when the library is needed, never
   at import time. */
export function vendorLib(name, given) {
  return given || (isBrowser && window[name]) || null;
}

/* ---------------------------------------------------------------------------
   Storage (ModeToggle, Direction, ThemeSwitch)
   --------------------------------------------------------------------------- */

const STORES = ['localStorage', 'sessionStorage'];

/* Touching window.sessionStorage can throw outright in a sandboxed frame, so
   resolve it once behind a guard and let the plugin run storage-less. Any name
   other than those two means localStorage. */
export function resolveStore(name) {
  const type = STORES.indexOf(name) === -1 ? 'localStorage' : name;
  try { return { area: window[type] || null, type: type }; }
  catch (e) { return { area: null, type: type }; }
}

export function readStorage(area, key) {
  if (!area) return null;
  try { return area.getItem(key); } catch (e) { return null; }
}

/* null takes the key out. */
export function writeStorage(area, key, value) {
  if (!area) return;
  try {
    if (value === null) area.removeItem(key);
    else area.setItem(key, value);
  } catch (e) { /* storage unavailable (private mode etc.) */ }
}

/* ---------------------------------------------------------------------------
   Shared by the _base/_*-structure page scripts
   --------------------------------------------------------------------------- */

/* Everything a page script has to undo: on() adds a listener, add() takes a
   function, run() undoes them all. */
export function cleanups() {
  let list = [];
  return {
    on: function (target, type, handler) {
      target.addEventListener(type, handler);
      list.push(function () { target.removeEventListener(type, handler); });
    },
    add: function (fn) { list.push(fn); },
    run: function () { list.forEach(function (fn) { fn(); }); list = []; }
  };
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    // The Clipboard API needs a secure context; fall back for file:// pages
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-9999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) {}
    ta.remove();
    return ok;
  }
}

/* The page's one #toast, saying what was copied. */
export function copyToast() {
  const toast = document.getElementById('toast');
  const toastLabel = document.getElementById('toastLabel');
  const toastValue = document.getElementById('toastValue');
  let toastTimer, gone = false;
  return {
    show: function (name, value) {
      if (!toast || gone) return;
      toastLabel.textContent = 'Copied ' + name;
      toastValue.textContent = value;
      toast.classList.add('is-on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('is-on'), 1800);
    },
    destroy: function () {
      gone = true;
      clearTimeout(toastTimer);
      if (toast) toast.classList.remove('is-on');
    }
  };
}

/* Any [data-copy] element copies its value. `label` is what the toast calls it
   when the element has no data-copy-label. Returns a function that undoes it. */
export function copyButtons(label, shared) {
  const toast = shared || copyToast();
  const undo = cleanups();
  document.querySelectorAll('[data-copy]').forEach(btn => {
    undo.on(btn, 'click', async () => {
      const value = btn.dataset.copy;
      if (await copyText(value)) toast.show(btn.dataset.copyLabel || label, value);
    });
  });
  return function () { undo.run(); toast.destroy(); };
}

/* "On this page": built once from the section headings, rendered into the right
   rail (1200px+) and into the drawer/sidebar below that, and then the link for
   the section in view is highlighted. Returns a function that stops watching. */
export function pageToc() {
  function buildToc() {
    const sections = [...document.querySelectorAll('#content > section[id]')];
    if (!sections.length) return;

    const mounts = [document.getElementById('tocNav'), document.getElementById('tocDrawer')].filter(Boolean);
    if (!mounts.length) return;

    mounts.forEach((mount, i) => {
      const title = document.createElement('h3');
      title.className = 'mb-2 text-[11px] font-bold uppercase tracking-[.14em] text-ink';
      title.textContent = 'On this page';
      if (i === 0) title.id = 'tocTitle';

      const list = document.createElement('ul');
      list.className = 'side-list';

      sections.forEach(section => {
        const heading = section.querySelector('h2');
        if (!heading) return;
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.className = 'side-link';
        a.href = '#' + section.id;
        a.textContent = heading.textContent.trim();
        li.appendChild(a);
        list.appendChild(li);
      });

      mount.replaceChildren(title, list);
    });
  }
  buildToc();

  /* Highlight the link for the section currently in view — both copies of the TOC */
  const links = [...document.querySelectorAll('.side-link')].filter(a => a.getAttribute('href').startsWith('#'));
  const targets = links.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);

  let io = null;
  if (targets.length && 'IntersectionObserver' in window) {
    const seen = new Map();
    io = new IntersectionObserver(entries => {
      entries.forEach(en => seen.set(en.target, en.isIntersecting));
      const active = targets.find(t => seen.get(t));
      links.forEach(a => a.classList.toggle('is-active', !!active && a.getAttribute('href') === '#' + active.id));
    }, { rootMargin: '-100px 0px -65% 0px' });
    targets.forEach(t => io.observe(t));
  }

  return function () { if (io) io.disconnect(); };
}
