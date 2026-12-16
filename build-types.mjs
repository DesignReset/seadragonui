/* Copies the hand-written .d.ts files into dist/, after tsup has run.

   Each plugin keeps its types beside its source: alert/alert.js and
   alert/alert.d.ts. This reads index.js for the list of plugins, so a plugin
   exported there without a .d.ts stops the build.

   Every file is written twice, as .d.ts for `import` and .d.cts for `require`:
   TypeScript reads the two as different kinds of module. The root index.d.ts
   is generated here. Do not write one by hand. */
import fs from 'node:fs';
import path from 'node:path';

const posix = path.posix;
const exported = [...fs.readFileSync('index.js', 'utf8')
  .matchAll(/export \{ (\w+) \} from '\.\/(.+?)\.js'/g)]
  .map(([, name, file]) => ({ name, file }));

/* Source file -> where it goes in dist/, both without an extension. The _base
   plugins have no import path of their own, so they sit together in dist/_base. */
const target = new Map([['_base/types', '_base/types']]);
for (const { file } of exported) {
  const name = posix.basename(file);
  target.set(file, file.startsWith('_base/') ? `_base/${name}` : `${name}/index`);
}

const missing = [...target.keys()].filter((file) => !fs.existsSync(`${file}.d.ts`));
if (missing.length) {
  console.error(`No types for: ${missing.map((f) => `${f}.d.ts`).join(', ')}`);
  process.exit(1);
}

function relative(from, to) {
  const rel = posix.relative(posix.dirname(from), to);
  return rel.startsWith('.') ? rel : `./${rel}`;
}

function write(out, text) {
  fs.mkdirSync(posix.dirname(`dist/${out}`), { recursive: true });
  fs.writeFileSync(`dist/${out}.d.ts`, text);
  fs.writeFileSync(`dist/${out}.d.cts`, text.replace(/(from '\.[^']*)\.js'/g, "$1.cjs'"));
}

const lines = [`export type * from './_base/types.js';`];
for (const [file, out] of target) {
  const text = fs.readFileSync(`${file}.d.ts`, 'utf8')
    .replace(/from '(\.[^']*)\.js'/g, (all, spec) => {
      const source = posix.join(posix.dirname(file), spec);
      if (!target.has(source)) throw new Error(`${file}.d.ts imports ${spec}.js, which has no types`);
      return `from '${relative(out, target.get(source))}.js'`;
    });
  write(out, text);

  const entry = exported.find((e) => e.file === file);
  if (!entry) continue;
  const types = [...text.matchAll(/^export (?:interface|type) (\w+)/gm)].map((m) => m[1]);
  lines.push(`export { ${entry.name} } from './${out}.js';`);
  if (types.length) lines.push(`export type { ${types.join(', ')} } from './${out}.js';`);
}
write('index', `${lines.join('\n')}\n`);

console.log(`types: ${exported.length} plugins`);
