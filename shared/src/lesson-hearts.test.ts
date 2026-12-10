import { describe, expect, it } from 'vitest';
import { CHEST_HOLDS_POTION, LESSON_HEARTS, POTION_CAP, costsHeart, heartsLeft, potionFills } from './lesson-hearts.js';

describe('lesson hearts', () => {
  it('starts every lesson with three', () => {
    expect(LESSON_HEARTS).toBe(3);
    expect(heartsLeft(0, 0)).toBe(3);
  });

  it('takes one for a miss, never for a right or nearly right answer or a spoken one', () => {
    expect(costsHeart('translate', false)).toBe(true);
    expect(costsHeart('multiple_choice', false)).toBe(true);
    expect(costsHeart('translate', true)).toBe(false);
    expect(costsHeart('speaking', false)).toBe(false);
  });

  it('counts what potions brought back, and never goes below none or above the most', () => {
    expect(heartsLeft(3, 0)).toBe(0);
    expect(heartsLeft(3, 1)).toBe(1);
    expect(heartsLeft(5, 0)).toBe(0);
    expect(heartsLeft(1, 4)).toBe(3);
  });

  it('fills every missing heart with a potion', () => {
    expect(potionFills({ left: 0, max: 3 })).toBe(3);
    expect(potionFills({ left: 2, max: 3 })).toBe(1);
    expect(potionFills({ left: 3, max: 3 })).toBe(0);
  });

  it('finds potions only in rare and epic chests, and holds a few', () => {
    expect(CHEST_HOLDS_POTION).toEqual({ common: false, rare: true, epic: true });
    expect(POTION_CAP).toBe(3);
  });
});
