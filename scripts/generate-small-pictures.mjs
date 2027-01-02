/**
 * The shop's backgrounds, frames, gifts and icons small, for where they stand as wide as a fingertip (shared/src/small-art.ts
 * says where the apps find them). Run it after one of them has been painted anew.
 *
 *   node scripts/generate-small-pictures.mjs
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { register } from 'tsx/esm/api';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
register();
const { smallArt } = await import(pathToFileURL(path.join(ROOT, 'shared/src/small-art.ts')).href);
const site = (file) => path.join(ROOT, 'web/public', file);

for (const kind of ['backgrounds', 'frames', 'gifts', 'icons']) {
  const all = readdirSync(site(`/cosmetics/${kind}`)).map((file) => `/cosmetics/${kind}/${file}`);
  const dir = path.dirname(smallArt(all[0]).path);
  rmSync(site(dir), { recursive: true, force: true });
  mkdirSync(site(dir), { recursive: true });
  let bytes = 0;
  for (const whole of all) {
    const small = smallArt(whole);
    const quality = kind === 'backgrounds' ? 78 : 84;
    const file = await sharp(site(whole)).resize({ width: small.width }).webp({ quality, alphaQuality: 90, effort: 6, smartSubsample: true }).toBuffer();
    writeFileSync(site(small.path), file);
    bytes += file.length;
  }
  console.log(`${dir}: ${all.length}, ${(bytes / all.length / 1024).toFixed(0)} KB each`);
}
