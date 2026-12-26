import { describe, expect, it } from 'vitest';
import { MIDDLE, NOWHERE, RING, halfOf, petalAngle, petalBox, petalPath, petalUnder, wheelMiddle, wheelRadius, wordSpot, type Petal } from './wheelShape';

const R = 160;
const petal = (i: number, n: number, to = R): Petal => ({
  angle: petalAngle(i, n),
  half: halfOf(n),
  from: R * RING.inner,
  to,
  gap: R * RING.gap,
  inner: R * RING.corner.inner,
  outer: R * RING.corner.outer,
});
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

  it('draws a petal between its two arcs, inside the box it is given', () => {
    for (const n of [3, 4, 7, 8]) {
      for (let i = 0; i < n; i += 1) {
        const one = petal(i, n);
        const box = petalBox(one.angle, one.half, one.from, one.to);
        for (const { x, y } of points(petalPath(one))) {
          expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(one.from - 0.02);
          expect(Math.hypot(x, y)).toBeLessThanOrEqual(one.to + 0.02);
          expect(x).toBeGreaterThanOrEqual(box.x);
          expect(x).toBeLessThanOrEqual(box.x + box.width);
          expect(y).toBeGreaterThanOrEqual(box.y);
          expect(y).toBeLessThanOrEqual(box.y + box.height);
        }
      }
    }
  });

  it('finds words a place that lies wholly in their petal', () => {
    const words = { picture: 22, space: 3, text: 15 };
    for (const n of [4, 6, 7, 8]) {
      for (let i = 0; i < n; i += 1) {
        const one = petal(i, n);
        const from = R * RING.nub;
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
    expect(wheelMiddle({ x: 10, y: 70 }, 160, room, 8, 40)).toEqual({ x: 168, y: 227 });
    expect(wheelMiddle({ x: 390, y: 840 }, 160, room, 8, 40)).toEqual({ x: 225, y: 610 });
    // Too small a screen for all of it: in the middle.
    expect(wheelMiddle({ x: 0, y: 0 }, 160, { ...room, width: 300 }, 8, 40).x).toBe(150);
  });
});
