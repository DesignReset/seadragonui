/*!
 * Calendar: FullCalendar, wearing the kit's clothes
 *
 * FullCalendar is very good at the hard part — laying out overlapping events
 * across days, weeks and months, and letting you drag them around. It is
 * indifferent to everything else. Its own toolbar is a row of grey buttons,
 * its dark mode is keyed on an attribute this kit does not set, and its CSS
 * class names are hashed build artefacts. This file is the layer between the
 * two: it builds the calendar, turns plain JSON into events, puts a kit
 * toolbar on top, wraps the whole thing in the markup conventions every other
 * component here follows, and then gets out of the way. `.calendar` is the
 * FullCalendar instance for anything this does not cover.
 *
 * Markup:
 *   <link rel="stylesheet" href="../seadragonui/vendor/fullcalendar/skeleton.css">
 *   <link rel="stylesheet" href="../seadragonui/vendor/fullcalendar/theme.css">
 *   <link rel="stylesheet" href="../seadragonui/calendar/calendar.css">
 *
 *   <div class="calendar" data-calendar data-calendar-view="dayGridMonth">
 *     <div class="calendar-head">
 *       <div class="calendar-tools" data-calendar-toolbar></div>
 *     </div>
 *
 *     <div class="calendar-frame">
 *       <div class="calendar-canvas" data-calendar-canvas></div>
 *     </div>
 *
 *     <script type="application/json" data-calendar-data>
 *       { "events": [ { "title": "Standup", "start": "2026-12-07T09:30" } ] }
 *     </script>
 *   </div>
 *
 *   <script src="seadragonui/vendor/fullcalendar/fullcalendar.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Calendar();</script>
 *
 * With a bundler (npm i fullcalendar temporal-polyfill):
 *   import * as FullCalendar from 'fullcalendar/all';
 *   import classicTheme from 'fullcalendar/themes/classic';
 *   import { Calendar } from 'seadragonui';   // or 'seadragonui/calendar'
 *   Calendar.defaults.FullCalendar = FullCalendar;   // once, for every calendar
 *   Calendar({ options: { plugins: [classicTheme] } });
 *
 * Usage:
 *   Calendar()                    initialise every [data-calendar] on the page
 *   Calendar.create(el, options)  one, with options that beat the attributes
 *   Calendar.get(el)              the instance, or null
 *
 * Instance:
 *   .calendar                     the FullCalendar instance, for anything
 *                                 here does not cover
 *   .view(name)                   switch view; no argument reads it
 *   .prev() / .next() / .today()
 *   .goto(date)
 *   .title()                      the heading FullCalendar computed
 *   .setData(data)                replace every event
 *   .add(event)                   one more; returns its id
 *   .update(id, patch)            change one
 *   .remove(id)                   drop one
 *   .find(id)                     the event as plain JSON, or null
 *   .events()                     everything currently loaded, as plain JSON
 *   .load(url)                    fetch and draw
 *   .refetch()                    re-request every remote source
 *   .busy(on)                     the veil
 *   .empty(on, title, hint)       the empty state
 *   .error(on, title, hint)       the error state
 *   .size()                       re-measure after the frame changed size
 *   .destroy()
 *
 * Events, on the root: calendar:ready, calendar:update, calendar:select,
 * calendar:move, calendar:dates, calendar:error.
 *
 * WHY THE TOOLBAR IS OURS AND NOT FULLCALENDAR'S. headerToolbar is set to
 * false here, always. Its buttons cannot be given a class, so dressing them
 * would mean writing rules against hashed selectors, which calendar.css
 * explains at length is not possible. Rebuilding the row out of .btn and
 * .icon-btn costs about sixty lines and gets a toolbar identical to every
 * other one in the kit, keyboard behaviour included. The view switcher is a
 * segmented control for the same reason it is one in Charts: picking a view
 * is one choice with several answers.
 *
 * WHY THERE IS NO COLOUR CODE IN HERE EITHER. Like maps.js and unlike
 * charts.js, this file never names a colour. A tone is handed to FullCalendar
 * as the event's own `color`, holding a var() reference — see the foot of
 * calendar.css for why it cannot be a class — so the browser resolves it and
 * .dark needs no listener and no redraw.
 *
 * WHY THE EMPTY STATE IS NOT AUTOMATIC. Charts and Maps show it the moment
 * they have nothing to draw, because an empty chart is a lie and an empty map
 * is a grey box. An empty calendar is neither: December with no events in it
 * is still a perfectly good December, and covering it up would hide the one
 * thing the reader came for. So the overlay is off unless asked for, with
 * data-calendar-empty or .empty(true). The error state IS automatic, because
 * a source that failed to load means the grid is now quietly lying about
 * being empty.
 *
 * WHY EVERY CALENDAR CARRIES A LIST NOBODY CAN SEE. A month grid is a table
 * of boxes to a sighted reader and a thicket of nested divs to everything
 * else; FullCalendar's own markup is good but a screen reader still has to
 * walk a grid to find out what is on the 14th. Each instance keeps an
 * off-screen <ul> of the events in view, rebuilt whenever they change, for
 * the same reason every map here carries a list of its places. It is also
 * what prints.
 */
