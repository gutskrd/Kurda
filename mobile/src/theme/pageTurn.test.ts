import { describe, expect, it } from 'vitest';
import { foldAt, inTheAir } from './pageTurn';

const W = 393;
const H = 852;
/** Where the page's roll crosses the height `y`, as x. */
const crosses = (t: number, y: number, h = H): number => {
  const { n, c, r } = foldAt(t, W, h, y);
  return (c + r - n[1] * y) / n[0];
};

describe('foldAt', () => {
  it('leaves a page at rest untouched and takes a turned one away with its shadow', () => {
    for (const y of [40, 300, 600, 840]) {
      const flat = foldAt(0, W, H, y);
      // No corner of the page lies past the fold.
      for (const [x, at] of [[W, 0], [W, H]] as const) expect(x * flat.n[0] + at * flat.n[1]).toBeLessThanOrEqual(flat.c + 0.5);
      expect(crosses(1, y)).toBeLessThan(-0.15 * W);
    }
  });

  it('goes one way only as the finger does', () => {
    for (const y of [40, 600]) {
      const run = Array.from({ length: 51 }, (_, i) => crosses(i / 50, y));
      run.slice(1).forEach((x, i) => expect(x).toBeLessThan(run[i]!));
    }
  });

  it('lifts the corner nearest the finger', () => {
    expect(foldAt(0.3, W, H, 700).n[1]).toBeGreaterThan(0);
    expect(foldAt(0.3, W, H, 100).n[1]).toBeLessThan(0);
  });

  it('keeps the corner of a long sheet close to the finger', () => {
    expect(crosses(0, 300, 1600)).toBeLessThanOrEqual(W * 1.35 + 0.5);
  });
});

describe('inTheAir', () => {
  it('is the page being left, or the one coming back', () => {
    expect(inTheAir(0.25, 3)).toEqual({ page: 0, t: 0.25 });
    expect(inTheAir(1.75, 3)).toEqual({ page: 1, t: 0.75 });
  });

  it('is none at rest, and none past either end', () => {
    for (const at of [0, 1, 2, -0.2, 2.2]) expect(inTheAir(at, 3).page).toBe(-1);
  });
});
