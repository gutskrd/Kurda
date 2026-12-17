import { describe, expect, it } from 'vitest';
import { TABLE, TABLE_CLOTH } from '../impostor/table';
import { EVENT_THEME_PACKS } from './eventThemes';

/** Violet to magenta: the colours the app no longer wears, in `#rrggbb` or `rgba(r, g, b, a)`. */
function isViolet(colour: string): boolean {
  const rgb = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(colour);
  const [r, g, b] = rgb ? [1, 2, 3].map((i) => Number(rgb[i])) : [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
  const max = Math.max(r!, g!, b!);
  const chroma = max - Math.min(r!, g!, b!);
  if (chroma < 8) return false;
  const hue = 60 * (max === r ? ((g! - b!) / chroma + 6) % 6 : max === g ? (b! - r!) / chroma + 2 : (r! - g!) / chroma + 4);
  return hue >= 250 && hue <= 330;
}

describe('the app’s game table and event themes', () => {
  it('catch a violet when one is there', () => {
    expect(['#8A5BD6', '#3b2f63', 'rgba(143, 107, 255, 0.4)'].every(isViolet)).toBe(true);
    expect(['#32d46b', '#1f3840', 'rgba(238, 245, 247, 0.72)'].some(isViolet)).toBe(false);
  });

  it('lay the night table in slate and the one green, never violet', () => {
    expect([...Object.values(TABLE), ...TABLE_CLOTH].filter(isViolet)).toEqual([]);
  });

  it('dress no event in violet', () => {
    for (const pack of Object.values(EVENT_THEME_PACKS)) expect([pack.accent, ...pack.bannerColors, pack.ink].filter(isViolet), pack.key).toEqual([]);
  });
});
