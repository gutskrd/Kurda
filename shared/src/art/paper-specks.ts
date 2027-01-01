/**
 * The faint grain of specks in a sheet of paper. A typewriter's own paper is coarser: specks of every size down to dust,
 * dots all of them, since anything longer reads as a hair. The larger ones keep to the margins: beside a letter they would
 * read as its dot or its tail. In page units, for whoever draws the sheet.
 */
import { PAPER_H, PAPER_W, luminance, type PaperColors } from '../letter-paper.js';
import { n3 } from './svg.js';

export interface SpeckStroke {
  d: string;
  color: string;
  opacity: number;
  width: number;
}

/** Specks per page, and their size in page units. */
const SPECKS = 90;
const SPECK = 2.6;

/** How strongly they show on a pale sheet and on a deep one. */
const GRAIN = 0.16;
const GRAIN_NIGHT = 0.22;

/** A typewriter's paper: how many of each on a page, how large, and how strong. */
const FLECKS = [
  { many: 420, size: 1.7, share: 0.22, large: false },
  { many: 250, size: 2.6, share: 0.38, large: false },
  { many: 60, size: 4, share: 0.62, large: true },
  { many: 14, size: 6, share: 0.78, large: true },
] as const;
const FLECK = '#2a2420';

/** The same specks on every page, each page its own, so the grain stays put as a letter runs onto another. */
function specks(length: number, many: number, seed = 0, margin = PAPER_W): string {
  let d = '';
  for (let page = 0; page * PAPER_H < length; page++) {
    let s = (0x9e3779b9 + page * 0x85ebca6b + seed * 0x2545f491) >>> 0;
    const rand = (): number => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < many; i++) {
      const [x, y] = [Math.round(rand() * PAPER_W), Math.round(page * PAPER_H + rand() * PAPER_H)];
      if (y < length && (x < margin || x > PAPER_W - margin)) d += `M${x} ${y}h0.1`;
    }
  }
  return d;
}

/** The grain of a sheet this long, strokes with round ends; `flecked` is how wide the margins of a typewriter's paper are. */
export function paperSpecks({ sheet, muted }: Pick<PaperColors, 'sheet' | 'muted'>, length: number, flecked: number | false = false): SpeckStroke[] {
  const night = luminance(sheet) < 0.2;
  if (flecked === false || night) return [{ d: specks(length, SPECKS), color: muted, opacity: night ? GRAIN_NIGHT : GRAIN, width: SPECK }];
  return FLECKS.map(({ many, size, share, large }, i) => ({ d: specks(length, many, i + 1, large ? flecked : PAPER_W), color: FLECK, opacity: share, width: size }));
}

/**
 * How a phone lays the same grain on a sheet: one of two pictures of it (mobile/scripts/generate-paper-specks.ts), which
 * every sheet shares, in this colour and as strong as this.
 */
export function paperGrain({ sheet, muted }: Pick<PaperColors, 'sheet' | 'muted'>, typed: boolean): { picture: 'coarse' | 'grain'; color: string; opacity: number } {
  const night = luminance(sheet) < 0.2;
  return typed && !night ? { picture: 'coarse', color: FLECK, opacity: 1 } : { picture: 'grain', color: muted, opacity: night ? GRAIN_NIGHT : GRAIN };
}

export const specksSvg = (grain: readonly SpeckStroke[]): string =>
  grain.map(({ d, color, opacity, width }) => `<path d="${d}" fill="none" stroke="${color}" stroke-opacity="${n3(opacity)}" stroke-width="${n3(width)}" stroke-linecap="round"/>`).join('');
