# Floating UI, vendored

`floating-ui.core.umd.min.js` and `floating-ui.dom.umd.min.js`, copied verbatim
from [`@floating-ui/dom`](https://floating-ui.com/) **1.8.0**. 22.6 KB together,
8.8 KB over the wire gzipped.

They are committed rather than loaded from a CDN because the pages in this kit
are standalone files that get copied into real projects, and a dashboard behind
a company firewall, or one opened from disk, has to position its tooltips
correctly. A CDN tag would leave those pages drawing every floating element at
the top-left corner of the screen.

## What uses it

Only `_base/_anchor/anchor.js`. Nothing else in the kit touches the Floating UI
API, so the dependency begins and ends in one file — see the comment at the top
of that file for why it exists at all. `tooltip.js`, `pop.js` and
`dropdown.js` go through `Anchor`, and all three keep a plain-CSS placement
that is correct in the common case, so a page that forgets these two scripts is
misplaced, never broken.

## Load order matters

`core` first. It defines `window.FloatingUICore`, which the `dom` bundle reads
on execution; the other way round, `dom` throws and `window.FloatingUIDOM` is
never defined.

```html
<script src="../seadragonui/vendor/floating-ui/floating-ui.core.umd.min.js"></script>
<script src="../seadragonui/vendor/floating-ui/floating-ui.dom.umd.min.js"></script>
<script src="../seadragonui/_base/_anchor/anchor.js"></script>
```

## Refreshing them

`@floating-ui/dom` is a devDependency for exactly this reason — npm is how the
files get here, not how they get served:

```
npm install --save-dev @floating-ui/dom@<version>
npm run ui:vendor
```

The npm tarball and the jsDelivr copy of 1.8.0 are byte-identical (verified by
sha256), so either source gives the same file.

## The license

MIT, Floating UI contributors, in `LICENSE` beside the bundles. It is a separate
file because the minified builds carry no notice of their own: concatenate them
into something else and the attribution is simply gone, so copy the three files
together or keep the notice yourself.
