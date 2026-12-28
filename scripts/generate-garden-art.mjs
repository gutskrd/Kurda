/**
 * The garden's pictures, painted by code: the hill above the clouds at each level of open land, the sea of cloud in
 * front, the grounds things stand on, and every flower, crop, tree, thing and keepsake with the shadow it casts. The painter in
 * scripts/garden-art/ lays gouache on a 2D canvas, so it runs in Chromium; Playwright's Chromium must be on the machine.
 *
 *   node scripts/generate-garden-art.mjs              write into the repo
 *   node scripts/generate-garden-art.mjs --out <dir>  write the same tree under <dir>
 *   node scripts/generate-garden-art.mjs --only <re>  paint only the pictures whose name matches, and keep the rest
 *
 * It writes WebP files to web/public/garden/ and mobile/assets/garden/, each picture's size and standing point to
 * shared/src/garden-pictures.ts, where each standing picture is painted to shared/src/garden-masks.ts, and the phone's
 * bundled files to mobile/src/garden/pictureFiles.ts. The same script
 * paints the same pictures on every machine: every random choice comes from a fixed seed. The keepsake for the lesson
 * road is the road certificate's own trophy (shared/src/art/trophy.ts), and the league cup is the same cup empty; both
 * are handed to the painter as SVG. So are the three characters who keep the places beside the garden, from their own
 * drawings (shared/src/characters/), and what circles build (shared/src/art/circle-works.ts).
 */
import http from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { register } from 'tsx/esm/api';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART = join(ROOT, 'scripts', 'garden-art');
const outFlag = process.argv.indexOf('--out');
const OUT = outFlag >= 0 ? process.argv[outFlag + 1] : ROOT;
const onlyFlag = process.argv.indexOf('--only');
const ONLY = onlyFlag >= 0 ? process.argv[onlyFlag + 1] : null;
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
register();
const { trophySvg } = await import(pathToFileURL(join(ROOT, 'shared', 'src', 'art', 'trophy.ts')).href);
const { characterSvg } = await import(pathToFileURL(join(ROOT, 'shared', 'src', 'characters', 'index.ts')).href);
const { circleWorkSvg } = await import(pathToFileURL(join(ROOT, 'shared', 'src', 'art', 'circle-works.ts')).href);
const { CIRCLE_WORKS } = await import(pathToFileURL(join(ROOT, 'shared', 'src', 'circle-works.ts')).href);

/** The road certificate's trophy as one SVG file, its gradients in the file's own definitions: heaped, or empty. */
function trophyFile(heaped) {
  let defs = '';
  let count = 0;
  const body = trophySvg((make) => {
    const id = `trophy-${count++}`;
    defs += make(id);
    return id;
  }, heaped);
  return `<svg xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs><g>${body}</g></svg>`;
}
/** The SVG pictures the painter borrows, served beside it: the two cups and the three characters. */
const SVGS = { '/trophy.svg': trophyFile(true), '/cup.svg': trophyFile(false) };
for (const id of ['hevalo', 'hamo', 'xezo']) SVGS[`/${id}.svg`] = characterSvg(id, { width: 600 });
for (const kind of CIRCLE_WORKS) SVGS[`/work-${kind}.svg`] = circleWorkSvg({ kind, size: 512 });

/** WebP settings: the hill is opaque and large, a look's hill a little lighter still, shadows are one soft colour, everything else keeps crisp edges. */
const webp = (name) => (/^hill-[a-z]+-\d$/.test(name) ? { quality: 74, effort: 6 } : name.startsWith('hill-') ? { quality: 80, effort: 6 } : name.endsWith('.shadow') ? { quality: 50, alphaQuality: 60, effort: 6 } : { quality: 84, alphaQuality: 90, effort: 6 });

/** The pictures that stand on a square and can be tapped: not the hill, the clouds, a ground, a shadow, an album portrait, a passing critter, a card's own picture, what a building bakes and grinds, or a part of the cart. */
const GROUNDS = ['bed', 'paving', 'plinth', 'rug', 'meadow'];
const standing = (name) => !name.endsWith('.shadow') && !name.startsWith('hill-') && !name.startsWith('album-') && !name.startsWith('critter-') && !name.endsWith('-card') && !/^(way|build|good|cart)-/.test(name) && !/^clouds(-|$)/.test(name) && !GROUNDS.includes(name) && !/^((bed|ring|meadow|paving)-look\d|tile-\w+)$/.test(name);

/** Pixels to a side of a cell of a tap mask: two units of the scene. */
const MASK_CELL = 6;

/** Where a picture is painted, as it is shown: a bit to a cell, set where any pixel in it is mostly opaque, rows packed into base64. */
async function maskOf(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cols = Math.ceil(info.width / MASK_CELL);
  const rows = Math.ceil(info.height / MASK_CELL);
  const bits = new Uint8Array(Math.ceil((cols * rows) / 8));
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * info.channels + 3] < 100) continue;
      const cell = Math.floor(y / MASK_CELL) * cols + Math.floor(x / MASK_CELL);
      bits[cell >> 3] |= 1 << (cell & 7);
    }
  }
  return Buffer.from(bits).toString('base64');
}

