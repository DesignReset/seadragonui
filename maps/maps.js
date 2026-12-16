/*!
 * Maps: Leaflet, wearing the kit's clothes
 *
 * Leaflet is small, old and very good at one thing: putting things in the
 * right place on a slippy map. It knows nothing about this kit — its chrome is
 * from 2011, its marker is a blue PNG, and it has never heard of .dark. This
 * file is the layer between the two. It builds the map, turns plain JSON into
 * markers, lines, regions and clusters, wraps the whole thing in the markup
 * conventions every other component here follows, and then gets out of the
 * way: `.map` is the Leaflet instance for anything this does not cover.
 *
 * Markup:
 *   <link rel="stylesheet" href="../seadragonui/vendor/leaflet/leaflet.css">
 *   <link rel="stylesheet" href="../seadragonui/maps/maps.css">
 *
 *   <div class="maps" data-maps data-maps-tiles="osm">
 *     <div class="maps-head">
 *       <div>
 *         <p class="maps-title">Warehouses</p>
 *         <p class="maps-sub">Six sites, live stock</p>
 *       </div>
 *       <div class="maps-tools" data-maps-toolbar></div>
 *     </div>
 *
 *     <div class="maps-frame">
 *       <div class="maps-canvas" data-maps-canvas></div>
 *     </div>
 *
 *     <script type="application/json" data-maps-data>
 *       { "markers": [ { "lat": 51.5074, "lng": -0.1278, "title": "London" } ] }
 *     </script>
 *   </div>
 *
 *   <script src="seadragonui/vendor/leaflet/leaflet.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Maps();</script>
 *
 * With a bundler (npm i leaflet):
 *   import L from 'leaflet';
 *   import { Maps } from 'seadragonui';   // or 'seadragonui/maps'
 *   Maps.defaults.L = L;   // once, for every map
 *   Maps();
 *
 *   data-maps-cluster also needs: npm i leaflet.markercluster, then
 *   import 'leaflet.markercluster';   // after leaflet
 *
 * Usage:
 *   Maps()                        initialise every [data-maps] on the page
 *   Maps.create(el, options)      one, with options that beat the attributes
 *   Maps.get(el)                  the instance, or null
 *
 * Instance:
 *   .map                          the Leaflet map, for anything here does not
 *                                 cover
 *   .setData(data)                replace everything
 *   .add(marker)                  one more marker; returns its id
 *   .move(id, lat, lng)           move one
 *   .remove(id)                   drop one
 *   .find(id)                     the marker record, or null
 *   .data()                       everything currently plotted
 *   .fitTo(what)                  'all', an id, a list of ids, or bounds
 *   .flyTo(lat, lng, zoom)
 *   .open(id) / .close()          the popup
 *   .toggle(index, on)            show or hide one layer group
 *   .load(url)                    fetch and draw
 *   .busy(on)                     the veil
 *   .empty(on, title, hint)       the empty state
 *   .locate()                     browser geolocation
 *   .fullscreen(on)               undefined toggles
 *   .reset()                      back to the starting view
 *   .invalidate()                 re-measure after the frame changed size
 *   .refresh()                    rebuild every layer
 *   .destroy()
 *
 * Events, on the root: maps:ready, maps:update, maps:select, maps:move,
 * maps:error.
 *
 * WHY THERE IS NO COLOUR CODE IN HERE. charts.js has a whole pipeline for it:
 * a canvas is opaque to CSS, so the palette has to be read out of the
 * stylesheet, converted to rgb() Chart.js can parse, and rebuilt by hand when
 * .dark is toggled. None of that applies to a Leaflet map. Tiles are <img>,
 * markers are <div> and shapes are SVG <path>, so a selector reaches all of
 * them and CSS beats the presentation attributes Leaflet writes. This file
 * therefore puts a class on things and never names a colour, and dark mode
 * needs no listener here at all — maps.css does it. See the top of that file.
 *
 * WHY THE DEFAULT MAP HAS NO BASEMAP. A tile is an image from somebody's
 * server, so a map that needs tiles is blank behind a firewall, blank offline
 * and blank opened from disk. Nothing else in this kit behaves that way. The
 * default is a themed surface you can plot on; data-maps-tiles="osm" opts in,
 * with OpenStreetMap's required attribution attached automatically, and any
 * {z}/{x}/{y} template works in its place.
 *
 * WHY MARKERS ARE NOT L.Icon.Default. Leaflet's pin is a PNG, this kit ships
 * no binaries, and a raster pin stays the same blue when the theme flips.
 * Every marker here is an L.divIcon holding one <span> that maps.css colours.
 * That also means the icon's geometry is shared between the two files: PINS
 * below and the .maps-pin rules are a matched pair.
 */
import {
  isBrowser, mergeDefined, toArrayOrEmpty, emit, onReady,
  flag, numOr, esc, warner, vendorLib
} from '../_base/dom.js';

var DEFAULTS = {
  centre: null,            /* [lat, lng]; null fits the data instead      */
  zoom: null,              /* null fits the data instead                  */
  minZoom: 2,
  maxZoom: 19,

  tiles: null,             /* null | 'osm' | a {z}/{x}/{y} URL template   */
  attribution: null,       /* overrides the provider's own                */
  prefix: null,            /* the attribution bar's left-hand credit      */

  markers: null,
  shapes: null,
  geojson: null,
  url: null,

  cluster: false,
  clusterRadius: 48,
  choropleth: null,        /* { property, steps, labels, title }          */

  pin: 'dot',              /* 'dot' | 'drop' | 'none'                     */
  popup: true,
  tooltip: true,
  labels: false,           /* names pinned beside the markers, always on */

  controls: null,          /* ['zoom', 'locate', 'fullscreen', 'reset']   */
  scale: false,
  legend: false,           /* false | true | 'scale'                      */

  scroll: 'ctrl',          /* 'on' | 'off' | 'ctrl'                       */
  drag: true,
  height: null,
  padding: 28,             /* fitBounds breathing room, in pixels         */
  list: true,              /* the .sr-only list of places under the map   */

  emptyText: 'Nothing to map.',
  emptyHint: 'No markers, shapes or regions were given.',
  errorText: 'Could not load the map data.',

  options: null,           /* raw Leaflet map options, merged over ours   */
  L: null,                 /* Leaflet itself; window.L when not given     */
  onReady: null,
  onSelect: null
};

/* The geometry of each pin shape. These numbers and the .maps-pin rules in
   maps.css describe the same object from two sides: Leaflet needs them here
   because it positions the element, CSS needs them there because it draws
   it. The drop's anchor is below its box because the shape is a square
   rotated 45deg about its centre, so its point sits half a diagonal down. */
