/**
 * The story covers small, for the cards they stand on: each picture of shared/src/story-covers.ts, made from the large one
 * the cover scripts paint. Run it after a cover has been painted anew.
 *
 *   node scripts/generate-small-covers.mjs
 *
 * It writes web/public/cosmetics/covers/<file>.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { register } from 'tsx/esm/api';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
register();
const { STORY_COVERS, STORY_COVER_DIR, STORY_COVER_SMALL_DIR } = await import(pathToFileURL(path.join(ROOT, 'shared/src/story-covers.ts')).href);
const site = (dir, file = '') => path.join(ROOT, 'web/public', dir, file);

mkdirSync(site(STORY_COVER_SMALL_DIR), { recursive: true });
for (const { file } of STORY_COVERS) {
  const small = await sharp(site(STORY_COVER_DIR, file)).resize(640, 360).webp({ quality: 78, effort: 6, smartSubsample: true }).toBuffer();
  writeFileSync(site(STORY_COVER_SMALL_DIR, file), small);
  console.log(`${file} ${(small.length / 1024).toFixed(0)} KB`);
}
