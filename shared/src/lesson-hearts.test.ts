import { describe, expect, it } from 'vitest';
import { CHEST_HOLDS_POTION, HEART_FREE_DAYS, LESSON_HEARTS, POTION_CAP, costsHeart, heartsDue, heartsLeft, potionFills } from './lesson-hearts.js';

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

  it('keeps hearts out of a learner’s first week and out of a child’s profile', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
    expect(HEART_FREE_DAYS).toBe(7);
    expect(heartsDue({ joinedAt: daysAgo(0), child: false }, now)).toBe(false);
    expect(heartsDue({ joinedAt: daysAgo(6.9), child: false }, now)).toBe(false);
    expect(heartsDue({ joinedAt: daysAgo(7), child: false }, now)).toBe(true);
    expect(heartsDue({ joinedAt: daysAgo(400), child: false }, now)).toBe(true);
    expect(heartsDue({ joinedAt: daysAgo(400), child: true }, now)).toBe(false);
  });

  it('finds potions only in rare and epic chests, and holds a few', () => {
    expect(CHEST_HOLDS_POTION).toEqual({ common: false, rare: true, epic: true });
    expect(POTION_CAP).toBe(3);
  });
});
