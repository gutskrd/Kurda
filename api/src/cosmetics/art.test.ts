/**
 * Checks that the shipped shop art, the members' royal set, stickers, filter flag and admin backdrop are what
 * scripts/generate-cosmetic-art.mjs draws. The generator runs into a temporary folder and its output is compared
 * with what is committed: byte for byte where possible, else pixel for pixel within a small tolerance, so a hand
 * edit fails while a different WebP encoder build does not.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

interface Named {
  ku: string;
  en: string;
}
interface Generator {
  BACKGROUNDS: (Named & { key: string })[];
  ICONS: (Named & { key: string })[];
  FRAMES: (Named & { key: string })[];
  ROYAL_BACKGROUNDS: (Named & { key: string })[];
  ROYAL_ICONS: (Named & { key: string })[];
  ROYAL_FRAMES: (Named & { key: string })[];
  FRAME_MAX_BYTES: number;
  STICKERS: (Named & { file: string })[];
  BG: { width: number; height: number; maxBytes: number };
  ICON: { size: number; maxBytes: number };
  STICKER: { size: number; maxBytes: number };
  OVERLAY: { size: number; maxBytes: number };
  OVERLAY_FILE: string;
  backgroundSvg(piece: unknown): string;
  iconSvg(piece: unknown): string;
  frameSvg(piece: unknown): string;
  stickerSvg(piece: unknown): string;
  backgroundFile(piece: unknown, i: number): string;
  iconFile(piece: unknown, i: number): string;
  frameFile(piece: unknown, i: number): string;
  royalBackgroundFile(piece: unknown): string;
  royalIconFile(piece: unknown): string;
  royalFrameFile(piece: unknown): string;
  stickerFile(piece: unknown): string;
  renderAll(out: string): Promise<string[]>;
}

const load = async (): Promise<Generator> =>
  (await import(pathToFileURL(join(ROOT, 'scripts', 'generate-cosmetic-art.mjs')).href)) as Generator;

describe('the cosmetic art generator', () => {
  let gen: Generator;
  let out = '';
  let written: string[] = [];

  beforeAll(async () => {
    gen = await load();
    out = mkdtempSync(join(tmpdir(), 'hevalo-art-'));
    written = await gen.renderAll(out);
  }, 240_000);

  afterAll(() => {
    if (out) rmSync(out, { recursive: true, force: true });
  });

  it('draws at least 24 backgrounds and 12 icons, each with a Kurdish and an English name', () => {
    expect(gen.BACKGROUNDS.length).toBeGreaterThanOrEqual(24);
    expect(gen.ICONS.length).toBeGreaterThanOrEqual(12);
    for (const piece of [...gen.BACKGROUNDS, ...gen.ICONS, ...gen.STICKERS, ...gen.ROYAL_BACKGROUNDS, ...gen.ROYAL_ICONS, ...gen.ROYAL_FRAMES]) {
      expect(piece.ku.trim().length).toBeGreaterThan(0);
      expect(piece.en.trim().length).toBeGreaterThan(0);
    }
    const keys = [...gen.BACKGROUNDS, ...gen.ICONS].map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
    // the members' royal set is drawn too: one of each kind
    expect([gen.ROYAL_ICONS.length, gen.ROYAL_FRAMES.length, gen.ROYAL_BACKGROUNDS.length]).toEqual([1, 1, 1]);
  });

  // Slow: every scene is laid out twice, blade by blade.
  it('writes the same SVG every time it is asked', () => {
    for (const piece of gen.BACKGROUNDS) expect(gen.backgroundSvg(piece)).toBe(gen.backgroundSvg(piece));
    for (const piece of gen.ICONS) expect(gen.iconSvg(piece)).toBe(gen.iconSvg(piece));
    for (const piece of gen.FRAMES) expect(gen.frameSvg(piece)).toBe(gen.frameSvg(piece));
    for (const piece of gen.ROYAL_BACKGROUNDS) expect(gen.backgroundSvg(piece)).toBe(gen.backgroundSvg(piece));
    for (const piece of gen.ROYAL_ICONS) expect(gen.iconSvg(piece)).toBe(gen.iconSvg(piece));
    for (const piece of gen.ROYAL_FRAMES) expect(gen.frameSvg(piece)).toBe(gen.frameSvg(piece));
    for (const piece of gen.STICKERS) expect(gen.stickerSvg(piece)).toBe(gen.stickerSvg(piece));
  }, 120_000);

  it('writes every file it promises, and nothing else', () => {
    const expected = [
      ...gen.BACKGROUNDS.map((p, i) => gen.backgroundFile(p, i)),
      ...gen.ICONS.map((p, i) => gen.iconFile(p, i)),
      ...gen.FRAMES.map((p, i) => gen.frameFile(p, i)),
      ...gen.ROYAL_BACKGROUNDS.map((p) => gen.royalBackgroundFile(p)),
      ...gen.ROYAL_ICONS.map((p) => gen.royalIconFile(p)),
      ...gen.ROYAL_FRAMES.map((p) => gen.royalFrameFile(p)),
      ...gen.STICKERS.map((p) => gen.stickerFile(p)),
      gen.OVERLAY_FILE,
    ];
    expect([...written].sort()).toEqual([...expected].sort());
  });

  it('keeps every file to its size and format', async () => {
    const backgrounds = [...gen.BACKGROUNDS.map((p, i) => gen.backgroundFile(p, i)), ...gen.ROYAL_BACKGROUNDS.map((p) => gen.royalBackgroundFile(p))];
    const icons = [...gen.ICONS.map((p, i) => gen.iconFile(p, i)), ...gen.ROYAL_ICONS.map((p) => gen.royalIconFile(p))];
    const frames = [...gen.FRAMES.map((p, i) => gen.frameFile(p, i)), ...gen.ROYAL_FRAMES.map((p) => gen.royalFrameFile(p))];
    for (const rel of backgrounds) {
      const file = join(out, rel);
      const meta = await sharp(file).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(['webp', gen.BG.width, gen.BG.height]);
      expect(readFileSync(file).length).toBeLessThanOrEqual(gen.BG.maxBytes);
    }
    for (const rel of icons) {
      const file = join(out, rel);
      const meta = await sharp(file).metadata();
      expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['png', gen.ICON.size, gen.ICON.size, true]);
      expect(readFileSync(file).length).toBeLessThanOrEqual(gen.ICON.maxBytes);
    }
    for (const rel of frames) {
      const file = join(out, rel);
      const meta = await sharp(file).metadata();
      expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['png', gen.ICON.size, gen.ICON.size, true]);
      expect(readFileSync(file).length).toBeLessThanOrEqual(gen.FRAME_MAX_BYTES);
    }
    for (const piece of gen.STICKERS) {
      const file = join(out, gen.stickerFile(piece));
      const meta = await sharp(file).metadata();
      expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['webp', gen.STICKER.size, gen.STICKER.size, true]);
      expect(readFileSync(file).length).toBeLessThanOrEqual(gen.STICKER.maxBytes);
    }
    const overlay = await sharp(join(out, gen.OVERLAY_FILE)).metadata();
    expect([overlay.format, overlay.width, overlay.height, overlay.hasAlpha]).toEqual(['webp', gen.OVERLAY.size, gen.OVERLAY.size, true]);
  });

  /**
   * Equal bytes settle it. Otherwise both are decoded and must agree within about a level and a half per channel on
   * average, with hardly a pixel far off, so a patch painted over one corner is caught too.
   */
  it('matches every committed file', async () => {
    const drift: string[] = [];
    for (const rel of written) {
      const fresh = readFileSync(join(out, rel));
      const committed = readFileSync(join(ROOT, rel));
      if (fresh.equals(committed)) continue;
      const a = await sharp(fresh).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const b = await sharp(committed).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      if (a.info.width !== b.info.width || a.info.height !== b.info.height) {
        drift.push(`${rel}: ${b.info.width}×${b.info.height}, generator draws ${a.info.width}×${a.info.height}`);
        continue;
      }
      let sum = 0;
      let far = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        let worst = 0;
        for (let c = 0; c < 4; c++) {
          const d = Math.abs(a.data[i + c]! - b.data[i + c]!);
          sum += d;
          if (d > worst) worst = d;
        }
        if (worst > 48) far += 1;
      }
      const mean = sum / a.data.length;
      const pixels = a.info.width * a.info.height;
      if (mean > 1.5) drift.push(`${rel}: differs by ${mean.toFixed(2)} levels on average`);
      else if (far > pixels / 1000) drift.push(`${rel}: ${far} pixels differ sharply`);
    }
    // run `node scripts/generate-cosmetic-art.mjs` and commit what it writes
    expect(drift).toEqual([]);
  }, 120_000);
});
