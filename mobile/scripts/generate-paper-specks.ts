/**
 * The grain of a sheet of paper as two pictures the phone lays over it, a typewriter's coarse paper and any other, drawn
 * from the shared specks (shared/src/art/paper-specks.ts). As pictures every sheet on the phone shares one copy, where a
 * drawing is kept once for each sheet and as large as it. Only how strong a speck is matters: the phone gives them colour.
 *
 * Run from the repo root after the specks change:
 *
 *   npx tsx mobile/scripts/generate-paper-specks.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { PAPER_W } from '../../shared/src/index.js';
import { paperSpecks, specksSvg, type SpeckStroke } from '../../shared/src/art/paper-specks.js';

const OUT = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'mobile/assets/papers');

/** A page of 9 by 16, as the other papers are painted. */
const [WIDTH, HEIGHT] = [720, 1280];
/** How far in from its sides a typewriter's sheet is free of words, in page units: its large specks keep to these. */
const MARGIN = 50;
const PALE = { sheet: '#ffffff', muted: '#000000' };

/** The page's length in page units. */
const TALL = (PAPER_W * HEIGHT) / WIDTH;

async function write(name: string, specks: readonly SpeckStroke[]): Promise<void> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${PAPER_W} ${TALL}">${specksSvg(specks)}</svg>`;
  const { data } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = 0;
  const picture = await sharp(data, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } }).webp({ quality: 20, alphaQuality: 100, effort: 6 }).toBuffer();
  fs.writeFileSync(path.join(OUT, `${name}.webp`), picture);
  console.log(`${name} ${(picture.length / 1024).toFixed(0)} KB`);
}

await write('coarse', paperSpecks(PALE, TALL, MARGIN));
// How strongly the plain grain shows is the sheet's, pale or deep.
await write('grain', paperSpecks(PALE, TALL).map((speck) => ({ ...speck, opacity: 1 })));
