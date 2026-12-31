/**
 * A brief confirmation at the foot of the screen, such as "Saved · See all", shown by the app's SnackBar. Unlike a
 * notice it confirms something that went well, and a new snack takes the place of the one showing rather than stacking.
 */

export interface Snack {
  text: string;
  /** Which small picture leads the words, if any. */
  icon?: 'saved' | 'unsaved';
  /** One optional next step, such as opening Saved; pressing it also closes the snack. */
  action?: { label: string; onPress: () => void };
}

type Listener = (snack: Snack) => void;

const listeners = new Set<Listener>();

export function showSnack(snack: Snack): void {
  for (const listener of listeners) listener(snack);
}

/** Calls `listener` with each snack raised; returns the way to stop. */
export function onSnack(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
