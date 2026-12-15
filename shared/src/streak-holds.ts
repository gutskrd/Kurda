/**
 * Rest days and planned breaks: days chosen ahead on which a streak waits instead of breaking. A learner may keep one
 * weekly rest day and plan a break of up to a month for travel, illness, exams or Ramadan; neither spends a freeze,
 * and learning on such a day still counts. Both are chosen in advance, so neither can rescue a day already missed. No
 * reason for a break is asked or kept. Every day is the learner's own calendar day ('YYYY-MM-DD') and nothing here
 * reads a clock: the server passes its today.
 */
import type { RecentDay } from './streak-week.js';
import { addDays } from './week-start.js';

/** The longest break, in days: long enough for Ramadan. */
export const BREAK_MAX_DAYS = 30;
/** How far ahead a break may begin. */
export const BREAK_AHEAD_DAYS = 90;
/** Days of breaks a learner may plan within any year, so a streak still means days learned. */
export const BREAK_YEAR_DAYS = 60;
/** A changed rest day begins only once this many days have passed since the last one, so no week holds two. */
export const REST_GAP_DAYS = 7;

/** One stored rule: a weekly rest day from `startsOn` (until `endsOn` when replaced), or a break from `startsOn` to `endsOn`. */
export interface StreakHold {
  kind: 'rest' | 'break';
  /** the rest day, 0 Sunday to 6 Saturday; null for a break */
  weekday: number | null;
  startsOn: string;
  /** the last day it holds, inclusive; null for the rest day in force */
  endsOn: string | null;
}

/** What the apps show and change: the rest day in force or to come, the break in force or to come, and the days left for breaks. */
export interface StreakHolds {
  rest: { weekday: number; from: string } | null;
  /** the next of the learner's rest days from today on, or null without one */
  nextRest: string | null;
  break: { from: string; until: string } | null;
  /** days of breaks still free to plan this year (`BREAK_YEAR_DAYS` less those begun in the last year) */
  breakDaysLeft: number;
}

/** Why a break cannot be planned as asked. */
export type BreakRefusal = 'order' | 'too_soon' | 'too_far' | 'too_long' | 'overlap' | 'year';

