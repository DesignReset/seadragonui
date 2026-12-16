/*!
 * Resizable: a box with handles on its edges and corners
 *
 *   <div class="resizable" data-resizable data-resizable-handles="e s se"
 *        data-resizable-min="160 96">...</div>
 *
 *   import { Resizable } from 'seadragonui';
 *   Resizable();                         // every [data-resizable] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Resizable();</script>
 *
 * THE HANDLES ARE BUTTONS, and that is the accessibility story rather than a
 * stylistic choice. A resize grip has to be reachable, and the only thing a
 * keyboard can reach is something focusable with a name; once each handle is
 * a named button, "resize this box from the bottom edge" is a thing a screen
 * reader can say and the arrow keys have somewhere to apply. They are
 * generated, because eight of them is eight labels to get right and the
 * script knows them all.
 *
 * WIDTH AND HEIGHT ARE WRITTEN AS INLINE STYLES. Nothing else would survive
 * a stylesheet, and the numbers are border-box numbers because .resizable
 * sets box-sizing and nothing else would be predictable.
 *
 * THE NORTH AND WEST HANDLES ALSO MOVE THE BOX. Growing a box leftwards is
 * two changes, not one: it gets wider and its left edge goes left. The edge
 * moves by translation rather than by position, so the page around it does
 * not reflow -- through --dnd-x and --dnd-y, the same pair Draggable writes,
 * so a box that is draggable AND resizable works without either script
 * knowing about the other. See the note in dragdrop.css.
 *
 * Options:
 *   Resizable({
 *     root:        document,
 *     handles:     'e s se',   // any of n e s w ne nw se sw, or 'all'
 *     min:         [48, 32],   // [width, height] in px
 *     max:         null,       // [width, height]
 *     aspect:      false,      // keep the ratio it starts at
 *     grid:        null,       // [x, y] step
 *     containment: null,       // 'parent', a selector, or an element
 *     step:        8,          // px per arrow press
 *     onResize:    null        // function (instance, detail)
 *   });
 *
 * In the markup: data-resizable-handles, data-resizable-min,
 * data-resizable-max, data-resizable-aspect, data-resizable-grid,
 * data-resizable-containment.
 *
 * Instance: { el, size(), resizeTo(w, h), reset(), destroy() }
 *
 * Events, bubbling from the box:
 *   'resizable:start'  detail: { resizable, width, height }
 *   'resizable:resize' detail: { resizable, width, height }
 *   'resizable:end'    detail: { resizable, width, height, cancelled, cause }
 */
import {
  isBrowser, mergeDefined, toArray, emitUncancelable, flagUnlessFalse, pair, onReady
} from '../_base/dom.js';
import { DragCore } from './drag-core.js';

var DEFAULTS = {
  root: null,
  handles: 'e s se',
  min: [48, 32],
  max: null,
  aspect: false,
  grid: null,
  containment: null,
  step: 8,
  onResize: null
};

var ALL = ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw'];

var NAMES = {
  n: 'top edge', s: 'bottom edge', e: 'right edge', w: 'left edge',
  ne: 'top right corner', nw: 'top left corner',
  se: 'bottom right corner', sw: 'bottom left corner'
};

