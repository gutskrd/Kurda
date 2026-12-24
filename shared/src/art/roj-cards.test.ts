import { describe, expect, it } from 'vitest';
import { GARDEN_THEMES, GARDEN_THEME_KINDS } from '../garden-themes.js';
import { contrastRatio } from '../letter-paper.js';
import { PATH_LANDS } from '../path-world.js';
import { ROJ_CARDS } from '../roj.js';
import { ROJ_CARD_SKY, rojCardInk, rojCardSvg } from './roj-cards.js';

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

  it('has an ink for its words that reads on its sky, whatever look a garden is in', () => {
    expect(contrastRatio(ROJ_CARD_SKY, rojCardInk({ of: 'chapter' }))).toBeGreaterThan(7);
    for (const theme of GARDEN_THEMES) {
      const top = / stop-color="(#[0-9a-f]{6})"/i.exec(rojCardSvg({ of: 'garden', theme }))![1]!;
      expect(contrastRatio(top, rojCardInk({ of: 'garden', theme })), theme).toBeGreaterThan(4.5);
      expect(contrastRatio(GARDEN_THEME_KINDS[theme].sky, rojCardInk({ of: 'garden', theme })), theme).toBeGreaterThan(3);
    }
  });
});