import {
  isBrowser, mergeDefined, toArrayOrEmpty, emit, onReady,
  flag, numOr, esc, warner, vendorLib
} from '../_base/dom.js';

var DEFAULTS = {
  view: 'dayGridMonth',    /* the view to open on                         */
  views: null,             /* buttons to offer; null uses VIEW_ORDER      */
  date: null,              /* the date to open on; null is today          */

  events: null,            /* an array, or null to read the JSON block    */
  url: null,               /* a remote source                            */
  sources: null,           /* several, FullCalendar's eventSources        */

  editable: false,         /* drag to move, drag the edge to resize       */
  selectable: false,       /* drag across empty space to select a range   */

  height: 'auto',          /* 'auto' | a number of pixels                 */
  firstDay: null,          /* 0 Sunday … 1 Monday; null is the locale's   */
  weekNumbers: false,
  nowIndicator: true,
  maxEvents: 3,            /* per day before a "+N more" link; true fits  */
  slotMin: null,           /* '07:00' — the earliest hour a day shows     */
  slotMax: null,
  businessHours: false,
  navLinks: true,          /* click a day name to jump to that view       */

  toolbar: true,
  title: true,
  list: true,              /* the off-screen list                        */

  empty: false,           /* the overlay up front; see the header note    */
  emptyText: 'Nothing scheduled.',
  emptyHint: 'No events fall in the range being shown.',
  errorText: 'Those events could not be loaded.',
  errorHint: 'The request for the event source failed.',

  locale: null,
  options: null,           /* raw FullCalendar options, merged over ours   */
  FullCalendar: null,      /* the library; window.FullCalendar if not given */

  onReady: null,
  onChange: null,
  onSelect: null,
  onDates: null
};

/* The five views the kit offers, in the order the switcher shows them.
   FullCalendar has more; any of them can be named in data-calendar-view and
   will work, it just will not get a button unless it is listed here. */
var VIEWS = {
  dayGridMonth:   { label: 'Month', title: 'Month grid' },
  timeGridWeek:   { label: 'Week',  title: 'Week, by hour' },
  timeGridDay:    { label: 'Day',   title: 'One day, by hour' },
  listWeek:       { label: 'List',  title: 'This week as a list' },
  multiMonthYear: { label: 'Year',  title: 'The whole year' }
};

var VIEW_ORDER = ['dayGridMonth', 'timeGridWeek', 'timeGridDay', 'listWeek', 'multiMonthYear'];

/* The six families Charts and Maps draw from. A tone may be given as a
   number, which indexes this list, or as one of these names. Either way it
   leaves here as a var() reference and is resolved by the browser. */
var TONES = ['primary', 'info', 'success', 'warning', 'danger', 'secondary'];

var warn = warner('calendar');

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* ======================================================================= *
   Helpers
   ======================================================================= */

function svg(path) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
         'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
         'width="16" height="16" aria-hidden="true">' + path + '</svg>';
}

var ICONS = {
  prev: svg('<path d="m15 18-6-6 6-6"/>'),
  next: svg('<path d="m9 18 6-6-6-6"/>')
};

/* A tone becomes a colour string. 3 and 'success' are the same thing; the
   var() survives a theme flip, a plain hex would not. */
