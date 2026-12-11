/**
 * The well's clock as the phone shows it, as on the website: its countdown until it is full again, the rest and the
 * waits in words, and the gems that fetch it early by the time still to go (shared WELL_HURRY).
 */
import { useEffect, useState } from 'react';
import { WELL_HURRY, clockOf } from '@kurda/shared';
import { formatNumber } from '../i18n/format';
import type { Locale, TranslationKey } from '../i18n/translations';

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

const MINUTE = 60_000;

/** A wait as a ticking clock, "1:05:09" or "4:09" under an hour, in the reader's own digits. */
export function wellClock(ms: number, locale: Locale): string {
  const { hours, minutes, seconds } = clockOf(ms);
  const two = (n: number): string => formatNumber(n, locale, { minimumIntegerDigits: 2, useGrouping: false });
  return hours > 0 ? `${formatNumber(hours, locale)}:${two(minutes)}:${two(seconds)}` : `${formatNumber(minutes, locale)}:${two(seconds)}`;
}

/** Minutes in words, "4 h", "3 h 30 min" or "45 min", for the well's rest and the rows of its price. */
export function minutesWords(t: Translate, minutes: number, number: (n: number) => string): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = [hours > 0 ? t('garden.time.h', { count: number(hours) }) : null, rest > 0 || hours === 0 ? t('garden.time.min', { count: number(rest) }) : null];
  return parts.filter(Boolean).join(' ');
}

/** A wait in words, rounded up to the minute, which is what a screen reader is told instead of a clock ticking each second. */
export const waitWords = (t: Translate, ms: number, number: (n: number) => string): string => minutesWords(t, Math.max(1, Math.ceil(ms / MINUTE)), number);

/** The price rows that apply to a well resting `rest` minutes: each up to its own time, the last up to the rest itself. */
export function hurryRows(rest: number): { upTo: number; gewher: number }[] {
  return WELL_HURRY.filter((h, i) => i === 0 || WELL_HURRY[i - 1]!.within < rest).map((h) => ({ upTo: Math.min(h.within, rest), gewher: h.gewher }));
}

/** Which of `hurryRows` the time still to go falls in, or -1 once the well is full. */
export function hurryRowOf(rows: readonly { upTo: number }[], left: number): number {
  if (!(left > 0)) return -1;
  const i = rows.findIndex((r) => left <= r.upTo * MINUTE);
  return i === -1 ? rows.length - 1 : i;
}

/**
 * Milliseconds until the well is full again, counted from `readyIn` as it stood when the answer arrived (`at`), and
 * ticking once a second only while there is a wait, so a full well costs nothing.
 */
export function useWellLeft(readyIn: number | null, at: number): number {
  const [now, setNow] = useState(() => Date.now());
  // A clock last read before this answer arrived counts no time gone yet.
  const left = readyIn === null ? 0 : Math.max(0, readyIn - Math.max(0, now - at));
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [waiting, at]);
  return left;
}
