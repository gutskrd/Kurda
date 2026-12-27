/** The well's clock as the phone shows it, as on the website: its countdown until it is full again, and its rest and waits in words. */
import { useEffect, useState } from 'react';
import { clockOf } from '@kurda/shared';
import { formatNumber } from '../i18n/format';
import type { Locale, TranslationKey } from '../i18n/translations';

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

const MINUTE = 60_000;

/** What a clock counts down: how long the well still needed (`readyIn`) when the answer arrived (`at`), in milliseconds. */
export interface WellWait {
  readyIn: number | null;
  at: number;
}

/** A wait as a ticking clock, "1:05:09" or "4:09" under an hour, in the reader's own digits. */
export function wellClock(ms: number, locale: Locale): string {
  const { hours, minutes, seconds } = clockOf(ms);
  const two = (n: number): string => formatNumber(n, locale, { minimumIntegerDigits: 2, useGrouping: false });
  return hours > 0 ? `${formatNumber(hours, locale)}:${two(minutes)}:${two(seconds)}` : `${formatNumber(minutes, locale)}:${two(seconds)}`;
}

/** Minutes in words, "4 h", "3 h 30 min" or "45 min", for the well's rest. */
export function minutesWords(t: Translate, minutes: number, number: (n: number) => string): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = [hours > 0 ? t('garden.time.h', { count: number(hours) }) : null, rest > 0 || hours === 0 ? t('garden.time.min', { count: number(rest) }) : null];
  return parts.filter(Boolean).join(' ');
}

/** A wait in words, rounded up to the minute, which is what a screen reader is told instead of a clock ticking each second. */
export const waitWords = (t: Translate, ms: number, number: (n: number) => string): string => minutesWords(t, Math.max(1, Math.ceil(ms / MINUTE)), number);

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

/**
 * Whether the well is full, by the same clock. It changes once, when the wait runs out, so what asks this is drawn again
 * then and not every second.
 */
export function useWellFull(readyIn: number | null, at: number): boolean {
  const until = readyIn === null || readyIn <= 0 ? null : at + readyIn;
  const [passed, setPassed] = useState<number | null>(null);
  useEffect(() => {
    if (until === null) return;
    const id = setTimeout(() => setPassed(until), Math.max(0, until - Date.now()));
    return () => clearTimeout(id);
  }, [until]);
  return until === null || passed === until || Date.now() >= until;
}
