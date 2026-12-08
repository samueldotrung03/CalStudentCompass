import { packager } from '@electron/packager';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const companion = path.resolve(here, '..');

// Unsigned local development artifact only: no signing, notarization, or installer.
const apps = await packager({
  dir: here,
  name: 'Cal Student Compass',
  platform: 'darwin',
  arch: 'arm64',
  out: path.join(here, 'dist'),
  overwrite: true,
  asar: false,
  appBundleId: 'local.calstudent.compass.desktop',
  appCategoryType: 'public.app-category.education',
  ignore: [
    /^\/node_modules($|\/)/,
    /^\/dist($|\/)/,
    /^\/smoke-output($|\/)/,
    /^\/smoke\.mjs$/,
    /^\/probe\.cjs$/,
    /^\/package\.mjs$/,
    /^\/url-policy\.test\.cjs$/,
    /^\/package-lock\.json$/,
    /^\/\.gitignore$/,
  ],
  extraResource: ['server.mjs', 'advisor.mjs', 'monitor.mjs', 'data', 'public'].map((name) => path.join(companion, name)),
});

console.log(apps.join('\n'));