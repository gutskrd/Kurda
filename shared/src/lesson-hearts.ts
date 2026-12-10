/**
 * Hearts in a lesson, the same rules on the server, the browser and the phone. Every lesson starts with `LESSON_HEARTS`;
 * a wrong first answer costs one, and with none left the lesson waits. Learning is never locked: starting the lesson
 * again is always free, and a potion carries on where the learner is. Potions are earned by learning, never sold.
 */

import type { ExerciseType } from './lesson-player.js';
import type { ChestTier } from './quests.js';

/** Hearts a lesson starts with. */
export const LESSON_HEARTS = 3;

/** A lesson's hearts as the server reports them: how many are left of how many it holds. */
export interface Hearts {
  left: number;
  max: number;
}

/** A small potion brings back one heart; a heart potion fills them all. */
export type PotionKind = 'drop' | 'heart';

export const POTION_KINDS: readonly PotionKind[] = ['drop', 'heart'];

/** How many potions of each kind a learner holds. */
export type Potions = Record<PotionKind, number>;

export const NO_POTIONS: Potions = { drop: 0, heart: 0 };

/** How many potions of each kind a learner can hold; one earned beyond this is not kept. */
export const POTION_CAPS: Readonly<Potions> = { drop: 5, heart: 3 };

/** What every learner starts with, so the first empty lesson already has a way on. */
export const WELCOME_POTIONS: Readonly<Potions> = { drop: 2, heart: 1 };

/** A flawless lesson (no heart lost) earns a small potion, this many times a day at most, so replays cannot farm them. */
export const FLAWLESS_DROPS_PER_DAY = 2;

/** What a quest chest adds by tier: a rare chest a small potion, an epic one a heart potion. */
export const CHEST_POTIONS: Readonly<Record<ChestTier, PotionKind | null>> = { common: null, rare: 'drop', epic: 'heart' };

/** Exercises whose miss costs nothing: a spoken answer's verdict is the learner's own honest rating. */
export const FREE_MISS_TYPES: readonly ExerciseType[] = ['speaking'];

/** Whether a first answer costs a heart: only a miss, and not of `FREE_MISS_TYPES`. Second tries never ask. */
export function costsHeart(type: ExerciseType, accepted: boolean): boolean {
  return !accepted && !FREE_MISS_TYPES.includes(type);
}

/** Hearts left after `misses` that cost one and `added` brought back by potions, never below none or above `max`. */
export function heartsLeft(misses: number, added: number, max: number = LESSON_HEARTS): number {
  return Math.min(max, Math.max(0, max - misses + added));
}

/** The hearts a potion brings back now: one for a small potion, all that are missing for a heart potion. */
export function potionFills(kind: PotionKind, hearts: Hearts): number {
  const missing = Math.max(0, hearts.max - hearts.left);
  return kind === 'drop' ? Math.min(1, missing) : missing;
}

/** Whether a learner holds any potion at all. */
export function hasPotion(potions: Potions): boolean {
  return potions.drop > 0 || potions.heart > 0;
}
