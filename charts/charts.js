/*!
 * Charts: Chart.js, wearing the kit's clothes
 *
 * Chart.js is excellent and enormous, and it knows nothing about this kit:
 * it cannot read a custom property, it has never heard of .dark, and its
 * defaults are a different design than ours. This file is the layer between
 * the two. It reads the palette out of charts.css, hands Chart.js plain rgb()
 * it can work with, rebuilds that palette when the theme flips, and wraps the
 * whole thing in the markup conventions every other component here follows.
 *
 * Markup:
 *   <link rel="stylesheet" href="../seadragonui/charts/charts.css">
 *
 *   <div class="charts" data-charts data-charts-type="line">
 *     <div class="charts-head">
 *       <div>
 *         <p class="charts-title">Revenue</p>
 *         <p class="charts-sub">Last twelve months</p>
 *       </div>
 *       <div class="charts-tools" data-charts-tools></div>
 *     </div>
 *
 *     <div class="charts-frame">
 *       <canvas data-charts-canvas></canvas>
 *     </div>
 *
 *     <script type="application/json" data-charts-data>
 *       { "labels": ["Jan", "Feb"],
 *         "series": [{ "name": "Revenue", "data": [1200, 1810] }] }
 *     </script>
 *   </div>
 *
 *   <script src="seadragonui/vendor/chartjs/chart.umd.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Charts();</script>
 *
 * With a bundler (npm i chart.js):
 *   import Chart from 'chart.js/auto';
 *   import { Charts } from 'seadragonui';   // or 'seadragonui/charts'
 *   Charts.defaults.Chart = Chart;   // once, for every chart
 *   Charts();
 *
 *   data-charts-zoom also needs: npm i chartjs-plugin-zoom, then
 *   import zoomPlugin from 'chartjs-plugin-zoom';
 *   Chart.register(zoomPlugin);
 *
 * Usage:
 *   Charts()                      initialise every [data-charts] on the page
 *   Charts.create(el, options)    one, with options that beat the attributes
 *   Charts.get(el)                the instance, or null
 *
 * Instance:
 *   .chart                        the Chart.js instance, for anything here
 *                                 does not cover
 *   .setData(labels, series)      replace everything
 *   .setSeries(name, data)        replace one series by name
 *   .push(label, values)          append a point to every series
 *   .shift()                      drop the oldest point
 *   .toggle(index, on)            show or hide one series
 *   .load(url)                    fetch and draw
 *   .busy(on)                     the veil
 *   .empty(on, title, hint)       the empty state
 *   .csv()                        the data as CSV text
 *   .png()                        a data URL of the canvas
 *   .resetZoom()
 *   .refresh()                    re-read the tokens and redraw
 *   .destroy()
 *
 * Events, on the root: charts:ready, charts:update, charts:select, charts:error.
 *
 * WHY THE NAME IS `Charts` AND NOT `Chart`. window.Chart is Chart.js, and it
 * is also what the `Chart` option takes. Two things with one name on the same
 * page would be one too many.
 *
 * WHY THE TYPE NAMES ARE NOT CHART.JS'S. `donut`, `gauge`, `column` and
 * `area` are what a person asking for a chart says; `doughnut`, a doughnut
 * with half a circumference and a rotation, `bar`, and a line with
 * fill: 'origin' are what Chart.js calls them. The translation is one table,
 * below, and anything Chart.js takes still passes straight through.
 */
import {
  isBrowser, mergeDefined, toArrayOrEmpty, emit, onReady,
  flag, numOr, warner, vendorLib
} from '../_base/dom.js';

var DEFAULTS = {
  type: 'line',
  labels: null,
  series: null,
  url: null,
  params: null,

  height: null,
  stacked: false,
  horizontal: false,
  legend: 'auto',          /* 'auto' (Chart.js draws it) | 'html' | 'none' */
  grid: true,
  axes: true,
  curve: 'smooth',         /* 'smooth' | 'straight' | 'stepped'            */
  fill: null,              /* null: area and radar fill, nothing else does */
  cutout: null,
  centre: null,            /* text in the middle of a donut or gauge       */
  min: null,
  max: null,
  zoom: false,
  tools: null,             /* ['png', 'csv', 'copy', 'reset']              */
  filename: 'chart',
  table: true,             /* the .sr-only data table under the canvas     */
  animate: true,

  emptyText: 'Nothing to chart.',
  emptyHint: 'No series carried any points.',
  errorText: 'Could not load the chart data.',

  options: null,           /* raw Chart.js options, merged over ours       */
  Chart: null,             /* the library; window.Chart when not given     */
  onReady: null,
  onSelect: null
};

/* Our names on the left, what Chart.js is actually asked for on the right.
   `shape` is the Chart.js type; everything else is the difference. */
var TYPES = {
  line:   { shape: 'line' },
  area:   { shape: 'line', fill: true },
  column: { shape: 'bar' },
  bar:    { shape: 'bar', horizontal: true },
  pie:    { shape: 'pie', round: true },
  donut:  { shape: 'doughnut', round: true, cutout: '62%' },
  gauge:  { shape: 'doughnut', round: true, cutout: '74%',
            circumference: 180, rotation: 270 },
  radar:  { shape: 'radar', fill: true, round: true },
  polar:  { shape: 'polarArea', round: true },
  scatter:{ shape: 'scatter' },
  bubble: { shape: 'bubble' }
};

