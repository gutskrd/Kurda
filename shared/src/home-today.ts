/**
 * Home's "Today" card on the website and the phone: the greeting for the learner's hour, and the one next step it offers
 * from what the day holds. Pure, so both apps say the same thing and it is tested once.
 */

/** The part of the day the greeting is for. */
export type HomeGreeting = 'morning' | 'afternoon' | 'evening';

/** The greeting at an hour of the learner's own clock (0–23): morning from five, afternoon from noon, evening from six. */
export function homeGreetingAt(hour: number): HomeGreeting {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

/** What the day holds, as far as the card's next step goes. */
export interface HomeDay {
  /** Chests ready to open, today's and earlier days'. */
  chests: number;
  /** Today's Zêr can be claimed now. */
  zer: boolean;
  /** A lesson or practice was finished today. */
  learnedToday: boolean;
  /** Days in a row so far. */
  streak: number;
  /** Today's quests not yet done. */
  questsLeft: number;
}

/**
 * The card's one next step: a reward waiting comes first (a chest, then today's Zêr), then the day's lesson (to keep
 * a streak, or to start one), then the quests still open, and with nothing left, that the day is done.
 */
export type HomeStep =
  | { kind: 'chest' }
  | { kind: 'zer' }
  | { kind: 'lesson'; keep: boolean }
  | { kind: 'quests'; left: number }
  | { kind: 'done' };

export function homeStep(day: HomeDay): HomeStep {
  if (day.chests > 0) return { kind: 'chest' };
  if (day.zer) return { kind: 'zer' };
  if (!day.learnedToday) return { kind: 'lesson', keep: day.streak > 0 };
  if (day.questsLeft > 0) return { kind: 'quests', left: day.questsLeft };
  return { kind: 'done' };
}
