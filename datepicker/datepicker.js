/*!
 * Datepicker: flatpickr, wearing the kit's clothes
 *
 * flatpickr is 24 KB gzipped, has no dependencies and parses dates properly,
 * which is more than can be said for most of the alternatives. What it does
 * not do is look like this kit, sit in a form the way the kit's other fields
 * do, or offer anything above "here is a calendar". This file is the layer
 * between the two: it reads plain attributes, builds the flatpickr config,
 * wraps the input in the kit's field markup, adds the preset rail and the
 * clear button, keeps the form's value and the visible text apart, and then
 * gets out of the way — `.fp` is the flatpickr instance for anything this
 * does not cover.
 *
 * Markup:
 *   <link rel="stylesheet" href="../seadragonui/vendor/flatpickr/flatpickr.css">
 *   <link rel="stylesheet" href="../seadragonui/datepicker/datepicker.css">
 *
 *   <div class="field datepicker" data-datepicker data-datepicker-mode="range">
 *     <label class="field-label" for="when">When</label>
 *     <div class="datepicker-control">
 *       <input class="input" id="when" name="when" type="text"
 *              data-datepicker-input placeholder="Pick two dates">
 *     </div>
 *     <p class="field-help">Up to 30 nights.</p>
 *   </div>
 *
 *   <script src="seadragonui/vendor/flatpickr/flatpickr.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Datepicker();</script>
 *
 * With a bundler (npm i flatpickr):
 *   import flatpickr from 'flatpickr';
 *   import { Datepicker } from 'seadragonui';   // or 'seadragonui/datepicker'
 *   Datepicker.defaults.flatpickr = flatpickr;   // once, for every picker
 *   Datepicker();
 *
 *   The month and week modes each need their flatpickr plugin as well:
 *   import monthSelectPlugin from 'flatpickr/dist/plugins/monthSelect';
 *   import weekSelect from 'flatpickr/dist/plugins/weekSelect/weekSelect';
 *   Datepicker.defaults.monthSelectPlugin = monthSelectPlugin;
 *   Datepicker.defaults.weekSelect = weekSelect;
 *
 * Usage:
 *   Datepicker()                     initialise every [data-datepicker]
 *   Datepicker.create(el, options)   one, with options that beat the attributes
 *   Datepicker.get(el)               the instance, or null
 *
 * Instance:
 *   .fp                      the flatpickr instance, for anything not covered
 *   .input                   the <input> the form submits
 *   .setDate(value, fire)    a date, a pair, or a list; null clears
 *   .getDate()               Date, or an array in range/multiple mode
 *   .value()                 what the form will submit, as a string
 *   .text()                  what the user can see, as a string
 *   .clear()
 *   .open() / .close() / .toggle()
 *   .min(date) / .max(date)  undefined reads, null removes
 *   .disable(list) / .enable(list)
 *   .set(key, value)         any flatpickr option, at runtime
 *   .enabled(on)             undefined toggles
 *   .jumpTo(date)            move the view without selecting
 *   .destroy()
 *
 * Events, all bubbling, all `detail` carrying { dates, value, text }:
 *   datepicker:ready  datepicker:change  datepicker:open  datepicker:close
 *
 * THE FORM VALUE AND THE VISIBLE TEXT ARE TWO DIFFERENT THINGS. A person
 * reading "25/12/2026" and a server reading "2026-12-25" both get what they
 * expect, because flatpickr's altInput does exactly this split and the kit
 * turns it on by default. data-datepicker-format is what the user sees;
 * data-datepicker-value-format is what gets submitted, and it stays ISO
 * unless you have a reason. The one catch is that altInput REPLACES the
 * input in the layout with a second one and hides the original — so every
 * class, placeholder and aria-* on the original has to be carried across.
 * That is what dressAlt() is for, and it is the fiddliest part of this file.
 */
import {
  isBrowser, mergeDefined, toArrayOrEmpty, emit, onReady,
  flag, numOr, warner, vendorLib
} from '../_base/dom.js';

