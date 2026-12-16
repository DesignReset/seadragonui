# Leaflet, vendored

`leaflet.js` and `leaflet.css`, copied verbatim from
[Leaflet](https://leafletjs.com/) **1.9.4**. 144.1 KB and 14.5 KB; 41.6 KB and
3.4 KB over the wire gzipped.

`leaflet.markercluster.js` and `MarkerCluster.css`, from
[Leaflet.markercluster](https://github.com/Leaflet/Leaflet.markercluster)
**1.5.3**. 33.3 KB and 0.9 KB; 8.5 KB and 0.2 KB gzipped.

Leaflet is BSD-2-Clause and the cluster plugin is MIT; see `LICENSE`, which
carries both notices in full because both licences ask for exactly that. For a
kit that is copied into other people's projects this is the whole story:
nothing here needs a licence key, a seat count or a revenue test.

They are committed rather than loaded from a CDN for the same reason Floating
UI is — see `../floating-ui/README.md`.

## What uses it

Only `maps/maps.js`. Nothing else in the kit touches the Leaflet API, so the
dependency begins and ends in one file.

There is no graceful fallback: a map container with no Leaflet is an empty box.
`maps.js` says so out loud — a `console.warn` naming the missing script and its
error state in the frame — rather than failing quietly.

## Load order matters

`leaflet.js` first. The cluster plugin extends `window.L` on execution, so the
other way round it throws. `maps.js` reads `window.L` when it initialises a
map, not when it loads, so its own tag may come in any order after those two.

```html
<link rel="stylesheet" href="../seadragonui/vendor/leaflet/leaflet.css">
<link rel="stylesheet" href="../seadragonui/vendor/leaflet/MarkerCluster.css">
<link rel="stylesheet" href="../seadragonui/maps/maps.css">

<script src="../seadragonui/vendor/leaflet/leaflet.js"></script>
<script src="../seadragonui/vendor/leaflet/leaflet.markercluster.js"></script>
<script src="../seadragonui/maps/maps.js"></script>
```

`maps.css` must come after `leaflet.css`: it overrides Leaflet's own chrome
with the kit's tokens, and the two are unlayered, so the later file wins.

The cluster plugin is optional. Leave its two tags out and every map still
draws; only `data-maps-cluster` stops doing anything, and `maps.js` warns once
on the maps that asked for it.

## The images folder is deliberately not here

Leaflet's npm package ships five PNGs — `marker-icon.png`, `marker-icon-2x.png`,
`marker-shadow.png`, `layers.png`, `layers-2x.png`. None of them are vendored,
because this kit keeps no binary assets and because a raster pin cannot follow
a theme: it stays the same blue when `.dark` goes on.

So `maps.js` never instantiates `L.Icon.Default`. Every marker it makes is an
`L.divIcon` holding kit markup, coloured from `--maps-pin-*` tokens, and the
cluster bubbles are styled the same way. Nothing in the kit ever requests an
image, and `leaflet.css` is still the untouched original.

Three rules in `leaflet.css` do point at that folder, and `maps.css` overrides
all three so they can never fire:

| Rule | Points at | What `maps.css` does |
| --- | --- | --- |
| `.leaflet-default-icon-path` | `marker-icon.png` | Sets `background-image: none`. It is only read by Leaflet's `_detectIconPath` probe, which runs for `L.Icon.Default` — which the kit never builds. |
| `.leaflet-control-layers-toggle` | `layers.png` | Replaced with an inline SVG, used as a `mask` over `background-color: var(--maps-ink)` so the glyph follows the theme — a data URI cannot read `currentColor`. A layers control you add yourself still gets an icon. |
| `.leaflet-retina .leaflet-control-layers-toggle` | `layers-2x.png` | The same mask; an SVG needs no 2× variant. |

If you would rather have Leaflet's stock pins back, copy
`node_modules/leaflet/dist/images/` next to `leaflet.css` and the original
rules resolve again — but then set `data-maps-pin="none"` so `maps.js` stops
supplying its own icons, or you will get both.

## What else is deliberately not here

- **`MarkerCluster.Default.css`.** The cluster plugin's optional skin, and
  nothing but six hard-coded green, yellow and orange backgrounds. Those are
  the one thing in this kit that could not follow a theme, so the bubbles are
  styled in `maps.css` from `--maps-cluster-*` instead. `MarkerCluster.css`,
  which is here, is only the transitions that make spiderfy and zoom animate.
- **No tile provider bundled.** Tiles are images fetched from a server at run
  time; there is nothing to vendor. `maps.js` knows one provider by name
  (`data-maps-tiles="osm"`) and otherwise takes a URL template. See the Maps
  documentation page for why the default is no basemap at all.
- **No geocoder, draw or routing plugin.** All good, none needed by anything
  the kit ships, and each is another file in everyone's project.

## Refreshing them

Both are devDependencies for exactly this reason — npm is how the files get
here, not how they get served:

```
npm install --save-dev leaflet@<version> leaflet.markercluster@<version>
npm run ui:vendor
```

`ui:vendor` copies Floating UI, Chart.js and these four out of `node_modules/`
and into `vendor/`. Re-run it after any bump, and re-read the sizes above.

The copy step also drops each file's trailing `//# sourceMappingURL` comment,
because the `.map` files are not vendored and a dangling reference puts a 404
in everyone's devtools.

Leaflet 2.0 is in development and drops IE support, moves to ES modules and
renames parts of the API. This is 1.9.4, the current stable line; it is not a
drop-in upgrade and `maps.js` would need revisiting.
