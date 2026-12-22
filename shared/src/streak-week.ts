/**
 * The week a kept streak is shown in: seven days from the learner's week start, each learned, frozen, a rest day, today,
 * missed or ahead. The server says which days were learned, frozen or rest days (`recent`) and what today is in the
 * learner's timezone; this lays them out alike on both apps.
 */
import { dateTag } from './date-tag.js';
import { DAY_MS } from './time.js';
import { firstDayOfWeek, fromDay, toDay } from './week-start.js';
import { wordIn, wordSet } from './word-sets/words.js';

export type WeekDayState = 'learned' | 'frozen' | 'rest' | 'today' | 'missed' | 'ahead';

export interface WeekDay {
  /** YYYY-MM-DD */
  date: string;
  /** 0 Sunday to 6 Saturday, for its name in the reader's language */
  weekday: number;
  state: WeekDayState;
  /** the learner's today, whatever its state (learned once today's lesson is done) */
  isToday: boolean;
}

/** A day the server says was learned on, kept by a freeze, or a rest day or a day of a planned break (shared streak-holds). */
export interface RecentDay {
  date: string;
  kind: 'learned' | 'frozen' | 'rest';
}

/** Which of a day's kinds it shows: learned over a rest day, a rest day over frozen. */
const RANK: Record<RecentDay['kind'], number> = { learned: 2, rest: 1, frozen: 0 };

/**
 * The seven days of the week `today` falls in, from `startsOn` (0 Sunday to 6 Saturday). A day learned shows as learned
 * whatever else it was; a rest day not learned shows as one, today and the days ahead included, so the week says when
 * the next one comes.
 */
export function streakWeek({ today, recent, startsOn }: { today: string; recent: readonly RecentDay[]; startsOn: number }): WeekDay[] {
  const now = toDay(today);
  const first = toDay(firstDayOfWeek(today, startsOn));
  const kinds = new Map<string, RecentDay['kind']>();
  for (const day of recent) {
    const held = kinds.get(day.date);
    if (held === undefined || RANK[day.kind] > RANK[held]) kinds.set(day.date, day.kind);
  }
  return Array.from({ length: 7 }, (_, i) => {
    const ms = first + i * DAY_MS;
    const date = fromDay(ms);
    const kind = kinds.get(date);
    const state: WeekDayState =
      kind === 'learned' && ms <= now
        ? 'learned'
        : kind === 'rest'
          ? 'rest'
          : ms > now
            ? 'ahead'
            : ms === now
              ? 'today'
              : kind === 'frozen'
                ? 'frozen'
                : 'missed';
    return { date, weekday: new Date(ms).getUTCDay(), state, isToday: ms === now };
  });
}

/**
 * A weekday's name in the reader's language (0 Sunday to 6 Saturday), whole or as the one letter a week row heads its
 * column with. Kurdish uses the course's own day names, which browsers and phones may not have.
 */
export function weekdayName(weekday: number, locale: string, width: 'long' | 'narrow' = 'long'): string {
  const dialect = locale === 'ku' ? 'kmr' : locale === 'ckb' ? 'ckb' : null;
  if (dialect) {
    // The course's set starts on Saturday.
    const name = wordIn(wordSet('days')[(weekday + 1) % 7]!, dialect);
    return width === 'long' ? name : ([...name][0] ?? '');
  }
  // 4 January 1970 was a Sunday.
  return new Intl.DateTimeFormat(dateTag(locale), { weekday: width, timeZone: 'UTC' }).format(new Date(Date.UTC(1970, 0, 4 + weekday)));
}
