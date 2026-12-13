/**
 * What this browser last showed of Home's day for one account, so the row can move from there rather than replay the
 * day: the streak's number to roll on from, each quest's filled share to sweep on from, and the day the row folded away.
 */
export interface Seen {
  streak?: number;
  bars?: Record<string, number>;
  /** The learner's date (YYYY-MM-DD) the row last folded away on; it stays folded on later visits that day. */
  folded?: string;
}

const seenKey = (who: string): string => `hevalo_home_seen_${who}`;

/** Read from this browser alone; empty where storage is blocked or holds something else. */
export function readSeen(who: string): Seen {
  try {
    const raw = JSON.parse(localStorage.getItem(seenKey(who)) ?? '{}') as unknown;
    return raw && typeof raw === 'object' ? (raw as Seen) : {};
  } catch {
    return {};
  }
}

export function writeSeen(who: string, change: Seen): void {
  try {
    localStorage.setItem(seenKey(who), JSON.stringify({ ...readSeen(who), ...change }));
  } catch {
    // Not kept: the row may roll or fold again on the next visit, which is harmless.
  }
}
