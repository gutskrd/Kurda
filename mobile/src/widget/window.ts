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
 *
 * Whoever's phone it is can make the window their own: pictures that take turns by the day where Hevalo's view is, and a
 * line of their own on the boards. Both stay on the phone (ownPictures.ts).
 */

/** The widget's kind on iPhone and its name on Android. */
export const WINDOW_KIND = 'WindowWidget';

/** Where the app leaves what the window shows, beside the letter widget's own (contract.ts). */
export const WINDOW_KEYS = { day: 'window.day', locale: 'window.locale', own: 'window.own' } as const;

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

/** What somebody has put on their own window. */
export interface WindowOwn {
  words: string | null;
  /** File names in the window's folder (ownPictures.ts), in the order they were added. */
  pictures: string[];
}

export const NOTHING_OWN: WindowOwn = { words: null, pictures: [] };
/** Two lines of the smallest widget. */
export const OWN_WORDS_MAX = 40;
export const OWN_PICTURES_MAX = 5;

export function readWindowOwn(left: string | null): WindowOwn {
  try {
    const v: unknown = left === null ? null : JSON.parse(left);
    if (!isRecord(v)) return NOTHING_OWN;
    const pictures = Array.isArray(v.pictures) ? v.pictures.filter((p): p is string => typeof p === 'string') : [];
    return { words: typeof v.words === 'string' && v.words.trim() ? v.words.trim() : null, pictures };
  } catch {
    return NOTHING_OWN;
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
  /** Today's picture of their own, shown instead of the scene. */
  picture: string | null;
  /** Today's learning is done. */
  done: boolean;
  /** The streak, or null where no number is shown. */
  count: number | null;
  line: string;
  /** The line is their own, not Hevalo's. */
  ownWords: boolean;
}

/** A day of the phone's own calendar, `back` days before `now`. */
function dayOf(now: Date, back = 0): string {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  return [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** The phone's day as a count of days, by which the lines and the pictures take turns. */
const dayCount = (now: Date): number => Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);

/** Their pictures with one more, put where today's is, so that the one just added is the one seen. */
export function withPicture(pictures: readonly string[], name: string, now: Date): string[] {
  const at = dayCount(now) % (pictures.length + 1);
  return [...pictures.slice(0, at), name, ...pictures.slice(at)];
}

export function windowView(day: WindowDay | null, now: Date, locale: Locale, own: WindowOwn = NOTHING_OWN): WindowView {
  const sky = widgetSkyAt(now.getHours());
  const [today, yesterday, count] = [dayOf(now), dayOf(now, 1), dayCount(now)];
  const picture = own.pictures[count % own.pictures.length] ?? null;
  // Over a picture of their own Hevalo says only what does not point at his window: the day's second line.
  const said = picture ? 'day' : sky;
  const turn = picture || count % 2 !== 0 ? 2 : 1;
  // A phone behind the learner's own time zone may still be in yesterday, so a later day counts as today.
  const done = (day?.learnedOn ?? '') >= today;
  const running = (day?.activeOn ?? '') >= yesterday;
  const key: WidgetStringKey = done
    ? `window.${said}.done.${turn}`
    : !day?.learnedOn
      ? 'window.hello'
      : running || day.learnedOn >= yesterday
        ? `window.${said}.open.${turn}`
        : `window.away.${turn}`;
  return {
    scene: WINDOW_SCENES[sky][done ? 'done' : 'open'],
    picture,
    done,
    count: day?.counts && running && day.streak > 0 ? day.streak : null,
    line: own.words ?? directed(widgetText(locale, key), locale),
    ownWords: own.words !== null,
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
