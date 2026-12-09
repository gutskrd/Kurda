/**
 * What screens keep in memory for the signed-in person, emptied whenever that person changes (a sign-out, another
 * sign-in, a switch to a child's profile or back), so nothing one account learnt or earned shows to the next.
 * AuthContext reports the change; each cache registers its own way to forget.
 */
const resets = new Set<() => void>();

/** Forget with `reset` whenever the signed-in person changes; returns the way to stop. */
export function onAccountChange(reset: () => void): () => void {
  resets.add(reset);
  return () => {
    resets.delete(reset);
  };
}

/** The signed-in person changed: every registered cache forgets the one before. */
export function accountChanged(): void {
  for (const reset of resets) reset();
}
