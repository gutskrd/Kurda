/**
 * Pure reminder rules: for one learner at one moment, whether to remind them, which kind, and in which words. The job
 * runs hourly and only learners whose local hour matches are sent one. Adults with a streak hear about it; minors hear
 * one gentle line a day while a streak lives (if they turned reminders on) and nothing after a lapse. After a lapse an
 * adult hears a gentle line a day for a week, then one note that the reminders stop, then two "your place is saved"
 * notes at two weeks and a month, and nothing more until they come back.
 */
import { isAppLocale } from '@kurda/shared';
import { dayDiff } from '../streaks/streak-logic.js';
import type { PushPicture } from '../push/pictures.js';
import { REMINDER_COPY, type ReminderCopy, type ReminderMessage } from './reminder-copy.js';

export type { ReminderMessage } from './reminder-copy.js';

/** Default send hour when we have no practice history for a user and they planned no time of day. */
export const FALLBACK_HOUR = 19;
/** The latest hour a minor is reminded at, whatever their habit or plan: children are not pinged late in the evening. */
export const MINOR_LATEST_HOUR = 20;
/** The late nudge for a long streak, early enough to sit before most people's quiet hours and well before midnight. */
export const LAST_CHANCE_HOUR = 21;
export const LAST_CHANCE_MIN_STREAK = 7;
/** Days after sign-up on which someone who has not begun yet hears a welcome. */
export const WELCOME_DAYS = 3;
/** Days after a lapse on which an adult still hears one gentle line a day. */
export const LAPSED_DAYS = 7;
/** The day after those, when one note says the daily reminders stop. */
export const STOP_DAY = LAPSED_DAYS + 1;
/** Days away on which an adult hears that their place is saved; after the last, nothing until they return. */
export const SAVED_DAYS: readonly number[] = [14, 30];
/** A streak this long is a habit: the reminder comes an hour after the usual time, a safety net rather than a cue. */
export const HABIT_STREAK = 28;
/** Words a learner heard are not used for them again within this many days, while others are left. */
export const REPEAT_AFTER_DAYS = 7;
/** How often a pick ignores how well each wording is followed, so every wording keeps being tried. */
export const EXPLORE = 0.1;
/** Sends' worth of the family's average a wording's own record starts from, so a handful of sends cannot crown one. */
export const PRIOR_SENDS = 10;

export type ReminderKind = 'primary' | 'last_chance' | 'welcome' | 'lapsed' | 'stop' | 'saved';

export interface ReminderContext {
  /** known to be 18 or over; minors hear no late nudge and nothing after a lapse */
  adult: boolean;
  /** the stored streak still holds today: its missed days fit the freezes held */
  streakAlive: boolean;
  currentStreak: number;
  freezes: number;
  /** whether they have ever learned or played; someone who never began hears only the welcome days */
  started: boolean;
  /** local days since they last learned or played, or since sign-up for someone who never began; 0 is today */
  daysAway: number;
  /** rest days and days of a break among those, today left out (the job never reminds on one); absent reads as none */
  heldDays?: number;
  /** local days since sign-up */
  accountDays: number;
  /** 0-23 in the user's timezone. */
  localHour: number;
  /** The user's most common practice hour (0-23), or null if unknown. */
  historicalHour: number | null;
  /** The hour of the time of day they planned with their road (shared ROAD_WHEN_HOUR), or null if they chose none. */
  plannedHour?: number | null;
}

const isHour = (h: number | null | undefined): h is number => typeof h === 'number' && Number.isInteger(h) && h >= 0 && h <= 23;

/** Where the primary reminder fires: the historical practice hour, else the hour they planned, else 19:00. */
export function preferredHour(historicalHour: number | null, plannedHour: number | null = null): number {
  if (isHour(historicalHour)) return historicalHour;
  return isHour(plannedHour) ? plannedHour : FALLBACK_HOUR;
}

/**
 * The hour of the day's reminder: the usual hour, an hour later once the streak is a habit, so it lands only if missed.
 * A minor's never comes after MINOR_LATEST_HOUR.
 */
export function reminderHour(ctx: Pick<ReminderContext, 'historicalHour' | 'plannedHour' | 'currentStreak' | 'streakAlive'> & { adult?: boolean }): number {
  const hour = preferredHour(ctx.historicalHour, ctx.plannedHour ?? null);
  const habit = ctx.streakAlive && ctx.currentStreak >= HABIT_STREAK && ctx.historicalHour !== null;
  const due = habit ? Math.min(hour + 1, 23) : hour;
  return ctx.adult === false ? Math.min(due, MINOR_LATEST_HOUR) : due;
}

/**
 * The reminder to send now, or null. Never on a day already learned, nor on the day of sign-up. The 21:00 nudge goes
 * only to an adult with a streak of 7 or more that no freeze would keep, held days not counting as missed, and only
 * when their usual hour is not later.
 */
