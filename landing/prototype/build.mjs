#!/usr/bin/env node
// Adds the app prototype to the landing site at /app/ (landing/site/dist/app).
// Run by `npm run build` in landing/site after the landing page is built.
// Refresh the saved data with `npm run snapshot` here when your local data changes.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prototypeTrims } from './src/prototype-trims.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const APP_SRC = join(ROOT, 'companion', 'public');
const APP_OUT = join(HERE, '..', 'site', 'dist', 'app');
const snapshot = join(HERE, 'snapshot', 'snapshot.json');
if (!existsSync(snapshot)) {
  console.error('Missing snapshot/snapshot.json. Run `npm run snapshot` first.');
  process.exit(1);
}

rmSync(APP_OUT, { recursive: true, force: true });
mkdirSync(APP_OUT, { recursive: true });

// App prototype: the real app files, with root paths made relative so /app/ works
//    on Firebase Hosting and on GitHub Pages project sites.
cpSync(APP_SRC, APP_OUT, { recursive: true });
// Reload these together so a published splash never mixes old and new assets.
const startupHash = createHash('sha256');
for (const file of ['styles.css', 'app.js', 'locales.mjs']) {
  startupHash.update(readFileSync(join(APP_SRC, file)));
}
const startupVersion = startupHash.digest('hex').slice(0, 12);
const rewrite = (file, pairs) => {
  let text = readFileSync(file, 'utf8');
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file}: expected to find ${from}`);
    text = text.replaceAll(from, to);
  }
  writeFileSync(file, text);
};
rewrite(join(APP_OUT, 'index.html'), [
  ['href="/styles.css"', `href="./styles.css?v=${startupVersion}"`],
  ['<script type="module" src="/app.js"></script>', `<link rel="stylesheet" href="./site-prototype.css">\n  <script type="module" src="./static-api.js"></script>\n  <script type="module" src="./app.js?v=${startupVersion}"></script>`],
]);
rewrite(join(APP_OUT, 'app.js'), [
  ["from '/locales.mjs'", `from './locales.mjs?v=${startupVersion}'`],
  ["from '/provider-icons.mjs'", "from './provider-icons.mjs'"],
  // Prototype only: open on the CPT Summer 2027 sample profile.
  ["  selected: '',", "  selected: 'demo-profile-cpt',"],
  // Prototype only: the simulated "Update Information" checks always succeed, so
  // the panel closes by itself once every check is complete.
  ["Math.random() > 0.15 ? 'complete' : 'error'", "'complete'"],
  // Prototype only: drop the explanatory notes listed in src/prototype-trims.mjs.
  ...prototypeTrims,
]);
rewrite(join(APP_OUT, 'styles.css'), [["url('/geist-latin-variable.woff2')", "url('./geist-latin-variable.woff2')"]]);
cpSync(join(ROOT, 'companion', 'advisor.mjs'), join(APP_OUT, 'advisor.mjs'));
cpSync(join(HERE, 'src', 'static-api.js'), join(APP_OUT, 'static-api.js'));
cpSync(join(HERE, 'src', 'site-prototype.css'), join(APP_OUT, 'site-prototype.css'));
cpSync(snapshot, join(APP_OUT, 'snapshot.json'));

console.log('Built landing/site/dist/app/ (app prototype).');
