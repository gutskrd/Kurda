/** How a day's shared round goes through a pool: the same for everyone, and nothing twice until all of it was played. */
import { describe, expect, it } from 'vitest';
import { ofDay } from './seen.js';

const pool = Array.from({ length: 53 }, (_, i) => ({ key: `k${i}` }));
const taken = (day: number, items = pool) => ofDay(items, day, 5, 'game:kmr:beginner').slice(0, 5).map((i) => i.key);

describe('the pool of a day', () => {
  it('is the same whatever order the pool was read in, and another the next day', () => {
    expect(taken(20_000, [...pool].reverse())).toEqual(taken(20_000));
    expect(taken(20_001)).not.toEqual(taken(20_000));
  });

  it('gives nothing twice until all of it was played, wherever in the pool it begins', () => {
    // 53 items at five a day: ten days without a repeat, and the three left over open the eleventh
    for (const start of [20_000, 20_004, 20_009]) {
      const days = Array.from({ length: 11 }, (_, d) => taken(start + d)).flat();
      expect(new Set(days.slice(0, 53)).size).toBe(53);
    }
  });

  it('offers the whole pool after the day’s own items, so a round can pass one over', () => {
    expect(new Set(ofDay(pool, 20_003, 5, 'x').map((i) => i.key)).size).toBe(pool.length);
    expect(ofDay(pool.slice(0, 3), 20_003, 5, 'x')).toHaveLength(3);
    expect(ofDay([], 20_003, 5, 'x')).toEqual([]);
  });
});
