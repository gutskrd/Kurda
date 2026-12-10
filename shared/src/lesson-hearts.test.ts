import { describe, expect, it } from 'vitest';
import { CHEST_POTIONS, LESSON_HEARTS, POTION_CAPS, WELCOME_POTIONS, costsHeart, hasPotion, heartsLeft, potionFills } from './lesson-hearts.js';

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

  it('fills one heart with a small potion and every missing one with a heart potion', () => {
    expect(potionFills('drop', { left: 0, max: 3 })).toBe(1);
    expect(potionFills('heart', { left: 0, max: 3 })).toBe(3);
    expect(potionFills('heart', { left: 2, max: 3 })).toBe(1);
    expect(potionFills('drop', { left: 3, max: 3 })).toBe(0);
  });

  it('gives a welcome within what the shelf holds, and potions only in the better chests', () => {
    expect(WELCOME_POTIONS.drop).toBeLessThanOrEqual(POTION_CAPS.drop);
    expect(WELCOME_POTIONS.heart).toBeLessThanOrEqual(POTION_CAPS.heart);
    expect(hasPotion(WELCOME_POTIONS)).toBe(true);
    expect(hasPotion({ drop: 0, heart: 0 })).toBe(false);
    expect(CHEST_POTIONS).toEqual({ common: null, rare: 'drop', epic: 'heart' });
  });
});
