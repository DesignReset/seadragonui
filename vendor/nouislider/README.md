# noUiSlider, vendored

`nouislider.js` and `nouislider.css`, copied verbatim from
[noUiSlider](https://refreshless.com/nouislider/) **15.8.1** — the package's
`dist/nouislider.js` and `dist/nouislider.css`. 103.9 KB and 5.6 KB on disk;
23.8 KB and 1.5 KB over the wire gzipped.

MIT; see `LICENSE`.

Committed rather than loaded from a CDN for the same reason Floating UI is —
see `../floating-ui/README.md`.

## The stylesheet is required, and that is unusual here

Every other third-party component in this kit either skips the vendor
stylesheet entirely or keeps it only for structure. `MarkerCluster.Default.css`
is dropped, flatpickr's `monthSelect/style.css` is dropped, and neither of
Dropzone's two is vendored at all. **Do not do that to this one.**

`nouislider.css` is about 90 rules and the first forty-odd are not decoration.
They are what makes a slider a slider:

| Rule group | Does |
| --- | --- |
| `.noUi-target`, `.noUi-base`, `.noUi-origin` | The absolutely positioned stack the handles live in |
| `.noUi-origin` transforms | How a handle is *moved* along the track |
| `.noUi-horizontal`, `.noUi-vertical` | Which axis a slider runs on |
| `[dir=rtl]`, `.noUi-txt-dir-rtl` | Direction handling |
| `touch-action`, `user-select`, `-webkit-tap-highlight-color` | Stops a drag from selecting the page or flashing a tap highlight |
| `.noUi-state-drag *` | Suppresses transitions mid-drag so the handle tracks the pointer |

Remove the file and the handles stack in the top-left corner and never move.

`rangeslider/rangeslider.css` therefore **overrides** rather than replaces:
flat rail, no borders or shadows, kit colours, a round thumb in place of the
vendor's 34×28 white rectangle with three grey stripes, and tokens for the
rest.

### Which forces the layer split

Tailwind's `@layer components` loses to unlayered CSS, and this vendor
stylesheet is unlayered. So `rangeslider.css` is in two halves: the kit's own
`.rangeslider-*` classes inside the layer, where a utility on the same element
still beats them, and every `.noUi-*` override outside it, where it can beat
the vendor. A `.noUi-handle` rule written inside the layer looks correct and
does nothing. `lightbox.css` is split the same way; `dropzone.css` is not,
because no Dropzone stylesheet is loaded and there is nothing unlayered to
lose to.

## wNumb is not vendored

noUiSlider's documentation reaches for wNumb — a separate ~4 KB library by the
same author — to format numbers. `rangeslider/rangeslider.js` builds its own
`{ to, from }` from four options (`decimals`, `prefix`, `suffix`, `thousand`)
in about fifteen lines instead, so the kit does not grow a dependency for a
currency symbol.

Anything beyond those four is a `format` object passed through the component's
escape hatch. wNumb produces exactly such an object, so vendoring it later is a
drop-in and changes nothing here.

**A custom `format` needs `from`, not just `to`.** noUiSlider round-trips
values through `format.from` whenever one is set as a string, so a formatter
that cannot read its own output silently clamps every value to the minimum.

## What uses it

Only `rangeslider/rangeslider.js`. Nothing else in the kit touches the
noUiSlider API, so the dependency begins and ends in one file.

A `[data-rangeslider]` with no noUiSlider gets one `console.warn` naming the
missing script and is left alone, rather than failing quietly.

## Load order matters

```html
<link rel="stylesheet" href="../seadragonui/vendor/nouislider/nouislider.css">
<link rel="stylesheet" href="../seadragonui/rangeslider/rangeslider.css">

<script src="../seadragonui/vendor/nouislider/nouislider.js"></script>
<script src="../seadragonui/rangeslider/rangeslider.js"></script>
<script>RangeSlider();</script>
```

The stylesheets must be in that order — the overrides lose if they come first.
`rangeslider.js` reads `window.noUiSlider` when it builds a slider, not when it
loads, so its own tag may come in any order after the library's, but this is
the order to copy.

### The two globals

`window.noUiSlider` is the library. `window.RangeSlider` is the kit's wrapper.
`RangeSlider.library` returns the same object as `window.noUiSlider`, and
`someInstance.slider` is the noUiSlider instance with nothing wrapped or
hidden.

The wrapper could not be called `Slider`, which the kit's own native-input
component already owns, and `NoUiSlider` would differ from the library's own
global by a single capital letter — a typo that fails at a distance from its
cause. Along with `DropzoneField`, this is one of two components here whose
global is not simply its own name.

## Things worth knowing before changing the component

**`connect: true` on a one-handle slider paints nothing.** It means "join every
pair of adjacent handles", and one handle has no pair. A single-handle slider
that wants a filled lower track needs `connect: 'lower'`. The component picks
by handle count so authors do not meet this.

**`update` is a per-handle event.** `set([35, 65])` fires it twice, each firing
carrying the whole, already-final value array. The component drops a firing
whose values match the one before it.

**`get(true)` returns raw floating-point arithmetic.** Handles are stored as a
percentage of the track, so a step-1 slider on 17 reports `17.000000000000004`.
`get()` hides it because the format function rounds. The component rounds every
value it hands out to twelve significant digits.

**`disable()` also strips `tabindex` from the handles**, and `enable()` puts it
back — including on a slider built with `keyboardSupport: false`, which never
had one. Setting the `disabled` attribute by hand greys the slider out while
leaving its handles in the tab order, doing nothing when focused.

## Refreshing it

A devDependency for exactly this reason — npm is how the files get here, not
how they get served:

```
npm install --save-dev nouislider@<version>
npm run ui:vendor
```

`ui:vendor` copies Floating UI, Chart.js, Leaflet, flatpickr, FullCalendar,
GLightbox, Dropzone and this one out of `node_modules/` and into `vendor/`.
Re-run it after any bump, and re-read the sizes above.

The copy step also drops the trailing `//# sourceMappingURL` comment, because
the `.map` files are not vendored and a dangling reference puts a 404 in
everyone's devtools.

**Check three things after a bump.** That the handle arithmetic in
`rangeslider.css` still lines up — the overrides hard-code
`right: calc(var(--rangeslider-thumb) / -2)` and a matching `top`, which is how
a round thumb gets centred on a 4px rail, and a change to the vendor's own
handle box would throw it off. That a two-handle slider still enforces `margin`
while dragging. And that `dist/nouislider.js` still ends by assigning
`window.noUiSlider`, since a change of build tooling is what would quietly turn
it into another module format.
