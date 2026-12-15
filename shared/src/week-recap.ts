/**
 * Your week in Kurdish: what Home says about last week in the first days of a new one. The days come from GET /me/today
 * and the rest from GET /me/week-recap; this turns them into the card both apps show, so the phone and the website say
 * the same. It counts only what is stored, leads with the days learned, and never compares a learner with anyone else
 * unless they are a known adult in a league.
 */
import type { TodayDay, TodayWeeks } from './daily-view.js';
import type { LeagueWeekResult } from './leagues.js';

/** GET /me/week-recap: what last week held beyond its days, in the learner's zone. */
export interface WeekRecapExtras {
  /** the first day of the week it covers, 'YYYY-MM-DD' */
  weekOf: string;
  /** stories read to the end */
  stories: number;
  /** words saved from the dictionary */
  savedWords: number;
  /** things that came into the garden */
  planted: number;
  /** different lessons of the road finished before the week began, and by its end */
  lessonsBefore: number;
  lessonsAfter: number;
  /** the league week closed most recently; its place and group size left out for anyone not known to be an adult */
  league: LeagueWeekResult | null;
}

/** How the week is headed: the first week of lessons, every day, most days, some, or a start. */
export type WeekRecapHeadline = 'first' | 'everyDay' | 'strong' | 'good' | 'start';

export type WeekRecapStatKey = 'lessons' | 'xp' | 'stories' | 'practice' | 'words' | 'garden';

/** The card: its headline, the seven days, up to four numbers, a milestone and the league's word. */
export interface WeekRecap {
  weekOf: string;
  headline: WeekRecapHeadline;
  /** each of the seven days in order: learned, a rest day or a day of a break, kept by a freeze or a restore, or none of these */
  days: ('learned' | 'kept' | 'rest' | 'none')[];
  daysLearned: number;
  stats: { key: WeekRecapStatKey; value: number }[];
  /** the lesson count passed during the week, said as "that makes N lessons" */
  milestone: number | null;
  /** said only for a league week, or a personal week whose goal was met */
  league: LeagueWeekResult | null;
}

/** Days into the new week (0 its first) during which Home shows last week's card. */
export const WEEK_RECAP_DAYS = 3;

/** The most numbers the card shows, so it stays a glance. */
export const WEEK_RECAP_STATS = 4;

/** Lesson counts worth saying when a week passes them. */
export const LESSON_MILESTONES: readonly number[] = [10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000];

/** Whether Home looks back at last week now: early in a new week, after a week with some learning. */
export function weekRecapDue(weeks: TodayWeeks): boolean {
  return weeks.at < WEEK_RECAP_DAYS && weeks.last.length === 7 && weeks.last.some((d) => d.learned);
}

/** The biggest lesson count passed during the week, or null. */
export function lessonMilestone(before: number, after: number): number | null {
  let passed: number | null = null;
  for (const m of LESSON_MILESTONES) if (before < m && after >= m) passed = m;
  return passed;
}

function headlineFor(daysLearned: number, extras: WeekRecapExtras): WeekRecapHeadline {
  if (extras.lessonsBefore === 0 && extras.lessonsAfter > 0) return 'first';
  if (daysLearned >= 7) return 'everyDay';
  if (daysLearned >= 5) return 'strong';
  if (daysLearned >= 3) return 'good';
  return 'start';
}

/** Whether a league week says something on its own: a result in a league, or a personal goal met. */
function leagueWorthSaying(league: LeagueWeekResult | null): LeagueWeekResult | null {
  if (!league) return null;
  if (league.mode === 'league' && league.outcome) return league;
  return league.mode === 'personal' && league.goalMet ? league : null;
}

/**
 * The card for last week's seven days and the server's extras. Numbers come in a fixed order and only when above
 * zero, so a quiet week shows a few true things rather than a row of noughts. Null when the week holds no learning.
 */
export function weekRecap(last: readonly TodayDay[], extras: WeekRecapExtras): WeekRecap | null {
  const daysLearned = last.filter((d) => d.learned).length;
  if (daysLearned === 0) return null;
  const sum = (pick: (d: TodayDay) => number): number => last.reduce((n, d) => n + pick(d), 0);
  const all: { key: WeekRecapStatKey; value: number }[] = [
    { key: 'lessons', value: sum((d) => d.lessons) },
    { key: 'xp', value: sum((d) => d.xp) },
    { key: 'stories', value: extras.stories },
    { key: 'practice', value: sum((d) => d.practice) },
    { key: 'words', value: extras.savedWords },
    { key: 'garden', value: extras.planted },
  ];
  return {
    weekOf: extras.weekOf,
    headline: headlineFor(daysLearned, extras),
    days: last.map((d) => (d.learned ? 'learned' : d.rest ? 'rest' : d.frozen ? 'kept' : 'none')),
    daysLearned,
    stats: all.filter((s) => s.value > 0).slice(0, WEEK_RECAP_STATS),
    milestone: lessonMilestone(extras.lessonsBefore, extras.lessonsAfter),
    league: leagueWorthSaying(extras.league),
  };
}
