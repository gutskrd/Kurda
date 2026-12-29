import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { PaperStroke } from '@kurda/shared';
import { STICKER_SIDE, cutSticker, drawingPng, outlineDrawing } from './cut.js';

/** What a sticker somebody makes looks like once it is cut, read from its pixels. */

const LIMITS = { maxUploadBytes: 5e6, maxStoredBytes: 60_000, maxDimension: 512, allowedTypes: new Set(['image/png', 'image/jpeg', 'image/webp']) } as unknown as Parameters<typeof cutSticker>[2];

const seen = async (made: Awaited<ReturnType<typeof cutSticker>>) => {
  if (!made.ok) throw new Error(made.reason);
  const { data, info } = await sharp(made.webp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([STICKER_SIDE, STICKER_SIDE]);
  const at = (x: number, y: number): 'none' | 'paper' | 'red' | 'blue' | 'other' => {
    const [r, g, b, a] = data.subarray((y * info.width + x) * 4) as unknown as [number, number, number, number];
    if (a < 128) return 'none';
    if (Math.min(r, g, b) > 225) return 'paper';
    if (r > 180 && g < 90 && b < 90) return 'red';
    return b > 180 && r < 90 && g < 90 ? 'blue' : 'other';
  };
  return at;
};
/** A blue photo with a red middle. */
const photo = (width: number, height: number): Promise<Buffer> =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#00f"/><circle cx="${width / 2}" cy="${height / 2}" r="100" fill="#f00"/></svg>`)).png().toBuffer();
const MIDDLE = STICKER_SIDE / 2;

describe('a cut sticker', () => {
  it('is its shape alone, on white paper that shows all round it', async () => {
    const at = await seen(await cutSticker(await photo(800, 800), 'round', LIMITS));
    expect([at(MIDDLE, MIDDLE), at(MIDDLE, 40), at(MIDDLE, 15), at(8, 8)]).toEqual(['red', 'blue', 'paper', 'none']);
  });

  it('fills its square with what a line goes round, wherever that was', async () => {
    const at = await seen(await cutSticker(await photo(800, 800), [400, 400, 600, 400, 600, 600, 400, 600], LIMITS));
    expect([at(MIDDLE, MIDDLE), at(MIDDLE, 60), at(8, 8)]).toEqual(['red', 'red', 'none']);
  });

  it('ends where the photo ends', async () => {
    // a tall photo leaves both sides of the square empty, and the line goes past it
    const at = await seen(await cutSticker(await photo(400, 800), [100, 50, 900, 50, 900, 950, 100, 950], LIMITS));
    expect([at(MIDDLE, 40), at(MIDDLE, MIDDLE), at(60, MIDDLE), at(STICKER_SIDE - 60, MIDDLE)]).toEqual(['blue', 'red', 'none', 'none']);
  });

  it('is nothing when the cut misses the photo', async () => {
    expect(await cutSticker(await photo(100, 800), [10, 10, 300, 10, 300, 300, 10, 300], LIMITS)).toEqual({ ok: false, reason: 'nothing-there' });
  });
});

describe('a drawn sticker', () => {
  const ring: PaperStroke = { tool: 'pen', color: 'navy', width: 14, points: Array.from({ length: 41 }, (_, i) => (i / 40) * Math.PI * 2).flatMap((a) => [300 + 200 * Math.cos(a), 700 + 200 * Math.sin(a)]) };

  it('is as large as the square allows, with paper where its lines shut something in', async () => {
    const at = await seen(await outlineDrawing(await drawingPng([ring]), LIMITS));
    expect([at(MIDDLE, MIDDLE), at(8, 8)]).toEqual(['paper', 'none']);
    expect([at(MIDDLE, 30), at(30, MIDDLE)]).toEqual(['other', 'other']);
  });

  it('is nothing when nothing was drawn', async () => {
    expect(await outlineDrawing(await drawingPng([]), LIMITS)).toEqual({ ok: false, reason: 'nothing-there' });
  });
});
