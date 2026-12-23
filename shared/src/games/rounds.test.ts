/** The order a round is played in, the difficulty offered after it, and the day a shared round belongs to. */
import { describe, expect, it } from 'vitest';
import { GAME_DIFFICULTIES } from './solo.js';
import { difficultyAfterRound, easyEnds, roundDay } from './solo.js';

describe('the order of a round', () => {
  it('opens on the easiest, climbs, and closes on the next easiest', () => {
    expect(easyEnds([5, 1, 4, 2, 3], (n) => n)).toEqual([1, 3, 4, 5, 2]);
  });

  it('keeps every item once, items as easy as each other in the order they came, and a short round simply climbing', () => {
    const same = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    expect(easyEnds(same, () => 1).map((x) => x.id)).toEqual(['a', 'c', 'd', 'b']);
    expect(easyEnds([2, 1], (n) => n)).toEqual([1, 2]);
    expect(easyEnds([], () => 0)).toEqual([]);
  });
});

describe('the difficulty offered after a round', () => {
  const round = (firstTry: number) => ({ firstTry, total: 10, needed: 5 });

  it('is one up after everything on the first try, one down after a round too weak to count, and none between', () => {
    expect(difficultyAfterRound('intermediate', GAME_DIFFICULTIES, round(10))).toBe('advanced');
    expect(difficultyAfterRound('intermediate', GAME_DIFFICULTIES, round(4))).toBe('beginner');
    expect(difficultyAfterRound('intermediate', GAME_DIFFICULTIES, round(9))).toBeNull();
    expect(difficultyAfterRound('intermediate', GAME_DIFFICULTIES, round(5))).toBeNull();
  });

  it('never goes past the ends, nor to a difficulty the game cannot be played at', () => {
    expect(difficultyAfterRound('advanced', GAME_DIFFICULTIES, round(10))).toBeNull();
    expect(difficultyAfterRound('beginner', GAME_DIFFICULTIES, round(0))).toBeNull();
    expect(difficultyAfterRound('beginner', ['beginner', 'advanced'], round(10))).toBeNull();
  });
});

describe('the day of a shared round', () => {
  it('turns over at midnight UTC', () => {
    expect(roundDay(new Date('2026-12-23T23:59:59Z'))).toBe('2026-12-23');
    expect(roundDay(new Date('2026-12-24T00:00:00Z'))).toBe('2026-12-24');
  });
});
