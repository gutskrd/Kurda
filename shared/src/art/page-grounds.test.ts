import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../letter-paper.js';
import { PAGE_GROUNDS, PAGE_GROUND_LOOK, pageGroundReach, pageGroundSvg } from './page-grounds.js';

const INK = { light: '#FFFFFF', dark: '#17242B' };
const PHONE = { width: 393, height: 852, bed: 164, rail: 64 };
const TILE = { width: 120, height: 150 };

describe('the painted pages', () => {
  it('are drawn in flat planes at every size, light enough to draw while swiping', () => {
    for (const ground of PAGE_GROUNDS) {
      for (const box of [PHONE, { ...PHONE, low: true }, { width: 320, height: 568, bed: 150, rail: 64 }, TILE]) {
        const svg = pageGroundSvg({ ground, ...box });
        expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 1000 /);
        expect(svg).not.toMatch(/NaN|undefined|Infinity|Gradient|filter|mask|pattern|<text/);
        expect(svg.length, ground).toBeLessThan(42_000);
      }
    }
  });

  it('are the same every time, so a page never changes as it is swiped back to', () => {
    for (const ground of PAGE_GROUNDS) expect(pageGroundSvg({ ground, ...PHONE })).toBe(pageGroundSvg({ ground, ...PHONE }));
  });

  it('carry ink that is easy to read on their colour', () => {
    for (const ground of PAGE_GROUNDS) {
      const { colour, ink } = PAGE_GROUND_LOOK[ground];
      expect(contrastRatio(colour, INK[ink]), ground).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('leave words more than half a phone, and nearly all of it when they are many', () => {
    const free = PHONE.height - PHONE.bed;
    for (const ground of PAGE_GROUNDS) {
      const full = pageGroundReach(ground, PHONE);
      const low = pageGroundReach(ground, { ...PHONE, low: true });
      expect((free - full.top - full.foot) / free, ground).toBeGreaterThan(0.5);
      expect((free - low.top - low.foot) / free, ground).toBeGreaterThan(0.75);
    }
  });

  it('are painted on past both sides for a page that is seen wider, the middle unchanged', () => {
    for (const ground of PAGE_GROUNDS) {
      const wide = pageGroundSvg({ ground, ...PHONE, low: true, beside: 140 });
      const plain = pageGroundSvg({ ground, ...PHONE, low: true });
      expect(wide).toMatch(/^<svg [^>]*width="673" height="852" viewBox="-356\.\d+ 0 1712\.\d+ /);
      expect(wide.replace(/^<svg [^>]*>/, '')).toBe(plain.replace(/^<svg [^>]*>/, ''));
    }
  });

  it('refuse a box without a size', () => {
    expect(() => pageGroundSvg({ ground: 'kilim', width: 0, height: 100 })).toThrow(RangeError);
  });
});