var PINS = {
  dot:  { cls: '',               size: [14, 14], anchor: [7, 7],
          popup: [0, -9],  tip: [8, 0] },
  drop: { cls: ' maps-pin--drop', size: [22, 22], anchor: [11, 27],
          popup: [0, -28], tip: [12, -14] }
};

/* The one provider the kit knows by name. Its attribution is not optional:
   the ODbL requires the credit to be shown, so it is attached here rather
   than left to whoever copies the markup. */
var TILES = {
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright"' +
                 ' target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    maxZoom: 19
  }
};

var ICONS = {
  plus:  'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  locate: 'M12 2v3M12 19v3M2 12h3M19 12h3' +
          'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  full:  'M8 3H3v5M16 3h5v5M16 21h5v-5M8 21H3v-5',
  small: 'M3 8h5V3M21 8h-5V3M21 16h-5v5M3 16h5v5',
  reset: 'M3 12a9 9 0 1 0 2.6-6.4M3 4v5h5'
};

var seq = 0;
var warn = warner('maps');

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* The "library did not load" message goes up when there is no instance to take
   it down again, so how to clear it is kept here for the next try. */
var unloaded = new WeakMap();

/* ======================================================================= *
   Small helpers
   ======================================================================= */

function svg(path) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
         'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ' +
         'aria-hidden="true"><path d="' + path + '"/></svg>';
}

/* [lat, lng], { lat, lng } and { lat, lon } all arrive in real data. */
function toLatLng(point) {
  if (!point) return null;
  if (point instanceof Array) {
    if (point.length < 2) return null;
    var a = numOr(point[0], null), b = numOr(point[1], null);
    return (a === null || b === null) ? null : [a, b];
  }
  var lat = numOr(point.lat !== undefined ? point.lat : point.latitude, null);
  var lng = numOr(point.lng !== undefined ? point.lng :
               (point.lon !== undefined ? point.lon : point.longitude), null);
  return (lat === null || lng === null) ? null : [lat, lng];
}

function toPoints(list) {
  var out = [];
  toArrayOrEmpty(list).forEach(function (p) {
    var ll = toLatLng(p);
    if (ll) out.push(ll);
  });
  return out;
}

/* ======================================================================= *
   One map
   ======================================================================= */

