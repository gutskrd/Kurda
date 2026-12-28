/**
 * Whether something is being celebrated right now: a win, a result counting up, a badge or one about to come.
 * `BadgeCelebrationHost` keeps it, and what only asks the learner something waits until it is over.
 */
let celebrating = false;
const waiting = new Set<() => void>();

export function setCelebrating(now: boolean): void {
  celebrating = now;
  if (now) return;
  const ready = [...waiting];
  waiting.clear();
  for (const go of ready) go();
}

export const isCelebrating = (): boolean => celebrating;

/** Calls `go` once, as the celebration under way ends. Returns how to give up waiting. */
export function onceCalm(go: () => void): () => void {
  waiting.add(go);
  return () => waiting.delete(go);
}
