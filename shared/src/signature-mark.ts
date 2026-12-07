import { DEER_MARK_VIEW, deerMarkPath } from './art/deer-mark.js';

/**
 * The mark on a picture its poster made: the deer and their @handle on a dark pill in the bottom-right corner. The server
 * burns it in and the photo editor shades the same corner, so both size it here and cannot drift apart.
 */

/** Pill height as a share of the picture's shorter edge, held between readable and unobtrusive. */
const SCALE = 0.055;
const MIN_HEIGHT = 22;
const MAX_HEIGHT = 56;
/** Distance from the bottom-right corner, as a share of the shorter edge. */
const INSET = 0.028;

/** The face the server draws the handle in, installed with the api image. */
export const SIGNATURE_FONT = 'DejaVu Sans';
export const SIGNATURE_FONT_WEIGHT = 700;

/**
 * How far each character a handle can hold advances in that face, in ems, so the pill fits the name without drawing it
 * first. Anything else counts as the widest, so an unexpected character widens the pill rather than spilling out of it.
 */
const ADVANCE: Readonly<Record<string, number>> = {
  '@': 1, a: 0.675, b: 0.716, c: 0.593, d: 0.716, e: 0.678, f: 0.435, g: 0.716, h: 0.712, i: 0.343, j: 0.343, k: 0.665,
  l: 0.343, m: 1.042, n: 0.712, o: 0.687, p: 0.716, q: 0.716, r: 0.493, s: 0.595, t: 0.478, u: 0.712, v: 0.652, w: 0.924,
  x: 0.645, y: 0.652, z: 0.582, '0': 0.696, '1': 0.696, '2': 0.696, '3': 0.696, '4': 0.696, '5': 0.696, '6': 0.696,
  '7': 0.696, '8': 0.696, '9': 0.696, _: 0.5, '.': 0.38, ç: 0.593, ê: 0.678, î: 0.343, ş: 0.595, û: 0.712,
};
const WIDEST = 1.042;

/** The handle's width in ems, as drawn. */
export function handleEms(handle: string): number {
  let ems = 0;
  for (const ch of handle) ems += ADVANCE[ch] ?? WIDEST;
  return ems;
}

export interface SignatureLayout {
  /** The pill's size and its top-left corner on the picture. */
  w: number;
  h: number;
  x: number;
  y: number;
  /** The deer's square and where it sits inside the pill. */
  glyph: number;
  glyphX: number;
  glyphY: number;
  /** The handle's size and baseline inside the pill. */
  font: number;
  textX: number;
  textY: number;
}

/** Where the mark for `username` (without the @) goes on a picture of this size, and how it is laid out inside. */
export function signatureLayout(width: number, height: number, username: string): SignatureLayout {
  const shortEdge = Math.min(width, height);
  const h = Math.round(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, shortEdge * SCALE)));
  const pad = Math.round(h * 0.36);
  const glyph = Math.round(h * 0.6);
  const gap = Math.round(h * 0.2);
  const font = Math.round(h * 0.44);
  const textX = pad + glyph + gap;
  const w = textX + Math.ceil(handleEms(`@${username}`) * font) + pad;
  const inset = Math.round(shortEdge * INSET);
  return {
    w,
    h,
    x: Math.max(0, width - w - inset),
    y: Math.max(0, height - h - inset),
    glyph,
    glyphX: pad,
    glyphY: Math.round((h - glyph) / 2),
    font,
    textX,
    // The baseline that centres lowercase and capitals together in the pill.
    textY: Math.round(h * 0.5 + font * 0.36),
  };
}

/** Escapes a value for SVG text or an attribute; the name is validated on input, but the drawing must not trust it. */
function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** The mark as a standalone SVG the size of the pill: a dark pill with a faint edge so it reads on any photo. */
export function signatureSvg(layout: SignatureLayout, username: string): string {
  const { w, h, glyph, glyphX, glyphY, font, textX, textY } = layout;
  const scale = glyph / DEER_MARK_VIEW;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<rect width="${w}" height="${h}" rx="${h / 2}" fill="rgba(8,10,14,0.55)"/>`
    + `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="${(h - 1) / 2}" fill="none" stroke="rgba(255,255,255,0.14)"/>`
    + `<path transform="translate(${glyphX} ${glyphY}) scale(${scale})" d="${deerMarkPath()}" fill="rgba(255,255,255,0.96)"/>`
    + `<text x="${textX}" y="${textY}" font-family="${SIGNATURE_FONT}, sans-serif" font-weight="${SIGNATURE_FONT_WEIGHT}" font-size="${font}"`
    + ` fill="rgba(255,255,255,0.96)">@${escapeXml(username)}</text></svg>`;
}
