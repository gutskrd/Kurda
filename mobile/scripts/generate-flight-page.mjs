/**
 * Kevok's page for the phone, as one file the app carries (assets/flight.html): the website's flight engine with its
 * styles, sounds and land inside it, so the game opens at once and without a connection.
 *
 *   node mobile/scripts/generate-flight-page.mjs           writes it
 *   node mobile/scripts/generate-flight-page.mjs --check   fails when the engine has moved on without it
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PAGE = join(ROOT, 'mobile', 'assets', 'flight.html');
const ENTRY = 'src/games/flight/embed.ts';

const { outputFiles } = await build({
  absWorkingDir: join(ROOT, 'web'),
  entryPoints: [ENTRY],
  bundle: true,
  minify: true,
  write: false,
  outdir: 'out',
  format: 'iife',
  // The oldest web view the app runs in: iOS 16.4 and the Chromium of that spring.
  target: ['safari16.4', 'chrome111'],
  charset: 'utf8',
  legalComments: 'none',
  loader: { '.m4a': 'dataurl', '.webp': 'dataurl' },
});
const made = (ending) => outputFiles.find((file) => file.path.endsWith(ending)).text.trim();
// The end tag of a script or a style inside its own text would close it.
const inside = (text) => text.replace(/<\/(script|style)/gi, '<\\/$1');

const page = readFileSync(join(ROOT, 'web', 'flight.html'), 'utf8')
  .replace(/\s*<!--[\s\S]*?-->/g, '')
  .replace('</head>', () => `  <style>${inside(made('.css'))}</style>\n  </head>`)
  .replace(`<script type="module" src="/${ENTRY}"></script>`, () => `<script>${inside(made('.js'))}</script>`);
if (page.includes(ENTRY)) throw new Error('flight.html no longer names its script as expected');

if (process.argv.includes('--check')) {
  if (readFileSync(PAGE, 'utf8') !== page) {
    console.error('assets/flight.html is behind the flight engine: run node mobile/scripts/generate-flight-page.mjs');
    process.exit(1);
  }
  console.log('flight: the page in the app is the engine as it is.');
} else {
  writeFileSync(PAGE, page);
  console.log(`wrote mobile/assets/flight.html, ${Math.round(page.length / 1024)} KB`);
}
