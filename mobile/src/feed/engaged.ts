import type { PostEngagement } from './types';

/**
 * "This post's reactions, or whether it is saved, are now this", from wherever it was changed to every list and page
 * showing the post, so going back never shows the numbers of before.
 */
type Listener = (key: string, engagement: PostEngagement) => void;

const listeners = new Set<Listener>();

/** `key` is the post's own (`FeedItem.key`). */
export function engaged(key: string, engagement: PostEngagement): void {
  for (const l of listeners) l(key, engagement);
}

/** Hear about them. Returns how to stop. */
export function onEngaged(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