function tone(value) {
  if (value === null || value === undefined || value === '') return null;
  var n = parseFloat(value);
  if (!isNaN(n)) {
    n = Math.round(n);
    if (n >= 1 && n <= TONES.length) return 'var(--calendar-tone-' + n + ')';
    warn('tone-range', 'tone ' + value + ' is out of range; 1 to ' + TONES.length + '.');
    return null;
  }
  var name = String(value).toLowerCase();
  if (TONES.indexOf(name) >= 0) return 'var(--' + name + ')';
  warn('tone-name', 'unknown tone "' + value + '"; use a number 1 to ' +
                    TONES.length + ' or one of ' + TONES.join(', ') + '.');
  return null;
}

/* Reads <script type="application/json" data-calendar-data>. Accepts either
   a bare array of events or { events: [...] }, because both read naturally
   and there is no reason to insist. */
function readBlock(el) {
  var block = el.querySelector('[data-calendar-data]');
  if (!block) return null;
  var text = (block.textContent || '').trim();
  if (!text) return null;
  try {
    var data = JSON.parse(text);
    if (Object.prototype.toString.call(data) === '[object Array]') return { events: data };
    return data;
  } catch (e) {
    warn('json', 'the data block is not valid JSON and was ignored: ' + e.message);
    return null;
  }
}

/* Our event shape is FullCalendar's plus `tone`. This hands the tone over as
   `color` and leaves everything else alone, so any FullCalendar field an
   author already knows still works.

   IT HAS TO BE APPLIED IN TWO PLACES, which is worth knowing before moving
   either of them. FullCalendar's eventDataTransform runs over every event
   that arrives from a SOURCE — the inline array and a fetched URL alike,
   which is the only way `tone` can work in a JSON file on a server. But it
   is explicitly not called for addEvent, so .add() and .setData() have to
   come through here themselves. Hence one function, used twice. */
function dressOne(item) {
  if (!item || typeof item !== 'object') return item;
  var out = mergeDefined(item, {});
  if (out.tone !== undefined) {
    var paint = tone(out.tone);
    if (paint && !out.color) out.color = paint;
    delete out.tone;
  }
  return out;
}

function dress(list) { return (list || []).map(dressOne); }