var DEFAULTS = {
  /* single | multiple | range | time | month | week */
  mode: 'single',

  time: false,          /* add the time row to a calendar */
  time24: true,
  seconds: false,
  minuteIncrement: 5,
  hourIncrement: 1,

  /* What the user reads. null means "pick one to suit the mode". */
  format: null,
  /* What the form submits. ISO unless you have a reason. */
  valueFormat: null,

  min: null,
  max: null,
  disable: null,        /* 'weekends' | 'past' | 'future' | list | ranges */
  enable: null,
  value: null,          /* the date to start on */

  inline: false,
  static: false,        /* render in the field's own stacking context */
  position: 'auto',

  presets: null,        /* true | 'range' | 'single' | [ {label, get} ] */
  months: 1,
  weekNumbers: false,
  firstDay: 1,          /* Monday. flatpickr ships Sunday. */

  clear: true,
  icon: true,
  allowInput: false,
  closeOnSelect: true,

  options: null,        /* raw flatpickr options, merged over ours */

  /* The library and its two plugins, when they are not on window. */
  flatpickr: null,
  monthSelectPlugin: null,
  weekSelect: null,

  onReady: null,
  onChange: null,
  onOpen: null,
  onClose: null
};

/* The shortcut rails. Each entry returns what setDate should be given:
   a Date for a single picker, a [start, end] pair for a range.

   These are deliberately plain data rather than flatpickr config, because
   flatpickr has no concept of a preset — the rail is the kit's, built in
   buildPresets() below and dropped into the calendar on its ready hook. */
var PRESETS = {
  range: [
    { label: 'Today',        get: function () { var t = today(); return [t, t]; } },
    { label: 'Yesterday',    get: function () { var d = addDays(today(), -1); return [d, d]; } },
    { label: 'Last 7 days',  get: function () { return [addDays(today(), -6), today()]; } },
    { label: 'Last 30 days', get: function () { return [addDays(today(), -29), today()]; } },
    { label: 'This month',   get: function () { return [startOfMonth(today()), endOfMonth(today())]; } },
    { label: 'Last month',   get: function () {
        var p = addMonths(today(), -1);
        return [startOfMonth(p), endOfMonth(p)];
      } }
  ],
  single: [
    { label: 'Today',     get: function () { return today(); } },
    { label: 'Tomorrow',  get: function () { return addDays(today(), 1); } },
    { label: 'In a week', get: function () { return addDays(today(), 7); } }
  ]
};

var ICONS = {
  calendar: 'M8 2v4M16 2v4M3.5 9.5h17M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v13a1.5 ' +
            '1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V6A1.5 1.5 0 0 1 5 4.5Z',
  clock:    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3.5 2',
  close:    'M6 6l12 12M18 6L6 18'
};

var seq = 0;
var warn = warner('datepicker');

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();
var shimmed = false;

/* ======================================================================= *
   A shim for one flatpickr bug
 * ======================================================================= */

/* When a calendar is too wide to sit either left- or right-aligned to its
   field, flatpickr centres it by writing a rule into the first stylesheet
   it can read. getDocumentStyleSheet() looks for that sheet like this:

       if (!sheet.cssRules) continue;      <- throws here
       try { sheet.cssRules } catch (e) { continue; }

   The guard is one line too late. Reading .cssRules on a cross-origin
   sheet throws SecurityError, and it throws on the line ABOVE the
   try/catch written to swallow exactly that. Every page in this kit loads
   Google Fonts, which is cross-origin and sits first in the head, so the
   throw escapes open() — and positionCalendar is the last thing open()
   does, which leaves the panel displayed but unpositioned.

   An empty same-origin <style> at the very top of <head> is found first,
   reads clean, and flatpickr never reaches the fonts. It holds nothing;
   the one rule flatpickr may put in it targets the arrow pseudo-elements
   that datepicker.css hides anyway, so it cannot show up on screen.

   Cheaper and safer than patching the vendored file, which is copied
   verbatim on purpose. Drop this the day flatpickr moves the guard. */
function shimStyleSheet() {
  if (shimmed || !document.head) return;
  shimmed = true;
  var style = document.createElement('style');
  style.setAttribute('data-datepicker-shim', '');
  document.head.insertBefore(style, document.head.firstChild);
}

/* ======================================================================= *
   Small helpers
 * ======================================================================= */

