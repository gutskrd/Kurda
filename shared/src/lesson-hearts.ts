/**
 * Hearts in a lesson, the same rules on the server, the browser and the phone. Every lesson starts with `LESSON_HEARTS`;
 * a wrong first answer costs one, and with none left the lesson waits. Learning is never locked: starting the lesson
 * again is always free, and a potion fills the hearts again where the learner is. Potions are found in quest chests or
 * bought with gems, never for Zêr or money. A learner's first week and a child's profile have no hearts at all.
 */

import type { ExerciseType } from './lesson-player.js';
import type { ChestTier } from './quests.js';

/** Hearts a lesson starts with. */
export const LESSON_HEARTS = 3;

/** Days after sign-up whose lessons have no hearts: the first week is for finding a rhythm, not for running out. */
export const HEART_FREE_DAYS = 7;

/** Whether a learner's new lessons have hearts: never for a child's profile, and only once their first week is over. */
export function heartsDue(learner: { joinedAt: Date; child: boolean }, now: Date = new Date()): boolean {
  return !learner.child && now.getTime() - learner.joinedAt.getTime() >= HEART_FREE_DAYS * 86_400_000;
}

/** A lesson's hearts as the server reports them: how many are left of how many it holds. */
export interface Hearts {
  left: number;
  max: number;
}

/** How many potions a learner can hold; one found beyond this is not kept, and none is sold to a full shelf. */
export const POTION_CAP = 3;

/** What a potion costs in gems: a few days' gathering, so a spare one is a choice, never a habit. */
export const POTION_GEWHER = 60;

/** Which quest chests hold a potion: the rare and epic ones, for every learner, whether a member or not. */
export const CHEST_HOLDS_POTION: Readonly<Record<ChestTier, boolean>> = { common: false, rare: true, epic: true };

/** Exercises whose miss costs nothing: a spoken answer's verdict is the learner's own honest rating. */
export const FREE_MISS_TYPES: readonly ExerciseType[] = ['speaking'];

/**
 * Whether a first answer costs a heart: only a miss, not of `FREE_MISS_TYPES`, and not of a review item mixed into the
 * lesson (`review`), since forgetting now and then is how spaced review works. Second tries never ask.
 */
export function costsHeart(type: ExerciseType, accepted: boolean, review = false): boolean {
  return !accepted && !review && !FREE_MISS_TYPES.includes(type);
}

/** Hearts left after `misses` that cost one and `added` brought back by potions, never below none or above `max`. */
export function heartsLeft(misses: number, added: number, max: number = LESSON_HEARTS): number {
  return Math.min(max, Math.max(0, max - misses + added));
}

/** The hearts a potion brings back now: every one that is missing. */
export function potionFills(hearts: Hearts): number {
  return Math.max(0, hearts.max - hearts.left);
}
