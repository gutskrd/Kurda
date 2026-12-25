/**
 * Gewher (gems): earned by learning and spent in the garden and on potions. It comes from quest chests, the daily
 * reward, moving up a league, a child's own lessons, and what the garden's harvest kinds gather each day (garden.ts). Everyone earns it alike,
 * members and children too, because it is never bought, sold, given or turned into Zêr or money. These are the numbers
 * the server pays by and the apps can say (docs/garden.md).
 */
import type { ChestTier } from './quests.js';

/** The ledger's name for it, beside 'zer'. */
export const GEWHER = 'gewher';

/** What a quest chest holds in gems, lowest to highest, by its tier; the server picks within the range. */
export const CHEST_GEWHER: Readonly<Record<ChestTier, readonly [number, number]>> = {
  common: [15, 25],
  rare: [30, 45],
  epic: [60, 90],
};

/**
 * The gems a chest holds for anyone not known to be an adult (a teen, a child's profile, a guest or an account of
 * unknown age): one amount, shown before it opens, so nothing is a draw for them. About the middle of each range.
 */
export const CHEST_GEWHER_FIXED: Readonly<Record<ChestTier, number>> = { common: 20, rare: 40, epic: 75 };

/** What the first chest a learner opens after gardens began holds on top: enough for three beds on the first day. */
export const FIRST_CHEST_GEWHER = 150;

/** What a finished lesson pays a child's profile, which has no chests, daily claim or league, and how many a day pay. */
export const CHILD_LESSON_GEWHER = 10;
export const CHILD_LESSONS_A_DAY = 2;

/** The gems in a chest whose roll is `roll` (0 up to 1), within its tier's range. */
export function chestGewher(tier: ChestTier, roll: number): number {
  const [low, high] = CHEST_GEWHER[tier];
  const r = Number.isFinite(roll) ? Math.min(Math.max(roll, 0), 0.999999) : 0;
  return low + Math.floor(r * (high - low + 1));
}

/** The daily claim's gems through its seven-day cycle, the seventh day the big one. */
export const DAILY_GEWHER: readonly number[] = [10, 10, 15, 15, 20, 20, 50];

/** What the daily claim pays on day `index` of the cycle (0 to 6). */
export function dailyGewher(index: number): number {
  return DAILY_GEWHER[((Math.floor(index) % 7) + 7) % 7] ?? 0;
}

/** What moving up a league pays in gems. */
export const LEAGUE_PROMOTION_GEWHER = 75;

/**
 * The most gems anyone earns in one UTC day, every source together. Above an honest learner's best day (a week's
 * gathering picked from a full garden, with the first chest, the daily claim, chests and a promotion on top), so it only
 * ever stops a farm.
 */
export const DAILY_EARNED_GEWHER_CAP = 3000;