function svg(path) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
         'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ' +
         'aria-hidden="true"><path d="' + path + '"/></svg>';
}

/* ======================================================================= *
   Dates. Local time throughout, midnight-normalised.
 * ======================================================================= */

/* Everything a preset produces is a whole day, so the time part is zeroed.
   Leaving it at "now" would make "Today" a half-open range that excludes
   this morning the moment it is compared against a stored date. */
function today() {
  var d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date, n) {
  var d = new Date(date.getTime());
  d.setDate(d.getDate() + n);
  return d;
}

/* setMonth on the 31st of a 30-day month rolls into the next one, so the
   day is parked on the 1st first and restored after. */
function addMonths(date, n) {
  var d = new Date(date.getTime());
  var day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return d;
}

function startOfMonth(date) {
  var d = new Date(date.getTime());
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfMonth(date) {
  var d = startOfMonth(date);
  d.setMonth(d.getMonth() + 1);
  d.setDate(0);
  return d;
}

function sameDay(a, b) {
  return !!a && !!b &&
         a.getFullYear() === b.getFullYear() &&
         a.getMonth() === b.getMonth() &&
         a.getDate() === b.getDate();
}

/* ======================================================================= *
   Attribute parsing
 * ======================================================================= */

/* "weekends", "past", "future" and "2026-12-25" all turn up in the same
   attribute, and a JSON array turns up there too. Each entry becomes
   something flatpickr's disable/enable array understands: a string, a
   { from, to } pair, or a predicate. */
function toRules(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Array) return value.map(oneRule);

  var text = String(value).trim();
  if (text.charAt(0) === '[') {
    try { return JSON.parse(text).map(oneRule); }
    catch (e) {
      warn('rules', 'could not parse a disable/enable list as JSON: ' + text);
      return null;
    }
  }
  return text.split(',').map(function (part) { return oneRule(part.trim()); })
             .filter(function (r) { return r !== null; });
}

function oneRule(entry) {
  if (!entry) return null;
  if (typeof entry === 'function') return entry;
  if (typeof entry === 'object') {
    return (entry.from || entry.to) ? { from: entry.from, to: entry.to } : null;
  }

  var text = String(entry).trim();
  var low = text.toLowerCase();

  if (low === 'weekends') {
    return function (date) { var d = date.getDay(); return d === 0 || d === 6; };
  }
  if (low === 'weekdays') {
    return function (date) { var d = date.getDay(); return d > 0 && d < 6; };
  }
  if (low === 'past') {
    return function (date) { return date < today(); };
  }
  if (low === 'future') {
    return function (date) { return date > today(); };
  }

  /* "2026-01-01..2026-01-05" */
  if (text.indexOf('..') !== -1) {
    var ends = text.split('..');
    return { from: ends[0].trim(), to: ends[1].trim() };
  }
  return text;
}

/* A format that suits the mode, so the common case needs no attribute. */
function defaultFormats(opts) {
  var value, shown;

  if (opts.mode === 'time') {
    value = opts.seconds ? 'H:i:S' : 'H:i';
    shown = opts.time24 ? (opts.seconds ? 'H:i:S' : 'H:i')
                        : (opts.seconds ? 'h:i:S K' : 'h:i K');
  } else if (opts.mode === 'month') {
    value = 'Y-m';
    shown = 'F Y';
  } else if (opts.time) {
    value = opts.seconds ? 'Y-m-d H:i:S' : 'Y-m-d H:i';
    shown = opts.time24 ? 'j M Y, H:i' : 'j M Y, h:i K';
  } else {
    value = 'Y-m-d';
    shown = 'j M Y';
  }
  return { value: value, shown: shown };
}

/* ======================================================================= *
   One picker
 * ======================================================================= */

