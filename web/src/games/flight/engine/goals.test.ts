/**
 * Today's goals and the bests: drawn from the day, met only when the flight has done what they ask, and kept no lower
 * than they were.
 */
import { FLIGHT_SAVED_DEFAULT, type FlightSaved } from '@kurda/shared';
import { describe, expect, it } from 'vitest';
import { NO_STATS, bestAfter, dayOf, doneToday, goalMet, goalsOf } from './goals';

describe('flight goals', () => {
  it('draws one goal from each tier, the same all day', () => {
    const goals = goalsOf(20261217);
    expect(goals).toEqual(goalsOf(20261217));
    expect(goals).toHaveLength(3);
    expect(['golden', 'loop']).toContain(goals[0]);
    expect(['five', 'flock', 'tidy']).toContain(goals[1]);
    expect(['eight', 'clean']).toContain(goals[2]);
    expect(dayOf(new Date(2026, 11, 17, 23, 59))).toBe(20261217);
  });

  it('meets a goal about the whole flight only once the flight has ended', () => {
    expect(goalMet('clean', NO_STATS, false)).toBe(false);
    expect(goalMet('clean', NO_STATS, true)).toBe(true);
    expect(goalMet('tidy', { ...NO_STATS, misses: 2 }, true)).toBe(false);
    expect(goalMet('five', { ...NO_STATS, bestCombo: 5 }, false)).toBe(true);
    expect(goalMet('flock', { ...NO_STATS, maxFlock: 2 }, false)).toBe(false);
    expect(goalMet('loop', { ...NO_STATS, loops: 1 }, false)).toBe(true);
  });

  it('forgets the goals met on another day and keeps the higher of each best', () => {
    const saved: FlightSaved = { ...FLIGHT_SAVED_DEFAULT, goals: { day: 20261216, done: ['golden', 'unknown'] }, best: { streak: 4, stars: 2, score: 9 } };
    expect(doneToday(saved, 20261217)).toEqual([]);
    expect(doneToday(saved, 20261216)).toEqual(['golden']);
    expect(bestAfter(saved, { streak: 3, stars: 3, score: 5 })).toEqual({ streak: 4, stars: 3, score: 9 });
  });
});