export function dueReminder(ctx: ReminderContext): ReminderKind | null {
  if (ctx.daysAway <= 0) return null;
  const hour = reminderHour(ctx);
  if (ctx.streakAlive && ctx.currentStreak >= 1) {
    const missed = ctx.daysAway - (ctx.heldDays ?? 0);
    const late = ctx.adult && ctx.currentStreak >= LAST_CHANCE_MIN_STREAK && missed > ctx.freezes && hour <= LAST_CHANCE_HOUR;
    if (late && ctx.localHour === LAST_CHANCE_HOUR) return 'last_chance';
    return ctx.localHour === hour ? 'primary' : null;
  }
  if (ctx.localHour !== hour) return null;
  if (!ctx.started) return ctx.accountDays >= 1 && ctx.accountDays <= WELCOME_DAYS ? 'welcome' : null;
  if (!ctx.adult) return null;
  if (ctx.daysAway <= LAPSED_DAYS) return 'lapsed';
  if (ctx.daysAway === STOP_DAY) return 'stop';
  return SAVED_DAYS.includes(ctx.daysAway) ? 'saved' : null;
}

/** A set of wordings for one situation; the streak's carry the number. */
export type TemplateFamily = keyof ReminderCopy;

/** Which wordings a kind uses: only adults hear their streak's length. */
export function familyOf(kind: ReminderKind, adult: boolean): TemplateFamily {
  switch (kind) {
    case 'primary':
      return adult ? 'streak' : 'gentle';
    case 'last_chance':
      return 'lastChance';
    case 'welcome':
      return 'welcome';
    case 'lapsed':
      return 'gentle';
    case 'stop':
      return 'stop';
    case 'saved':
      return 'saved';
  }
}

/** The ids of a family's wordings, as the send log records them: `streak.0`, `streak.1`, … */
export function templateIds(family: TemplateFamily): string[] {
  return REMINDER_COPY.en[family].map((_, i) => `${family}.${i}`);
}

/** The wordings whose joke has a picture; the others go without, rather than with one that says something else. */
export const REMINDER_PICTURES: ReadonlyMap<string, PushPicture> = new Map([
  ['streak.3', 'rooster'],
  ['streak.4', 'tea'],
  ['streak.5', 'apple'],
  ['gentle.2', 'pigeon-letter'],
  ['gentle.3', 'apple'],
  ['gentle.5', 'hen'],
  ['welcome.0', 'tea'],
  ['welcome.1', 'village'],
  ['welcome.2', 'apple'],
  ['lastChance.1', 'village'],
]);

/** How often a wording was sent and followed by learning within two hours, summed over every learner. */
export interface TemplateRecord {
  sent: number;
  followed: number;
}

/**
 * The wording for one learner: never one they heard in the last REPEAT_AFTER_DAYS while another is left, else the one
 * heard longest ago. Among those it mostly takes the wording most often followed by learning, each record drawn toward
 * the family's average by PRIOR_SENDS so a new one is not judged on a handful of sends, and EXPLORE of the time any of
 * them, so the record keeps learning.
 */
export function pickTemplate(
  family: TemplateFamily,
  heard: ReadonlyMap<string, string>,
  today: string,
  record: ReadonlyMap<string, TemplateRecord>,
  random: () => number = Math.random,
): string {
  const ids = templateIds(family);
  const fresh = ids.filter((id) => {
    const last = heard.get(id);
    return last === undefined || dayDiff(last, today) >= REPEAT_AFTER_DAYS;
  });
  let pool = fresh;
  if (pool.length === 0) {
    // every one was heard lately: dates as 'YYYY-MM-DD' sort as text, so the first is the longest ago
    const oldest = ids.map((id) => heard.get(id) ?? '').sort()[0];
    pool = ids.filter((id) => heard.get(id) === oldest);
  }
  const anyOf = (list: string[]): string => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;
  if (pool.length === 1 || random() < EXPLORE) return anyOf(pool);
  const sum = (field: keyof TemplateRecord): number => ids.reduce((total, id) => total + (record.get(id)?.[field] ?? 0), 0);
  const mean = sum('sent') > 0 ? sum('followed') / sum('sent') : 0.5;
  const rate = (id: string): number => {
    const r = record.get(id);
    return ((r?.followed ?? 0) + PRIOR_SENDS * mean) / ((r?.sent ?? 0) + PRIOR_SENDS);
  };
  const best = Math.max(...pool.map(rate));
  return anyOf(pool.filter((id) => rate(id) === best));
}

/** A wording's words in the account's app language (English for anything the app does not speak); `streak` fills the number. */
export function reminderMessage(template: string, streak: number, locale?: string | null): ReminderMessage {
  const copy = REMINDER_COPY[isAppLocale(locale) ? locale : 'en'];
  const [family, index] = template.split('.') as [string, string | undefined];
  const known: TemplateFamily = family in copy ? (family as TemplateFamily) : 'gentle';
  const list = copy[known];
  const entry = list[Number(index)] ?? list[0]!;
  return typeof entry === 'function' ? entry(streak) : { ...entry };
}