function create(root, options) {
  if (!isBrowser || !root) return null;
  if (byElement.has(root)) return byElement.get(root);

  var opts = mergeDefined(mergeDefined(DEFAULTS, readAttributes(root)), options || {});

  /* Looked up here, not on import: it is an optional install, and on a
     script-tag page its file may load after this one. Without it the field
     stays a plain text input. */
  var flatpickr = vendorLib('flatpickr', opts.flatpickr);
  if (typeof flatpickr !== 'function') {
    throw new Error('seadragonui/datepicker needs flatpickr: npm i flatpickr, then pass it as the ' +
      'flatpickr option, or load vendor/flatpickr/flatpickr.js first.');
  }

  shimStyleSheet();
  var id = 'dp-' + (++seq);

  var input = root.querySelector('[data-datepicker-input]') ||
              root.querySelector('input');
  if (!input) {
    warn('input', 'a [data-datepicker] with no <input> inside it was ' +
         'skipped. The component needs one to hold the value.');
    return null;
  }

  var control = input.parentNode;
  if (!control || !control.classList.contains('datepicker-control')) {
    warn('control', 'the input in a [data-datepicker] is not inside a ' +
         '.datepicker-control — the calendar glyph and clear button need ' +
         'it to position against, so they have been left off.');
    control = null;
  }

  var fmt = defaultFormats(opts);
  var shownFormat = opts.format || fmt.shown;
  var valueFormat = opts.valueFormat || fmt.value;

  var mount = null;
  if (opts.inline) {
    mount = root.querySelector('[data-datepicker-mount]');
    if (!mount) {
      mount = document.createElement('div');
      mount.className = 'datepicker-mount';
      mount.setAttribute('data-datepicker-mount', '');
      root.appendChild(mount);
    }
    root.classList.add('datepicker--inline');
  }

  /* ---- The flatpickr config ------------------------------------------- */

  /* Declared up here because flatpickr calls onReady from inside its own
     constructor — before the assignment below has happened. The hooks set
     it from the instance they are handed, so everything downstream of them
     can rely on it. */
  var fp = null;
  var api = null;

  var config = {
    dateFormat: valueFormat,
    altInput: true,
    altFormat: shownFormat,
    altInputClass: '',          /* filled in by dressAlt, see below */
    allowInput: opts.allowInput,
    clickOpens: true,
    closeOnSelect: opts.closeOnSelect,
    disableMobile: true,        /* see the note in the docs page */
    locale: { firstDayOfWeek: opts.firstDay },
    monthSelectorType: 'static',
    nextArrow: svg('M9 5l7 7-7 7'),
    prevArrow: svg('M15 5l-7 7 7 7'),
    showMonths: Math.max(1, Math.min(3, opts.months | 0 || 1)),
    weekNumbers: !!opts.weekNumbers,
    minuteIncrement: opts.minuteIncrement,
    hourIncrement: opts.hourIncrement,
    time_24hr: !!opts.time24,
    enableSeconds: !!opts.seconds
  };

  if (opts.mode === 'range' || opts.mode === 'multiple') config.mode = opts.mode;
  if (opts.mode === 'time') { config.noCalendar = true; config.enableTime = true; }
  else if (opts.time) config.enableTime = true;

  if (opts.inline) { config.inline = true; config.appendTo = mount; }
  else if (opts.static) config.static = true;
  if (opts.position !== 'auto') config.position = opts.position;

  if (opts.min) config.minDate = opts.min;
  if (opts.max) config.maxDate = opts.max;
  if (opts.value) config.defaultDate = opts.value;

  var disable = toRules(opts.disable);
  var enable = toRules(opts.enable);
  if (disable && disable.length) config.disable = disable;
  if (enable && enable.length) config.enable = enable;

  /* ---- The two plugins, each only when its mode asks ------------------- */

  if (opts.mode === 'month') {
    var monthSelectPlugin = vendorLib('monthSelectPlugin', opts.monthSelectPlugin);
    if (typeof monthSelectPlugin !== 'function') {
      warn('month', 'data-datepicker-mode="month" needs vendor/flatpickr/' +
           'monthSelect.js (or the monthSelectPlugin option), which is not ' +
           'loaded. Falling back to a normal calendar.');
    } else {
      config.plugins = [monthSelectPlugin({
        shorthand: false,
        dateFormat: valueFormat,
        altFormat: shownFormat
      })];
    }
  }

  if (opts.mode === 'week') {
    var weekSelect = vendorLib('weekSelect', opts.weekSelect);
    if (typeof weekSelect !== 'function') {
      warn('week', 'data-datepicker-mode="week" needs vendor/flatpickr/' +
           'weekSelect.js (or the weekSelect option), which is not loaded. ' +
           'Falling back to a normal calendar.');
    } else {
      config.plugins = [weekSelect()];
      config.weekNumbers = true;
    }
  }

  /* ---- The escape hatch ------------------------------------------------ */

  /* Anything flatpickr takes that this component does not name. Merged
     over everything above, so it can correct any of it, but applied
     BEFORE the hooks below, which are not optional: they build the rail,
     dress the alternate input and fire the events. Your own callbacks go
     in the onReady / onChange / onOpen / onClose options instead.

     plugins is the one key that concatenates rather than replaces. Two
     plugins at once is an ordinary thing to want, and a mode that already
     supplied one — month, week — should not silently lose it because you
     added another. */
  if (opts.options) {
    var mine = config.plugins || [];
    var theirs = opts.options.plugins || [];
    config = mergeDefined(config, opts.options);
    if (mine.length || theirs.length) config.plugins = mine.concat(theirs);
  }

  /* ---- Decoration ------------------------------------------------------ */

  var icon = null, clear = null;

  if (control) {
    if (opts.icon) {
      icon = document.createElement('span');
      icon.className = 'datepicker-icon';
      icon.innerHTML = svg(opts.mode === 'time' ? ICONS.clock : ICONS.calendar);
      control.appendChild(icon);
    }
    if (opts.clear) {
      clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'datepicker-clear';
      clear.innerHTML = svg(ICONS.close);
      clear.setAttribute('aria-label', 'Clear the selected date');
      control.appendChild(clear);
    }
    /* The input's right padding has to know how many of the two are there,
       or the text runs underneath them. */
    var pad = (icon ? 1 : 0) + (clear ? 1 : 0);
    if (pad) control.setAttribute('data-datepicker-pad', String(pad));
  }

  /* ---- Build ----------------------------------------------------------- */

  var presetDefs = resolvePresets(opts);
  var rail = null;
  var readyTimer = null;

  var undress = null;          /* puts back what dressAlt changed */

  config.onReady = function (dates, str, instance) {
    fp = instance;
    undress = dressAlt(instance);
    if (presetDefs.length) {
      rail = buildPresets(instance, presetDefs, opts);
      var cal = instance.calendarContainer;

      /* The rail sits BESIDE everything flatpickr drew, so everything
         flatpickr drew is wrapped in a column first. Dropping the rail in
         as a plain child instead would make the calendar a flex row of
         three — rail, month header, day grid — and the header would end up
         alongside the grid as a 12px-wide strip rather than above it. */
      var stack = document.createElement('div');
      stack.className = 'datepicker-stack';
      while (cal.firstChild) stack.appendChild(cal.firstChild);
      cal.appendChild(rail);
      cal.appendChild(stack);
      cal.classList.add('has-presets');
    }
    syncFilled(instance);

    /* Deferred, and not for tidiness. onReady runs part-way through
       flatpickr's constructor: create() has not returned, `api` is still
       null, and nothing outside could yet have attached a listener for
       datepicker:ready. Firing it here would mean firing it at nobody. */
    readyTimer = setTimeout(function () {
      markPresets();
      fire('ready');
      if (typeof opts.onReady === 'function') opts.onReady(api);
    }, 0);
  };

  config.onChange = function (dates, str, instance) {
    fp = instance;
    syncFilled(instance);
    markPresets();
    fire('change');
    if (typeof opts.onChange === 'function') opts.onChange(api);
  };

  config.onOpen = function (dates, str, instance) {
    fp = instance;
    root.classList.add('is-open');
    markPresets();
    fire('open');
    if (typeof opts.onOpen === 'function') opts.onOpen(api);
  };

  config.onClose = function (dates, str, instance) {
    fp = instance;
    root.classList.remove('is-open');
    fire('close');
    if (typeof opts.onClose === 'function') opts.onClose(api);
  };

  fp = flatpickr(input, config);

  if (!fp) {
    warn('build', 'flatpickr refused to initialise on an input. Check the ' +
         'date format and the value already in the field.');
    return null;
  }

  /* ---- Wiring ---------------------------------------------------------- */

  var bound = [];

  function on(el, type, fn) {
    if (!el) return;
    el.addEventListener(type, fn);
    bound.push([el, type, fn]);
  }

  on(clear, 'click', function (e) {
    e.preventDefault();
    e.stopPropagation();        /* or the calendar opens as it empties */
    fp.clear();
    syncFilled(fp);
    markPresets();
    fire('change');
    (fp.altInput || input).focus();
  });

  /* Escape closes, which flatpickr already does, but it leaves focus in
     the calendar. Putting it back on the field is the difference between
     a keyboard user carrying on and a keyboard user starting again. */
  on(root, 'keydown', function (e) {
    if (e.key === 'Escape' && root.classList.contains('is-open')) {
      fp.close();
      (fp.altInput || input).focus();
    }
  });

  /* ---- Helpers that close over this instance --------------------------- */

  function current() { return fp.selectedDates.slice(); }

  function detail() {
    return {
      dates: current(),
      value: input.value,
      text: fp.altInput ? fp.altInput.value : input.value
    };
  }

  function fire(name) {
    emit(root, 'datepicker:' + name, detail());
  }

  function syncFilled(instance) {
    var has = (instance || fp).selectedDates.length > 0;
    root.classList.toggle('is-filled', has);
  }

  /* A preset reads as pressed when what is selected matches what it would
     select. Compared by day rather than by value so a range picker with a
     time on it still lights up. */
  function markPresets() {
    if (!rail) return;
    var picked = current();
    toArrayOrEmpty(rail.querySelectorAll('.datepicker-preset')).forEach(function (btn, i) {
      var want = presetDefs[i].get();
      var list = want instanceof Array ? want : [want];
      var hit = list.length === picked.length && list.every(function (d, n) {
        return sameDay(d, picked[n]);
      });
      btn.setAttribute('aria-pressed', hit ? 'true' : 'false');
    });
  }

  /* ---- The API --------------------------------------------------------- */

  api = {
    el: root,
    input: input,
    fp: fp,
    id: id,
    options: opts,

    setDate: function (value, fire_) {
      fp.setDate(value === null ? [] : value, fire_ !== false);
      syncFilled(fp);
      markPresets();
      return api;
    },

    getDate: function () {
      var d = current();
      if (opts.mode === 'range' || opts.mode === 'multiple') return d;
      return d.length ? d[0] : null;
    },

    value: function () { return input.value; },
    text: function () { return fp.altInput ? fp.altInput.value : input.value; },

    clear: function () {
      fp.clear();
      syncFilled(fp);
      markPresets();
      return api;
    },

    open: function () { fp.open(); return api; },
    close: function () { fp.close(); return api; },
    toggle: function () {
      if (root.classList.contains('is-open')) fp.close(); else fp.open();
      return api;
    },

    min: function (date) {
      if (date === undefined) return fp.config.minDate || null;
      fp.set('minDate', date);
      return api;
    },

    max: function (date) {
      if (date === undefined) return fp.config.maxDate || null;
      fp.set('maxDate', date);
      return api;
    },

    disable: function (list) {
      fp.set('disable', toRules(list) || []);
      return api;
    },

    enable: function (list) {
      fp.set('enable', toRules(list) || []);
      return api;
    },

    set: function (key, value) { fp.set(key, value); return api; },

    jumpTo: function (date) { fp.jumpToDate(date); return api; },

    enabled: function (on_) {
      var next = on_ === undefined ? root.classList.contains('is-disabled') : !!on_;
      root.classList.toggle('is-disabled', !next);
      input.disabled = !next;
      if (fp.altInput) fp.altInput.disabled = !next;
      if (clear) clear.disabled = !next;
      if (!next) fp.close();
      return api;
    },

    destroy: function () {
      clearTimeout(readyTimer);
      bound.forEach(function (b) { b[0].removeEventListener(b[1], b[2]); });
      bound.length = 0;
      if (icon && icon.parentNode) icon.parentNode.removeChild(icon);
      if (clear && clear.parentNode) clear.parentNode.removeChild(clear);
      if (mount && mount.parentNode) mount.parentNode.removeChild(mount);
      if (control) control.removeAttribute('data-datepicker-pad');
      fp.destroy();
      if (undress) undress();
      root.classList.remove('is-open', 'is-filled', 'datepicker--inline');
      byElement.delete(root);
    }
  };

  byElement.set(root, api);
  if (input.disabled) root.classList.add('is-disabled');
  return api;
}

