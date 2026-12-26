/**
 * How Zêr is earned beyond the daily cycle, quests and trees, as numbers the server pays by and the apps can say. Zêr
 * is earned by learning and by playing other people, by Hevalo+ members only (`memberPay`), and a daily cap means
 * nothing can be farmed.
 */
import { memberPay } from './plus.js';

/**
 * The most Zêr anyone can earn in one UTC day, every earning source together; purchases and the members' box do not
 * count. Just above an honest member's best day (the 365-day milestone at 200 with the daily Zêr, chests, a harvest, three
 * wins, the podiums and a festival's end on top), and at €3.50 it bounds what any farming could ever produce.
 */
export const DAILY_EARNED_ZER_CAP = 350;

/** Streak lengths that pay a member, with what they pay. */
export const STREAK_MILESTONES: ReadonlyArray<{ days: number; zer: number }> = [
  { days: 7, zer: 10 },
  { days: 14, zer: 15 },
  { days: 30, zer: 25 },
  { days: 60, zer: 40 },
  { days: 100, zer: 60 },
  { days: 200, zer: 100 },
  { days: 365, zer: 200 },
];

/** A milestone pays again only when a new streak reaches it at least this many days after it last paid. */
export const STREAK_MILESTONE_REPEAT_DAYS = 60;

/** The milestones a streak passes when it grows from `before` to `after` days, smallest first. */
export function streakMilestonesBetween(before: number, after: number): Array<{ days: number; zer: number }> {
  return STREAK_MILESTONES.filter((m) => m.days > before && m.days <= after);
}

/** The next milestone above a streak, or null past the last. */
export function nextStreakMilestone(days: number): { days: number; zer: number } | null {
  return STREAK_MILESTONES.find((m) => m.days > days) ?? null;
}

/** What a member's win against other people in an online game pays. */
export const ONLINE_WIN_ZER = 2;
/** Wins that pay in one UTC day; more are still wins, just unpaid. */
export const PAID_WINS_PER_DAY = 3;
/** Accounts a game needs, the winner's included, for a win to pay. */
export const WIN_MIN_ACCOUNTS = 2;

/** What a win pays this player: nothing unless a member. */
export function onlineWinZer(plus: boolean): number {
  return memberPay(ONLINE_WIN_ZER, plus);
}

/** What a quiz night's podium pays a member, first to third. */
export const QUIZ_PODIUM_ZER: readonly number[] = [5, 3, 2];
/** Accounts a quiz room needs, the podium's included, for its podium to pay. */
export const QUIZ_PODIUM_MIN_ACCOUNTS = 4;
/** Podium places that pay one person in one UTC day, so hosting room after room with the same few accounts pays little. */
export const PAID_PODIUMS_PER_DAY = 3;

/** What a podium place pays: nothing below third, in a room of fewer than four accounts, or to anyone not a member. */
export function quizPodiumZer(place: number, accounts: number, plus: boolean): number {
  if (accounts < QUIZ_PODIUM_MIN_ACCOUNTS || !Number.isInteger(place) || place < 1) return 0;
  const zer = QUIZ_PODIUM_ZER[place - 1];
  return zer ? memberPay(zer, plus) : 0;
}
