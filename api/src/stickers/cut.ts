/**
 * Makes a sticker of what somebody sent: a photo cut in one of the shapes or along the line they drew round something
 * (shared/src/own-stickers.ts), or a drawing of theirs. Either comes out as the app's own stickers look, cut from paper
 * with a white edge and a soft shade under it, filling a square of `STICKER_SIDE` with nothing round it. What was cut
 * away is gone from the picture: it is neither stored nor sent to anyone.
 */
import sharp from 'sharp';
import { CUT_BOX, cutPath, drawnStickerSvg, type PaperStroke, type StickerCut } from '@kurda/shared';
import { IMAGE_TIMEOUT_SECONDS, processImage, type ProcessResult } from '../media/imageProcess.js';
import type { MediaLimits } from '../media/mediaLimits.js';

/** A finished sticker's side, px: sharp at the size one is sent in a chat on any phone. */
export const STICKER_SIDE = 512;
/** The side the cut is made at. */
const WORK_SIDE = 1024;
/** The most a photo may take between the two steps, bytes: it is stored nowhere. */
const WORK_BYTES = 6 * 1024 * 1024;
/** The white edge, and the room its shade needs beyond it, px. */
const EDGE = 10;
const SHADE = { drop: 3, soft: 4, dark: 0.24 } as const;
const ROOM = EDGE + 10;
const PAPER = [255, 253, 248] as const;
const SHADE_COLOR = [43, 33, 24] as const;
const QUALITIES = [86, 76, 66, 54, 42];
/** How see-through a pixel may be and still count as part of what was cut or drawn, of 255. */
const THERE = 24;

interface Pixels {
  data: Buffer;
  width: number;
  height: number;
}

/** A photo cut: it lies whole and in the middle of the square the cut is drawn in, and what is cut beside it is not there. */
export async function cutSticker(photo: Buffer, cut: StickerCut, limits: MediaLimits): Promise<ProcessResult> {
  const upright = await processImage(photo, { maxDimension: WORK_SIDE, maxStoredBytes: WORK_BYTES, allowedTypes: limits.allowedTypes });
  if (!upright.ok) return upright;
  const mask = `<svg xmlns="http://www.w3.org/2000/svg" width="${WORK_SIDE}" height="${WORK_SIDE}" viewBox="0 0 ${CUT_BOX} ${CUT_BOX}"><path d="${cutPath(cut)}" fill="#fff"/></svg>`;
  const laidWhole = await sharp(upright.webp).ensureAlpha().resize({ width: WORK_SIDE, height: WORK_SIDE, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 1 }).toBuffer();
  const { data, info } = await sharp(laidWhole)
    .composite([{ input: Buffer.from(mask), blend: 'dest-in' }])
    .raw()
    .timeout({ seconds: IMAGE_TIMEOUT_SECONDS })
    .toBuffer({ resolveWithObject: true });
  return finished({ data, width: info.width, height: info.height }, limits);
}

/** A drawing as a picture on nothing, which `outlineDrawing` makes a sticker of. */
export const drawingPng = (strokes: readonly PaperStroke[]): Promise<Buffer> =>
  sharp(Buffer.from(drawnStickerSvg(strokes, WORK_SIDE))).timeout({ seconds: IMAGE_TIMEOUT_SECONDS }).png({ compressionLevel: 6 }).toBuffer();

export async function outlineDrawing(png: Buffer, limits: MediaLimits): Promise<ProcessResult> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return finished({ data, width: info.width, height: info.height }, limits);
}

/** What is there, as large as the square allows, on its white paper with the shade under it. */
async function finished(from: Pixels, limits: MediaLimits): Promise<ProcessResult> {
  const box = boxOfWhatIsThere(from);
  if (!box) return { ok: false, reason: 'nothing-there' };
  const inside = STICKER_SIDE - ROOM * 2;
  const placed = await sharp(from.data, { raw: { width: from.width, height: from.height, channels: 4 } })
    .extract(box)
    .resize({ width: inside, height: inside, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: ROOM, bottom: ROOM, left: ROOM, right: ROOM, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .raw()
    .toBuffer();
  const paper = paperUnder(placed);
  const shade = await sharp(Buffer.from(paper.map((v) => Math.round(v * 255))), { raw: { width: STICKER_SIDE, height: STICKER_SIDE, channels: 1 } })
    .blur(SHADE.soft)
    .extractChannel(0)
    .raw()
    .toBuffer();
  const picture = sharp(laid(placed, paper, shade), { raw: { width: STICKER_SIDE, height: STICKER_SIDE, channels: 4 } });
  for (const quality of QUALITIES) {
    const webp = await picture.clone().webp({ quality, alphaQuality: 90, effort: 4, smartSubsample: true }).toBuffer();
    if (webp.length <= limits.maxStoredBytes) return { ok: true, webp, contentType: 'image/webp', width: STICKER_SIDE, height: STICKER_SIDE, bytes: webp.length };
  }
  return { ok: false, reason: 'too-large-after-compression' };
}

/** The smallest box round everything that is there; null when there is nothing, or no more than a dot. */
function boxOfWhatIsThere({ data, width, height }: Pixels): { left: number; top: number; width: number; height: number } | null {
  let [left, top, right, foot] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3]! < THERE) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      foot = y;
    }
  }
  const [wide, high] = [right - left + 1, foot - top + 1];
  return Math.max(wide, high) < width * 0.04 ? null : { left, top, width: Math.max(1, wide), height: Math.max(1, high) };
}

