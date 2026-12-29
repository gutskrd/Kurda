import { describe, expect, it } from 'vitest';
import { loudness } from './loudness';

describe('how loud a voice is', () => {
  it('runs from its start to its end in rising steps, never louder than whole', () => {
    for (const seconds of [0, 3, 20, 300]) {
      const { at, loud } = loudness('0123456789'.repeat(4), seconds);
      expect(at).toHaveLength(loud.length);
      expect(at.length).toBeLessThanOrEqual(1201);
      expect(at[0]).toBe(0);
      expect(at.at(-1)).toBeCloseTo(Math.max(0.5, seconds));
      expect(at.every((second, i) => i === 0 || second > at[i - 1]!)).toBe(true);
      expect(Math.min(...loud)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...loud)).toBeLessThanOrEqual(1);
    }
  });

  it('is still where nothing was said, and even where nobody measured', () => {
    expect(Math.max(...loudness('0'.repeat(40), 10).loud)).toBe(0);
    expect(Math.min(...loudness('', 10).loud)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...loudness('', 10).loud)).toBeGreaterThan(0.2);
  });
});
