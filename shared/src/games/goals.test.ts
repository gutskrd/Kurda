import { describe, expect, it } from 'vitest';
import { beatsBest, nextGoal } from './goals.js';

describe('the goal of a round against the clock', () => {
  it('is the next thousand in a first round', () => {
    expect(nextGoal(0, null)).toBe(1000);
    expect(nextGoal(999, null)).toBe(1000);
    expect(nextGoal(1000, undefined)).toBe(2000);
  });

  it('is the learner’s own best until it is passed', () => {
    expect(nextGoal(0, 3420)).toBe(3420);
    expect(nextGoal(3419, 3420)).toBe(3420);
    expect(nextGoal(3420, 3420)).toBe(4000);
  });

  it('beats a best only when there is one and the score is higher', () => {
    expect(beatsBest(500, null)).toBe(false);
    expect(beatsBest(500, 500)).toBe(false);
    expect(beatsBest(501, 500)).toBe(true);
    // a round that scored nothing has a best to beat as well
    expect(beatsBest(1, 0)).toBe(true);
  });
});
