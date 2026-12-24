/**
 * Learning together: a circle of two to five people who learn side by side. Each week the circle shares one goal, and
 * when it is met everyone who learned that week collects the same gems; nobody loses anything when it is not. Friends
 * and family cheer each other's milestones with a few warm Kurdish words, never a negative one. Circles form between
 * friends or within a family, and a circle with a child in it stays inside that child's family. The server counts and
 * pays; these are the rules and shapes both apps read.
 */
import type { TogetherWork } from './circle-works.js';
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
 * lessons and practice sessions finished. Weeks take turns, so the goal feels new each Monday.
 */
export const TOGETHER_KINDS = ['days', 'lessons'] as const;
export type TogetherKind = (typeof TOGETHER_KINDS)[number];

/** A newcomer's share of the week's goal: three learning days or four lessons, about a calm week of learning. */
export const TOGETHER_EACH: Readonly<Record<TogetherKind, number>> = { days: 3, lessons: 4 };

/**
 * The least and most one person's share can be. Three days at least, so a circle of three or more always needs more
 * than one person's week; the most stays well short of a full week, so a share never asks for every day.
 */
export const SHARE_RANGE: Readonly<Record<TogetherKind, { min: number; max: number }>> = { days: { min: 3, max: 6 }, lessons: { min: 3, max: 12 } };

/** How far past their own recent weeks a share reaches: a tenth more, a small stretch rather than a leap. */
const STRETCH = 1.1;
/** The weight of each of the three weeks before this one, the latest first, so the share follows how someone learns now. */
const RECENT_WEIGHTS = [3, 2, 1] as const;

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

/**
 * One person's share of the week's goal from what they did in the three weeks before (`recent`, the latest first, 0 for
 * a week without learning): a little past their weighted average, within `SHARE_RANGE`. Someone new, or back after three
 * quiet weeks, gets the newcomer's share, so nobody starts the week already behind.
 */
export function togetherShare(kind: TogetherKind, recent: readonly number[]): number {
  const weeks = RECENT_WEIGHTS.map((w, i) => ({ w, n: Math.max(0, Number.isFinite(recent[i]) ? recent[i]! : 0) }));
  if (weeks.every((x) => x.n === 0)) return TOGETHER_EACH[kind];
  const mean = weeks.reduce((sum, x) => sum + x.w * x.n, 0) / weeks.reduce((sum, x) => sum + x.w, 0);
  const { min, max } = SHARE_RANGE[kind];
  return Math.min(max, Math.max(min, Math.ceil(mean * STRETCH - 1e-9)));
}

/**
 * The week's goal for a circle: the shares of those who joined added up, counted for at least two people (a newcomer's
 * share stands in for anyone missing) and at most a full circle.
 */
export function togetherTarget(kind: TogetherKind, shares: readonly number[]): number {
  const kept = shares.filter((n) => Number.isFinite(n) && n > 0).slice(0, CIRCLE_MAX);
  while (kept.length < CIRCLE_MIN) kept.push(TOGETHER_EACH[kind]);
  return kept.reduce((sum, n) => sum + n, 0);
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
  /** this learner's own share of the target, a guide rather than a rule: anyone may carry more */
  yourShare: number;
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
  /** what the circle builds together, once two are in it; missing from an older server */
  work?: TogetherWork | null;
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
  /** friends' and family's milestones from the last days, newest first */
  milestones: FriendMilestone[];
  /** cheers this learner was given on their own milestones in the last days, newest first */
  received: ReceivedCheer[];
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

/** A cheer someone gave this learner on one of their milestones. */
export interface ReceivedCheer {
  from: { id: string; username: string; name: string; avatarUrl: string | null };
  cheer: Cheer;
  kind: MilestoneKind;
  value: number;
  at: string;
}

/** A friend or family member this learner may ask into a circle (`GET /me/together/people`). */
export interface TogetherFriend {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  /** in this learner's family */
  family: boolean;
  /** already in or asked to as many circles as anyone may be */
  full: boolean;
}

/** What collecting a goal's gems answers: the view again, and the gems paid, less than the goal's at the day's cap. */
export interface TogetherClaimAnswer extends TogetherView {
  granted: number;
}

/** Why someone cannot be asked into a circle, so the apps can say it kindly. */
export const TOGETHER_REFUSALS = ['not_connected', 'not_with_everyone', 'switch'] as const;
export type TogetherRefusal = (typeof TOGETHER_REFUSALS)[number];
