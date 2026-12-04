/** What direct and group threads share. */

/**
 * How often a thread refetches its history while the realtime connection is down, only with the tab in view. While it
 * is open the thread follows its events and catches up on reconnect and on coming back to the tab (realtime/useCatchUp.ts).
 */
export const THREAD_POLL_FALLBACK = 10_000;

/** Messages oldest first by server time; a missing list from a successful response gives an empty thread. */
export function byTime<T extends { createdAt: string }>(msgs: readonly T[] | undefined | null): T[] {
  if (!Array.isArray(msgs)) return [];
  return [...msgs].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
}
