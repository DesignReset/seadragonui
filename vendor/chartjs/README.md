# Chart.js, vendored

`chart.umd.js`, copied verbatim from [Chart.js](https://www.chartjs.org/)
**4.6.2**. 207.6 KB, 70.2 KB over the wire gzipped. It arrives minified under
that name — `dist/chart.umd.min.js` in the package is the same bytes, and the
docs all say `chart.umd.js`, so that is the name kept here.

`chartjs-plugin-zoom.min.js`, from
[chartjs-plugin-zoom](https://www.chartjs.org/chartjs-plugin-zoom/) **3.0.2**.
21.1 KB, 7.4 KB gzipped, and no dependencies of its own — version 2 dropped
Hammer.js for native pointer events.

Both are MIT; see `LICENSE`, which carries both notices. That matters for a kit
that is copied into other people's projects: nothing here needs a licence key,
a seat count or a revenue test.

They are committed rather than loaded from a CDN for the same reason Floating
UI is — see `../floating-ui/README.md`. A dashboard behind a company firewall,
or a page opened from disk, has to draw its charts.

## What uses it

Only `charts/charts.js`. Nothing else in the kit touches the Chart.js API, so the
dependency begins and ends in one file.

Unlike Floating UI, there is no graceful fallback: a canvas with no Chart.js is
an empty box. `charts.js` says so out loud rather than failing quietly — it
writes a `console.warn` and puts its empty state in the frame, so a page that
forgot the script tag tells you which script it forgot.

## Load order matters

`chart.umd.js` first. It defines `window.Chart`, which the zoom plugin
registers itself against on execution; the other way round, the plugin throws.
`charts.js` reads `window.Chart` when it initialises a chart, not when it loads,
so its own tag may come in any order after those two.

```html
<script src="../seadragonui/vendor/chartjs/chart.umd.js"></script>
<script src="../seadragonui/vendor/chartjs/chartjs-plugin-zoom.min.js"></script>
<script src="../seadragonui/charts/charts.js"></script>
```

The zoom plugin is optional. Leave its tag out and every chart still draws;
only `data-charts-zoom` stops doing anything, and `charts.js` warns once on the
charts that asked for it.

## Refreshing them

Both are devDependencies for exactly this reason — npm is how the files get
here, not how they get served:

```
npm install --save-dev chart.js@<version> chartjs-plugin-zoom@<version>
npm run ui:vendor
```

`ui:vendor` copies Floating UI and these two out of `node_modules/` and into
`vendor/`. Re-run it after any bump, and re-read the sizes above.

## What is deliberately not here

- **No date adapter.** Chart.js leaves `time` scales to Luxon, date-fns or
  Moment through an adapter package. The kit's charts use category axes with
  pre-formatted labels, which need none of that; a project that wants real time
  scales adds its adapter and its tag, and `charts.js` passes `scales` straight
  through.
- **No annotation or datalabels plugin.** Both are good, neither is needed by
  anything the kit ships, and each is another file in everyone's project.

The copy step also drops each file's trailing `//# sourceMappingURL`
comment, because the `.map` files are not vendored and a dangling
reference puts a 404 in everyone's devtools.