var warn = warner('charts');

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* The "library did not load" message goes up when there is no instance to take
   it down again, so how to clear it is kept here for the next try. */
var unloaded = new WeakMap();

/* ======================================================================= *
   Small helpers
   ======================================================================= */

/* Deep-ish merge for the Chart.js options object only: one level of plain
   objects, which is as deep as our own config goes before it hands over. */
function deepMerge(base, extra) {
  if (!extra) return base;
  var out = mergeDefined(base, {}), k;
  for (k in extra) {
    if (!Object.prototype.hasOwnProperty.call(extra, k)) continue;
    var a = out[k], b = extra[k];
    out[k] = (a && b && typeof a === 'object' && typeof b === 'object' &&
              !(a instanceof Array) && !(b instanceof Array))
      ? deepMerge(a, b)
      : b;
  }
  return out;
}

/* ======================================================================= *
   Colour: from a custom property to something Chart.js understands
   ======================================================================= */

var pixel = null;

/* Chart.js parses colours itself — it needs to, to shade a hover state and
   to put an alpha on an area fill — and its parser knows hex, rgb(), hsl()
   and the named colours. It does not know oklch(), which is what this kit's
   palette is written in, nor color-mix(), which half the tokens use. So
   every colour makes one trip through a 1x1 canvas: the browser parses what
   it likes, and the pixel that comes back is plain rgb(). */
function toRGB(value) {
  if (!value) return '';
  value = String(value).trim();
  if (!value) return '';
  if (value.charAt(0) === '#' || value.indexOf('rgb') === 0) return value;

  if (!pixel) {
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    try {
      pixel = canvas.getContext('2d', { willReadFrequently: true });
    } catch (e) { pixel = null; }
  }
  if (!pixel) return value;

  pixel.clearRect(0, 0, 1, 1);
  pixel.fillStyle = '#000';
  pixel.fillStyle = value;        /* left at #000 if it cannot be parsed */
  pixel.fillRect(0, 0, 1, 1);

  var d;
  try { d = pixel.getImageData(0, 0, 1, 1).data; } catch (e) { return value; }
  return d[3] === 255
    ? 'rgb(' + d[0] + ', ' + d[1] + ', ' + d[2] + ')'
    : 'rgba(' + d[0] + ', ' + d[1] + ', ' + d[2] + ', ' +
      Math.round(d[3] / 255 * 1000) / 1000 + ')';
}

