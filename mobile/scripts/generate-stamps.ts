/**
 * The perforated paper of a stamp and the light round it, as pictures every stamp on the phone shares, drawn from the
 * shared stamp (shared/src/art/stamp.ts). The light is a dozen strokes along a long outline, slow to paint, and as a
 * drawing it was painted and kept for every stamp of the ring. Only how strong each dot is matters here: the phone gives
 * the paper and the light their colours.
 *
 * Run from the repo root after the stamp's shape or light changes:
 *
 *   npx tsx mobile/scripts/generate-stamps.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { STAMP_GLOW_REACH, STAMP_NIGHT_GLOW, STAMP_NIGHT_REACH, STAMP_SHELF_GLOW, stampShapeFor, stampSize, stampSvg, type StampShape } from '../../shared/src/art/stamp.js';

const OUT = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'mobile/assets/stamps');

/** A game's stamp as it stands in the ring, and the small one in the garden's sky: fewer, larger bites, so it is still seen as a stamp. */
const STAMPS: readonly { name: string; width: number; height: number; shape: StampShape; strength: number }[] = [
  { name: 'stamp', width: 228, height: stampSize(228, true).height, shape: stampShapeFor(228), strength: 1 },
  { name: 'small', width: 84, height: 103, shape: { bite: 2.4, pitch: 7.4, corner: 1.4 }, strength: STAMP_SHELF_GLOW },
];
/** Dots to a point: the paper's edge is sharp, its light soft. */
const SHARP = 3;
const SOFT = 1;

async function write(name: string, svg: string, scale: number): Promise<void> {
  const { data, info } = await sharp(Buffer.from(svg), { density: 72 * scale }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = 0;
  const picture = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 20, alphaQuality: 100, effort: 6 }).toBuffer();
  fs.writeFileSync(path.join(OUT, `${name}.webp`), picture);
  console.log(`${name} ${info.width}×${info.height} ${(picture.length / 1024).toFixed(1)} KB`);
}

for (const { name, width, height, shape, strength } of STAMPS) {
  const stamp = { width, height, glow: '#000', ...shape };
  await write(`${name}-paper`, stampSvg({ ...stamp, paper: '#000', strength: 0 }), SHARP);
  await write(`${name}-light`, stampSvg({ ...stamp, paper: 'none', strength, reach: STAMP_GLOW_REACH }), SOFT);
  await write(`${name}-halo`, stampSvg({ ...stamp, paper: 'none', strength: strength * STAMP_NIGHT_GLOW, reach: STAMP_NIGHT_REACH }), SOFT);
}
