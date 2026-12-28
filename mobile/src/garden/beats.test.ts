import { describe, expect, it } from 'vitest';
import { byTurns } from './beats';

describe('byTurns', () => {
  it('shows one of two pictures at a time, changing them as often as asked', () => {
    for (const times of [1, 2, 7]) {
      const steps = byTurns(times);
      const [one, two] = [steps.of(0), steps.of(1)];
      expect(one).toHaveLength(steps.range.length);
      expect(two).toHaveLength(steps.range.length);
      expect(steps.range[0]).toBe(0);
      expect(steps.range.at(-1)).toBe(1);
      expect(steps.range.every((x, i) => i === 0 || x > steps.range[i - 1]!)).toBe(true);
      one.forEach((shown, i) => expect(shown + two[i]!).toBe(1));
      expect(one.filter((shown, i) => i > 0 && shown !== one[i - 1])).toHaveLength(times - 1);
    }
  });
});
