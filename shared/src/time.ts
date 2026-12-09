/** Time units and time zones, one copy for every module that counts in days or in someone's own zone. */

/** One day in milliseconds, for arithmetic on UTC dates and instants. */
export const DAY_MS = 86_400_000;

/** The time zone to count in: the one given when the runtime knows it, otherwise UTC, so an unknown stored zone never makes Intl throw. */
export function safeTimeZone(timeZone: string | null | undefined): string {
  if (!timeZone) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(0);
    return timeZone;
  } catch {
    return 'UTC';
  }
}
