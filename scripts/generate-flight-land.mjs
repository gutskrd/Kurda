/**
 * The land Kevok flies over, painted by code (scripts/flight-art/land.ts) and kept as a picture. Painting it takes a
 * hundred thousand strokes, seconds of work on a small phone, and it is the same land each time. It paints on a 2D
 * canvas, so Playwright's Chromium must be on the machine.
 *
 *   node scripts/generate-flight-land.mjs              writes web/src/games/flight/engine/land.webp
 *   node scripts/generate-flight-land.mjs --out <dir>  writes it there instead
 *
 * The app carries the picture inside Kevok's page: run mobile/scripts/generate-flight-page.mjs after it.
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFlag = process.argv.indexOf('--out');
const OUT = outFlag >= 0 ? process.argv[outFlag + 1] : join(ROOT, 'web', 'src', 'games', 'flight', 'engine');
/** Pixels to a point: the sharpest the flight is ever drawn. */
const SHARP = 2;

const { outputFiles } = await build({
  entryPoints: [join(ROOT, 'scripts', 'flight-art', 'land.ts')],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'art',
});
const browser = await createRequire(import.meta.url)('playwright').chromium.launch();
const page = await browser.newPage();
await page.setContent('<!doctype html><body></body>');
await page.addScriptTag({ content: outputFiles[0].text });
const painted = await page.evaluate(`art.buildLand(${SHARP}).toDataURL('image/png')`);
await browser.close();

mkdirSync(OUT, { recursive: true });
const { width, height, size } = await sharp(Buffer.from(painted.split(',')[1], 'base64')).webp({ quality: 60, effort: 6, smartSubsample: true }).toFile(join(OUT, 'land.webp'));
console.log(`land.webp, ${width} by ${height}, ${Math.round(size / 1024)} KB`);
