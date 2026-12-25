import { useSyncExternalStore } from 'react';
import { onAccountChange } from '../../auth/accountReset';
import type { PagePost } from '../page/PostPage';
import type { FeedItem } from '../types';

/**
 * The Community grid's posts as their full pages turn through them: the grid keeps them here while it stands, so the
 * page opened from a card goes on in the grid's order, and going back finds the card last looked at.
 */
export interface OpenGrid {
  posts: readonly PagePost[];
  more: 'more' | 'loading' | 'failed' | 'end';
  loadMore: (again?: boolean) => void;
  replace: (post: FeedItem) => void;
  /** The page of this post stands still. */
  standing: (key: string) => void;
}

let grid: OpenGrid | null = null;
let last: string | null = null;
const listeners = new Set<() => void>();

export function keepGrid(next: OpenGrid | null): void {
  grid = next;
  for (const l of listeners) l();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const useOpenGrid = (): OpenGrid | null => useSyncExternalStore(subscribe, () => grid);

/** The post whose page was looked at last. */
export function lookedAt(key: string): void {
  last = key;
}

/** That post, once. */
export function takeLookedAt(): string | null {
  const key = last;
  last = null;
  return key;
}

onAccountChange(() => {
  last = null;
  keepGrid(null);
});
