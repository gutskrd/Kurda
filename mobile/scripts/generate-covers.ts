/**
 * Each game's and exercise's cover as a picture, drawn from the shared art (shared/src/art/games.ts). A cover is up to
 * 120 shapes, each of which a phone sets up on its own before the page with it is seen, and the games' page shows every
 * cover twice. The moving ones are still drawn from their parts. `drawn.json` says which drawing each picture was made
 * from, and a test holds the two together (src/games/coverPictures.test.ts).
 *
 * Run from the repo root after a cover changes:
 *
 *   npx tsx mobile/scripts/generate-covers.ts
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { EXERCISE_COVERS, GAME_EMBLEMS } from '../../shared/src/art/game-hues.js';
import { gameEmblemSvg } from '../../shared/src/art/games.js';

const OUT = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'mobile/assets/covers');

/** Three dots to a point on the largest stamp. */
const SIZE = 540;

const drawn: Record<string, string> = {};
fs.mkdirSync(OUT, { recursive: true });
for (const game of [...GAME_EMBLEMS, ...EXERCISE_COVERS]) {
  const svg = gameEmblemSvg({ game, size: SIZE, idPrefix: 'cover' });
  // Without loss, so a cover that starts to move changes nothing but its place.
  const picture = await sharp(Buffer.from(svg)).resize(SIZE, SIZE).webp({ lossless: true, effort: 6 }).toBuffer();
  fs.writeFileSync(path.join(OUT, `${game}.webp`), picture);
  drawn[game] = createHash('sha256').update(svg).digest('hex').slice(0, 12);
  console.log(`${game} ${(picture.length / 1024).toFixed(1)} KB`);
}
fs.writeFileSync(path.join(OUT, 'drawn.json'), `${JSON.stringify(drawn, null, 2)}\n`);
