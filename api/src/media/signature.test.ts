import { describe, expect, it } from 'vitest';
import sharp, { type Region } from 'sharp';
import { existsSync } from 'node:fs';
import { handleEms, signatureLayout } from '@kurda/shared';
import { processImage } from './imageProcess.js';
import { renderSignature, signatureOverlay } from './signature.js';

const picture = (width: number, height: number, rgb = { r: 40, g: 90, b: 60 }): Promise<Buffer> =>
  sharp({ create: { width, height, channels: 3, background: rgb } }).webp().toBuffer();

/** How many subpixels differ between the same region of two pictures. */
async function changed(a: Buffer, b: Buffer, box: Region): Promise<number> {
  const [x, y] = await Promise.all([
    sharp(a).extract(box).raw().toBuffer(),
    sharp(b).extract(box).raw().toBuffer(),
  ]);
  let n = 0;
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]! - y[i]!) > 8) n++;
  return n;
}

describe('renderSignature', () => {
  it('is the size the shared layout gives it', async () => {
    const meta = await sharp(await renderSignature({ username: 'rojhat', width: 1200, height: 900 })).metadata();
    const layout = signatureLayout(1200, 900, 'rojhat');
    expect(meta.width).toBe(layout.w);
    expect(meta.height).toBe(layout.h);
  });

  // The pill is sized from a table of the face's widths; this holds the table to the face the server draws with.
  it.skipIf(!existsSync('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))('fits the handle as the font draws it', async () => {
    const handle = '@mmwwşêîçû_.019';
    const font = 40;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${font * 30}" height="${font * 2}"><text x="${font}" y="${font * 1.4}"
      font-family="DejaVu Sans" font-weight="700" font-size="${font}" fill="#fff">${handle}</text></svg>`;
    const { info } = await sharp(Buffer.from(svg)).trim().toBuffer({ resolveWithObject: true });
    const table = handleEms(handle) * font;
    expect(info.width).toBeLessThanOrEqual(table);
    // close enough that the right edge of the pill does not look padded
    expect(info.width).toBeGreaterThan(table * 0.94);
  });

  it('grows wider for a longer handle so the name is not clipped', async () => {
    const short = await sharp(await renderSignature({ username: 'ap', width: 900, height: 700 })).metadata();
    const long = await sharp(await renderSignature({ username: 'averylonghandle', width: 900, height: 700 })).metadata();
    expect(long.width!).toBeGreaterThan(short.width!);
  });

  it('cannot be broken out of by a hostile handle', async () => {
    // Usernames are validated on input, but the mark must not trust its input.
    const png = await renderSignature({ username: '"><script>x</script>', width: 900, height: 700 });
    expect(png.length).toBeGreaterThan(0);
    expect((await sharp(png).metadata()).format).toBe('png');
  });
});

/** The picture as an upload stores it, signed by `username` or left plain. */
async function stored(base: Buffer, username?: string): Promise<{ webp: Buffer; marked: boolean }> {
  const res = await processImage(base, {
    maxDimension: 4000,
    maxStoredBytes: 10 * 1024 * 1024,
    allowedTypes: new Set(['image/webp']),
    mark: username ? async (w, h) => ((s) => (s.ok ? s.overlay : null))(await signatureOverlay(w, h, username)) : undefined,
  });
  if (!res.ok) throw new Error(res.reason);
  return { webp: res.webp, marked: res.marked };
}

describe('the signature on an uploaded picture', () => {
  it('marks the bottom-right and leaves the rest of the picture alone', async () => {
    const base = await picture(900, 700);
    const plain = await stored(base);
    const signed = await stored(base, 'rojhat');
    expect(signed.marked).toBe(true);
    expect(await changed(plain.webp, signed.webp, { left: 620, top: 600, width: 260, height: 90 })).toBeGreaterThan(500);
    // the picture is the point; the mark is a corner of it
    expect(await changed(plain.webp, signed.webp, { left: 0, top: 0, width: 300, height: 300 })).toBe(0);
  });

  it('keeps the size and format of the picture', async () => {
    const meta = await sharp((await stored(await picture(640, 480), 'ada')).webp).metadata();
    expect(meta.width).toBe(640);
    expect(meta.height).toBe(480);
    expect(meta.format).toBe('webp');
  });

  it('signs a dark picture and a bright one alike', async () => {
    // A plain white handle disappears on many photos, so the mark carries its own plate.
    for (const rgb of [{ r: 5, g: 5, b: 5 }, { r: 250, g: 250, b: 250 }]) {
      const base = await picture(800, 600, rgb);
      const signed = await stored(base, 'ada');
      expect(signed.marked).toBe(true);
      expect(await changed((await stored(base)).webp, signed.webp, { left: 540, top: 510, width: 250, height: 80 })).toBeGreaterThan(500);
    }
  });

  it('leaves a picture too small to mark unsigned rather than covering it', async () => {
    expect((await signatureOverlay(40, 30, 'ada')).ok).toBe(false);
    expect((await stored(await picture(40, 30), 'ada')).marked).toBe(false);
  });

  it('says why rather than throwing when it cannot sign', async () => {
    const res = await signatureOverlay(120, 90, 'averyveryverylonghandle');
    // an upload must not fail because the mark could not be drawn
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(typeof res.reason).toBe('string');
  });
});
