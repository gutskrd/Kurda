import { describe, expect, it } from 'vitest';
import { HUE_NAMES, HUES } from '../hues.js';
import { contrastRatio } from '../letter-paper.js';
import { fadedInk, oldStampLook, oldStampSvg } from './old-stamp.js';
import { stampBox, stampSize } from './stamp.js';

const BOOK = ['M232,48H160a40,40,0,0,0-32,16A40,40,0,0,0,96,48H24V208H232Z'];
const drawn = (over: Partial<Parameters<typeof oldStampSvg>[0]> = {}) =>
  oldStampSvg({ width: 112, scheme: 'light', hue: 'green', glyph: BOOK, glyphBox: 256, seed: 'lessons', ...over });

describe('the old stamp', () => {
  it('prints its word at 7:1 on the aged paper in both schemes', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const look = oldStampLook(scheme);
      expect(contrastRatio(look.ink, look.paper), scheme).toBeGreaterThanOrEqual(7);
    }
  });

  it('keeps a game stamp’s proportions and draws the box its glow needs', () => {
    const { svg, height, pad, art } = drawn();
    expect({ height, pad, art }).toEqual(stampSize(112));
    const look = oldStampLook('light');
    const box = stampBox(112, height, look.strength, look.reach);
    expect(svg).toContain(`width="${box.width}" height="${box.height}"`);
  });

  it('fades every hue’s cover, so none is printed at the interface’s full colour', () => {
    for (const hue of HUE_NAMES) expect(fadedInk(hue)).not.toBe(HUES.light[hue].base);
  });

  it('draws the same stamp for the same seed, and another for another seed', () => {
    expect(drawn().svg).toBe(drawn().svg);
    expect(drawn({ seed: 'games' }).svg).not.toBe(drawn().svg);
  });

  it('strikes the postmark over the corner it is given', () => {
    const ringX = (svg: string) => Number(/<circle cx="([\d.]+)" cy="[\d.]+" r="[\d.]+" stroke-width="1.6"/.exec(svg)?.[1]);
    expect(ringX(drawn({ postmark: 'left' }).svg)).toBeLessThan(56);
    expect(ringX(drawn({ postmark: 'right' }).svg)).toBeGreaterThan(56);
  });

  it('refuses a hue it does not know and a missing glyph', () => {
    expect(() => drawn({ hue: 'toString' as never })).toThrow(RangeError);
    expect(() => drawn({ glyph: [] })).toThrow(RangeError);
  });
});