const server = http.createServer((req, res) => {
  const path = join(ART, decodeURIComponent(req.url.split('?')[0]));
  if (req.url === '/') {
    res.setHeader('content-type', 'text/html');
    return res.end(`<!doctype html><body><script type="module">try { const m = await import('./export.js'); window.result = await m.default(${JSON.stringify(ONLY)}); } catch (e) { window.failed = String(e.stack || e); } window.done = true;</script></body>`);
  }
  if (req.url in SVGS) {
    res.setHeader('content-type', 'image/svg+xml');
    return res.end(SVGS[req.url]);
  }
  if (!path.startsWith(ART) || !existsSync(path)) {
    res.statusCode = 404;
    return res.end();
  }
  res.setHeader('content-type', extname(path) === '.js' ? 'text/javascript' : 'application/octet-stream');
  res.end(readFileSync(path));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.done === true, null, { timeout: 600000 });
const failed = await page.evaluate(() => window.failed);
if (failed) throw new Error(failed);
const { images, meta } = await page.evaluate(() => window.result);
await browser.close();
server.close();

const dirs = [join(OUT, 'web', 'public', 'garden'), join(OUT, 'mobile', 'assets', 'garden')];
for (const dir of dirs) mkdirSync(dir, { recursive: true });
const painted = Object.keys(images).sort();
let bytes = 0;
const masks = {};
if (ONLY) {
  // The rest stay as they are: their sizes and masks come from the files written last time.
  const { GARDEN_PICTURES } = await import(pathToFileURL(join(ROOT, 'shared', 'src', 'garden-pictures.ts')).href);
  const { GARDEN_MASKS } = await import(pathToFileURL(join(ROOT, 'shared', 'src', 'garden-masks.ts')).href);
  for (const [name, size] of Object.entries(GARDEN_PICTURES)) meta[name] ??= size;
  Object.assign(masks, GARDEN_MASKS);
}
const names = Object.keys(meta).sort();
for (const name of painted) {
  const png = Buffer.from(images[name].split(',')[1], 'base64');
  const file = await sharp(png).webp(webp(name)).toBuffer();
  bytes += file.length;
  for (const dir of dirs) writeFileSync(join(dir, `${name}.webp`), file);
  if (standing(name)) masks[name] = await maskOf(file);
}

const sizes = names.map((n) => `  '${n}': { w: ${meta[n].w}, h: ${meta[n].h}, x: ${meta[n].x}, y: ${meta[n].y} },`).join('\n');
mkdirSync(join(OUT, 'shared', 'src'), { recursive: true });
writeFileSync(
  join(OUT, 'shared', 'src', 'garden-pictures.ts'),
  `/**
 * The garden's painted pictures, written by scripts/generate-garden-art.mjs: each one's size in pixels and the point in it
 * that stands on its square, at GARDEN_ART_SCALE pixels to a unit of the scene. A name ending .shadow is the shadow a
 * picture casts, in one colour, for the apps to lay down at GARDEN_SHADOW_ALPHA under everything that stands.
 */
export const GARDEN_ART_SCALE = 3;
export const GARDEN_SHADOW_ALPHA = 0.26;

export interface GardenPicture {
  w: number;
  h: number;
  x: number;
  y: number;
}

export const GARDEN_PICTURES = {
${sizes}
} as const satisfies Record<string, GardenPicture>;

export type GardenPictureName = keyof typeof GARDEN_PICTURES;
`,
);

writeFileSync(
  join(OUT, 'shared', 'src', 'garden-masks.ts'),
  `/**
 * Where each standing picture of the garden is painted, written by scripts/generate-garden-art.mjs, so a tap finds the
 * thing under the finger rather than the box around its picture. A mask is a grid of GARDEN_MASK_CELL-pixel cells over the
 * picture, a row at a time, one bit to a cell from the lowest bit of each byte, in base64.
 */
import type { GardenPictureName } from './garden-pictures.js';

export const GARDEN_MASK_CELL = ${MASK_CELL};

export const GARDEN_MASKS: Readonly<Partial<Record<GardenPictureName, string>>> = {
${Object.keys(masks)
  .sort()
  .map((n) => `  '${n}': '${masks[n]}',`)
  .join('\n')}
};
`,
);

const ident = (n) => n.replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase()).replace(/^(\d)/, '_$1');
mkdirSync(join(OUT, 'mobile', 'src', 'garden'), { recursive: true });
writeFileSync(
  join(OUT, 'mobile', 'src', 'garden', 'pictureFiles.ts'),
  `// The garden's painted pictures bundled with the app, by name; scripts/generate-garden-art.mjs writes this file.
import type { ImageSourcePropType } from 'react-native';
import type { GardenPictureName } from '@kurda/shared';
${names.map((n) => `import ${ident(n)} from '../../assets/garden/${n}.webp';`).join('\n')}

export const GARDEN_PICTURE_FILES: Record<GardenPictureName, ImageSourcePropType> = {
${names.map((n) => `  '${n}': ${ident(n)},`).join('\n')}
};
`,
);
console.log(`${painted.length} pictures painted, ${(bytes / 1024).toFixed(0)} KB in each app${ONLY ? `; ${names.length} in all` : ''}`);