function dateOf(value) {
  if (!value) return null;
  var d = value instanceof Date ? value : new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

/* ======================================================================= *
   One calendar
   ======================================================================= */

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = mergeDefined(mergeDefined(DEFAULTS, read(el)), options || {});

  /* Looked up here, not on import: it is an optional install, and on a
     script-tag page its file may load after this one. */
  var Library = vendorLib('FullCalendar', opts.FullCalendar);
  if (!Library || !Library.Calendar) {
    throw new Error('seadragonui/calendar needs FullCalendar: npm i fullcalendar, then pass it as ' +
      'the FullCalendar option, or load vendor/fullcalendar/fullcalendar.js first.');
  }

  /* Forward declarations: FullCalendar fires datesSet and loading from
     inside its own constructor, before `fc` or `api` could possibly exist.
     The same trap datepicker.js fell into with onReady. */
  var fc = null;
  var api = null;
  var ready = false;

  var frame = el.querySelector('.calendar-frame') || el;
  var canvas = el.querySelector('[data-calendar-canvas]');
  if (!canvas) {
    canvas = document.createElement('div');
    canvas.className = 'calendar-canvas';
    canvas.setAttribute('data-calendar-canvas', '');
    frame.appendChild(canvas);
  }

  var veil = null, blank = null, blankKind = null, listBox = null;
  var bar = null, titleEl = null, viewBtns = {}, viewSlot = null;
  var seq = 0;

  /* Every listener this file binds goes through here, so destroy() can take
     all of them back off again. */
  var bound = [];
  function on(target, name, fn) {
    target.addEventListener(name, fn);
    bound.push([target, name, fn]);
  }

  /* ---- states -------------------------------------------------------- */

  function setBusy(on) {
    if (on) {
      if (veil) return;
      veil = document.createElement('div');
      veil.className = 'calendar-veil';
      var spinner = document.createElement('span');
      spinner.className = 'loader loader--primary';
      spinner.setAttribute('role', 'status');
      spinner.setAttribute('aria-label', 'Loading events');
      veil.appendChild(spinner);
      frame.appendChild(veil);
    } else if (veil) {
      if (veil.parentNode) veil.parentNode.removeChild(veil);
      veil = null;
    }
  }

  function setBlank(show, title, hint, kind) {
    if (blank) {
      if (blank.parentNode) blank.parentNode.removeChild(blank);
      blank = null;
      blankKind = null;
    }
    if (!show) return;
    blankKind = kind || 'empty';
    blank = document.createElement('div');
    blank.className = 'calendar-empty' + (kind === 'error' ? ' calendar-empty--error' : '');
    var t = document.createElement('p');
    t.className = 'calendar-empty__title';
    t.textContent = title || (kind === 'error' ? opts.errorText : opts.emptyText);
    var h = document.createElement('p');
    h.className = 'calendar-empty__hint';
    h.textContent = hint || (kind === 'error' ? opts.errorHint : opts.emptyHint);
    blank.appendChild(t);
    blank.appendChild(h);
    frame.appendChild(blank);
  }

  /* ---- the off-screen list ------------------------------------------- */

  function syncList() {
    if (!opts.list || !fc) return;
    if (!listBox) {
      listBox = document.createElement('ul');
      listBox.className = 'calendar-list';
      el.appendChild(listBox);
    }
    var events = fc.getEvents().slice().sort(function (a, b) {
      return (a.start ? a.start.getTime() : 0) - (b.start ? b.start.getTime() : 0);
    });
    listBox.setAttribute('aria-label', fc.view.title + ', ' + events.length +
      (events.length === 1 ? ' event' : ' events'));
    listBox.textContent = '';
    events.forEach(function (ev) {
      var li = document.createElement('li');
      /* toLocaleString rather than a hand-rolled format: the reader's own
         locale is a better guess than ours, and this string is only ever
         read aloud or printed. */
      var when = ev.start
        ? ev.start.toLocaleString(undefined, ev.allDay
            ? { dateStyle: 'full' }
            : { dateStyle: 'full', timeStyle: 'short' })
        : '';
      li.textContent = when ? when + ' — ' + ev.title : ev.title;
      listBox.appendChild(li);
    });
  }

  /* ---- the toolbar --------------------------------------------------- */

  function head() {
    var found = el.querySelector('.calendar-head');
    if (found) return found;
    found = document.createElement('div');
    found.className = 'calendar-head';
    el.insertBefore(found, frame === el ? el.firstChild : frame);
    return found;
  }

  function buildBar() {
    if (!opts.toolbar) return;

    var slot = el.querySelector('[data-calendar-toolbar]');
    if (!slot) {
      slot = document.createElement('div');
      slot.className = 'calendar-tools';
      slot.setAttribute('data-calendar-toolbar', '');
      head().appendChild(slot);
    }
    bar = slot;

    var html = '';
    html += '<button type="button" class="icon-btn" data-calendar-prev ' +
            'aria-label="Previous">' + ICONS.prev + '</button>';
    html += '<button type="button" class="btn btn-outline" data-calendar-today>Today</button>';
    html += '<button type="button" class="icon-btn" data-calendar-next ' +
            'aria-label="Next">' + ICONS.next + '</button>';
    slot.innerHTML = html;

    if (opts.title) {
      titleEl = el.querySelector('.calendar-title');
      if (!titleEl) {
        titleEl = document.createElement('p');
        titleEl.className = 'calendar-title';
        /* Paging changes this text and nothing else on the screen says
           where you now are, so it is announced. */
        titleEl.setAttribute('aria-live', 'polite');
        slot.appendChild(titleEl);
      }
    }

    on(slot.querySelector('[data-calendar-prev]'), 'click', function () { api.prev(); });
    on(slot.querySelector('[data-calendar-next]'), 'click', function () { api.next(); });
    on(slot.querySelector('[data-calendar-today]'), 'click', function () { api.today(); });

    buildViews();
  }

  /* Event titles arrive from JSON files and from whatever the server sends,
     and the off-screen list is built by assignment rather than innerHTML —
     but the toolbar is assembled as a string, so anything interpolated into
     it goes through esc() first. */
  function buildViews() {
    var wanted = (opts.views === null ? VIEW_ORDER : opts.views).filter(function (name) {
      if (VIEWS[name]) return true;
      warn('view-' + name, 'no button for unknown view "' + name + '".');
      return false;
    });
    if (wanted.length < 2) return;

    var slot = el.querySelector('[data-calendar-views]');
    if (!slot) {
      slot = document.createElement('div');
      slot.setAttribute('data-calendar-views', '');
      head().appendChild(slot);
    }
    viewSlot = slot;
    slot.className = 'calendar-views';
    slot.setAttribute('role', 'group');
    slot.setAttribute('aria-label', 'Calendar view');
    slot.innerHTML = wanted.map(function (name) {
      return '<button type="button" class="calendar-view" data-calendar-view-btn="' +
             esc(name) + '" title="' + esc(VIEWS[name].title) + '" aria-pressed="false">' +
             esc(VIEWS[name].label) + '</button>';
    }).join('');

    toArrayOrEmpty(slot.querySelectorAll('[data-calendar-view-btn]')).forEach(function (btn) {
      var name = btn.getAttribute('data-calendar-view-btn');
      viewBtns[name] = btn;
      on(btn, 'click', function () { api.view(name); });
    });
  }

  function markView() {
    if (!fc) return;
    var now = fc.view.type;
    Object.keys(viewBtns).forEach(function (name) {
      viewBtns[name].setAttribute('aria-pressed', name === now ? 'true' : 'false');
    });
  }

  /* ---- configuration ------------------------------------------------- */

  var block = readBlock(el);
  var events = opts.events || (block && block.events) || null;

  var config = {
    initialView: opts.view,
    headerToolbar: false,          /* ours instead; see the header note    */
    height: opts.height,
    editable: !!opts.editable,
    eventResizableFromStart: !!opts.editable,
    selectable: !!opts.selectable,
    selectMirror: !!opts.selectable,
    nowIndicator: !!opts.nowIndicator,
    weekNumbers: !!opts.weekNumbers,
    dayMaxEvents: opts.maxEvents,
    navLinks: !!opts.navLinks,
    businessHours: opts.businessHours || false
  };

  /* Raw, not dressed: eventDataTransform below catches these on the way in,
     along with anything a URL returns. */
  if (events) config.events = events;
  if (opts.url) config.events = opts.url;
  if (opts.sources) config.eventSources = opts.sources;

  config.eventDataTransform = dressOne;

  var start = dateOf(opts.date);
  if (start) config.initialDate = start;
  if (opts.firstDay !== null) config.firstDay = opts.firstDay;
  if (opts.slotMin) config.slotMinTime = opts.slotMin;
  if (opts.slotMax) config.slotMaxTime = opts.slotMax;
  if (opts.locale) config.locale = opts.locale;

  /* ---- hooks --------------------------------------------------------- */

  config.loading = function (on) { setBusy(!!on); };

  config.eventSourceFailure = function (err) {
    setBusy(false);
    setBlank(true, null, (err && err.message) || null, 'error');
    emit(el, 'calendar:error', { error: err });
    warn('fetch', 'an event source failed to load: ' + ((err && err.message) || 'unknown'));
  };

  /* Clears the error overlay once a source comes back, and only that one:
     an empty state the author asked for is theirs to take down. */
  config.eventSourceSuccess = function () {
    if (blankKind === 'error') setBlank(false);
  };

  config.eventsSet = function () {
    syncList();
    if (ready) emit(el, 'calendar:update', { events: api.events() });
  };

  config.datesSet = function (info) {
    if (titleEl) titleEl.textContent = info.view.title;
    markView();
    if (ready) {
      emit(el, 'calendar:dates', {
        view: info.view.type, start: info.start, end: info.end, title: info.view.title
      });
      if (typeof opts.onDates === 'function') opts.onDates(api, info);
    }
  };

  config.select = function (info) {
    emit(el, 'calendar:select', { start: info.start, end: info.end, allDay: info.allDay });
    if (typeof opts.onSelect === 'function') opts.onSelect(api, info);
  };

  function moved(info) {
    emit(el, 'calendar:move', {
      id: info.event.id,
      title: info.event.title,
      start: info.event.start,
      end: info.event.end,
      revert: info.revert
    });
    if (typeof opts.onChange === 'function') opts.onChange(api, info);
  }
  config.eventDrop = moved;
  config.eventResize = moved;

  /* The escape hatch, last so it beats everything above, and placed here
     rather than earlier so a raw `eventSources` cannot be clobbered by
     ours. eventDataTransform is the one option not simply overwritten:
     replacing it would silently turn `tone` off across the whole calendar,
     so a transform of their own is run after ours instead. */
  if (opts.options) {
    var theirs = opts.options.eventDataTransform;
    config = mergeDefined(config, opts.options);
    if (typeof theirs === 'function') {
      config.eventDataTransform = function (raw) {
        var mid = dressOne(raw);
        return mid === false ? false : theirs(mid);
      };
    }
  }

  /* ---- go ------------------------------------------------------------ */

  try {
    fc = new Library.Calendar(canvas, config);
  } catch (e) {
    warn('construct', 'FullCalendar refused the configuration: ' + e.message);
    return null;
  }

  buildBar();
  fc.render();

  /* ---- the api ------------------------------------------------------- */

  function plain(ev) {
    if (!ev) return null;
    return {
      id: ev.id,
      title: ev.title,
      start: ev.start,
      end: ev.end,
      allDay: ev.allDay,
      url: ev.url,
      props: ev.extendedProps
    };
  }

  api = {
    el: el,
    calendar: fc,

    view: function (name) {
      if (name === undefined) return fc.view.type;
      fc.changeView(name);
      markView();
      return api;
    },

    prev: function () { fc.prev(); return api; },
    next: function () { fc.next(); return api; },
    today: function () { fc.today(); return api; },
    goto: function (date) {
      var d = dateOf(date);
      if (d) fc.gotoDate(d); else warn('goto', 'goto was given a date it could not read.');
      return api;
    },

    title: function () { return fc.view.title; },

    setData: function (data) {
      var list = (data && data.events) || data || [];
      fc.removeAllEvents();
      dress(list).forEach(function (ev) { fc.addEvent(ev); });
      return api;
    },

    add: function (event) {
      var one = dress([event])[0];
      if (!one.id) one.id = 'ev-' + (++seq);
      fc.addEvent(one);
      return one.id;
    },

    update: function (id, patch) {
      var ev = fc.getEventById(id);
      if (!ev) { warn('update', 'no event with id "' + id + '".'); return api; }
      var one = dress([patch || {}])[0];
      /* The dates go together in one call, or moving an end earlier than
         the old start is rejected on the way past. */
      if (one.start !== undefined || one.end !== undefined) {
        ev.setDates(
          one.start !== undefined ? one.start : ev.start,
          one.end !== undefined ? one.end : ev.end
        );
      }
      if (one.allDay !== undefined) ev.setAllDay(one.allDay);
      Object.keys(one).forEach(function (k) {
        if (k === 'start' || k === 'end' || k === 'allDay') return;
        ev.setProp(k, one[k]);
      });
      return api;
    },

    remove: function (id) {
      var ev = fc.getEventById(id);
      if (ev) ev.remove(); else warn('remove', 'no event with id "' + id + '".');
      return api;
    },

    find: function (id) { return plain(fc.getEventById(id)); },

    events: function () { return fc.getEvents().map(plain); },

    load: function (url) {
      fc.removeAllEventSources();
      fc.addEventSource(url);
      return api;
    },

    refetch: function () { fc.refetchEvents(); return api; },

    busy: function (on_) { setBusy(on_ !== false); return api; },
    empty: function (on_, title, hint) { setBlank(on_ !== false, title, hint); return api; },
    error: function (on_, title, hint) { setBlank(on_ !== false, title, hint, 'error'); return api; },

    size: function () { fc.updateSize(); return api; },

    destroy: function () {
      bound.forEach(function (b) { b[0].removeEventListener(b[1], b[2]); });
      bound.length = 0;
      setBusy(false);
      setBlank(false);
      if (listBox && listBox.parentNode) listBox.parentNode.removeChild(listBox);
      if (bar) bar.innerHTML = '';
      if (viewSlot) {
        viewSlot.innerHTML = '';
        viewSlot.removeAttribute('role');
        viewSlot.removeAttribute('aria-label');
      }
      viewBtns = {};
      fc.destroy();
      byElement.delete(el);
      return null;
    }
  };

  byElement.set(el, api);

  if (opts.empty === true) setBlank(true);

  /* datesSet and eventsSet both fired during render(), before this point,
     with `ready` still false — so the first paint is silent and the title
     and switcher below are set by hand. */
  if (titleEl) titleEl.textContent = fc.view.title;
  markView();
  syncList();
  ready = true;

  emit(el, 'calendar:ready', { api: api });
  if (typeof opts.onReady === 'function') opts.onReady(api);

  return api;
}

