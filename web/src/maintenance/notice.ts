import { dateText, type MaintenanceNotice } from '@kurda/shared';

/** The same notice again: while Hevalo is offline, every request answers with it. */
export function sameNotice(a: MaintenanceNotice | null, b: MaintenanceNotice | null): boolean {
  if (a === null || b === null) return a === b;
  return a.title === b.title && a.message === b.message && a.pictureUrl === b.pictureUrl && a.since === b.since && a.backBy === b.backBy;
}

/** A day on the reader's own calendar, so "today" is theirs and not the server's. */
function dayOf(d: Date): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/**
 * When Hevalo expects to be back, on the reader's clock: the time alone today ("6:00 PM"), the weekday within the
 * week ("Thursday 6:00 PM"), and the date beyond that.
 */
export function formatBackBy(iso: string, locale: string, now: Date = new Date()): string {
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return '';
  const time: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
  const days = dayOf(when) - dayOf(now);
  if (days === 0) return dateText(when, locale, time);
  return dateText(when, locale, days > 0 && days < 7 ? { ...time, weekday: 'long' } : { ...time, day: 'numeric', month: 'short' });
}
