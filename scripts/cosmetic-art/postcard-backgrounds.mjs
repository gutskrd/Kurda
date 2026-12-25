/**
 * Twelve of the garden's postcards painted wide, as profile backgrounds the shop sells. A card's own picture is never
 * sold: it comes by learning. Each is the same painting (scripts/garden-art/postcards.js) at 16:9, moved up or down so
 * that what it shows stays inside the strip a profile has room for.
 *
 *   node scripts/cosmetic-art/postcard-backgrounds.mjs              write them into the repo
 *   node scripts/cosmetic-art/postcard-backgrounds.mjs --out <dir>  write the same files under <dir>
 *   node scripts/cosmetic-art/postcard-backgrounds.mjs --only tent  only the one
 *
 * The painters lay gouache on a canvas, so this runs in Chromium (scripts/garden-art/open-painter.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { openPainter } from '../garden-art/open-painter.mjs';

/**
 * In the shop's order: `key` names the file and the item, `card` the postcard, `ku` and `en` are its names, and `top` is
 * where the picture starts on the card, in the card's own units.
 */
export const POSTCARD_BACKGROUNDS = [
  { key: 'keleha-hewlere', card: 'citadel', ku: 'Keleha Hewlêrê', en: 'The citadel of Hewlêr', top: 2 },
  { key: 'pira-delal', card: 'bridge', ku: 'Pira Delal', en: 'The Delal bridge', top: 1 },
  { key: 'hewraman', card: 'village', ku: 'Hewraman', en: 'Winter evening in Hewraman', top: 10 },
  { key: 'newroza-akre', card: 'newroz', ku: 'Newroza Akrê', en: 'Newroz torches in Akrê', top: 0 },
  { key: 'kone-res', card: 'tent', ku: 'Konê Reş', en: 'The black tent', top: 10 },
  { key: 'merga-nergizan', card: 'narcissus', ku: 'Mêrga Nêrgizan', en: 'Narcissus meadow', top: 18.75 },
  { key: 'zebesen-amede', card: 'melons', ku: 'Zebeşên Amedê', en: 'Watermelons of Amed', top: 17 },
  { key: 'peze-zozanan', card: 'pastures', ku: 'Pezê Zozanan', en: 'Sheep on the high pastures', top: 18.75 },
  { key: 'zeytunen-efrine', card: 'olives', ku: 'Zeytûnên Efrînê', en: 'Olive groves of Efrîn', top: 0 },
  { key: 'baxe-hinaran', card: 'pomegranates', ku: 'Baxê Hinaran', en: 'Pomegranate orchard', top: 2 },
  { key: 'seva-gusterkan', card: 'fireflies', ku: 'Şeva Gûstêrkan', en: 'Night of the fireflies', top: 8 },
  { key: 'quling', card: 'cranes', ku: 'Quling', en: 'Cranes over the mountains', top: 0 },
];

/** The size and weight of the shop's backgrounds. */
const SIZE = { width: 1280, height: 720, maxBytes: 120 * 1024 };
/** Pixels to a card's unit while painting: whole, as the painters need it, and a little over the size it is shown at. */
const SCALE = 8;

/** Where a background is written, relative to the repo root. */
export const postcardBackgroundFile = (piece) => `web/public/cosmetics/backgrounds/card-${piece.key}.webp`;

/** A painting as WebP, at the best quality that fits under the budget. */
async function packed(png, key) {
  for (let quality = 88; quality >= 60; quality -= 4) {
    const file = await sharp(png).resize(SIZE.width, SIZE.height).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
    if (file.length <= SIZE.maxBytes) return file;
  }
  throw new Error(`${key}: cannot fit under ${SIZE.maxBytes} bytes`);
}

/** Writes the backgrounds (or the one `only` names) under `outRoot`, as the repo lays them out; returns the files written. */
export async function renderPostcardBackgrounds(outRoot, { only = null, log = () => {} } = {}) {
  const pieces = POSTCARD_BACKGROUNDS.filter((p) => !only || p.key === only || p.card === only);
  if (!pieces.length) throw new Error(`no postcard background is called ${only}`);
  const { page, close } = await openPainter();
  const written = [];
  for (const piece of pieces) {
    const url = await page.evaluate(
      async ([card, top, seed, scale]) => {
        const { env, grain } = await import('./painter.js');
        const { CARD, POSTCARDS } = await import('./postcards.js');
        env.scale = scale;
        const c = document.createElement('canvas');
        c.width = CARD.w * scale;
        c.height = (c.width * 9) / 16;
        const g = c.getContext('2d');
        g.scale(scale, scale);
        g.translate(0, -top);
        POSTCARDS[card](g);
        g.setTransform(1, 0, 0, 1, 0, 0);
        grain(g, c.width, c.height, seed, 6, 3);
        return c.toDataURL('image/png');
      },
      [piece.card, piece.top, 40 + POSTCARD_BACKGROUNDS.indexOf(piece), SCALE],
    );
    const file = await packed(Buffer.from(url.split(',')[1], 'base64'), piece.key);
    const rel = postcardBackgroundFile(piece);
    fs.mkdirSync(path.dirname(path.join(outRoot, rel)), { recursive: true });
    fs.writeFileSync(path.join(outRoot, rel), file);
    log(`  ${rel.padEnd(64)} ${(file.length / 1024).toFixed(0).padStart(4)}KB`);
    written.push(rel);
  }
  await close();
  return written;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const at = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : null);
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  await renderPostcardBackgrounds(at('--out') ? path.resolve(at('--out')) : root, { only: at('--only'), log: console.log });
}