/** How much of each pixel is paper, 0…1: everything within `EDGE` of what is there, and whatever that shuts in. */
function paperUnder(rgba: Buffer): Float32Array {
  const side = STICKER_SIDE;
  const far = distances(rgba);
  const paper = new Float32Array(side * side);
  for (let i = 0; i < paper.length; i += 1) paper[i] = Math.min(1, Math.max(0, EDGE + 0.5 - far[i]!));
  // From the outside in; what is never reached is a hole inside a drawing, which is paper too.
  const outside = new Uint8Array(side * side);
  const next = [0];
  outside[0] = 1;
  for (let i = next.pop(); i !== undefined; i = next.pop()) {
    const x = i % side;
    for (const at of [x > 0 ? i - 1 : -1, x < side - 1 ? i + 1 : -1, i - side, i + side]) {
      if (at < 0 || at >= paper.length || outside[at] || paper[at]! >= 0.5) continue;
      outside[at] = 1;
      next.push(at);
    }
  }
  for (let i = 0; i < paper.length; i += 1) {
    const x = i % side;
    const touched = outside[i] || (x > 0 && outside[i - 1]) || (x < side - 1 && outside[i + 1]) || outside[i - side] || outside[i + side];
    if (!touched) paper[i] = 1;
  }
  return paper;
}

/** How far each pixel is from what is there, px: the exact distance, found a row and then a column at a time. */
function distances(rgba: Buffer): Float32Array {
  const side = STICKER_SIDE;
  const far = new Float32Array(side * side);
  for (let i = 0; i < far.length; i += 1) {
    const there = rgba[i * 4 + 3]! / 255;
    // half a pixel of cover is the line itself, so an edge keeps the smoothness it was drawn with
    far[i] = there >= 0.98 ? 0 : there * 255 >= THERE ? (1 - there) ** 2 : 1e9;
  }
  const row = new Float32Array(side);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) row[x] = far[y * side + x]!;
    nearest(row, (x, d) => { far[y * side + x] = d; });
  }
  for (let x = 0; x < side; x += 1) {
    for (let y = 0; y < side; y += 1) row[y] = far[y * side + x]!;
    nearest(row, (y, d) => { far[y * side + x] = Math.sqrt(d); });
  }
  return far;
}

/** One line of the distance: the lowest of the parabolas standing on each of its values. */
function nearest(f: Float32Array, put: (at: number, squared: number) => void): void {
  const count = f.length;
  const feet = new Int32Array(count);
  const from = new Float64Array(count + 1);
  let k = 0;
  from[0] = -Infinity;
  from[1] = Infinity;
  const meet = (q: number, p: number): number => (f[q]! + q * q - (f[p]! + p * p)) / (2 * q - 2 * p);
  for (let q = 1; q < count; q += 1) {
    let s = meet(q, feet[k]!);
    while (s <= from[k]!) s = meet(q, feet[(k -= 1)]!);
    feet[(k += 1)] = q;
    from[k] = s;
    from[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < count; q += 1) {
    while (from[k + 1]! < q) k += 1;
    put(q, (q - feet[k]!) ** 2 + f[feet[k]!]!);
  }
}

/** The shade, the paper over it and the picture over that, in one. */
function laid(picture: Buffer, paper: Float32Array, shade: Buffer): Buffer {
  const side = STICKER_SIDE;
  const out = Buffer.alloc(side * side * 4);
  for (let i = 0; i < paper.length; i += 1) {
    const above = i - SHADE.drop * side;
    const dark = above >= 0 ? (shade[above]! / 255) * SHADE.dark : 0;
    const [white, art] = [paper[i]!, picture[i * 4 + 3]! / 255];
    const [seenArt, seenPaper] = [art, white * (1 - art)];
    const seenShade = dark * (1 - white) * (1 - art);
    const all = seenArt + seenPaper + seenShade;
    if (all <= 0) continue;
    for (let c = 0; c < 3; c += 1) out[i * 4 + c] = Math.round((picture[i * 4 + c]! * seenArt + PAPER[c]! * seenPaper + SHADE_COLOR[c]! * seenShade) / all);
    out[i * 4 + 3] = Math.round(all * 255);
  }
  return out;
}
