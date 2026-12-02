import { describe, expect, it } from 'vitest';
import { SLIDESHOW_DOTS, slideDots } from './slideshow.js';

const sizes = (total: number, index: number) => slideDots(total, index).map((d) => (d.on ? `[${d.index}]` : `${d.index}${d.size[0]}`));

describe('a slideshow’s dots', () => {
  it('gives every picture a dot up to seven, all full size', () => {
    expect(SLIDESHOW_DOTS).toBe(7);
    expect(sizes(3, 1)).toEqual(['0f', '[1]', '2f']);
    expect(slideDots(7, 6).every((d) => d.size === 'full')).toBe(true);
    expect(slideDots(0, 0)).toEqual([]);
  });

  it('slides a window of seven along a longer one, smaller toward an end with more beyond', () => {
    expect(sizes(12, 0)).toEqual(['[0]', '1f', '2f', '3f', '4f', '5n', '6f']);
    expect(slideDots(12, 0).map((d) => d.size)).toEqual(['full', 'full', 'full', 'full', 'full', 'near', 'far']);
    expect(slideDots(12, 6).map((d) => d.index)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(slideDots(12, 6).map((d) => d.size)).toEqual(['far', 'near', 'full', 'full', 'full', 'near', 'far']);
    expect(slideDots(12, 11).map((d) => d.index)).toEqual([5, 6, 7, 8, 9, 10, 11]);
    expect(slideDots(12, 11).map((d) => d.size)).toEqual(['far', 'near', 'full', 'full', 'full', 'full', 'full']);
    expect(slideDots(30, 15).filter((d) => d.on).map((d) => d.index)).toEqual([15]);
  });

  it('keeps a place past either end inside the slideshow', () => {
    expect(slideDots(4, 9).find((d) => d.on)?.index).toBe(3);
    expect(slideDots(4, -2).find((d) => d.on)?.index).toBe(0);
  });
});