function create(root, options) {
  if (!isBrowser || !root) return null;
  if (byElement.has(root)) return byElement.get(root);

  var opts = mergeDefined(mergeDefined(DEFAULTS, readAttributes(root)), options || {});

  /* Looked up here, not on import: it is an optional install, and on a
     script-tag page its file may load after this one. The reader gets the
     message in the frame; the error is for whoever built the page. */
  if (unloaded.has(root)) { unloaded.get(root)(); unloaded.delete(root); }
  var L = vendorLib('L', opts.L);
  if (!L || !L.map) {
    bareError(root, 'Leaflet is missing.',
              'The map library did not load.');
    throw new Error('seadragonui/maps needs Leaflet: npm i leaflet, then pass it as the ' +
      'L option, or load vendor/leaflet/leaflet.js first.');
  }

  var frame  = root.querySelector('[data-maps-frame]') ||
               root.querySelector('.maps-frame');
  var canvas = root.querySelector('[data-maps-canvas]') ||
               root.querySelector('.maps-canvas');

  if (!frame || !canvas) {
    warn('no-frame', 'A .maps needs a .maps-frame with a .maps-canvas ' +
         '[data-maps-canvas] inside it. Skipped one.');
    return null;
  }

  if (opts.height) {
    frame.style.setProperty('--maps-height',
      /^\d+$/.test(String(opts.height)) ? opts.height + 'px' : opts.height);
  }

  var id = 'maps-' + (++seq);
  var map = null, tileLayer = null, groups = [], hidden = {};
  var markers = [], shapes = [], geo = null;
  var byId = {}, autoId = 0;
  var grat = null;
  var veil = null, blank = null, gesture = null, listBox = null;
  var request = null, ro = null, bound = [], full = false;
  var home = null, api = null;
  var gestureTimer = null, fullTimer = null;

  var animate = getComputedStyle(root).getPropertyValue('--maps-animate').trim() !== '0';

  function on(target, type, fn, opt) {
    target.addEventListener(type, fn, opt);
    bound.push([target, type, fn, opt]);
  }

  /* ---- the data in ---------------------------------------------------- */

  /* Markers may be given three ways: the options object, a
     <script type="application/json"> in the markup, or a fetched URL. All
     three land here, and all three are parsed, never evaluated. */
  function fromMarkup() {
    var tag = root.querySelector('script[type="application/json"][data-maps-data]');
    if (!tag) return null;
    try {
      return JSON.parse(tag.textContent);
    } catch (e) {
      warn('bad-json', 'The data-maps-data script on one map is not valid ' +
           'JSON, so that map has nothing to draw. ' + e.message);
      return null;
    }
  }

  function take(data) {
    data = data || {};
    markers = normMarkers(data.markers || data.points);
    shapes  = normShapes(data.shapes);
    geo     = data.geojson || data.features || null;
    if (geo && geo.type === undefined && geo instanceof Array) {
      geo = { type: 'FeatureCollection', features: geo };
    }
  }

  function normMarkers(list) {
    var out = [];
    toArrayOrEmpty(list).forEach(function (m, i) {
      var ll = toLatLng(m);
      if (!ll) {
        warn('bad-point', 'A marker with no usable lat/lng was skipped. ' +
             'Give it lat and lng numbers, or [lat, lng].');
        return;
      }
      out.push({
        id:    m.id !== undefined && m.id !== null ? String(m.id) : ('m' + (++autoId)),
        lat:   ll[0],
        lng:   ll[1],
        title: m.title || m.name || '',
        text:  m.text || m.description || '',
        tone:  Math.max(1, Math.min(8, Math.round(numOr(m.tone, (i % 8) + 1)))),
        group: m.group || null,
        value: m.value !== undefined ? m.value : null,
        layer: null
      });
    });
    return out;
  }

  function normShapes(list) {
    var out = [];
    toArrayOrEmpty(list).forEach(function (s, i) {
      if (!s) return;
      var type = (s.type || 'line').toLowerCase();
      var rec = {
        type:  type,
        title: s.title || s.name || '',
        text:  s.text || '',
        tone:  Math.max(1, Math.min(8, Math.round(numOr(s.tone, (i % 8) + 1)))),
        radius: numOr(s.radius, 500),
        centre: toLatLng(s.centre || s.center),
        points: toPoints(s.points || s.path || s.coords),
        layer: null
      };
      if (type === 'circle' ? !rec.centre : !rec.points.length) {
        warn('bad-shape', 'A shape with no usable coordinates was skipped. ' +
             'A circle needs centre and radius; a line or polygon needs ' +
             'points.');
        return;
      }
      out.push(rec);
    });
    return out;
  }

  /* ---- the map -------------------------------------------------------- */

  function build() {
    var base = {
      center: toLatLng(opts.centre) || [20, 0],
      zoom: numOr(opts.zoom, 2),
      minZoom: numOr(opts.minZoom, 2),
      maxZoom: numOr(opts.maxZoom, 19),
      zoomControl: false,          /* the kit draws its own control bar */

      /* Leaflet snaps to whole zoom levels, so a fit that wants 5.95 lands
         on 5 and the map sits a level further out than it needs to, with
         the data in the middle third of the frame. A quarter-level snap
         fixes that; zoomDelta keeps the +/- buttons on whole steps, so only
         fitBounds uses the fractions. Raster tiles are then scaled rather
         than swapped, which costs a little sharpness at odd zooms — set
         zoomSnap back to 1 through data-maps options if that matters more. */
      zoomSnap: 0.25,
      zoomDelta: 1,
      attributionControl: true,
      scrollWheelZoom: opts.scroll === 'on',
      dragging: opts.drag !== false,
      zoomAnimation: animate,
      fadeAnimation: animate,
      markerZoomAnimation: animate
    };

    map = L.map(canvas, mergeDefined(base, opts.options || {}));

    /* Leaflet's stock prefix is a link and a flag emoji. The credit stays —
       it is a courtesy and the kit's own licences page names Leaflet too —
       but the emoji does not belong in a dashboard. */
    if (map.attributionControl) {
      map.attributionControl.setPrefix(
        opts.prefix !== null ? opts.prefix
          : '<a href="https://leafletjs.com/" target="_blank" ' +
            'rel="noopener">Leaflet</a>');
    }

    canvas.setAttribute('role', 'region');
    if (!canvas.getAttribute('aria-label')) {
      var t = root.querySelector('.maps-title');
      canvas.setAttribute('aria-label', t ? ('Map: ' + t.textContent.trim()) : 'Map');
    }

    tiles();
    gestures();

    map.on('moveend', function () {
      var c = map.getCenter();
      emit(root, 'maps:move', {
        maps: api, lat: c.lat, lng: c.lng, zoom: map.getZoom()
      });
    });
  }

  function tiles() {
    var spec = opts.tiles;
    if (!spec) {
      canvas.classList.add('maps-is-bare');
      if (map.attributionControl) map.attributionControl.setPrefix('');
      openGraticule();
      return;
    }

    var conf = TILES[String(spec).toLowerCase()];
    if (!conf) {
      if (String(spec).indexOf('{z}') === -1) {
        warn('bad-tiles', 'data-maps-tiles="' + spec + '" is neither a ' +
             'provider this kit knows (osm) nor a {z}/{x}/{y} URL ' +
             'template, so that map has no basemap.');
        canvas.classList.add('maps-is-bare');
        openGraticule();
        return;
      }
      conf = { url: String(spec), attribution: '', maxZoom: numOr(opts.maxZoom, 19) };
    }

    canvas.classList.remove('maps-is-bare');
    tileLayer = L.tileLayer(conf.url, {
      attribution: opts.attribution !== null ? opts.attribution : conf.attribution,
      maxZoom: numOr(opts.maxZoom, conf.maxZoom || 19)
      /* No crossOrigin. Nothing here reads tile pixels back out of a
         canvas, so the CORS round trip buys nothing, and a provider that
         does not send the header would have its tiles refused outright
         rather than merely untainted. */
    });
    tileLayer.on('tileerror', function () {
      warn('tile-fail', 'A basemap tile failed to load. Tiles come from a ' +
           'server at run time, so a map needs the network even though the ' +
           'rest of this kit does not.');
    });
    tileLayer.addTo(map);
  }

  /* ---- the graticule -------------------------------------------------- */

  /* Meridians and parallels, for a map with nothing under it.

     This was a repeating-linear-gradient on the container, which is
     wallpaper and not a graticule. The container does not move when Leaflet
     pans: the grid stayed nailed to the frame while the data slid about
     underneath it, and a zoom changed the spacing not at all. A grid that
     lines up with nothing is worse than no grid, because it reads as though
     it means something.

     These are real lines on whole degrees, redrawn whenever the view
     settles. Parallels and meridians get their own step: Mercator stretches
     latitude away from the equator, so one step for both would draw cells
     half again as tall as they are wide over Britain and worse further
     north. There is no colour here -- the class is the hook and maps.css
     paints it, the same as every other shape on the map. */
  var GRATICULE = [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30];
  var GRAT_PANE = 'mapsGraticule';

  /* The step whose spacing on screen comes closest to `least`, judged on a
     log scale so half as far apart counts the same as twice as far apart.
     Taking the first step at or above `least` instead would climb a whole
     level for the sake of two pixels, and since the parallels and the
     meridians are measured separately that lands often: one of the two ends
     up twice as far apart as the other and the cells come out lopsided. */
  function gratStep(span, room, least) {
    var best = GRATICULE[GRATICULE.length - 1], score = Infinity, i, d;
    if (!(span > 0) || !(room > 0) || !(least > 0)) return best;
    for (i = 0; i < GRATICULE.length; i++) {
      d = Math.abs(Math.log(room * (GRATICULE[i] / span) / least));
      if (d < score) { score = d; best = GRATICULE[i]; }
    }
    return best;
  }

  function openGraticule() {
    if (grat || !map) return;
    map.createPane(GRAT_PANE);
    var pane = map.getPane(GRAT_PANE);
    /* Over the tiles that are not there, under every overlay that is: the
       overlay pane is 400 and markers are 600. */
    pane.style.zIndex = 350;
    pane.style.pointerEvents = 'none';
    grat = L.layerGroup().addTo(map);
    map.on('moveend resize', drawGraticule);
    drawGraticule();
  }

  function drawGraticule() {
    if (!grat || !map) return;
    grat.clearLayers();

    var b = map.getBounds();
    var size = map.getSize();
    var south = Math.max(-85, b.getSouth()), north = Math.min(85, b.getNorth());
    var west = b.getWest(), east = b.getEast();
    if (!(east > west) || !(north > south)) return;

    /* The one thing this file reads out of the stylesheet, and it is a
       length rather than a colour: how close two lines may come before the
       step above is used instead. Density is appearance, and appearance
       lives in maps.css. */
    var least = parseFloat(
      window.getComputedStyle(canvas).getPropertyValue('--maps-graticule-step'));
    if (!(least > 0)) least = 56;

    var sx = gratStep(east - west, size.x, least);
    var sy = gratStep(north - south, size.y, least);

    /* Counted from the first line rather than added up, so a step of 0.025
       does not drift across a wide view. */
    var i, v;
    var x0 = Math.ceil(west / sx) * sx, nx = Math.floor((east - x0) / sx);
    var y0 = Math.ceil(south / sy) * sy, ny = Math.floor((north - y0) / sy);

    for (i = 0; i <= nx && i < 400; i++) {
      v = x0 + i * sx;
      grat.addLayer(L.polyline([[south, v], [north, v]], {
        className: 'maps-graticule', interactive: false, pane: GRAT_PANE
      }));
    }
    for (i = 0; i <= ny && i < 400; i++) {
      v = y0 + i * sy;
      grat.addLayer(L.polyline([[v, west], [v, east]], {
        className: 'maps-graticule', interactive: false, pane: GRAT_PANE
      }));
    }
  }

  /* ---- layers --------------------------------------------------------- */

  function icon(tone) {
    var p = PINS[opts.pin] || PINS.dot;
    return L.divIcon({
      className: 'maps-marker',
      html: '<span class="maps-pin' + p.cls + ' maps-tone-' + tone + '"></span>',
      iconSize: p.size,
      iconAnchor: p.anchor,
      popupAnchor: p.popup,
      tooltipAnchor: p.tip
    });
  }

  /* Everything a marker carries can come from a fetched JSON file, and it all
     ends up in a popup. Nothing reaches innerHTML without going through
     esc() first, which is also why there is no "html" field on a marker. */
  function popupHTML(rec) {
    var html = '';
    if (rec.title) html += '<p class="maps-popup__title">' + esc(rec.title) + '</p>';
    if (rec.text)  html += '<p class="maps-popup__text">' + esc(rec.text) + '</p>';
    return html || null;
  }

  function wire(layer, rec, kind) {
    var html = popupHTML(rec);
    if (opts.popup && html) layer.bindPopup(html);
    /* A permanent label is what makes the no-basemap mode worth having: on
       a surface with no coastline and no streets, an unnamed dot says
       nothing at all. Markers only — a permanent tooltip on a polyline
       hangs off its midpoint, which is rarely where you want a name. */
    if (rec.title && opts.labels && kind === 'marker') {
      layer.bindTooltip(rec.title, {
        permanent: true,
        direction: 'top',
        className: 'maps-label',
        opacity: 1
      });
    } else if (opts.tooltip && rec.title && !opts.popup) {
      layer.bindTooltip(rec.title);
    }

    layer.on('click', function (e) {
      var ev = emit(root, 'maps:select', {
        maps: api, kind: kind, item: rec, latlng: e.latlng
      });
      if (!ev.defaultPrevented && typeof opts.onSelect === 'function') {
        opts.onSelect(rec, kind, api);
      }
    });
    return layer;
  }

  function markerLayers() {
    if (opts.pin === 'none' || !markers.length) return null;

    var made = markers.map(function (rec) {
      rec.layer = wire(
        L.marker([rec.lat, rec.lng], {
          icon: icon(rec.tone),
          keyboard: true,
          title: rec.title || undefined,
          alt: rec.title || 'Map marker'
        }), rec, 'marker');
      return rec.layer;
    });

    if (!opts.cluster) return L.layerGroup(made);

    if (!L.markerClusterGroup) {
      warn('no-cluster', 'data-maps-cluster was set but ' +
           'vendor/leaflet/leaflet.markercluster.js (npm: ' +
           'leaflet.markercluster) is not loaded, so the ' +
           'markers are drawn one by one.');
      return L.layerGroup(made);
    }

    var group = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: numOr(opts.clusterRadius, 48),
      spiderfyOnMaxZoom: true,
      animate: animate,
      animateAddingMarkers: animate,
      iconCreateFunction: clusterIcon
    });
    group.addLayers(made);
    return group;
  }

  /* Three sizes so a bubble of 4 and a bubble of 4,000 are not the same
     object. The counts are the usual decades; the colours are the kit's. */
  function clusterIcon(cluster) {
    var n = cluster.getChildCount();
    var step = n < 10 ? 'sm' : (n < 100 ? 'md' : 'lg');
    var size = n < 10 ? 32 : (n < 100 ? 38 : 46);
    return L.divIcon({
      className: 'maps-marker',
      html: '<span class="maps-cluster maps-cluster--' + step +
            ' maps-tone-1">' + n + '</span>',
      iconSize: [size, size]
    });
  }

  function shapeLayers() {
    if (!shapes.length) return null;

    var made = shapes.map(function (rec) {
      var kind = rec.type === 'line' ? 'line' : 'area';
      var style = {
        className: 'maps-shape maps-shape--' + kind + ' maps-tone-' + rec.tone,
        interactive: true
      };
      var layer;
      if (rec.type === 'circle')      layer = L.circle(rec.centre, mergeDefined(style, { radius: rec.radius }));
      else if (rec.type === 'polygon') layer = L.polygon(rec.points, style);
      else                             layer = L.polyline(rec.points, style);

      rec.layer = wire(layer, rec, 'shape');
      return rec.layer;
    });

    return L.layerGroup(made);
  }

  /* ---- GeoJSON and the choropleth -------------------------------------- */

  /* A choropleth is bins, not a gradient. Five steps is what a legend can
     list and an eye can separate, and a bin is a class name — which is how
     the regions stay themeable with no colour in this file. */
  function binOf(value) {
    var c = opts.choropleth;
    var steps = (c && c.steps) || [];
    if (value === null || value === undefined || value === '' || !steps.length) return 0;
    var v = numOr(value, null);
    if (v === null) return 0;
    var i = 0;
    for (; i < steps.length; i++) if (v < numOr(steps[i], Infinity)) break;
    return Math.max(1, Math.min(5, i + 1));
  }

  function geoLayer() {
    if (!geo) return null;
    var c = opts.choropleth;

    return L.geoJSON(geo, {
      style: function (feature) {
        var props = (feature && feature.properties) || {};
        if (c && c.property) {
          return { className: 'maps-choro maps-choro-' + binOf(props[c.property]) };
        }
        var tone = Math.max(1, Math.min(8, Math.round(numOr(props.tone, 1))));
        return { className: 'maps-shape maps-shape--area maps-tone-' + tone };
      },
      pointToLayer: function (feature, latlng) {
        var props = (feature && feature.properties) || {};
        var tone = Math.max(1, Math.min(8, Math.round(numOr(props.tone, 1))));
        return L.marker(latlng, { icon: icon(tone), keyboard: true });
      },
      onEachFeature: function (feature, layer) {
        var props = (feature && feature.properties) || {};
        var rec = {
          id: props.id !== undefined ? String(props.id) : null,
          title: props.title || props.name || '',
          text:  props.text || props.description || '',
          value: c && c.property ? props[c.property] : null,
          properties: props
        };
        if (rec.value !== null && rec.value !== undefined && rec.title) {
          rec.text = rec.text || ((c.title ? c.title + ': ' : '') + rec.value);
        }
        wire(layer, rec, 'region');
      }
    });
  }

  /* ---- drawing it all -------------------------------------------------- */

  function draw() {
    groups.forEach(function (g) { if (g.layer) map.removeLayer(g.layer); });
    groups = [];

    var m = markerLayers();
    if (m) groups.push({ name: 'Places', layer: m, kind: 'marker' });

    var s = shapeLayers();
    if (s) groups.push({ name: 'Shapes', layer: s, kind: 'shape' });

    var g = geoLayer();
    if (g) groups.push({ name: (opts.choropleth && opts.choropleth.title) || 'Regions',
                         layer: g, kind: 'region' });

    groups.forEach(function (entry, i) {
      if (!hidden[i]) entry.layer.addTo(map);
    });

    var any = groups.length > 0;
    setEmpty(!any);

    var first = home === null;
    if (any && (opts.centre === null || opts.zoom === null)) fitTo('all', !first && animate);
    if (first) home = { centre: map.getCenter(), zoom: map.getZoom() };

    writeLegend();
    writeList();
  }

  function allBounds() {
    var b = L.latLngBounds([]);
    groups.forEach(function (entry) {
      if (entry.layer.getBounds) {
        try {
          var lb = entry.layer.getBounds();
          if (lb && lb.isValid()) b.extend(lb);
        } catch (e) { /* an empty group has no bounds; nothing to extend */ }
      } else if (entry.layer.eachLayer) {
        entry.layer.eachLayer(function (l) {
          /* getBounds before getLatLng, and that order is the whole point:
             a circle answers to both, and its centre is not its extent.
             Asking for the point first fitted the view to the middle of a
             60km circle and left the rest of it outside the frame. */
          if (l.getBounds) {
            try {
              var lb = l.getBounds();
              if (lb && lb.isValid()) b.extend(lb);
            } catch (e) { /* nothing to extend */ }
          } else if (l.getLatLng) {
            b.extend(l.getLatLng());
          }
        });
      }
    });
    return b;
  }

  /* `smooth` defaults to the map’s animation setting. It is passed false
     for the first fit and for the re-fit after a hidden frame appears: both
     are the map arriving at its view, not travelling to a new one — and an
     animated fit does not apply until the animation runs, which would leave
     the reset button remembering the view the map had before it. */
  function fitTo(what, smooth) {
    if (smooth === undefined) smooth = animate;
    var b;
    if (what === 'all' || what === undefined || what === null) {
      b = allBounds();
    } else if (what instanceof Array && what.length && !(what[0] instanceof Array) &&
               typeof what[0] === 'string') {
      b = L.latLngBounds([]);
      what.forEach(function (one) {
        var rec = byId[one];
        if (rec) b.extend([rec.lat, rec.lng]);
      });
    } else if (typeof what === 'string') {
      var rec = byId[what];
      if (!rec) return api;
      map.setView([rec.lat, rec.lng], Math.max(map.getZoom(), 12),
                  { animate: smooth });
      return api;
    } else {
      b = L.latLngBounds(what);
    }

    if (b && b.isValid()) {
      map.fitBounds(b, {
        padding: [numOr(opts.padding, 28), numOr(opts.padding, 28)],
        maxZoom: Math.min(numOr(opts.maxZoom, 19), 15),
        animate: smooth
      });
    }
    return api;
  }

  /* ---- the gesture guard ------------------------------------------------ */

  /* A map that swallows the wheel traps a reader halfway down a long page.
     The default is therefore to leave the wheel to the page and ask for ctrl
     (or cmd) to zoom, which is what every embedded map has settled on. No
     private Leaflet API is touched: the handler is simply enabled while the
     key is down. Touch gets the same treatment with two fingers, which is
     the nearest equivalent. */
  function gestures() {
    if (opts.scroll !== 'ctrl') return;

    gesture = document.createElement('div');
    gesture.className = 'maps-gesture';
    gesture.setAttribute('aria-hidden', 'true');
    gesture.textContent = navigator.platform && /Mac/.test(navigator.platform)
      ? 'Hold ⌘ and scroll to zoom'
      : 'Hold Ctrl and scroll to zoom';
    frame.appendChild(gesture);

    function flash() {
      gesture.classList.add('is-on');
      if (gestureTimer) clearTimeout(gestureTimer);
      gestureTimer = setTimeout(function () { gesture.classList.remove('is-on'); }, 1100);
    }

    map.scrollWheelZoom.disable();

    on(canvas, 'wheel', function (e) {
      if (e.ctrlKey || e.metaKey) return;        /* Leaflet takes it */
      flash();
    }, { passive: true });

    on(document, 'keydown', function (e) {
      if (e.key === 'Control' || e.key === 'Meta') map.scrollWheelZoom.enable();
    });
    on(document, 'keyup', function (e) {
      if (e.key === 'Control' || e.key === 'Meta') map.scrollWheelZoom.disable();
    });
    /* Alt-tabbing away with the key down would otherwise leave it enabled. */
    on(window, 'blur', function () { map.scrollWheelZoom.disable(); });

    /* The touch half of the guard, and ONLY on a touch-primary device:
       map.dragging covers mouse and finger alike, so disabling it on a
       laptop would take the mouse drag away with it. */
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (coarse && opts.drag !== false) {
      gesture.textContent = 'Use two fingers to move the map';
      map.dragging.disable();
      on(canvas, 'touchstart', function (e) {
        if (e.touches && e.touches.length > 1) map.dragging.enable();
        else { map.dragging.disable(); flash(); }
      }, { passive: true });
      on(canvas, 'touchend', function () { map.dragging.disable(); }, { passive: true });
    }
  }

  /* ---- controls ---------------------------------------------------------- */

  function button(label, path, click) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'maps-ctrl';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.innerHTML = svg(path);
    on(b, 'click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      click(b);
    });
    /* Leaflet would otherwise pan the map under the button. */
    L.DomEvent.disableClickPropagation(b);
    L.DomEvent.disableScrollPropagation(b);
    return b;
  }

  function buildControls() {
    var want = opts.controls;
    if (want === null) want = ['zoom'];
    if (typeof want === 'string') want = want.split(/[\s,]+/);
    want = toArrayOrEmpty(want).filter(Boolean);
    if (!want.length) return;

    var bar = L.control({ position: 'topleft' });
    bar.onAdd = function () {
      var box = L.DomUtil.create('div', 'leaflet-bar');

      if (want.indexOf('zoom') > -1) {
        box.appendChild(button('Zoom in', ICONS.plus, function () {
          map.zoomIn();
        }));
        box.appendChild(button('Zoom out', ICONS.minus, function () {
          map.zoomOut();
        }));
      }
      if (want.indexOf('locate') > -1) {
        box.appendChild(button('Show my location', ICONS.locate, function (b) {
          locate(b);
        }));
      }
      if (want.indexOf('fullscreen') > -1) {
        box.appendChild(button('Fullscreen', ICONS.full, function (b) {
          fullscreen();
          b.innerHTML = svg(full ? ICONS.small : ICONS.full);
          b.setAttribute('aria-pressed', full ? 'true' : 'false');
        }));
      }
      if (want.indexOf('reset') > -1) {
        box.appendChild(button('Reset the view', ICONS.reset, function () {
          reset();
        }));
      }
      return box;
    };
    bar.addTo(map);

    if (opts.scale) L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);
  }

  function locate(btn) {
    if (!navigator.geolocation) {
      fail('This browser has no geolocation.');
      return api;
    }
    if (btn) btn.classList.add('is-busy');
    navigator.geolocation.getCurrentPosition(function (pos) {
      if (btn) btn.classList.remove('is-busy');
      if (!map) return;                /* destroyed while we waited */
      map.setView([pos.coords.latitude, pos.coords.longitude], 13,
                  { animate: animate });
      emit(root, 'maps:move', {
        maps: api, lat: pos.coords.latitude, lng: pos.coords.longitude,
        zoom: map.getZoom(), from: 'locate'
      });
    }, function (err) {
      if (btn) btn.classList.remove('is-busy');
      if (!map) return;
      fail(err && err.code === 1
        ? 'Location permission was declined.'
        : 'Could not read this device’s location.');
    }, { enableHighAccuracy: false, timeout: 9000, maximumAge: 60000 });
    return api;
  }

  /* The Fullscreen API where it exists, a fixed overlay where it does not —
     iOS Safari on iPhone still has no element fullscreen. Both paths end at
     the same class, and the ResizeObserver re-measures either way. */
  function fullscreen(want) {
    var next = want === undefined ? !full : !!want;
    if (next === full) return api;
    full = next;

    if (frame.requestFullscreen) {
      if (full) {
        frame.requestFullscreen().catch(function () { frame.classList.add('is-full'); });
      } else if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        frame.classList.remove('is-full');
      }
    } else {
      frame.classList.toggle('is-full', full);
    }
    clearTimeout(fullTimer);
    fullTimer = setTimeout(function () { if (map) map.invalidateSize({ animate: false }); }, 60);
    return api;
  }

  function reset() {
    if (!home) return api;
    map.setView(home.centre, home.zoom, { animate: animate });
    return api;
  }

  /* ---- states ------------------------------------------------------------ */

  function setBusy(on_) {
    if (on_) {
      if (veil) return;
      veil = document.createElement('div');
      veil.className = 'maps-veil';
      var spinner = document.createElement('span');
      spinner.className = 'loader loader--primary';
      spinner.setAttribute('role', 'status');
      spinner.setAttribute('aria-label', 'Loading the map');
      veil.appendChild(spinner);
      frame.appendChild(veil);
      frame.setAttribute('aria-busy', 'true');
    } else {
      if (veil && veil.parentNode) veil.parentNode.removeChild(veil);
      veil = null;
      frame.removeAttribute('aria-busy');
    }
  }

  function setEmpty(on_, title, hint) {
    if (on_) {
      if (!blank) {
        blank = document.createElement('div');
        blank.className = 'maps-empty';
        frame.appendChild(blank);
      }
      blank.innerHTML =
        '<p class="maps-empty__title">' + esc(title || opts.emptyText) + '</p>' +
        '<p class="maps-empty__hint">' + esc(hint || opts.emptyHint) + '</p>';
    } else if (blank) {
      if (blank.parentNode) blank.parentNode.removeChild(blank);
      blank = null;
    }
  }

  function fail(hint) {
    setBusy(false);
    setEmpty(true, opts.errorText, hint);
    emit(root, 'maps:error', { maps: api, hint: hint });
  }

  /* The map itself could not be built, so there is no instance to put a
     state on — the message goes straight into the markup. */
  function bareError(el, title, hint) {
    var box = el.querySelector('.maps-frame');
    if (!box) return;
    var div = document.createElement('div');
    div.className = 'maps-empty';
    div.innerHTML = '<p class="maps-empty__title">' + esc(title) + '</p>' +
                    '<p class="maps-empty__hint">' + esc(hint) + '</p>';
    box.appendChild(div);
    unloaded.set(el, function () { if (div.parentNode) div.parentNode.removeChild(div); });
  }

  /* ---- the legend --------------------------------------------------------- */

  function legendBox() {
    return root.querySelector('[data-maps-legend-list]');
  }

  function writeLegend() {
    var box = legendBox();
    if (!box || !opts.legend) return;

    var c = opts.choropleth;
    var scale = opts.legend === 'scale' || (c && c.steps && c.steps.length);

    box.className = 'maps-legend' + (scale ? ' maps-legend--scale' : '');
    box.innerHTML = '';

    if (scale) {
      var steps = (c && c.steps) || [];
      var labels = (c && c.labels) || null;
      for (var i = 1; i <= Math.min(5, steps.length + 1); i++) {
        var li = document.createElement('li');
        li.className = 'maps-legend__item';
        li.innerHTML =
          '<span class="maps-legend__swatch" style="--swatch: var(--maps-choro-' +
          i + ')"></span>' +
          '<span class="maps-legend__tick">' +
          esc(labels && labels[i - 1] !== undefined ? labels[i - 1]
              : (i <= steps.length ? '< ' + steps[i - 1] : '≥ ' + steps[steps.length - 1])) +
          '</span>';
        box.appendChild(li);
      }
      return;
    }

    /* Otherwise one toggle per layer group, which is the only thing on a
       map a reader actually wants to switch off. */
    groups.forEach(function (entry, i) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'maps-legend__item';
      b.setAttribute('aria-pressed', hidden[i] ? 'false' : 'true');
      b.innerHTML = '<span class="maps-legend__swatch" style="--swatch: var(--maps-series-' +
                    ((i % 8) + 1) + ')"></span>' + esc(entry.name);
      on(b, 'click', function () { toggle(i); });
      li.appendChild(b);
      box.appendChild(li);
    });
  }

  /* Rewriting the whole list on every toggle throws keyboard focus to the
     body, so the state is patched in place instead. */
  function syncLegend() {
    var box = legendBox();
    if (!box) return;
    toArrayOrEmpty(box.querySelectorAll('.maps-legend__item')).forEach(function (b, i) {
      if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', hidden[i] ? 'false' : 'true');
    });
  }

  function toggle(index, want) {
    var entry = groups[index];
    if (!entry) return api;
    var next = want === undefined ? !hidden[index] : !want;
    hidden[index] = next;
    if (next) map.removeLayer(entry.layer);
    else entry.layer.addTo(map);
    syncLegend();
    emit(root, 'maps:update', { maps: api, group: entry.name, shown: !next });
    return api;
  }

  /* ---- the places list ----------------------------------------------------- */

  /* A map is one picture to a screen reader, and "map of six warehouses" is
     not the six warehouses. The same argument as the Charts data table: a
     few hundred bytes of DOM is the difference between the places being
     readable and being decoration. */
  function writeList() {
    if (!opts.list) return;
    if (!listBox) {
      listBox = document.createElement('div');
      listBox.className = 'sr-only';
      frame.parentNode.insertBefore(listBox, frame.nextSibling);
    }

    if (!markers.length) { listBox.innerHTML = ''; return; }

    var title = root.querySelector('.maps-title');
    var rows = markers.map(function (m) {
      var line = m.title || (m.lat.toFixed(4) + ', ' + m.lng.toFixed(4));
      if (m.text) line += ' — ' + m.text;
      if (m.title) line += ' (' + m.lat.toFixed(4) + ', ' + m.lng.toFixed(4) + ')';
      return '<li>' + esc(line) + '</li>';
    }).join('');

    listBox.innerHTML =
      '<p>' + esc((title ? title.textContent.trim() + ': ' : '') +
                  markers.length + (markers.length === 1 ? ' place' : ' places') +
                  ' on this map.') + '</p><ul>' + rows + '</ul>';
  }

  /* ---- loading ------------------------------------------------------------- */

  /* "Failed to fetch" is all a browser says when a page opened from disk
     tries to read a file, and it tells the reader nothing they can act on.
     A file:// page has an opaque origin and fetch may not cross it; the fix
     is a local server, not anything in the markup. So the state says so. */
  function why(err) {
    var said = (err && err.message) ? String(err.message) : 'The request failed.';
    if (window.location && window.location.protocol === 'file:') {
      return said + ' — a browser will not let a page opened from disk ' +
             'read another file with fetch. Serve the folder over http ' +
             'and it will load.';
    }
    return said;
  }

  function load(url) {
    url = url || opts.url;
    if (!url) return api;

    if (request && request.abort) request.abort();
    var ctrl = window.AbortController ? new AbortController() : null;
    request = ctrl;

    setBusy(true);
    setEmpty(false);

    window.fetch(url, ctrl ? { signal: ctrl.signal } : undefined)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        request = null;
        setBusy(false);
        index(data);
        draw();
        emit(root, 'maps:ready', { maps: api, map: map });
        if (typeof opts.onReady === 'function') opts.onReady(api.data(), api);
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return;
        request = null;
        fail(why(err));
      });
    return api;
  }

  function index(data) {
    take(data);
    byId = {};
    markers.forEach(function (m) { byId[m.id] = m; });
  }

  /* ---- the public instance --------------------------------------------- */

  api = {
    el: root,
    id: id,
    get map() { return map; },

    data: function () {
      return { markers: markers.slice(), shapes: shapes.slice(), geojson: geo };
    },

    setData: function (data) {
      index(data);
      draw();
      emit(root, 'maps:update', { maps: api, from: 'setData' });
      return api;
    },

    add: function (marker) {
      var made = normMarkers([marker]);
      if (!made.length) return null;
      markers.push(made[0]);
      byId[made[0].id] = made[0];
      draw();
      emit(root, 'maps:update', { maps: api, from: 'add', item: made[0] });
      return made[0].id;
    },

    move: function (markerId, lat, lng) {
      var rec = byId[String(markerId)];
      if (!rec) return api;
      rec.lat = numOr(lat, rec.lat);
      rec.lng = numOr(lng, rec.lng);
      if (rec.layer && rec.layer.setLatLng && !opts.cluster) {
        rec.layer.setLatLng([rec.lat, rec.lng]);   /* cheap: no rebuild */
        writeList();
      } else {
        draw();
      }
      emit(root, 'maps:update', { maps: api, from: 'move', item: rec });
      return api;
    },

    remove: function (markerId) {
      var key = String(markerId);
      if (!byId[key]) return api;
      markers = markers.filter(function (m) { return m.id !== key; });
      delete byId[key];
      draw();
      emit(root, 'maps:update', { maps: api, from: 'remove', id: key });
      return api;
    },

    find: function (markerId) { return byId[String(markerId)] || null; },

    fitTo: fitTo,

    flyTo: function (lat, lng, zoom) {
      var z = numOr(zoom, map.getZoom());
      if (animate) map.flyTo([numOr(lat, 0), numOr(lng, 0)], z);
      else map.setView([numOr(lat, 0), numOr(lng, 0)], z, { animate: false });
      return api;
    },

    open: function (markerId) {
      var rec = byId[String(markerId)];
      if (rec && rec.layer && rec.layer.openPopup) rec.layer.openPopup();
      return api;
    },

    close: function () { map.closePopup(); return api; },

    toggle: toggle,
    load: load,
    locate: function () { return locate(null); },
    fullscreen: fullscreen,
    reset: reset,

    busy: function (on_) { setBusy(on_ !== false); return api; },
    empty: function (on_, title, hint) { setEmpty(on_ !== false, title, hint); return api; },

    invalidate: function () {
      if (map) map.invalidateSize({ animate: false });
      return api;
    },

    refresh: function () { draw(); return api; },

    destroy: function () {
      if (request && request.abort) request.abort();
      if (ro) { ro.disconnect(); ro = null; }
      clearTimeout(gestureTimer);
      clearTimeout(fullTimer);
      grat = null;
      bound.forEach(function (b) { b[0].removeEventListener(b[1], b[2], b[3]); });
      bound = [];
      if (map) { map.remove(); map = null; }
      if (listBox && listBox.parentNode) listBox.parentNode.removeChild(listBox);
      if (gesture && gesture.parentNode) gesture.parentNode.removeChild(gesture);
      setBusy(false);
      setEmpty(false);
      groups = [];
      byElement.delete(root);
      return null;
    }
  };

  byElement.set(root, api);

  /* ---- go ----------------------------------------------------------------- */

  build();
  buildControls();

  /* A map inside a tab, an accordion or a modal is built at zero size and
     stays grey until something tells Leaflet to look again. This is that
     something, and it covers window resizes and fullscreen at the same
     time — which is why there is no resize listener anywhere else here. */
  if (window.ResizeObserver) {
    var lastWidth = frame.clientWidth;
    ro = new ResizeObserver(function () {
      if (!map) return;
      map.invalidateSize({ animate: false });
      /* Built inside a closed tab or accordion, the first fit had a frame of
         zero to fit against. This is the moment it gets a real one, and the
         only moment a view is re-fitted behind the reader’s back. */
      var w = frame.clientWidth;
      if (lastWidth === 0 && w > 0 &&
          (opts.centre === null || opts.zoom === null)) {
        fitTo('all', false);
        home = { centre: map.getCenter(), zoom: map.getZoom() };
      }
      lastWidth = w;
    });
    ro.observe(frame);
  } else {
    on(window, 'resize', function () {
      if (map) map.invalidateSize({ animate: false });
    });
  }

  on(document, 'fullscreenchange', function () {
    full = document.fullscreenElement === frame;
    if (!full) frame.classList.remove('is-full');
    if (map) map.invalidateSize({ animate: false });
  });

  if (opts.url) {
    load(opts.url);
  } else {
    index(opts.markers || opts.shapes || opts.geojson
      ? { markers: opts.markers, shapes: opts.shapes, geojson: opts.geojson }
      : (fromMarkup() || {}));
    draw();
    emit(root, 'maps:ready', { maps: api, map: map });
    if (typeof opts.onReady === 'function') opts.onReady(api.data(), api);
  }

  return api;
}

