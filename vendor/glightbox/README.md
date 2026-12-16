# GLightbox, vendored

`glightbox.js` and `glightbox.css`, copied verbatim from
[GLightbox](https://biati-digital.github.io/glightbox/) **3.3.1** — the
package's `dist/js/glightbox.js` and `dist/css/glightbox.css`. 107.0 KB and
17.0 KB on disk; 20.6 KB and 2.8 KB over the wire gzipped.

The unminified builds, like every other vendored file here, so the source is
readable when something misbehaves — and with this library something does, see
below.

MIT; see `LICENSE`.

Committed rather than loaded from a CDN for the same reason Floating UI is —
see `../floating-ui/README.md`.

## What uses it

Only `lightbox/lightbox.js`. Nothing else in the kit touches the GLightbox
API, so the dependency begins and ends in one file.

A `[data-lightbox]` with no GLightbox gets one `console.warn` naming the
missing script and is left alone, rather than failing quietly.

## Load order matters

```html
<link rel="stylesheet" href="../seadragonui/vendor/glightbox/glightbox.css">
<link rel="stylesheet" href="../seadragonui/lightbox/lightbox.css">

<script src="../seadragonui/vendor/glightbox/glightbox.js"></script>
<script src="../seadragonui/lightbox/lightbox.js"></script>
<script>Lightbox();</script>
```

`glightbox.css` then `lightbox.css`, because the second overrides the first.
`lightbox.js` reads the global when it builds a gallery, not when it loads, so
its own tag may come in any order after `glightbox.js`.

## Unlike FullCalendar, this one is overridden the ordinary way

GLightbox's class names are hand-written and stable — `.goverlay`, `.gslide`,
`.gbtn`, `.gslide-description` — so `lightbox/lightbox.css` dresses it by
writing rules that beat its own, the same as Leaflet and flatpickr. There is
no palette of custom properties to define, because the library has none.

**Those overrides are unlayered, and must stay that way.** `@layer components`
loses to unlayered CSS whatever the specificity, and `glightbox.css` is
unlayered. A `.goverlay` rule written inside the layer is beaten by the
vendor's own. The kit's own grid helpers — `.lightbox-grid`,
`.lightbox-item` — are in the layer, because they are the kit's.

## Two bugs in 3.3.1 that `lightbox.css` works around

Both look like faults in the kit's component and neither is. Both reproduce
with `lightbox.css` removed.

**Ghost arrows on a gallery of one.** A single-slide gallery hides its arrows
with `opacity: .1` rather than hiding them. Against GLightbox's own near-black
scrim that is invisible; against this kit's paler button fill it is a pair of
faint grey ghosts that can still be clicked. `.glightbox-button-hidden` is
taken to `opacity: 0` and `pointer-events: none`.

**Captioned iframe and inline slides collapsing to two pixels.**
`.ginner-container` is a 100vh flex column with no `flex` set on its children,
so a caption panel takes the whole column and the content gets what is left.
Image slides escape it; `external` and `inline` do not. The fix is three
declarations telling the column which child flexes:

```css
.ginner-container > .gslide-description { flex: 0 0 auto; }
.ginner-container > .gslide-external,
.ginner-container > .gslide-inline     { flex: 1 1 auto; min-height: 0; height: auto; }
```

## Video is deliberately never reached

This is the one thing to know before changing anything in `lightbox.js`.

GLightbox types any YouTube, Vimeo or `.mp4` URL as `video`, and a `video`
slide fetches the **Plyr** player — script *and* stylesheet — from
`cdn.plyr.io` at the moment it opens. That is a third-party request this kit
will not make: the premise is that a page works from disk.

So `lightbox.js` rewrites video triggers before GLightbox sees them — YouTube
and Vimeo to a provider embed as an `external` slide, a self-hosted file to a
hidden `<video controls>` shown as an `inline` slide. Nothing is typed
`video`, so the Plyr code path is never entered.

Plyr is not vendored either: 130 KB to restyle a play button, on top of the
107 KB already here. A project that wants it can force `type: video` through
the escape hatch and point `plyr.js` / `plyr.css` at copies of its own — at
which point the CDN default applies again unless those paths are set, which is
that project's call to make and not this kit's.

## What is deliberately not here

- **`glightbox.min.js` / `glightbox.min.css`.** Same call as every other
  vendored library: the readable build is committed, and minifying is the
  consuming project's build step.
- **`dist/js/glightbox.es.js`, `.common.js`, `.module.js`.** Module builds for
  bundler projects. This kit has no bundler; `glightbox.js` is the UMD build
  and defines `window.GLightbox`.
- **`dist/css/plyr.css` and the Plyr runtime.** See above.

## Refreshing it

A devDependency for exactly this reason — npm is how the files get here, not
how they get served:

```
npm install --save-dev glightbox@<version>
npm run ui:vendor
```

`ui:vendor` copies Floating UI, Chart.js, Leaflet, flatpickr, FullCalendar and
these two out of `node_modules/` and into `vendor/`. Re-run it after any bump,
and re-read the sizes above.

The copy step also drops each file's trailing `//# sourceMappingURL` comment,
because the `.map` files are not vendored and a dangling reference puts a 404
in everyone's devtools. Neither GLightbox file carries one today; the step is
harmless if that changes.

**Check the two workarounds after a bump.** They are patches for bugs, so the
good outcome is that they become unnecessary — but a rewritten
`.ginner-container` could also make the second one actively wrong. The check
is to open `html/components/lightbox.html`, with `lightbox.css` disabled and
then enabled, and look at the single-image gallery and the captioned iframe.
