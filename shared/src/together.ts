/**
 * Learning together: a circle of two to five people who learn side by side. Each week the circle shares one goal, and
 * when it is met everyone who learned that week collects the same gems; nobody loses anything when it is not. Friends
 * cheer each other's milestones with a few warm Kurdish words, never a negative one. Circles form only between accepted
 * friends, and for a child only inside the family a parent linked. The server counts and pays; these are the rules and
 * shapes both apps read.
 */
import { weekStart } from './leagues.js';

/** The fewest and most people a circle holds, its starter included. */
export const CIRCLE_MIN = 2;
export const CIRCLE_MAX = 5;

/** The most circles one learner is in or asked to at once, so a week stays a few shared goals rather than a chore list. */
export const CIRCLES_EACH = 3;

/** Days an unanswered ask to join stays open. */
export const CIRCLE_ASK_DAYS = 14;

/**
 * What a week's shared goal counts: `days`, the days each person learned (one person's day counts once); `lessons`,
 * lessons finished. Weeks take turns, so the goal feels new each Monday.
 */
export const TOGETHER_KINDS = ['days', 'lessons'] as const;
export type TogetherKind = (typeof TOGETHER_KINDS)[number];

/** Each person's share of the week's goal: three learning days or four lessons, about a calm week of learning. */
export const TOGETHER_EACH: Readonly<Record<TogetherKind, number>> = { days: 3, lessons: 4 };

/** The gems each person who learned that week collects when the circle meets its goal: one fixed amount, never a draw. */
export const TOGETHER_GEWHER = 40;

const WEEK_MS = 7 * 86_400_000;
/** A Monday, so whole weeks count from it. */
const FIRST_MONDAY = Date.UTC(1970, 0, 5);

/** The kind of goal the week starting `week` (a league week key, 'YYYY-MM-DD' Monday) asks. */
export function togetherKind(week: string): TogetherKind {
  const n = Math.round((Date.parse(`${week}T00:00:00Z`) - FIRST_MONDAY) / WEEK_MS);
  return TOGETHER_KINDS[((n % 2) + 2) % 2]!;
}

/** The week's goal for a circle of `people` who have joined: each person's share, for at least two people. */
export function togetherTarget(kind: TogetherKind, people: number): number {
  const n = Number.isFinite(people) ? Math.floor(people) : CIRCLE_MIN;
  return TOGETHER_EACH[kind] * Math.min(CIRCLE_MAX, Math.max(CIRCLE_MIN, n));
}

/** The league week key a moment falls in: weeks run Monday to Monday, 00:00 UTC, the same for everyone in a circle. */
export function togetherWeek(now: Date): string {
  return weekStart(now);
}

/** Someone in a circle as the apps show them. */
export interface TogetherPerson {
  id: string;
  username: string;
  /** the display name, or the username when there is none */
  name: string;
  avatarUrl: string | null;
  you: boolean;
  /** false while asked and not answered yet */
  joined: boolean;
  /** learned at least once this week; never a count, so nobody is ranked inside a circle */
  helped: boolean;
}

/** One week of a circle's shared goal, as this learner sees it. */
export interface TogetherGoal {
  /** the week's Monday, 'YYYY-MM-DD' */
  week: string;
  kind: TogetherKind;
  target: number;
  /** 0..target */
  progress: number;
  done: boolean;
  /** done, this learner helped, and the gems still wait to be collected */
  claimable: boolean;
  claimed: boolean;
  gems: number;
}

/** A circle as this learner sees it. */
export interface TogetherCircle {
  id: string;
  /** joined people first, the learner among them, then those asked */
  people: TogetherPerson[];
  goal: TogetherGoal;
  /** last week's goal while its gems still wait for this learner, else null */
  last: TogetherGoal | null;
  /** this learner was asked to join and has not answered */
  asked: boolean;
  /** who asked them, when they were asked */
  askedBy: string | null;
}

/** Everything about learning together for one learner (`GET /me/together`). */
export interface TogetherView {
  /** the circles they are in, then those they are asked to */
  circles: TogetherCircle[];
  /** whether they may start another circle now */
  canStart: boolean;
  /** friends' milestones from the last days, newest first */
  milestones: FriendMilestone[];
}

/** A circle's goal as a share of its bar, 0..1. */
export function goalShare(goal: Pick<TogetherGoal, 'progress' | 'target'>): number {
  if (goal.target <= 0) return 1;
  return Math.min(1, Math.max(0, goal.progress / goal.target));
}

// ---- milestones and cheers ----------------------------------------------------------

/**
 * What a friend can be cheered for: `days`, a learning-day count reached (never a streak, so nothing is ever lost);
 * `chapter`, a chapter of the road finished; `road`, the whole road finished; `story`, the first story read to the end.
 */
export const MILESTONE_KINDS = ['days', 'chapter', 'road', 'story'] as const;
export type MilestoneKind = (typeof MILESTONE_KINDS)[number];

/** The learning-day counts worth a cheer. */
export const LEARNING_DAY_MARKS = [7, 30, 100, 200, 365, 500, 1000] as const;

/** Whether reaching `days` learning days is a milestone. */
export function isLearningDayMark(days: number): boolean {
  return (LEARNING_DAY_MARKS as readonly number[]).includes(days);
}

/** Days a milestone stays on friends' lists to be cheered. */
export const MILESTONE_DAYS = 7;

/** The warm words a cheer can be: well done, congratulations, hooray, and bless your hands for the effort. */
export const CHEERS = ['aferin', 'piroz', 'biji', 'destxwes'] as const;
export type Cheer = (typeof CHEERS)[number];
export const isCheer = (key: unknown): key is Cheer => typeof key === 'string' && (CHEERS as readonly string[]).includes(key);

/** Each cheer as written in Kurmanji (Latin letters) and in Soranî (Arabic letters); the apps pick by the reader's script. */
export const CHEER_WORDS: Readonly<Record<Cheer, { latin: string; arabic: string }>> = {
  aferin: { latin: 'Aferîn!', arabic: 'ئافەرین!' },
  piroz: { latin: 'Pîroz be!', arabic: 'پیرۆز بێت!' },
  biji: { latin: 'Bijî!', arabic: 'بژی!' },
  destxwes: { latin: 'Destxweş!', arabic: 'دەستخۆش!' },
};

/** A friend's milestone as the cheering friend sees it. */
export interface FriendMilestone {
  id: string;
  who: { id: string; username: string; name: string; avatarUrl: string | null };
  kind: MilestoneKind;
  /** the learning-day count, or the chapter's number; 1 for the road and the first story */
  value: number;
  at: string;
  /** the cheer this learner gave, or null */
  mine: Cheer | null;
}
