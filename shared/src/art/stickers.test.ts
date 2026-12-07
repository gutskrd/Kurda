import { describe, expect, it } from 'vitest';
import { STICKERS } from '../letter-paper.js';
import { STICKER_LABELS, stickerInner, stickerSvg } from './stickers.js';

describe('the stickers', () => {
  it('draws every sticker as a small, plain drawing any number of which can share a page', () => {
    for (const kind of STICKERS) {
      const svg = stickerSvg({ kind });
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"')).toBe(true);
      // no ids to collide, nothing a phone draws unlike a browser
      expect(svg).not.toMatch(/\sid=|<(filter|mask|pattern|text|style|image)\b|url\(/);
      expect(svg.length).toBeLessThan(6000);
      expect(STICKER_LABELS[kind].length).toBeGreaterThan(2);
    }
  });

  it('hides a sticker from screen readers unless it is given a name', () => {
    expect(stickerSvg({ kind: 'heart' })).toContain('aria-hidden="true"');
    const named = stickerSvg({ kind: 'heart', title: 'Dil <3' });
    expect(named).toContain('role="img"');
    expect(named).toContain('<title>Dil &lt;3</title>');
  });

  it('gives the drawing alone, to set inside another', () => {
    const inner = stickerInner('tea');
    expect(inner.startsWith('<g')).toBe(true);
    expect(inner).not.toContain('<svg');
  });

  it('refuses a sticker it has no picture for', () => {
    expect(() => stickerSvg({ kind: 'skull' as never })).toThrow(RangeError);
  });
});