function alpha(colour, a) {
  var m = /^rgba?\(\s*([0-9.]+)[,\s]+([0-9.]+)[,\s]+([0-9.]+)/.exec(colour || '');
  if (!m) return colour;
  return 'rgba(' + m[1] + ', ' + m[2] + ', ' + m[3] + ', ' + a + ')';
}

/* A hidden span inside the chart is how a custom property gets resolved:
   set color to var(--name, fallback), and the browser does the var() chain,
   the color-mix() and the oklch() before handing back a computed colour.
   getComputedStyle works on a hidden element, so this costs no layout. */
function makeReader(root) {
  var span = document.createElement('span');
  span.setAttribute('aria-hidden', 'true');
  span.style.cssText = 'position:absolute;width:0;height:0;' +
                       'overflow:hidden;visibility:hidden;pointer-events:none';
  root.appendChild(span);

  return {
    colour: function (name, fallback) {
      span.style.color = 'var(' + name + ', ' + (fallback || '#64748b') + ')';
      return toRGB(getComputedStyle(span).color);
    },
    raw: function (name) {
      return getComputedStyle(root).getPropertyValue(name).trim();
    },
    font: function () { return getComputedStyle(root).fontFamily; },
    free: function () { if (span.parentNode) span.parentNode.removeChild(span); }
  };
}

/* ======================================================================= *
   One chart
   ======================================================================= */

function create(root, options) {
  if (!isBrowser || !root) return null;
  if (byElement.has(root)) return byElement.get(root);

  var opts = mergeDefined(DEFAULTS, readAttributes(root));
  opts = mergeDefined(opts, options || {});

  var frame   = root.querySelector('[data-charts-frame]') ||
                root.querySelector('.charts-frame');
  var canvas  = root.querySelector('[data-charts-canvas]') ||
                root.querySelector('canvas');
  /* data-charts-tools on the root is the LIST of buttons wanted;
     data-charts-toolbar on a child is where they go. Two names, because
     one name on both would read like one thing. */
  var toolbox = root.querySelector('[data-charts-toolbar]') ||
                root.querySelector('.charts-tools');
  var legendBox = root.querySelector('[data-charts-legend-list]');

  if (!frame) {
    warn('frame', 'a .charts needs a .charts-frame around its canvas; ' +
                  'without one the canvas has no size to fill.');
    return null;
  }
  if (!canvas) {
    canvas = document.createElement('canvas');
    frame.appendChild(canvas);
  }
  canvas.classList.add('charts-canvas');

  var read    = makeReader(root);
  var chart   = null;
  var veil    = null;
  var emptyEl = null;
  var tableEl = null;
  var request = null;
  var bound   = [];
  var toolBtns = [];
  var observer = null;
  var printing = null;
  var labels  = opts.labels || [];
  var series  = normalise(opts.series || []);
  var hidden  = {};

  /* Looked up here, not on import: it is an optional install, and on a
     script-tag page its file may load after this one. The reader gets the
     message in the frame; the error is for whoever built the page. */
  if (unloaded.has(root)) { unloaded.get(root)(); unloaded.delete(root); }
  var C = vendorLib('Chart', opts.Chart);
  if (!C) {
    read.free();
    setEmpty(true, 'The charting library did not load.',
             'Chart.js is missing from this page.');
    unloaded.set(root, function () { setEmpty(false); });
    throw new Error('seadragonui/charts needs Chart.js: npm i chart.js, then pass it as the ' +
      'Chart option, or load vendor/chartjs/chart.umd.js first.');
  }

  if (opts.height) root.style.setProperty('--charts-height', px(opts.height));

  /* ---- data in ------------------------------------------------------- */

  function px(value) {
    return /^\d+(\.\d+)?$/.test(String(value)) ? value + 'px' : String(value);
  }

  /* Every shape a series may arrive in, flattened to one. A bare array of
     numbers is a series with no name; an object carries its own colour,
     type and axis. Nothing here trusts the input to be well formed. */
  function normalise(list) {
    if (!list) return [];
    if (!(list instanceof Array)) return [];

    /* A flat array of numbers is one unnamed series. */
    if (list.length && typeof list[0] === 'number') {
      return [{ name: '', data: list.slice() }];
    }

    return list.map(function (item, i) {
      if (item instanceof Array) return { name: '', data: item.slice() };
      if (!item || typeof item !== 'object') return { name: '', data: [] };
      return {
        name:   item.name !== undefined ? String(item.name) : ('Series ' + (i + 1)),
        data:   item.data instanceof Array ? item.data.slice() : [],
        type:   item.type || null,
        axis:   item.axis || null,
        colour: item.colour || item.color || null,
        fill:   item.fill !== undefined ? item.fill : null,
        dashed: !!item.dashed
      };
    });
  }

  /* The inline <script type="application/json">. It is not executed by the
     browser and it is not eval'd here: JSON.parse or nothing. */
  function fromMarkup() {
    var tag = root.querySelector('script[data-charts-data]');
    if (!tag) return false;
    var text = (tag.textContent || '').trim();
    if (!text) return false;
    var data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      warn('json', 'the data in a <script data-charts-data> is not valid ' +
                   'JSON, so that chart has nothing to draw: ' + e.message);
      return false;
    }
    take(data);
    return true;
  }

  function take(data) {
    if (!data) return;
    if (data instanceof Array) { series = normalise(data); return; }
    if (data.labels instanceof Array) labels = data.labels.slice();
    if (data.series) series = normalise(data.series);
    else if (data.datasets) series = normalise(data.datasets);
  }

  /* ---- the Chart.js config ------------------------------------------- */

  function theme() {
    return {
      ink:     read.colour('--charts-ink', '#1d2128'),
      muted:   read.colour('--charts-muted', '#6a6f7a'),
      grid:    read.colour('--charts-grid', '#e4dfd5'),
      surface: read.colour('--charts-surface', '#ffffff'),
      point:   read.colour('--charts-point', '#ffffff'),
      tipBg:   read.colour('--charts-tooltip-bg', '#1d2128'),
      tipInk:  read.colour('--charts-tooltip-ink', '#ffffff'),
      font:    read.font(),
      series:  palette(),
      animate: read.raw('--charts-animate') !== '0' && opts.animate !== false
    };
  }

  function palette() {
    var out = [];
    for (var i = 1; i <= 8; i++) {
      var raw = read.raw('--charts-series-' + i);
      if (!raw) continue;
      out.push(read.colour('--charts-series-' + i, '#64748b'));
    }
    return out.length ? out : [read.colour('--charts-series-1', '#0f766e')];
  }

  function spec() {
    var t = TYPES[opts.type];
    if (!t) {
      /* Not one of ours — hand the name to Chart.js and let it decide. It
         may well know it: this is how a registered custom type works. */
      return { shape: opts.type };
    }
    return t;
  }

  /* One series to one Chart.js dataset. */
  function dataset(item, i, tone, kind) {
    var colour = item.colour ? toRGB(item.colour)
                             : tone.series[i % tone.series.length];
    var perPoint = kind.round && series.length === 1;
    var wantFill = item.fill !== null && item.fill !== undefined
      ? item.fill
      : (opts.fill !== null ? opts.fill : !!kind.fill);

    var out = {
      label: item.name || ('Series ' + (i + 1)),
      data: item.data.slice(),
      /* A pie, donut, gauge or polar chart with one series colours its
         SLICES, not its line: the palette runs across the points instead
         of across the series. */
      backgroundColor: perPoint
        ? item.data.map(function (_, n) { return tone.series[n % tone.series.length]; })
        : (kind.round ? colour
                      : (wantFill ? alpha(colour, 0.18) : colour)),
      borderColor: kind.round ? tone.surface : colour,
      borderWidth: 2,
      hidden: !!hidden[i]
    };

    if (kind.shape === 'line') {
      out.fill = wantFill ? 'origin' : false;
      out.tension = opts.curve === 'smooth' ? 0.35 : 0;
      out.stepped = opts.curve === 'stepped';
      out.borderWidth = 2;
      out.pointRadius = 0;
      out.pointHoverRadius = 4;
      out.pointBackgroundColor = tone.point;
      out.pointBorderColor = colour;
      out.pointBorderWidth = 2;
      out.pointHitRadius = 12;
      if (item.dashed) out.borderDash = [5, 4];
    }

    if (kind.shape === 'bar') {
      out.borderWidth = 0;
      out.backgroundColor = colour;
      out.borderRadius = 5;
      out.borderSkipped = false;
      out.maxBarThickness = 44;
    }

    if (kind.shape === 'radar') {
      out.backgroundColor = alpha(colour, 0.18);
      out.borderColor = colour;
      out.pointBackgroundColor = colour;
    }

    if (item.type) out.type = (TYPES[item.type] || { shape: item.type }).shape;
    if (item.axis) out.yAxisID = item.axis;

    return out;
  }

  function axisFor(tone, shown) {
    return {
      display: shown,
      grid: {
        display: shown && opts.grid !== false,
        color: tone.grid,
        drawTicks: false
      },
      border: { display: false },
      ticks: {
        color: tone.muted,
        padding: 8,
        font: { family: tone.font, size: 11 }
      }
    };
  }

  function scalesFor(tone, kind) {
    if (kind.round) return undefined;          /* pie family has no axes  */

    if (kind.shape === 'radar') {
      return {
        r: {
          grid: { color: tone.grid },
          angleLines: { color: tone.grid },
          pointLabels: { color: tone.muted, font: { family: tone.font, size: 11 } },
          ticks: { display: false, backdropColor: 'transparent' }
        }
      };
    }

    var shown = opts.axes !== false;
    var out = { x: axisFor(tone, shown), y: axisFor(tone, shown) };

    out.x.grid.display = false;                /* vertical rules are noise */
    out.y.beginAtZero = true;
    if (opts.min !== null) out.y.min = numOr(opts.min, undefined);
    if (opts.max !== null) out.y.max = numOr(opts.max, undefined);

    if (opts.stacked) { out.x.stacked = true; out.y.stacked = true; }

    /* A series that asked for 'y1' gets a second axis on the right, with
       no grid of its own so the two sets of rules do not cross-hatch. */
    var wantsSecond = series.some(function (s) { return s.axis === 'y1'; });
    if (wantsSecond) {
      out.y1 = axisFor(tone, shown);
      out.y1.position = 'right';
      out.y1.grid.display = false;
      out.y1.beginAtZero = true;
    }

    return out;
  }

  /* The text in the middle of a donut or a gauge. A plugin rather than an
     overlaid <div>, so it lands inside the exported PNG too. */
  function centrePlugin(tone) {
    return {
      id: 'charts-centre',
      afterDraw: function (c) {
        var text = opts.centre;
        if (!text) return;
        var lines = String(text).split('|');
        var area = c.chartArea;
        if (!area) return;
        var x = (area.left + area.right) / 2;
        var kind = spec();
        /* A gauge is a half circle: its middle is not the box's middle. */
        var y = kind.circumference === 180
          ? area.bottom - (area.bottom - area.top) * 0.12
          : (area.top + area.bottom) / 2;

        var ctx = c.ctx;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var size = Math.max(14, Math.min(30, (area.right - area.left) / 9));
        ctx.fillStyle = tone.ink;
        ctx.font = '600 ' + size + 'px ' + tone.font;
        ctx.fillText(lines[0], x, lines[1] ? y - size * 0.45 : y);
        if (lines[1]) {
          ctx.fillStyle = tone.muted;
          ctx.font = '400 ' + Math.round(size * 0.46) + 'px ' + tone.font;
          ctx.fillText(lines[1], x, y + size * 0.55);
        }
        ctx.restore();
      }
    };
  }

  function config() {
    var tone = theme();
    var kind = spec();
    var spark = root.classList.contains('charts--spark');
    var showLegend = opts.legend === 'auto' && !spark &&
                     (series.length > 1 || kind.round);

    var base = {
      type: kind.shape,
      data: {
        labels: labels.slice(),
        datasets: series.map(function (s, i) { return dataset(s, i, tone, kind); })
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: tone.animate ? { duration: 420 } : false,
        indexAxis: (opts.horizontal || kind.horizontal) ? 'y' : 'x',
        layout: { padding: spark ? 0 : { top: 4 } },
        interaction: { mode: kind.round ? 'nearest' : 'index', intersect: false },
        scales: spark ? sparkScales(kind) : scalesFor(tone, kind),
        plugins: {
          legend: {
            display: showLegend,
            position: 'bottom',
            labels: {
              color: tone.muted,
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              pointStyle: 'circle',
              padding: 16,
              font: { family: tone.font, size: 12 }
            }
          },
          tooltip: {
            enabled: true,
            backgroundColor: tone.tipBg,
            titleColor: tone.tipInk,
            bodyColor: tone.tipInk,
            borderColor: 'transparent',
            padding: 10,
            cornerRadius: 8,
            displayColors: true,
            usePointStyle: true,
            titleFont: { family: tone.font, size: 12, weight: '600' },
            bodyFont: { family: tone.font, size: 12 }
          }
        },
        onClick: function (event, items) {
          if (!items || !items.length) return;
          var hit = items[0];
          emit(root, 'charts:select', {
            charts: api,
            seriesIndex: hit.datasetIndex,
            pointIndex: hit.index,
            label: labels[hit.index],
            value: series[hit.datasetIndex] ? series[hit.datasetIndex].data[hit.index] : null
          });
          if (typeof opts.onSelect === 'function') opts.onSelect(hit, api);
        }
      },
      plugins: opts.centre ? [centrePlugin(tone)] : []
    };

    if (kind.cutout) base.options.cutout = opts.cutout || kind.cutout;
    else if (opts.cutout) base.options.cutout = opts.cutout;
    if (kind.circumference) base.options.circumference = kind.circumference;
    if (kind.rotation) base.options.rotation = kind.rotation;

    if (spark) {
      base.options.plugins.legend.display = false;
      base.options.plugins.tooltip.enabled = false;
      base.options.elements = { point: { radius: 0 } };
    }

    if (opts.zoom) {
      if (!hasZoom()) {
        warn('zoom', 'data-charts-zoom needs chartjs-plugin-zoom; add its ' +
                     'script tag after chart.umd.js (with a bundler, ' +
                     'Chart.register(zoomPlugin)), or drop the attribute.');
      } else {
        base.options.plugins.zoom = {
          pan: { enabled: true, mode: 'x', modifierKey: null },
          zoom: {
            wheel: { enabled: true, speed: 0.08 },
            pinch: { enabled: true },
            drag: { enabled: false },
            mode: 'x'
          },
          limits: { x: { minRange: 2 } }
        };
      }
    }

    return deepMerge(base, opts.options ? { options: opts.options } : null);
  }

  function sparkScales(kind) {
    if (kind.round) return undefined;
    return {
      x: { display: false, grid: { display: false } },
      y: { display: false, grid: { display: false }, beginAtZero: true }
    };
  }

  function hasZoom() {
    if (!C.registry || !C.registry.plugins) return false;
    try { return !!C.registry.plugins.get('zoom'); } catch (e) { return false; }
  }

  /* ---- draw ----------------------------------------------------------- */

  function draw() {
    if (!countPoints()) {
      if (chart) { chart.destroy(); chart = null; }
      setEmpty(true, opts.emptyText, opts.emptyHint);
      writeTable();
      return;
    }

    setEmpty(false);

    if (chart) { chart.destroy(); chart = null; }
    chart = new C(canvas, config());
    api.chart = chart;

    writeTable();
    writeLegend();
    emit(root, 'charts:update', { charts: api, chart: chart });
  }

  function countPoints() {
    var n = 0;
    series.forEach(function (s) {
      s.data.forEach(function (v) {
        if (v !== null && v !== undefined && v !== '') n++;
      });
    });
    return n;
  }

  /* "Failed to fetch" is all a browser says when a page opened from disk
     tries to read a file, and it tells the reader nothing they can act on.
     A file:// page has an opaque origin and fetch may not cross it; the fix
     is a local server, not anything in the markup. So the state says so. */
  function whyFailed(err) {
    var said = String((err && err.message) || err || 'The request failed.');
    if (window.location && window.location.protocol === 'file:') {
      return said + ' — a browser will not let a page opened from disk ' +
             'read another file with fetch. Serve the folder over http ' +
             'and it will load.';
    }
    return said;
  }

  /* ---- the states ------------------------------------------------------ */

  function setBusy(on) {
    if (on) {
      if (veil) return;
      veil = document.createElement('div');
      veil.className = 'charts-veil';
      var spinner = document.createElement('span');
      spinner.className = 'loader loader--primary';
      spinner.setAttribute('role', 'status');
      spinner.setAttribute('aria-label', 'Loading the chart');
      veil.appendChild(spinner);
      frame.appendChild(veil);
      frame.setAttribute('aria-busy', 'true');
    } else {
      if (veil && veil.parentNode) veil.parentNode.removeChild(veil);
      veil = null;
      frame.removeAttribute('aria-busy');
    }
  }

  function setEmpty(on, title, hint) {
    if (!on) {
      if (emptyEl && emptyEl.parentNode) emptyEl.parentNode.removeChild(emptyEl);
      emptyEl = null;
      canvas.style.visibility = '';
      return;
    }
    canvas.style.visibility = 'hidden';
    if (!emptyEl) {
      emptyEl = document.createElement('div');
      emptyEl.className = 'charts-empty';
      var h = document.createElement('p');
      h.className = 'charts-empty__title';
      var p = document.createElement('p');
      p.className = 'charts-empty__hint';
      emptyEl.appendChild(h);
      emptyEl.appendChild(p);
      frame.appendChild(emptyEl);
    }
    emptyEl.firstChild.textContent = title || opts.emptyText;
    emptyEl.lastChild.textContent = hint || opts.emptyHint;
  }

  /* ---- the data table --------------------------------------------------- */

  /* A canvas is one image to a screen reader, whatever is drawn on it. This
     is the same numbers as a table, visually hidden, right after it. */
  function writeTable() {
    if (opts.table === false) {
      if (tableEl && tableEl.parentNode) tableEl.parentNode.removeChild(tableEl);
      tableEl = null;
      return;
    }
    if (!tableEl) {
      tableEl = document.createElement('table');
      tableEl.className = 'sr-only';
      root.appendChild(tableEl);
    }
    while (tableEl.firstChild) tableEl.removeChild(tableEl.firstChild);

    var title = root.querySelector('.charts-title');
    var cap = document.createElement('caption');
    cap.textContent = (title ? title.textContent.trim() + ' — ' : '') +
                      'the chart above as a table';
    tableEl.appendChild(cap);

    var thead = document.createElement('thead');
    var hr = document.createElement('tr');
    hr.appendChild(cell('th', ''));
    labels.forEach(function (l) { hr.appendChild(cell('th', l)); });
    thead.appendChild(hr);
    tableEl.appendChild(thead);

    var tbody = document.createElement('tbody');
    series.forEach(function (s, i) {
      var tr = document.createElement('tr');
      tr.appendChild(cell('th', s.name || ('Series ' + (i + 1)), 'row'));
      labels.forEach(function (_, n) {
        tr.appendChild(cell('td', s.data[n] === undefined ? '' : s.data[n]));
      });
      tbody.appendChild(tr);
    });
    tableEl.appendChild(tbody);

    canvas.setAttribute('role', 'img');
    var label = title ? title.textContent.trim() : 'Chart';
    canvas.setAttribute('aria-label', label + '. The same figures follow as a table.');
  }

  function cell(tag, text, scope) {
    var el = document.createElement(tag);
    if (tag === 'th') el.scope = scope || 'col';
    el.textContent = text === null || text === undefined ? '' : String(text);
    return el;
  }

  /* ---- the HTML legend --------------------------------------------------- */

  /* A pie, donut, gauge or polar chart with one series has its colours
     spread across the POINTS, so its legend is the labels and each entry
     toggles a slice. Everything else legends its series. The two cases
     differ in what they list and in what a click hides, which is why the
     test is here rather than inside the loop. */
  function perPoint() {
    var kind = spec();
    return !!kind.round && series.length === 1;
  }

  function writeLegend() {
    if (opts.legend !== 'html' || !legendBox) return;
    var tone = theme();
    while (legendBox.firstChild) legendBox.removeChild(legendBox.firstChild);
    legendBox.classList.add('charts-legend');

    var slices = perPoint();
    var names = slices
      ? labels.map(function (l, n) { return String(l === undefined ? n + 1 : l); })
      : series.map(function (s, i) { return s.name || ('Series ' + (i + 1)); });

    names.forEach(function (name, i) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'charts-legend__item';
      btn.setAttribute('aria-pressed', hidden[i] ? 'false' : 'true');
      var dot = document.createElement('span');
      dot.className = 'charts-legend__swatch';
      var own = !slices && series[i] && series[i].colour;
      dot.style.setProperty('--swatch',
        own ? toRGB(series[i].colour) : tone.series[i % tone.series.length]);
      btn.appendChild(dot);
      btn.appendChild(document.createTextNode(name));
      btn.addEventListener('click', function () { api.toggle(i); });
      li.appendChild(btn);
      legendBox.appendChild(li);
    });
  }

  /* Rebuilding the list on every toggle threw focus to the body, which
     is what happens to a keyboard user the moment they press one. Only the
     state changes, so only the state is written. */
  function syncLegend() {
    if (!legendBox) return;
    toArrayOrEmpty(legendBox.querySelectorAll('.charts-legend__item'))
      .forEach(function (btn, i) {
        btn.setAttribute('aria-pressed', hidden[i] ? 'false' : 'true');
      });
  }

  /* ---- the toolbar -------------------------------------------------------- */

  function buildTools() {
    if (!toolbox) return;
    var list = opts.tools;
    if (typeof list === 'string') list = list.split(/[\s,]+/);
    if (!(list instanceof Array) || !list.length) return;

    list.forEach(function (name) {
      name = String(name).trim();
      if (!name) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-outline btn-sm';
      btn.setAttribute('data-charts-tool', name);

      if (name === 'png')   btn.textContent = 'PNG';
      else if (name === 'csv')   btn.textContent = 'CSV';
      else if (name === 'copy')  btn.textContent = 'Copy';
      else if (name === 'reset') btn.textContent = 'Reset zoom';
      else btn.textContent = name;

      on(btn, 'click', function () { tool(name); });
      toolbox.appendChild(btn);
      toolBtns.push(btn);
    });
  }

  function tool(name) {
    if (name === 'png') download(api.png(), opts.filename + '.png');
    else if (name === 'csv') {
      download('data:text/csv;charset=utf-8,' +
               encodeURIComponent('﻿' + api.csv()), opts.filename + '.csv');
    } else if (name === 'copy') copy(api.csv());
    else if (name === 'reset') api.resetZoom();
  }

  function download(href, name) {
    var a = document.createElement('a');
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function copy(text) {
    if (window.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)['catch'](function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:absolute;left:-9999px;top:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }

  /* A cell that opens as a formula in a spreadsheet is a cell someone else
     wrote. Same guard the DataTable export uses. */
  function quote(value) {
    var s = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  /* ---- remote ------------------------------------------------------------- */

  function load(url) {
    url = url || opts.url;
    if (!url) return;

    if (request && request.abort) request.abort();
    var ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
    request = ctrl;

    var target = url;
    if (opts.params) {
      var qs = [];
      for (var k in opts.params) {
        if (!Object.prototype.hasOwnProperty.call(opts.params, k)) continue;
        qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(opts.params[k]));
      }
      if (qs.length) target += (target.indexOf('?') < 0 ? '?' : '&') + qs.join('&');
    }

    setBusy(true);
    fetch(target, ctrl ? { signal: ctrl.signal } : undefined)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        request = null;
        setBusy(false);
        take(data);
        draw();
        emit(root, 'charts:ready', { charts: api, data: data });
        if (typeof opts.onReady === 'function') opts.onReady(data, api);
      })
      ['catch'](function (err) {
        if (err && err.name === 'AbortError') return;
        request = null;
        setBusy(false);
        setEmpty(true, opts.errorText, whyFailed(err));
        emit(root, 'charts:error', { charts: api, error: err });
      });
  }

  /* ---- theme changes ------------------------------------------------------ */

  /* mode.js toggles a class on <html> and dispatches nothing, so this is how
     a chart hears about it. Re-reading the tokens is the whole job: the
     colours are computed from the cascade every time config() runs. */
  function watchTheme() {
    if (typeof MutationObserver !== 'function') return;
    observer = new MutationObserver(function () {
      if (!chart) return;
      draw();
    });
    observer.observe(document.documentElement, {
      attributes: true, attributeFilter: ['class']
    });
  }

  /* A canvas prints at the resolution it was drawn at, which on a 96 dpi
     assumption is a blur on paper. Redraw at 3x for the print, then put it
     back so the screen is not paying for it. */
  function watchPrint() {
    if (!('onbeforeprint' in window)) return;
    var before = function () {
      if (!chart) return;
      printing = chart.options.devicePixelRatio;
      chart.options.devicePixelRatio = 3;
      chart.resize();
    };
    var after = function () {
      if (!chart) return;
      chart.options.devicePixelRatio = printing;
      chart.resize();
    };
    on(window, 'beforeprint', before);
    on(window, 'afterprint', after);
  }

  function on(target, type, handler, options) {
    target.addEventListener(type, handler, options || false);
    bound.push([target, type, handler, options || false]);
  }

  /* ---- the instance -------------------------------------------------------- */

  var api = {
    el: root,
    canvas: canvas,
    chart: null,
    options: opts,

    data: function () {
      return { labels: labels.slice(), series: series.map(function (s) {
        return { name: s.name, data: s.data.slice() };
      }) };
    },

    setData: function (newLabels, newSeries) {
      if (newLabels) labels = newLabels.slice();
      if (newSeries) series = normalise(newSeries);
      draw();
      return api;
    },

    setSeries: function (name, data) {
      var found = false;
      series.forEach(function (s) {
        if (s.name === name) { s.data = (data || []).slice(); found = true; }
      });
      if (!found) series.push({ name: String(name), data: (data || []).slice() });
      draw();
      return api;
    },

    push: function (label, values) {
      labels.push(label);
      var list = values instanceof Array ? values : [values];
      series.forEach(function (s, i) { s.data.push(list[i]); });
      draw();
      return api;
    },

    shift: function () {
      labels.shift();
      series.forEach(function (s) { s.data.shift(); });
      draw();
      return api;
    },

    toggle: function (index, state) {
      var next = state === undefined ? !hidden[index] : !state;
      hidden[index] = next;
      if (chart) {
        /* One series spread over slices hides a POINT; everything else
           hides a dataset. Chart.js has a different call for each. */
        if (perPoint()) chart.toggleDataVisibility(index);
        else chart.setDatasetVisibility(index, !next);
        chart.update();
      }
      syncLegend();
      return api;
    },

    load: load,

    busy: function (state) { setBusy(state !== false); return api; },

    empty: function (state, title, hint) {
      setEmpty(state !== false, title, hint);
      return api;
    },

    csv: function () {
      var rows = [];
      rows.push([''].concat(labels).map(quote).join(','));
      series.forEach(function (s, i) {
        rows.push([s.name || ('Series ' + (i + 1))]
          .concat(labels.map(function (_, n) {
            return s.data[n] === undefined ? '' : s.data[n];
          })).map(quote).join(','));
      });
      return rows.join('\r\n');
    },

    png: function () {
      if (!chart) return '';
      /* Chart.js draws on a transparent canvas, and a transparent PNG
         dropped into a white document looks right until it is dropped into
         a dark one. The surface colour is painted behind it first. */
      var src = chart.canvas;
      var out = document.createElement('canvas');
      out.width = src.width;
      out.height = src.height;
      var ctx = out.getContext('2d');
      ctx.fillStyle = read.colour('--charts-surface', '#ffffff');
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(src, 0, 0);
      return out.toDataURL('image/png');
    },

    resetZoom: function () {
      if (chart && typeof chart.resetZoom === 'function') chart.resetZoom();
      return api;
    },

    refresh: function () { draw(); return api; },

    destroy: function () {
      if (request && request.abort) request.abort();
      if (observer) { observer.disconnect(); observer = null; }
      bound.forEach(function (b) { b[0].removeEventListener(b[1], b[2], b[3]); });
      bound.length = 0;
      toolBtns.forEach(function (b) { if (b.parentNode) b.parentNode.removeChild(b); });
      toolBtns = [];
      if (chart) { chart.destroy(); chart = null; }
      setBusy(false);
      setEmpty(false);
      if (tableEl && tableEl.parentNode) tableEl.parentNode.removeChild(tableEl);
      /* The legend's buttons are ours and each has a click listener. */
      if (opts.legend === 'html' && legendBox) legendBox.textContent = '';
      read.free();
      byElement.delete(root);
      return null;
    }
  };

  /* ---- go ------------------------------------------------------------------ */

  byElement.set(root, api);

  if (!opts.series && !opts.labels) fromMarkup();
  buildTools();
  watchTheme();
  watchPrint();

  if (opts.url) load(opts.url);
  else {
    draw();
    emit(root, 'charts:ready', { charts: api, chart: chart });
    if (typeof opts.onReady === 'function') opts.onReady(api.data(), api);
  }

  return api;
}

