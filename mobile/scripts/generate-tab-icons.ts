/**
 * The pictures on the system tab bar (navigation/TabShell.native.tsx), drawn from the same glyphs as the rest of the app
 * (src/theme/icon-paths.ts and shared HEVALO_GLYPHS): black on clear, since the bar tints them itself, at 1×, 2× and 3×. A system tab bar takes
 * pictures rather than drawing code, so these are generated, never edited by hand.
 *
 * Run from the repo root after a tab's glyph changes:
 *
 *   npx tsx mobile/scripts/generate-tab-icons.ts
 *
 * The PNGs under mobile/assets/tabs are committed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { HEVALO_GLYPHS, facesForward, type HevaloGlyph } from '@kurda/shared';
import { ICON_PATHS, ICON_VIEWBOX, type IconName } from '../src/theme/icon-paths';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'mobile/assets/tabs');

/** Every tab's glyph in outline and solid (navigation/tabs.ts); the Profile tab has no picture of you on a system bar. */
const GLYPHS: readonly (IconName | HevaloGlyph)[] = ['home', 'home-fill', 'book', 'book-fill', 'plant', 'plant-fill', 'send', 'send-fill', 'person', 'person-fill'];

/** The picture's side in points: the glyph's 256 box at 30pt puts the glyph itself near the system's own 24. */
const SIDE = 30;

let written = 0;

async function draw(name: string, shapes: string): Promise<void> {
  for (const scale of [1, 2, 3]) {
    const px = SIDE * scale;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${ICON_VIEWBOX} ${ICON_VIEWBOX}" fill="#000">${shapes}</svg>`;
    await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(path.join(OUT, `${name}${scale === 1 ? '' : `@${scale}x`}.png`));
    written += 1;
  }
}

fs.mkdirSync(OUT, { recursive: true });
for (const name of GLYPHS) {
  // Hevalo's own drawing wins over the family's of the same name, as in the app (theme/Icon.tsx).
  const glyph = name in HEVALO_GLYPHS ? HEVALO_GLYPHS[name as HevaloGlyph] : ICON_PATHS[name as IconName];
  const paths = glyph.map((d) => `<path d="${d}"/>`).join('');
  await draw(name, paths);
  // The bar cannot mirror a picture itself, so a glyph that flies the way the reader reads has a right-to-left one.
  if (facesForward(name)) await draw(`${name}-rtl`, `<g transform="matrix(-1 0 0 1 ${ICON_VIEWBOX} 0)">${paths}</g>`);
}
console.log(`wrote ${written} pictures to ${path.relative(ROOT, OUT)}`);
