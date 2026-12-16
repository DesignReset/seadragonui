# seadragonui → npm package (seadragonui)

`seadragonui/` is being turned into an npm package. Today every component is a
plain-JS plugin: an IIFE that sets a global (`window.Alert`) and is loaded with
a `<script>` tag from `../html`. The goal is ES modules + CommonJS for npm, plus
one script-tag bundle (`window.SeadragonUI`), **without changing any behaviour**.

## Layout (convert in place, do not move folders)

| Path | Role |
|---|---|
| `<name>/<name>.js` | A component. Converted in place. |
| `<name>/*.css` | Component styles. All of them are in `seadragonui/style.css`, and each one can be imported alone as `seadragonui/<name>.css`. |
| `<name>/<name>.d.ts` | The component's types, written by hand. Change it together with the options, methods or events in the `.js` file. Shared types are in `_base/types.d.ts`. |
| `_base/` | Shared functions (theme-switch, direction, typography…). Also holds `_base/dom.js` for shared helpers. |
| `vendor/` | Copies of third-party libs (chart.js, dropzone, flatpickr, fullcalendar, glightbox…). Never bundled, never published. |
| `documentation/` | Docs. Not published. Update a component's docs page if its usage snippet changes. |
| `ui-main.css` | Tailwind source (entry) for `seadragonui.css`, without the components. Also `seadragonui/base.css`. |
| `ui-package.css` | Entry for the published stylesheet: `ui-main.css` + one import line per component. A new component needs a line here. |
| `seadragonui.css` | Compiled Tailwind for `html/` and the docs (`npm run ui:build`), without the components. Not published: the package build writes `dist/seadragonui.css`. |
| `index.js` | Package entry: one export line per component and per `_base` function. |
| `tsup.config.js` | JS build. Finds `<name>/<name>.js` automatically. |
| `build-types.mjs` | Copies the `.d.ts` files into `dist/` after tsup and generates `dist/index.d.ts`. Fails if a component in `index.js` has no `.d.ts`. |
| `dist/` | Build output. Never edit by hand. |

`alert/alert.js` is the reference conversion. When unsure, copy its pattern.

## Conversion rules (every component)

1. **Remove the IIFE** `(function (global) { … })(window)` and any `global.X = X` / `window.X = X`.
2. **Export** a named `<Name>` (the init function), named `create` and `get` if the
   component has them, and `export default <Name>`. Keep `<Name>.create = create`,
   `<Name>.get = get` so the old call shape still works.
3. **Nothing touches `window` or `document` at module top level.** Use them only inside
   functions. Guard entry points with `isBrowser` from `_base/dom.js`. Importing the
   module in Node must not throw.
4. **No auto-init on import.** Auto-init runs only when `<Name>()` is called, via `onReady()`.
5. **Instances in a module-level `WeakMap`**, not `el.__name` expandos.
6. **Shared helpers come from `_base/dom.js`** (`merge`, `toArray`, `emit`,
   `prefersReducedMotion`, `focusNeighbour`, `onReady`, `isBrowser`, `FOCUSABLE`).
   Delete local copies. If a helper is used by 2+ components and isn't there, add it
   to `_base/dom.js`. Don't change an existing helper's behaviour; add a new one instead.
7. **Third-party libraries (vendor)** are never imported or bundled. Take them as an option
   with a global fallback, checked when used, not at import time:
   ```js
   const Chart = opts.Chart || (isBrowser && window.Chart);
   if (!Chart) throw new Error('seadragonui/charts needs Chart.js: npm i chart.js');
   ```
   Add the library to `peerDependencies` (and mark it optional in
   `peerDependenciesMeta`) in package.json.
8. **Keep behaviour identical:** same options, defaults, data attributes, event names and
   `detail` shape, focus handling, class names, and the existing comments explaining *why*.
   Don't refactor, rename, or "improve" beyond these rules. If you spot a real bug,
   list it in your summary instead of fixing it silently.
9. **Register it:** add `export { <Name> } from './<name>/<name>.js';` to `index.js`.
   (tsup picks the file up automatically if it is named `<name>/<name>.js`; if a
   component's file is named differently, tell me rather than renaming it.)
10. **`destroy()`** must remove every listener, timer and observer the component adds,
    so frameworks can call it on unmount. Add one if the component lacks it.

## Rules for `_base/`

- Convert `_base` JS files with the same rules and export them from `index.js`.
- `_base` is skipped by the component auto-discovery in `tsup.config.js`. Do not change that.

## Build & checks (after every batch)

1. `npm run build`: must succeed with no errors.
2. `node -e "import('./dist/index.js').then(m => console.log(Object.keys(m)))"` must
   list every converted export and not throw (this is the server-rendering check).
3. `npm pack --dry-run` must not include `documentation/`, `vendor/`, `node_modules/`.

## Working style

- Work in the batches I give you. After each batch, stop and give me a table:
  component | exports | helpers moved to `_base/dom.js` | vendor peer deps | notes/bugs.
- Do not touch `../html` or `../laravel` unless I ask.
- Do not publish to npm. Do not bump the version.
