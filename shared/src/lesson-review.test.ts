import { describe, expect, it } from 'vitest';
import { LESSON_REVIEW_MAX, LESSON_REVIEW_TYPES, lessonReviewCount, mixReview } from './lesson-review.js';
import { costsHeart } from './lesson-hearts.js';

describe('lessonReviewCount', () => {
  it('gives a quarter of the lesson to review, rounded down', () => {
    expect(lessonReviewCount(12)).toBe(3);
    expect(lessonReviewCount(8)).toBe(2);
    expect(lessonReviewCount(3)).toBe(0);
    expect(lessonReviewCount(0)).toBe(0);
  });

  it('never gives a long lesson more than the cap', () => {
    expect(lessonReviewCount(40)).toBe(LESSON_REVIEW_MAX);
  });
});

describe('mixReview', () => {
  const lesson = Array.from({ length: 12 }, (_, i) => `l${i + 1}`);

  it('spreads the reviews evenly through the lesson', () => {
    expect(mixReview(lesson, ['r1', 'r2', 'r3'])).toEqual([
      'l1', 'l2', 'l3', 'r1', 'l4', 'l5', 'l6', 'r2', 'l7', 'l8', 'l9', 'r3', 'l10', 'l11', 'l12',
    ]);
  });

  it('opens and ends on the lesson’s own items', () => {
    for (let n = 1; n <= 20; n++) {
      const items = Array.from({ length: n }, (_, i) => `l${i}`);
      const reviews = Array.from({ length: lessonReviewCount(n) }, (_, i) => `r${i}`);
      const mixed = mixReview(items, reviews);
      expect(mixed).toHaveLength(n + reviews.length);
      expect(mixed[0]).toBe('l0');
      expect(mixed.at(-1)).toBe(`l${n - 1}`);
      expect(mixed.filter((x) => x.startsWith('r'))).toEqual(reviews);
    }
  });

  it('leaves a lesson without reviews as it is', () => {
    expect(mixReview(lesson, [])).toEqual(lesson);
  });
});

describe('review items', () => {
  it('are quick recalls that cannot be put off', () => {
    expect(LESSON_REVIEW_TYPES).not.toContain('listening');
    expect(LESSON_REVIEW_TYPES).not.toContain('speaking');
    expect(LESSON_REVIEW_TYPES).not.toContain('conversation');
  });

  it('never cost a heart when forgotten', () => {
    expect(costsHeart('translate', false)).toBe(true);
    expect(costsHeart('translate', false, true)).toBe(false);
  });
});
