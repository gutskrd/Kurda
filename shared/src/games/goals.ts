/**
 * The mark a round against the clock is played towards: the learner's own best, once there is one, and round thousands
 * before it and beyond it, so there is always something close ahead.
 */

const STEP = 1000;

/** The next score to reach from `score`: the learner's best while it is still ahead, else the next thousand. */
export function nextGoal(score: number, best: number | null | undefined): number {
  const own = best ?? 0;
  return own > score ? own : (Math.floor(score / STEP) + 1) * STEP;
}

/** Whether a score beats the best before it. A first round has nothing to beat, so it is never one. */
export function beatsBest(score: number, best: number | null | undefined): boolean {
  return best !== null && best !== undefined && score > best;
}