const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Whole days from `a` to `b`. */
function between(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Whether one rule holds `date`. */
function holdsDay(hold: StreakHold, date: string): boolean {
  if (date < hold.startsOn || (hold.endsOn !== null && date > hold.endsOn)) return false;
  return hold.kind === 'break' || weekdayOf(date) === hold.weekday;
}

/** Whether a streak waits on `date`: it is a rest day or a day of a break. */
export function isHeld(holds: readonly StreakHold[], date: string): boolean {
  return holds.some((h) => holdsDay(h, date));
}

/** The days of a break, first and last included. */
export function breakLength(from: string, until: string): number {
  return between(from, until) + 1;
}

/** The rest rule in force or to come: the latest one without an end. */
function openRest(holds: readonly StreakHold[]): StreakHold | null {
  return holds.filter((h) => h.kind === 'rest' && h.endsOn === null).sort((a, b) => (a.startsOn < b.startsOn ? 1 : -1))[0] ?? null;
}

/** The last rest day on or before `today` under any rest rule, kept or replaced, or null. */
function lastRestDay(holds: readonly StreakHold[], today: string): string | null {
  let last: string | null = null;
  for (const h of holds) {
    if (h.kind !== 'rest' || h.weekday === null || h.startsOn > today) continue;
    const end = h.endsOn !== null && h.endsOn < today ? h.endsOn : today;
    const back = (weekdayOf(end) - h.weekday + 7) % 7;
    const day = addDays(end, -back);
    if (day >= h.startsOn && (last === null || day > last)) last = day;
  }
  return last;
}

/**
 * The day a newly chosen rest day's rule begins: tomorrow, or a week after the last rest day if that is later, so no
 * seven days hold two rest days whatever is chosen or changed.
 */
export function restStartsOn(holds: readonly StreakHold[], today: string): string {
  const tomorrow = addDays(today, 1);
  const last = lastRestDay(holds, today);
  if (last === null) return tomorrow;
  const after = addDays(last, REST_GAP_DAYS);
  return after > tomorrow ? after : tomorrow;
}

/** The first of a rest rule's days on or after `from`. */
export function firstRestDay(weekday: number, from: string): string {
  return addDays(from, (weekday - weekdayOf(from) + 7) % 7);
}

/** The next rest day from `today` on, under the rule in force or to come. */
export function nextRestDay(holds: readonly StreakHold[], today: string): string | null {
  const rest = openRest(holds);
  if (!rest || rest.weekday === null) return null;
  return firstRestDay(rest.weekday, rest.startsOn > today ? rest.startsOn : today);
}

/**
 * The break in force or to come on `today`, if any. One that goes on past today comes first, so a break ending today
 * does not hide the next one already planned.
 */
export function currentBreak(holds: readonly StreakHold[], today: string): StreakHold | null {
  const breaks = holds.filter((h) => h.kind === 'break' && h.endsOn !== null && h.endsOn >= today);
  const rank = (h: StreakHold) => (h.endsOn! > today ? 0 : 1);
  return breaks.sort((a, b) => rank(a) - rank(b) || (a.startsOn < b.startsOn ? -1 : 1))[0] ?? null;
}

/** Days of breaks begun within the year before `today`, today's included. */
function breakDaysThisYear(holds: readonly StreakHold[], today: string): number {
  const since = addDays(today, -364);
  return holds
    .filter((h) => h.kind === 'break' && h.endsOn !== null && h.startsOn >= since)
    .reduce((sum, h) => sum + breakLength(h.startsOn, h.endsOn!), 0);
}

/** Days of breaks still free to plan on `today`. */
export function breakDaysLeft(holds: readonly StreakHold[], today: string): number {
  return Math.max(0, BREAK_YEAR_DAYS - breakDaysThisYear(holds, today));
}

/**
 * Why a break from `from` to `until` cannot be planned on `today`, or null when it can: it begins tomorrow at the
 * earliest and within `BREAK_AHEAD_DAYS`, lasts at most `BREAK_MAX_DAYS`, no other break goes on past today, and it
 * fits the year's days left.
 */
export function breakRefusal(holds: readonly StreakHold[], from: string, until: string, today: string): BreakRefusal | null {
  if (until < from) return 'order';
  if (from <= today) return 'too_soon';
  if (between(today, from) > BREAK_AHEAD_DAYS) return 'too_far';
  const days = breakLength(from, until);
  if (days > BREAK_MAX_DAYS) return 'too_long';
  if (holds.some((h) => h.kind === 'break' && h.endsOn !== null && h.endsOn > today)) return 'overlap';
  if (days > breakDaysLeft(holds, today)) return 'year';
  return null;
}

/** What the apps are told on `today`. */
export function streakHoldsView(holds: readonly StreakHold[], today: string): StreakHolds {
  const rest = openRest(holds);
  const pause = currentBreak(holds, today);
  return {
    rest: rest && rest.weekday !== null ? { weekday: rest.weekday, from: rest.startsOn } : null,
    nextRest: nextRestDay(holds, today),
    break: pause ? { from: pause.startsOn, until: pause.endsOn! } : null,
    breakDaysLeft: breakDaysLeft(holds, today),
  };
}

/**
 * The rest days and days of a break after `today` and up to `days` ahead, as the week row reads them. The server's own
 * days stop at today, so the apps add these to show what is coming.
 */
export function restDaysAhead(view: StreakHolds, today: string, days = 7): RecentDay[] {
  const out: RecentDay[] = [];
  for (let i = 1; i <= days; i++) {
    const date = addDays(today, i);
    const rest = view.rest !== null && date >= view.rest.from && weekdayOf(date) === view.rest.weekday;
    const pause = view.break !== null && date >= view.break.from && date <= view.break.until;
    if (rest || pause) out.push({ date, kind: 'rest' });
  }
  return out;
}

/** The month `by` months from `month` ('YYYY-MM'). */
export function shiftMonth(month: string, by: number): string {
  const [year, index] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, index - 1 + by, 1)).toISOString().slice(0, 7);
}

/** The days of `month` ('YYYY-MM') in weeks from `startsOn` (0 Sunday), with null where a week runs into another month. */
export function monthWeeks(month: string, startsOn: number): (string | null)[][] {
  const first = `${month}-01`;
  const cells: (string | null)[] = Array.from({ length: (weekdayOf(first) - startsOn + 7) % 7 }, () => null);
  const days = between(first, `${shiftMonth(month, 1)}-01`);
  for (let i = 0; i < days; i++) cells.push(addDays(first, i));
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** The first and last months a break's days can fall in, from tomorrow to the last day of the latest break. */
export function breakMonths(today: string): { first: string; last: string } {
  return { first: addDays(today, 1).slice(0, 7), last: addDays(today, BREAK_AHEAD_DAYS + BREAK_MAX_DAYS - 1).slice(0, 7) };
}

/** A break being picked on the calendar: the first day, then the last. */
export interface BreakPick {
  from: string | null;
  until: string | null;
}

const canStart = (date: string, today: string, left: number): boolean => left > 0 && date > today && between(today, date) <= BREAK_AHEAD_DAYS;
const canEnd = (from: string, date: string, left: number): boolean => date >= from && breakLength(from, date) <= Math.min(BREAK_MAX_DAYS, left);

/** Whether tapping `date` does anything: it can begin a break, or end the one being picked; `left` is the year's days left. */
export function breakDayOpen(pick: BreakPick, date: string, today: string, left: number): boolean {
  return canStart(date, today, left) || (pick.from !== null && pick.until === null && canEnd(pick.from, date, left));
}

/**
 * The pick after tapping `date`: a first day, then a last day on or after it that keeps the break within its rules (the
 * first day again makes a one-day break). Any other day begins a new pick, and a day no break could use changes nothing.
 */
export function tapBreakDay(pick: BreakPick, date: string, today: string, left: number): BreakPick {
  if (pick.from !== null && pick.until === null && canEnd(pick.from, date, left)) return { from: pick.from, until: date };
  if (canStart(date, today, left)) return { from: date, until: null };
  return pick;
}
