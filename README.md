# seadragonui

UI components in plain JavaScript and CSS: modal, dropdown, tabs, datepicker, charts, kanban and more. They need no framework. Write the HTML, then call the component's function. Every component ships as an ES module, as CommonJS, and in one script-tag bundle. Hand-written TypeScript types are included.

## Install

```sh
npm i seadragonui
```

## Use it with a bundler

Import the styles once, then start the components you use:

```css
@import "seadragonui/style.css";
```

```js
import { Modal, Tabs } from 'seadragonui';
// or one component on its own: import { Modal } from 'seadragonui/modal';

Modal();   // starts every [data-modal] on the page
Tabs();
```

The markup is plain HTML with data attributes:

```html
<button type="button" class="btn btn-primary" data-modal-open="confirm">Delete</button>

<div class="modal" data-modal id="confirm" hidden>
  <div class="modal-backdrop" data-modal-backdrop></div>
  <div class="modal-dialog">
    <div class="modal-body">Delete this project?</div>
    <footer class="modal-footer">
      <button type="button" class="btn btn-outline" data-modal-close>Cancel</button>
      <button type="button" class="btn btn-primary">Delete</button>
    </footer>
  </div>
</div>
```

Each component works the same way:

- `Modal(options)` starts every matching element and returns the instances.
- `Modal.create(el, options)` starts one element.
- `Modal.get(el)` returns the instance on an element.
- `instance.destroy()` removes every listener, timer and observer the component added, for framework unmount.

Importing a module does nothing by itself. Nothing touches `window` or `document` until you call a function, so it is safe to import during server rendering.

## Use it with script tags

```html
<link rel="stylesheet" href="https://unpkg.com/seadragonui/dist/seadragonui.css">
<script src="https://unpkg.com/seadragonui/dist/seadragonui.global.js"></script>
<script>SeadragonUI.Modal();</script>
```

Everything is on `window.SeadragonUI`. Pin a version in production, for example `seadragonui@0.1.0`.

### Dark mode, direction and colour themes

To set dark mode, right-to-left and the colour theme before the page paints, load the small head bundle inside `<head>`:

```html
<head>
  <script src="https://unpkg.com/seadragonui/dist/seadragonui.head.global.js"></script>
  <script>
    SeadragonUI.ModeToggle();
    SeadragonUI.Direction();
    SeadragonUI.ThemeSwitch();
  </script>
</head>
```

The colour themes are in `seadragonui/style.css`. If you import `base.css` and single components instead, add `seadragonui/theme-switch.css`.

## Styles

| Import | What you get |
|---|---|
| `seadragonui/style.css` | Everything: the base and every component. No Tailwind needed. |
| `seadragonui/base.css` | The base only: tokens, typography and utilities. |
| `seadragonui/<name>.css` | One component, e.g. `seadragonui/modal.css`. Import it after the base. |
| `seadragonui/tailwind.css` | The Tailwind 4 source, if your project runs Tailwind itself. |

For a smaller file, take the base and only the components you use:

```css
@import "seadragonui/base.css";
@import "seadragonui/alert.css";
@import "seadragonui/modal.css";
```

With Tailwind 4, import the source. Automatic discovery is off, so name your own files with `@source`, or their classes are not generated:

```css
@import "seadragonui/tailwind.css";
@source "./src";
```

A library's own stylesheet, such as `flatpickr.css` or `leaflet.css`, goes before these. The overrides here win by coming later.

## Third-party libraries

A few components are built on another library. seadragonui does not install them, so `npm i seadragonui` adds no extra libraries. Install only the ones for the components you use:

| Component | Install |
|---|---|
| Dropdown, Pop, Tooltip, Combo, Search | `npm i @floating-ui/dom` (optional) |
| Calendar | `npm i fullcalendar temporal-polyfill` |
| Charts | `npm i chart.js chartjs-plugin-zoom` (zoom is optional) |
| Datepicker | `npm i flatpickr` |
| Dropzone | `npm i dropzone` |
| Kanban | `npm i jkanban` |
| Lightbox | `npm i glightbox` |
| Maps | `npm i leaflet leaflet.markercluster` (cluster is optional) |
| RangeSlider | `npm i nouislider` |

With a bundler, set the library once on the component's defaults, or pass it to one instance:

```js
import Chart from 'chart.js/auto';
import { Charts } from 'seadragonui';

Charts.defaults.Chart = Chart;   // once, for every chart
Charts();

// or for one chart only
Charts.create(document.querySelector('#sales'), { Chart });
```

With script tags, load the library before `seadragonui.global.js`, and the component finds it on `window`. If a library is missing, the component throws an error that names the package to install.

Floating UI is optional. Without it, menus keep the position their CSS gives them instead of flipping and shifting to stay on screen, and the console shows one warning.

jKanban throws when imported as an ES module, so load `node_modules/jkanban/dist/jkanban.min.js` with a script tag even in a bundled app.

## TypeScript

Types are included. Each component exports its option and instance types by name:

```ts
import { Modal, type ModalInstance } from 'seadragonui';

const modal: ModalInstance | null = Modal.create(document.querySelector('#confirm')!);
modal?.open();
```

`create()` and `get()` return `null` on the server, or when the markup is not there.

## Components

Accordion, Alert, Calendar, Carousel, Charts, Checkbox, Chip, Clipboard, Combo, DataTable, Datepicker, Dropdown, Dropzone, Editor, Highlight, Image, Kanban, Kbd, Lightbox, List, Maps, Modal, OTP, Pagination, Pop, Progress, RangeSlider, Rating, Search, Slider, Spin, Table, Tabs, Toast, Tooltip, Transfer, Tree, Upload, Validate and Wizard.

Drag and drop: DragCore, Draggable, Droppable, Resizable, Selectable and Sortable.

Shared: Anchor, Direction, ModeToggle and ThemeSwitch.

## License

[MIT](./LICENSE)
