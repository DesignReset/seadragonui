# flatpickr, vendored

`flatpickr.js` and `flatpickr.css`, copied verbatim from
[flatpickr](https://flatpickr.js.org/) **4.6.13** — the package's own `main`
and `style` entries. 121.3 KB and 18.7 KB; 23.6 KB and 3.1 KB over the wire
gzipped.

`monthSelect.js` (13.3 KB) and `weekSelect.js` (3.8 KB) are two of flatpickr's
optional plugins, from the same package. `rangePlugin.js` (8.3 KB) is a third,
vendored but not used by anything the kit ships — see below.

flatpickr is MIT; see `LICENSE`. For a kit that is copied into other people's
projects this is the whole story: no licence key, no seat count, no revenue
test.

They are committed rather than loaded from a CDN for the same reason Floating
UI is — see `../floating-ui/README.md`.

## What uses it

Only `datepicker/datepicker.js`. Nothing else in the kit touches the flatpickr
API, so the dependency begins and ends in one file.

There is no graceful fallback: a `[data-datepicker]` with no flatpickr is a
plain text input. `datepicker.js` says so out loud — it throws an error naming
the missing script — rather than failing quietly.

## Load order matters

`flatpickr.js` first. Both plugins extend `window.flatpickr` on execution, so
the other way round they throw. `datepicker.js` reads the globals when it
initialises a picker, not when it loads, so its own tag may come in any order
after `flatpickr.js`.

```html
<link rel="stylesheet" href="../seadragonui/field/field.css">
<link rel="stylesheet" href="../seadragonui/vendor/flatpickr/flatpickr.css">
<link rel="stylesheet" href="../seadragonui/datepicker/datepicker.css">

<script src="../seadragonui/vendor/flatpickr/flatpickr.js"></script>
<script src="../seadragonui/vendor/flatpickr/monthSelect.js"></script>
<script src="../seadragonui/vendor/flatpickr/weekSelect.js"></script>
<script src="../seadragonui/datepicker/datepicker.js"></script>
```

`datepicker.css` must come after `flatpickr.css`: it overrides flatpickr's own
theme with the kit's tokens, and the two are unlayered, so the later file
wins. `field.css` is needed too — the picker is an ordinary kit field with a
calendar attached, and `.field`, `.field-label` and `.input` all live there.

Both plugins are optional. Leave their two tags out and every picker still
draws; only `data-datepicker-mode="month"` and `"week"` fall back to an
ordinary calendar, each with one `console.warn` naming the missing file.

## The globals

| File | Registers |
| --- | --- |
| `flatpickr.js` | `window.flatpickr` |
| `monthSelect.js` | `window.monthSelectPlugin` |
| `weekSelect.js` | `window.weekSelect` |
| `rangePlugin.js` | `window.rangePlugin` |

## There are no images, and nothing to override for them

Unlike Leaflet, flatpickr ships no binary assets at all — not one `url()` in
the stylesheet. The arrows are inline SVG, which `datepicker.js` replaces with
the kit's own via the `prevArrow` / `nextArrow` options so they match every
other chevron in the kit.

What `flatpickr.css` does carry is **eighteen hard-coded colours** —
`#e6e6e6` for every border, `#569ff7` for the selection, `rgba(0,0,0,.9)` for
the month header, and so on. None has heard of `--surface` or `.dark`.
`datepicker.css` replaces all eighteen; that is most of what the file is for.

## What is deliberately not here

- **`themes/`.** Eight alternative stylesheets — `dark.css`, `material_blue.css`
  and the rest — each a *replacement* for `flatpickr.css`, each with its own
  hard-coded palette. The kit has one theme, in tokens, that follows `.dark`
  on its own. Using any of these would mean fighting a second set of colours.
- **`monthSelect/style.css`.** Strip its `#393939` and `#eee`, which
  `datepicker.css` overrides anyway, and its
  `.flatpickr-monthSelect-theme-dark` block, which the kit does not use
  because `.dark` already reaches the panel, and all that is left is "wrap the
  months three to a row". That is four lines of grid in `datepicker.css`. Same
  call the kit made on `MarkerCluster.Default.css`.
- **`l10n/`.** 67 locale files. English is built into `flatpickr.js`, and
  `datepicker.js` exposes the one locale setting most projects actually change
  — `data-datepicker-first-day`, which defaults to Monday rather than
  flatpickr's Sunday. A project that needs German month names should vendor
  `l10n/de.js` itself and pass `locale` through `Datepicker.create`.
- **`ie.css`.** Two rules for a browser this kit does not support.
- **`esm/`, `types/`, `utils/`.** Build-time artefacts for bundler projects.
  This kit has no bundler.
- **The other plugins** — `confirmDate`, `minMaxTime`, `scrollPlugin`,
  `labelPlugin`, `momentPlugin`. All fine, none needed by anything the kit
  ships, and each is another file in everyone's project.

### `rangePlugin.js` is here but unused

It spreads one range across **two separate inputs**, which core range mode
does not do — core puts both ends in one field. Nothing the kit ships uses it,
so no page loads it, but it is vendored because a two-field range is a
reasonable thing to want and the alternative is sending people back to npm for
8 KB. Load it yourself and pass it through:

```js
Datepicker.create(el, {
  mode: 'range',
  options: { plugins: [rangePlugin({ input: '#end-date' })] }
});
```

## Refreshing it

A devDependency for exactly this reason — npm is how the files get here, not
how they get served:

```
npm install --save-dev flatpickr@<version>
npm run ui:vendor
```

`ui:vendor` copies Floating UI, Chart.js, Leaflet and these four out of
`node_modules/` and into `vendor/`. Re-run it after any bump, and re-read the
sizes above.

The copy step also drops each file's trailing `//# sourceMappingURL` comment,
because the `.map` files are not vendored and a dangling reference puts a 404
in everyone's devtools.

flatpickr has been quiet since 4.6.13 (2022). It is feature-complete rather
than abandoned — the issue tracker is active and there is no 5.x line — but if
that changes, the whole surface the kit depends on is the config object and
the six hooks `datepicker.js` uses, which is a small thing to port.