/* ======================================================================= *
   altInput: carrying the original input's clothes across
 * ======================================================================= */

/* flatpickr's altInput is a SECOND input. It inserts it after the real one,
   hides the real one, and gives the new one only the class in
   altInputClass. Everything else — the kit's .input class, the placeholder,
   the id the <label> points at, aria-describedby pointing at the help text
   — stays behind on an element nobody can see any more.
   Without this the field loses its styling, its label and its description
   all at once, which is the single most common way an altInput picker ends
   up inaccessible. */
function dressAlt(fp) {
  var real = fp.input, alt = fp.altInput;
  if (!alt) return null;

  var label = null;
  var oldTab = real.getAttribute('tabindex');
  var oldHidden = real.getAttribute('aria-hidden');

  alt.className = real.className;

  if (real.placeholder) alt.placeholder = real.placeholder;

  /* The <label for> points at the real input's id. Moving the id would
     break anything else referring to it, so the label is repointed at the
     visible field instead and the hidden one keeps its id for the form. */
  if (real.id) {
    alt.id = real.id + '-shown';
    label = real.form
      ? real.form.querySelector('label[for="' + real.id + '"]')
      : document.querySelector('label[for="' + real.id + '"]');
    if (!label) {
      label = (real.closest ? real.closest('.field') : null);
      label = label ? label.querySelector('label[for="' + real.id + '"]') : null;
    }
    if (label) label.setAttribute('for', alt.id);
  }

  ['aria-describedby', 'aria-label', 'aria-labelledby', 'aria-invalid',
   'autocomplete', 'required'].forEach(function (name) {
    if (real.hasAttribute(name)) alt.setAttribute(name, real.getAttribute(name));
  });

  /* The real input still carries the name and the value, and must not be
     announced twice. flatpickr already sets type=hidden on it in newer
     builds; this covers the ones that do not. */
  real.setAttribute('aria-hidden', 'true');
  real.setAttribute('tabindex', '-1');

  /* A calendar is a grid of buttons, not a text field, and the input is
     the thing that opens it. */
  alt.setAttribute('aria-haspopup', 'dialog');
  if (fp.calendarContainer) {
    fp.calendarContainer.setAttribute('role', 'dialog');
    fp.calendarContainer.setAttribute('aria-label', 'Choose a date');
  }

  /* For destroy(): the visible field is gone by then, so the original has to
     be reachable and labelled again. */
  return function () {
    if (label && label.getAttribute('for') === real.id + '-shown') {
      label.setAttribute('for', real.id);
    }
    if (oldTab === null) real.removeAttribute('tabindex');
    else real.setAttribute('tabindex', oldTab);
    if (oldHidden === null) real.removeAttribute('aria-hidden');
    else real.setAttribute('aria-hidden', oldHidden);
  };
}