/* ======================================================================= *
   Attributes to options
   ======================================================================= */

function readAttributes(el) {
  var out = {};

  if (el.hasAttribute('data-maps-tiles'))       out.tiles = el.getAttribute('data-maps-tiles');
  if (el.hasAttribute('data-maps-attribution')) out.attribution = el.getAttribute('data-maps-attribution');
  if (el.hasAttribute('data-maps-prefix'))      out.prefix = el.getAttribute('data-maps-prefix');
  if (el.hasAttribute('data-maps-url'))         out.url = el.getAttribute('data-maps-url');
  if (el.hasAttribute('data-maps-height'))      out.height = el.getAttribute('data-maps-height');
  if (el.hasAttribute('data-maps-pin'))         out.pin = el.getAttribute('data-maps-pin');
  if (el.hasAttribute('data-maps-scroll'))      out.scroll = el.getAttribute('data-maps-scroll');
  if (el.hasAttribute('data-maps-empty'))       out.emptyText = el.getAttribute('data-maps-empty');
  if (el.hasAttribute('data-maps-hint'))        out.emptyHint = el.getAttribute('data-maps-hint');

  if (el.hasAttribute('data-maps-zoom'))     out.zoom = numOr(el.getAttribute('data-maps-zoom'), null);
  if (el.hasAttribute('data-maps-min-zoom')) out.minZoom = numOr(el.getAttribute('data-maps-min-zoom'), 2);
  if (el.hasAttribute('data-maps-max-zoom')) out.maxZoom = numOr(el.getAttribute('data-maps-max-zoom'), 19);
  if (el.hasAttribute('data-maps-padding'))  out.padding = numOr(el.getAttribute('data-maps-padding'), 28);
  if (el.hasAttribute('data-maps-cluster-radius')) {
    out.clusterRadius = numOr(el.getAttribute('data-maps-cluster-radius'), 48);
  }

  /* "51.5074, -0.1278" is how a person writes a coordinate pair. */
  if (el.hasAttribute('data-maps-centre') || el.hasAttribute('data-maps-center')) {
    var raw = el.getAttribute('data-maps-centre') || el.getAttribute('data-maps-center');
    var parts = String(raw).split(/[\s,]+/).filter(Boolean);
    if (parts.length >= 2) out.centre = [numOr(parts[0], 0), numOr(parts[1], 0)];
  }

  if (el.hasAttribute('data-maps-controls')) {
    var c = el.getAttribute('data-maps-controls');
    out.controls = c ? c.split(/[\s,]+/).filter(Boolean) : [];
  }

  if (el.hasAttribute('data-maps-legend')) {
    var lg = el.getAttribute('data-maps-legend');
    out.legend = (lg === 'false' || lg === 'no' || lg === '0') ? false
               : (lg === 'scale' ? 'scale' : true);
  }

  /* data-maps-choropleth="density | 10, 50, 200, 800" — the property on the
     left of the pipe, the bin edges on the right. */
  if (el.hasAttribute('data-maps-choropleth')) {
    var spec = String(el.getAttribute('data-maps-choropleth')).split('|');
    var prop = (spec[0] || '').trim();
    var steps = (spec[1] || '').split(/[\s,]+/).filter(Boolean)
                  .map(function (s) { return numOr(s, 0); });
    if (prop) {
      out.choropleth = {
        property: prop,
        steps: steps,
        title: el.getAttribute('data-maps-choropleth-title') || prop
      };
    }
  }

  if (el.hasAttribute('data-maps-cluster')) out.cluster = flag(el, 'data-maps-cluster', false);
  if (el.hasAttribute('data-maps-popup'))   out.popup   = flag(el, 'data-maps-popup', true);
  if (el.hasAttribute('data-maps-tooltip')) out.tooltip = flag(el, 'data-maps-tooltip', true);
  if (el.hasAttribute('data-maps-labels'))  out.labels  = flag(el, 'data-maps-labels', false);
  if (el.hasAttribute('data-maps-scale'))   out.scale   = flag(el, 'data-maps-scale', false);
  if (el.hasAttribute('data-maps-drag'))    out.drag    = flag(el, 'data-maps-drag', true);
  if (el.hasAttribute('data-maps-list'))    out.list    = flag(el, 'data-maps-list', true);

  return out;
}

/* ======================================================================= *
   The global
   ======================================================================= */

function Maps(options) {
  var started = [];
  function run() {
    toArrayOrEmpty(document.querySelectorAll('[data-maps]')).forEach(function (el) {
      var made = create(el, options);
      if (made) started.push(made);
    });
  }
  onReady(run);
  return started;
}

function get(el) { return el ? (byElement.get(el) || null) : null; }

Maps.create = create;
Maps.get = get;
Maps.defaults = DEFAULTS;
Maps.pins = PINS;
Maps.tiles = TILES;

export { Maps, create, get };
export default Maps;
