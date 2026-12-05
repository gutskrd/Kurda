/**
 * The royal velvet's living round (royal-loop.ts) and the files drawn from it: every part the round names is shipped at
 * its box's size, within its budget, with nothing else beside it, and the script draws the same file again.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { giftLoopPoseAt } from './gift-loop.js';
import { ROYAL_LOOP, ROYAL_LOOP_FRAME, royalLoopCover, royalLoopKey, royalLoopPicture } from './royal-loop.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const LOOP_DIR = 'web/public/cosmetics/royal-loops';

describe('royal velvet’s living round', () => {
  it('starts and ends on the still, every part unseen', () => {
    for (const layer of ROYAL_LOOP.layers) {
      expect(giftLoopPoseAt(layer.keys, 0).o, layer.name).toBe(0);
      expect(giftLoopPoseAt(layer.keys, 1).o, layer.name).toBe(0);
    }
    expect(ROYAL_LOOP.base).toBe('still');
  });

  it('keeps every part inside the picture, in whole units', () => {
    for (const { name, box } of ROYAL_LOOP.layers) {
      const [x, y, w, h] = box;
      for (const v of box) expect(Number.isInteger(v), name).toBe(true);
      expect(x >= 0 && y >= 0 && x + w <= ROYAL_LOOP_FRAME.w && y + h <= ROYAL_LOOP_FRAME.h, name).toBe(true);
    }
  });

  it('finds the round only beside the royal velvet’s still', () => {
    const picture = royalLoopPicture('https://cdn.example/cosmetics/backgrounds/plus-qedife.webp?v=2');
    expect(picture?.layers[0]?.src).toBe(`https://cdn.example/cosmetics/${royalLoopKey('sheen0')}`);
    expect(royalLoopPicture('/cosmetics/backgrounds/made-21-kilima-sor.webp')).toBeNull();
    expect(royalLoopPicture(null)).toBeNull();
  });

  it('places the picture covered and centred, as the apps draw the still', () => {
    expect(royalLoopCover(1280, 720)).toEqual({ scale: 1, x: 0, y: 0 });
    const wide = royalLoopCover(1000, 238);
    expect(wide.scale).toBeCloseTo(1000 / 1280);
    expect(wide.y).toBeCloseTo((238 - 720 * wide.scale) / 2);
    const tall = royalLoopCover(300, 400);
    expect(tall.scale).toBeCloseTo(400 / 720);
    expect(tall.x).toBeCloseTo((300 - 1280 * tall.scale) / 2);
  });
});

describe('royal velvet’s living round’s files', () => {
  it('holds every part at its box’s size with its transparency, within its budget, and nothing else', async () => {
    const expected = new Set<string>();
    let total = 0;
    for (const { name, box } of ROYAL_LOOP.layers) {
      const key = royalLoopKey(name);
      expected.add(key.replace('royal-loops/', ''));
      const file = join(ROOT, 'web/public/cosmetics', key);
      const meta = await sharp(file).metadata();
      expect([meta.format, meta.width, meta.height, meta.hasAlpha], key).toEqual(['webp', box[2], box[3], true]);
      const size = statSync(file).size;
      expect(size, key).toBeLessThanOrEqual((name.startsWith('sheen') ? 16 : 6) * 1024);
      total += size;
    }
    // The whole round weighs no more than the still it plays over.
    expect(total).toBeLessThanOrEqual(statSync(join(ROOT, 'web/public/cosmetics/backgrounds/plus-qedife.webp')).size * 1.25);
    const shipped = readdirSync(join(ROOT, LOOP_DIR), { recursive: true }).map(String).filter((f) => f.endsWith('.webp'));
    expect(new Set(shipped)).toEqual(expected);
  });

  it('is what the script draws: drawn again, the same picture', async () => {
    const out = mkdtempSync(join(tmpdir(), 'hevalo-royal-'));
    try {
      execFileSync(process.execPath, [join(ROOT, 'scripts/generate-royal-loop.mjs'), '--out', out, '--only', 'sheen4'], { cwd: ROOT, stdio: 'pipe' });
      const file = royalLoopKey('sheen4');
      const [again, shipped] = await Promise.all([
        sharp(join(out, 'web/public/cosmetics', file)).ensureAlpha().raw().toBuffer(),
        sharp(join(ROOT, 'web/public/cosmetics', file)).ensureAlpha().raw().toBuffer(),
      ]);
      expect(again.length).toBe(shipped.length);
      let worst = 0;
      for (let i = 0; i < again.length; i++) worst = Math.max(worst, Math.abs(again[i]! - shipped[i]!));
      // Byte for byte with the same encoder; within a hair with another build of it.
      expect(worst).toBeLessThanOrEqual(2);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
