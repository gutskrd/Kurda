/** Streak display helpers. Pure. */
import type { StreakRepairOffer } from '@kurda/shared';

export interface Streak {
  current: number;
  longest: number;
  freezes: number;
  lastActiveOn: string | null;
  /** Days with a finished lesson or practice session, ever; absent on older responses. */
  daysLearned?: number;
  /** Finished sessions towards the next freeze, out of `sessionsPerFreeze`. */
  freezeProgress?: number;
  sessionsPerFreeze?: number;
  /** The most freezes that can be held at once. */
  maxFreezes?: number;
  /** A learner without Hevalo+ in their first month, whose room for two freezes lasts until it ends. */
  firstMonth?: boolean;
  /** The missed day the last freeze covered, 'YYYY-MM-DD', or null; absent on older responses. */
  freezeUsedOn?: string | null;
  /**
   * The ended streak that can still be won back: its length, the sessions since toward it and when the offer ends. Null
   * when there is none; absent on older responses.
   */
  repair?: StreakRepairOffer | null;
  /** The ended run's restore, when one brought it back: how long it was and on which day ('YYYY-MM-DD'). */
  restored?: { days: number; on: string } | null;
}

/** What the server pays a freeze for, when it does not say (older responses). */
const SESSIONS_PER_FREEZE = 5;

/**
 * The numbers shown beside the streak: the longest run and days learned, which never go down, and the freezes
 * earned with their cost. They soften the streak, which a missed day resets.
 */
export function learningStats(streak: Streak): {
  longest: number;
  daysLearned: number;
  freezes: number;
  sessionsPerFreeze: number;
} {
  return {
    longest: streak.longest,
    daysLearned: streak.daysLearned ?? 0,
    freezes: streak.freezes,
    sessionsPerFreeze: streak.sessionsPerFreeze ?? SESSIONS_PER_FREEZE,
  };
}

/** Which day-count form the flame label needs; the words themselves live in the catalogue. */
export function streakLabelKey(current: number): 'streak.day' | 'streak.days' {
  return current === 1 ? 'streak.day' : 'streak.days';
}