/* ======================================================================= *
   Attributes to options
   ======================================================================= */

function readAttributes(el) {
  var out = {};

  if (el.hasAttribute('data-charts-type'))   out.type = el.getAttribute('data-charts-type');
  if (el.hasAttribute('data-charts-height')) out.height = el.getAttribute('data-charts-height');
  if (el.hasAttribute('data-charts-url'))    out.url = el.getAttribute('data-charts-url');
  if (el.hasAttribute('data-charts-legend')) out.legend = el.getAttribute('data-charts-legend');
  if (el.hasAttribute('data-charts-curve'))  out.curve = el.getAttribute('data-charts-curve');
  if (el.hasAttribute('data-charts-cutout')) out.cutout = el.getAttribute('data-charts-cutout');
  if (el.hasAttribute('data-charts-centre')) out.centre = el.getAttribute('data-charts-centre');
  if (el.hasAttribute('data-charts-center')) out.centre = el.getAttribute('data-charts-center');
  if (el.hasAttribute('data-charts-filename')) out.filename = el.getAttribute('data-charts-filename');
  if (el.hasAttribute('data-charts-min'))    out.min = el.getAttribute('data-charts-min');
  if (el.hasAttribute('data-charts-max'))    out.max = el.getAttribute('data-charts-max');
  if (el.hasAttribute('data-charts-empty'))  out.emptyText = el.getAttribute('data-charts-empty');
  if (el.hasAttribute('data-charts-hint'))   out.emptyHint = el.getAttribute('data-charts-hint');
  if (el.hasAttribute('data-charts-tools'))  {
    var t = el.getAttribute('data-charts-tools');
    if (t) out.tools = t.split(/[\s,]+/);
  }

  if (el.hasAttribute('data-charts-stacked'))    out.stacked = flag(el, 'data-charts-stacked', false);
  if (el.hasAttribute('data-charts-horizontal')) out.horizontal = flag(el, 'data-charts-horizontal', false);
  if (el.hasAttribute('data-charts-grid'))       out.grid = flag(el, 'data-charts-grid', true);
  if (el.hasAttribute('data-charts-axes'))       out.axes = flag(el, 'data-charts-axes', true);
  if (el.hasAttribute('data-charts-fill'))       out.fill = flag(el, 'data-charts-fill', false);
  if (el.hasAttribute('data-charts-zoom'))       out.zoom = flag(el, 'data-charts-zoom', false);
  if (el.hasAttribute('data-charts-table'))      out.table = flag(el, 'data-charts-table', true);
  if (el.hasAttribute('data-charts-animate'))    out.animate = flag(el, 'data-charts-animate', true);

  return out;
}

/* ======================================================================= *
   The global
   ======================================================================= */

function Charts(options) {
  var started = [];
  function run() {
    toArrayOrEmpty(document.querySelectorAll('[data-charts]')).forEach(function (el) {
      var made = create(el, options);
      if (made) started.push(made);
    });
  }
  onReady(run);
  return started;
}

function get(el) { return el ? (byElement.get(el) || null) : null; }

Charts.create = create;
Charts.get = get;
Charts.defaults = DEFAULTS;
Charts.types = TYPES;

export { Charts, create, get };
export default Charts;
