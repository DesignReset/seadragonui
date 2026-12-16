import { defineConfig } from 'tsup';
import fs from 'node:fs';

const SKIP = new Set(['_base', 'documentation', 'vendor', 'node_modules', 'dist']);
const components = { index: 'index.js' };
for (const d of fs.readdirSync('.', { withFileTypes: true })) {
  if (!d.isDirectory() || SKIP.has(d.name) || d.name.startsWith('.')) continue;
  const file = `${d.name}/${d.name}.js`;
  if (fs.existsSync(file)) components[`${d.name}/index`] = file;
}

/* dragdrop/ holds six plugins and no dragdrop.js, so the loop above finds none
   of them. Listed here, each gets a path of its own: seadragonui/sortable. */
for (const name of ['drag-core', 'draggable', 'droppable', 'resizable', 'selectable', 'sortable']) {
  components[`${name}/index`] = `dragdrop/${name}.js`;
}

/* The two builds run in parallel into the same dist/. A plain `clean: true`
   on the first one could delete the IIFE bundle the second one had already
   written, depending on which finished first. The `!` patterns keep the files
   the other build steps write: the IIFE bundles (second build below) and the
   stylesheet (npm run build:css). All are rewritten on every full build.

   seadragonui.head is the three _base toggles on their own, small enough to load
   in <head>: see _base/head.js. */
const KEEP = ['!seadragonui.global.js', '!seadragonui.head.global.js', '!seadragonui.css', '!seadragonui.base.css'];

export default defineConfig([
  { entry: components, format: ['esm', 'cjs'], splitting: true, clean: KEEP, outDir: 'dist' },
  { entry: { 'seadragonui': 'index.js', 'seadragonui.head': '_base/head.js' }, format: ['iife'], globalName: 'SeadragonUI', minify: true, outDir: 'dist' }
]);
