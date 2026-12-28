import type { IconName } from './Icon';

/**
 * A brief confirmation at the foot of the screen, such as "Saved · See all" after saving a post, raised from anywhere
 * and shown by SnackBar. Unlike a notice (theme/notice.ts), which says something went wrong, a snack confirms a tap
 * and may offer one next step. A new snack takes the place of the one showing, so a burst of taps says only the last.
 */
export interface Snack {
  text: string;
  icon?: IconName;
  /** One optional next step, such as opening Saved; pressing it also closes the snack. */
  action?: { label: string; onPress: () => void };
  /** It has left the screen, by itself, flicked away, answered or for the next one. */
  onGone?: () => void;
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
