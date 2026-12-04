import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../letter-paper.js';
import { CAN_DO_INK, CAN_DO_PAPER, CAN_DO_TOYS, canDoArt, canDoStampLayout, canDoStampSvg } from './can-do.js';

describe('the toys a guest can play with', () => {
  it('draws each toy as three hidden pictures of the size asked, the same every time', () => {
    for (const toy of CAN_DO_TOYS) {
      const art = canDoArt(toy, { size: 96 });
      for (const layer of [art.shadow, art.body, art.part]) {
        expect(layer).toMatch(/^<svg [^>]*width="96" height="96" viewBox="0 0 120 120" aria-hidden="true"/);
      }
      expect(canDoArt(toy, { size: 96 })).toEqual(art);
      expect([...art.pivot, ...art.rest].every((v) => v > 0 && v < 120), toy).toBe(true);
    }
  });

  it('gives the dictionary’s clip its own id per size, since a page shares one id space', () => {
    const ids = (svg: string) => [...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    const small = ids(canDoArt('dictionary', { size: 80 }).body);
    expect(small).toHaveLength(1);
    expect(small).not.toEqual(ids(canDoArt('dictionary', { size: 120 }).body));
  });

  it('prints the word at 7:1 on the stamp in both schemes', () => {
    for (const scheme of ['light', 'dark'] as const) expect(contrastRatio(CAN_DO_INK, CAN_DO_PAPER[scheme]), scheme).toBeGreaterThanOrEqual(7);
  });

  it('stands the toy in the window and lets it rise out over the stamp’s top', () => {
    for (const width of [88, 104, 128]) {
      const { pad, window, toy, rise, height } = canDoStampLayout(width);
      const foot = toy.top + (toy.size * 104) / 120;
      expect(foot).toBeGreaterThan(window.y + window.height * 0.75);
      expect(foot).toBeLessThan(window.y + window.height);
      expect(rise).toBeGreaterThan(0);
      expect(toy.left).toBeGreaterThanOrEqual(-pad);
      expect(height).toBeGreaterThan(window.y + window.height);
    }
  });

  it('makes room for larger words without moving the window', () => {
    const plain = canDoStampLayout(112);
    const large = canDoStampLayout(112, 1.3);
    expect(large.height).toBeGreaterThan(plain.height);
    expect(large.window).toEqual(plain.window);
    expect(canDoStampLayout(112, 0.8).height).toBe(plain.height);
  });

  it('draws the stamp the size its glow needs, and refuses what it does not know', () => {
    const { svg, inset, layout } = canDoStampSvg({ toy: 'games', width: 112, scheme: 'light' });
    expect(svg).toContain(`width="${112 + inset * 2}" height="${layout.height + inset * 2}"`);
    expect(() => canDoArt('chess' as never)).toThrow(RangeError);
    expect(() => canDoStampSvg({ toy: 'chess' as never, width: 112, scheme: 'light' })).toThrow(RangeError);
    expect(() => canDoArt('games', { size: 0 })).toThrow(RangeError);
  });
});
