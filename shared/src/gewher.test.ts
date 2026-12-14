import { describe, expect, it } from 'vitest';
import { CHEST_GEWHER, CHEST_GEWHER_FIXED, DAILY_EARNED_GEWHER_CAP, FIRST_CHEST_GEWHER, LEAGUE_PROMOTION_GEWHER, chestGewher, dailyGewher } from './gewher.js';
import { GARDEN_HOLD_DAYS, GARDEN_KEYS, GARDEN_KINDS, GARDEN_SIDE, HONEY_PER_FLOWER } from './garden.js';

describe('Gewher', () => {
  it('keeps a chest’s gems within its tier, whatever the roll', () => {
    for (const tier of ['common', 'rare', 'epic'] as const) {
      const [low, high] = CHEST_GEWHER[tier];
      for (const roll of [-1, 0, 0.5, 0.9999, 1, 7, Number.NaN]) {
        const n = chestGewher(tier, roll);
        expect(n).toBeGreaterThanOrEqual(low);
        expect(n).toBeLessThanOrEqual(high);
      }
      expect(chestGewher(tier, 0)).toBe(low);
      expect(chestGewher(tier, 0.999999)).toBe(high);
    }
  });

  it('gives a learner not known to be an adult one amount from inside each tier’s range, rising with the tier', () => {
    for (const tier of ['common', 'rare', 'epic'] as const) {
      const [low, high] = CHEST_GEWHER[tier];
      expect(CHEST_GEWHER_FIXED[tier]).toBeGreaterThanOrEqual(low);
      expect(CHEST_GEWHER_FIXED[tier]).toBeLessThanOrEqual(high);
    }
    expect(CHEST_GEWHER_FIXED.common).toBeLessThan(CHEST_GEWHER_FIXED.rare);
    expect(CHEST_GEWHER_FIXED.rare).toBeLessThan(CHEST_GEWHER_FIXED.epic);
  });

  it('puts enough in the first chest for three beds on the first day', () => {
    expect(FIRST_CHEST_GEWHER).toBeGreaterThanOrEqual(3 * 40);
  });

  it('pays the daily claim round its seven days, the last the most', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(dailyGewher)).toEqual([10, 10, 15, 15, 20, 20, 50]);
    expect(dailyGewher(7)).toBe(10);
    expect(dailyGewher(-1)).toBe(50);
  });

  it('caps a day above an honest learner’s best day: a full hill’s week picked at once, with every other source', () => {
    const most = Math.max(...GARDEN_KEYS.map((k) => GARDEN_KINDS[k].yields), GARDEN_KINDS.beehive.yields + 4 * HONEY_PER_FLOWER);
    const garden = GARDEN_SIDE * GARDEN_SIDE * most * GARDEN_HOLD_DAYS;
    const best = garden + FIRST_CHEST_GEWHER + dailyGewher(6) + 5 * CHEST_GEWHER.epic[1] + LEAGUE_PROMOTION_GEWHER;
    expect(DAILY_EARNED_GEWHER_CAP).toBeGreaterThan(best);
  });
});
