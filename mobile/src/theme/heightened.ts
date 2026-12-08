/**
 * The palette under the system's Increase Contrast setting: secondary text at 7:1 and the edges of fields, tracks and
 * hairlines drawn in the page's ink, every other colour as the scheme has it. Pure; no React imports.
 */
import { AAA_NORMAL, hexToRgb } from '../a11y/contrast';
import { ensureContrast } from '../a11y/ensureContrast';
import type { Palette } from './palette';

function inkAt(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

// One derived palette per source palette, so a screen re-rendering keeps the same object and its memoised styles.
const derived = new WeakMap<Palette, Palette>();

export function heightened(palette: Palette): Palette {
  const known = derived.get(palette);
  if (known) return known;
  const ink = palette.textPrimary;
  const result: Palette = {
    ...palette,
    // Clear 7:1 on the page and on a card alike; both lie on the same side of the ink, so the second pass only darkens (or lightens) further.
    textSecondary: ensureContrast(ensureContrast(palette.textSecondary, palette.background, AAA_NORMAL), palette.surface, AAA_NORMAL),
    separator: inkAt(ink, 0.24),
    glassBorder: inkAt(ink, 0.32),
    controlTrack: inkAt(ink, 0.12),
  };
  derived.set(palette, result);
  return result;
}
