import { describe, expect, it } from 'vitest';
import { CUT_BOX, CUT_POINTS_MAX, cutPath } from '@kurda/shared';
import { CLOSEST, cutByHand, filledAt, heldIn, lineOver, partInSquare, pixelAt, seenLine, zoomedAt } from './cutFrame';

const WIDE = { width: 1600, height: 800 };
const SIDE = 400;
const ring = (x: number, y: number, r: number, points = 60): number[] =>
  Array.from({ length: points }, (_, i) => (i / points) * Math.PI * 2).flatMap((a) => [x + r * Math.cos(a), y + r * Math.sin(a)]);

describe('a photo under a cut', () => {
  it('is never further away than its cut allows, nor pulled off the square', () => {
    expect(heldIn({ zoom: 0.4, x: 50, y: -90 }, WIDE, SIDE, 1)).toEqual({ zoom: 1, x: expect.closeTo(0), y: expect.closeTo(0) });
    // filling the square, a wide photo moves sideways alone
    expect(heldIn({ zoom: 1, x: 900, y: 900 }, WIDE, SIDE, filledAt(WIDE))).toEqual({ zoom: 2, x: 200, y: expect.closeTo(0) });
    expect(heldIn({ zoom: 99, x: 0, y: 0 }, WIDE, SIDE, 1).zoom).toBe(CLOSEST);
  });

  it('comes closer about the fingers', () => {
    const [before, at] = [{ zoom: 2, x: 30, y: -10 }, { x: 120, y: 60 }];
    const after = zoomedAt(before, 3, at);
    const under = (lie: typeof before) => pixelAt({ x: at.x + SIDE / 2, y: at.y + SIDE / 2 }, lie, WIDE, SIDE).map((v) => Math.round(v * 100) / 100);
    expect(under(after)).toEqual(under(before));
  });

  it('sends the part in the square, whole photo or not', () => {
    expect(partInSquare({ zoom: 1, x: 0, y: 0 }, WIDE, SIDE)).toEqual({ x: 0, y: 0, width: 1600, height: 800 });
    expect(partInSquare({ zoom: 2, x: 0, y: 0 }, WIDE, SIDE)).toEqual({ x: 400, y: 0, width: 800, height: 800 });
    expect(partInSquare({ zoom: 2, x: 200, y: 0 }, WIDE, SIDE)).toMatchObject({ x: 0, width: 800 });
    expect(partInSquare({ zoom: 4, x: 0, y: 0 }, WIDE, SIDE)).toEqual({ x: 600, y: 200, width: 400, height: 400 });
  });

  it('sends what a line goes round, with no more points than are taken, and shows it where it was drawn', () => {
    const made = cutByHand(ring(400, 400, 200, 900), WIDE)!;
    expect(made.part).toMatchObject({ x: 192, y: 192, width: 416, height: 416 });
    expect(made.cut.length / 2).toBeLessThanOrEqual(CUT_POINTS_MAX);
    for (let i = 0; i < made.cut.length; i += 2) expect(Math.abs(Math.hypot(made.cut[i]! - CUT_BOX / 2, made.cut[i + 1]! - CUT_BOX / 2) - 481)).toBeLessThan(3);
    const seen = seenLine(made);
    for (let i = 0; i < seen.length; i += 2) expect(Math.abs(Math.hypot(seen[i]! - 400, seen[i + 1]! - 400) - 200)).toBeLessThan(2);
  });

  it('ends a line at the photo’s edge, and takes a dot or a stroke for nothing', () => {
    const made = cutByHand(ring(0, 400, 300), WIDE)!;
    expect(made.part.x).toBe(0);
    expect(Math.min(...seenLine(made).filter((_, i) => i % 2 === 0))).toBeGreaterThanOrEqual(-0.5);
    expect(cutByHand(ring(400, 400, 40), WIDE)).toBeNull();
    expect(cutByHand([100, 100, 200, 200, 400, 400, 700, 700], WIDE)).toBeNull();
    expect(cutByHand([100, 100], WIDE)).toBeNull();
  });

  it('draws the curve the server cuts along', () => {
    const line = ring(500, 500, 300, 24).map(Math.round);
    const square = { width: CUT_BOX, height: CUT_BOX };
    expect(lineOver(line, true, { zoom: 1, x: 0, y: 0 }, square, CUT_BOX)).toBe(cutPath(line));
    expect(lineOver(line, false, { zoom: 1, x: 0, y: 0 }, square, CUT_BOX)).toMatch(/^M800 500Q.*L\d/);
    expect(lineOver([1, 1], false, { zoom: 1, x: 0, y: 0 }, square, CUT_BOX)).toBe('');
  });
});