function num(el, prop) {
  return parseFloat(window.getComputedStyle(el).getPropertyValue(prop)) || 0;
}

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var core = DragCore;

  var opts = mergeDefined(DEFAULTS, options);
  opts.handles = el.getAttribute('data-resizable-handles') || opts.handles;
  opts.min = pair(el.getAttribute('data-resizable-min')) || opts.min;
  opts.max = pair(el.getAttribute('data-resizable-max')) || opts.max;
  opts.aspect = flagUnlessFalse(el, 'data-resizable-aspect', opts.aspect);
  opts.grid = pair(el.getAttribute('data-resizable-grid')) || opts.grid;
  opts.containment = el.getAttribute('data-resizable-containment') || opts.containment;

  var sides = String(opts.handles).toLowerCase() === 'all'
    ? ALL.slice()
    : String(opts.handles).split(/[\s,]+/).filter(function (s) { return ALL.indexOf(s) > -1; });

  if (!sides.length) {
    if (window.console) {
      console.warn('Resizable: none of "' + opts.handles + '" is a side, so this box has no '
        + 'handles. Use any of ' + ALL.join(' ') + ', or "all".', el);
    }
    return null;
  }

  var api;
  var sessions = [];
  var nodes = [];  // the handles made here; a page's own stay on destroy()
  var keys = [];   // [handle, its keydown listener], for destroy()
  var start = null;
  var ratio = 1;

  el.classList.add('resizable');

  function sizeNow() {
    var r = el.getBoundingClientRect();
    return { w: r.width, h: r.height };
  }

  function offsetNow() {
    return { x: num(el, '--dnd-x'), y: num(el, '--dnd-y') };
  }

  function container() {
    if (!opts.containment) return null;
    if (opts.containment === 'parent') return el.parentElement;
    if (typeof opts.containment === 'string') return document.querySelector(opts.containment);
    return opts.containment;
  }

  /* Everything the drag needs, measured once at the start: the box as it
     was, the offset it already carried, and the room it has. Re-measuring a
     moving box every frame is how a resize starts drifting. */
  function begin() {
    var r = el.getBoundingClientRect();
    var off = offsetNow();
    start = {
      w: r.width, h: r.height,
      left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      x: off.x, y: off.y,
      room: null
    };
    ratio = r.height ? r.width / r.height : 1;
    var box = container();
    if (box) {
      var c = box.getBoundingClientRect();
      start.room = { left: c.left, top: c.top, right: c.right, bottom: c.bottom };
    }
  }

  function snap(v, step) {
    return step ? Math.round(v / step) * step : v;
  }

  /* dw and dh are how much bigger the box should get; dirX and dirY say
     which edges are moving. Everything else -- the minimum, the maximum,
     the grid, the ratio and the walls -- is applied here so that the
     pointer and the arrow keys cannot disagree about any of it. */
  function apply(dw, dh, dirX, dirY, cause) {
    var w = start.w + dw;
    var h = start.h + dh;

    if (opts.grid) {
      w = snap(w, opts.grid[0]);
      h = snap(h, opts.grid[1]);
    }

    w = Math.max(opts.min[0], w);
    h = Math.max(opts.min[1], h);
    if (opts.max) {
      w = Math.min(opts.max[0], w);
      h = Math.min(opts.max[1], h);
    }

    /* The ratio is kept by the axis that is actually being dragged. A
       corner drag has both, and width wins -- picking the larger change
       instead makes the box flip between the two as you move diagonally. */
    if (opts.aspect) {
      if (dirX) h = w / ratio;
      else w = h * ratio;
      w = Math.max(opts.min[0], w);
      h = Math.max(opts.min[1], h);
    }

    /* A box growing north or west keeps its far edge still, so its near
       edge moves by however much it grew. */
    var x = start.x + (dirX < 0 ? start.w - w : 0);
    var y = start.y + (dirY < 0 ? start.h - h : 0);

    if (start.room) {
      var left = start.left + (x - start.x);
      var top = start.top + (y - start.y);
      if (left < start.room.left) { w -= (start.room.left - left); x += (start.room.left - left); }
      if (top < start.room.top) { h -= (start.room.top - top); y += (start.room.top - top); }
      if (left + w > start.room.right) w = start.room.right - left;
      if (top + h > start.room.bottom) h = start.room.bottom - top;
      w = Math.max(opts.min[0], w);
      h = Math.max(opts.min[1], h);
    }

    el.style.width = Math.round(w) + 'px';
    el.style.height = Math.round(h) + 'px';
    if (dirX < 0) el.style.setProperty('--dnd-x', Math.round(x) + 'px');
    if (dirY < 0) el.style.setProperty('--dnd-y', Math.round(y) + 'px');

    var detail = { resizable: api, width: Math.round(w), height: Math.round(h), cause: cause };
    if (opts.onResize) opts.onResize(api, detail);
    emitUncancelable(el, 'resizable:resize', detail);
    return detail;
  }

  function restore() {
    el.style.width = start.w + 'px';
    el.style.height = start.h + 'px';
    el.style.setProperty('--dnd-x', start.x + 'px');
    el.style.setProperty('--dnd-y', start.y + 'px');
  }

  // ---- the handles --------------------------------------------------------
  function dirs(side) {
    return [
      side.indexOf('w') > -1 ? -1 : (side.indexOf('e') > -1 ? 1 : 0),
      side.indexOf('n') > -1 ? -1 : (side.indexOf('s') > -1 ? 1 : 0)
    ];
  }

  sides.forEach(function (side) {
    var d = dirs(side);

    /* Reused if the page wrote the handle itself, so a design that wants a
       particular grip is not fighting a generated one. */
    var btn = el.querySelector('.resize-handle--' + side);
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'resize-handle resize-handle--' + side;
      el.appendChild(btn);
      nodes.push(btn);
    }
    btn.setAttribute('aria-label', 'Resize from the ' + NAMES[side]);
    /* It is a control, not a region, and there is nothing inside it to
       describe. Without this the empty button is read as "button". */
    btn.setAttribute('aria-roledescription', 'resize handle');

    sessions.push(core.press(btn, {
      autoScroll: false,
      onStart: function () {
        begin();
        el.classList.add('is-resizing');
        emitUncancelable(el, 'resizable:start', { resizable: api, width: start.w, height: start.h });
      },
      onMove: function (s) {
        apply(d[0] * s.dx, d[1] * s.dy, d[0], d[1], 'pointer');
      },
      onEnd: function (s) {
        el.classList.remove('is-resizing');
        if (s.cancelled) {
          restore();
          core.say('Cancelled.');
          emitUncancelable(el, 'resizable:end', {
            resizable: api, width: start.w, height: start.h, cancelled: true, cause: 'escape'
          });
          return;
        }
        var r = sizeNow();
        say(r);
        emitUncancelable(el, 'resizable:end', {
          resizable: api, width: Math.round(r.w), height: Math.round(r.h),
          cancelled: false, cause: 'pointer'
        });
      }
    }));

    function onKey(e) {
      var KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      var k = KEYS[e.key];
      if (!k) return;
      e.preventDefault();
      begin();
      var stepX = opts.grid ? opts.grid[0] : opts.step;
      var stepY = opts.grid ? opts.grid[1] : opts.step;
      /* The handle's own direction decides what the key means: Right on
         the west handle makes the box narrower, because the west edge is
         what it is holding. */
      apply(d[0] * k[0] * stepX, d[1] * k[1] * stepY, d[0], d[1], 'keyboard');
      var r = sizeNow();
      say(r);
      emitUncancelable(el, 'resizable:end', {
        resizable: api, width: Math.round(r.w), height: Math.round(r.h),
        cancelled: false, cause: 'keyboard'
      });
    }

    btn.addEventListener('keydown', onKey);
    keys.push([btn, onKey]);
  });

  function say(r) {
    core.say(Math.round(r.w) + ' by ' + Math.round(r.h) + ' pixels.');
  }

  api = {
    el: el,
    size: function () { var r = sizeNow(); return { width: Math.round(r.w), height: Math.round(r.h) }; },
    resizeTo: function (w, h) {
      begin();
      apply(w - start.w, h - start.h, 1, 1, 'api');
      return api;
    },
    reset: function () {
      el.style.width = '';
      el.style.height = '';
      el.style.removeProperty('--dnd-x');
      el.style.removeProperty('--dnd-y');
      return api;
    },
    destroy: function () {
      sessions.forEach(function (s) { s.destroy(); });
      sessions = [];
      keys.forEach(function (k) { k[0].removeEventListener('keydown', k[1]); });
      keys = [];
      nodes.forEach(function (n) { if (n.parentNode === el) el.removeChild(n); });
      nodes = [];
      el.classList.remove('is-resizing');
      byElement.delete(el);
      return null;
    }
  };

  byElement.set(el, api);
  return api;
}

function Resizable(options) {
  var opts = mergeDefined(DEFAULTS, options);
  var made = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-resizable]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) made.push(inst);
    });
  }

  onReady(init);

  return made;
}

function get(el) {
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var host = el.closest ? el.closest('[data-resizable]') : null;
  return (host && byElement.get(host)) || null;
}

Resizable.create = create;
Resizable.get = get;

export { Resizable, create, get };
export default Resizable;
