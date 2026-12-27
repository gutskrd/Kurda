import { numberText } from '@kurda/shared';
import { isRTL } from '../i18n/format';
import type { Locale } from '../i18n/translations';
import { isRecord, widgetSkyAt, type WidgetSky } from './contract';
import { widgetText, type WidgetStringKey } from './strings';

/**
 * "Hevalo's window", the streak's home-screen widget: the painted window at the phone's hour, whoever is up at that
 * hour on its sill, the streak on a small sign, and one line. It asks the server for nothing: the app leaves it the
 * day it last heard of (windowDay.ts), and the widget works out the rest by the phone's clock, here on Android and
 * by the same rules in Swift on iPhone (mobile/targets/letter-widget/WindowWidget.swift; window.test.ts holds the
 * two to each other).
 *
 * A streak that may have ended is never spoken of: the number is taken down, the window stays open.
 */

/** The widget's kind on iPhone and its name on Android. */
export const WINDOW_KIND = 'WindowWidget';

/** Where the app leaves what the window shows, beside the letter widget's own (contract.ts). */
export const WINDOW_KEYS = { day: 'window.day', locale: 'window.locale' } as const;

/** What the app leaves: the streak as it last stood. Days are 'YYYY-MM-DD'. */
export interface WindowDay {
  streak: number;
  /** The last day the streak counts, a day kept by a freeze or a rest among them. */
  activeOn: string | null;
  /** The last day with a finished lesson or practice. */
  learnedOn: string | null;
  /** Whether a day count is shown to this learner at all. */
  counts: boolean;
}

export function readWindowDay(left: string | null): WindowDay | null {
  try {
    const v: unknown = left === null ? null : JSON.parse(left);
    if (!isRecord(v) || typeof v.streak !== 'number' || typeof v.counts !== 'boolean') return null;
    const day = (d: unknown): string | null => (typeof d === 'string' ? d : null);
    return { streak: v.streak, counts: v.counts, activeOn: day(v.activeOn), learnedOn: day(v.learnedOn) };
  } catch {
    return null;
  }
}

/** Who is at the window at each sky, before today's learning and after it. */
export const WINDOW_SCENES = {
  dawn: { open: 'rooster', done: 'hen' },
  day: { open: 'apple', done: 'pleased' },
  dusk: { open: 'tea', done: 'pigeon' },
  night: { open: 'awake', done: 'asleep' },
} as const satisfies Record<WidgetSky, { open: string; done: string }>;

export type WindowScene = (typeof WINDOW_SCENES)[WidgetSky]['open' | 'done'];

export interface WindowView {
  scene: WindowScene;
  /** Today's learning is done. */
  done: boolean;
  /** The streak, or null where no number is shown. */
  count: number | null;
  line: string;
}

/** A day of the phone's own calendar, `back` days before `now`. */
function dayOf(now: Date, back = 0): string {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  return [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** Which of its two lines the window says today: they take turns, day by day. */
function turnOf(now: Date): 1 | 2 {
  return Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000) % 2 === 0 ? 1 : 2;
}

export function windowView(day: WindowDay | null, now: Date, locale: Locale): WindowView {
  const sky = widgetSkyAt(now.getHours());
  const [today, yesterday, turn] = [dayOf(now), dayOf(now, 1), turnOf(now)];
  // A phone behind the learner's own time zone may still be in yesterday, so a later day counts as today.
  const done = (day?.learnedOn ?? '') >= today;
  const running = (day?.activeOn ?? '') >= yesterday;
  const key: WidgetStringKey = done
    ? `window.${sky}.done.${turn}`
    : !day?.learnedOn
      ? 'window.hello'
      : running || day.learnedOn >= yesterday
        ? `window.${sky}.open.${turn}`
        : `window.away.${turn}`;
  return {
    scene: WINDOW_SCENES[sky][done ? 'done' : 'open'],
    done,
    count: day?.counts && running && day.streak > 0 ? day.streak : null,
    line: directed(widgetText(locale, key), locale),
  };
}

/** A line that opens with Hevalo's name still runs the way its language does. */
const directed = (text: string, locale: Locale): string => (isRTL(locale) ? `\u200F${text}` : text);

/** The word under the number, and the number in the language's own digits. */
export function windowCount(count: number, locale: Locale): { number: string; word: string } {
  return { number: numberText(count, locale), word: widgetText(locale, count === 1 ? 'window.day' : 'window.days') };
}

/** The widget in words, for a screen reader. */
export function windowLabel(view: WindowView, locale: Locale): string {
  const count = view.count === null ? '' : Object.values(windowCount(view.count, locale)).join(' ');
  return [count, view.done ? widgetText(locale, 'window.done') : '', view.line].filter(Boolean).join('. ');
}

/** What a tap opens: the next lesson, or the app once today is done. */
export const windowLink = (view: Pick<WindowView, 'done'>): string => (view.done ? 'hevalo://' : 'hevalo://app/learn/next');
