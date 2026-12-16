# Dropzone, vendored

`dropzone.js`, copied verbatim from [Dropzone](https://www.dropzone.dev/)
**6.3.5** — the package's `dist/dropzone-min.js`. 37.1 KB on disk; 11.5 KB
over the wire gzipped.

MIT; see `LICENSE`.

Committed rather than loaded from a CDN for the same reason Floating UI is —
see `../floating-ui/README.md`.

## This is the minified build, and that breaks the kit's rule

Every other library here is committed unminified, so the source is readable
when something misbehaves. Dropzone 6 gives no such choice. The package ships
three builds and only one of them is a browser global:

| `dist/` file | Format | Usable in a `<script>` tag |
| --- | --- | --- |
| `dropzone.js` | CommonJS — opens with `Object.defineProperties(exports, …)` | No. `exports is not defined` |
| `dropzone.mjs` | ES module | Only with `type="module"`, which `file://` refuses |
| `dropzone-min.js` | IIFE, ends `window.Dropzone = c` | Yes |

So `dropzone-min.js` it is. The readable source is in
`node_modules/dropzone/src/*.ts` after `npm install`, and that is where to
read when something needs reading — it is TypeScript, and it is well
commented.

## No stylesheet is vendored

The package ships two. `dist/dropzone.css` (4.6 KB) paints a look of its own:
20px radii, black pill progress bars, a blur-on-hover thumbnail, a `#b10606`
error bubble. `dist/basic.css` (769 bytes) is bare structure. Neither is here.

Every rule in the first would have to be beaten. The second is smaller than
the comment block that would explain why it was kept. `dropzone/dropzone.css`
supplies the whole look instead, and `dropzone/dropzone.js` replaces
Dropzone's `previewTemplate` with markup built from the kit's class names —
keeping only the `data-dz-*` hooks the library writes into. Same call the kit
made on `MarkerCluster.Default.css` and `monthSelect/style.css`.

**That is what lets `dropzone.css` live entirely inside `@layer components`**,
which no other third-party component here manages. The layer loses to
unlayered CSS, so `lightbox.css` and `maps.css` must keep their vendor
overrides outside it. With no vendor stylesheet loaded there is nothing
unlayered to lose to. Add `dropzone.css` from the package to a page and that
stops being true immediately.

## What uses it

Only `dropzone/dropzone.js`. Nothing else in the kit touches the Dropzone API,
so the dependency begins and ends in one file.

A `[data-dropzone]` with no Dropzone gets one `console.warn` naming the
missing script and is left alone, rather than failing quietly.

## Load order matters

```html
<link rel="stylesheet" href="../seadragonui/dropzone/dropzone.css">

<script src="../seadragonui/vendor/dropzone/dropzone.js"></script>
<script src="../seadragonui/dropzone/dropzone.js"></script>
<script>DropzoneField();</script>
```

`dropzone.js` reads `window.Dropzone` when it builds a field, not when it
loads, so its own tag may come in any order after the library's — but this is
the order to copy.

### The two globals

`window.Dropzone` is the library's class. `window.DropzoneField` is the kit's
wrapper. The wrapper could not take the library's name without breaking every
example on dropzone.dev, silently, so it does not. `DropzoneField.library`
returns the same object as `window.Dropzone`.

This is the only component in the kit whose global is not named after it, and
it is the first thing to say to anyone reading the code.

## There is no `autoDiscover` in v6

Dropzone 5 attached itself to every `.dropzone` element on `DOMContentLoaded`
unless told not to, which meant every integration began by setting
`Dropzone.autoDiscover = false`. Version 6 removed it: a Dropzone exists only
where `new Dropzone(el, options)` was called. Nothing here has to opt out,
and old write-ups that say otherwise are about v5.

## Simulated uploads reach into three private methods

`dropzone/dropzone.js` can replace the transport so that a static page can
show progress, success and failure. It does that by overriding
`_uploadData` — the single place the library constructs its `XMLHttpRequest` —
and then driving two more underscore-prefixed methods,
`_updateFilesUploadProgress` and `_finishedUploading`.

All three are private and all three are fair game to change. **If a version
bump breaks the demo pages and nothing else, look there first.** The component
goes through `_finishedUploading` rather than the simpler `_finished` on
purpose: it is the method that advances to the next chunk, and the one that
routes a non-2xx status into `_handleUploadError`, where `retryChunks` lives.

The stand-in object has to answer `readyState`, `status`, `responseType`,
`responseText`, `getResponseHeader`, `getAllResponseHeaders` and `abort`. That
last pair is easy to miss: only `finishedChunkUpload` calls
`getAllResponseHeaders`, so a stand-in without it uploads a plain file
perfectly and then stalls a chunked one after its first chunk, with the
exception swallowed by the animation frame it was thrown in.

## Refreshing it

A devDependency for exactly this reason — npm is how the file gets here, not
how it gets served:

```
npm install --save-dev dropzone@<version>
npm run ui:vendor
```

`ui:vendor` copies Floating UI, Chart.js, Leaflet, flatpickr, FullCalendar,
GLightbox and this one out of `node_modules/` and into `vendor/`. Re-run it
after any bump, and re-read the size above.

The copy step also drops the trailing `//# sourceMappingURL` comment, because
`dropzone-min.js.map` is not vendored and a dangling reference puts a 404 in
everyone's devtools.

**Check two things after a bump.** That the simulated transport still
completes a chunked upload, which is what exercises all three private methods
at once; and that `dist/dropzone-min.js` still ends by assigning
`window.Dropzone`, since a change of build tooling is exactly what would
quietly turn it into another module format.
