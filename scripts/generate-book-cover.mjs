/**
 * The covers of the Hevalo book (scripts/garden-art/book-cover.js), painted on a 2D canvas in Chromium as the garden is:
 * front and back, the name that stands in the front's sky, and its maker's mark, both cut out.
 *
 *   node scripts/generate-book-cover.mjs [--out <dir>]
 */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { tsImport } from 'tsx/esm/api';
import { openPainter } from './garden-art/open-painter.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const at = process.argv.indexOf('--out');
const out = at > 0 ? process.argv[at + 1] : join(ROOT, 'mobile', 'assets', 'book');
mkdirSync(out, { recursive: true });

const deer = await sharp(join(ROOT, 'mobile', 'assets', 'launch-deer.webp')).png().toBuffer();
const { page, close } = await openPainter();
const painted = await page.evaluate(async (deer) => {
  const { env, grain } = await import('./painter.js');
  const { COVER, paintBack, paintFront, paintName } = await import('./book-cover.js');
  const { w, h, scale } = COVER;
  const looking = Object.assign(new Image(), { src: deer });
  await looking.decode();
  const cover = (paint) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w * scale), height: Math.round(h * scale) });
    const g = canvas.getContext('2d');
    env.scale = scale;
    g.scale(scale, scale);
    paint(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
    grain(g, canvas.width, canvas.height, 10, 6, 3);
    return canvas.toDataURL('image/png');
  };
  const name = Object.assign(document.createElement('canvas'), { width: 1400, height: 500 });
  paintName(name.getContext('2d'), name.width);
  return { front: cover((g) => paintFront(g, looking)), back: cover(paintBack), name: name.toDataURL('image/png') };
}, `data:image/png;base64,${deer.toString('base64')}`);
await close();

const bytes = (url) => Buffer.from(url.split(',')[1], 'base64');
await sharp(bytes(painted.front)).webp({ quality: 84, effort: 6 }).toFile(join(out, 'front.webp'));
await sharp(bytes(painted.back)).webp({ quality: 84, effort: 6 }).toFile(join(out, 'back.webp'));
await sharp(await sharp(bytes(painted.name)).trim().toBuffer()).resize({ width: 600 }).webp({ quality: 88, alphaQuality: 90, effort: 6 }).toFile(join(out, 'name.webp'));

// The maker's wordmark in the same paper white; its robin keeps its colours.
const { ZAGROSIAN_WORDMARK, ZAGROSIAN_WORDMARK_VIEWBOX, zagrosianRobin } = await tsImport('../shared/src/brand/zagrosian.ts', import.meta.url);
const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ZAGROSIAN_WORDMARK_VIEWBOX}" width="480"><path fill="#fff6e2" d="${ZAGROSIAN_WORDMARK}"/>${zagrosianRobin('dark')}</svg>`;
await sharp(Buffer.from(mark), { density: 200 }).resize({ width: 480 }).webp({ quality: 88, alphaQuality: 90, effort: 6 }).toFile(join(out, 'maker.webp'));
