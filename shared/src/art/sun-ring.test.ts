import { expect, it } from 'vitest';
import { SUN_RAYS, sunRing } from './sun-ring.js';

it('has the flag’s twenty-one rays', () => {
  expect(sunRing(76, 58).split('M')).toHaveLength(SUN_RAYS + 1);
  expect(SUN_RAYS).toBe(21);
});

it('stays inside its square and off the disc', () => {
  const [size, disc] = [76, 58];
  const at = [...sunRing(size, disc).matchAll(/([\d.]+) ([\d.]+)/g)].map((m) => Math.hypot(Number(m[1]) - size / 2, Number(m[2]) - size / 2));
  expect(Math.min(...at)).toBeGreaterThanOrEqual(disc / 2 - 0.1);
  expect(Math.max(...at)).toBeLessThanOrEqual(size / 2 + 1);
});

it('needs room round the disc', () => {
  expect(() => sunRing(58, 58)).toThrow(RangeError);
});
