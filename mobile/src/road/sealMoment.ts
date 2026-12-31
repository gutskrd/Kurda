import type { DailyGoalStatus } from '@kurda/shared';

/**
 * The road just sealed, for Learn: its seal presses in once as the learner arrives back on it, as the website does after
 * /start, and the bar shows the daily goal the road set, which it may have read just before the seal changed it. The
 * press is taken once, and only within a minute, so a later visit to Learn is a calm one.
 */
const FRESH_MS = 60_000;

let sealedAt: number | null = null;
const listeners = new Set<(goal: DailyGoalStatus | null) => void>();

/** A road was sealed, with the goal the server now keeps (null when it did not say). */
export function noteRoadSealed(goal: DailyGoalStatus | null = null): void {
  sealedAt = Date.now();
  for (const l of listeners) l(goal);
}

/** Whether a road was sealed a moment ago and not yet shown; asking clears it. */
export function takeRoadSealed(): boolean {
  const fresh = sealedAt !== null && Date.now() - sealedAt <= FRESH_MS;
  sealedAt = null;
  return fresh;
}

/** Hear about each road sealed, with its goal. Returns how to stop. */
export function onRoadSealed(listener: (goal: DailyGoalStatus | null) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