/* ======================================================================= *
   Attributes
   ======================================================================= */

function read(el) {
  var out = {};

  if (el.hasAttribute('data-calendar-view'))  out.view = el.getAttribute('data-calendar-view');
  if (el.hasAttribute('data-calendar-date'))  out.date = el.getAttribute('data-calendar-date');
  if (el.hasAttribute('data-calendar-url'))   out.url  = el.getAttribute('data-calendar-url');
  if (el.hasAttribute('data-calendar-locale')) out.locale = el.getAttribute('data-calendar-locale');

  /* data-calendar-views="dayGridMonth, listWeek" — fewer buttons than the
     default five, in the order given. */
  if (el.hasAttribute('data-calendar-views')) {
    out.views = String(el.getAttribute('data-calendar-views'))
      .split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  }

  /* data-calendar-height="640" | "auto" */
  if (el.hasAttribute('data-calendar-height')) {
    var h = el.getAttribute('data-calendar-height');
    out.height = (h === 'auto' || h === '') ? 'auto' : numOr(h, 'auto');
  }

  /* data-calendar-max-events="4" | "true" lets the height decide */
  if (el.hasAttribute('data-calendar-max-events')) {
    var m = el.getAttribute('data-calendar-max-events');
    out.maxEvents = (m === 'true' || m === '') ? true : numOr(m, 3);
  }

  if (el.hasAttribute('data-calendar-first-day')) {
    out.firstDay = numOr(el.getAttribute('data-calendar-first-day'), null);
  }

  if (el.hasAttribute('data-calendar-slot-min')) out.slotMin = el.getAttribute('data-calendar-slot-min');
  if (el.hasAttribute('data-calendar-slot-max')) out.slotMax = el.getAttribute('data-calendar-slot-max');

  if (el.hasAttribute('data-calendar-editable'))   out.editable    = flag(el, 'data-calendar-editable', false);
  if (el.hasAttribute('data-calendar-selectable')) out.selectable  = flag(el, 'data-calendar-selectable', false);
  if (el.hasAttribute('data-calendar-week-numbers')) out.weekNumbers = flag(el, 'data-calendar-week-numbers', false);
  if (el.hasAttribute('data-calendar-now'))        out.nowIndicator = flag(el, 'data-calendar-now', true);
  if (el.hasAttribute('data-calendar-nav-links'))  out.navLinks    = flag(el, 'data-calendar-nav-links', true);
  if (el.hasAttribute('data-calendar-toolbar-off')) out.toolbar    = !flag(el, 'data-calendar-toolbar-off', false);
  if (el.hasAttribute('data-calendar-list'))       out.list        = flag(el, 'data-calendar-list', true);
  if (el.hasAttribute('data-calendar-business'))   out.businessHours = flag(el, 'data-calendar-business', false);
  if (el.hasAttribute('data-calendar-empty'))      out.empty       = flag(el, 'data-calendar-empty', false);

  if (el.hasAttribute('data-calendar-text')) out.emptyText = el.getAttribute('data-calendar-text');
  if (el.hasAttribute('data-calendar-hint')) out.emptyHint = el.getAttribute('data-calendar-hint');

  return out;
}

/* ======================================================================= *
   The global
   ======================================================================= */

function Calendar(options) {
  var started = [];
  function run() {
    toArrayOrEmpty(document.querySelectorAll('[data-calendar]')).forEach(function (el) {
      var made = create(el, options);
      if (made) started.push(made);
    });
  }
  onReady(run);
  return started;
}

function get(el) { return el ? (byElement.get(el) || null) : null; }

Calendar.create = create;
Calendar.get = get;
Calendar.defaults = DEFAULTS;
Calendar.views = VIEWS;
Calendar.tones = TONES;

export { Calendar, create, get };
export default Calendar;
