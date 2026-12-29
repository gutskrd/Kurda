import { useSyncExternalStore } from 'react';
import { onAccountChange } from '../../auth/accountReset';
import type { PagePost } from '../page/PostPage';
import type { FeedItem } from '../types';

/**
 * A grid's posts as their full pages turn through them: Community's, and what a search found. The grid keeps them here
 * while it stands, so the page opened from a card goes on in the grid's order, and going back finds the card last looked at.
 */
export type GridName = 'community' | 'found';

export interface OpenGrid {
  posts: readonly PagePost[];
  more: 'more' | 'loading' | 'failed' | 'end';
  loadMore: (again?: boolean) => void;
  replace: (post: FeedItem) => void;
  /** The page of this post stands still. */
  standing: (key: string) => void;
}

let grids: Partial<Record<GridName, OpenGrid | null>> = {};
let last: { grid: GridName; key: string } | null = null;
const listeners = new Set<() => void>();

export function keepGrid(name: GridName, next: OpenGrid | null): void {
  grids = { ...grids, [name]: next };
  for (const l of listeners) l();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const useOpenGrid = (name: GridName): OpenGrid | null => useSyncExternalStore(subscribe, () => grids[name] ?? null);

/** The post whose page was looked at last, and the grid it was opened from. */
export function lookedAt(grid: GridName, key: string): void {
  last = { grid, key };
}

/** That post, once, for the grid it was opened from. */
export function takeLookedAt(grid: GridName): string | null {
  if (last?.grid !== grid) return null;
  const { key } = last;
  last = null;
  return key;
}

onAccountChange(() => {
  last = null;
  keepGrid('community', null);
  keepGrid('found', null);
});
