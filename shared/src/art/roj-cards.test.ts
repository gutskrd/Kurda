import { describe, expect, it } from 'vitest';
import { PATH_LANDS } from '../path-world.js';
import { ROJ_CARDS } from '../roj.js';
import { ROJ_CARD_INK, ROJ_CARD_SKY, rojCardSvg } from './roj-cards.js';

const luma = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

describe('the cards of what someone finished or grew', () => {
  it('paints each one in the Roj frame, small enough to draw at once', () => {
    for (const of of ROJ_CARDS) {
      const svg = rojCardSvg({ of, width: 360, height: 640 });
      expect(svg).toMatch(/^<svg [^>]*width="360" height="640" viewBox="0 0 1000 1778"/);
      expect(svg).not.toMatch(/NaN|undefined|<filter|<text|<title/);
      expect(svg.length, of).toBeLessThan(of === 'road' ? 80_000 : 45_000);
    }
  });

  it('paints every chapter in its own land, and one past the last again from the first', () => {
    const chapters = PATH_LANDS.map((_, unit) => rojCardSvg({ of: 'chapter', unit }));
    expect(new Set(chapters).size).toBe(PATH_LANDS.length);
    expect(rojCardSvg({ of: 'chapter', unit: PATH_LANDS.length })).toBe(chapters[0]);
  });

  it('keeps every part’s ids apart, so two of them can be on the screen at once', () => {
    const ids = (svg: string) => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
    for (const of of ROJ_CARDS) {
      const all = ids(rojCardSvg({ of }));
      expect(new Set(all).size, of).toBe(all.length);
      for (const other of ROJ_CARDS) if (other !== of) expect(ids(rojCardSvg({ of: other })).filter((id) => all.includes(id))).toEqual([]);
    }
  });

  it('has an ink for its words that reads on its sky', () => {
    expect((luma(ROJ_CARD_SKY) + 0.05) / (luma(ROJ_CARD_INK) + 0.05)).toBeGreaterThan(7);
  });
});