/* ======================================================================= *
   The preset rail
 * ======================================================================= */

function resolvePresets(opts) {
  var p = opts.presets;
  if (!p) return [];

  /* "Last 30 days" means nothing on a month, week or time picker, and the
     rail would only crowd them. Asked for anyway, it is dropped quietly —
     this is a combination that makes no sense, not a mistake worth a
     console line on every page load. */
  if (['month', 'week', 'time'].indexOf(opts.mode) !== -1) return [];

  if (p instanceof Array) return p;
  if (p === true) return PRESETS[opts.mode === 'range' ? 'range' : 'single'] || [];
  if (typeof p === 'string' && PRESETS[p]) return PRESETS[p];
  warn('presets', 'data-datepicker-presets="' + p + '" is not a known set. ' +
       'Use "range", "single", or leave it empty for the one that suits ' +
       'the mode.');
  return [];
}

function buildPresets(fp, defs, opts) {
  var rail = document.createElement('div');
  rail.className = 'datepicker-presets';
  rail.setAttribute('role', 'group');
  rail.setAttribute('aria-label', 'Shortcuts');

  defs.forEach(function (def) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'datepicker-preset';
    btn.textContent = def.label;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', function () {
      fp.setDate(def.get(), true);
      if (opts.closeOnSelect && !opts.inline) fp.close();
    });
    rail.appendChild(btn);
  });

  return rail;
}

