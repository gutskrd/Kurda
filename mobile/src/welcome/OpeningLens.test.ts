import { describe, expect, it } from 'vitest';
import { farFrom, lensAt } from './OpeningLens';

const knob = { x: 195, y: 760 };
const hub = { x: 200, y: 470 };

describe('the opening’s bubble', () => {
  it('starts at the knob and ends as large as the word’s bubble, where it stands', () => {
    expect(lensAt(0, knob, hub, 600, 42)).toMatchObject({ x: 195, y: 760, radius: 17, dark: 0 });
    expect(lensAt(1, knob, hub, 600, 42)).toMatchObject({ x: 200, y: 470, radius: 600, dark: 1 });
    expect(lensAt(2, knob, hub, 600, 42)).toEqual({ x: 200, y: 470, radius: 42, dark: 1 });
  });

  it('only ever grows as it rises and shrinks as it draws in', () => {
    let last = 0;
    for (let i = 0; i <= 40; i++) {
      const { radius } = lensAt(i / 20, knob, hub, 600, 42);
      if (i <= 20) expect(radius).toBeGreaterThanOrEqual(last);
      else expect(radius).toBeLessThanOrEqual(last);
      last = radius;
    }
  });

  it('is drawn nowhere before the opening', () => {
    const before = lensAt(-1, knob, hub, 600, 42);
    expect(before.x + before.radius).toBeLessThan(0);
  });

  it('grows past every corner of the screen', () => {
    const far = farFrom(hub, 390, 844, 100);
    for (const [x, y] of [
      [0, 0],
      [390, 0],
      [0, 844],
      [390, 844],
    ] as const)
      expect(far).toBeGreaterThan(Math.hypot(x - hub.x, y - hub.y));
  });
});
