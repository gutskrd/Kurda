/** Hevalo's portrait, scripts/brand/hevalo.png, with his neck drawn on past the end of the picture, for every logo he leans into. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

/** The circle round his antlers, ears and chin in his own picture. */
export const HEAD = { x: 369, y: 289, r: 385 };
/** How many rows of neck are drawn on under his picture. */
const NECK = 700;

/** His last row again and again, each a little wider, as the neck widens there. */
export async function withNeck() {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'hevalo.png');
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const span = (y) => {
    const seen = Array.from({ length: w }, (_, x) => x).filter((x) => data[(y * w + x) * 4 + 3] > 128);
    return [seen[0], seen[seen.length - 1]];
  };
  const [last, before] = [span(h - 2), span(h - 42)];
  const [left, right] = [(before[0] - last[0]) / 40, (last[1] - before[1]) / 40];
  const pad = Math.ceil(NECK * Math.max(left, right));
  const wide = w + 2 * pad;
  const out = Buffer.alloc(wide * (h + NECK) * 4);
  for (let y = 0; y < h; y++) data.copy(out, (y * wide + pad) * 4, y * w * 4, (y + 1) * w * 4);
  const row = (h - 2) * w;
  for (let i = -1; i < NECK; i++) {
    const [a, b] = [last[0] - left * (i + 1), last[1] + right * (i + 1)];
    for (let x = Math.floor(a); x <= Math.ceil(b); x++) {
      const from = Math.round(last[0] + ((x - a) / (b - a)) * (last[1] - last[0]));
      const at = ((h + i) * wide + pad + x) * 4;
      data.copy(out, at, (row + Math.min(last[1] - 1, Math.max(last[0] + 1, from))) * 4, (row + Math.min(last[1] - 1, Math.max(last[0] + 1, from)) + 1) * 4);
      out[at + 3] = Math.round(255 * Math.min(1, Math.max(0, x - a + 0.5), Math.max(0, b - x + 0.5)));
    }
  }
  return { png: await sharp(out, { raw: { width: wide, height: h + NECK, channels: 4 } }).png().toBuffer(), width: wide, height: h + NECK, pad };
}
