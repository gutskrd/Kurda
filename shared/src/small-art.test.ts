import { readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { smallArt } from './small-art.js';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'web/public');

const FIELDS = 8;

/** A picture from afar: the mean colour of each of 8 by 8 fields, over grey where it is clear. */
async function fromAfar(file: string): Promise<number[]> {
  const { data, info } = await sharp(file).flatten({ background: '#808080' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sums = new Array<number>(FIELDS * FIELDS * 3).fill(0);
  const field = (at: number, across: number): number => Math.floor((at * FIELDS) / across);
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const into = (field(y, info.height) * FIELDS + field(x, info.width)) * 3;
      for (let c = 0; c < 3; c++) sums[into + c]! += data[(y * info.width + x) * 3 + c]!;
    }
  }
  return sums.map((sum) => (sum * FIELDS * FIELDS) / (info.width * info.height));
}
async function apart(one: string, other: string): Promise<number> {
  const [a, b] = await Promise.all([fromAfar(one), fromAfar(other)]);
  return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]!), 0) / a.length;
}

describe('the shop’s pictures kept small', () => {
  it.each([
    ['backgrounds', 640, 360, 60],
    ['frames', 192, 192, 24],
    ['gifts', 192, 192, 24],
    ['icons', 192, 192, 24],
  ] as const)('are there for all the %s, the same pictures and light', async (kind, width, height, most) => {
    const files = readdirSync(join(SITE, 'cosmetics', kind));
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) {
      const small = smallArt(`/cosmetics/${kind}/${file}`)!;
      const meta = await sharp(join(SITE, small.path)).metadata();
      expect([file, meta.format, meta.width, meta.height]).toEqual([file, 'webp', width, height]);
      expect(small.width).toBe(width);
      expect(statSync(join(SITE, small.path)).size, file).toBeLessThanOrEqual(most * 1024);
      // One painted anew needs its small one made again (scripts/generate-small-pictures.mjs): two of the shop's are 2.8 apart and more.
      expect(await apart(join(SITE, 'cosmetics', kind, file), join(SITE, small.path)), file).toBeLessThan(2);
    }
  }, 60_000);

  it('are asked for by the path of the whole one, and only where there are any', () => {
    expect(smallArt('/cosmetics/icons/made-01-stran.png')).toEqual({ path: '/cosmetics/small/icons/made-01-stran.webp', width: 192 });
    expect(smallArt('/cosmetics/backgrounds/card-quling.webp')).toEqual({ path: '/cosmetics/covers/card-quling.webp', width: 640 });
    for (const other of ['/cosmetics/avatars/default-01.png', '/cosmetics/covers/card-quling.webp', '/cosmetics/icons/../x.png', 'https://cdn.example/cosmetics/icons/a.png', '']) expect(smallArt(other)).toBeNull();
  });
});
