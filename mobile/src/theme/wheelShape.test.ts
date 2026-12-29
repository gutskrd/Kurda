import { describe, expect, it } from 'vitest';
import { MIDDLE, NOWHERE, RING, halfOf, litBy, litPetal, nearestTurn, petalAngle, petalPath, petalUnder, tapsPast, towardsPast, wheelMiddle, wheelRadius, wordSpot, type Petal } from './wheelShape';

const R = 160;
const petal = (i: number, n: number): Petal => ({ angle: petalAngle(i, n), half: halfOf(n), from: R * RING.inner, to: R * RING.outer, gap: R * RING.gap, inner: 6, outer: 12 });
const at = (angle: number, out: number): [number, number] => [out * Math.sin(angle), -out * Math.cos(angle)];
/** Every end point of an outline. */
const points = (path: string): { x: number; y: number }[] => {
  const n = path.replace(/[MALZ]/g, '|').split('|').map((part) => part.trim().split(' ').filter(Boolean).map(Number)).filter((part) => part.length > 0);
  return n.map((part) => ({ x: part.at(-2)!, y: part.at(-1)! }));
};

describe('the round menu’s shape', () => {
  it('points the first petal up and the others the way the reader reads', () => {
    expect(petalAngle(0, 8)).toBe(0);
    expect(petalAngle(2, 8)).toBeCloseTo(Math.PI / 2);
    expect(petalAngle(0, 8, true)).toBe(0);
    expect(petalAngle(2, 8, true)).toBeCloseTo((3 * Math.PI) / 2);
    // Four stand in the corners.
    expect(petalAngle(0, 4)).toBeCloseTo(Math.PI / 4);
    expect(petalAngle(0, 4, true)).toBeCloseTo((7 * Math.PI) / 4);
  });

  it.each([4, 6, 7, 8])('finds each of %i petals under the finger, whichever way it reads', (n) => {
    for (const rtl of [false, true]) {
      for (let i = 0; i < n; i += 1) {
        for (const out of [0.4, 0.8, 1.2]) expect(petalUnder(...at(petalAngle(i, n, rtl), R * out), n, R, rtl)).toBe(i);
      }
    }
  });

  it('is on no petal in the middle and well outside', () => {
    expect(petalUnder(0, 0, 8, R)).toBe(MIDDLE);
    expect(petalUnder(...at(1, R * 0.15), 8, R)).toBe(MIDDLE);
    expect(petalUnder(...at(1, R * 1.4), 8, R)).toBe(NOWHERE);
    // Two petals leave the rest of the round empty.
    expect(petalUnder(...at(Math.PI / 2, R * 0.8), 2, R)).toBe(NOWHERE);
  });

  it('keeps the petal a finger is on until it is clearly on the next', () => {
    const line = Math.PI / 8;
    expect(petalUnder(...at(line + 0.03, R * 0.8), 8, R, false, 0)).toBe(0);
    expect(petalUnder(...at(line + 0.03, R * 0.8), 8, R, false, 3)).toBe(1);
    expect(petalUnder(...at(line + 0.1, R * 0.8), 8, R, false, 0)).toBe(1);
  });

  it('leaves the same gap between two petals all along', () => {
    // The two sides of the line between petals 0 and 1, from both petals’ outlines.
    const line = Math.PI / 8;
    const off = ({ x, y }: { x: number; y: number }): number => x * Math.cos(line) + y * Math.sin(line);
    const right = points(petalPath(petal(0, 8)));
    const left = points(petalPath(petal(1, 8)));
    const ends = (all: { x: number; y: number }[]): number[] => all.map(off).filter((d) => Math.abs(Math.abs(d) - (R * RING.gap) / 2) < 0.02);
    expect(ends(right)).toHaveLength(2);
    expect(ends(left)).toHaveLength(2);
    expect(ends(right).every((d) => d < 0)).toBe(true);
    expect(ends(left).every((d) => d > 0)).toBe(true);
  });

  it('draws a petal between its two arcs, and its light with one round foot, no wider than a petal', () => {
    for (const n of [2, 3, 4, 7, 8, 9]) {
      const light = litPetal(n, R);
      for (const one of [light, ...Array.from({ length: n }, (_, i) => petal(i, n))]) {
        for (const { x, y } of points(petalPath(one))) {
          expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(one.from - 0.02);
          expect(Math.hypot(x, y)).toBeLessThanOrEqual(one.to + 0.02);
        }
      }
      // The two corners at its foot meet on its middle line.
      const foot = points(petalPath(light)).filter(({ x, y }) => Math.abs(Math.hypot(x, y) - light.from) < 0.02);
      expect(foot).toHaveLength(2);
      for (const { x } of foot) expect(Math.abs(x)).toBeLessThan(0.02);
    }
  });

  it('turns the light to its neighbour by the short way', () => {
    const [last, first] = [petalAngle(7, 8), petalAngle(0, 8)];
    expect(nearestTurn(last, first) - last).toBeCloseTo(Math.PI / 4);
    expect(nearestTurn(first, last) - first).toBeCloseTo(-Math.PI / 4);
    // However often it has been round.
    expect(nearestTurn(last + 4 * Math.PI, first) - last).toBeCloseTo(4 * Math.PI + Math.PI / 4);
  });

  it('lights a petal’s words as the light comes over them, and no other’s', () => {
    for (const n of [2, 4, 8]) {
      const [here, next] = [petalAngle(0, n), petalAngle(1, n)];
      expect(litBy(here, here, n)).toBe(1);
      expect(litBy(here + 6 * Math.PI, here, n)).toBeCloseTo(1);
      expect(litBy(next, here, n)).toBe(0);
    }
    const half = Math.PI / 8;
    expect(litBy(half, 0, 8)).toBeCloseTo(litBy(half, Math.PI / 4, 8));
  });

  it('knows how far a finger has come towards what waits past the rim, and a tap on it', () => {
    expect(towardsPast(R * 0.5, R)).toBe(0);
    expect(towardsPast(R * 0.9, R)).toBeGreaterThan(0.5);
    expect(towardsPast(R, R)).toBeLessThan(1);
    expect(towardsPast(R + 5, R)).toBe(1);
    expect(tapsPast(8, -R - 25, R)).toBe(true);
    expect(tapsPast(0, -R * 0.8, R)).toBe(false);
    expect(tapsPast(50, -R - 18, R)).toBe(false);
  });

  it('finds words a place that lies wholly in their petal', () => {
    const words = { picture: 22, space: 3, text: 15 };
    for (const n of [4, 6, 7, 8]) {
      for (let i = 0; i < n; i += 1) {
        const one = petal(i, n);
        const from = R * RING.foot;
        const spot = wordSpot({ ...one, from }, words, 4, 200);
        expect(spot.width).toBeGreaterThan(58);
        const top = spot.y - 20 + 25;
        for (const y of [top, top + 15]) {
          for (const x of [spot.x - spot.width / 2, spot.x + spot.width / 2]) {
            expect(petalUnder(x, y, n, R)).toBe(i);
            expect(Math.hypot(x, y)).toBeLessThanOrEqual(R);
            expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(from);
          }
        }
      }
    }
  });

  it('fits phones from narrow to wide', () => {
    expect(wheelRadius({ width: 320, height: 568 }, 40)).toBe(138);
    expect(wheelRadius({ width: 393, height: 852 }, 40)).toBe(169);
    expect(wheelRadius({ width: 600, height: 960 }, 40)).toBe(172);
    // Lying on its side a phone is low.
    expect(wheelRadius({ width: 600, height: 360 }, 40)).toBe(117);
  });

  it('stands under the finger, moved in only as far as it must', () => {
    const room = { width: 393, height: 852, top: 59, bottom: 34 };
    expect(wheelMiddle({ x: 200, y: 400 }, 160, room, 8, 40)).toEqual({ x: 200, y: 400 });
    expect(wheelMiddle({ x: 10, y: 70 }, 160, room, 8, 40)).toEqual({ x: 168, y: 267 });
    expect(wheelMiddle({ x: 390, y: 840 }, 160, room, 8, 40)).toEqual({ x: 225, y: 650 });
    // Too small a screen for all of it: in the middle.
    expect(wheelMiddle({ x: 0, y: 0 }, 160, { ...room, width: 300 }, 8, 40).x).toBe(150);
  });
});
