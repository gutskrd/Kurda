/**
 * Welcome back by days away: how long a returning learner was gone, what Home shows them for it, and how big the warm-up
 * that eases them in is. Pure, so the server and both apps grade an absence the same way. The thresholds are design
 * choices to test, not measured ones (docs/review/welcome-back.md).
 */

/**
 * How long a learner was away, by whole days missed: `kept`, a day or two, which a freeze may have covered; `warm`, up
 * to a week; `built`, up to a month; `memories`, up to three months; `fresh`, longer.
 */
export type WelcomeBackTier = 'kept' | 'warm' | 'built' | 'memories' | 'fresh';

/** The fewest days missed that make each tier. */
export const WELCOME_BACK_FROM: Readonly<Record<WelcomeBackTier, number>> = { kept: 1, warm: 3, built: 8, memories: 31, fresh: 91 };

/** Days missed from which Home shows the card; a day or two gets only the kept streak's note. */
export const WELCOME_BACK_CARD_FROM = WELCOME_BACK_FROM.warm;

/**
 * The items a warm-up holds: a few well-known ones after a short break, more after a long one, and never the whole
 * backlog, which would make coming back feel like a debt.
 */
export const WARMUP_SIZE: Readonly<Record<WelcomeBackTier, number>> = { kept: 6, warm: 6, built: 8, memories: 10, fresh: 10 };

/**
 * Whole days with no learning between the last learning day and `today` (both 'YYYY-MM-DD' in the learner's zone): 0
 * for someone who learned today or yesterday, null for someone who never has.
 */
export function daysMissed(lastLearnedOn: string | null, today: string): number | null {
  if (!lastLearnedOn) return null;
  // Both are calendar dates, read as UTC midnights, so a change of clocks never makes a day count wrong.
  const gap = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastLearnedOn}T00:00:00Z`)) / 86_400_000);
  return Number.isNaN(gap) ? null : Math.max(0, gap - 1);
}

/** The tier for this many days missed, or null for none. */
export function welcomeBackTier(missed: number | null): WelcomeBackTier | null {
  if (missed === null || missed < WELCOME_BACK_FROM.kept) return null;
  if (missed >= WELCOME_BACK_FROM.fresh) return 'fresh';
  if (missed >= WELCOME_BACK_FROM.memories) return 'memories';
  if (missed >= WELCOME_BACK_FROM.built) return 'built';
  if (missed >= WELCOME_BACK_FROM.warm) return 'warm';
  return 'kept';
}

/** How many items a warm-up holds after this many days missed. */
export function warmupSize(missed: number | null): number {
  return WARMUP_SIZE[welcomeBackTier(missed) ?? 'warm'];
}

/** What the learner has built, shown from a week away: a reason to come back that is theirs, not a debt. */
export interface WelcomeBackBuilt {
  /** days with a finished lesson or practice, ever */
  daysLearned: number;
  /** the longest streak there has been */
  longestStreak: number;
  /** different lessons finished */
  lessons: number;
  /** things standing in their garden */
  garden: number;
}

/** "You were here", from a month away: where they began, in their own history. */
export interface WelcomeBackMemories {
  /** the day of their first finished lesson, 'YYYY-MM-DD' in their zone */
  startedOn: string;
  /** that lesson's title, in the learner's language */
  firstLesson: string;
  /** the first story they read to the end, by its own title, or null */
  firstStory: string | null;
}

/** GET /me/welcome-back: what Home says to a learner back after a gap, or null when they were not away. */
export interface WelcomeBackView {
  daysMissed: number;
  tier: WelcomeBackTier;
  /** the last learning day before the gap; it names this absence, so a card put away for it stays away */
  since: string;
  /** the items a warm-up would hold now: 0 when nothing learned can be reviewed */
  warmup: number;
  /** from `built` on */
  built: WelcomeBackBuilt | null;
  /** from `memories` on, once a lesson has been finished */
  memories: WelcomeBackMemories | null;
}

/**
 * Whether Home shows the card: away long enough, not back to learning today (the card's work is then done), and not put
 * away for this absence. `putAwaySince` is the `since` of the absence last put away on this device.
 */
export function showWelcomeBack(view: WelcomeBackView | null, learnedToday: boolean, putAwaySince: string | null): view is WelcomeBackView {
  return view !== null && !learnedToday && view.daysMissed >= WELCOME_BACK_CARD_FROM && view.since !== putAwaySince;
}