/* ======================================================================= *
   Attributes
 * ======================================================================= */

function readAttributes(el) {
  var out = {};

  var mode = el.getAttribute('data-datepicker-mode');
  if (mode) {
    mode = mode.toLowerCase();
    if (['single', 'multiple', 'range', 'time', 'month', 'week'].indexOf(mode) === -1) {
      warn('mode', 'data-datepicker-mode="' + mode + '" is not a mode. Use ' +
           'single, multiple, range, time, month or week.');
    } else out.mode = mode;
  }

  if (el.hasAttribute('data-datepicker-time')) out.time = flag(el, 'data-datepicker-time', true);
  if (el.hasAttribute('data-datepicker-24h')) out.time24 = flag(el, 'data-datepicker-24h', true);
  if (el.hasAttribute('data-datepicker-seconds')) out.seconds = flag(el, 'data-datepicker-seconds', true);
  if (el.hasAttribute('data-datepicker-inline')) out.inline = flag(el, 'data-datepicker-inline', true);
  if (el.hasAttribute('data-datepicker-static')) out.static = flag(el, 'data-datepicker-static', true);
  if (el.hasAttribute('data-datepicker-week-numbers')) out.weekNumbers = flag(el, 'data-datepicker-week-numbers', true);
  if (el.hasAttribute('data-datepicker-clear')) out.clear = flag(el, 'data-datepicker-clear', true);
  if (el.hasAttribute('data-datepicker-icon')) out.icon = flag(el, 'data-datepicker-icon', true);
  if (el.hasAttribute('data-datepicker-allow-input')) out.allowInput = flag(el, 'data-datepicker-allow-input', true);
  if (el.hasAttribute('data-datepicker-stay-open')) out.closeOnSelect = !flag(el, 'data-datepicker-stay-open', true);

  var pairs = [
    ['data-datepicker-format', 'format'],
    ['data-datepicker-value-format', 'valueFormat'],
    ['data-datepicker-min', 'min'],
    ['data-datepicker-max', 'max'],
    ['data-datepicker-disable', 'disable'],
    ['data-datepicker-enable', 'enable'],
    ['data-datepicker-value', 'value'],
    ['data-datepicker-position', 'position']
  ];
  pairs.forEach(function (p) {
    var v = el.getAttribute(p[0]);
    if (v !== null && v !== '') out[p[1]] = v;
  });

  if (el.hasAttribute('data-datepicker-presets')) {
    var preset = el.getAttribute('data-datepicker-presets');
    out.presets = (preset === '' || preset === 'true') ? true : preset;
  }

  var months = el.getAttribute('data-datepicker-months');
  if (months !== null) out.months = numOr(months, 1);
  var first = el.getAttribute('data-datepicker-first-day');
  if (first !== null) out.firstDay = numOr(first, 1);
  var step = el.getAttribute('data-datepicker-minute-step');
  if (step !== null) out.minuteIncrement = numOr(step, 5);

  return out;
}

/* ======================================================================= *
   Entry point
 * ======================================================================= */

/* Deferred inside the entry point rather than at the bottom of the file,
   the same way Maps() and the rest do it: a page calls Datepicker() once
   wherever its scripts sit, and whether that is before or after the DOM is
   parsed stops being something the page has to think about. The array fills
   in later when it had to wait. */
function Datepicker(options) {
  var made = [];

  function run() {
    toArrayOrEmpty(document.querySelectorAll('[data-datepicker]')).forEach(function (el) {
      var api = create(el, options);
      if (api) made.push(api);
    });
  }

  onReady(run);

  return made;
}

function get(el) { return el ? (byElement.get(el) || null) : null; }

Datepicker.create = create;
Datepicker.get = get;
Datepicker.defaults = DEFAULTS;
Datepicker.presets = PRESETS;

export { Datepicker, create, get };
export default Datepicker;
