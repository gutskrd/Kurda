/**
 * Review inside a lesson: a few items the learner met before and is due to recall, spread among the lesson's own, so
 * spaced review happens on the road and not only for those who open Practice. The server picks them; both apps show them.
 */

import type { ExerciseType } from './lesson-player.js';

/** The share of a lesson given to due review, so the lesson's new material still leads. */
export const LESSON_REVIEW_SHARE = 0.25;

/** At most this many review items in one lesson, however long it is. */
export const LESSON_REVIEW_MAX = 4;

/**
 * Items that make a quick recall: listening and speaking can be put off, and a conversation is too long to be a reminder,
 * so those stay for Practice.
 */
export const LESSON_REVIEW_TYPES: readonly ExerciseType[] = ['multiple_choice', 'translate', 'match_pairs', 'writing'];

/**
 * How long a spoken line waits, in hours, before a lesson asks for it from memory: the next day, a week on and a month
 * on, each a little short, so that a lesson at an earlier hour counts too. A line said each time is then left to Practice.
 */
export const SAID_AGAIN_HOURS: readonly number[] = [12, 6 * 24, 29 * 24];

/** How many due review items a lesson of `lessonItems` takes: a quarter of it, rounded down, at most `LESSON_REVIEW_MAX`. */
export function lessonReviewCount(lessonItems: number): number {
  return Math.max(0, Math.min(LESSON_REVIEW_MAX, Math.floor(lessonItems * LESSON_REVIEW_SHARE)));
}

/**
 * A lesson's items and its review items in the order they are played: the reviews spread evenly, never before the
 * lesson's first item, so it opens on what it teaches, and never after its last, so it ends there too.
 */
export function mixReview<T>(lesson: readonly T[], reviews: readonly T[]): T[] {
  const out: T[] = [];
  let next = 0;
  lesson.forEach((item, i) => {
    out.push(item);
    // review r follows lesson item floor((r + 1) · n / (k + 1)), counted from 1
    while (next < reviews.length && i + 1 >= Math.max(1, Math.floor(((next + 1) * lesson.length) / (reviews.length + 1)))) {
      out.push(reviews[next]!);
      next += 1;
    }
  });
  return [...out, ...reviews.slice(next)];
}
