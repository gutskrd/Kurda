import { useSyncExternalStore } from 'react';
import { CLOSED_REGION_META } from '@kurda/shared';

/**
 * Whether Hevalo is closed to the country this visit comes from (shared/src/regions.ts). The website's edge says so in
 * the page it serves (worker.ts), and the server when it refuses something for it (lib/api.ts); once closed, the visit stays
 * closed.
 */
let closed: boolean | null = null;
const listeners = new Set<() => void>();

function markedByEdge(): boolean {
  if (typeof document === 'undefined') return false;
  return document.querySelector(`meta[name="${CLOSED_REGION_META}"]`)?.getAttribute('content') === 'closed';
}

export function isRegionClosed(): boolean {
  closed ??= markedByEdge();
  return closed;
}

/** The server refused something because of where the visit comes from: the notice replaces the site. */
export function markRegionClosed(): void {
  if (isRegionClosed()) return;
  closed = true;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRegionClosed(): boolean {
  return useSyncExternalStore(subscribe, isRegionClosed, () => false);
}

/** For tests: forget what was read, so the next question reads the page again. */
export function resetRegionForTests(): void {
  closed = null;
}
