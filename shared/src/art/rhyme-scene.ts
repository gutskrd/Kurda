/**
 * Rhyme while it is played: the two songbirds and the bough of its cover (game-covers.ts), each on its own, so the app
 * can seat them on a page of any width and let a bird hop as it says a word. What they say is written by the app.
 */
import { form, tones } from './cutout.js';
import { GREEN, RHYME, RHYME_BIRDS, WOOD } from './game-covers.js';
import { songbird } from './songbird.js';
import { Drawing, n, tint } from './svg.js';

/** A bird's picture in units: its width and height, and where its feet stand in it. */
export const RHYME_BIRD = { width: 64, height: 40, feet: { x: 40, y: 37 } } as const;
/** The bough's height in units, and how far under its picture's top the birds' feet stand. */
export const RHYME_BOUGH = { height: 38, perch: 10 } as const;

/** The colour of the ending a rhyme shares, on paper. */
export const RHYME_ENDING = RHYME;

/** One of the two birds, `scale` pixels to the unit: the first looks right, the second left. */
export function rhymeBirdSvg({ bird, scale, idPrefix }: { bird: 0 | 1; scale: number; idPrefix: string }): string {
  const { width, height, feet } = RHYME_BIRD;
  const dr = new Drawing(idPrefix);
  dr.add(bird === 0 ? `<g transform="translate(${feet.x} ${feet.y})">` : `<g transform="translate(${width - feet.x} ${feet.y}) scale(-1 1)">`);
  songbird(dr, RHYME_BIRDS[bird], bird === 0 ? 1 : -1);
  dr.add('</g>');
  return sheet(dr, width, height, scale);
}

/** The bough from edge to edge of a page `width` units wide, with its leaves. */
export function rhymeBoughSvg({ width: w, scale, idPrefix }: { width: number; scale: number; idPrefix: string }): string {
  const dr = new Drawing(idPrefix);
  const x = (share: number): string => n(w * share);
  form(dr, `M-6 13C${x(0.2)} 5 ${x(0.38)} 7 ${x(0.5)} 8.5C${x(0.67)} 10 ${x(0.86)} 6 ${n(w + 6)} -3V5C${x(0.86)} 14 ${x(0.67)} 17.6 ${x(0.5)} 16.6C${x(0.38)} 15.6 ${x(0.12)} 13 -6 22Z`, WOOD, 2.6, 1.4);
  const leaf = (at: number, y: number, d: string, hex: string): void => {
    dr.add(`<g transform="translate(${x(at)} ${n(y)})">`);
    form(dr, d, tones(hex), 1.6, 1.2);
    dr.add('</g>');
  };
  leaf(0.1, 15.4, 'M0 0C-4 7 -2 13 4 16C8 11 7 4 0 0Z', GREEN);
  leaf(0.48, 14.8, 'M0 0C-2 6 1 10 6 11C8 6 5 2 0 0Z', tint(GREEN, 0.12));
  leaf(0.84, 11, 'M0 0C4 7 10 9 15 7C13 1 7 -2 0 0Z', GREEN);
  return sheet(dr, w, RHYME_BOUGH.height, scale);
}

/** A drawing of any shape as its own picture; it is decoration, so it carries no title. */
function sheet(dr: Drawing, width: number, height: number, scale: number): string {
  const { defs, body } = dr.parts();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width * scale)}" height="${n(height * scale)}" viewBox="0 0 ${n(width)} ${n(height)}">${defs}${body}</svg>`;
}
