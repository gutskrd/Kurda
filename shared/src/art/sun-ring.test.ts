import { expect, it } from 'vitest';
import { SUN_RAYS, sunRing } from './sun-ring.js';

const rays = (path: string): number => path.split('M').length - 1;

it('has the flag’s twenty-one rays, split between up and set', () => {
  for (const left of [SUN_RAYS, 13, 1, 0]) {
    const ring = sunRing(76, 58, left);
    expect([rays(ring.up), rays(ring.set)]).toEqual([left, SUN_RAYS - left]);
  }
});

it('stays inside its square and off the face', () => {
  const [size, face] = [76, 58];
  const at = [...sunRing(size, face).up.matchAll(/([\d.]+) ([\d.]+)/g)].map((m) => Math.hypot(Number(m[1]) - size / 2, Number(m[2]) - size / 2));
  expect(Math.min(...at)).toBeGreaterThanOrEqual(face / 2 - 0.1);
  expect(Math.max(...at)).toBeLessThanOrEqual(size / 2 + 1);
});

it('needs room round the face', () => {
  expect(() => sunRing(58, 58)).toThrow(RangeError);
});
